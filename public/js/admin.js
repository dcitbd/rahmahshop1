/**
 * Rahmah Shop — Enhanced Dynamic Admin Panel Controller (v2)
 * Features:
 * - Luxury Preloader
 * - Detailed Dashboard with 8 KPIs & 3 Chart.js Graphs (Sales Trend, Order Status, Category Stock)
 * - Product Management with Digital Counter Filters, Dynamic Custom Category Dropdown/Input,
 *   URL Image Upload + Live Preview, Dynamic Variant Builder, and Scrollable Modal
 * - Order Management with Digital Counter Filters, Search, CSV & Excel (.xlsx) Export,
 *   Status Updates, and Dedicated Clean A4 Voucher / Receipt Printing
 */

(function () {
  'use strict';

  const BASE_CATEGORIES = ['বোরকা', 'আবায়া', 'খিমার', 'পার্টি কালেকশন', 'হিজাব ও নিকাব'];

  let storeState = null;
  let editingProductId = null;
  let formImages = [];
  let formVariants = [];

  // Filter states
  let activeProductCounter = 'ALL'; // ALL, ACTIVE, DRAFT, IN_STOCK, LOW_STOCK, OUT_OF_STOCK, FEATURED
  let activeProductCategory = 'ALL';
  let activeOrderFilter = 'ALL';
  let orderSearchQuery = '';
  let viewingOrderId = null;

  // Chart.js instances
  let salesChart = null;
  let statusChart = null;
  let categoryChart = null;

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  function hidePreloader() {
    const loader = $('#rahmahPreloader');
    if (loader) {
      setTimeout(() => loader.classList.add('hidden'), 480);
    }
  }

  function showAdminToast(message, isError = false) {
    const box = $('#adminToastContainer');
    if (!box) return;
    const el = document.createElement('div');
    el.className = `alert ${isError ? 'alert-danger' : 'alert-success'} shadow-sm py-2 px-3 mb-2 d-flex align-items-center gap-2`;
    el.style.borderRadius = '12px';
    el.innerHTML = `<i class="fa-solid ${isError ? 'fa-circle-exclamation' : 'fa-circle-check'}"></i><span>${RahmahStore.escapeHtml(message)}</span>`;
    box.appendChild(el);
    setTimeout(() => el.remove(), 3000);
  }

  function updateSyncBadge() {
    const badge = $('#syncStatusBadge');
    if (!badge) return;
    if (RahmahStore.isCloudSyncActive()) {
      badge.className = 'sync-pill bg-success-subtle text-success border border-success-subtle';
      badge.innerHTML = '<i class="fa-solid fa-cloud-check me-1"></i>Cloudflare KV সিঙ্ক চালু';
      badge.title = 'এই তথ্য Cloudflare KV-তে সংরক্ষিত হচ্ছে।';
    } else {
      badge.className = 'sync-pill bg-warning-subtle text-dark border border-warning-subtle';
      badge.innerHTML = '<i class="fa-solid fa-triangle-exclamation me-1"></i>Cloud সিঙ্ক বন্ধ';
      badge.title = RahmahStore.getCloudError() || 'Cloudflare KV binding যাচাই করুন।';
    }
  }

  async function persistCurrentState() {
    const result = await RahmahStore.saveState(storeState);
    updateSyncBadge();
    if (!result.synced) {
      showAdminToast(`Cloudflare-এ সেভ হয়নি: ${result.error || 'স্টোরেজ সংযোগ পরীক্ষা করুন।'}`, true);
      return false;
    }
    return true;
  }

  function getProductTotalStock(p) {
    return (p.variants || []).reduce((sum, v) => sum + (Number(v.stock) || 0), 0);
  }

  function getAllCategories() {
    const set = new Set(BASE_CATEGORIES);
    (storeState?.products || []).forEach((p) => {
      if (p.category && p.category.trim()) set.add(p.category.trim());
    });
    return Array.from(set);
  }

  function populateDynamicCategoryControls() {
    const cats = getAllCategories();

    // 1. Admin Product Table Category Filter
    const filterSel = $('#adminProductCategoryFilter');
    if (filterSel) {
      const current = activeProductCategory;
      filterSel.innerHTML =
        '<option value="ALL">সব ক্যাটাগরি</option>' +
        cats.map((c) => `<option value="${RahmahStore.escapeHtml(c)}">${RahmahStore.escapeHtml(c)}</option>`).join('');
      filterSel.value = cats.includes(current) ? current : 'ALL';
    }

    // 2. Product Form Dropdown (Existing Categories)
    const formSel = $('#prodCategorySelect');
    if (formSel) {
      formSel.innerHTML =
        '<option value="">-- বিদ্যমান ক্যাটাগরি নির্বাচন করুন --</option>' +
        cats.map((c) => `<option value="${RahmahStore.escapeHtml(c)}">${RahmahStore.escapeHtml(c)}</option>`).join('');
    }

    // 3. Product Form Datalist Suggestions
    const datalist = $('#categorySuggestionsList');
    if (datalist) {
      datalist.innerHTML = cats.map((c) => `<option value="${RahmahStore.escapeHtml(c)}"></option>`).join('');
    }
  }

  // ==================== Auth ====================

  async function checkAuth() {
    const loggedIn = await RahmahStore.checkAdminSession();
    $('#loginScreen').classList.toggle('d-none', loggedIn);
    $('#adminShell').classList.toggle('d-none', !loggedIn);
    if (loggedIn) {
      storeState = await RahmahStore.loadAdminState();
      renderAll();
      if (!RahmahStore.isCloudSyncActive()) {
        showAdminToast(RahmahStore.getCloudError() || 'Cloudflare KV স্টোরেজ সংযোগ পাওয়া যায়নি।', true);
      }
    } else {
      storeState = RahmahStore.readLocalState();
    }
    updateSyncBadge();
    return loggedIn;
  }

  async function handleLogin(e) {
    e.preventDefault();
    const pass = $('#adminPassInput').value;
    const errorBox = $('#loginError');
    try {
      await RahmahStore.adminLogin(pass);
      $('#adminPassInput').value = '';
      $('#adminPassInput').type = 'password';
      const passToggle = $('#toggleAdminPass');
      if (passToggle) {
        passToggle.innerHTML = '<i class="fa-solid fa-eye" aria-hidden="true"></i>';
        passToggle.setAttribute('aria-label', 'পাসওয়ার্ড দেখান');
        passToggle.setAttribute('aria-pressed', 'false');
      }
      errorBox.classList.add('d-none');
      await checkAuth();
    } catch (error) {
      errorBox.textContent = error.message || 'লগইন করা যায়নি। আবার চেষ্টা করুন।';
      errorBox.classList.remove('d-none');
    }
  }

  async function handleLogout() {
    await RahmahStore.adminLogout();
    await checkAuth();
  }

  // ==================== Navigation ====================

  function switchTab(tabName) {
    $$('.admin-nav-btn').forEach((btn) => btn.classList.toggle('active', btn.dataset.tab === tabName));
    $$('.admin-tab-pane').forEach((pane) => pane.classList.toggle('d-none', pane.id !== `tab-${tabName}`));
    if (tabName === 'dashboard') renderDashboard();
    if (tabName === 'products') {
      populateDynamicCategoryControls();
      renderProductDigitalCounters();
      renderProductsTable();
    }
    if (tabName === 'orders') {
      renderOrderDigitalCounters();
      renderOrdersTable();
    }
    if (tabName === 'settings') populateSettingsForm();
  }

  // ==================== Detailed Dashboard + Chart.js Graphs ====================

  function renderDashboard() {
    const products = storeState.products || [];
    const orders = storeState.orders || [];

    const activeProducts = products.filter((p) => p.active !== false).length;
    const totalStock = products.reduce((sum, p) => sum + getProductTotalStock(p), 0);
    const lowOrOutCount = products.filter((p) => getProductTotalStock(p) <= 5).length;
    const categories = new Set(products.map((p) => (p.category || '').trim()).filter(Boolean));

    const pendingOrders = orders.filter((o) => o.status === 'Pending').length;
    const deliveredOrders = orders.filter((o) => o.status === 'Delivered');
    const validOrders = orders.filter((o) => o.status !== 'Cancelled');

    const deliveredRevenue = deliveredOrders.reduce((sum, o) => sum + (Number(o.total) || 0), 0);
    const totalOrderVolume = validOrders.reduce((sum, o) => sum + (Number(o.total) || 0), 0);
    const aov = validOrders.length ? Math.round(totalOrderVolume / validOrders.length) : 0;

    $('#kpiTotalProducts').textContent = products.length;
    $('#kpiActiveProductsSub').textContent = `${activeProducts} পাবলিশড`;
    $('#kpiTotalOrders').textContent = orders.length;
    $('#kpiDeliveredOrdersSub').textContent = `${deliveredOrders.length} ডেলিভারি সম্পন্ন`;
    $('#kpiPendingOrders').textContent = pendingOrders;
    $('#kpiRevenue').textContent = RahmahStore.formatBDT(totalOrderVolume);
    $('#kpiDeliveredRevSub').textContent = `ডেলিভারি আয়: ${RahmahStore.formatBDT(deliveredRevenue)}`;
    $('#kpiAov').textContent = RahmahStore.formatBDT(aov);
    $('#kpiTotalStock').textContent = totalStock;
    $('#kpiTotalCategories').textContent = categories.size;
    $('#kpiLowStock').textContent = lowOrOutCount;

    renderDashboardCharts(products, orders);
    renderDashboardInsights(products, orders);
    renderRecentOrdersTable(orders);
  }

  function renderDashboardCharts(products, orders) {
    if (typeof Chart === 'undefined') return;

    // 1. Last 7 Days Sales & Orders Chart
    const days = [];
    const dayLabels = [];
    const dayRevenue = [];
    const dayOrderCounts = [];

    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const isoKey = d.toISOString().slice(0, 10);
      days.push(isoKey);
      dayLabels.push(d.toLocaleDateString('bn-BD', { day: 'numeric', month: 'short' }));
      const matched = orders.filter((o) => (o.createdAt || '').slice(0, 10) === isoKey && o.status !== 'Cancelled');
      dayRevenue.push(matched.reduce((s, o) => s + (Number(o.total) || 0), 0));
      dayOrderCounts.push(matched.length);
    }

    const salesCtx = $('#salesTrendChart');
    if (salesCtx) {
      if (salesChart) salesChart.destroy();
      salesChart = new Chart(salesCtx, {
        type: 'bar',
        data: {
          labels: dayLabels,
          datasets: [
            {
              type: 'line',
              label: 'বিক্রয় (৳)',
              data: dayRevenue,
              borderColor: '#0B4F43',
              backgroundColor: 'rgba(11, 79, 67, 0.14)',
              fill: true,
              tension: 0.35,
              borderWidth: 2.5,
              pointBackgroundColor: '#C5A059',
              pointRadius: 4,
              yAxisID: 'y'
            },
            {
              type: 'bar',
              label: 'অর্ডার সংখ্যা',
              data: dayOrderCounts,
              backgroundColor: 'rgba(197, 160, 89, 0.72)',
              borderRadius: 6,
              maxBarThickness: 28,
              yAxisID: 'y1'
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          interaction: { mode: 'index', intersect: false },
          scales: {
            y: { beginAtZero: true, title: { display: true, text: 'টাকা (৳)' } },
            y1: { beginAtZero: true, position: 'right', grid: { drawOnChartArea: false }, ticks: { stepSize: 1 } }
          }
        }
      });
    }

    // 2. Order Status Breakdown Doughnut
    const statusKeys = ['Pending', 'Confirmed', 'Processing', 'Shipped', 'Delivered', 'Cancelled'];
    const statusLabels = ['পেন্ডিং', 'কনফার্মড', 'প্রস্তুত', 'কুরিয়ারে', 'ডেলিভারি', 'বাতিল'];
    const statusColors = ['#F5B041', '#17A2B8', '#7D3C98', '#2E86C1', '#0B4F43', '#C83E37'];
    const statusCounts = statusKeys.map((k) => orders.filter((o) => o.status === k).length);

    const statusCtx = $('#orderStatusChart');
    if (statusCtx) {
      if (statusChart) statusChart.destroy();
      statusChart = new Chart(statusCtx, {
        type: 'doughnut',
        data: {
          labels: statusLabels,
          datasets: [
            {
              data: statusCounts.some((n) => n > 0) ? statusCounts : [1],
              backgroundColor: statusCounts.some((n) => n > 0) ? statusColors : ['#E0E6E4'],
              borderWidth: 2,
              borderColor: '#fff'
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutout: '62%',
          plugins: {
            legend: { position: 'bottom', labels: { boxWidth: 12, font: { size: 11 } } }
          }
        }
      });
    }

    // 3. Category Products & Stock Bar Chart
    const catStats = new Map();
    products.forEach((p) => {
      const cat = (p.category || 'অন্যান্য').trim();
      if (!catStats.has(cat)) catStats.set(cat, { count: 0, stock: 0 });
      const entry = catStats.get(cat);
      entry.count += 1;
      entry.stock += getProductTotalStock(p);
    });

    const catLabels = Array.from(catStats.keys());
    const catProdCounts = catLabels.map((k) => catStats.get(k).count);
    const catStockCounts = catLabels.map((k) => catStats.get(k).stock);

    const catCtx = $('#categoryStockChart');
    if (catCtx) {
      if (categoryChart) categoryChart.destroy();
      categoryChart = new Chart(catCtx, {
        type: 'bar',
        data: {
          labels: catLabels,
          datasets: [
            { label: 'প্রোডাক্ট সংখ্যা', data: catProdCounts, backgroundColor: '#0B4F43', borderRadius: 6 },
            { label: 'মোট স্টক (পিস)', data: catStockCounts, backgroundColor: '#C5A059', borderRadius: 6 }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          scales: { y: { beginAtZero: true } }
        }
      });
    }
  }

  function renderDashboardInsights(products, orders) {
    const wrap = $('#dashboardInsightsList');
    if (!wrap) return;

    const lowStock = products.filter((p) => getProductTotalStock(p) <= 5);
    const itemSales = new Map();
    orders
      .filter((o) => o.status !== 'Cancelled')
      .forEach((o) => {
        (o.items || []).forEach((it) => {
          itemSales.set(it.name, (itemSales.get(it.name) || 0) + (Number(it.qty) || 1));
        });
      });

    const topProducts = Array.from(itemSales.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3);

    let html = '';
    if (lowStock.length) {
      lowStock.slice(0, 3).forEach((p) => {
        const st = getProductTotalStock(p);
        html += `
          <div class="p-2 px-3 rounded-3 border bg-danger-subtle bg-opacity-25 d-flex justify-content-between align-items-center small">
            <div>
              <div class="fw-bold text-danger">${RahmahStore.escapeHtml(p.name)}</div>
              <span class="text-muted">স্টক সতর্কতা</span>
            </div>
            <span class="badge text-bg-danger">${st} পিস</span>
          </div>
        `;
      });
    } else {
      html += `<div class="p-2 px-3 rounded-3 bg-success-subtle text-success small fw-semibold"><i class="fa-solid fa-circle-check me-2"></i>সব প্রোডাক্টে পর্যাপ্ত স্টক রয়েছে।</div>`;
    }

    if (topProducts.length) {
      html += `<div class="small fw-bold text-muted mt-2">সর্বাধিক অর্ডারকৃত প্রোডাক্ট:</div>`;
      topProducts.forEach(([name, qty]) => {
        html += `
          <div class="p-2 px-3 rounded-3 border bg-light d-flex justify-content-between align-items-center small">
            <span class="fw-semibold text-truncate pe-2">${RahmahStore.escapeHtml(name)}</span>
            <span class="badge rounded-pill" style="background: var(--primary)">${qty} পিস</span>
          </div>
        `;
      });
    }

    wrap.innerHTML = html;
  }

  function renderRecentOrdersTable(orders) {
    const tbody = $('#recentOrdersBody');
    if (!tbody) return;
    const recent = orders.slice(0, 6);
    if (!recent.length) {
      tbody.innerHTML = '<tr><td colspan="6" class="text-center py-4 text-muted">এখনো কোনো অর্ডার আসেনি।</td></tr>';
      return;
    }

    tbody.innerHTML = recent
      .map(
        (o) => `
      <tr>
        <td class="fw-bold">${RahmahStore.escapeHtml(o.id)}</td>
        <td>
          <div class="fw-semibold">${RahmahStore.escapeHtml(o.customerName)}</div>
          <small class="text-muted">${RahmahStore.escapeHtml(o.phone)}</small>
        </td>
        <td>${(o.items || []).length} আইটেম</td>
        <td class="fw-bold" style="color: var(--primary)">${RahmahStore.formatBDT(o.total)}</td>
        <td><span class="status-pill status-${RahmahStore.escapeHtml(o.status)}">${RahmahStore.escapeHtml(o.status)}</span></td>
        <td class="text-end">
          <button class="btn btn-sm btn-outline-success" onclick="window.RahmahAdmin.viewOrder('${RahmahStore.escapeHtml(o.id)}')">বিস্তারিত</button>
        </td>
      </tr>
    `
      )
      .join('');
  }

  // ==================== Products Management + Digital Counter Filter ====================

  function renderProductDigitalCounters() {
    const box = $('#productDigitalCounters');
    if (!box) return;
    const all = storeState.products || [];

    const counters = [
      { key: 'ALL', label: 'সব প্রোডাক্ট', icon: 'fa-layer-group', count: all.length },
      { key: 'ACTIVE', label: 'পাবলিশড', icon: 'fa-circle-check', count: all.filter((p) => p.active !== false).length },
      { key: 'DRAFT', label: 'ড্রাফট', icon: 'fa-file-pen', count: all.filter((p) => p.active === false).length },
      { key: 'IN_STOCK', label: 'ইন স্টক', icon: 'fa-boxes-stacked', count: all.filter((p) => getProductTotalStock(p) > 0).length },
      { key: 'LOW_STOCK', label: 'লো স্টক (≤5)', icon: 'fa-triangle-exclamation', count: all.filter((p) => { const s = getProductTotalStock(p); return s > 0 && s <= 5; }).length },
      { key: 'OUT_OF_STOCK', label: 'স্টক আউট', icon: 'fa-ban', count: all.filter((p) => getProductTotalStock(p) <= 0).length },
      { key: 'FEATURED', label: 'হিরো ফিচার্ড', icon: 'fa-star', count: all.filter((p) => !!p.featured).length }
    ];

    box.innerHTML = counters
      .map(
        (c) => `
      <button type="button" class="digital-counter-card ${activeProductCounter === c.key ? 'active' : ''}" data-pfilter="${c.key}">
        <div class="dc-top">
          <span class="dc-label">${c.label}</span>
          <i class="fa-solid ${c.icon} opacity-75 small"></i>
        </div>
        <div class="dc-num">${String(c.count).padStart(2, '0')}</div>
      </button>
    `
      )
      .join('');

    box.querySelectorAll('.digital-counter-card').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeProductCounter = btn.dataset.pfilter;
        renderProductDigitalCounters();
        renderProductsTable();
      });
    });
  }

  function renderProductsTable() {
    const tbody = $('#adminProductsBody');
    if (!tbody) return;
    const q = ($('#adminProductSearch')?.value || '').trim().toLowerCase();
    let list = [...(storeState.products || [])];

    // Digital counter filter
    if (activeProductCounter === 'ACTIVE') list = list.filter((p) => p.active !== false);
    else if (activeProductCounter === 'DRAFT') list = list.filter((p) => p.active === false);
    else if (activeProductCounter === 'IN_STOCK') list = list.filter((p) => getProductTotalStock(p) > 0);
    else if (activeProductCounter === 'LOW_STOCK') list = list.filter((p) => { const s = getProductTotalStock(p); return s > 0 && s <= 5; });
    else if (activeProductCounter === 'OUT_OF_STOCK') list = list.filter((p) => getProductTotalStock(p) <= 0);
    else if (activeProductCounter === 'FEATURED') list = list.filter((p) => !!p.featured);

    // Category filter
    if (activeProductCategory !== 'ALL') {
      list = list.filter((p) => (p.category || '').trim() === activeProductCategory);
    }

    // Search filter
    if (q) {
      list = list.filter(
        (p) =>
          (p.name || '').toLowerCase().includes(q) ||
          (p.category || '').toLowerCase().includes(q) ||
          (p.sku || '').toLowerCase().includes(q)
      );
    }

    if (!list.length) {
      tbody.innerHTML = '<tr><td colspan="7" class="text-center py-4 text-muted">এই ফিল্টারে কোনো প্রোডাক্ট পাওয়া যায়নি।</td></tr>';
      return;
    }

    tbody.innerHTML = list
      .map((p) => {
        const cover = (p.images && p.images[0]) || 'assets/images/logo.jpg';
        const totalStock = getProductTotalStock(p);
        return `
        <tr>
          <td>
            <div class="d-flex align-items-center gap-3">
              <img src="${RahmahStore.escapeHtml(cover)}" alt="" width="48" height="60" class="rounded-3 object-fit-cover border" onerror="this.src='assets/images/logo.jpg'">
              <div>
                <div class="fw-bold">${RahmahStore.escapeHtml(p.name)}</div>
                <small class="text-muted">SKU: ${RahmahStore.escapeHtml(p.sku || p.id)} • ${(p.images || []).length} ছবি</small>
              </div>
            </div>
          </td>
          <td><span class="badge text-bg-light border">${RahmahStore.escapeHtml(p.category)}</span></td>
          <td>
            <div class="fw-bold" style="color: var(--primary)">${RahmahStore.formatBDT(p.salePrice)}</div>
            ${p.regularPrice > p.salePrice ? `<small class="text-muted text-decoration-line-through">${RahmahStore.formatBDT(p.regularPrice)}</small>` : ''}
          </td>
          <td>${(p.variants || []).length} টি</td>
          <td>
            <span class="badge ${totalStock > 5 ? 'text-bg-success' : totalStock > 0 ? 'text-bg-warning' : 'text-bg-danger'}">
              ${totalStock} পিস
            </span>
          </td>
          <td>
            <span class="badge ${p.active !== false ? 'text-bg-success' : 'text-bg-secondary'}">
              ${p.active !== false ? 'পাবলিশড' : 'ড্রাফট'}
            </span>
          </td>
          <td class="text-end text-nowrap">
            <button class="btn btn-sm btn-outline-primary me-1" onclick="window.RahmahAdmin.editProduct('${RahmahStore.escapeHtml(p.id)}')" title="এডিট">
              <i class="fa-solid fa-pen-to-square"></i>
            </button>
            <button class="btn btn-sm btn-outline-danger" onclick="window.RahmahAdmin.deleteProduct('${RahmahStore.escapeHtml(p.id)}')" title="ডিলিট">
              <i class="fa-solid fa-trash-can"></i>
            </button>
          </td>
        </tr>
      `;
      })
      .join('');
  }

  function openProductFormModal(product = null) {
    editingProductId = product ? product.id : null;
    populateDynamicCategoryControls();

    $('#productModalTitle').textContent = product ? 'প্রোডাক্ট এডিট করুন' : 'নতুন প্রোডাক্ট যোগ করুন';
    $('#prodName').value = product ? product.name : '';
    $('#prodSku').value = product ? product.sku || '' : `RS-${Math.floor(100 + Math.random() * 900)}`;

    const catVal = product ? product.category || 'বোরকা' : 'বোরকা';
    $('#prodCategory').value = catVal;
    const catSelect = $('#prodCategorySelect');
    if (catSelect) {
      catSelect.value = Array.from(catSelect.options).some((o) => o.value === catVal) ? catVal : '';
    }

    $('#prodBadge').value = product ? product.badge || '' : 'নিউ কালেকশন';
    $('#prodRegularPrice').value = product ? product.regularPrice : '';
    $('#prodSalePrice').value = product ? product.salePrice : '';
    $('#prodFabric').value = product ? product.fabric || '' : 'অরিজিনাল দুবাই চেরি কাপড়';
    $('#prodShortDesc').value = product ? product.shortDesc || '' : '';
    $('#prodDesc').value = product ? product.description || '' : '';
    $('#prodFeatured').checked = product ? !!product.featured : true;
    $('#prodActive').checked = product ? product.active !== false : true;
    $('#prodImageUrlInput').value = '';

    formImages = product && Array.isArray(product.images) ? [...product.images] : [];
    formVariants =
      product && Array.isArray(product.variants) && product.variants.length
        ? JSON.parse(JSON.stringify(product.variants))
        : [{ id: 'v1', color: 'জেট ব্ল্যাক', colorHex: '#181818', size: '52', price: '', stock: 10 }];

    renderImagePreviewGrid();
    renderVariantBuilderRows();

    const modalEl = $('#productFormModal');
    const modalBody = modalEl.querySelector('.modal-body');
    if (modalBody) modalBody.scrollTop = 0;
    bootstrap.Modal.getOrCreateInstance(modalEl).show();
  }

  function addImageUrlsFromInput() {
    const input = $('#prodImageUrlInput');
    const raw = (input?.value || '').trim();
    if (!raw) {
      showAdminToast('ছবির লিংক (URL) পেস্ট করুন।', true);
      return;
    }

    const lines = raw
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter(Boolean);

    let added = 0;
    lines.forEach((url) => {
      if (/^(https?:\/\/|assets\/|data:image\/)/i.test(url)) {
        formImages.push(url);
        added++;
      }
    });

    if (!added) {
      showAdminToast('সঠিক ইমেজ URL দিন (https://... দিয়ে শুরু হতে হবে)।', true);
      return;
    }
    input.value = '';
    renderImagePreviewGrid();
  }

  function renderImagePreviewGrid() {
    const grid = $('#urlPreviewGrid');
    const emptyMsg = $('#urlPreviewEmpty');
    if (!grid) return;

    if (!formImages.length) {
      grid.innerHTML = '';
      emptyMsg?.classList.remove('d-none');
      return;
    }

    emptyMsg?.classList.add('d-none');
    grid.innerHTML = formImages
      .map(
        (url, idx) => `
      <div class="url-preview-card ${idx === 0 ? 'is-cover' : ''}" data-img-idx="${idx}">
        <span class="url-preview-status ${idx === 0 ? 'bg-warning text-dark' : 'bg-dark text-white'}">
          ${idx === 0 ? 'কভার ছবি' : `স্লাইড #${idx + 1}`}
        </span>
        <img src="${RahmahStore.escapeHtml(url)}" alt="Preview"
             onload="document.getElementById('imgBadge-${idx}').textContent='✓ লোড হয়েছে';document.getElementById('imgBadge-${idx}').className='small text-success fw-semibold px-2 pt-1';"
             onerror="this.src='assets/images/logo.jpg';document.getElementById('imgBadge-${idx}').textContent='✕ লিংক ত্রুটি';document.getElementById('imgBadge-${idx}').className='small text-danger fw-semibold px-2 pt-1';">
        <div id="imgBadge-${idx}" class="small text-muted px-2 pt-1">লোড হচ্ছে...</div>
        <div class="url-preview-actions">
          <button type="button" class="btn btn-sm btn-light py-0 px-1" title="কভার করুন" onclick="window.RahmahAdmin.makeCoverImage(${idx})" ${idx === 0 ? 'disabled' : ''}>
            <i class="fa-solid fa-star text-warning"></i>
          </button>
          <button type="button" class="btn btn-sm btn-light py-0 px-1 text-danger" title="মুছুন" onclick="window.RahmahAdmin.removeImage(${idx})">
            <i class="fa-solid fa-trash-can"></i>
          </button>
        </div>
      </div>
    `
      )
      .join('');
  }

  function renderVariantBuilderRows() {
    const container = $('#variantBuilderList');
    if (!container) return;

    container.innerHTML = formVariants
      .map(
        (v, idx) => `
      <div class="variant-builder-row">
        <div class="row g-2 align-items-end">
          <div class="col-6 col-md-3">
            <label class="form-label small mb-1">কালার নাম</label>
            <input type="text" class="form-control form-control-sm" value="${RahmahStore.escapeHtml(v.color)}"
                   placeholder="যেমন: এমেরাল্ড গ্রিন" oninput="window.RahmahAdmin.updateVariantField(${idx}, 'color', this.value)">
          </div>
          <div class="col-6 col-md-2">
            <label class="form-label small mb-1">কালার কোড</label>
            <input type="color" class="form-control form-control-sm form-control-color w-100" value="${RahmahStore.escapeHtml(v.colorHex || '#0B4F43')}"
                   oninput="window.RahmahAdmin.updateVariantField(${idx}, 'colorHex', this.value)">
          </div>
          <div class="col-4 col-md-2">
            <label class="form-label small mb-1">সাইজ</label>
            <input type="text" class="form-control form-control-sm" value="${RahmahStore.escapeHtml(v.size)}"
                   placeholder="52 / 54 / Free" oninput="window.RahmahAdmin.updateVariantField(${idx}, 'size', this.value)">
          </div>
          <div class="col-4 col-md-2">
            <label class="form-label small mb-1">দাম (৳)</label>
            <input type="number" class="form-control form-control-sm" value="${RahmahStore.escapeHtml(v.price)}"
                   placeholder="অটো" oninput="window.RahmahAdmin.updateVariantField(${idx}, 'price', this.value)">
          </div>
          <div class="col-4 col-md-2">
            <label class="form-label small mb-1">স্টক</label>
            <input type="number" class="form-control form-control-sm" min="0" value="${RahmahStore.escapeHtml(v.stock)}"
                   oninput="window.RahmahAdmin.updateVariantField(${idx}, 'stock', this.value)">
          </div>
          <div class="col-12 col-md-1 text-end">
            <button type="button" class="btn btn-sm btn-outline-danger w-100" onclick="window.RahmahAdmin.removeVariant(${idx})" title="মুছুন">
              <i class="fa-solid fa-xmark"></i>
            </button>
          </div>
        </div>
      </div>
    `
      )
      .join('');
  }

  async function handleProductFormSubmit(e) {
    e.preventDefault();
    const name = $('#prodName').value.trim();
    const category = $('#prodCategory').value.trim() || $('#prodCategorySelect').value.trim() || 'বোরকা';
    const regularPrice = Number($('#prodRegularPrice').value) || 0;
    const salePrice = Number($('#prodSalePrice').value) || regularPrice;

    if (!name || salePrice <= 0) {
      showAdminToast('প্রোডাক্টের নাম ও সঠিক মূল্য দিন।', true);
      return;
    }
    if (!formImages.length) {
      showAdminToast('কমপক্ষে ১টি প্রোডাক্টের ছবির লিংক যোগ করুন।', true);
      return;
    }

    const cleanedVariants = formVariants
      .filter((v) => (v.color || '').trim() || (v.size || '').trim())
      .map((v, i) => ({
        id: v.id || `v${i + 1}`,
        color: (v.color || 'স্ট্যান্ডার্ড').trim(),
        colorHex: v.colorHex || '#0B4F43',
        size: (v.size || 'Free').trim(),
        price: Number(v.price) > 0 ? Number(v.price) : salePrice,
        stock: Math.max(0, Number(v.stock) || 0)
      }));

    if (!cleanedVariants.length) {
      cleanedVariants.push({ id: 'v1', color: 'স্ট্যান্ডার্ড', colorHex: '#0B4F43', size: 'Free', price: salePrice, stock: 10 });
    }

    const payload = {
      id: editingProductId || RahmahStore.generateProductId(),
      sku: $('#prodSku').value.trim() || 'RS-ITEM',
      name,
      category,
      badge: $('#prodBadge').value.trim(),
      regularPrice: regularPrice || salePrice,
      salePrice,
      fabric: $('#prodFabric').value.trim(),
      shortDesc: $('#prodShortDesc').value.trim(),
      description: $('#prodDesc').value.trim(),
      featured: $('#prodFeatured').checked,
      active: $('#prodActive').checked,
      images: [...formImages],
      variants: cleanedVariants,
      createdAt: editingProductId
        ? storeState.products.find((p) => p.id === editingProductId)?.createdAt || new Date().toISOString()
        : new Date().toISOString()
    };

    if (editingProductId) {
      const idx = storeState.products.findIndex((p) => p.id === editingProductId);
      if (idx >= 0) storeState.products[idx] = payload;
    } else {
      storeState.products.unshift(payload);
    }

    if (!(await persistCurrentState())) return;
    bootstrap.Modal.getInstance($('#productFormModal'))?.hide();
    populateDynamicCategoryControls();
    renderProductDigitalCounters();
    renderProductsTable();
    renderDashboard();
    showAdminToast(editingProductId ? 'প্রোডাক্ট সফলভাবে আপডেট হয়েছে!' : 'নতুন প্রোডাক্ট সফলভাবে যোগ হয়েছে!');
  }

  async function deleteProduct(id) {
    if (!confirm('আপনি কি নিশ্চিতভাবে এই প্রোডাক্টটি ডিলিট করতে চান?')) return;
    storeState.products = storeState.products.filter((p) => p.id !== id);
    if (!(await persistCurrentState())) return;
    populateDynamicCategoryControls();
    renderProductDigitalCounters();
    renderProductsTable();
    renderDashboard();
    showAdminToast('প্রোডাক্ট ডিলিট করা হয়েছে।');
  }

  // ==================== Orders Management + Digital Counter Filter + CSV/Excel + Clean A4 Print ====================

  function getFilteredOrders() {
    let list = [...(storeState.orders || [])];
    if (activeOrderFilter !== 'ALL') {
      list = list.filter((o) => o.status === activeOrderFilter);
    }
    if (orderSearchQuery.trim()) {
      const q = orderSearchQuery.trim().toLowerCase();
      list = list.filter(
        (o) =>
          (o.id || '').toLowerCase().includes(q) ||
          (o.customerName || '').toLowerCase().includes(q) ||
          (o.phone || '').toLowerCase().includes(q) ||
          (o.address || '').toLowerCase().includes(q) ||
          (o.items || []).some((it) => (it.name || '').toLowerCase().includes(q))
      );
    }
    return list;
  }

  function renderOrderDigitalCounters() {
    const box = $('#orderDigitalCounters');
    if (!box) return;
    const all = storeState.orders || [];

    const counters = [
      { key: 'ALL', label: 'সব অর্ডার', icon: 'fa-list-check', count: all.length },
      { key: 'Pending', label: 'পেন্ডিং', icon: 'fa-clock', count: all.filter((o) => o.status === 'Pending').length },
      { key: 'Confirmed', label: 'কনফার্মড', icon: 'fa-circle-check', count: all.filter((o) => o.status === 'Confirmed').length },
      { key: 'Processing', label: 'প্রস্তুত হচ্ছে', icon: 'fa-box-open', count: all.filter((o) => o.status === 'Processing').length },
      { key: 'Shipped', label: 'কুরিয়ারে', icon: 'fa-truck-fast', count: all.filter((o) => o.status === 'Shipped').length },
      { key: 'Delivered', label: 'ডেলিভারি সম্পন্ন', icon: 'fa-house-circle-check', count: all.filter((o) => o.status === 'Delivered').length },
      { key: 'Cancelled', label: 'বাতিল', icon: 'fa-ban', count: all.filter((o) => o.status === 'Cancelled').length }
    ];

    box.innerHTML = counters
      .map(
        (c) => `
      <button type="button" class="digital-counter-card ${activeOrderFilter === c.key ? 'active' : ''}" data-ofilter="${c.key}">
        <div class="dc-top">
          <span class="dc-label">${c.label}</span>
          <i class="fa-solid ${c.icon} opacity-75 small"></i>
        </div>
        <div class="dc-num">${String(c.count).padStart(2, '0')}</div>
      </button>
    `
      )
      .join('');

    box.querySelectorAll('.digital-counter-card').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeOrderFilter = btn.dataset.ofilter;
        const statusSel = $('#adminOrderStatusFilter');
        if (statusSel) statusSel.value = activeOrderFilter;
        renderOrderDigitalCounters();
        renderOrdersTable();
      });
    });
  }

  function renderOrdersTable() {
    const tbody = $('#adminOrdersBody');
    if (!tbody) return;
    const list = getFilteredOrders();

    if (!list.length) {
      tbody.innerHTML = '<tr><td colspan="6" class="text-center py-4 text-muted">কোনো অর্ডার পাওয়া যায়নি।</td></tr>';
      return;
    }

    tbody.innerHTML = list
      .map(
        (o) => `
      <tr>
        <td>
          <div class="fw-bold">${RahmahStore.escapeHtml(o.id)}</div>
          <small class="text-muted">${RahmahStore.formatDateBN(o.createdAt)}</small>
        </td>
        <td>
          <div class="fw-semibold">${RahmahStore.escapeHtml(o.customerName)}</div>
          <small class="text-muted">${RahmahStore.escapeHtml(o.phone)}</small>
        </td>
        <td>
          <div class="small">${(o.items || []).map((i) => `${RahmahStore.escapeHtml(i.name)} (${RahmahStore.escapeHtml(i.color)}, ${RahmahStore.escapeHtml(i.size)}) ×${i.qty}`).join('<br>')}</div>
        </td>
        <td class="fw-bold" style="color: var(--primary)">
          ${RahmahStore.formatBDT(o.total)}
          <div class="small text-muted fw-normal">${RahmahStore.escapeHtml(o.paymentMethod)}</div>
        </td>
        <td>
          <select class="form-select form-select-sm" style="min-width: 140px" onchange="window.RahmahAdmin.quickUpdateStatus('${RahmahStore.escapeHtml(o.id)}', this.value)">
            ${RahmahStore.ORDER_STATUSES.map(
              (s) => `<option value="${s.key}" ${o.status === s.key ? 'selected' : ''}>${s.label}</option>`
            ).join('')}
          </select>
        </td>
        <td class="text-end text-nowrap">
          <button class="btn btn-sm btn-outline-dark me-1" onclick="window.RahmahAdmin.printVoucher('${RahmahStore.escapeHtml(o.id)}')" title="A4 ভাউচার প্রিন্ট">
            <i class="fa-solid fa-print"></i>
          </button>
          <button class="btn btn-sm btn-emerald me-1" onclick="window.RahmahAdmin.viewOrder('${RahmahStore.escapeHtml(o.id)}')">
            <i class="fa-regular fa-eye me-1"></i>বিস্তারিত
          </button>
          <button class="btn btn-sm btn-outline-danger" onclick="window.RahmahAdmin.deleteOrder('${RahmahStore.escapeHtml(o.id)}')">
            <i class="fa-solid fa-trash-can"></i>
          </button>
        </td>
      </tr>
    `
      )
      .join('');
  }

  function buildOrderExportRows(orders) {
    return orders.map((o) => ({
      'Order ID': o.id,
      'Date': RahmahStore.formatDateBN(o.createdAt),
      'Customer Name': o.customerName,
      'Phone': o.phone,
      'Delivery Area': o.zoneLabel || o.zone,
      'Address': o.address,
      'Products': (o.items || []).map((i) => `${i.name} (${i.color}, Size: ${i.size}) x${i.qty}`).join(' | '),
      'Subtotal (BDT)': Number(o.subtotal) || 0,
      'Delivery Charge (BDT)': Number(o.deliveryCharge) || 0,
      'Total (BDT)': Number(o.total) || 0,
      'Payment Method': o.paymentMethod,
      'TrxID': o.trxId || '',
      'Status': o.status,
      'Customer Note': o.note || '',
      'Admin Note': o.adminNote || ''
    }));
  }

  function exportOrdersToCSV() {
    const orders = getFilteredOrders();
    if (!orders.length) {
      showAdminToast('এক্সপোর্ট করার মতো কোনো অর্ডার নেই।', true);
      return;
    }
    const rows = buildOrderExportRows(orders);
    const headers = Object.keys(rows[0]);
    const csvLines = [
      headers.map((h) => `"${h.replace(/"/g, '""')}"`).join(','),
      ...rows.map((r) => headers.map((h) => `"${String(r[h] ?? '').replace(/"/g, '""')}"`).join(','))
    ];
    // UTF-8 BOM for perfect Bengali rendering in Excel
    const blob = new Blob(['\uFEFF' + csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rahmah-shop-orders-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showAdminToast(`${orders.length}টি অর্ডার CSV ফরম্যাটে এক্সপোর্ট হয়েছে!`);
  }

  function exportOrdersToExcel() {
    const orders = getFilteredOrders();
    if (!orders.length) {
      showAdminToast('এক্সপোর্ট করার মতো কোনো অর্ডার নেই।', true);
      return;
    }
    const rows = buildOrderExportRows(orders);
    const filename = `rahmah-shop-orders-${new Date().toISOString().slice(0, 10)}.xlsx`;

    if (typeof XLSX !== 'undefined') {
      const ws = XLSX.utils.json_to_sheet(rows);
      ws['!cols'] = [
        { wch: 16 }, { wch: 20 }, { wch: 22 }, { wch: 16 }, { wch: 22 },
        { wch: 32 }, { wch: 42 }, { wch: 14 }, { wch: 14 }, { wch: 14 },
        { wch: 18 }, { wch: 16 }, { wch: 14 }, { wch: 22 }, { wch: 24 }
      ];
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Orders');
      XLSX.writeFile(wb, filename);
      showAdminToast(`${orders.length}টি অর্ডার Excel (.xlsx) ফরম্যাটে এক্সপোর্ট হয়েছে!`);
    } else {
      exportOrdersToCSV();
    }
  }

  /**
   * Dedicated Clean A4 Voucher / Receipt Printer
   * Opens a clean isolated print document formatted strictly for A4 portrait with ZERO extra text or UI clutter.
   */
  function printCleanA4Voucher(orderId) {
    const order = (storeState.orders || []).find((o) => o.id === orderId);
    if (!order) return;
    const s = storeState.settings;
    const logoAbsUrl = new URL('assets/images/logo.jpg', window.location.href).href;

    const rowsHtml = (order.items || [])
      .map(
        (it, i) => `
        <tr>
          <td style="text-align:center;">${i + 1}</td>
          <td>
            <div style="font-weight:600;color:#1A2421;">${RahmahStore.escapeHtml(it.name)}</div>
            <div style="font-size:12px;color:#5A6B66;">কালার: ${RahmahStore.escapeHtml(it.color)} | সাইজ: ${RahmahStore.escapeHtml(it.size)}</div>
          </td>
          <td style="text-align:center;font-weight:600;">${it.qty}</td>
          <td style="text-align:right;">${RahmahStore.formatBDT(it.price)}</td>
          <td style="text-align:right;font-weight:700;">${RahmahStore.formatBDT(it.price * it.qty)}</td>
        </tr>
      `
      )
      .join('');

    const printWin = window.open('', '_blank', 'width=900,height=1000');
    if (!printWin) {
      showAdminToast('প্রিন্ট পপ-আপ ব্লক করা আছে। ব্রাউজার থেকে পপ-আপ Allow করুন।', true);
      return;
    }

    printWin.document.write(`<!DOCTYPE html>
<html lang="bn">
<head>
  <meta charset="UTF-8">
  <title>Invoice - ${RahmahStore.escapeHtml(order.id)}</title>
  <link href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600;700&display=swap" rel="stylesheet">
  <style>
    @page { size: A4 portrait; margin: 12mm; }
    * { box-sizing: border-box; }
    body {
      font-family: 'Hind Siliguri', sans-serif;
      color: #1A2421;
      margin: 0;
      padding: 0;
      background: #fff;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .voucher-sheet {
      width: 100%;
      max-width: 186mm;
      margin: 0 auto;
      border: 1.5px solid #0B4F43;
      border-radius: 10px;
      padding: 22px 26px;
    }
    .v-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-bottom: 2px solid #C5A059;
      padding-bottom: 14px;
      margin-bottom: 18px;
    }
    .v-brand { display: flex; align-items: center; gap: 14px; }
    .v-brand img {
      width: 64px; height: 64px; border-radius: 50%; object-fit: cover;
      border: 2px solid #C5A059;
    }
    .v-brand h1 { margin: 0; font-size: 22px; color: #07332B; }
    .v-brand p { margin: 2px 0 0; font-size: 12.5px; color: #4A5A55; }
    .v-invoice-meta { text-align: right; }
    .v-badge {
      display: inline-block;
      background: #0B4F43;
      color: #fff;
      padding: 4px 12px;
      border-radius: 6px;
      font-weight: 700;
      font-size: 13px;
      letter-spacing: 0.04em;
      margin-bottom: 6px;
    }
    .v-meta-line { font-size: 12.5px; color: #333; margin: 2px 0; }
    .v-info-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 16px;
      margin-bottom: 18px;
    }
    .v-box {
      background: #FAF8F3;
      border: 1px solid #DFDDD4;
      border-radius: 8px;
      padding: 12px 14px;
      font-size: 13px;
      line-height: 1.55;
    }
    .v-box-title {
      font-size: 12px;
      font-weight: 700;
      text-transform: uppercase;
      color: #0B4F43;
      border-bottom: 1px solid #E5E0D2;
      padding-bottom: 4px;
      margin-bottom: 6px;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 16px;
      font-size: 13.5px;
    }
    thead th {
      background: #0B4F43;
      color: #fff;
      padding: 9px 10px;
      text-align: left;
      font-weight: 600;
    }
    tbody td {
      padding: 9px 10px;
      border-bottom: 1px solid #E4E8E6;
      vertical-align: middle;
    }
    .v-totals {
      width: 280px;
      margin-left: auto;
      font-size: 13.5px;
    }
    .v-total-row {
      display: flex;
      justify-content: space-between;
      padding: 5px 8px;
      border-bottom: 1px dashed #DCE2DF;
    }
    .v-total-grand {
      display: flex;
      justify-content: space-between;
      padding: 9px 10px;
      margin-top: 6px;
      background: #E9F3F0;
      border: 1px solid #0B4F43;
      border-radius: 6px;
      font-size: 16px;
      font-weight: 700;
      color: #07332B;
    }
    .v-footer {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      margin-top: 34px;
      padding-top: 14px;
      border-top: 1px solid #E4E8E6;
      font-size: 12px;
      color: #555;
    }
    .v-sign-line {
      width: 160px;
      border-top: 1px solid #333;
      text-align: center;
      padding-top: 5px;
      font-weight: 600;
      color: #1A2421;
    }
  </style>
</head>
<body>
  <div class="voucher-sheet">
    <div class="v-header">
      <div class="v-brand">
        <img src="${logoAbsUrl}" alt="Logo">
        <div>
          <h1>${RahmahStore.escapeHtml(s.shopName)}</h1>
          <p>${RahmahStore.escapeHtml(s.groupName)} • ${RahmahStore.escapeHtml(s.address)}</p>
          <p>মোবাইল / WhatsApp: ${RahmahStore.escapeHtml(s.phone)}</p>
        </div>
      </div>
      <div class="v-invoice-meta">
        <div class="v-badge">ORDER VOUCHER</div>
        <div class="v-meta-line"><strong>অর্ডার আইডি:</strong> ${RahmahStore.escapeHtml(order.id)}</div>
        <div class="v-meta-line"><strong>তারিখ:</strong> ${RahmahStore.formatDateBN(order.createdAt)}</div>
        <div class="v-meta-line"><strong>স্ট্যাটাস:</strong> ${RahmahStore.escapeHtml(order.status)}</div>
      </div>
    </div>

    <div class="v-info-grid">
      <div class="v-box">
        <div class="v-box-title">কাস্টমারের তথ্য</div>
        <div><strong>নাম:</strong> ${RahmahStore.escapeHtml(order.customerName)}</div>
        <div><strong>মোবাইল:</strong> ${RahmahStore.escapeHtml(order.phone)}</div>
        <div><strong>ঠিকানা:</strong> ${RahmahStore.escapeHtml(order.address)}</div>
        <div><strong>এরিয়া:</strong> ${RahmahStore.escapeHtml(order.zoneLabel || order.zone)}</div>
      </div>
      <div class="v-box">
        <div class="v-box-title">পেমেন্ট ও ডেলিভারি বিবরণ</div>
        <div><strong>পেমেন্ট মাধ্যম:</strong> ${RahmahStore.escapeHtml(order.paymentMethod)}</div>
        ${order.trxId ? `<div><strong>TrxID:</strong> ${RahmahStore.escapeHtml(order.trxId)}</div>` : ''}
        <div><strong>নোট:</strong> ${RahmahStore.escapeHtml(order.note || '—')}</div>
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th style="width:42px;text-align:center;">#</th>
          <th>প্রোডাক্ট ও ভেরিয়েন্ট</th>
          <th style="width:70px;text-align:center;">পরিমাণ</th>
          <th style="width:100px;text-align:right;">একক দাম</th>
          <th style="width:110px;text-align:right;">মোট</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>

    <div class="v-totals">
      <div class="v-total-row"><span>সাবটোটাল</span><strong>${RahmahStore.formatBDT(order.subtotal)}</strong></div>
      <div class="v-total-row"><span>ডেলিভারি চার্জ</span><strong>${RahmahStore.formatBDT(order.deliveryCharge)}</strong></div>
      <div class="v-total-grand"><span>সর্বমোট বিল</span><span>${RahmahStore.formatBDT(order.total)}</span></div>
    </div>

    <div class="v-footer">
      <div>
        <strong>জাযাকাল্লাহু খাইরান!</strong> ${RahmahStore.escapeHtml(s.shopName)}-এ অর্ডার করার জন্য আন্তরিক ধন্যবাদ।
      </div>
      <div class="v-sign-line">অনুমোদিত স্বাক্ষর</div>
    </div>
  </div>
  <script>
    window.onload = function() {
      setTimeout(function() {
        window.focus();
        window.print();
      }, 350);
    };
  </script>
</body>
</html>`);
    printWin.document.close();
  }

  async function quickUpdateStatus(orderId, newStatus) {
    const order = storeState.orders.find((o) => o.id === orderId);
    if (!order) return;
    order.status = newStatus;
    order.updatedAt = new Date().toISOString();
    if (!(await persistCurrentState())) return;
    renderOrderDigitalCounters();
    renderDashboard();
    showAdminToast(`অর্ডার ${orderId} এর স্ট্যাটাস "${newStatus}" করা হয়েছে।`);
  }

  function viewOrderDetails(orderId) {
    const order = storeState.orders.find((o) => o.id === orderId);
    if (!order) return;
    viewingOrderId = orderId;

    const cleanWa = (order.phone || '').replace(/\D/g, '');
    const waNum = cleanWa.startsWith('88') ? cleanWa : '88' + cleanWa;

    $('#orderDetailModalBody').innerHTML = `
      <div class="d-flex justify-content-between align-items-center border-bottom pb-3 mb-3">
        <div class="d-flex align-items-center gap-3">
          <img src="assets/images/logo.jpg" width="54" height="54" class="rounded-circle border border-warning" alt="Logo">
          <div>
            <h5 class="mb-0 fw-bold" style="color: var(--primary-dark)">${RahmahStore.escapeHtml(storeState.settings.shopName)}</h5>
            <small class="text-muted">${RahmahStore.escapeHtml(storeState.settings.address)} | ${RahmahStore.escapeHtml(storeState.settings.phone)}</small>
          </div>
        </div>
        <div class="text-end">
          <div class="fw-bold fs-5">${RahmahStore.escapeHtml(order.id)}</div>
          <span class="status-pill status-${RahmahStore.escapeHtml(order.status)}">${RahmahStore.escapeHtml(order.status)}</span>
        </div>
      </div>

      <div class="row g-3 mb-4">
        <div class="col-md-6">
          <div class="p-3 rounded-3 bg-light border h-100">
            <h6 class="fw-bold mb-2" style="color: var(--primary)">কাস্টমারের বিস্তারিত</h6>
            <div class="mb-1"><strong>নাম:</strong> ${RahmahStore.escapeHtml(order.customerName)}</div>
            <div class="mb-1">
              <strong>মোবাইল:</strong> ${RahmahStore.escapeHtml(order.phone)}
              <a href="tel:${RahmahStore.escapeHtml(order.phone)}" class="btn btn-sm btn-outline-primary py-0 px-2 ms-1"><i class="fa-solid fa-phone"></i></a>
              <a href="https://wa.me/${waNum}" target="_blank" class="btn btn-sm btn-outline-success py-0 px-2"><i class="fa-brands fa-whatsapp"></i></a>
            </div>
            <div class="mb-1"><strong>ডেলিভারি এরিয়া:</strong> ${RahmahStore.escapeHtml(order.zoneLabel || order.zone)}</div>
            <div class="mb-1"><strong>পূর্ণ ঠিকানা:</strong> ${RahmahStore.escapeHtml(order.address)}</div>
            ${order.note ? `<div><strong>কাস্টমার নোট:</strong> ${RahmahStore.escapeHtml(order.note)}</div>` : ''}
          </div>
        </div>
        <div class="col-md-6">
          <div class="p-3 rounded-3 bg-light border h-100">
            <h6 class="fw-bold mb-2" style="color: var(--primary)">অর্ডার ও পেমেন্ট তথ্য</h6>
            <div class="mb-1"><strong>অর্ডার সময়:</strong> ${RahmahStore.formatDateBN(order.createdAt)}</div>
            <div class="mb-1"><strong>সর্বশেষ আপডেট:</strong> ${RahmahStore.formatDateBN(order.updatedAt)}</div>
            <div class="mb-1"><strong>পেমেন্ট মাধ্যম:</strong> ${RahmahStore.escapeHtml(order.paymentMethod)}</div>
            ${order.trxId ? `<div class="mb-1"><strong>TrxID:</strong> <code>${RahmahStore.escapeHtml(order.trxId)}</code></div>` : ''}
            <div class="mt-2 pt-2 border-top fw-bold fs-5" style="color: var(--primary)">সর্বমোট বিল: ${RahmahStore.formatBDT(order.total)}</div>
          </div>
        </div>
      </div>

      <h6 class="fw-bold mb-2">প্রোডাক্ট তালিকা</h6>
      <div class="table-responsive">
        <table class="table table-bordered align-middle small">
          <thead class="table-light">
            <tr>
              <th>প্রোডাক্ট</th>
              <th>ভেরিয়েন্ট</th>
              <th class="text-center">পরিমাণ</th>
              <th class="text-end">একক দাম</th>
              <th class="text-end">মোট</th>
            </tr>
          </thead>
          <tbody>
            ${(order.items || [])
              .map(
                (it) => `
              <tr>
                <td>
                  <div class="d-flex align-items-center gap-2">
                    <img src="${RahmahStore.escapeHtml(it.image)}" width="40" height="48" class="rounded object-fit-cover border" onerror="this.src='assets/images/logo.jpg'">
                    <span class="fw-semibold">${RahmahStore.escapeHtml(it.name)}</span>
                  </div>
                </td>
                <td>${RahmahStore.escapeHtml(it.color)} / সাইজ: ${RahmahStore.escapeHtml(it.size)}</td>
                <td class="text-center fw-bold">${it.qty}</td>
                <td class="text-end">${RahmahStore.formatBDT(it.price)}</td>
                <td class="text-end fw-bold">${RahmahStore.formatBDT(it.price * it.qty)}</td>
              </tr>
            `
              )
              .join('')}
          </tbody>
          <tfoot>
            <tr>
              <td colspan="4" class="text-end">সাবটোটাল</td>
              <td class="text-end fw-semibold">${RahmahStore.formatBDT(order.subtotal)}</td>
            </tr>
            <tr>
              <td colspan="4" class="text-end">ডেলিভারি চার্জ</td>
              <td class="text-end fw-semibold">${RahmahStore.formatBDT(order.deliveryCharge)}</td>
            </tr>
            <tr class="table-success">
              <td colspan="4" class="text-end fw-bold">সর্বমোট</td>
              <td class="text-end fw-bold">${RahmahStore.formatBDT(order.total)}</td>
            </tr>
          </tfoot>
        </table>
      </div>

      <div class="p-3 rounded-3 bg-light border mt-3">
        <div class="row g-2 align-items-end">
          <div class="col-md-4">
            <label class="form-label small fw-bold">স্ট্যাটাস পরিবর্তন করুন</label>
            <select id="modalOrderStatusSelect" class="form-select">
              ${RahmahStore.ORDER_STATUSES.map(
                (s) => `<option value="${s.key}" ${order.status === s.key ? 'selected' : ''}>${s.label}</option>`
              ).join('')}
            </select>
          </div>
          <div class="col-md-5">
            <label class="form-label small fw-bold">কাস্টমারের জন্য ট্র্যাকিং নোট</label>
            <input type="text" id="modalOrderAdminNote" class="form-control" value="${RahmahStore.escapeHtml(order.adminNote || '')}" placeholder="যেমন: Steadfast কুরিয়ারে পাঠানো হয়েছে...">
          </div>
          <div class="col-md-3">
            <button type="button" class="btn btn-emerald w-100" id="saveOrderStatusModalBtn">আপডেট সেভ করুন</button>
          </div>
        </div>
      </div>
    `;

    $('#saveOrderStatusModalBtn').onclick = async () => {
      order.status = $('#modalOrderStatusSelect').value;
      order.adminNote = $('#modalOrderAdminNote').value.trim();
      order.updatedAt = new Date().toISOString();
      if (!(await persistCurrentState())) return;
      renderOrderDigitalCounters();
      renderOrdersTable();
      renderDashboard();
      bootstrap.Modal.getInstance($('#orderDetailModal'))?.hide();
      showAdminToast(`অর্ডার ${order.id} আপডেট করা হয়েছে!`);
    };

    bootstrap.Modal.getOrCreateInstance($('#orderDetailModal')).show();
  }

  async function deleteOrder(orderId) {
    if (!confirm(`অর্ডার ${orderId} ডিলিট করতে চান?`)) return;
    storeState.orders = storeState.orders.filter((o) => o.id !== orderId);
    if (!(await persistCurrentState())) return;
    renderOrderDigitalCounters();
    renderOrdersTable();
    renderDashboard();
    showAdminToast('অর্ডার ডিলিট করা হয়েছে।');
  }

  // ==================== Settings & Backup ====================

  function populateSettingsForm() {
    const s = storeState.settings;
    $('#setShopName').value = s.shopName || '';
    $('#setPhone').value = s.phone || '';
    $('#setWhatsapp').value = s.whatsapp || '';
    $('#setAddress').value = s.address || '';
    $('#setAnnouncement').value = s.announcement || '';
    $('#setDeliveryCumilla').value = s.deliveryCumilla || 60;
    $('#setDeliveryDhaka').value = s.deliveryDhaka || 80;
    $('#setDeliveryOutside').value = s.deliveryOutside || 130;
    $('#setBkash').value = s.bkashNumber || '';
    $('#setNagad').value = s.nagadNumber || '';
  }

  async function handleSettingsSubmit(e) {
    e.preventDefault();
    storeState.settings = {
      ...storeState.settings,
      shopName: $('#setShopName').value.trim() || 'Rahmah Shop',
      phone: $('#setPhone').value.trim(),
      whatsapp: $('#setWhatsapp').value.trim(),
      address: $('#setAddress').value.trim(),
      announcement: $('#setAnnouncement').value.trim(),
      deliveryCumilla: Number($('#setDeliveryCumilla').value) || 60,
      deliveryDhaka: Number($('#setDeliveryDhaka').value) || 80,
      deliveryOutside: Number($('#setDeliveryOutside').value) || 130,
      bkashNumber: $('#setBkash').value.trim(),
      nagadNumber: $('#setNagad').value.trim()
    };
    if (!(await persistCurrentState())) return;
    showAdminToast('শপ সেটিংস সফলভাবে সংরক্ষণ করা হয়েছে!');
  }

  function exportJsonBackup() {
    const blob = new Blob([JSON.stringify(storeState, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rahmah-shop-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function importJsonBackup(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (ev) => {
      try {
        const parsed = JSON.parse(ev.target.result);
        if (!Array.isArray(parsed.products) || !Array.isArray(parsed.orders)) {
          throw new Error('Invalid format');
        }
        // Keep the currently loaded cloud revision when importing older JSON backups.
        storeState = {
          ...parsed,
          revision: Number(storeState?.revision) || 0,
          updatedAt: storeState?.updatedAt || ''
        };
        if (!(await persistCurrentState())) return;
        renderAll();
        showAdminToast('ব্যাকআপ ডেটা সফলভাবে ইমপোর্ট করা হয়েছে!');
      } catch (_) {
        showAdminToast('ফাইলটি সঠিক JSON ব্যাকআপ নয়।', true);
      }
    };
    reader.readAsText(file);
  }

  function renderAll() {
    updateSyncBadge();
    populateDynamicCategoryControls();
    renderDashboard();
    renderProductDigitalCounters();
    renderProductsTable();
    renderOrderDigitalCounters();
    renderOrdersTable();
    populateSettingsForm();
  }

  async function init() {
    storeState = RahmahStore.readLocalState();

    $('#adminLoginForm')?.addEventListener('submit', handleLogin);
    $('#adminLogoutBtn')?.addEventListener('click', handleLogout);

    const adminPassInput = $('#adminPassInput');
    const toggleAdminPass = $('#toggleAdminPass');
    toggleAdminPass?.addEventListener('click', () => {
      if (!adminPassInput) return;
      const reveal = adminPassInput.type === 'password';
      adminPassInput.type = reveal ? 'text' : 'password';
      toggleAdminPass.innerHTML = reveal
        ? '<i class="fa-solid fa-eye-slash" aria-hidden="true"></i>'
        : '<i class="fa-solid fa-eye" aria-hidden="true"></i>';
      toggleAdminPass.setAttribute('aria-label', reveal ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখান');
      toggleAdminPass.setAttribute('aria-pressed', String(reveal));
    });

    $$('.admin-nav-btn').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    // Product controls
    $('#openAddProductBtn')?.addEventListener('click', () => openProductFormModal(null));
    $('#prodCategorySelect')?.addEventListener('change', (e) => {
      if (e.target.value) $('#prodCategory').value = e.target.value;
    });
    $('#addImageUrlBtn')?.addEventListener('click', addImageUrlsFromInput);
    $('#addVariantRowBtn')?.addEventListener('click', () => {
      formVariants.push({ id: 'v' + Date.now(), color: '', colorHex: '#0B4F43', size: '54', price: '', stock: 10 });
      renderVariantBuilderRows();
    });
    $('#presetSizesBtn')?.addEventListener('click', () => {
      const baseColor = formVariants[0]?.color || 'জেট ব্ল্যাক';
      const baseHex = formVariants[0]?.colorHex || '#181818';
      ['50', '52', '54', '56'].forEach((sz) => {
        if (!formVariants.some((v) => v.color === baseColor && v.size === sz)) {
          formVariants.push({ id: 'v' + Math.random().toString(36).slice(2, 6), color: baseColor, colorHex: baseHex, size: sz, price: '', stock: 10 });
        }
      });
      renderVariantBuilderRows();
    });

    $('#productForm')?.addEventListener('submit', handleProductFormSubmit);
    $('#adminProductSearch')?.addEventListener('input', renderProductsTable);
    $('#adminProductCategoryFilter')?.addEventListener('change', (e) => {
      activeProductCategory = e.target.value;
      renderProductsTable();
    });

    // Order controls
    $('#adminOrderStatusFilter')?.addEventListener('change', (e) => {
      activeOrderFilter = e.target.value;
      renderOrderDigitalCounters();
      renderOrdersTable();
    });
    $('#adminOrderSearch')?.addEventListener('input', (e) => {
      orderSearchQuery = e.target.value;
      renderOrdersTable();
    });
    $('#exportOrdersCsvBtn')?.addEventListener('click', exportOrdersToCSV);
    $('#exportOrdersExcelBtn')?.addEventListener('click', exportOrdersToExcel);
    $('#printInvoiceBtn')?.addEventListener('click', () => {
      if (viewingOrderId) printCleanA4Voucher(viewingOrderId);
    });

    // Settings controls
    $('#settingsForm')?.addEventListener('submit', handleSettingsSubmit);
    $('#exportBackupBtn')?.addEventListener('click', exportJsonBackup);
    $('#importBackupInput')?.addEventListener('change', (e) => importJsonBackup(e.target.files[0]));
    $('#resetDemoBtn')?.addEventListener('click', async () => {
      if (!confirm('সব ডেটা রিসেট করে ডিফল্ট ডেমো ডেটা ফিরিয়ে আনতে চান?')) return;
      storeState = {
        ...RahmahStore.createDefaultState(),
        revision: Number(storeState?.revision) || 0,
        updatedAt: storeState?.updatedAt || ''
      };
      if (!(await persistCurrentState())) return;
      renderAll();
      showAdminToast('ডেমো ডেটা রিসেট করা হয়েছে।');
    });

    await checkAuth();
    hidePreloader();

    // Refresh cloud data periodically so other admin sessions see changes without reopening the page.
    window.setInterval(async () => {
      if (!RahmahStore.isCloudSyncActive() || document.querySelector('.modal.show')) return;
      if (!(await RahmahStore.checkAdminSession())) return;
      const latest = await RahmahStore.loadAdminState();
      if (latest.updatedAt && latest.updatedAt !== storeState.updatedAt) {
        storeState = latest;
        renderAll();
      }
    }, 20000);
  }

  window.RahmahAdmin = {
    editProduct: (id) => {
      const p = storeState.products.find((x) => x.id === id);
      if (p) openProductFormModal(p);
    },
    deleteProduct,
    makeCoverImage: (idx) => {
      if (idx <= 0 || idx >= formImages.length) return;
      const [chosen] = formImages.splice(idx, 1);
      formImages.unshift(chosen);
      renderImagePreviewGrid();
    },
    removeImage: (idx) => {
      formImages.splice(idx, 1);
      renderImagePreviewGrid();
    },
    updateVariantField: (idx, field, val) => {
      if (formVariants[idx]) formVariants[idx][field] = val;
    },
    removeVariant: (idx) => {
      formVariants.splice(idx, 1);
      renderVariantBuilderRows();
    },
    quickUpdateStatus,
    viewOrder: viewOrderDetails,
    printVoucher: printCleanA4Voucher,
    deleteOrder
  };

  document.addEventListener('DOMContentLoaded', init);
})();
