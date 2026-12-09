/**
 * Rahmah Shop — Unified Dynamic Data Layer
 * Cloudflare Worker API + KV are the shared source of truth for shop data.
 * localStorage is retained only for cart state, temporary cache and one-time migration
 * from the browser that contains the pre-Cloudflare admin data.
 */

(function (global) {
  'use strict';

  const STORAGE_KEY = 'rahmah_shop_data_v1';
  const CART_KEY = 'rahmah_shop_cart_v1';

  const ORDER_STATUSES = [
    { key: 'Pending', label: 'পেন্ডিং (অপেক্ষমান)', icon: 'fa-clock' },
    { key: 'Confirmed', label: 'কনফার্মড', icon: 'fa-circle-check' },
    { key: 'Processing', label: 'প্রস্তুত হচ্ছে', icon: 'fa-box-open' },
    { key: 'Shipped', label: 'কুরিয়ারে পাঠানো হয়েছে', icon: 'fa-truck-fast' },
    { key: 'Delivered', label: 'ডেলিভারি সম্পন্ন', icon: 'fa-house-circle-check' },
    { key: 'Cancelled', label: 'বাতিল', icon: 'fa-ban' }
  ];

  const DEFAULT_SETTINGS = {
    shopName: 'Rahmah Shop',
    groupName: 'Rahmah Group',
    tagline: 'প্রিমিয়াম বোরকা, আবায়া ও শালীন ফ্যাশন কালেকশন',
    announcement: 'সারা বাংলাদেশে ক্যাশ অন ডেলিভারি সুবিধা | অর্ডার করতে কল বা হোয়াটসঅ্যাপ করুন: +880 1331-109853',
    phone: '+880 1331-109853',
    whatsapp: '8801331109853',
    facebookUrl: 'https://www.facebook.com/profile.php?id=61596190571727',
    address: 'বরুড়া, কুমিল্লা, বাংলাদেশ (Barura, Cumilla)',
    deliveryCumilla: 60,
    deliveryDhaka: 80,
    deliveryOutside: 130,
    bkashNumber: '01331-109853',
    nagadNumber: '01331-109853'
  };

  const DEFAULT_PRODUCTS = [
    {
      id: 'RS-ABY-101',
      sku: 'RS-101',
      name: 'রয়্যাল এমেরাল্ড দুবাই চেরি আবায়া বোরকা',
      category: 'বোরকা',
      badge: 'বেস্ট সেলার',
      regularPrice: 2850,
      salePrice: 2350,
      featured: true,
      active: true,
      fabric: 'অরিজিনাল দুবাই চেরি কাপড় (১০০% আরামদায়ক ও নন-ট্রান্সপারেন্ট)',
      shortDesc: 'হাতায় গোল্ডেন এমব্রয়ডারি ও ম্যাচিং হিজাবসহ প্রিমিয়াম এমেরাল্ড গ্রিন বোরকা।',
      description: 'অরিজিনাল দুবাই চেরি ফেব্রিক দিয়ে তৈরি রয়্যাল এমেরাল্ড আবায়া বোরকা। স্লিভ ও কাফে সূক্ষ্ম সোনালী এমব্রয়ডারি কাজ রয়েছে, যা দৈনন্দিন ব্যবহার ও উৎসবের জন্য দারুণ মানানসই। সাথে পাচ্ছেন ম্যাচিং সফট জর্জেট হিজাব।',
      images: [
        'assets/products/borka-emerald.jpg',
        'assets/products/abaya-sage-pearl.jpg',
        'assets/products/borka-black-gold.jpg'
      ],
      variants: [
        { id: 'v1', color: 'এমেরাল্ড গ্রিন', colorHex: '#0B4F43', size: '52', price: 2350, stock: 12 },
        { id: 'v2', color: 'এমেরাল্ড গ্রিন', colorHex: '#0B4F43', size: '54', price: 2350, stock: 15 },
        { id: 'v3', color: 'এমেরাল্ড গ্রিন', colorHex: '#0B4F43', size: '56', price: 2450, stock: 8 },
        { id: 'v4', color: 'জেট ব্ল্যাক', colorHex: '#181818', size: '52', price: 2350, stock: 10 },
        { id: 'v5', color: 'জেট ব্ল্যাক', colorHex: '#181818', size: '54', price: 2350, stock: 9 }
      ],
      createdAt: '2026-11-20T10:00:00Z'
    },
    {
      id: 'RS-ABY-102',
      sku: 'RS-102',
      name: 'লাক্সারি ব্ল্যাক গোল্ড এমব্রয়ডারি দুবাই আবায়া',
      category: 'আবায়া',
      badge: 'নিউ কালেকশন',
      regularPrice: 3400,
      salePrice: 2890,
      featured: true,
      active: true,
      fabric: 'প্রিমিয়াম দুবাই নিদা ও চেরি ব্লেন্ড',
      shortDesc: 'সামনে ও হাতায় শ্যাম্পেইন গোল্ড এমব্রয়ডারি করা অভিজাত ব্ল্যাক পার্টি আবায়া।',
      description: 'যেকোনো দাওয়াত বা বিশেষ অনুষ্ঠানের জন্য অনন্য লাক্সারি ব্ল্যাক দুবাই আবায়া। নিখুঁত শ্যাম্পেইন গোল্ড সুতার কাজ, আরামদায়ক ফ্লোয়িং কাট এবং ম্যাচিং ওড়না/হিজাবসহ সম্পূর্ণ সেট।',
      images: [
        'assets/products/borka-black-gold.jpg',
        'assets/products/borka-emerald.jpg',
        'assets/products/abaya-sage-pearl.jpg'
      ],
      variants: [
        { id: 'v1', color: 'জেট ব্ল্যাক ও গোল্ড', colorHex: '#151515', size: '50', price: 2890, stock: 6 },
        { id: 'v2', color: 'জেট ব্ল্যাক ও গোল্ড', colorHex: '#151515', size: '52', price: 2890, stock: 14 },
        { id: 'v3', color: 'জেট ব্ল্যাক ও গোল্ড', colorHex: '#151515', size: '54', price: 2890, stock: 11 },
        { id: 'v4', color: 'জেট ব্ল্যাক ও গোল্ড', colorHex: '#151515', size: '56', price: 2990, stock: 7 }
      ],
      createdAt: '2026-11-22T12:00:00Z'
    },
    {
      id: 'RS-KHM-103',
      sku: 'RS-103',
      name: 'ডাস্টি রোজ প্লিটেড লং খিমার ও স্কার্ট সেট',
      category: 'খিমার',
      badge: 'জনপ্রিয়',
      regularPrice: 2450,
      salePrice: 1990,
      featured: true,
      active: true,
      fabric: 'ইম্পোর্টেড সফট জর্জেট ও প্লিটেড ক্রেপ',
      shortDesc: 'পূর্ণ পর্দার জন্য আরামদায়ক ডাস্টি রোজ লং খিমার ও ম্যাচিং প্লিটেড স্কার্ট।',
      description: 'গরম ও সব আবহাওয়ায় স্বস্তিদায়ক সফট জর্জেট ফেব্রিকের লং খিমার ও প্লিটেড স্কার্ট সেট। চমৎকার ড্রেপ ও শালীন ফিনিশিং আপনাকে দেবে প্রশান্তি ও আভিজাত্য।',
      images: [
        'assets/products/khimar-rose.jpg',
        'assets/products/abaya-sage-pearl.jpg',
        'assets/products/borka-emerald.jpg'
      ],
      variants: [
        { id: 'v1', color: 'ডাস্টি রোজ', colorHex: '#A76D76', size: 'Free Size (52-54)', price: 1990, stock: 18 },
        { id: 'v2', color: 'ডাস্টি রোজ', colorHex: '#A76D76', size: 'Long (56)', price: 2090, stock: 10 },
        { id: 'v3', color: 'ব্ল্যাক', colorHex: '#1C1C1C', size: 'Free Size (52-54)', price: 1990, stock: 14 }
      ],
      createdAt: '2026-11-24T09:30:00Z'
    },
    {
      id: 'RS-PRT-104',
      sku: 'RS-104',
      name: 'সেইজ পার্ল বিডেড এক্সক্লুসিভ পার্টি আবায়া',
      category: 'পার্টি কালেকশন',
      badge: 'লিমিটেড এডিশন',
      regularPrice: 3800,
      salePrice: 3250,
      featured: true,
      active: true,
      fabric: 'লাক্সারি দুবাই জুম ফেব্রিক ও হ্যান্ড-ওয়ার্ক পার্ল',
      shortDesc: 'হাতে বসানো পার্ল ও স্টোন ওয়ার্কসহ সফট সেইজ গ্রিন পার্টি বোরকা সেট।',
      description: 'বিয়ে, ঈদ বা বিশেষ আয়োজনে নজরকাড়া সফট সেইজ পার্ল বিডেড আবায়া। প্রতিটি মুক্তা যত্নসহকারে হাতে বসানো হয়েছে, সাথে রয়েছে ম্যাচিং শিফন হিজাব।',
      images: [
        'assets/products/abaya-sage-pearl.jpg',
        'assets/products/khimar-rose.jpg',
        'assets/products/borka-black-gold.jpg'
      ],
      variants: [
        { id: 'v1', color: 'সফট সেইজ গ্রিন', colorHex: '#94A693', size: '52', price: 3250, stock: 9 },
        { id: 'v2', color: 'সফট সেইজ গ্রিন', colorHex: '#94A693', size: '54', price: 3250, stock: 8 },
        { id: 'v3', color: 'সফট সেইজ গ্রিন', colorHex: '#94A693', size: '56', price: 3350, stock: 5 },
        { id: 'v4', color: 'এমেরাল্ড গ্রিন', colorHex: '#0B4F43', size: '54', price: 3250, stock: 6 }
      ],
      createdAt: '2026-11-26T14:00:00Z'
    }
  ];

  const DEFAULT_ORDERS = [
    {
      id: 'RS-2026-1001',
      customerName: 'নুসরাত জাহান (ডেমো অর্ডার)',
      phone: '01700000000',
      zone: 'cumilla',
      zoneLabel: 'কুমিল্লা সিটি / বরুড়া',
      address: 'কান্দিরপাড়, কুমিল্লা সদর, কুমিল্লা',
      note: 'বিকাল ৪টার পর ডেলিভারি দিলে ভালো হয়।',
      paymentMethod: 'Cash on Delivery',
      trxId: '',
      items: [
        {
          productId: 'RS-ABY-101',
          name: 'রয়্যাল এমেরাল্ড দুবাই চেরি আবায়া বোরকা',
          image: 'assets/products/borka-emerald.jpg',
          color: 'এমেরাল্ড গ্রিন',
          size: '54',
          price: 2350,
          qty: 1
        }
      ],
      subtotal: 2350,
      deliveryCharge: 60,
      total: 2410,
      status: 'Confirmed',
      adminNote: 'অর্ডার কনফার্ম করা হয়েছে, প্যাকেজিং চলছে।',
      createdAt: '2026-11-27T11:15:00Z',
      updatedAt: '2026-11-27T13:40:00Z'
    }
  ];

  function createDefaultState() {
    return {
      version: 1,
      settings: JSON.parse(JSON.stringify(DEFAULT_SETTINGS)),
      products: JSON.parse(JSON.stringify(DEFAULT_PRODUCTS)),
      orders: JSON.parse(JSON.stringify(DEFAULT_ORDERS))
    };
  }

  let kvAvailable = false;
  let cloudError = '';

  function normalizeState(state) {
    const normalized = state && typeof state === 'object' ? state : createDefaultState();
    normalized.version = 1;
    normalized.settings = Object.assign({}, DEFAULT_SETTINGS, normalized.settings || {});
    // Legacy releases stored the admin password in browser-readable data. Never keep or sync it.
    delete normalized.settings.adminPassword;
    normalized.products = Array.isArray(normalized.products) ? normalized.products : [];
    normalized.orders = Array.isArray(normalized.orders) ? normalized.orders : [];
    return normalized;
  }

  function readLocalState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.products)) return normalizeState(parsed);
      }
    } catch (_) {
      // Use defaults when browser storage is unavailable or corrupted.
    }
    const seed = createDefaultState();
    writeLocalState(seed);
    return seed;
  }

  function writeLocalState(state) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(normalizeState(state)));
    } catch (_) {
      // Browser cache is optional; the Cloudflare API is the source of truth.
    }
  }

  function publicState(state) {
    const normalized = normalizeState(JSON.parse(JSON.stringify(state)));
    // Public pages do not need private customer order records.
    normalized.orders = [];
    return normalized;
  }

  async function parseApiResponse(response) {
    let payload = {};
    try { payload = await response.json(); } catch (_) {}
    if (!response.ok) {
      const error = new Error(payload.message || `Cloudflare API error (${response.status})`);
      error.status = response.status;
      error.code = payload.code || 'API_ERROR';
      throw error;
    }
    return payload;
  }

  async function loadStorefrontState() {
    const local = readLocalState();
    try {
      const response = await fetch('/api/store', {
        method: 'GET',
        cache: 'no-store',
        headers: { 'Accept': 'application/json' }
      });
      const payload = await parseApiResponse(response);
      if (!payload.kvAvailable) throw new Error(payload.message || 'Cloudflare storage is unavailable.');
      kvAvailable = true;
      cloudError = '';
      if (!payload.data || !Array.isArray(payload.data.products)) return publicState(local);
      const state = normalizeState({
        version: payload.data.version || 1,
        settings: payload.data.settings,
        products: payload.data.products,
        orders: [],
        revision: payload.data.revision || 0,
        updatedAt: payload.data.updatedAt || ''
      });
      writeLocalState({ ...state, orders: local.orders || [] });
      return state;
    } catch (error) {
      kvAvailable = false;
      cloudError = error.message || 'Cloudflare sync is not available.';
      return publicState(local);
    }
  }

  async function loadAdminState() {
    const local = readLocalState();
    try {
      const response = await fetch('/api/admin-data', {
        method: 'GET',
        cache: 'no-store',
        credentials: 'same-origin',
        headers: { 'Accept': 'application/json' }
      });
      const payload = await parseApiResponse(response);
      if (!payload.kvAvailable) throw new Error(payload.message || 'Cloudflare storage is unavailable.');
      kvAvailable = true;
      cloudError = '';
      if (!payload.data) {
        // First authenticated admin session migrates this browser's existing local data to KV.
        const seed = normalizeState(local);
        const result = await saveState(seed);
        if (!result.synced) throw new Error(result.error || 'Cloudflare-এ প্রাথমিক ডেটা সেভ করা যায়নি।');
        seed.revision = result.revision || 1;
        seed.updatedAt = result.updatedAt || new Date().toISOString();
        return seed;
      }
      const state = normalizeState(payload.data);
      state.revision = payload.data.revision || 0;
      state.updatedAt = payload.data.updatedAt || '';
      writeLocalState(state);
      return state;
    } catch (error) {
      kvAvailable = false;
      cloudError = error.message || 'Cloudflare sync is not available.';
      return local;
    }
  }

  async function saveState(state) {
    const normalized = normalizeState(state);
    writeLocalState(normalized);
    try {
      const response = await fetch('/api/admin-data', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify(normalized)
      });
      const payload = await parseApiResponse(response);
      if (!payload.kvAvailable || !payload.saved) throw new Error(payload.message || 'Cloudflare-এ ডেটা সেভ হয়নি।');
      kvAvailable = true;
      cloudError = '';
      if (payload.revision) normalized.revision = payload.revision;
      if (payload.updatedAt) normalized.updatedAt = payload.updatedAt;
      writeLocalState(normalized);
      return { synced: true, mode: 'cloud-kv', revision: normalized.revision, updatedAt: normalized.updatedAt };
    } catch (error) {
      kvAvailable = false;
      cloudError = error.message || 'Cloudflare-এ ডেটা সেভ হয়নি।';
      return { synced: false, mode: 'local', error: cloudError, status: error.status || 0 };
    }
  }

  async function adminLogin(password) {
    const response = await fetch('/api/admin-login', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify({ password })
    });
    return parseApiResponse(response);
  }

  async function checkAdminSession() {
    try {
      const response = await fetch('/api/admin-session', {
        method: 'GET',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { 'Accept': 'application/json' }
      });
      if (!response.ok) return false;
      const payload = await response.json();
      return payload.authenticated === true;
    } catch (_) {
      return false;
    }
  }

  async function adminLogout() {
    try {
      await fetch('/api/admin-logout', { method: 'POST', credentials: 'same-origin' });
    } catch (_) {}
  }

  async function createOrder(orderDraft) {
    const response = await fetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify(orderDraft)
    });
    const payload = await parseApiResponse(response);
    if (!payload.order) throw new Error('অর্ডারের তথ্য সার্ভার থেকে পাওয়া যায়নি।');
    const local = readLocalState();
    local.orders = [payload.order, ...(local.orders || []).filter((order) => order.id !== payload.order.id)];
    writeLocalState(local);
    return payload.order;
  }

  async function trackOrders(query) {
    const q = String(query || '').trim();
    try {
      const response = await fetch(`/api/order-track?q=${encodeURIComponent(q)}`, {
        method: 'GET', cache: 'no-store', headers: { 'Accept': 'application/json' }
      });
      const payload = await parseApiResponse(response);
      return Array.isArray(payload.orders) ? payload.orders : [];
    } catch (_) {
      const local = readLocalState();
      const normalized = q.toLowerCase().replace(/[\s+\-]/g, '');
      return (local.orders || []).filter((order) => {
        const idMatch = (order.id || '').toLowerCase().replace(/[\s-]/g, '') === normalized;
        const phoneMatch = (order.phone || '').replace(/[\s+\-]/g, '').endsWith(normalized) && normalized.length >= 8;
        return idMatch || phoneMatch;
      });
    }
  }

  function getCart() {
    try {
      const raw = localStorage.getItem(CART_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  }

  function saveCart(cart) {
    try { localStorage.setItem(CART_KEY, JSON.stringify(cart)); } catch (_) {}
  }

  function formatBDT(amount) {
    const num = Number(amount) || 0;
    return '৳' + num.toLocaleString('en-US');
  }

  function formatDateBN(isoStr) {
    if (!isoStr) return '';
    try {
      const d = new Date(isoStr);
      return d.toLocaleString('bn-BD', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch (_) {
      return isoStr;
    }
  }

  function generateOrderId() {
    const year = new Date().getFullYear();
    const rand = Math.floor(1000 + Math.random() * 9000);
    return `RS-${year}-${rand}`;
  }

  function generateProductId() {
    const rand = Math.floor(100 + Math.random() * 900);
    return `RS-PRD-${Date.now().toString().slice(-4)}${rand}`;
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  global.RahmahStore = {
    STORAGE_KEY,
    ORDER_STATUSES,
    DEFAULT_SETTINGS,
    createDefaultState,
    readLocalState,
    loadStorefrontState,
    loadAdminState,
    saveState,
    adminLogin,
    checkAdminSession,
    adminLogout,
    createOrder,
    trackOrders,
    getCloudError: () => cloudError,
    getCart,
    saveCart,
    isCloudSyncActive: () => kvAvailable,
    formatBDT,
    formatDateBN,
    generateOrderId,
    generateProductId,
    escapeHtml
  };
})(window);
