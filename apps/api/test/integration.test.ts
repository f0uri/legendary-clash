import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Miniflare } from 'miniflare';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

interface Session {
  cookie: string;
  csrfToken: string;
  userId: string;
}

let mf: Miniflare;
let db: Awaited<ReturnType<Miniflare['getD1Database']>>;

beforeAll(async () => {
  mf = new Miniflare({
    modules: true,
    scriptPath: path.resolve('.test-worker/index.js'),
    compatibilityDate: '2026-08-06',
    compatibilityFlags: ['nodejs_compat'],
    d1Databases: ['DB'],
    r2Buckets: ['CARD_IMAGES'],
    kvNamespaces: ['CACHE'],
    durableObjects: { BATTLE_ROOMS: { className: 'BattleRoom', useSQLite: true } },
    bindings: {
      ENVIRONMENT: 'development',
      ALLOWED_ORIGINS: 'http://localhost:5173,https://player.example',
      CARD_CACHE_TTL_SECONDS: '60',
    },
  });
  db = await mf.getD1Database('DB');
  const migration = await readFile(path.resolve('migrations/0001_init.sql'), 'utf8');
  const catalog = await readFile(path.resolve('migrations/0002_catalog.sql'), 'utf8');
  for (const sql of `${migration}\n${catalog}`.split(';').map((entry) => entry.trim()).filter(Boolean)) {
    await db.prepare(sql).run();
  }
});

afterAll(async () => {
  await mf?.dispose();
});

async function register(email: string, displayNameAr: string): Promise<Session> {
  const response = await mf.dispatchFetch('https://api.test/api/v1/auth/register', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: 'StrongPass123!', displayNameAr }),
  });
  const body = await response.json() as { user: { id: string }; csrfToken: string };
  expect(response.status, JSON.stringify(body)).toBe(201);
  const cookie = response.headers.getSetCookie().map((value) => value.split(';')[0]).join('; ');
  return { cookie, csrfToken: body.csrfToken, userId: body.user.id };
}

async function request(session: Session | null, route: string, method = 'GET', body?: unknown, extraHeaders: Record<string, string> = {}) {
  const headers: Record<string, string> = { ...extraHeaders };
  if (session) headers.Cookie = session.cookie;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (session && !['GET', 'HEAD'].includes(method)) headers['X-CSRF-Token'] = session.csrfToken;
  return mf.dispatchFetch(`https://api.test/api/v1${route}`, {
    method, headers, body: body === undefined ? undefined : JSON.stringify(body),
  });
}

describe('تكامل Cloudflare Worker', () => {
  it('ينفذ رحلة التسجيل والمجموعة وقتال PvE والمكافآت والإدارة وPvP', async () => {
    const health = await mf.dispatchFetch('https://api.test/health');
    expect(health.status).toBe(200);

    const host = await register('host@example.com', 'المتحدي الأول');
    const me = await request(host, '/auth/me');
    expect(me.status).toBe(200);

    const collection = await (await request(host, '/collection')).json() as { cards: unknown[] };
    expect(collection.cards).toHaveLength(6);

    const decksResponse = await request(host, '/decks');
    const decksBody = await decksResponse.json() as { decks: Array<{ id: string; cards: unknown[] }> };
    expect(decksBody.decks).toHaveLength(1);
    expect(decksBody.decks[0]!.cards).toHaveLength(6);
    const deckId = decksBody.decks[0]!.id;

    const battleResponse = await request(host, '/battles/pve', 'POST', { deckId, difficulty: 'normal' });
    const battleBody = await battleResponse.json() as { battle: { id: string; activePlayerId: string; players: Array<{ team: Array<{ hp: number }> }> } };
    expect(battleResponse.status, JSON.stringify(battleBody)).toBe(201);
    expect(battleBody.battle.activePlayerId).toBe(host.userId);

    const duplicateBattle = await request(host, '/battles/pve', 'POST', { deckId, difficulty: 'normal' });
    expect(duplicateBattle.status).toBe(409);

    const enemyHp = battleBody.battle.players[1]!.team[0]!.hp;
    const attack = await request(host, `/battles/${battleBody.battle.id}/actions`, 'POST', { action: { type: 'attack' } });
    const attackBody = await attack.json() as { battle: { players: Array<{ team: Array<{ hp: number }> }> } };
    expect(attack.status, JSON.stringify(attackBody)).toBe(200);
    expect(attackBody.battle.players[1]!.team[0]!.hp).toBeLessThan(enemyHp);

    const endTurn = await request(host, `/battles/${battleBody.battle.id}/actions`, 'POST', { action: { type: 'end_turn' } });
    const endTurnBody = await endTurn.json() as { battle: { activePlayerId: string; turn: number } };
    expect(endTurn.status, JSON.stringify(endTurnBody)).toBe(200);
    expect(endTurnBody.battle.activePlayerId).toBe(host.userId);
    expect(endTurnBody.battle.turn).toBeGreaterThan(1);

    const daily = await request(host, '/daily/claim', 'POST', {});
    expect(daily.status).toBe(200);
    const duplicateDaily = await request(host, '/daily/claim', 'POST', {});
    expect(duplicateDaily.status).toBe(409);

    const pack = await request(host, '/packs/pack-wanderer/open', 'POST', {});
    const packBody = await pack.json() as { cards: unknown[] };
    expect(pack.status, JSON.stringify(packBody)).toBe(200);
    expect(packBody.cards).toHaveLength(3);

    const progress = await (await request(host, '/progress')).json() as { missions: Array<{ progress: number }>; coins: number };
    expect(progress.coins).toBe(250);
    expect(progress.missions.some((mission) => mission.progress === 1)).toBe(true);

    const noCsrf = await mf.dispatchFetch('https://api.test/api/v1/daily/claim', {
      method: 'POST', headers: { Cookie: host.cookie, 'Content-Type': 'application/json' }, body: '{}',
    });
    expect(noCsrf.status).toBe(403);

    const crossSite = await mf.dispatchFetch('https://api.test/api/v1/auth/me', {
      headers: { Cookie: host.cookie, Origin: 'https://evil.example', 'Sec-Fetch-Site': 'cross-site' },
    });
    expect(crossSite.status).toBe(403);

    const allowedCrossSite = await mf.dispatchFetch('https://api.test/api/v1/auth/me', {
      headers: { Cookie: host.cookie, Origin: 'https://player.example', 'Sec-Fetch-Site': 'cross-site' },
    });
    expect(allowedCrossSite.status).toBe(200);

    await db.prepare("UPDATE users SET role = 'admin' WHERE id = ?").bind(host.userId).run();
    const forbiddenBefore = await request(host, '/admin/overview');
    expect(forbiddenBefore.status).toBe(200);

    const invalidSkill = await request(host, '/admin/cards', 'POST', {
      nameAr: 'بطاقة مهارة غير صالحة', descriptionAr: 'اختبار التحقق من المهارات.', cardType: 'monster',
      rarity: 'common', element: 'fire', hp: 100, atk: 10, def: 5, energyCost: 0,
      imageAltAr: '', isPublished: false, skillIds: ['skill-does-not-exist'],
    });
    expect(invalidSkill.status).toBe(400);

    const duplicateElements = await request(host, '/admin/elements', 'PUT', {
      advantages: [
        { from: 'fire', to: 'nature', multiplier: 1.25 },
        { from: 'fire', to: 'nature', multiplier: 1.5 },
      ],
    });
    expect(duplicateElements.status).toBe(400);

    const createCard = await request(host, '/admin/cards', 'POST', {
      nameAr: 'تنين الاختبار', nameEn: 'Test Dragon', descriptionAr: 'بطاقة اختبار تكامل.', cardType: 'monster',
      rarity: 'epic', element: 'arcane', hp: 150, atk: 30, def: 12, energyCost: 0,
      imageAltAr: 'تنين اختبار', isPublished: false, skillIds: ['skill-arcane-nova'],
    });
    const cardBody = await createCard.json() as { card: { id: string } };
    expect(createCard.status, JSON.stringify(cardBody)).toBe(201);

    const publish = await request(host, `/admin/cards/${cardBody.card.id}/publish`, 'POST', {});
    expect(publish.status).toBe(200);
    const publicCards = await (await request(null, '/cards?element=arcane')).json() as { cards: Array<{ id: string }> };
    expect(publicCards.cards.some((card) => card.id === cardBody.card.id)).toBe(true);

    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    const boundary = '----LegendaryClashTest';
    const header = new TextEncoder().encode(`--${boundary}\r\nContent-Disposition: form-data; name="image"; filename="card.png"\r\nContent-Type: image/png\r\n\r\n`);
    const footer = new TextEncoder().encode(`\r\n--${boundary}--\r\n`);
    const multipart = new Uint8Array(header.length + png.length + footer.length);
    multipart.set(header, 0);
    multipart.set(png, header.length);
    multipart.set(footer, header.length + png.length);
    const upload = await mf.dispatchFetch(`https://api.test/api/v1/admin/cards/${cardBody.card.id}/image`, {
      method: 'POST',
      headers: { Cookie: host.cookie, 'X-CSRF-Token': host.csrfToken, 'Content-Type': `multipart/form-data; boundary=${boundary}` },
      body: multipart,
    });
    const uploadBody = await upload.json() as { imageUrl: string };
    expect(upload.status, JSON.stringify(uploadBody)).toBe(201);
    const image = await mf.dispatchFetch(`https://api.test${uploadBody.imageUrl}`);
    expect(image.status, await image.clone().text()).toBe(200);
    expect(image.headers.get('content-type')).toBe('image/png');

    const guest = await register('guest@example.com', 'المتحدي الثاني');
    await db.prepare('INSERT INTO user_cards (user_id, card_id, quantity) VALUES (?, ?, 1)').bind(guest.userId, cardBody.card.id).run();
    const archived = await request(host, `/admin/cards/${cardBody.card.id}`, 'DELETE');
    expect(archived.status).toBe(200);
    const guestCollection = await (await request(guest, '/collection')).json() as { cards: Array<{ card: { id: string; isPublished: boolean } }> };
    expect(guestCollection.cards.some((entry) => entry.card.id === cardBody.card.id && !entry.card.isPublished)).toBe(true);

    const guestDecks = await (await request(guest, '/decks')).json() as { decks: Array<{ id: string }> };
    const room = await request(host, '/battles/pvp', 'POST', { deckId });
    const roomBody = await room.json() as { code: string; status: string };
    expect(room.status, JSON.stringify(roomBody)).toBe(201);
    expect(roomBody.status).toBe('waiting');

    const join = await request(guest, '/battles/pvp/join', 'POST', { code: roomBody.code, deckId: guestDecks.decks[0]!.id });
    const joinBody = await join.json() as { battle: { id: string; activePlayerId: string } };
    expect(join.status, JSON.stringify(joinBody)).toBe(201);
    expect(joinBody.battle.activePlayerId).toBe(host.userId);

    const pvpState = await request(guest, `/battles/pvp/room/${roomBody.code}`);
    expect(pvpState.status).toBe(200);
    const pvpAction = await request(host, `/battles/pvp/room/${roomBody.code}/actions`, 'POST', { action: { type: 'attack' } });
    const pvpActionBody = await pvpAction.json() as { battle: { version: number } };
    expect(pvpAction.status, JSON.stringify(pvpActionBody)).toBe(200);
    expect(pvpActionBody.battle.version).toBeGreaterThan(1);

    const configuredStarter = await request(host, '/admin/config', 'PUT', {
      'economy.starter_coins': 555,
      'economy.starter_gems': 12,
    });
    expect(configuredStarter.status).toBe(200);
    const configuredUser = await register('configured@example.com', 'المتحدي المضبوط');
    const configuredMe = await (await request(configuredUser, '/auth/me')).json() as { user: { coins: number; gems: number } };
    expect(configuredMe.user.coins).toBe(555);
    expect(configuredMe.user.gems).toBe(12);

    const logs = await request(host, '/admin/logs');
    const logsBody = await logs.json() as { logs: unknown[] };
    expect(logsBody.logs.length).toBeGreaterThan(0);
  });
});
