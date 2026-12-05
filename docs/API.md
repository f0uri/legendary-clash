# واجهة API

الأساس: `/api/v1`. جميع الطلبات والاستجابات JSON ما لم endpoint صورة/رفع. النصوص والأخطاء عربية.

## الصحة والعام
- `GET /health`
- `GET /config`: العناصر والندرة وأنواع البطاقات وإعدادات اللعب العامة.

## الحساب
- `POST /auth/register` — `email,password,displayNameAr`
- `POST /auth/login` — `email,password`
- `POST /auth/logout`
- `GET /auth/me`

## المحتوى والمجموعة
- `GET /cards` — بطاقات منشورة مع مرشحات `type,element,rarity,q`
- `GET /cards/:slug`
- `GET /collection`
- `GET /decks`
- `POST /decks` — `nameAr,cards[{cardId,isMonster}]`
- `PUT /decks/:id`
- `POST /decks/:id/activate`
- `DELETE /decks/:id`

## المعارك
- `POST /battles/pve` — `deckId,difficulty`
- `GET /battles/:id`
- `POST /battles/:id/actions` — `action:{type,...}`
- `GET /battles?scope=mine`
- `POST /battles/pvp` — إنشاء غرفة عبر Durable Object
- `POST /battles/pvp/join` — `code,deckId`

## التقدم والاقتصاد
- `GET /progress`
- `POST /daily/claim`
- `POST /missions/:id/claim`
- `GET /packs`
- `POST /packs/:id/open`
- `GET /shop`
- `POST /shop/:id/purchase`

## المجتمع
- `GET /friends`
- `POST /friends/requests` — `email`
- `POST /friends/requests/:id` — `action:accept|reject`
- `GET /rankings`

## الإدارة (دور admin)
- `GET /admin/overview`
- `GET|POST /admin/cards`، `PATCH|DELETE /admin/cards/:id`، `POST /admin/cards/:id/publish`
- `POST /admin/cards/:id/image` — `multipart/form-data` بحقل `image`
- `GET|POST /admin/skills`، `PATCH /admin/skills/:id`
- `GET /admin/players`، `PATCH /admin/players/:id`
- `GET|POST /admin/rewards/grant`، `GET /admin/rewards/grants`
- `GET|POST|PATCH /admin/packs`
- `GET|POST|PATCH /admin/events`
- `GET|PUT /admin/config`
- `GET|PUT /admin/elements`
- `GET|POST|PATCH /admin/announcements`
- `GET|POST /admin/updates`
- `GET /admin/logs`

## الأمان

- الجلسة في Cookie، وCSRF في الترويسة `X-CSRF-Token` للطلبات غير الآمنة.
- رموز الأخطاء ثابتة مثل `AUTH_REQUIRED` و`FORBIDDEN` و`VALIDATION_ERROR` و`RATE_LIMITED`.
- لا accept لأي نتيجة قتال أو مكافأة قادمة من العميل.
