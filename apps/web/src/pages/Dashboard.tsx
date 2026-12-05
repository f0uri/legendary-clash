import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { CollectionCard, DeckView, PlayerPublic, ProgressView } from '@legendary/contracts';
import { apiRequest, formatNumber } from '@legendary/client';
import { Button, ErrorBox, Loading, PageTitle, Panel, Progress, SuccessBox } from '../ui';

interface ContentResponse {
  announcements: Array<{ id: string; titleAr: string; bodyAr: string }>;
  events: Array<{ id: string; nameAr: string; descriptionAr: string }>;
}
interface BattlesResponse { battles: Array<{ id: string; mode: string; status: string }> }

export default function Dashboard({ user, onUser }: { user: PlayerPublic; onUser: (user: PlayerPublic) => void }) {
  const [progress, setProgress] = useState<ProgressView | null>(null);
  const [decks, setDecks] = useState<DeckView[]>([]);
  const [content, setContent] = useState<ContentResponse | null>(null);
  const [battles, setBattles] = useState<BattlesResponse['battles']>([]);
  const [collectionCount, setCollectionCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [message, setMessage] = useState('');

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const [progressData, deckData, contentData, battleData, collectionData] = await Promise.all([
        apiRequest<ProgressView>('/progress'), apiRequest<{ decks: DeckView[] }>('/decks'),
        apiRequest<ContentResponse>('/content'), apiRequest<BattlesResponse>('/battles'),
        apiRequest<{ cards: CollectionCard[] }>('/collection'),
      ]);
      setProgress(progressData); setDecks(deckData.decks); setContent(contentData); setBattles(battleData.battles); setCollectionCount(collectionData.cards.length);
    } catch (caught) { setError(caught); } finally { setLoading(false); }
  }
  useEffect(() => { void load(); }, []);

  async function claimDaily() {
    setError(null);
    try {
      await apiRequest('/daily/claim', { method: 'POST', body: {} });
      setMessage('تمت إضافة المكافأة اليومية إلى رصيدك.');
      await load();
      const me = await apiRequest<{ user: PlayerPublic }>('/auth/me'); onUser(me.user);
    } catch (caught) { setError(caught); }
  }

  if (loading && !progress) return <Loading />;
  const activeBattle = battles.find((battle) => battle.status === 'active');
  const activeDeck = decks.find((deck) => deck.isActive);
  return <div className="page-stack">
    <PageTitle title={`أهلًا بك، ${user.displayNameAr}`} subtitle="ساحة التحدي جاهزة. ابنِ فريقك واكتب أسطورتك." actions={<Link className="btn btn-primary" to="/battle">ابدأ معركة</Link>} />
    <ErrorBox error={error} />{message ? <SuccessBox>{message}</SuccessBox> : null}
    <div className="hero-banner">
      <div><span className="eyebrow">موسم التأسيس</span><h2>قوة الفريق تبدأ من اختيارك</h2><p>ثلاثة وحوش، أربع بطاقات دعم، واستراتيجية واحدة تقودك إلى النصر.</p><Link to="/decks" className="btn btn-secondary">راجع فريقك</Link></div>
      <div className="hero-sigil">✦<span>⚔</span></div>
    </div>
    <div className="stats-grid">
      <Panel className="stat-card"><span>المستوى</span><b>{formatNumber(user.level)}</b><Progress value={progress?.xpIntoLevel ?? user.xp % 100} max={100} /></Panel>
      <Panel className="stat-card"><span>الانتصارات</span><b>{formatNumber(user.wins)}</b><small>إجمالي المعارك المكتملة</small></Panel>
      <Panel className="stat-card"><span>التقييم</span><b>{formatNumber(user.pvpRating)}</b><small>تقييم القتال المباشر</small></Panel>
      <Panel className="stat-card"><span>البطاقات المختلفة</span><b>{formatNumber(collectionCount)}</b><small>طوّر مجموعتك من الحزم</small></Panel>
    </div>
    <div className="dashboard-grid">
      <Panel>
        <div className="panel-heading"><div><h2>مكافأة اليوم</h2><p>عد كل يوم لتحصل على مكافأة أكبر.</p></div><span className="day-badge">اليوم {formatNumber(progress?.streak ?? 0)}</span></div>
        {progress?.dailyAvailable ? <Button onClick={() => void claimDaily()} loading={loading}>استلام المكافأة</Button> : <div className="claimed">✓ تم استلام مكافأة اليوم</div>}
      </Panel>
      <Panel>
        <div className="panel-heading"><div><h2>الفريق النشط</h2><p>{activeDeck?.nameAr ?? 'لم تختر فريقًا نشطًا بعد.'}</p></div><Link to="/decks" className="text-link">إدارة</Link></div>
        {activeDeck ? <div className="mini-team">{activeDeck.cards.filter((entry) => entry.isMonster).map((entry) => <div key={entry.cardId}><span>{entry.card.element === 'fire' ? '🔥' : entry.card.element === 'water' ? '🌊' : '🌿'}</span><b>{entry.card.nameAr}</b></div>)}</div> : <Link to="/decks" className="btn btn-secondary">إنشاء فريق</Link>}
      </Panel>
      <Panel>
        <div className="panel-heading"><div><h2>مهمتك القادمة</h2><p>{progress?.missions.find((mission) => !mission.claimed)?.descriptionAr ?? 'أكملت جميع المهام المتاحة.'}</p></div></div>
        {progress?.missions.filter((mission) => !mission.claimed).slice(0, 1).map((mission) => <div key={mission.id}><div className="row-between"><b>{mission.nameAr}</b><span>{formatNumber(mission.progress)} / {formatNumber(mission.goal)}</span></div><Progress value={mission.progress} max={mission.goal} tone="green" /></div>)}
      </Panel>
      <Panel>
        <div className="panel-heading"><div><h2>آخر الأخبار</h2><p>{content?.announcements[0]?.titleAr}</p></div></div>
        <p className="news-body">{content?.announcements[0]?.bodyAr}</p>
        {content?.events[0] ? <span className="event-pill">حدث نشط: {content.events[0].nameAr}</span> : null}
      </Panel>
    </div>
    {activeBattle ? <Panel className="resume-battle"><div><h2>لديك معركة لم تكتمل</h2><p>عد إلى الساحة لإكمال التحدي.</p></div><Link to="/battle" className="btn btn-primary">متابعة المعركة</Link></Panel> : null}
  </div>;
}
