import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { BattleAction, BattleState, DeckView, PlayerPublic } from '@legendary/contracts';
import { apiRequest } from '@legendary/client';
import BattleView from '../BattleView';
import { Button, ErrorBox, Field, Loading, PageTitle, Panel, SuccessBox } from '../ui';

interface RoomResponse { code: string; status: 'waiting' | 'active' | 'finished'; hostNameAr?: string; guestNameAr?: string | null; battle?: BattleState | null }

export default function PvpPage({ user, onUser }: { user: PlayerPublic; onUser: (user: PlayerPublic) => void }) {
  const [searchParams] = useSearchParams();
  const [decks, setDecks] = useState<DeckView[]>([]);
  const [deckId, setDeckId] = useState('');
  const [code, setCode] = useState(searchParams.get('code')?.toUpperCase() ?? '');
  const [room, setRoom] = useState<RoomResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [message, setMessage] = useState('');
  const finishedRef = useRef(false);

  useEffect(() => { void apiRequest<{ decks: DeckView[] }>('/decks').then((data) => { setDecks(data.decks); setDeckId((data.decks.find((deck) => deck.isActive) ?? data.decks[0])?.id ?? ''); }).catch(setError).finally(() => setLoading(false)); }, []);
  const refreshRoom = useCallback(async () => {
    if (!code) return;
    try {
      const next = await apiRequest<RoomResponse>(`/battles/pvp/room/${code}`);
      setRoom(next);
      if (next.battle?.status === 'finished' && !finishedRef.current) { finishedRef.current = true; onUser((await apiRequest<{ user: PlayerPublic }>('/auth/me')).user); }
    } catch (caught) { setError(caught); }
  }, [code, onUser]);
  useEffect(() => {
    if (!code) return;
    void refreshRoom();
    const timer = window.setInterval(() => void refreshRoom(), 2000);
    return () => window.clearInterval(timer);
  }, [code, refreshRoom]);

  async function create() {
    finishedRef.current = false;
    setBusy(true); setError(null); setMessage('');
    try { const response = await apiRequest<RoomResponse>('/battles/pvp', { method: 'POST', body: { deckId } }); setRoom(response); setCode(response.code); setMessage('شارك رمز الغرفة مع صديقك.'); }
    catch (caught) { setError(caught); } finally { setBusy(false); }
  }
  async function join() {
    finishedRef.current = false;
    setBusy(true); setError(null); setMessage('');
    try { const response = await apiRequest<RoomResponse>('/battles/pvp/join', { method: 'POST', body: { code: code.trim().toUpperCase(), deckId } }); setRoom(response); setCode(response.code); setMessage('انضممت إلى الغرفة وبدأت المعركة.'); }
    catch (caught) { setError(caught); } finally { setBusy(false); }
  }
  function resetRoom() {
    finishedRef.current = false;
    setRoom(null); setCode(''); setMessage(''); setError(null);
  }
  async function action(next: BattleAction) {
    if (!room?.battle) return;
    setBusy(true); setError(null);
    try {
      const response = await apiRequest<RoomResponse>(`/battles/pvp/room/${code}/actions`, { method: 'POST', body: { action: next } });
      setRoom(response);
      if (response.battle?.status === 'finished' && !finishedRef.current) { finishedRef.current = true; onUser((await apiRequest<{ user: PlayerPublic }>('/auth/me')).user); }
    } catch (caught) { setError(caught); } finally { setBusy(false); }
  }
  if (loading) return <Loading />;
  return <div className="page-stack"><PageTitle title="القتال المباشر" subtitle="أنشئ غرفة أو انضم برمز من ستة أحرف." actions={room ? <Button variant="secondary" onClick={resetRoom}>غرفة جديدة</Button> : undefined} /><ErrorBox error={error} />{message ? <SuccessBox>{message}</SuccessBox> : null}
    {room?.battle ? <BattleView battle={room.battle} user={user} onAction={(next) => void action(next)} busy={busy} /> : <div className="pvp-grid"><Panel><div className="setup-sigil">♟</div><h2>إنشاء غرفة</h2><p>ستحصل على رمز لمشاركته مع لاعب آخر.</p><Field label="الفريق"><select value={deckId} onChange={(event) => setDeckId(event.target.value)}>{decks.map((deck) => <option key={deck.id} value={deck.id}>{deck.nameAr}</option>)}</select></Field><Button onClick={() => void create()} loading={busy} disabled={!deckId}>إنشاء غرفة</Button></Panel><Panel><div className="setup-sigil">⌘</div><h2>الانضمام إلى غرفة</h2><p>أدخل رمز الغرفة الذي حصلت عليه.</p><Field label="رمز الغرفة"><input dir="ltr" value={code} onChange={(event) => setCode(event.target.value.toUpperCase())} maxLength={6} placeholder="ABC234" /></Field><Button onClick={() => void join()} loading={busy} disabled={code.length !== 6 || !deckId}>انضمام</Button></Panel></div>}
    {room && !room.battle ? <Panel className="room-waiting"><span className="room-code">{room.code}</span><h2>بانتظار انضمام الخصم</h2><p>يمكنك مشاركة الرمز أعلاه. يتم تحديث الغرفة تلقائيًا.</p><Button variant="secondary" onClick={() => void refreshRoom()}>تحديث الحالة</Button></Panel> : null}
  </div>;
}
