import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { CardType, CardView, Element, Rarity, SkillView } from '@legendary/contracts';
import { CARD_TYPES, CARD_TYPE_NAMES_AR, ELEMENTS, ELEMENT_NAMES_AR, RARITIES, RARITY_NAMES_AR } from '@legendary/contracts';
import { apiRequest, assetUrl, formatNumber } from '@legendary/client';
import { Button, ErrorBox, Field, Loading, Modal, PageTitle, Panel, StatusPill, SuccessBox } from '../ui';

interface CardForm {
  nameAr: string; nameEn: string; descriptionAr: string; cardType: CardType; rarity: Rarity; element: Element;
  hp: number; atk: number; def: number; energyCost: number; imageAltAr: string; isPublished: boolean; skillIds: string[];
}
const blank = (fixedType?: CardType): CardForm => ({ nameAr: '', nameEn: '', descriptionAr: '', cardType: fixedType ?? 'monster', rarity: 'common', element: 'fire', hp: 100, atk: 20, def: 10, energyCost: 0, imageAltAr: '', isPublished: false, skillIds: [] });
const fromCard = (card: CardView): CardForm => ({ nameAr: card.nameAr, nameEn: card.nameEn, descriptionAr: card.descriptionAr, cardType: card.cardType, rarity: card.rarity, element: card.element, hp: card.hp, atk: card.atk, def: card.def, energyCost: card.energyCost, imageAltAr: card.imageAltAr, isPublished: card.isPublished, skillIds: card.skills.map((skill) => skill.id) });

export default function CardsManager({ fixedType }: { fixedType?: CardType }) {
  const [cards, setCards] = useState<CardView[]>([]); const [skills, setSkills] = useState<SkillView[]>([]); const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<CardView | null>(null); const [form, setForm] = useState<CardForm>(blank(fixedType)); const [modal, setModal] = useState(false);
  const [busy, setBusy] = useState(false); const [error, setError] = useState<unknown>(null); const [message, setMessage] = useState(''); const [image, setImage] = useState<File | null>(null);
  const load = useCallback(async () => {
    setLoading(true);
    try { const [cardData, skillData] = await Promise.all([apiRequest<{ cards: CardView[] }>('/admin/cards'), apiRequest<{ skills: SkillView[] }>('/admin/skills')]); setCards(cardData.cards.filter((card) => !fixedType || card.cardType === fixedType)); setSkills(skillData.skills); }
    catch (caught) { setError(caught); } finally { setLoading(false); }
  }, [fixedType]);
  useEffect(() => { void load(); }, [load]);
  function open(card: CardView | null) { setEditing(card); setForm(card ? fromCard(card) : blank(fixedType)); setImage(null); setMessage(''); setModal(true); }
  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError(null); setMessage('');
    try {
      if (editing) await apiRequest(`/admin/cards/${editing.id}`, { method: 'PATCH', body: form });
      else await apiRequest('/admin/cards', { method: 'POST', body: form });
      if (image && editing) {
        const data = new FormData(); data.append('image', image);
        await apiRequest(`/admin/cards/${editing.id}/image`, { method: 'POST', formData: data });
      }
      setMessage('تم حفظ البطاقة وإبطال ذاكرة الكاش.'); setModal(false); await load();
    } catch (caught) { setError(caught); } finally { setBusy(false); }
  }
  async function publish(card: CardView) { setBusy(true); try { await apiRequest(`/admin/cards/${card.id}/publish`, { method: 'POST', body: {} }); await load(); } catch (caught) { setError(caught); } finally { setBusy(false); } }
  async function remove(card: CardView) { if (!window.confirm(`حذف «${card.nameAr}»؟ البطاقات المملوكة سيتم أرشفتها للحفاظ على مجموعات اللاعبين.`)) return; setBusy(true); try { await apiRequest(`/admin/cards/${card.id}`, { method: 'DELETE' }); await load(); } catch (caught) { setError(caught); } finally { setBusy(false); } }
  if (loading) return <Loading />;
  return <div className="page-stack"><PageTitle title={fixedType === 'monster' ? 'إدارة الوحوش' : 'إدارة البطاقات'} subtitle="إنشاء المحتوى وتعديله ونشره دون إصدار جديد للتطبيق." actions={<Button onClick={() => open(null)}>إضافة {fixedType === 'monster' ? 'وحش' : 'بطاقة'}</Button>} /><ErrorBox error={error} />{message ? <SuccessBox>{message}</SuccessBox> : null}
    <Panel><div className="table-wrap"><table><thead><tr><th>البطاقة</th><th>النوع</th><th>الندرة</th><th>العنصر</th><th>الإحصاءات</th><th>الحالة</th><th>إجراءات</th></tr></thead><tbody>{cards.map((card) => <tr key={card.id}><td><div className="table-card"><div className="table-thumb">{card.imageKey ? <img src={assetUrl(`/api/v1/images/${card.imageKey}`) ?? ''} alt="" /> : '✦'}</div><div><b>{card.nameAr}</b><small dir="ltr">{card.slug}</small></div></div></td><td>{CARD_TYPE_NAMES_AR[card.cardType]}</td><td><span className={`rarity-text-${card.rarity}`}>{RARITY_NAMES_AR[card.rarity]}</span></td><td>{ELEMENT_NAMES_AR[card.element]}</td><td dir="ltr">HP {card.hp} · ATK {card.atk} · DEF {card.def}</td><td><StatusPill active={card.isPublished} /></td><td><div className="table-actions"><Button variant="ghost" onClick={() => open(card)}>تعديل</Button>{!card.isPublished ? <Button variant="secondary" loading={busy} onClick={() => void publish(card)}>نشر</Button> : null}<Button variant="danger" onClick={() => void remove(card)}>حذف</Button></div></td></tr>)}</tbody></table>{cards.length === 0 ? <p>لا توجد بطاقات.</p> : null}</div></Panel>
    {modal ? <Modal title={editing ? `تعديل: ${editing.nameAr}` : 'إضافة بطاقة'} onClose={() => setModal(false)}><form onSubmit={submit} className="form-stack modal-form"><div className="form-grid"><Field label="الاسم العربي"><input value={form.nameAr} onChange={(event) => setForm({ ...form, nameAr: event.target.value })} required minLength={2} /></Field><Field label="الاسم الإنجليزي (اختياري)"><input dir="ltr" value={form.nameEn} onChange={(event) => setForm({ ...form, nameEn: event.target.value })} /></Field></div><Field label="الوصف العربي"><textarea value={form.descriptionAr} onChange={(event) => setForm({ ...form, descriptionAr: event.target.value })} required minLength={2} rows={3} /></Field><div className="form-grid three"><Field label="النوع"><select disabled={Boolean(fixedType)} value={form.cardType} onChange={(event) => setForm({ ...form, cardType: event.target.value as CardType })}>{CARD_TYPES.map((type) => <option key={type} value={type}>{CARD_TYPE_NAMES_AR[type]}</option>)}</select></Field><Field label="الندرة"><select value={form.rarity} onChange={(event) => setForm({ ...form, rarity: event.target.value as Rarity })}>{RARITIES.map((rarity) => <option key={rarity} value={rarity}>{RARITY_NAMES_AR[rarity]}</option>)}</select></Field><Field label="العنصر"><select value={form.element} onChange={(event) => setForm({ ...form, element: event.target.value as Element })}>{ELEMENTS.map((element) => <option key={element} value={element}>{ELEMENT_NAMES_AR[element]}</option>)}</select></Field></div><div className="form-grid four">{(['hp', 'atk', 'def', 'energyCost'] as const).map((key) => <Field key={key} label={{ hp: 'الصحة', atk: 'الهجوم', def: 'الدفاع', energyCost: 'الطاقة' }[key]}><input type="number" min={0} value={form[key]} onChange={(event) => setForm({ ...form, [key]: Number(event.target.value) })} /></Field>)}</div><Field label="وصف الصورة"><input value={form.imageAltAr} onChange={(event) => setForm({ ...form, imageAltAr: event.target.value })} /></Field><Field label="المهارات"><select multiple value={form.skillIds} onChange={(event) => setForm({ ...form, skillIds: [...event.target.selectedOptions].map((option) => option.value) })}>{skills.map((skill) => <option key={skill.id} value={skill.id}>{skill.nameAr}</option>)}</select></Field><label className="checkbox-field"><input type="checkbox" checked={form.isPublished} onChange={(event) => setForm({ ...form, isPublished: event.target.checked })} /> نشر البطاقة مباشرة</label>{editing ? <Field label="صورة البطاقة" hint="PNG أو JPEG أو WebP — حتى 3 ميجابايت"><input type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => setImage(event.target.files?.[0] ?? null)} /></Field> : null}<Button type="submit" loading={busy}>حفظ البطاقة</Button></form></Modal> : null}
  </div>;
}
