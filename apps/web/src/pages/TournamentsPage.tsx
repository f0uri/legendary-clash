import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { DeckView, PlayerPublic, TournamentView } from '@legendary/contracts';
import { apiRequest, formatNumber } from '@legendary/client';
import { Button, ErrorBox, Field, Loading, PageTitle, Panel } from '../ui';

export default function TournamentsPage({ onUser }: { onUser: (user: PlayerPublic) => void }) {
  const [tournaments, setTournaments] = useState<TournamentView[]>([]);
  const [decks, setDecks] = useState<DeckView[]>([]);
  const [deckId, setDeckId] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [tournamentData, deckData] = await Promise.all([apiRequest<{ tournaments: TournamentView[] }>('/tournaments'), apiRequest<{ decks: DeckView[] }>('/decks')]);
      setTournaments(tournamentData.tournaments); setDecks(deckData.decks); setDeckId((deckData.decks.find((deck) => deck.isActive) ?? deckData.decks[0])?.id ?? '');
      setSelectedId((current) => current ?? tournamentData.tournaments[0]?.id ?? null);
    } catch (caught) { setError(caught); } finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const selected = tournaments.find((entry) => entry.id === selectedId) ?? null;
  const refreshSelected = useCallback(async () => {
    if (!selectedId) return;
    try { const data = await apiRequest<{ tournament: TournamentView }>(`/tournaments/${selectedId}`); setTournaments((current) => current.map((entry) => entry.id === selectedId ? data.tournament : entry)); }
    catch (caught) { setError(caught); }
  }, [selectedId]);
  useEffect(() => {
    if (!selected || selected.status !== 'active') return;
    const timer = window.setInterval(() => void refreshSelected(), 3000);
    return () => window.clearInterval(timer);
  }, [selected?.id, selected?.status, refreshSelected]);
  async function join(tournamentId: string) {
    setBusy(true); setError(null);
    try { const data = await apiRequest<{ tournament: TournamentView }>(`/tournaments/${tournamentId}/join`, { method: 'POST', body: { deckId } }); await load(); setSelectedId(data.tournament.id); }
    catch (caught) { setError(caught); } finally { setBusy(false); }
  }
  async function sync() { setBusy(true); try { const result = await apiRequest<{ tournament: TournamentView }>(`/tournaments/${selectedId}/sync`, { method: 'POST', body: {} }); if (result.tournament.status === 'finished') onUser((await apiRequest<{ user: PlayerPublic }>('/auth/me')).user); await refreshSelected(); } catch (caught) { setError(caught); } finally { setBusy(false); } }
  if (loading) return <Loading />;
  return <div className="page-stack"><PageTitle title="البطولات" subtitle="أقواس إقصائية تبدأ تلقائيًا عند اكتمال المشاركين." /><ErrorBox error={error} /><div className="tournament-layout"><Panel><h2>البطولات المتاحة</h2><div className="tournament-list">{tournaments.map((tournament) => <button key={tournament.id} className={`tournament-list-item ${selectedId === tournament.id ? 'active' : ''}`} onClick={() => setSelectedId(tournament.id)}><div><b>{tournament.nameAr}</b><small>{formatNumber(tournament.participantCount)} / {formatNumber(tournament.size)} مشارك</small></div><span className={`status-pill ${tournament.status === 'open' ? 'active' : ''}`}>{tournament.status === 'open' ? 'مفتوحة' : tournament.status === 'active' ? 'جارية' : 'منتهية'}</span></button>)}</div></Panel>{selected ? <Panel className="tournament-detail"><div className="panel-heading"><div><h2>{selected.nameAr}</h2><p>{selected.descriptionAr}</p></div><span className="event-pill">◉ {formatNumber(selected.rewardCoins)} · ♦ {formatNumber(selected.rewardGems)}</span></div><Field label="الفريق"><select value={deckId} onChange={(event) => setDeckId(event.target.value)}>{decks.map((deck) => <option key={deck.id} value={deck.id}>{deck.nameAr}</option>)}</select></Field>{selected.status === 'open' && !selected.joined ? <Button onClick={() => void join(selected.id)} loading={busy} disabled={!deckId}>انضمام للبطولة</Button> : null}{selected.status === 'active' ? <Button variant="secondary" onClick={() => void sync()} loading={busy}>مزامنة النتائج</Button> : null}<h3>المشاركون</h3><div className="participant-chips">{selected.participants.map((participant) => <span key={participant.userId}>{participant.displayNameAr} {participant.status === 'champion' ? '♛' : participant.status === 'eliminated' ? '×' : ''}</span>)}</div><h3>المباريات</h3><div className="bracket-list">{selected.matches.map((match) => <div key={match.id} className={`bracket-match ${match.status}`}><small>الجولة {formatNumber(match.round + 1)}</small><div className={match.winnerId === match.player1Id ? 'winner' : ''}><b>{match.player1NameAr}</b>{match.winnerId === match.player1Id ? <span>فائز</span> : null}</div><div className={match.winnerId === match.player2Id ? 'winner' : ''}><b>{match.player2NameAr}</b>{match.winnerId === match.player2Id ? <span>فائز</span> : null}</div>{match.roomCode && match.status === 'active' ? <Link className="btn btn-primary" to={`/pvp?code=${match.roomCode}`}>دخول المباراة</Link> : <small>{match.status === 'finished' ? 'مكتملة' : 'بانتظار البدء'}</small>}</div>)}</div></Panel> : null}</div></div>;
}
