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

## ৪) Admin Password — Cloudflare KV Database-এ

এই সংস্করণে `ADMIN_PASSWORD` বা `ADMIN_SESSION_SECRET` Worker Variables/Secrets-এ রাখার প্রয়োজন নেই। Admin password-এর PBKDF2 hash এবং session signing key একই `RAHMAH_KV` namespace-এ আলাদা private record হিসেবে থাকবে। পাবলিক `/api/store` endpoint এই record প্রকাশ করে না।

প্রথমবার একবার সেটআপ করুন:

1. ZIP Extract করে `tools/admin-auth-generator.html` ফাইলটি আপনার কম্পিউটারে Chrome/Edge দিয়ে খুলুন। এটি কোনো সার্ভারে পাসওয়ার্ড পাঠায় না।
2. কমপক্ষে ১২ অক্ষরের Admin password দুইবার লিখে `Database Record তৈরি করুন` চাপুন। তৈরি হওয়া JSON কপি করুন।
3. Cloudflare Dashboard → Storage & Databases → KV → `RAHMAH_KV`-এর সঙ্গে যুক্ত আপনার আসল KV namespace খুলুন → Add entry।
4. **Key:** `rahmah-admin-auth-v1`
5. **Value:** Generator থেকে পাওয়া সম্পূর্ণ JSON paste করে Save করুন।
6. Worker-এ `RAHMAH_KV` binding ওই একই namespace-এ যুক্ত আছে নিশ্চিত করুন। এরপর `/admin.html` থেকে লগইন করুন।

পাসওয়ার্ড পরিবর্তন/রিসেট করতে একই Generator দিয়ে নতুন Record তৈরি করে একই Key-এর Value Replace করুন। নতুন Record বসালে পুরোনো Admin session-ও বাতিল হবে। JSON Record নিরাপদে রাখুন; এটি হারালে একই Generator দিয়ে নতুন Record তৈরি করে KV-তে Replace করতে পারবেন।

## ৫) Deploy-এর পর যাচাই

আপনার Worker URL ব্যবহার করে পরীক্ষা করুন:

1. `/api/store` — JSON-এ `kvAvailable: true` থাকা উচিত। প্রথমবার KV খালি থাকলে `data: null` স্বাভাবিক।
2. `/api/admin-session` — Login করার আগে `authenticated: false` স্বাভাবিক।
3. KV-তে `rahmah-admin-auth-v1` record যোগ করার পর `/admin.html` থেকে Admin login করুন।
4. Admin থেকে Product add/edit করে হোমপেজ অন্য ব্রাউজারে খুলে পরীক্ষা করুন।

প্রথমবার স্টোর ডেটা initialize করতে Admin Panel-এ একবার Login ও Save করুন। অন্য ব্রাউজার এরপর একই KV-র ডেটা পড়বে।

## ৬) গুরুত্বপূর্ণ

- Pages Project-এর Build Output Directory/Pages deploy settings এই Worker build-এ প্রযোজ্য নয়। আপনি Workers Builds ব্যবহার করছেন।
- `functions/` ফোল্ডার আবার Repository root-এ ফিরিয়ে দেবেন না। API এখন `src/api/routes/` থেকে Worker dispatch করে।
- `public/`-এর ভেতরকার `_headers` Workers Static Assets দ্বারা সমর্থিত।
- এই Worker deploy-টি `rahmahshop` Worker নাম ব্যবহার করে। Custom domain/route আগে থেকেই থাকলে deployment শেষে Worker-এর Routes/Custom Domains যাচাই করুন।
