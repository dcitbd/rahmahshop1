/**
 * Rahmah Shop — Dynamic Storefront Controller
 * Handles: Hero Auto-Slider, Category/Search/Sort, Auto-Sliding Product Cards,
 * Shareable Product Details (?product=ID), Variant Selector, Dynamic Cart,
 * Guest Checkout, Order Receipt, and Dynamic Order Tracking.
 */

(function () {
  'use strict';

  let storeState = null;
  let cart = [];
  let activeCategory = 'ALL';
  let searchQuery = '';
  let sortMode = 'featured';

  // Product Detail Modal state
  let currentProduct = null;
  let currentDetailSlideIdx = 0;
  let detailSlideTimer = null;
  let selectedColor = '';
  let selectedSize = '';
  let detailQty = 1;

  // Checkout state ('cart' or 'direct')
  let checkoutMode = 'cart';
  let directOrderItem = null;

  // Auto-slide timers
  let heroTimer = null;
  let cardSlideTimer = null;

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  function showToast(message, icon = 'fa-circle-check') {
    const container = $('#toastContainer');
    if (!container) return;
    const el = document.createElement('div');
    el.className = 'rahmah-toast';
    el.innerHTML = `<i class="fa-solid ${icon}" style="color: var(--gold-light)"></i><span>${RahmahStore.escapeHtml(message)}</span>`;
    container.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateX(35px)';
      el.style.transition = 'all 0.3s ease';
      setTimeout(() => el.remove(), 320);
    }, 3000);
  }

  function applySettingsToUI() {
    const s = storeState.settings;
    $$('.dyn-shop-name').forEach((el) => (el.textContent = s.shopName));
    $$('.dyn-group-name').forEach((el) => (el.textContent = s.groupName));
    $$('.dyn-phone').forEach((el) => (el.textContent = s.phone));
    $$('.dyn-address').forEach((el) => (el.textContent = s.address));
    const ann = $('#announcementText');
    if (ann) ann.textContent = s.announcement;

    const waUrl = `https://wa.me/${(s.whatsapp || '8801331109853').replace(/\D/g, '')}`;
    $$('.dyn-wa-link').forEach((el) => (el.href = waUrl));
    $$('.dyn-fb-link').forEach((el) => (el.href = s.facebookUrl));
    $$('.dyn-tel-link').forEach((el) => (el.href = `tel:${s.phone.replace(/\s+/g, '')}`));

    // Delivery option labels
    const zoneSelect = $('#checkoutZone');
    if (zoneSelect) {
      zoneSelect.innerHTML = `
        <option value="cumilla">কুমিল্লা সিটি / বরুড়া — ${RahmahStore.formatBDT(s.deliveryCumilla)}</option>
        <option value="dhaka">ঢাকা সিটি — ${RahmahStore.formatBDT(s.deliveryDhaka)}</option>
        <option value="outside">সারা বাংলাদেশ (হোম ডেলিভারি) — ${RahmahStore.formatBDT(s.deliveryOutside)}</option>
      `;
    }
    const payHint = $('#mobilePayHint');
    if (payHint) {
      payHint.textContent = `bKash: ${s.bkashNumber} | Nagad: ${s.nagadNumber} (Send Money করে TrxID দিন)`;
    }
  }

  function getActiveProducts() {
    return (storeState.products || []).filter((p) => p.active !== false);
  }

  function getUniqueCategories() {
    const cats = new Set();
    getActiveProducts().forEach((p) => {
      if (p.category) cats.add(p.category);
    });
    return ['ALL', ...Array.from(cats)];
  }

  function renderCategoryPills() {
    const wrap = $('#categoryPills');
    if (!wrap) return;
    const cats = getUniqueCategories();
    wrap.innerHTML = cats
      .map(
        (c) => `
      <button type="button" class="cat-pill ${activeCategory === c ? 'active' : ''}" data-cat="${RahmahStore.escapeHtml(c)}">
        ${c === 'ALL' ? 'সব কালেকশন' : RahmahStore.escapeHtml(c)}
      </button>
    `
      )
      .join('');

    wrap.querySelectorAll('.cat-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeCategory = btn.dataset.cat;
        renderCategoryPills();
        renderProductGrid();
      });
    });
  }

  function setupHeroSlider() {
    const viewport = $('#heroSliderViewport');
    const titleEl = $('#heroSlideTitle');
    const priceEl = $('#heroSlidePrice');
    const viewBtn = $('#heroSlideBtn');
    if (!viewport) return;

    const featured = getActiveProducts().filter((p) => p.featured);
    const slides = featured.length ? featured : getActiveProducts();
    if (!slides.length) return;

    viewport.querySelectorAll('.hero-slide-img').forEach((el) => el.remove());

    slides.forEach((p, idx) => {
      const img = document.createElement('img');
      img.src = (p.images && p.images[0]) || 'assets/images/logo.jpg';
      img.alt = p.name;
      img.className = `hero-slide-img ${idx === 0 ? 'active' : ''}`;
      img.onerror = function () {
        this.src = 'assets/images/logo.jpg';
      };
      viewport.insertBefore(img, viewport.firstChild);
    });

    let idx = 0;
    function updateHeroCaption(i) {
      const p = slides[i];
      if (!p) return;
      if (titleEl) titleEl.textContent = p.name;
      if (priceEl) priceEl.textContent = RahmahStore.formatBDT(p.salePrice || p.regularPrice);
      if (viewBtn) {
        viewBtn.onclick = () => openProductDetail(p.id);
      }
    }

    updateHeroCaption(0);
    if (heroTimer) clearInterval(heroTimer);
    heroTimer = setInterval(() => {
      const imgs = viewport.querySelectorAll('.hero-slide-img');
      if (imgs.length <= 1) return;
      imgs[idx].classList.remove('active');
      idx = (idx + 1) % imgs.length;
      imgs[idx].classList.add('active');
      updateHeroCaption(idx);
    }, 3800);
  }

  function getFilteredProducts() {
    let list = getActiveProducts();
    if (activeCategory !== 'ALL') {
      list = list.filter((p) => p.category === activeCategory);
    }
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      list = list.filter(
        (p) =>
          (p.name || '').toLowerCase().includes(q) ||
          (p.category || '').toLowerCase().includes(q) ||
          (p.shortDesc || '').toLowerCase().includes(q) ||
          (p.sku || '').toLowerCase().includes(q)
      );
    }
    if (sortMode === 'price-asc') {
      list = [...list].sort((a, b) => (a.salePrice || a.regularPrice) - (b.salePrice || b.regularPrice));
    } else if (sortMode === 'price-desc') {
      list = [...list].sort((a, b) => (b.salePrice || b.regularPrice) - (a.salePrice || a.regularPrice));
    } else if (sortMode === 'newest') {
      list = [...list].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    }
    return list;
  }

  function renderProductGrid() {
    const grid = $('#productGrid');
    const countEl = $('#productCountLabel');
    if (!grid) return;

    const list = getFilteredProducts();
    if (countEl) countEl.textContent = `মোট ${list.length}টি প্রোডাক্ট`;

    if (!list.length) {
      grid.innerHTML = `
        <div class="col-12">
          <div class="text-center py-5 bg-white rounded-4 border">
            <i class="fa-solid fa-bag-shopping fa-3x mb-3" style="color: var(--gold)"></i>
            <h5 class="fw-bold">কোনো প্রোডাক্ট পাওয়া যায়নি</h5>
            <p class="text-muted mb-3">অনুগ্রহ করে অন্য ক্যাটাগরি বা সার্চ কীওয়ার্ড চেষ্টা করুন।</p>
            <button class="btn btn-emerald" id="resetFilterBtn">সব প্রোডাক্ট দেখুন</button>
          </div>
        </div>
      `;
      const resetBtn = $('#resetFilterBtn');
      if (resetBtn) {
        resetBtn.onclick = () => {
          activeCategory = 'ALL';
          searchQuery = '';
          const sInput = $('#shopSearchInput');
          if (sInput) sInput.value = '';
          renderCategoryPills();
          renderProductGrid();
        };
      }
      return;
    }

    grid.innerHTML = list
      .map((p) => {
        const imgs = p.images && p.images.length ? p.images : ['assets/images/logo.jpg'];
        const sale = Number(p.salePrice) || Number(p.regularPrice) || 0;
        const reg = Number(p.regularPrice) || sale;
        const discountPct = reg > sale ? Math.round(((reg - sale) / reg) * 100) : 0;

        // Unique variant colors
        const colorMap = new Map();
        (p.variants || []).forEach((v) => {
          if (v.color && !colorMap.has(v.color)) {
            colorMap.set(v.color, v.colorHex || '#0B4F43');
          }
        });

        const totalStock = (p.variants || []).reduce((acc, v) => acc + (Number(v.stock) || 0), 0);

        return `
        <div class="col-12 col-sm-6 col-lg-3 reveal visible">
          <article class="product-card" data-product-id="${RahmahStore.escapeHtml(p.id)}" data-slide-idx="0" data-slide-count="${imgs.length}">
            <div class="product-media-box" onclick="window.RahmahApp.openProduct('${RahmahStore.escapeHtml(p.id)}')">
              ${imgs
                .map(
                  (src, i) => `
                <img src="${RahmahStore.escapeHtml(src)}" alt="${RahmahStore.escapeHtml(p.name)}"
                     class="product-slide-img ${i === 0 ? 'active' : ''}" loading="lazy"
                     onerror="this.src='assets/images/logo.jpg'">
              `
                )
                .join('')}

              <div class="product-badges">
                ${p.badge ? `<span class="p-badge p-badge-gold">${RahmahStore.escapeHtml(p.badge)}</span>` : ''}
                ${discountPct > 0 ? `<span class="p-badge p-badge-discount">-${discountPct}% ছাড়</span>` : ''}
                ${totalStock <= 0 ? `<span class="p-badge p-badge-emerald">স্টক আউট</span>` : ''}
              </div>

              <div class="product-quick-actions" onclick="event.stopPropagation()">
                <button type="button" class="quick-icon-btn" title="বিস্তারিত দেখুন" onclick="window.RahmahApp.openProduct('${RahmahStore.escapeHtml(p.id)}')">
                  <i class="fa-regular fa-eye"></i>
                </button>
                <button type="button" class="quick-icon-btn" title="শেয়ার করুন" onclick="window.RahmahApp.shareProductLink('${RahmahStore.escapeHtml(p.id)}')">
                  <i class="fa-solid fa-share-nodes"></i>
                </button>
              </div>

              ${
                imgs.length > 1
                  ? `<div class="card-slide-dots">
                      ${imgs.map((_, i) => `<span class="card-slide-dot ${i === 0 ? 'active' : ''}"></span>`).join('')}
                    </div>`
                  : ''
              }
            </div>

            <div class="product-body">
              <span class="product-cat-label">${RahmahStore.escapeHtml(p.category || 'বোরকা')}</span>
              <h3 class="product-title" onclick="window.RahmahApp.openProduct('${RahmahStore.escapeHtml(p.id)}')">${RahmahStore.escapeHtml(p.name)}</h3>

              <div class="variant-dots-row">
                ${Array.from(colorMap.entries())
                  .slice(0, 5)
                  .map(
                    ([name, hex]) =>
                      `<span class="v-color-dot" style="background:${RahmahStore.escapeHtml(hex)}" title="${RahmahStore.escapeHtml(name)}"></span>`
                  )
                  .join('')}
                <span class="small text-muted ms-1">${(p.variants || []).length} ভেরিয়েন্ট</span>
              </div>

              <div class="price-row">
                <span class="price-current">${RahmahStore.formatBDT(sale)}</span>
                ${reg > sale ? `<span class="price-old">${RahmahStore.formatBDT(reg)}</span>` : ''}
              </div>

              <div class="product-card-footer">
                <button type="button" class="btn btn-outline-emerald" onclick="window.RahmahApp.quickAddToCart('${RahmahStore.escapeHtml(p.id)}')" ${totalStock <= 0 ? 'disabled' : ''}>
                  <i class="fa-solid fa-cart-plus me-1"></i>কার্ট
                </button>
                <button type="button" class="btn btn-emerald" onclick="window.RahmahApp.openProduct('${RahmahStore.escapeHtml(p.id)}')">
                  <i class="fa-solid fa-bag-shopping me-1"></i>অর্ডার
                </button>
              </div>
            </div>
          </article>
        </div>
      `;
      })
      .join('');

    startProductCardAutoSlides();
  }

  function startProductCardAutoSlides() {
    if (cardSlideTimer) clearInterval(cardSlideTimer);
    cardSlideTimer = setInterval(() => {
      $$('.product-card').forEach((card) => {
        if (card.matches(':hover')) return;
        const count = Number(card.dataset.slideCount) || 0;
        if (count <= 1) return;
        const imgs = card.querySelectorAll('.product-slide-img');
        const dots = card.querySelectorAll('.card-slide-dot');
        let idx = Number(card.dataset.slideIdx) || 0;
        imgs[idx]?.classList.remove('active');
        dots[idx]?.classList.remove('active');
        idx = (idx + 1) % count;
        imgs[idx]?.classList.add('active');
        dots[idx]?.classList.add('active');
        card.dataset.slideIdx = String(idx);
      });
    }, 3200);
  }

  // ==================== Product Detail & Shareable URL ====================

  function getShareableUrl(productId) {
    const url = new URL(window.location.href);
    url.searchParams.set('product', productId);
    url.hash = '';
    return url.toString();
  }

  function updateBrowserUrlProduct(productId) {
    try {
      const url = new URL(window.location.href);
      if (productId) {
        url.searchParams.set('product', productId);
      } else {
        url.searchParams.delete('product');
      }
      window.history.replaceState({}, '', url.toString());
    } catch (_) {}
  }

  function openProductDetail(productId) {
    const product = (storeState.products || []).find((p) => p.id === productId);
    if (!product) {
      showToast('প্রোডাক্টটি পাওয়া যায়নি।', 'fa-circle-exclamation');
      return;
    }

    currentProduct = product;
    currentDetailSlideIdx = 0;
    detailQty = 1;

    const variants = product.variants && product.variants.length ? product.variants : [];
    const firstInStock = variants.find((v) => Number(v.stock) > 0) || variants[0];
    selectedColor = firstInStock ? firstInStock.color : '';
    selectedSize = firstInStock ? firstInStock.size : '';

    updateBrowserUrlProduct(product.id);
    renderProductDetailModal();

    const modalEl = $('#productDetailModal');
    const modal = bootstrap.Modal.getOrCreateInstance(modalEl);
    modal.show();
  }

  function renderProductDetailModal() {
    if (!currentProduct) return;
    const p = currentProduct;
    const imgs = p.images && p.images.length ? p.images : ['assets/images/logo.jpg'];

    $('#detailCategory').textContent = p.category || 'বোরকা';
    $('#detailSku').textContent = `কোড: ${p.sku || p.id}`;
    $('#detailName').textContent = p.name;
    $('#detailFabric').textContent = p.fabric || 'প্রিমিয়াম কোয়ালিটি ফেব্রিক';
    $('#detailDescription').textContent = p.description || p.shortDesc || '';
    $('#detailQtyInput').value = detailQty;

    // Gallery main image + thumbs
    const mainImg = $('#detailMainImg');
    mainImg.src = imgs[currentDetailSlideIdx] || imgs[0];
    mainImg.onerror = function () {
      this.src = 'assets/images/logo.jpg';
    };

    const thumbsWrap = $('#detailThumbs');
    thumbsWrap.innerHTML = imgs
      .map(
        (src, i) => `
      <button type="button" class="detail-thumb-btn ${i === currentDetailSlideIdx ? 'active' : ''}" data-idx="${i}">
        <img src="${RahmahStore.escapeHtml(src)}" alt="thumb" onerror="this.src='assets/images/logo.jpg'">
      </button>
    `
      )
      .join('');

    thumbsWrap.querySelectorAll('.detail-thumb-btn').forEach((btn) => {
      btn.onclick = () => {
        currentDetailSlideIdx = Number(btn.dataset.idx);
        updateDetailGalleryImage();
      };
    });

    // Auto-slide inside Product Detail Modal
    if (detailSlideTimer) clearInterval(detailSlideTimer);
    if (imgs.length > 1) {
      detailSlideTimer = setInterval(() => {
        currentDetailSlideIdx = (currentDetailSlideIdx + 1) % imgs.length;
        updateDetailGalleryImage();
      }, 3600);
    }

    renderDetailVariants();
  }

  function updateDetailGalleryImage() {
    if (!currentProduct) return;
    const imgs = currentProduct.images && currentProduct.images.length ? currentProduct.images : ['assets/images/logo.jpg'];
    const mainImg = $('#detailMainImg');
    if (mainImg) {
      mainImg.style.opacity = '0.35';
      setTimeout(() => {
        mainImg.src = imgs[currentDetailSlideIdx] || imgs[0];
        mainImg.style.opacity = '1';
      }, 150);
    }
    $$('#detailThumbs .detail-thumb-btn').forEach((btn, i) => {
      btn.classList.toggle('active', i === currentDetailSlideIdx);
    });
  }

  function getMatchedVariant() {
    if (!currentProduct || !currentProduct.variants || !currentProduct.variants.length) return null;
    return (
      currentProduct.variants.find((v) => v.color === selectedColor && v.size === selectedSize) ||
      currentProduct.variants.find((v) => v.color === selectedColor) ||
      currentProduct.variants[0]
    );
  }

  function renderDetailVariants() {
    const p = currentProduct;
    const variants = p.variants || [];

    // Unique colors
    const colors = [];
    variants.forEach((v) => {
      if (v.color && !colors.some((c) => c.color === v.color)) {
        colors.push({ color: v.color, hex: v.colorHex || '#0B4F43' });
      }
    });

    const colorWrap = $('#detailColorChips');
    colorWrap.innerHTML = colors
      .map(
        (c) => `
      <button type="button" class="variant-chip ${selectedColor === c.color ? 'active' : ''}" data-color="${RahmahStore.escapeHtml(c.color)}">
        <span class="v-color-dot" style="background:${RahmahStore.escapeHtml(c.hex)}"></span>
        ${RahmahStore.escapeHtml(c.color)}
      </button>
    `
      )
      .join('');

    colorWrap.querySelectorAll('.variant-chip').forEach((btn) => {
      btn.onclick = () => {
        selectedColor = btn.dataset.color;
        const sizesForColor = variants.filter((v) => v.color === selectedColor);
        if (sizesForColor.length && !sizesForColor.some((v) => v.size === selectedSize)) {
          selectedSize = sizesForColor[0].size;
        }
        renderDetailVariants();
      };
    });

    // Sizes for selected color
    const sizesForColor = selectedColor ? variants.filter((v) => v.color === selectedColor) : variants;
    const sizeWrap = $('#detailSizeChips');
    sizeWrap.innerHTML = sizesForColor
      .map((v) => {
        const out = Number(v.stock) <= 0;
        return `
        <button type="button" class="variant-chip ${selectedSize === v.size ? 'active' : ''} ${out ? 'out-of-stock' : ''}"
                data-size="${RahmahStore.escapeHtml(v.size)}" ${out ? 'disabled' : ''}>
          ${RahmahStore.escapeHtml(v.size)}
        </button>
      `;
      })
      .join('');

    sizeWrap.querySelectorAll('.variant-chip').forEach((btn) => {
      btn.onclick = () => {
        selectedSize = btn.dataset.size;
        renderDetailVariants();
      };
    });

    const matched = getMatchedVariant();
    const activePrice = (matched && Number(matched.price)) || Number(p.salePrice) || Number(p.regularPrice) || 0;
    const regPrice = Number(p.regularPrice) || activePrice;
    const stock = matched ? Number(matched.stock) || 0 : 10;

    $('#detailSalePrice').textContent = RahmahStore.formatBDT(activePrice);
    const regEl = $('#detailRegPrice');
    if (regPrice > activePrice) {
      regEl.textContent = RahmahStore.formatBDT(regPrice);
      regEl.classList.remove('d-none');
    } else {
      regEl.classList.add('d-none');
    }

    const stockBadge = $('#detailStockBadge');
    if (stock > 0) {
      stockBadge.className = 'badge rounded-pill text-bg-success';
      stockBadge.textContent = `ইন স্টক (${stock} পিস)`;
      $('#detailAddCartBtn').disabled = false;
      $('#detailBuyNowBtn').disabled = false;
    } else {
      stockBadge.className = 'badge rounded-pill text-bg-danger';
      stockBadge.textContent = 'স্টক আউট';
      $('#detailAddCartBtn').disabled = true;
      $('#detailBuyNowBtn').disabled = true;
    }
  }

  async function shareProductLink(productId, channel = 'copy') {
    const product = (storeState.products || []).find((p) => p.id === productId);
    if (!product) return;
    const url = getShareableUrl(productId);
    const text = `${product.name} — ${RahmahStore.formatBDT(product.salePrice || product.regularPrice)} | ${storeState.settings.shopName}`;

    if (channel === 'whatsapp') {
      window.open(`https://wa.me/?text=${encodeURIComponent(text + '\n' + url)}`, '_blank', 'noopener');
      return;
    }
    if (channel === 'facebook') {
      window.open(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`, '_blank', 'noopener');
      return;
    }
    if (channel === 'native' && navigator.share) {
      try {
        await navigator.share({ title: product.name, text, url });
        return;
      } catch (_) {}
    }

    try {
      await navigator.clipboard.writeText(url);
      showToast('প্রোডাক্ট লিংক কপি করা হয়েছে! এখন যেকোনো জায়গায় শেয়ার করুন।', 'fa-link');
    } catch (_) {
      prompt('প্রোডাক্ট লিংক কপি করুন:', url);
    }
  }

  // ==================== Cart Logic ====================

  function addItemToCart(item) {
    const existing = cart.find(
      (c) => c.productId === item.productId && c.color === item.color && c.size === item.size
    );
    if (existing) {
      existing.qty += item.qty;
    } else {
      cart.push(item);
    }
    RahmahStore.saveCart(cart);
    renderCartUI();
    showToast(`"${item.name}" কার্টে যোগ করা হয়েছে!`, 'fa-cart-shopping');
  }

  function quickAddToCart(productId) {
    const p = (storeState.products || []).find((x) => x.id === productId);
    if (!p) return;
    const v = (p.variants || []).find((x) => Number(x.stock) > 0) || (p.variants || [])[0];
    addItemToCart({
      productId: p.id,
      name: p.name,
      image: (p.images && p.images[0]) || 'assets/images/logo.jpg',
      color: v ? v.color : 'স্ট্যান্ডার্ড',
      size: v ? v.size : 'Free',
      price: (v && Number(v.price)) || Number(p.salePrice) || Number(p.regularPrice) || 0,
      qty: 1
    });
  }

  function renderCartUI() {
    const totalCount = cart.reduce((sum, i) => sum + i.qty, 0);
    const subtotal = cart.reduce((sum, i) => sum + i.price * i.qty, 0);

    $$('.cart-count-badge').forEach((el) => (el.textContent = String(totalCount)));
    const subtotalEl = $('#cartSubtotal');
    if (subtotalEl) subtotalEl.textContent = RahmahStore.formatBDT(subtotal);

    const listEl = $('#cartItemsList');
    const checkoutBtn = $('#cartProceedCheckoutBtn');
    if (!listEl) return;

    if (!cart.length) {
      listEl.innerHTML = `
        <div class="text-center py-5 text-muted">
          <i class="fa-solid fa-bag-shopping fa-3x mb-3 opacity-50"></i>
          <p class="mb-0 fw-semibold">আপনার কার্টটি এখন খালি</p>
          <small>পছন্দের বোরকা বা আবায়া কার্টে যোগ করুন।</small>
        </div>
      `;
      if (checkoutBtn) checkoutBtn.disabled = true;
      return;
    }

    if (checkoutBtn) checkoutBtn.disabled = false;
    listEl.innerHTML = cart
      .map(
        (item, idx) => `
      <div class="cart-item-row">
        <img src="${RahmahStore.escapeHtml(item.image)}" alt="${RahmahStore.escapeHtml(item.name)}" class="cart-item-img" onerror="this.src='assets/images/logo.jpg'">
        <div class="flex-grow-1">
          <div class="d-flex justify-content-between align-items-start gap-2">
            <h6 class="mb-1 fw-bold small">${RahmahStore.escapeHtml(item.name)}</h6>
            <button type="button" class="btn btn-sm text-danger p-0 border-0" onclick="window.RahmahApp.removeCartItem(${idx})" title="মুছুন">
              <i class="fa-solid fa-trash-can"></i>
            </button>
          </div>
          <div class="small text-muted mb-2">${RahmahStore.escapeHtml(item.color)} • সাইজ: ${RahmahStore.escapeHtml(item.size)}</div>
          <div class="d-flex justify-content-between align-items-center">
            <div class="btn-group btn-group-sm" role="group">
              <button type="button" class="btn btn-outline-secondary" onclick="window.RahmahApp.updateCartQty(${idx}, -1)">-</button>
              <span class="btn btn-light disabled fw-bold text-dark">${item.qty}</span>
              <button type="button" class="btn btn-outline-secondary" onclick="window.RahmahApp.updateCartQty(${idx}, 1)">+</button>
            </div>
            <span class="fw-bold" style="color: var(--primary)">${RahmahStore.formatBDT(item.price * item.qty)}</span>
          </div>
        </div>
      </div>
    `
      )
      .join('');
  }

  function updateCartQty(idx, delta) {
    if (!cart[idx]) return;
    cart[idx].qty += delta;
    if (cart[idx].qty <= 0) cart.splice(idx, 1);
    RahmahStore.saveCart(cart);
    renderCartUI();
  }

  function removeCartItem(idx) {
    cart.splice(idx, 1);
    RahmahStore.saveCart(cart);
    renderCartUI();
  }

  // ==================== Guest Checkout ====================

  function getDeliveryCharge(zone) {
    const s = storeState.settings;
    if (zone === 'cumilla') return Number(s.deliveryCumilla) || 60;
    if (zone === 'dhaka') return Number(s.deliveryDhaka) || 80;
    return Number(s.deliveryOutside) || 130;
  }

  function getZoneLabel(zone) {
    if (zone === 'cumilla') return 'কুমিল্লা সিটি / বরুড়া';
    if (zone === 'dhaka') return 'ঢাকা সিটি';
    return 'সারা বাংলাদেশ (হোম ডেলিভারি)';
  }

  function openCheckoutModal(mode = 'cart', directItem = null) {
    checkoutMode = mode;
    directOrderItem = directItem;

    const items = mode === 'direct' && directItem ? [directItem] : cart;
    if (!items.length) {
      showToast('অর্ডার করতে আগে প্রোডাক্ট নির্বাচন করুন।', 'fa-circle-exclamation');
      return;
    }

    // Close cart offcanvas or product modal if open
    const cartCanvas = bootstrap.Offcanvas.getInstance($('#cartOffcanvas'));
    if (cartCanvas) cartCanvas.hide();
    const detailModal = bootstrap.Modal.getInstance($('#productDetailModal'));
    if (detailModal) detailModal.hide();

    renderCheckoutSummary();
    bootstrap.Modal.getOrCreateInstance($('#checkoutModal')).show();
  }

  function renderCheckoutSummary() {
    const items = checkoutMode === 'direct' && directOrderItem ? [directOrderItem] : cart;
    const zone = $('#checkoutZone')?.value || 'cumilla';
    const subtotal = items.reduce((s, i) => s + i.price * i.qty, 0);
    const delivery = getDeliveryCharge(zone);
    const grandTotal = subtotal + delivery;

    const listEl = $('#checkoutOrderItems');
    if (listEl) {
      listEl.innerHTML = items
        .map(
          (i) => `
        <div class="d-flex justify-content-between align-items-center py-2 border-bottom small">
          <div>
            <div class="fw-semibold">${RahmahStore.escapeHtml(i.name)}</div>
            <span class="text-muted">${RahmahStore.escapeHtml(i.color)} | সাইজ: ${RahmahStore.escapeHtml(i.size)} × ${i.qty}</span>
          </div>
          <span class="fw-bold">${RahmahStore.formatBDT(i.price * i.qty)}</span>
        </div>
      `
        )
        .join('');
    }

    $('#checkoutSubtotal').textContent = RahmahStore.formatBDT(subtotal);
    $('#checkoutDelivery').textContent = RahmahStore.formatBDT(delivery);
    $('#checkoutGrandTotal').textContent = RahmahStore.formatBDT(grandTotal);
  }

  async function handleCheckoutSubmit(e) {
    e.preventDefault();
    const items = checkoutMode === 'direct' && directOrderItem ? [directOrderItem] : [...cart];
    if (!items.length) return;

    const customerName = $('#checkoutName').value.trim();
    const phone = $('#checkoutPhone').value.trim();
    const zone = $('#checkoutZone').value;
    const address = $('#checkoutAddress').value.trim();
    const note = $('#checkoutNote').value.trim();
    const paymentMethod = $('#checkoutPayment').value;
    const trxId = $('#checkoutTrxId').value.trim();

    if (!customerName || !address) {
      showToast('আপনার নাম ও পূর্ণ ঠিকানা দিন।', 'fa-triangle-exclamation');
      return;
    }
    const cleanPhone = phone.replace(/[\s\-+]/g, '');
    if (!/^(88)?01[3-9]\d{8}$/.test(cleanPhone)) {
      showToast('সঠিক ১১ সংখ্যার বাংলাদেশি মোবাইল নম্বর দিন (যেমন: 017XXXXXXXX)।', 'fa-triangle-exclamation');
      return;
    }

    let newOrder;
    try {
      // The Cloudflare API validates product availability, calculates totals and updates stock.
      newOrder = await RahmahStore.createOrder({
        customerName,
        phone,
        zone,
        address,
        note,
        paymentMethod,
        trxId,
        items: items.map((item) => ({
          productId: item.productId,
          color: item.color,
          size: item.size,
          qty: item.qty
        }))
      });
      storeState = await RahmahStore.loadStorefrontState();
    } catch (error) {
      showToast(error.message || 'অর্ডার জমা দেওয়া যায়নি। আবার চেষ্টা করুন।', 'fa-triangle-exclamation');
      return;
    }

    if (checkoutMode === 'cart') {
      cart = [];
      RahmahStore.saveCart(cart);
      renderCartUI();
    }
    renderProductGrid();

    bootstrap.Modal.getInstance($('#checkoutModal'))?.hide();
    $('#checkoutForm').reset();
    $('#trxIdGroup').classList.add('d-none');

    // Show Order Confirmation Receipt
    showOrderSuccessModal(newOrder);
  }

  function showOrderSuccessModal(order) {
    $('#successOrderId').textContent = order.id;
    $('#successCustomerName').textContent = order.customerName;
    $('#successTotal').textContent = RahmahStore.formatBDT(order.total);

    $('#copySuccessOrderBtn').onclick = async () => {
      try {
        await navigator.clipboard.writeText(order.id);
        showToast('অর্ডার আইডি কপি করা হয়েছে!', 'fa-copy');
      } catch (_) {}
    };

    $('#trackSuccessOrderBtn').onclick = () => {
      bootstrap.Modal.getInstance($('#orderSuccessModal'))?.hide();
      $('#trackSearchInput').value = order.id;
      runOrderTracking(order.id);
      document.getElementById('track-order')?.scrollIntoView({ behavior: 'smooth' });
    };

    const waPhone = (storeState.settings.whatsapp || '8801331109853').replace(/\D/g, '');
    const waMsg = `আসসালামু আলাইকুম Rahmah Shop! আমি একটি অর্ডার করেছি।\nঅর্ডার আইডি: ${order.id}\nনাম: ${order.customerName}\nমোট: ${RahmahStore.formatBDT(order.total)}`;
    $('#whatsappConfirmOrderBtn').href = `https://wa.me/${waPhone}?text=${encodeURIComponent(waMsg)}`;

    bootstrap.Modal.getOrCreateInstance($('#orderSuccessModal')).show();
  }

  // ==================== Dynamic Order Tracking ====================

  async function runOrderTracking(queryInput) {
    const q = (queryInput ?? $('#trackSearchInput')?.value ?? '').trim();
    const resultBox = $('#trackResultContainer');
    if (!resultBox) return;

    if (!q) {
      showToast('অর্ডার আইডি অথবা মোবাইল নম্বর লিখুন।', 'fa-magnifying-glass');
      return;
    }

    // The API returns only matching tracking information, not the full customer order database.
    const matchedOrders = await RahmahStore.trackOrders(q);

    if (!matchedOrders.length) {
      resultBox.innerHTML = `
        <div class="alert alert-warning rounded-4 border-0 mt-4 mb-0">
          <i class="fa-solid fa-circle-info me-2"></i>
          <strong>"${RahmahStore.escapeHtml(q)}"</strong> দিয়ে কোনো অর্ডার খুঁজে পাওয়া যায়নি। অনুগ্রহ করে সঠিক অর্ডার আইডি (যেমন: <code>RS-2026-1001</code>) অথবা অর্ডারের মোবাইল নম্বর দিন।
        </div>
      `;
      return;
    }

    const steps = RahmahStore.ORDER_STATUSES.filter((s) => s.key !== 'Cancelled');

    resultBox.innerHTML = matchedOrders
      .map((order) => {
        const isCancelled = order.status === 'Cancelled';
        const currentIdx = steps.findIndex((s) => s.key === order.status);
        const statusObj = RahmahStore.ORDER_STATUSES.find((s) => s.key === order.status) || { label: order.status };

        return `
        <div class="border rounded-4 p-3 p-md-4 mt-4 bg-light">
          <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 pb-3 border-bottom">
            <div>
              <span class="badge rounded-pill px-3 py-2 mb-1" style="background: var(--primary)">অর্ডার আইডি: ${RahmahStore.escapeHtml(order.id)}</span>
              <div class="small text-muted">তারিখ: ${RahmahStore.formatDateBN(order.createdAt)}</div>
            </div>
            <div class="text-md-end">
              <span class="badge rounded-pill px-3 py-2 fs-6 ${isCancelled ? 'text-bg-danger' : 'text-bg-warning'}">${RahmahStore.escapeHtml(statusObj.label)}</span>
              <div class="fw-bold mt-1" style="color: var(--primary)">মোট: ${RahmahStore.formatBDT(order.total)}</div>
            </div>
          </div>

          ${
            isCancelled
              ? `<div class="alert alert-danger rounded-3 my-3 mb-2"><i class="fa-solid fa-ban me-2"></i>এই অর্ডারটি বাতিল করা হয়েছে।</div>`
              : `<div class="track-stepper">
                  ${steps
                    .map((st, idx) => {
                      const cls = idx < currentIdx ? 'completed' : idx === currentIdx ? 'current' : '';
                      return `
                      <div class="track-step ${cls}">
                        <div class="track-step-circle"><i class="fa-solid ${st.icon}"></i></div>
                        <div class="track-step-label">${st.label.split(' ')[0]}</div>
                      </div>
                    `;
                    })
                    .join('')}
                </div>`
          }

          ${
            order.adminNote
              ? `<div class="p-3 rounded-3 bg-white border mb-3 small">
                  <i class="fa-solid fa-comment-dots me-2" style="color: var(--gold-dark)"></i>
                  <strong>সর্বশেষ আপডেট:</strong> ${RahmahStore.escapeHtml(order.adminNote)}
                </div>`
              : ''
          }

          <div class="p-3 bg-white rounded-3 border small">
            <div class="fw-bold mb-2" style="color: var(--primary-dark)">অর্ডারকৃত প্রোডাক্ট</div>
            ${(order.items || [])
              .map(
                (it) => `
              <div class="d-flex justify-content-between py-1 border-bottom gap-2">
                <span>${RahmahStore.escapeHtml(it.name)} (${RahmahStore.escapeHtml(it.color)}, ${RahmahStore.escapeHtml(it.size)}) × ${it.qty}</span>
                <span class="fw-semibold text-nowrap">${RahmahStore.formatBDT(it.price * it.qty)}</span>
              </div>
            `
              )
              .join('')}
            <div class="d-flex justify-content-between pt-2 text-muted">
              <span>সাবটোটাল</span>
              <span>${RahmahStore.formatBDT(order.subtotal)}</span>
            </div>
            <div class="d-flex justify-content-between text-muted">
              <span>ডেলিভারি চার্জ</span>
              <span>${RahmahStore.formatBDT(order.deliveryCharge)}</span>
            </div>
            <div class="d-flex justify-content-between fw-bold pt-2 mt-2 border-top">
              <span>সর্বমোট</span>
              <span>${RahmahStore.formatBDT(order.total)}</span>
            </div>
          </div>
        </div>
      `;
      })
      .join('');
  }

  // ==================== Event Wiring ====================

  function bindEvents() {
    // Navbar scroll effect
    window.addEventListener('scroll', () => {
      $('#mainNavbar')?.classList.toggle('scrolled', window.scrollY > 30);
    });

    // Search & Sort
    $('#shopSearchInput')?.addEventListener('input', (e) => {
      searchQuery = e.target.value;
      renderProductGrid();
    });
    $('#shopSortSelect')?.addEventListener('change', (e) => {
      sortMode = e.target.value;
      renderProductGrid();
    });

    // Detail Modal controls
    $('#detailPrevImg')?.addEventListener('click', () => {
      if (!currentProduct) return;
      const len = (currentProduct.images || []).length || 1;
      currentDetailSlideIdx = (currentDetailSlideIdx - 1 + len) % len;
      updateDetailGalleryImage();
    });
    $('#detailNextImg')?.addEventListener('click', () => {
      if (!currentProduct) return;
      const len = (currentProduct.images || []).length || 1;
      currentDetailSlideIdx = (currentDetailSlideIdx + 1) % len;
      updateDetailGalleryImage();
    });
    $('#detailQtyMinus')?.addEventListener('click', () => {
      detailQty = Math.max(1, detailQty - 1);
      $('#detailQtyInput').value = detailQty;
    });
    $('#detailQtyPlus')?.addEventListener('click', () => {
      detailQty += 1;
      $('#detailQtyInput').value = detailQty;
    });

    function buildSelectedItem() {
      if (!currentProduct) return null;
      const matched = getMatchedVariant();
      return {
        productId: currentProduct.id,
        name: currentProduct.name,
        image: (currentProduct.images && currentProduct.images[0]) || 'assets/images/logo.jpg',
        color: matched ? matched.color : selectedColor || 'স্ট্যান্ডার্ড',
        size: matched ? matched.size : selectedSize || 'Free',
        price: (matched && Number(matched.price)) || Number(currentProduct.salePrice) || Number(currentProduct.regularPrice) || 0,
        qty: Math.max(1, Number($('#detailQtyInput').value) || 1)
      };
    }

    $('#detailAddCartBtn')?.addEventListener('click', () => {
      const item = buildSelectedItem();
      if (item) addItemToCart(item);
    });
    $('#detailBuyNowBtn')?.addEventListener('click', () => {
      const item = buildSelectedItem();
      if (item) openCheckoutModal('direct', item);
    });

    $('#detailShareCopy')?.addEventListener('click', () => currentProduct && shareProductLink(currentProduct.id, 'copy'));
    $('#detailShareWa')?.addEventListener('click', () => currentProduct && shareProductLink(currentProduct.id, 'whatsapp'));
    $('#detailShareFb')?.addEventListener('click', () => currentProduct && shareProductLink(currentProduct.id, 'facebook'));

    $('#productDetailModal')?.addEventListener('hidden.bs.modal', () => {
      if (detailSlideTimer) clearInterval(detailSlideTimer);
      updateBrowserUrlProduct(null);
    });

    // Cart & Checkout
    $('#cartProceedCheckoutBtn')?.addEventListener('click', () => openCheckoutModal('cart'));
    $('#checkoutZone')?.addEventListener('change', renderCheckoutSummary);
    $('#checkoutPayment')?.addEventListener('change', (e) => {
      const showTrx = e.target.value !== 'Cash on Delivery';
      $('#trxIdGroup')?.classList.toggle('d-none', !showTrx);
    });
    $('#checkoutForm')?.addEventListener('submit', handleCheckoutSubmit);

    // Order Tracking
    $('#trackOrderForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      runOrderTracking();
    });

    // Sync across tabs when Admin makes changes
    window.addEventListener('storage', async (ev) => {
      if (ev.key === RahmahStore.STORAGE_KEY) {
        storeState = await RahmahStore.loadStorefrontState();
        applySettingsToUI();
        renderCategoryPills();
        renderProductGrid();
        setupHeroSlider();
      }
    });

    // Scroll reveal observer
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((en) => {
          if (en.isIntersecting) en.target.classList.add('visible');
        });
      },
      { threshold: 0.1 }
    );
    $$('.reveal').forEach((el) => io.observe(el));
  }

  
  function hidePreloader() {
    const loader = document.getElementById('rahmahPreloader');
    if (loader) {
      setTimeout(() => loader.classList.add('hidden'), 520);
    }
  }

  async function init() {
    storeState = await RahmahStore.loadStorefrontState();
    cart = RahmahStore.getCart();

    applySettingsToUI();
    renderCategoryPills();
    renderProductGrid();
    setupHeroSlider();
    renderCartUI();
    bindEvents();
    hidePreloader();

    // Keep open storefronts in sync with the Cloudflare store, including other devices/browsers.
    window.setInterval(async () => {
      if (document.hidden || !RahmahStore.isCloudSyncActive()) return;
      const latest = await RahmahStore.loadStorefrontState();
      const changed = (latest.updatedAt || '') !== (storeState.updatedAt || '') ||
        JSON.stringify(latest.products || []) !== JSON.stringify(storeState.products || []) ||
        JSON.stringify(latest.settings || {}) !== JSON.stringify(storeState.settings || {});
      if (changed) {
        storeState = latest;
        applySettingsToUI();
        renderCategoryPills();
        renderProductGrid();
        setupHeroSlider();
      }
    }, 15000);

    // Support direct shareable product link (?product=ID)
    const params = new URLSearchParams(window.location.search);
    const sharedProdId = params.get('product');
    if (sharedProdId) {
      setTimeout(() => openProductDetail(sharedProdId), 260);
    }
  }

  window.RahmahApp = {
    openProduct: openProductDetail,
    shareProductLink,
    quickAddToCart,
    updateCartQty,
    removeCartItem
  };

  document.addEventListener('DOMContentLoaded', init);
})();
