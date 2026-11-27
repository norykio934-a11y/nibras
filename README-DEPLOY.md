# حزمة النشر النهائية المراجعة لمنصة نبراس المعرفة (v33-verified)

هذه الحزمة مفحوصة ومراجعة بالكامل وجاهزة للنشر المباشر على **حساب Netlify جديد** دون أي خطوات build إضافية، مع توافق 100% مع قاعدة بيانات Firebase الحالية.

## خطوات الرفع على حساب Netlify جديد (لتجنب خطأ Page Not Found نهائياً)

### الطريقة الأسرع (عبر GitHub — موصى بها لتشغيل دوال المعلم الذكي `netlify/functions`):
1. فك ضغط الملف `nibras-almaarefa-v33-verified.zip` وضع **محتوياته مباشرة** في جذر مستودع GitHub جديد (بحيث يكون `index.html` و`netlify.toml` و`package.json` ومجلد `netlify/` في المستوى الأول مباشرة — **بدون مجلد وسيط**).
2. في حساب Netlify الجديد: اختر **Add new site → Import an existing project** واربطه بالمستودع.
3. تأكد من الإعدادات:
   - **Build command:** اتركه فارغاً (لا حاجة لأمر بناء).
   - **Publish directory:** `.`
4. قبل النشر (أو من **Site configuration → Environment variables**) أضف المتغيرات التالية:
   - `GEMINI_API_KEY`: مفتاح Google AI Studio (أو `GEMINI_API_KEYS` لعدة مفاتيح مفصولة بفاصلة).
   - *(اختياري)* `FIREBASE_SERVICE_ACCOUNT`: محتوى ملف JSON لحساب الخدمة لتفعيل إشعارات الخلفية (`send-push.js`).
   - *(اختياري)* `ELEVENLABS_API_KEY` و`ELEVENLABS_VOICE_ID` لصوت المعلم المميز (يوجد صوت عربي مجاني احتياطي تلقائياً بدونهما).
5. اضغط **Deploy site** — سيفتح الموقع مباشرة بدون أي خطأ 404.

### ملاحظة مهمة حول الرفع اليدوي (Drag & Drop):
- الرفع اليدوي (سحب المجلد إلى Netlify Drop) يشغّل الواجهة وكل ميزات Firebase فوراً، **لكن** دوال الخادم (`netlify/functions/gemini.js` و`tts.js` و`send-push.js`) تتطلب النشر عبر **GitHub** أو **Netlify CLI** (`npx netlify-cli deploy --prod`) حتى يعمل المعلم الذكي ومولّد الاختبارات AI.

## تحديث قواعد Firestore (مرة واحدة في Firebase Console)
انسخ محتوى `firestore.rules` المرفق في هذه الحزمة وانشره في Firebase Console (قسم Firestore Rules) — متوافق 100% مع الموقع القديم والجديد معاً.
