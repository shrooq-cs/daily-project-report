<div dir="rtl">

# 🏗️ تقرير يومي للمشاريع

**مولّد ذكي للتقارير اليومية لمواقع المشاريع الإنشائية.** يكتب المهندس ملاحظاته بأي لهجة، ويحوّلها النظام بالذكاء الاصطناعي إلى تقرير هندسي رسمي بالعربية الفصحى، ثم يصدّره ملف PDF جاهز للطباعة فيه شعار الشركة وبيانات المشروع وصور الموقع.

### 🌐 جرّب الموقع مباشرة: **[shrooq-cs.github.io/daily-project-report](https://shrooq-cs.github.io/daily-project-report/)**

![الواجهة الرئيسية](docs/images/01-home.png)

---

## 📌 المشكلة

يكتب مهندس الموقع ملاحظاته اليومية بسرعة وبلهجته، مثل:

> اليوم صبينا سقف الدور الثاني والخرسانة تأخرت ساعتين وتم فحص الموقع بعد الانتهاء

وتحويلها إلى تقرير رسمي منسق يأخذ وقتاً كل يوم، ويختلف شكله من مهندس لآخر.

## ✅ الحل

يأخذ النظام الملاحظات كما هي، ويحوّلها إلى تقرير بصياغة هندسية رسمية:

> تم اليوم صب سقف الدور الثاني، وقد تأخر وصول الخرسانة لمدة ساعتين، وتم فحص الموقع بعد الانتهاء من أعمال الصب.

بعدها يطلع التقرير PDF موحّد الشكل بنقرة واحدة.

![التقرير بعد الإنشاء](docs/images/02-report.png)

---

## ✨ المميزات

| الميزة | الوصف |
|---|---|
| 🤖 **صياغة بالذكاء الاصطناعي** | يحوّل الملاحظات العامية إلى عربية فصحى هندسية باستخدام Google Gemini، والتقرير يطلع في ثانية تقريباً |
| 🛡️ **فحص ضد الاختلاق** | كل جملة في التقرير تُربط بالعبارة الأصلية من الملاحظات (Structured Output)، وأي جملة ما لها أصل أو فيها رقم جديد تظهر للمراجعة |
| ✍️ **تصحيح إملائي** | زر يصحح الملاحظات إملائياً ونحوياً قبل إنشاء التقرير |
| 📄 **تصدير PDF** | تقرير A4 بترويسة الشركة، وجدول بيانات من اليمين لليسار، وتفاصيل الأعمال، وخانات التوقيع والختم. يطلع من زر "تحميل / طباعة PDF" ثم **حفظ كـ PDF** |
| 👁️ **معاينة** | عرض شكل التقرير داخل الصفحة قبل الطباعة |
| 📷 **صور الموقع** | إرفاق صور متعددة، تُصغَّر في المتصفح وتُعدَّل صور الجوال المقلوبة تلقائياً، وتظهر صورتين في كل صف |
| 🗓️ **تعبئة تلقائية** | التاريخ واليوم والساعة تنعبّى تلقائياً، واليوم يتغير مع التاريخ |
| 🧩 **خانات مرنة** | إضافة خانة جديدة في أي مكان، أو حذفها، أو تغيير اسمها بالضغط عليه |
| 🏢 **هوية الشركة** | تغيير اسم الشركة بالعربي والإنجليزي، ورفع شعار، واختيار شكل إطاره، وتنحفظ في المتصفح |
| 📱 **متجاوب مع الجوال** | الواجهة تتكيف مع الشاشات الصغيرة |

---

## 📄 مثال على التقرير الناتج

<p align="center">
  <img src="docs/images/03-pdf.png" width="600" alt="مثال على ملف PDF">
</p>

ملف المثال كامل: [`docs/sample-report.pdf`](docs/sample-report.pdf)

## 📱 على الجوال

<p align="center">
  <img src="docs/images/04-mobile.png" width="300" alt="الواجهة على الجوال">
</p>

---

## 🛠️ التقنيات

- **الخادم:** Python · Flask
- **الذكاء الاصطناعي:** Google Gemini (Gemini 3.5 Flash Lite، مع 3.8 Flash احتياط) مع Structured Output
- **الاستضافة:** GitHub Pages للواجهة، و Cloudflare Workers للوسيط
- **PDF:** طباعة المتصفح في نسخة Pages، و ReportLab مع arabic-reshaper و python-bidi في نسخة Flask
- **الصور:** Pillow
- **الواجهة:** HTML · CSS · JavaScript بدون مكتبات، واتجاه RTL

## ⚙️ طريقة عمل الفحص

1. يطلب النظام من النموذج رداً بصيغة JSON محددة: كل جملة رسمية (`text`) ومعها العبارة التي استند إليها من الملاحظات (`source`).
2. يوحّد النصين: يشيل التشكيل والتطويل، ويوحّد الألف والياء والتاء المربوطة، ويحوّل الأرقام الهندية إلى عربية.
3. يتأكد أن كل `source` موجود فعلاً في الملاحظات، وأن الجملة ما فيها رقم غير موجود في الأصل.
4. الجمل اللي ما تنجح في الفحص تظهر في تنبيه أحمر عشان المهندس يراجعها ويعدّلها قبل التصدير. التنبيه نفسه ما يطلع في ملف PDF.

---

## 🏛️ البنية

```
المتصفح (GitHub Pages)  ──►  Cloudflare Worker  ──►  Google Gemini
  docs/index.html            worker/worker.js
  الواجهة + PDF               المفتاح محفوظ سري
```

- **الواجهة** على GitHub Pages: ملف HTML واحد، والـ PDF ينطلع من المتصفح نفسه عن طريق "طباعة ← حفظ كـ PDF"، عشان يطلع الخط العربي صحيح.
- **الوسيط** على Cloudflare Workers: يحفظ مفتاح Gemini كـ Secret بحيث ما يظهر لأي زائر، ويقبل طلبات الموقع بس (CORS)، وفيه حد 30 طلب بالساعة لكل مستخدم، ويسوي فحص الجمل.
- **النماذج:** يستخدم `gemini-3.5-flash-lite` لأنه سريع، ويعيد المحاولة 3 مرات إذا كان عليه ضغط، وبعدها يجرب `gemini-3.8-flash` كاحتياط. وكل محاولة لها مهلة 20 ثانية عشان الموقع ما يعلّق. تقدر تغيّر الترتيب من `MODELS` في أول `worker.js`.

## 🚀 النشر

1. **Cloudflare:** أنشئ Worker والصق فيه `worker/worker.js`، وبعدها من Settings ← Variables and Secrets أضف Secret باسم `GEMINI_API_KEY`.
2. حط رابط الـ Worker في `API_URL` داخل `docs/index.html`، وحط رابط موقعك في `ALLOWED_ORIGINS` داخل `worker.js`.
3. **GitHub Pages:** من Settings ← Pages اختر الفرع `main` والمجلد `/docs`.

## 💻 التشغيل محلياً (نسخة Flask)

```bash
git clone https://github.com/shrooq-cs/daily-project-report.git
cd daily-project-report
pip install -r requirements.txt
```

انسخ `.env.example` إلى `.env` وحط مفتاح Gemini:

```env
GEMINI_API_KEY=your_gemini_api_key_here
```

ثم شغّل:

```bash
python app.py
```

وافتح المتصفح على `http://127.0.0.1:5000`

> **ملاحظة:** خط PDF مضبوط على `C:/Windows/Fonts/arial.ttf`. إذا كنت على Linux أو macOS، غيّر المسار في `app.py` لخط يدعم العربية (مثل `DejaVuSans.ttf` أو Noto Naskh Arabic).

## 📁 هيكل المشروع

```
daily-project-report/
├── docs/
│   ├── index.html      # الموقع على GitHub Pages
│   └── images/         # صور الـ README
├── worker/
│   └── worker.js       # وسيط Cloudflare (يحفظ مفتاح Gemini)
├── app.py              # نسخة Flask للتشغيل المحلي
├── web/                # واجهة نسخة Flask
├── requirements.txt
└── .env.example
```

## 🔌 نقاط الـ API

| المسار | الوظيفة |
|---|---|
| `POST /report` | يحوّل الملاحظات إلى تقرير رسمي ويرجع التنبيهات (Worker و Flask) |
| `POST /correct` | تصحيح إملائي ونحوي للملاحظات (Worker و Flask) |
| `POST /download-pdf` | ينشئ ملف PDF على الخادم (نسخة Flask بس) |

---

</div>

## English summary

**Daily Project Report** is a Flask web app that turns a site engineer's informal Arabic notes into a formal daily construction report using Google Gemini, then exports it as a branded A4 PDF with project details, site photos, and signature/stamp fields. Each generated sentence is tied to a quoted source phrase from the notes. Sentences without a source, or with numbers not in the notes, are flagged for review.

**Live:** https://shrooq-cs.github.io/daily-project-report/ — static front end on GitHub Pages, Gemini calls go through a Cloudflare Worker that keeps the API key secret.

**Stack:** Cloudflare Workers, GitHub Pages, Google Gemini (3.5 Flash Lite with 3.8 Flash fallback, structured output), vanilla JS (RTL), browser print-to-PDF. A Flask + ReportLab version is included for running locally.
