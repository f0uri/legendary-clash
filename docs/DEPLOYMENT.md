# النشر والتشغيل

## المتطلبات

- Node.js 22+
- حساب Cloudflare وحاوية D1 وR2 وKV
- Wrangler (`npm install` ثم `npx wrangler login`)

## الإعداد المحلي

1. انسخ القيم الحقيقية إلى `wrangler.jsonc` أو استخدم `wrangler secret put` للأسرار.
2. `npm run db:migrate:local`
3. `npm run dev`
4. `npm run dev:web` و`npm run dev:admin`
5. أنشئ أول مسؤول بكلمة مرور قوية عبر `npm run bootstrap:admin`.

## النشر

1. طبّق كل migrations عن بعد، بما فيها `0003_modes.sql` المطلوبة للأنماط التنافسية.
2. `npx wrangler deploy --config wrangler.jsonc`
3. انشر `apps/web/dist` و`apps/admin/dist` عبر Cloudflare Pages.
4. اضبط `ALLOWED_ORIGINS` على نطاقات Pages الحقيقية.
5. اضبط `ENVIRONMENT=production` ليتم تفعيل Secure cookies.

## CI

Workflow يتحقق من الأنواع والاختبارات والبناء وتجفيف Worker. أسرار Cloudflare تضاف في GitHub Secrets ولا تُكتب في المستودع.

## Android

مشروع Kotlin/Jetpack Compose موجود في `apps/android`. يحتاج البناء إلى JDK 17 وAndroid SDK على جهاز المالك. عنوان API يُضبط عبر Gradle property `legendaryApiBaseUrl` أو متغير المستودع `ANDROID_API_BASE_URL` في CI.

Workflow `.github/workflows/android.yml` يثبّت Java وGradle ويستخدم Android SDK المثبت على runner، يفك keystore مؤقتًا، يشغّل `gradle assembleRelease`، يفحص التوقيع عبر `apksigner`، ثم يرفع `legendary-clash-release-apk`. أسرار التوقيع وإعداداته موثقة في [Android CI](ANDROID_CI.md) ولا تُحفظ في المستودع.
