import { jsonResponse, readStore, storageError, writeStore } from '../_lib/store.js';

function cleanText(value, maxLength = 250) {
  return String(value ?? '').trim().slice(0, maxLength);
}

function createOrderId(existingOrders) {
  const year = new Date().getFullYear();
  let id;
  do {
    const random = crypto.getRandomValues(new Uint32Array(1))[0] % 9000 + 1000;
    id = `RS-${year}-${random}`;
  } while ((existingOrders || []).some((order) => order.id === id));
  return id;
}

export async function onRequestPost({ request, env }) {
  let body;
  try { body = await request.json(); } catch (_) {
    return jsonResponse({ ok: false, message: 'অর্ডারের তথ্য সঠিক নয়।' }, 400);
  }

  const customerName = cleanText(body?.customerName, 100);
  const phone = cleanText(body?.phone, 30);
  const zone = cleanText(body?.zone, 20);
  const address = cleanText(body?.address, 500);
  const note = cleanText(body?.note, 500);
  const paymentMethod = cleanText(body?.paymentMethod, 30);
  const trxId = cleanText(body?.trxId, 100);
  const digits = phone.replace(/[\s+\-]/g, '');

  if (!customerName || !address || !/^(88)?01[3-9]\d{8}$/.test(digits)) {
    return jsonResponse({ ok: false, message: 'নাম, পূর্ণ ঠিকানা ও সঠিক বাংলাদেশি মোবাইল নম্বর দিন।' }, 400);
  }
  if (!['cumilla', 'dhaka', 'outside'].includes(zone)) {
    return jsonResponse({ ok: false, message: 'ডেলিভারি এলাকা সঠিক নয়।' }, 400);
  }
  if (!['Cash on Delivery', 'bKash', 'Nagad'].includes(paymentMethod)) {
    return jsonResponse({ ok: false, message: 'পেমেন্ট মাধ্যম সঠিক নয়।' }, 400);
  }
  if (paymentMethod !== 'Cash on Delivery' && !trxId) {
    return jsonResponse({ ok: false, message: 'মোবাইল পেমেন্টের TrxID দিন।' }, 400);
  }
  if (!Array.isArray(body?.items) || body.items.length < 1 || body.items.length > 30) {
    return jsonResponse({ ok: false, message: 'অর্ডারে অন্তত একটি প্রোডাক্ট থাকতে হবে।' }, 400);
  }

  try {
    const state = await readStore(env);
    if (!state) {
      return jsonResponse({ ok: false, code: 'STORE_NOT_INITIALIZED', message: 'প্রথমে এডমিন প্যানেল থেকে একবার লগইন করে Cloudflare স্টোরেজ চালু করুন।' }, 503);
    }

    const orderItems = [];
    let subtotal = 0;
    const stockChanges = [];

    for (const requested of body.items) {
      const productId = cleanText(requested?.productId, 80);
      const color = cleanText(requested?.color, 80);
      const size = cleanText(requested?.size, 80);
      const qty = Math.floor(Number(requested?.qty));
      if (!productId || !Number.isInteger(qty) || qty < 1 || qty > 20) {
        return jsonResponse({ ok: false, message: 'প্রোডাক্টের পরিমাণ সঠিক নয়।' }, 400);
      }
      const product = state.products.find((item) => item.id === productId && item.active !== false);
      if (!product) return jsonResponse({ ok: false, message: 'একটি প্রোডাক্ট আর পাওয়া যাচ্ছে না। পেজ রিফ্রেশ করে আবার চেষ্টা করুন।' }, 409);
      const variant = (product.variants || []).find((item) => item.color === color && item.size === size);
      if (!variant) return jsonResponse({ ok: false, message: `${product.name} প্রোডাক্টের নির্বাচিত ভেরিয়েন্ট পাওয়া যায়নি।` }, 409);

      const availableStock = Math.max(0, Number(variant.stock) || 0);
      if (availableStock < qty) {
        return jsonResponse({ ok: false, message: `${product.name} প্রোডাক্টের নির্বাচিত ভেরিয়েন্টে পর্যাপ্ত স্টক নেই।` }, 409);
      }
      const price = Math.max(0, Number(variant.price) || Number(product.salePrice) || Number(product.regularPrice) || 0);
      if (!price) return jsonResponse({ ok: false, message: 'একটি প্রোডাক্টের দাম সঠিক নয়।' }, 409);

      orderItems.push({
        productId: product.id,
        name: product.name,
        image: (product.images || [])[0] || 'assets/images/logo.jpg',
        color,
        size,
        price,
        qty
      });
      subtotal += price * qty;
      stockChanges.push({ variant, qty });
    }

    const settings = state.settings || {};
    const deliveryCharge = Math.max(0, Number(zone === 'cumilla' ? settings.deliveryCumilla : zone === 'dhaka' ? settings.deliveryDhaka : settings.deliveryOutside) || 0);
    const now = new Date().toISOString();
    const order = {
      id: createOrderId(state.orders),
      customerName,
      phone,
      zone,
      zoneLabel: zone === 'cumilla' ? 'কুমিল্লা সিটি / বরুড়া' : zone === 'dhaka' ? 'ঢাকা সিটি' : 'সারা বাংলাদেশ (হোম ডেলিভারি)',
      address,
      note,
      paymentMethod,
      trxId,
      items: orderItems,
      subtotal,
      deliveryCharge,
      total: subtotal + deliveryCharge,
      status: 'Pending',
      adminNote: 'আপনার অর্ডারটি সফলভাবে গৃহীত হয়েছে। শীঘ্রই আমাদের প্রতিনিধি কল করবেন।',
      createdAt: now,
      updatedAt: now
    };

    // The server calculates prices and stock; browser-supplied totals are never trusted.
    stockChanges.forEach(({ variant, qty }) => { variant.stock = Math.max(0, Number(variant.stock) - qty); });
    state.orders.unshift(order);
    await writeStore(env, state);
    return jsonResponse({ ok: true, order });
  } catch (error) {
    return storageError(error);
  }
}
