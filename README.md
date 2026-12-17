# ذهب مصر — الموقع (نسخة الأسعار المحسوبة)

موقع ثابت (static) بالعربي، موبايل أولًا، بيحسب سعر جرام الذهب في مصر من:
سعر أونصة الذهب العالمي (gold-api.com) × سعر الدولار (open.er-api.com).

**مهم:** الأرقام محسوبة، مش أسعار محلات. الصفحة بتقول ده في خمس حتت، وبتعرض «تقدير سعر المحل»
كمدى أعلى من الرقم المحسوب بحوالي 3.5%–4.3%، من غير أي سعر محلي مسحوب من حد.

## الملفات
- `index.html` — الصفحة الرئيسية (الأسعار + الرسم + الحاسبة + الشرح)
- `articles.html` + 5 مقالات: `article-workmanship.html`, `article-karats.html`, `article-selling.html`, `article-gold-pound.html`, `article-computed-price.html`
- `about.html`, `privacy.html`, `contact.html`
- `assets/site.css` — كل التنسيق
- `assets/data.js` — محرك الحساب: بيقرأ `data/latest.json`، ولو قديم بيجيب من المصادر مباشرة
- `data/latest.json` + `data/history.json` — آخر قراءة وتاريخ القراءات
- `scripts/fetch-prices.mjs` — بيجيب ويحسب ويكتب الملفين
- `.github/workflows/update-prices.yml` — كرون كل 10 دقايق على GitHub Actions
- `ads.txt` — مكان سطر أدسنس بعد القبول

## الحالات
- **السوق مفتوح:** بيتحدث تلقائي.
- **السوق مغلق** (الجمعة 5 العصر → الأحد 6 المغرب بتوقيت نيويورك): بيتكتب «السوق مغلق» والسعر هو آخر إغلاق.
- **المصدر وقع:** بيتكتب «الأسعار متوقفة» مع وقت آخر قراءة ناجحة. مفيش رقم قديم بيتعرض كأنه حالي.
- **التغير عن أمس:** من قراءاتنا المحفوظة. لو مفيش قراءة قديمة كفاية، بيتكتب «—».

## النشر
### على GitHub Pages (المسار الكامل: استضافة + كرون + تاريخ)
1. اعمل ريبو جديد (public) وارفع الملفات دي كلها.
2. Settings → Actions → General → Workflow permissions: **Read and write**.
3. Settings → Pages → Source: **Deploy from a branch** → `main` / `/ (root)`.
4. Actions → «تحديث أسعار الذهب» → Run workflow (أول مرة يدوي)، وبعدها بيشتغل كل 10 دقايق.
   GitHub أحيانًا بيأخر الكرون دقايق، وبيوقفه لو الريبو قعد 60 يوم من غير أي نشاط — الكوميتات بتحل ده.
5. الموقع بيبقى على `https://<user>.github.io/<repo>/`. لما يجيب دومين، بيتحط من Custom domain.

### على surge.sh (النسخة الحالية)
```bash
npx surge /path/to/gold-site-live gold-misr.surge.sh
```
الباسورد في الـ Vault باسم «Surge.sh — gold-misr.surge.sh». النشر على surge ثابت: مفيش كرون،
فالتاريخ مش بيتجمع، لكن الأسعار بتتحدث في المتصفح من المصادر مباشرة.

## المصادر وشروطها
- **gold-api.com** — مجاني، بدون مفتاح، CORS مفعّل. شروطه مش بتقول حاجة واضحة عن إعادة نشر تجارية؛
  قبل التوسع أو الإعلانات، الأفضل مصدر مدفوع (goldapi.io / metals.dev / Twelve Data) بترخيص صريح.
- **open.er-api.com** (exchangerate-api.com) — مجاني، تحديث يومي، **بيطلب attribution**، ومسموح
  باستخدامه في تحويل العملات مع الكاش، وممنوع إعادة نشر الفيد نفسه. الـ attribution موجود في الفوتر.
- **Frankfurter** مش بينفع: مفيش EGP في أسعار البنك المركزي الأوروبي (بيرجع 404).


## التشغيل الفعلي (اللي شغال دلوقتي)
- الريبو: `github.com/goldmisr/gold-misr` (public) — فيه كل الموقع.
- `.github/workflows/update-prices.yml` بيشتغل كل 10 دقايق: بيجيب الأسعار، بيكتب `data/`، بيعمل كوميت، وبعدها بينشر على **gold-misr.surge.sh**.
- النشر على surge بيستخدم سيكرتين في الريبو: `SURGE_LOGIN` و `SURGE_TOKEN` (Settings → Secrets and variables → Actions).
- GitHub Pages مش مفعّل؛ دومين النشر هو `gold-misr.surge.sh` لأنه هو اللي متسجل في أدسنس.

### تحذير مهم
`data/latest.json` و `data/history.json` ملك الوركفلو. **متضفش الموقع يدويًا من نسخة محلية قديمة**، لأن ده بيرجّع البيانات لآخر قراءة محلية ويمسح اللي الوركفلو كتبه.
قبل أي نشر يدوي: `curl -s https://raw.githubusercontent.com/goldmisr/gold-misr/main/data/latest.json -o data/latest.json` ونفس الحاجة لـ history.json.

## أدسنس
- السكريبت في هيد كل صفحة بالـ client `ca-pub-4505462614439403`.
- `ads.txt` فيه السطر الحقيقي.
- الأماكن مخفية تمامًا لحد ما تحط رقم الوحدة الإعلانية في `window.__ADS.slots` (في هيد كل صفحة). للفحص: `?ads=debug`.

## قبل التقديم على أدسنس
1. دومين حقيقي (subdomain مجاني زي *.surge.sh أو *.github.io مش مضمون مع أدسنس).
2. `ads.txt` فيه سطر جوجل الحقيقي.
3. بريد تواصل حقيقي في `contact.html` (دلوقتي نص مؤقت).
4. صفحات: الخصوصية ✅، عن الموقع ✅، المقالات ✅.
5. مساحتين الإعلان جاهزين في `index.html`: ابحث عن `AD SLOT A` و `AD SLOT B`.
