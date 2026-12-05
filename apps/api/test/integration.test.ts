import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Miniflare } from 'miniflare';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type { BattleState } from '@legendary/contracts';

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
  const modes = await readFile(path.resolve('migrations/0003_modes.sql'), 'utf8');
  for (const sql of `${migration}\n${catalog}\n${modes}`.split(';').map((entry) => entry.trim()).filter(Boolean)) {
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
  const session = { cookie, csrfToken: body.csrfToken, userId: body.user.id };
  sessionsById.set(session.userId, session);
  return session;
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

async function requestJson<T>(session: Session | null, route: string, method = 'GET', body?: unknown, expected = 200): Promise<T> {
  const response = await request(session, route, method, body);
  const payload = await response.json() as T;
  expect(response.status, `${route}: ${JSON.stringify(payload)}`).toBe(expected);
  return payload;
}

async function deckFor(session: Session): Promise<string> {
  return (await requestJson<{ decks: Array<{ id: string }> }>(session, '/decks')).decks[0]!.id;
}

async function balances(session: Session): Promise<{ coins: number; gems: number; pvpRating: number }> {
  const { user } = await requestJson<{ user: { coins: number; gems: number; pvpRating: number } }>(session, '/auth/me');
  return { coins: user.coins, gems: user.gems, pvpRating: user.pvpRating };
}

async function sourceGrant(userId: string, sourceType: string, sourceId: string): Promise<{ coins: number; gems: number; applied: number }> {
  const grant = await db.prepare('SELECT coins, gems, applied FROM reward_grants WHERE user_id = ? AND source_type = ? AND source_id = ?')
    .bind(userId, sourceType, sourceId).first<{ coins: number; gems: number; applied: number }>();
  expect(grant).toBeTruthy();
  return grant!;
}

async function finishWithOneHit(session: Session, battle: BattleState): Promise<BattleState> {
  battle.players[1]!.team.forEach((unit) => { unit.hp = unit === battle.players[1]!.team[battle.players[1]!.activeIndex] ? 1 : 0; });
  await db.prepare('UPDATE battles SET state_json = ? WHERE id = ?').bind(JSON.stringify(battle), battle.id).run();
  const targetUid = battle.players[1]!.team[battle.players[1]!.activeIndex]!.uid;
  const result = await requestJson<{ battle: BattleState }>(session, `/battles/${battle.id}/actions`, 'POST', { action: { type: 'attack', targetUid } });
  expect(result.battle.status).toBe('finished');
  expect(result.battle.winnerId).toBe(session.userId);
  return result.battle;
}

async function playRoom(session: Session, code: string, candidates: Session[] = [session]): Promise<BattleState> {
  for (let step = 0; step < 300; step += 1) {
    let observer: Session | undefined;
    let state: { battle: BattleState } | undefined;
    for (const candidate of candidates) {
      const response = await request(candidate, `/battles/pvp/room/${code}`);
      if (response.status === 200) { observer = candidate; state = await response.json() as { battle: BattleState }; break; }
      expect(response.status).toBe(403);
    }
    expect(observer, `participant for room ${code}`).toBeDefined();
    state = state!;
    if (!state.battle || state.battle.status === 'finished') {
      expect(state.battle?.status).toBe('finished');
      return state.battle!;
    }
    const actor = sessionsById.get(state.battle.activePlayerId);
    expect(actor, `active player ${state.battle.activePlayerId}`).toBeDefined();
    await requestJson<{ battle: BattleState }>(actor!, `/battles/pvp/room/${code}/actions`, 'POST', { action: { type: 'attack' } });
  }
  throw new Error(`Room ${code} did not finish within 300 actions`);
}

const sessionsById = new Map<string, Session>();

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
    expect((await request(host, '/admin/config', 'PUT', { 'ranked.rating_loss_delta': 10 })).status).toBe(400);
    const adminTournament = await requestJson<{ id: string }>(host, '/admin/tournaments', 'POST', {
      nameAr: 'بطولة الإدارة', descriptionAr: 'اختبار إنشاء بطولة من اللوحة.', size: 8, rewardCoins: 800, rewardGems: 12, rewardXp: 300,
    }, 201);
    expect(adminTournament.id).toBeTruthy();
    const adminEvent = await requestJson<{ id: string }>(host, '/admin/events', 'POST', {
      eventKey: 'admin-event-test', nameAr: 'حدث الإدارة', descriptionAr: 'اختبار مكافآت الأحداث.', startsAt: '2026-01-01T00:00:00.000Z', endsAt: '2027-12-31T23:59:59.000Z', config: {}, isActive: false,
    }, 201);
    const adminReward = await requestJson<{ id: string }>(host, `/admin/events/${adminEvent.id}/rewards`, 'POST', {
      nameAr: 'مكافأة اختبار', metric: 'ranked_wins', goal: 2, rewardCoins: 40, rewardGems: 1, rewardXp: 10,
    }, 201);
    await requestJson(host, `/admin/events/${adminEvent.id}/rewards/${adminReward.id}`, 'PATCH', {
      nameAr: 'مكافأة معدلة', metric: 'ranked_wins', goal: 3, rewardCoins: 60, rewardGems: 2, rewardXp: 20,
    });
    const editedRewards = await requestJson<{ rewards: Array<{ goal: number; reward_coins: number }> }>(host, `/admin/events/${adminEvent.id}/rewards`);
    expect(editedRewards.rewards[0]).toMatchObject({ goal: 3, reward_coins: 60 });

    const logs = await request(host, '/admin/logs');
    const logsBody = await logs.json() as { logs: unknown[] };
    expect(logsBody.logs.length).toBeGreaterThan(0);
  });

  it('ينفذ الحملة والتدريب وRanked والبطولات ومكافآت الأحداث ب idempotency', async () => {
    const campaignPlayer = await register('campaign@example.com', 'بطل الحملة');
    const campaignDeck = await deckFor(campaignPlayer);
    const initialStages = await requestJson<{ stages: Array<{ id: string; unlocked: boolean; completed: boolean; stars: number }> }>(campaignPlayer, '/campaign/stages');
    expect(initialStages.stages.map((stage) => stage.unlocked)).toEqual([true, false, false, false, false, false]);
    const locked = await request(campaignPlayer, `/campaign/stages/${initialStages.stages[1]!.id}/start`, 'POST', { deckId: campaignDeck });
    expect(locked.status).toBe(409);
    const campaignStart = await requestJson<{ battle: BattleState }>(campaignPlayer, `/campaign/stages/${initialStages.stages[0]!.id}/start`, 'POST', { deckId: campaignDeck }, 201);
    expect(campaignStart.battle.mode).toBe('campaign');
    const duplicateCampaign = await request(campaignPlayer, `/campaign/stages/${initialStages.stages[0]!.id}/start`, 'POST', { deckId: campaignDeck });
    expect(duplicateCampaign.status).toBe(409);
    const beforeCampaign = await balances(campaignPlayer);
    await finishWithOneHit(campaignPlayer, campaignStart.battle);
    const afterCampaign = await balances(campaignPlayer);
    expect(await sourceGrant(campaignPlayer.userId, 'campaign_stage', initialStages.stages[0]!.id)).toMatchObject({ coins: 120, gems: 1, applied: 1 });
    const wonStages = await requestJson<{ stages: Array<{ unlocked: boolean; completed: boolean; stars: number }> }>(campaignPlayer, '/campaign/stages');
    expect(wonStages.stages[0]!.completed).toBe(true);
    expect(wonStages.stages[0]!.stars).toBe(3);
    expect(wonStages.stages[1]!.unlocked).toBe(true);
    await requestJson<{ battle: BattleState }>(campaignPlayer, `/battles/${campaignStart.battle.id}/actions`, 'POST', { action: { type: 'attack' } });
    expect((await balances(campaignPlayer)).coins).toBe(afterCampaign.coins);
    const replay = await requestJson<{ battle: BattleState }>(campaignPlayer, `/campaign/stages/${initialStages.stages[0]!.id}/start`, 'POST', { deckId: campaignDeck }, 201);
    await finishWithOneHit(campaignPlayer, replay.battle);
    expect((await balances(campaignPlayer)).coins).toBe(afterCampaign.coins);

    const beforeTraining = await balances(campaignPlayer);
    const training = await requestJson<{ battle: BattleState }>(campaignPlayer, '/battles/training', 'POST', { deckId: campaignDeck, difficulty: 'easy' }, 201);
    expect(training.battle.mode).toBe('training');
    await finishWithOneHit(campaignPlayer, training.battle);
    expect(await balances(campaignPlayer)).toEqual(beforeTraining);

    const rankedHost = await register('ranked-host@example.com', 'مصنف أول');
    const rankedGuest = await register('ranked-guest@example.com', 'مصنف ثانٍ');
    const hostDeck = await deckFor(rankedHost);
    const guestDeck = await deckFor(rankedGuest);
    const cancelled = await requestJson<{ status: string }>(rankedHost, '/battles/ranked/queue', 'POST', { deckId: hostDeck }, 202);
    expect(cancelled.status).toBe('waiting');
    await requestJson(rankedHost, '/battles/ranked/queue', 'DELETE');
    expect((await requestJson<{ status: string }>(rankedHost, '/battles/ranked/queue')).status).toBe('not_queued');
    expect((await requestJson<{ status: string }>(rankedHost, '/battles/ranked/queue', 'POST', { deckId: hostDeck }, 202)).status).toBe('waiting');
    const rankedMatch = await requestJson<{ status: string; roomCode: string; battle: BattleState }>(rankedGuest, '/battles/ranked/queue', 'POST', { deckId: guestDeck }, 202);
    expect(rankedMatch.status).toBe('matched');
    expect(rankedMatch.battle.mode).toBe('ranked');
    const beforeRanked = await Promise.all([balances(rankedHost), balances(rankedGuest)]);
    const rankedBattle = await playRoom(rankedHost, rankedMatch.roomCode);
    const afterRanked = await Promise.all([balances(rankedHost), balances(rankedGuest)]);
    const winnerIndex = rankedBattle.winnerId === rankedHost.userId ? 0 : 1;
    expect(afterRanked[0]!.pvpRating).toBe(beforeRanked[0]!.pvpRating + (winnerIndex === 0 ? 25 : -15));
    expect(afterRanked[1]!.pvpRating).toBe(beforeRanked[1]!.pvpRating + (winnerIndex === 1 ? 25 : -15));
    expect(await sourceGrant(rankedBattle.winnerId!, 'ranked_battle', rankedBattle.id)).toMatchObject({ coins: 100, gems: 3, applied: 1 });
    const rankedLoser = rankedBattle.winnerId === rankedHost.userId ? rankedGuest : rankedHost;
    expect(await sourceGrant(rankedLoser.userId, 'ranked_battle', rankedBattle.id)).toMatchObject({ coins: 25, gems: 0, applied: 1 });
    await requestJson(rankedHost, '/battles/ranked/queue');
    expect(await balances(rankedHost)).toEqual(afterRanked[0]);
    const rankedRewards = await requestJson<{ rewards: Array<{ metric: string; progress: number; claimed: boolean }> }>(rankedHost, '/events/rewards');
    expect(rankedRewards.rewards.find((reward) => reward.metric === 'ranked_battles')?.progress).toBe(1);
    expect(rankedRewards.rewards.find((reward) => reward.metric === 'ranked_wins')?.progress).toBe(winnerIndex === 0 ? 1 : 0);

    const tournamentPlayers = await Promise.all([1, 2, 3, 4].map((index) => register(`tournament-${index}@example.com`, `مشارك ${index}`)));
    const tournament = (await requestJson<{ tournaments: Array<{ id: string }> }>(tournamentPlayers[0]!, '/tournaments')).tournaments.find((entry) => entry.id === 'tournament-founders')!;
    for (const [index, player] of tournamentPlayers.entries()) {
      const joined = await requestJson<{ tournament: { status: string; participantCount: number; matches: Array<{ roomCode: string }> } }>(player, `/tournaments/${tournament.id}/join`, 'POST', { deckId: await deckFor(player) }, 201);
      expect(joined.tournament.participantCount).toBe(index + 1);
    }
    const full = await requestJson<{ tournament: { status: string; matches: Array<{ roomCode: string; status: string }> } }>(tournamentPlayers[0]!, `/tournaments/${tournament.id}`);
    expect(full.tournament.status).toBe('active');
    expect(full.tournament.matches).toHaveLength(2);
    for (const match of full.tournament.matches) await playRoom(tournamentPlayers[0]!, match.roomCode!, tournamentPlayers);
    const semifinals = await requestJson<{ tournament: { matches: Array<{ round: number; status: string; roomCode: string }> } }>(tournamentPlayers[0]!, `/tournaments/${tournament.id}/sync`, 'POST', {});
    expect(semifinals.tournament.matches.filter((match) => match.round === 0).every((match) => match.status === 'finished')).toBe(true);
    const final = semifinals.tournament.matches.find((match) => match.round === 1)!;
    expect(final.status).toBe('active');
    const finalBattle = await playRoom(tournamentPlayers[0]!, final.roomCode!, tournamentPlayers);
    const beforeChampion = await balances(sessionsById.get(finalBattle.winnerId!)!);
    const completed = await requestJson<{ tournament: { status: string; championUserId: string; matches: Array<{ status: string }> } }>(tournamentPlayers[0]!, `/tournaments/${tournament.id}`);
    expect(completed.tournament.status).toBe('finished');
    expect(completed.tournament.championUserId).toBe(finalBattle.winnerId);
    const champion = sessionsById.get(finalBattle.winnerId!)!;
    expect(await sourceGrant(champion.userId, 'tournament', tournament.id)).toMatchObject({ coins: 500, gems: 10, applied: 1 });
    await requestJson(tournamentPlayers[0]!, `/tournaments/${tournament.id}/sync`, 'POST', {});
    expect((await balances(champion)).coins).toBe(beforeChampion.coins);

    const eventRewards = await requestJson<{ rewards: Array<{ id: string; metric: string; progress: number }> }>(champion, '/events/rewards');
    const tournamentReward = eventRewards.rewards.find((reward) => reward.metric === 'tournament_wins')!;
    expect(tournamentReward.progress).toBe(1);
    await requestJson(champion, `/events/rewards/${tournamentReward.id}/claim`, 'POST', {});
    expect(await sourceGrant(champion.userId, 'event_reward', tournamentReward.id)).toMatchObject({ coins: 300, gems: 5, applied: 1 });
    const afterClaim = await balances(champion);
    const duplicateClaim = await request(champion, `/events/rewards/${tournamentReward.id}/claim`, 'POST', {});
    expect(duplicateClaim.status).toBe(409);
    expect(await balances(champion)).toEqual(afterClaim);
  });
});
