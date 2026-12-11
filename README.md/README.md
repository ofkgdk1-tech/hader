# حاضر - Hader | منصة الفعاليات

منصة لعرض الفعاليات والتسجيل فيها، مع لوحة تحكم للمنظم.

## التشغيل محليا
npm install
npm start
افتح http://localhost:3000

## متغيرات البيئة
انظر ملف .env.example
- MONGODB_URI
- ADMIN_PASSWORD
- SESSION_SECRET

## النشر على Railway
1. اربط الريبو في Railway
2. ضع متغيرات البيئة في Variables
3. انشر واعمل Generate Domain

## الصفحات
- / الرئيسية
- /event.html?id=... تفاصيل والتسجيل
- /success.html تأكيد التسجيل
- /admin/login.html دخول الأدمن
- /admin/ لوحة الأدمن
