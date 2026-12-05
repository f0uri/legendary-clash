import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Route, Routes } from 'react-router-dom';
import type { AuthResponse, PlayerPublic } from '@legendary/contracts';
import { ApiError, apiRequest } from '@legendary/client';
import AuthPage, { AuthLoading } from './AuthPage';
import Layout from './Layout';
import Dashboard from './pages/Dashboard';
import Collection from './pages/Collection';
import DeckBuilder from './pages/DeckBuilder';
import BattlePage from './pages/BattlePage';
import PvpPage from './pages/PvpPage';
import ShopPage from './pages/ShopPage';
import MissionsPage from './pages/MissionsPage';
import FriendsPage from './pages/FriendsPage';
import RankingsPage from './pages/RankingsPage';
import HistoryPage from './pages/HistoryPage';
import RankedPage from './pages/RankedPage';
import CampaignPage from './pages/CampaignPage';
import TournamentsPage from './pages/TournamentsPage';
import TrainingPage from './pages/TrainingPage';
import EventsPage from './pages/EventsPage';
import { ErrorBox } from './ui';

export default function App() {
  const [user, setUser] = useState<PlayerPublic | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  const loadUser = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await apiRequest<{ user: PlayerPublic }>('/auth/me');
      setUser(response.user);
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) setUser(null);
      else setError(caught);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadUser(); }, [loadUser]);

  function authenticated(response: AuthResponse) { setUser(response.user); }
  function updateUser(next: PlayerPublic | null) { setUser(next); }

  if (loading) return <AuthLoading />;
  if (error) return <main className="auth-page"><ErrorBox error={error} /><button className="btn btn-primary" onClick={() => void loadUser()}>إعادة المحاولة</button></main>;
  if (!user) return <AuthPage onAuth={authenticated} />;

  let routes: ReactNode;
  try {
    routes = <Layout user={user} onUser={updateUser}>
      <Routes>
        <Route path="/" element={<Dashboard user={user} onUser={setUser} />} />
        <Route path="/collection" element={<Collection />} />
        <Route path="/decks" element={<DeckBuilder />} />
        <Route path="/battle" element={<BattlePage user={user} onUser={setUser} />} />
        <Route path="/pvp" element={<PvpPage user={user} onUser={setUser} />} />
        <Route path="/ranked" element={<RankedPage user={user} onUser={setUser} />} />
        <Route path="/campaign" element={<CampaignPage user={user} onUser={setUser} />} />
        <Route path="/tournaments" element={<TournamentsPage onUser={setUser} />} />
        <Route path="/training" element={<TrainingPage user={user} />} />
        <Route path="/events" element={<EventsPage onUser={setUser} />} />
        <Route path="/shop" element={<ShopPage user={user} onUser={setUser} />} />
        <Route path="/missions" element={<MissionsPage user={user} onUser={setUser} />} />
        <Route path="/friends" element={<FriendsPage />} />
        <Route path="/rankings" element={<RankingsPage />} />
        <Route path="/history" element={<HistoryPage user={user} />} />
        <Route path="*" element={<Dashboard user={user} onUser={setUser} />} />
      </Routes>
    </Layout>;
  } catch (caught) {
    routes = <ErrorBox error={caught} />;
  }
  return routes;
}
