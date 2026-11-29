# PROJECT_MAP.md — متجر متجري

> GENERATED_AT: 2026-11 (تحقّق عبر shell: 2026-11-29 05:16 +03:00)
> SOURCE_OF_TRUTH: `index.html` — وهو الملف الذي تخدمه GitHub Pages فعلياً.

## [TECH_STACK]

| الطبقة | التقنية | الإصدار/المرجع | تاريخ التحقق |
| --- | --- | --- | --- |
| الواجهة | HTML + CSS + JS مضمّنة في ملف واحد | `index.html` (~354KB) | 2026-11 |
| النشر | GitHub Pages ( فرع `main` ) | `muhammadfx331.github.io/store` | 2026-11 |
| البيانات | Google Apps Script → Sheet (`products=1`, `pros=1`, `vehicles=1`, `ratings=1`, POST orders) | رابط مُضمّن في `index.html` + `apps-script.fixed.gs` للصق في محرر السكربت | 2026-11 |
| إشعارات الجوال | OneSignal Web SDK v16 (`external_id` = آخر 9 أرقام أو `adm…`) + REST `/notifications` | App ID عام في `index.html`؛ الـ Key سري في Script Properties فقط | 2026-11 |
| الحالة المحلية | `localStorage` (`cart`,`favs`,`orders`,`owner`,`ratings`,`vehDraft`) | متصفح المستخدم | 2026-11 |
| PWA | `manifest.webmanifest` + `sw.js` + أيقونات | ملفات في الجذر | 2026-11 |
| الاختبار | jsdom (dev فقط) | **31.0.1** — dist-tag `latest`، غير deprecated | 2026-11 |
| التشغيل | Node v26.13.1 / npm 11.20.0 | `node --version` / `npm --version` | 2026-11 |

## [SYSTEM_FLOW]

> كل سطر = هدف قابل للتحقق: مُدخل → معالجة → مُخرج → معيار نجاح.

1. فتح الصفحة → جلب المنتجات من الـ Sheet → رسم `#grid` → عدد البطاقات > 0 وصفر أخطاء runtime.
2. بحث/سعر/ترتيب/عروض → تصفية محلية → شبكة محدّثة + `#resCount` → النتيجة المطلوبة ظاهرة و«مسح الفلاتر» يعيد الكل.
3. «أضف للسلة» → `cart` في `localStorage` → عدّاد `#cnt` و`#items` → العدد يساوي الكمية المختارة.
4. فتح السلة → تعديل الكمية/الحذف → إجمالي محدّث → `#total` equals Σ(price×qty).
5. الاسم/الهاتف/العنوان/المحافظة → «أرسل الطلب عبر واتساب» → حفظ الطلب محلياً + POST للـ Sheet → فتح `wa.me` برسالة تحتوي الطلب.
6. رمز الطلب (مثال `261123-K7F`) → «تتبّع» → حالة + خط زمني `.tl` → الخطوة الحالية نابضة والحالات السابقة مكتملة.
7. زر القلب → `favs` → نافذة المفضلة → «أضف الكل للسلة» ينقل كل المنتجات.
8. تبويب الخدمات → تصنيف → قائمة مهنيين → زر اتصال/واتساب → يفتح رقم صاحب المهنة.
9. «سجّل كصاحب مهنة» → بيانات + رمز تعديل → ملف قيد المراجعة → «ملفي» يفتح الصفحة بعد الموافقة فقط.
10. تبويب المركبات/الإعلانات → نموذج + صور (≤6) → نشر أو بديل واتساب → ظهور البطاقة أو رسالة واضحة عند تعذّر السيرفر.
11. صفحة منتج → نجوم 1–5 + رأي → صف `التقييمات` بحالة «قيد المراجعة» → تغيير الحالة إلى «نعم» يظهر المتوسط والعدد بالمتجر.
12. تبديل اللغة/العملة/الوضع الليلي → إعادة رسم النصوص والألوان → النص يبقى عربياً أو كورمانجياً والوضع محفوظ.
13. السماح بالإشعارات/تغيّر الاشتراك → `OS.login(last9(الهاتف) أو adm…)` → OneSignal يربط الجهاز بـ external_id → تغيير «الحالة» بالجدول يرسل إشعاراً (`recipient_count > 0`).
14. دليل المهنيين → «زيارة الملف» → هاش `#u=الاسم` → صفحة ملف عامة (بيانات المتجر + المعرض + منتجات المحل) → «رجوع» يعيد التمرير وإضاءة التبويب الصحيحة.
15. فتح أي `<dialog>` (مفضلة/منتج/إشعارات…) → `html/body:has(dialog[open])` يمنع تمرير الخلفية → الإغلاق (X/Escape/نقر الخلفية) يعيد التمرير تلقائياً.
16. اختيار Kurdî مع اللغة محفوظة → `addKU` مبكر قبل أول `render()` + ترجمة الخيارات والـ placeholders → لا تبقى حقول عربية في العرض الأول ولا بعد التبديل.
17. طلب غير مقروء/إشعار جديد → `syncAppBadge()` → `navigator.setAppBadge(n)` → شارة رقمية على أيقونة PWA في المتصفحات الداعمة؛ تُمسح عند فتح الإشعارات أو تبويب الطلبات فقط.
18. قسم الخريطة → طلبات زبائن متحركة (CSS) + رابط سعر الصرف `open.er-api.com` (كاش 6 ساعات + احتياطي 120) → حركة بلا API مدفوع ورقم SYP ظاهر في التذييل.
19. شاشة ≤640px → `.seg`/`.tgrid` يتحولان لتمرير أفقي بـ `flex:0 0 auto` و`min-width:max-content` → لا قصّ لاسم «الخدمات وأصحاب المهن» ولا للبلاطات، ومساحة اللمس تبقى كافية.
20. الضغط على بلاطة مهنة → تحديث `aria-pressed` في العقدة نفسها + `pros(true)` + `data-no-reveal="1"` → لا إعادة إدخال للعقد ولا وميض، واللون ينتقل بانتقال CSS موجود.

## [ARCHITECTURE]

- المصدر الوحيد للمنتج: `index.html`. لا خطوة build لـ Pages؛ ملفات `App.tsx`/`ui.tsx`/`route.ts`/CSS المتفرّقة هي بقايا قالب Next **غير مستخدمة في النشر**.
- طبقة الأنيميشن الجديدة: كتلة CSS واحدة في نهاية `<style>` (إضافة فقط). لا Shared/Core: مسار `index.html` مكرَّر مرتين في ملفَي اختبار فقط، بلا منطق، فالتجريد غير مبرَّر (Simplicity First).
- حدود التعديل: الحركات تعمل بـ CSS وتُعطَّل تلقائياً مع `prefers-reduced-motion`؛ تغييرات JS في الإشعارات كانت سطرية (login/autoResubscribe/مستمعو الحالة) ولم تمسّ السلة أو الطلبات.
- الترجمة: كتلة `addKU` واحدة قبل أول `chips();render()` تسبق الكتل المتأخرة؛ `trPh()` ترجم الـ placeholders و`document.title` يُحدَّث مع اللغة؛ خيارات المدن/المركبة تُترجم عبر `tr()` لا عبر template مزدوج.
- التنقل: `navSync()` صار يعرف حالة `#ppage`، و`hideProfile()/showProfile()` تستدعيانه؛ أُزيلت الإضاءة اليدوية في زر «ملفي».
- النوافذ والشارة: قفل التمرير CSS-only عبر `:has(dialog[open])`؛ `badge()/addNotif()/الجرس/visibilitychange` تستدعي `syncAppBadge()` بدل المسح عند كل فتح.
- الخريطة: طبقة `.map-req` داخل SVG موجودة مع `.lite` و`prefers-reduced-motion`؛ سعر الصرف كان موجوداً أصلاً ويبقى مصدره مجانياً بدون مفتاح مع attribution.
- الموبايل: كتلة CSS أخيرة في `<style>` تتجاوز `.seg button{flex:1}` و`#tabVeh{white-space:nowrap}` على الشاشات الصغيرة فقط؛ `.tgrid` يصير flex أفقي بـ snap، والعمودي/الـ desktop كما كان.
- البلاطات: `pros(listOnly)` يبني الشريط مرة واحدة؛ الضغط يحدّث `aria-pressed` فقط ويعيد القائمة مع منع `.rv` عبر `data-no-reveal`، فلا وميض ولا إعادة تشغيل `popIn`.
- التطبيق: TWA عبر PWABuilder/Bubblewrap هو المسار المجاني الأنسب، لكنه لا يحوّل اشتراك OneSignal Web إلى أصلي ولا يعطي شارة رقمية على أندرويد؛ `/.well-known/assetlinks.json` يجب أن يكون في جذر الدومين `muhammadfx331.github.io` وبصمة توقيع حقيقية.
- OneSignal: `serviceWorkerPath` نسبية بلا slash بادئ، والـ scope `/store/push/onesignal/` منفصل عن `sw.js` الخاص بـ PWA. الـ REST Key لا يظهر أبداً في `index.html`.
- الإشعارات من Apps Script: `pushOS_` يستخدم `Authorization: Key …` على `https://api.onesignal.com/notifications`، ويفحص `recipient_count`، ويحفظ `LAST_PUSH` للفحص دون كشف السر.
- الاختبار: `smoke.mjs` و`smoke-store.mjs` يحمّلان `index.html` عبر jsdom مع محاكاة `fetch` و`matchMedia` و`<dialog>`؛ السكربت يُفحص أيضاً بـ `node --check`.

## [ORPHANS & PENDING]

| البند | السبب | المطلوب لحلّه | الحالة |
| --- | --- | --- | --- |
| `route.ts` يستورد `@/db` غير موجود | بقايا قالب Next | إما حذف الملف أو إضافة `db/` — لم يُطلب، لم يُلمس | pre-existing |
| `jsdom` غير مضاف رسمياً لـ `package.json` | ثُبّت محلياً بـ `--no-save` لتجنّب تغيير القفل | إضافة devDependency + سكربت `test:smoke` عند الموافقة | pending |
| الدفع المباشر لـ GitHub | لا `GITHUB_TOKEN` ولا `gh` في البيئة | توفير توكن بصلاحية `contents:write` أو رفع الملفات يدوياً | blocked |
| تغييرات الواجهة والاختبارات محلية فقط | لم يتوفر توكن | رفع `index.html` + `smoke.mjs` + `smoke-store.mjs` + هذا الملف + `USAGE.md` | pending |
| `apps-script.fixed.gs` ليس على GitHub | سكربت الجدول يُpaste في محرر Apps Script لا في Pages | لصق المحتوى في محرر السكربت + نشر إصدار جديد + تشغيل «تفعيل إشعارات الجوال» | pending |
| نشر الويب في Apps Script | فحص المتصفح الحي أعاد HTML/302 بدل JSON على `?ratings=1` | إعادة النشر بـ «任何人 / Anyone» + «من أنا» وتحديث رابط `/exec` إن تغيّر | pending |
| تحقّق وصول الإشعار للمستخدم | يحتاج subscription حقيقي وصلاحية إشعار مسموحة | تشغيل «فحص الإشعارات» ثم «تجربة إشعار على رقم» من قائمة السكربت | pending-user |
| شارة رقمية على أيقونة PWA بعد إغلاق المتجر بالكامل | واجهة الويب لا تستطيع تحديث شارة أيقونة مشغّل مع إغلاق الصفحة؛ OneSignal Web لا يدعم badge، وAndroid/iOS لا يوفران BADGE API للويب | يتطلب تطبيق TWA/أصلي أو الاعتماد على نقطة الإشعار التي يرسمها النظام؛ ما أُضيف في المتجر هو الشارة في المتصفحات الداعمة أثناء تشغيل التطبيق | limited-by-platform |
| تحذيرات `npm`: `eslint@9.39.4` و `@esbuild-kit/*` deprecated + 5 ثغرات moderate | تابعة لـ `package.json` الحالي، سابقة لعملنا | ترقية منظومة البناء بقرار منفصل؛ لم تُمسّ (خارج النطاق) | pre-existing |
| تحويل المتجر إلى TWA/APK | `assetlinks.json` موجود تحت `/store/.well-known/` بينما Chrome يطلبه في جذر الدومين، والبصمة الحالية غير قابلة للتحقق بدون keystore/Play App Signing | نقل الملف إلى `https://muhammadfx331.github.io/.well-known/assetlinks.json` (أو دومين مخصص) واستبدال البصمة ببصمة التوقيع الحقيقية قبل بناء APK/AAB | pending-user |
| إشعارات أصلية/شارة رقمية بعد إغلاق التطبيق | TWA + OneSignal Web يبقيان على Web Push؛ لا FCM ولا badge رقمي على أندرويد | إن كانت الشارة شرطاً: Capacitor/Android + OneSignal Android SDK + FCM + منطق badge/clear | decision-needed |
