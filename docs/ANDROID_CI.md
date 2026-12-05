# بناء APK موقّع عبر GitHub Actions

Workflow: `.github/workflows/android.yml`.

- يعمل على push إلى `main` أو `arena/**` عند تغيير ملفات Android، ويمكن تشغيله يدويًا من Actions.
- يثبّت Temurin JDK 17 وGradle 8.13، ويستخدم Android SDK المثبت مسبقًا على runner، ثم ينفّذ `gradle --no-daemon assembleRelease`.
- يفحص التوقيع الفعلي بـ`apksigner verify --verbose --print-certs`.
- يرفع artifact باسم `legendary-clash-release-apk` يحتوي `legendary-clash-release.apk` لمدة 14 يومًا عند اكتمال إعداد الإنتاج.
- إذا كانت أسرار التوقيع أو عنوان API ناقصة، يبني APK تحقق قابلًا للتثبيت بمفتاح CI مؤقت ويرفعه باسم `legendary-clash-verification-apk` مع تحذير. هذا المسار للتحقق من البناء فقط وليس إصدارًا عامًا ولا يتصل بـAPI حقيقي.

## إعدادات المستودع

أنشئ keystore للإصدار مرة واحدة واحتفظ به خارج Git. مثال توليد المفتاح (لا تستخدم كلمة المرور التجريبية في الإنتاج):

```bash
keytool -genkeypair -v -keystore legendary-release.jks \
  -alias legendary -keyalg RSA -keysize 2048 -validity 10000
base64 -w0 legendary-release.jks > legendary-release.jks.base64
```

أضف GitHub Secrets من قيمك الحقيقية:

| Secret | المحتوى |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | مخرجات base64 لملف keystore كاملًا |
| `ANDROID_KEYSTORE_PASSWORD` | كلمة مرور keystore |
| `ANDROID_KEY_ALIAS` | alias المفتاح، مثل `legendary` |
| `ANDROID_KEY_PASSWORD` | كلمة مرور المفتاح |

أضف Repository variable:

| Variable | المحتوى |
|---|---|
| `ANDROID_API_BASE_URL` | عنوان Worker الحقيقي بـHTTPS، مثل `https://api.example.com` دون مسار `/api/v1` |

يمرّر workflow القيم إلى Gradle عبر `ORG_GRADLE_PROJECT_*`. يقرأ `app/build.gradle.kts` خصائص التوقيع ويطبّق signing config على release فقط. يمكن أيضًا تمرير الخصائص محليًا:

```bash
cd apps/android
gradle assembleRelease \
  -PlegendaryApiBaseUrl=https://api.example.com \
  -PreleaseStoreFile=/absolute/path/legendary-release.jks \
  -PreleaseStorePassword=... \
  -PreleaseKeyAlias=legendary \
  -PreleaseKeyPassword=...
```

لا تضع keystore أو كلمات المرور أو `release.properties` في Git. ملف `release.properties` مدعوم محليًا لكنه غير متتبّع ويجب حمايته.

## التحقق المحلي

لم تُنفّذ ترجمة Android محليًا داخل بيئة Agent لغياب JDK وAndroid SDK. تم تشغيل workflow بنجاح على GitHub في run `47582906495`؛ اجتاز `assembleRelease` وفحص `apksigner`، ورفع APK تحقق بحجم 1,297,719 بايت. بعد إضافة إعدادات الإنتاج، شغّل workflow ونزّل artifact الإنتاجي، ثم ثبّته على جهاز حقيقي للتحقق من تسجيل الدخول واتصال Worker.
