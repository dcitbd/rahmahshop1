# Rahmah Shop — Cloudflare Workers Deploy (বাংলা)

এই সংস্করণটি Cloudflare Workers Builds-এর জন্য তৈরি। Root directory repository root থাকবে এবং Deploy command হবে `npx wrangler deploy`।

## ১) GitHub Repository

ZIP Extract করে সব ফাইল Repository root-এ আপলোড/replace করুন। Root-এ `wrangler.toml`, `worker.js`, `public/` এবং `src/api/` থাকতে হবে।

## ২) Workers Builds সেটিংস

Cloudflare Dashboard → Workers & Pages → `rahmahshop` → Settings → Build:

- Root directory: `/`
- Build command: ফাঁকা
- Deploy command: `npx wrangler deploy`
- Production branch: `main`

## ৩) KV Binding

`wrangler.toml`-এ `RAHMAH_KV` binding ঘোষণা করা আছে। আপনার আগের স্টোরের ডেটা রাখতে হলে `[[kv_namespaces]]` অংশে আগের Namespace ID যুক্ত করুন। নতুন Namespace তৈরি করে পুরোনো ডেটা হারাবেন না।

## ৪) Admin Password — তিনটি সাধারণ KV Text Entry

Admin Login-এ একটি মাত্র Password field থাকবে। নিচের দুইটি Password-এর যেকোনো একটি দিয়ে লগইন করা যাবে। কোনো Username বা User ID নেই। কোনো JSON ফাইল আপলোড করতে হবে না।

Cloudflare Dashboard → Storage & Databases → KV → আপনার `RAHMAH_KV` Namespace → KV Pairs → Add entry খুলুন। নিচের তিনটি Entry একে একে তৈরি করুন। Value হিসেবে সংশ্লিষ্ট TXT ফাইলের একই নামের অংশে দেওয়া এক লাইনের Text Value কপি করে বসান।

### Entry 1

Key: `rahmah-admin-password-1`

Value: `rahmah-admin-kv-values.txt` ফাইলের `VALUE 1` লাইনের value।

### Entry 2

Key: `rahmah-admin-password-2`

Value: `rahmah-admin-kv-values.txt` ফাইলের `VALUE 2` লাইনের value।

### Entry 3

Key: `rahmah-admin-session-secret`

Value: `rahmah-admin-kv-values.txt` ফাইলের `VALUE 3` লাইনের value।

আগে এই তিনটি Key থাকলে তাদের Value replace করুন। আগের `rahmah-admin-auth-v1` JSON Key এই সংস্করণে আর ব্যবহৃত হয় না; চাইলে KV থেকে সেটি মুছে দিতে পারেন। TXT Value-গুলো GitHub Repository-তে commit করবেন না।

## ৫) Deploy-এর পর পরীক্ষা

1. Worker Deploy সম্পন্ন করুন।
2. KV-তে তিনটি Key এবং Value সঠিকভাবে Save হয়েছে নিশ্চিত করুন।
3. `/admin.html` খুলুন।
4. Password field-এ দুইটি অনুমোদিত Password-এর যেকোনো একটি দিয়ে Login করুন।

## ৬) গুরুত্বপূর্ণ

- `RAHMAH_KV` অবশ্যই Worker-এর Bindings-এ যুক্ত থাকতে হবে।
- `ADMIN_PASSWORD` ও `ADMIN_SESSION_SECRET` Worker Secrets প্রয়োজন নেই।
- পুরোনো KV Namespace ব্যবহার করবেন, যাতে দোকানের পণ্য ও অর্ডারের ডেটা অক্ষুণ্ণ থাকে।
