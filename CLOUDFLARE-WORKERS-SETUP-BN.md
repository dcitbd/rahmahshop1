# Rahmah Shop — Cloudflare Workers Setup (বাংলা)

## ১) GitHub Repository

Repository-তে এই ZIP-এর সব ফাইল Replace করে `main` branch-এ push করুন।

## ২) Cloudflare Workers Builds

- Build command: `npm install` (প্রজেক্টে dependency না থাকলে ফাঁকা রাখা যেতে পারে)
- Deploy command: `npx wrangler deploy`
- Production branch: `main`

Deploy command `npx wrangler deploy`-ই থাকবে। root-এ `wrangler.toml` ও `worker.js` আছে এবং `functions/` নেই, তাই Pages auto-detection conflict হবে না।

## ৩) KV Binding — শপের ডেটার জন্য

`RAHMAH_KV` binding প্রোডাক্ট, ভেরিয়েন্ট, সেটিংস, স্টক ও অর্ডার একাধিক ব্রাউজারে শেয়ার করার জন্য প্রয়োজন।

- আগের ডেটা রাখতে হলে Cloudflare Worker-এর `RAHMAH_KV` binding-এ আগের KV namespace-টিই যুক্ত রাখুন। নতুন namespace দিলে পুরোনো পণ্য/অর্ডার সেখানে পাওয়া যাবে না।
- নতুন স্টোর হলে Cloudflare KV namespace তৈরি করে Worker Settings → Bindings-এ `RAHMAH_KV` নামে যুক্ত করুন; প্রয়োজন হলে namespace ID `wrangler.toml`-এ দিন।

## ৪) Admin Password

ডিফল্ট Admin password হলো `Rahmah2026`। লগইন যাচাই ও ১২ ঘণ্টার session cookie-এর জন্য `ADMIN_PASSWORD`, `ADMIN_SESSION_SECRET` বা `RAHMAH_KV` ব্যবহার হয় না। তাই Admin login password যাচাইয়ের জন্য Cloudflare Variables/Secrets বা KV record তৈরি করার প্রয়োজন নেই।

পাসওয়ার্ডের PBKDF2 hash ও session signing material Worker-এর `src/api/_lib/auth.js`-এ রয়েছে। এই কারণে GitHub repository অবশ্যই Private রাখুন এবং কোডে থাকা session signing material কাউকে দেবেন না। পাসওয়ার্ড বদলাতে হলে ওই ফাইলে নতুন পাসওয়ার্ডের salted PBKDF2 hash তৈরি করে update করতে হবে।

**গুরুত্বপূর্ণ:** Admin login KV ছাড়াই সম্ভব; কিন্তু পণ্য, অর্ডার, স্টক ও সেটিংসের cloud sync এখনও `RAHMAH_KV` binding-এর ওপর নির্ভরশীল। KV binding না থাকলে Admin login হবে, তবে cloud data load/save হবে না এবং সাইটের shared data/order functions স্বাভাবিকভাবে কাজ করবে না।

## ৫) Deploy-এর পর যাচাই

1. `/admin.html` খুলুন।
2. `Rahmah2026` দিয়ে লগইন করুন।
3. পণ্য ও অর্ডার একাধিক ব্রাউজারে sync করার জন্য `/api/store`-এ `kvAvailable: true` নিশ্চিত করুন।

## ৬) গুরুত্বপূর্ণ

- Pages Project-এর Build Output Directory/Pages deploy settings এই Worker build-এ প্রযোজ্য নয়। আপনি Workers Builds ব্যবহার করছেন।
- `functions/` ফোল্ডার Repository root-এ যোগ করবেন না। API এখন `src/api/routes/` থেকে Worker dispatch করে।
- `public/`-এর ভেতরকার `_headers` Workers Static Assets দ্বারা সমর্থিত।
- Custom domain/route আগে থেকেই থাকলে deployment শেষে Worker-এর Routes/Custom Domains যাচাই করুন।
