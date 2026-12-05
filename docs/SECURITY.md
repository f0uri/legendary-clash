# الأمان

## الضوابط المنفذة

- PBKDF2-SHA-256 بملح عشوائي و100,000 دورة لكلمة المرور.
- جلسات opacity 256-bit؛ قاعدة البيانات تحفظ البصمة فقط.
- Cookie محمية وSameSite Strict، وCSRF مستقل.
- Zod لكل مدخلات JSON.
- استعلامات D1 Parameterized دائمًا.
- Rate limits لتسجيل الدخول والتسجيل والإجراءات الحساسة.
- تحقق من Origin/Sec-Fetch-Site للطلبات المتصفح.
- صلاحيات إدارية على كل endpoint إداري.
- تحقق من توقيع الملف وحجمه ونوعه قبل R2.
- مفاتيح R2 عشوائية وغير قابلة للتخمين.
- Audit logs للإجراءات الإدارية ومنح المكافآت.
- منع تكرار المكافآت بقيد فريد ومعاملات ذرية.
- عميل لا يستطيع إرسال HP أو ضرر أو فائز أو عملات.

## أسرار المالك المطلوبة

| الاسم | الغرض |
|---|---|
| `D1_DATABASE_ID` | معرّف قاعدة D1 (إعداد Wrangler وليس كلمة سر) |
| `KV_NAMESPACE_ID` | معرّف KV |
| `R2_BUCKET_NAME` | اسم حاوية الصور |
| `CLOUDFLARE_API_TOKEN` | نشر CI عبر GitHub Secret |
| `CLOUDFLARE_ACCOUNT_ID` | نشر CI عبر GitHub Secret |
| `ADMIN_BOOTSTRAP_EMAIL` | برنامج إنشاء أول مسؤول |
| `ADMIN_BOOTSTRAP_PASSWORD` | كلمة مرور أول مسؤول عبر بيئة آمنة فقط |

لا يوجد JWT secret أو مفتاح R2 في الشيفرة. لا تُضف هذه القيم إلى Git أو `.dev.vars` الملتزم.
