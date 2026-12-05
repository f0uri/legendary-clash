import { useEffect, useState } from 'react';
import type { CardView, PackView, PlayerPublic, ShopOfferView } from '@legendary/contracts';
import { apiRequest, formatNumber } from '@legendary/client';
import { CardDetail, CardTile, type DisplayCard } from '../cards';
import { Button, ErrorBox, Loading, PageTitle, Panel, SuccessBox } from '../ui';

export default function ShopPage({ user, onUser }: { user: PlayerPublic; onUser: (user: PlayerPublic) => void }) {
  const [packs, setPacks] = useState<PackView[]>([]);
  const [offers, setOffers] = useState<ShopOfferView[]>([]);
  const [opened, setOpened] = useState<DisplayCard[]>([]);
  const [detail, setDetail] = useState<DisplayCard | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState<unknown>(null);
  const [message, setMessage] = useState('');
  useEffect(() => { void Promise.all([apiRequest<{ packs: PackView[] }>('/packs'), apiRequest<{ offers: ShopOfferView[] }>('/shop')]).then(([packsData, shopData]) => { setPacks(packsData.packs); setOffers(shopData.offers); }).catch(setError).finally(() => setLoading(false)); }, []);
  async function refreshUser() { onUser((await apiRequest<{ user: PlayerPublic }>('/auth/me')).user); }
  async function open(pack: PackView) {
    setBusy(pack.id); setError(null); setMessage(''); setOpened([]);
    try { const response = await apiRequest<{ cards: CardView[] }>(`/packs/${pack.id}/open`, { method: 'POST', body: {} }); setOpened(response.cards); setMessage(`فتحت ${pack.nameAr} وحصلت على ${formatNumber(response.cards.length)} بطاقات.`); await refreshUser(); }
    catch (caught) { setError(caught); } finally { setBusy(''); }
  }
  async function purchase(offer: ShopOfferView) {
    setBusy(offer.id); setError(null); setMessage('');
    try { const response = await apiRequest<{ messageAr: string; cards?: CardView[] }>(`/shop/${offer.id}/purchase`, { method: 'POST', body: {} }); setMessage(response.messageAr); if (response.cards) setOpened(response.cards); await refreshUser(); }
    catch (caught) { setError(caught); } finally { setBusy(''); }
  }
  if (loading) return <Loading />;
  return <div className="page-stack"><PageTitle title="الحزم والمتجر" subtitle="وسّع مجموعتك بالعملات والجواهر التي تكسبها من اللعب." /><ErrorBox error={error} />{message ? <SuccessBox>{message}</SuccessBox> : null}
    <div className="shop-grid">{packs.map((pack) => <Panel key={pack.id} className="pack-card"><div className="pack-art">◈<span>✦</span></div><h2>{pack.nameAr}</h2><p>{pack.descriptionAr}</p><div className="pack-count">{formatNumber(pack.cardCount)} بطاقات</div><Button onClick={() => void open(pack)} loading={busy === pack.id}>{pack.priceGems > 0 ? `♦ ${formatNumber(pack.priceGems)} جوهرة` : `◉ ${formatNumber(pack.priceCoins)} عملة`}</Button></Panel>)}</div>
    {opened.length > 0 ? <Panel><div className="panel-heading"><div><h2>بطاقاتك الجديدة</h2><p>تمت إضافتها إلى مجموعتك.</p></div></div><div className="card-grid compact">{opened.map((card, index) => <CardTile key={`${card.id}-${index}`} card={card} onClick={() => setDetail(card)} />)}</div></Panel> : null}
    <Panel><div className="panel-heading"><div><h2>عروض المتجر</h2><p>مشتريات داخل اللعبة بعملات اللعب فقط.</p></div></div><div className="offer-list">{offers.map((offer) => <div key={offer.id} className="offer-item"><div className="offer-icon">{offer.itemType === 'coins' ? '◉' : offer.itemType === 'gems' ? '♦' : '◈'}</div><div><b>{offer.nameAr}</b><p>{offer.descriptionAr}</p></div><Button variant="secondary" loading={busy === offer.id} onClick={() => void purchase(offer)}>{offer.priceCurrency === 'gems' ? '♦' : '◉'} {formatNumber(offer.priceAmount)}</Button></div>)}</div></Panel>
    {detail ? <CardDetail card={detail} onClose={() => setDetail(null)} /> : null}
  </div>;
}
