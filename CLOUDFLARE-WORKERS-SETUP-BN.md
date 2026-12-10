# Rahmah Shop — Cloudflare Workers Deploy (বাংলা)

এই সংস্করণটি **Cloudflare Workers Builds**-এর জন্য তৈরি। আপনার Build Log-এ `npx wrangler deploy` চলছে, তাই এবার Pages Functions নয়—Pages-এর API handler-গুলোকে সরাসরি Worker API route-এ রূপান্তর করা হয়েছে।

## ১) GitHub-এ কী থাকবে

ZIP Extract করে সব ফাইল Repository root-এ আপলোড/replace করুন। Root-এ এই ফাইলগুলো থাকা জরুরি:

- `wrangler.toml`
- `worker.js`
- `public/` (index.html, admin.html, css, js, assets, 404.html, _headers)
- `src/api/` (API route ও shared auth/storage modules)

এই সংস্করণে top-level `functions/`, `wrangler.json`, `wrangler.jsonc`, `prepare-worker-layout.sh` নেই।

## ২) Workers Builds সেটিংস

Cloudflare Dashboard → Workers & Pages → `rahmahshop` → Settings → Build:

- Root directory: `/` (repository root)
- Build command: ফাঁকা রাখুন
- Deploy command: `npx wrangler deploy`
- Production branch: `main`

Deploy command `npx wrangler deploy`-ই থাকবে। এবার root-এ `wrangler.toml` ও `worker.js` আছে এবং `functions/` নেই, তাই Pages auto-detection conflict আর হবে না।

## ৩) KV Binding

`wrangler.toml`-এ `RAHMAH_KV` binding ঘোষণা করা আছে।

- আপনার আগের Cloudflare KV namespace-এ গুরুত্বপূর্ণ ডেটা থাকলে: Cloudflare Dashboard থেকে সেই namespace-এর ID কপি করে `wrangler.toml`-এর `[[kv_namespaces]]` অংশে এই লাইন যোগ করুন:

  ```toml
  id = "আপনার_আগের_KV_NAMESPACE_ID"
  ```

  **অবশ্যই আগের namespace-এর ID ব্যবহার করবেন**, নতুন namespace নয়—তা না হলে আগের প্রোডাক্ট/অর্ডার পাওয়া যাবে না।

- একেবারে নতুন স্টোর হলে: `id` লাইন ছাড়া প্রথম deploy দিন। বর্তমান Wrangler 4.x স্বয়ংক্রিয়ভাবে KV namespace provision করতে পারে। Deploy সফল হওয়ার পর Worker → Settings → Bindings-এ `RAHMAH_KV` আছে কি না নিশ্চিত করুন।

## ৪) Admin Password (KV ডেটাবেসে স্বয়ংক্রিয়ভাবে তৈরি)

আলাদা `ADMIN_PASSWORD` বা `ADMIN_SESSION_SECRET` Cloudflare Secret যোগ করতে হবে না। প্রথমবার Admin Login করলে Worker বিদ্যমান `RAHMAH_KV` namespace-এ `rahmah-admin-credentials-v1` নামে আলাদা private record তৈরি করবে। ডিফল্ট পাসওয়ার্ড `Rahmah2026`; এটি plain text হিসেবে নয়, random salt-সহ PBKDF2-SHA-256 hash হিসেবে সংরক্ষিত হয়। Admin session-এর জন্যও ১২ ঘণ্টা মেয়াদি random session record একই KV-তে রাখা হয়; আলাদা session secret লাগে না। আগের সংস্করণের পুরোনো `PBKDF2-SHA256` credential record পাওয়া গেলে প্রথম লগইনে সেটি স্বয়ংক্রিয়ভাবে নতুন format-এ migrate করে পাসওয়ার্ড `Rahmah2026` করা হবে।

`RAHMAH_KV` binding অবশ্যই ঠিক থাকতে হবে এবং আগের স্টোরের একই namespace ব্যবহার করতে হবে।

## ৫) Deploy-এর পর যাচাই

আপনার Worker URL ব্যবহার করে পরীক্ষা করুন:

1. `/api/store` — JSON-এ `kvAvailable: true` থাকা উচিত। প্রথমবার KV খালি থাকলে `data: null` স্বাভাবিক।
2. `/api/admin-session` — Login করার আগে `authenticated: false` স্বাভাবিক।
3. `/admin.html` — Admin page লোড হবে। ডিফল্ট পাসওয়ার্ড `Rahmah2026` দিয়ে Admin login করুন।
4. Admin থেকে Product add/edit করে হোমপেজ অন্য ব্রাউজারে খুলে পরীক্ষা করুন।

প্রথমবার স্টোর ডেটা initialize করতে Admin Panel-এ একবার Login ও Save করুন। অন্য ব্রাউজার এরপর একই KV-র ডেটা পড়বে।

## ৬) গুরুত্বপূর্ণ

- Pages Project-এর Build Output Directory/Pages deploy settings এই Worker build-এ প্রযোজ্য নয়। আপনি Workers Builds ব্যবহার করছেন।
- `functions/` ফোল্ডার আবার Repository root-এ ফিরিয়ে দেবেন না। API এখন `src/api/routes/` থেকে Worker dispatch করে।
- `public/`-এর ভেতরকার `_headers` Workers Static Assets দ্বারা সমর্থিত।
- এই Worker deploy-টি `rahmahshop` Worker নাম ব্যবহার করে। Custom domain/route আগে থেকেই থাকলে deployment শেষে Worker-এর Routes/Custom Domains যাচাই করুন।
