import { useMemo, useState } from 'react';
import { Download, ImagePlus, Pencil, Plus, X } from 'lucide-react';
import type { EventCategory, IssuedTicket, OrderRecord, TicketEvent } from '../types';
import { formatKz } from '../utils/format';
import { getEventPriceTrend, readImageFileAsDataUrl } from '../utils/media';
import { EventTicketEditorModal } from './EventTicketEditorModal';
import { PriceChangeTag } from './PriceChangeTag';

interface OrganizerDashboardViewProps {
  events: TicketEvent[];
  orders: OrderRecord[];
  tickets: IssuedTicket[];
  onCreateEvent: (event: TicketEvent) => void;
  onUpdateEvent: (event: TicketEvent) => void;
  onSelectEvent: (event: TicketEvent) => void;
}

const CATEGORIES: EventCategory[] = [
  'Música',
  'Festivais',
  'Conferências',
  'Teatro & Cultura',
  'Desporto',
];

const DEFAULT_COVER_BY_CATEGORY: Record<EventCategory, string> = {
  Festivais: '/src/assets/images/hero_luanda_festival_1797204352361.jpg',
  Música: '/src/assets/images/event_semba_orchestra_1797204353509.jpg',
  Conferências: '/src/assets/images/event_tech_summit_1797204353762.jpg',
  'Teatro & Cultura': '/src/assets/images/event_cinema_teatro_1797204355024.jpg',
  Desporto: '/src/assets/images/event_girabola_derby_1797204355609.jpg',
};

export function OrganizerDashboardView({
  events,
  orders,
  tickets,
  onCreateEvent,
  onUpdateEvent,
  onSelectEvent,
}: OrganizerDashboardViewProps) {
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [editingEvent, setEditingEvent] = useState<TicketEvent | null>(null);

  // Create event form state
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [category, setCategory] = useState<EventCategory>('Música');
  const [city, setCity] = useState('Luanda');
  const [venue, setVenue] = useState('');
  const [dateIso, setDateIso] = useState('2027-02-14');
  const [timeLabel, setTimeLabel] = useState('19h00 — 23h30');
  const [organizerName, setOrganizerName] = useState('');
  const [tier1Name, setTier1Name] = useState('Bilhete Geral');
  const [tier1Price, setTier1Price] = useState('10000');
  const [tier1Cap, setTier1Cap] = useState('200');
  const [tier1BannerUrl, setTier1BannerUrl] = useState('');
  const [tier2Name, setTier2Name] = useState('VIP');
  const [tier2Price, setTier2Price] = useState('25000');
  const [tier2Cap, setTier2Cap] = useState('60');
  const [tier2BannerUrl, setTier2BannerUrl] = useState('');
  const [customImageUrl, setCustomImageUrl] = useState<string>('');
  const [customBannerUrl, setCustomBannerUrl] = useState<string>('');
  const [formError, setFormError] = useState<string | null>(null);

  const handleSafeImageUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    setter: (val: string) => void
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const res = await readImageFileAsDataUrl(file);
    if (!res.ok) {
      setFormError(res.error);
      return;
    }
    setter(res.dataUrl);
    setFormError(null);
  };

  const metrics = useMemo(() => {
    const totalCapacity = events.reduce(
      (sum, evt) => sum + evt.tiers.reduce((s, t) => s + t.capacity, 0),
      0
    );
    const totalSold = events.reduce(
      (sum, evt) => sum + evt.tiers.reduce((s, t) => s + t.sold, 0),
      0
    );
    const catalogRevenueKz = events.reduce(
      (sum, evt) =>
        sum + evt.tiers.reduce((s, t) => s + t.sold * t.priceKz, 0),
      0
    );
    const mcxOrdersTotalKz = orders.reduce((sum, o) => sum + o.totalKz, 0);
    const checkedInCount = tickets.filter((t) => t.checkedIn).length;
    const occupancyPct =
      totalCapacity > 0 ? Math.round((totalSold / totalCapacity) * 100) : 0;

    return {
      totalCapacity,
      totalSold,
      catalogRevenueKz,
      mcxOrdersTotalKz,
      checkedInCount,
      occupancyPct,
    };
  }, [events, orders, tickets]);

  const handleExportCsv = () => {
    const headers = [
      'Pedido',
      'Referencia_MCX',
      'Metodo',
      'Titular',
      'Email',
      'Telemovel',
      'Subtotal_Kz',
      'Taxa_Kz',
      'Total_Kz',
      'Estado',
      'Data',
    ];
    const rows = orders.map((o) => [
      o.id,
      o.mcxReference,
      o.method,
      o.buyerName,
      o.buyerEmail,
      o.buyerPhone,
      String(o.subtotalKz),
      String(o.serviceFeeKz),
      String(o.totalKz),
      o.status,
      o.paidAt || o.createdAt,
    ]);

    const csv = [headers, ...rows]
      .map((line) =>
        line.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')
      )
      .join('\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `palcopass-vendas-mcx-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  };

  const handlePublishEvent = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const price1 = Number(tier1Price);
    const cap1 = Number(tier1Cap);
    const price2 = Number(tier2Price);
    const cap2 = Number(tier2Cap);

    if (title.trim().length < 4 || venue.trim().length < 3) {
      setFormError('Preencha o título do evento e o local de realização.');
      return;
    }
    if (!Number.isFinite(price1) || price1 < 500 || !Number.isInteger(cap1) || cap1 < 10) {
      setFormError('Indique um preço (mínimo 500 Kz) e lotação válida para o lote principal.');
      return;
    }

    const formattedDate = new Intl.DateTimeFormat('pt-AO', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    })
      .format(new Date(`${dateIso}T12:00:00`))
      .replace('.', '');

    const id = `evt-custom-${Date.now()}`;
    const tiers = [
      {
        id: `${id}-t1`,
        name: tier1Name.trim() || 'Bilhete Geral',
        description: 'Acesso geral ao recinto do evento com entrada por código QR.',
        priceKz: Math.round(price1),
        capacity: cap1,
        sold: 0,
        ticketBannerUrl: tier1BannerUrl || undefined,
        perks: ['Bilhete digital realiza.ao', 'Pagamento Multicaixa Express'],
      },
    ];

    if (tier2Name.trim() && Number.isFinite(price2) && price2 >= 500 && cap2 >= 5) {
      tiers.push({
        id: `${id}-t2`,
        name: tier2Name.trim(),
        description: 'Zona reservada com acesso prioritário e atendimento dedicado.',
        priceKz: Math.round(price2),
        capacity: Math.round(cap2),
        sold: 0,
        ticketBannerUrl: tier2BannerUrl || undefined,
        perks: ['Entrada prioritária', 'Área reservada'],
      });
    }

    const newEvent: TicketEvent = {
      id,
      slug: title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, ''),
      title: title.trim(),
      subtitle:
        subtitle.trim() ||
        'Evento oficial com venda de bilhetes digitais e pagamento Multicaixa Express.',
      category,
      dateLabel: formattedDate,
      isoDate: dateIso,
      timeLabel: timeLabel.trim() || '19h00 — 23h00',
      doorsOpen: '1 hora antes',
      venue: venue.trim(),
      city: city.trim() || 'Luanda',
      organizer: organizerName.trim() || 'Organização Parceira',
      imageUrl: customImageUrl || DEFAULT_COVER_BY_CATEGORY[category],
      bannerUrl: customBannerUrl || undefined,
      ageRating: '+16 anos',
      description:
        subtitle.trim() ||
        'Bilhetes digitais oficiais emitidos imediatamente após confirmação Multicaixa Express.',
      highlights: [
        'Emissão instantânea de QR Code assinado',
        'Controlo de entrada digital sem filas',
        'Pagamento directo por Multicaixa Express ou Referência EMIS',
      ],
      tiers,
    };

    onCreateEvent(newEvent);
    setTitle('');
    setSubtitle('');
    setVenue('');
    setOrganizerName('');
    setCustomImageUrl('');
    setCustomBannerUrl('');
    setTier1BannerUrl('');
    setTier2BannerUrl('');
    setShowCreateForm(false);
  };

  const inputCls =
    'w-full px-3.5 py-2.5 min-h-[42px] rounded-xl border border-[#DCEBF6] dark:border-[#242834] bg-[#F7FBFE] dark:bg-[#0A0A0C] text-sm text-[#0A0A0C] dark:text-[#F8FAFC] placeholder:text-[#94A3B8] focus:outline-none focus:bg-white dark:focus:bg-[#101217] focus:border-[#FF5A00]';

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-10">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#DCEBF6] dark:border-[#242834] pb-6">
        <div className="space-y-1">
          <h1 className="font-display text-3xl font-bold tracking-tight text-[#0A0A0C] dark:text-[#F8FAFC]">
            Painel do Organizador
          </h1>
          <p className="text-sm text-[#475569] dark:text-[#94A3B8]">
            Acompanhe lotações, liquidações Multicaixa Express e publique novos eventos na bilheteira.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {orders.length > 0 && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-xl border border-[#DCEBF6] dark:border-[#242834] bg-white dark:bg-[#14161C] text-sm font-medium text-[#0A0A0C] dark:text-[#F8FAFC] hover:bg-[#EFF8FE] dark:hover:bg-[#1E222E] transition-colors whitespace-nowrap"
            >
              <Download className="w-4 h-4 text-[#0284C7] dark:text-[#89CFF0]" />
              <span>Exportar CSV</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowCreateForm((prev) => !prev)}
            className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-xl bg-[#FF5A00] text-white text-sm font-semibold hover:bg-[#E04E00] transition-colors whitespace-nowrap"
          >
            {showCreateForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            <span>{showCreateForm ? 'Fechar formulário' : 'Novo Evento'}</span>
          </button>
        </div>
      </div>

      {/* Create Event Drawer/Panel */}
      {showCreateForm && (
        <form
          onSubmit={handlePublishEvent}
          className="bg-white dark:bg-[#14161C] border border-[#DCEBF6] dark:border-[#242834] rounded-2xl p-6 sm:p-8 space-y-6"
        >
          <div className="border-b border-[#E6F1F8] dark:border-[#242834] pb-4">
            <h2 className="font-display text-xl font-bold text-[#0A0A0C] dark:text-[#F8FAFC]">
              Publicar novo evento na bilheteira
            </h2>
            <p className="text-xs text-[#475569] dark:text-[#94A3B8]">
              O evento ficará imediatamente disponível no slide principal e para venda com pagamento Multicaixa Express.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5 md:col-span-2">
              <label
                htmlFor="evt-title"
                className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1]"
              >
                Nome do evento
              </label>
              <input
                id="evt-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex.: Concerto Acústico na Fortaleza"
                className={inputCls}
              />
            </div>

            <div className="space-y-1.5 md:col-span-2">
              <label
                htmlFor="evt-sub"
                className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1]"
              >
                Descrição curta
              </label>
              <input
                id="evt-sub"
                type="text"
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder="Resumo do cartaz, oradores ou experiência."
                className={inputCls}
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="evt-cat"
                className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1]"
              >
                Categoria
              </label>
              <select
                id="evt-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value as EventCategory)}
                className={inputCls}
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="evt-org"
                className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1]"
              >
                Promotor / Organização
              </label>
              <input
                id="evt-org"
                type="text"
                value={organizerName}
                onChange={(e) => setOrganizerName(e.target.value)}
                placeholder="Ex.: Atlântico Cultural"
                className={inputCls}
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="evt-venue"
                className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1]"
              >
                Recinto / Local
              </label>
              <input
                id="evt-venue"
                type="text"
                required
                value={venue}
                onChange={(e) => setVenue(e.target.value)}
                placeholder="Ex.: Fortaleza de São Miguel"
                className={inputCls}
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="evt-city"
                className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1]"
              >
                Cidade
              </label>
              <input
                id="evt-city"
                type="text"
                required
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className={inputCls}
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="evt-date"
                className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1]"
              >
                Data
              </label>
              <input
                id="evt-date"
                type="date"
                required
                value={dateIso}
                onChange={(e) => setDateIso(e.target.value)}
                className={`${inputCls} font-mono`}
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="evt-time"
                className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1]"
              >
                Horário
              </label>
              <input
                id="evt-time"
                type="text"
                value={timeLabel}
                onChange={(e) => setTimeLabel(e.target.value)}
                className={inputCls}
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="evt-poster"
                className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1]"
              >
                Cartaz / Capa principal (opcional)
              </label>
              <div className="flex flex-wrap items-center gap-3">
                <label
                  htmlFor="evt-poster"
                  className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-xl border border-dashed border-[#89CFF0] bg-[#EFF8FE] dark:bg-[#0A0A0C] text-xs font-semibold text-[#0A0A0C] dark:text-[#89CFF0] hover:border-[#FF5A00] cursor-pointer transition-colors"
                >
                  <ImagePlus className="w-4 h-4 text-[#FF5A00]" />
                  <span>
                    {customImageUrl ? 'Trocar capa' : 'Carregar capa'}
                  </span>
                </label>
                <input
                  id="evt-poster"
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  onChange={(e) => handleSafeImageUpload(e, setCustomImageUrl)}
                  className="sr-only"
                />
                {customImageUrl && (
                  <div className="flex items-center gap-2">
                    <div className="w-16 h-11 rounded-lg bg-[#0A0A0C] border border-[#DCEBF6] dark:border-[#242834] p-0.5 flex items-center justify-center overflow-hidden">
                      <img
                        src={customImageUrl}
                        alt="Pré-visualização da capa"
                        className="max-w-full max-h-full object-contain"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => setCustomImageUrl('')}
                      className="text-xs font-medium text-[#FF5A00] hover:underline"
                    >
                      Remover
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="evt-banner"
                className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1]"
              >
                Banner / Flyer do evento (exibido no bilhete e página)
              </label>
              <div className="flex flex-wrap items-center gap-3">
                <label
                  htmlFor="evt-banner"
                  className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-xl border border-dashed border-[#89CFF0] bg-[#EFF8FE] dark:bg-[#0A0A0C] text-xs font-semibold text-[#0A0A0C] dark:text-[#89CFF0] hover:border-[#FF5A00] cursor-pointer transition-colors"
                >
                  <ImagePlus className="w-4 h-4 text-[#FF5A00]" />
                  <span>
                    {customBannerUrl ? 'Trocar banner / flyer' : 'Adicionar banner / flyer'}
                  </span>
                </label>
                <input
                  id="evt-banner"
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  onChange={(e) => handleSafeImageUpload(e, setCustomBannerUrl)}
                  className="sr-only"
                />
                {customBannerUrl && (
                  <div className="flex items-center gap-2">
                    <div className="w-16 h-11 rounded-lg bg-[#0A0A0C] border border-[#DCEBF6] dark:border-[#242834] p-0.5 flex items-center justify-center overflow-hidden">
                      <img
                        src={customBannerUrl}
                        alt="Pré-visualização do flyer"
                        className="max-w-full max-h-full object-contain"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => setCustomBannerUrl('')}
                      className="text-xs font-medium text-[#FF5A00] hover:underline"
                    >
                      Remover
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Tiers Setup */}
          <div className="pt-4 border-t border-[#E6F1F8] dark:border-[#242834] space-y-4">
            <h3 className="text-sm font-semibold text-[#0A0A0C] dark:text-[#F8FAFC]">
              Lotes de ingressos (com arte / flyer opcional em cada ingresso)
            </h3>

            <div className="space-y-2.5 p-3.5 rounded-xl bg-[#F8FAFC] dark:bg-[#0E1016] border border-[#E6F1F8] dark:border-[#242834]">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  value={tier1Name}
                  onChange={(e) => setTier1Name(e.target.value)}
                  placeholder="Nome do Lote 1"
                  aria-label="Nome do Lote 1"
                  className={inputCls}
                />
                <input
                  type="number"
                  min={500}
                  step={500}
                  value={tier1Price}
                  onChange={(e) => setTier1Price(e.target.value)}
                  placeholder="Preço (Kz)"
                  aria-label="Preço do Lote 1 em Kwanza"
                  className={`${inputCls} font-mono tabular-nums`}
                />
                <input
                  type="number"
                  min={10}
                  value={tier1Cap}
                  onChange={(e) => setTier1Cap(e.target.value)}
                  placeholder="Lotação"
                  aria-label="Lotação do Lote 1"
                  className={`${inputCls} font-mono tabular-nums`}
                />
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <label className="inline-flex items-center gap-1.5 px-3 h-8 rounded-lg border border-dashed border-[#89CFF0] bg-white dark:bg-[#14161C] text-xs font-semibold text-[#0A0A0C] dark:text-[#89CFF0] hover:border-[#FF5A00] cursor-pointer">
                  <ImagePlus className="w-3.5 h-3.5 text-[#FF5A00]" />
                  <span>{tier1BannerUrl ? 'Trocar flyer do Lote 1' : 'Anexar banner/flyer no Lote 1'}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    onChange={(e) => handleSafeImageUpload(e, setTier1BannerUrl)}
                    className="sr-only"
                  />
                </label>
                {tier1BannerUrl && (
                  <div className="flex items-center gap-2">
                    <img
                      src={tier1BannerUrl}
                      alt="Flyer Lote 1"
                      className="w-12 h-8 object-contain bg-[#0A0A0C] rounded border border-[#DCEBF6] dark:border-[#242834]"
                    />
                    <button
                      type="button"
                      onClick={() => setTier1BannerUrl('')}
                      className="text-xs font-semibold text-[#FF5A00] hover:underline"
                    >
                      Remover
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-2.5 p-3.5 rounded-xl bg-[#F8FAFC] dark:bg-[#0E1016] border border-[#E6F1F8] dark:border-[#242834]">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  value={tier2Name}
                  onChange={(e) => setTier2Name(e.target.value)}
                  placeholder="Nome do Lote 2 (opcional)"
                  aria-label="Nome do Lote 2"
                  className={inputCls}
                />
                <input
                  type="number"
                  min={500}
                  step={500}
                  value={tier2Price}
                  onChange={(e) => setTier2Price(e.target.value)}
                  placeholder="Preço (Kz)"
                  aria-label="Preço do Lote 2 em Kwanza"
                  className={`${inputCls} font-mono tabular-nums`}
                />
                <input
                  type="number"
                  min={5}
                  value={tier2Cap}
                  onChange={(e) => setTier2Cap(e.target.value)}
                  placeholder="Lotação"
                  aria-label="Lotação do Lote 2"
                  className={`${inputCls} font-mono tabular-nums`}
                />
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <label className="inline-flex items-center gap-1.5 px-3 h-8 rounded-lg border border-dashed border-[#89CFF0] bg-white dark:bg-[#14161C] text-xs font-semibold text-[#0A0A0C] dark:text-[#89CFF0] hover:border-[#FF5A00] cursor-pointer">
                  <ImagePlus className="w-3.5 h-3.5 text-[#FF5A00]" />
                  <span>{tier2BannerUrl ? 'Trocar flyer do Lote 2' : 'Anexar banner/flyer no Lote 2'}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    onChange={(e) => handleSafeImageUpload(e, setTier2BannerUrl)}
                    className="sr-only"
                  />
                </label>
                {tier2BannerUrl && (
                  <div className="flex items-center gap-2">
                    <img
                      src={tier2BannerUrl}
                      alt="Flyer Lote 2"
                      className="w-12 h-8 object-contain bg-[#0A0A0C] rounded border border-[#DCEBF6] dark:border-[#242834]"
                    />
                    <button
                      type="button"
                      onClick={() => setTier2BannerUrl('')}
                      className="text-xs font-semibold text-[#FF5A00] hover:underline"
                    >
                      Remover
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {formError && (
            <p className="text-sm text-[#DC2626] dark:text-[#F87171]">{formError}</p>
          )}

          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="px-4 py-2.5 min-h-[42px] rounded-xl border border-[#DCEBF6] dark:border-[#242834] text-sm font-medium text-[#0A0A0C] dark:text-[#F8FAFC] hover:bg-[#EFF8FE] dark:hover:bg-[#1E222E]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 min-h-[42px] rounded-xl bg-[#FF5A00] text-white text-sm font-semibold hover:bg-[#E04E00]"
            >
              Publicar evento
            </button>
          </div>
        </form>
      )}

      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <div className="bg-white dark:bg-[#14161C] border border-[#DCEBF6] dark:border-[#242834] rounded-xl p-5 space-y-1">
          <p className="text-xs text-[#475569] dark:text-[#94A3B8]">
            Volume bruto de bilheteira
          </p>
          <p className="font-mono text-2xl font-bold text-[#0A0A0C] dark:text-[#F8FAFC] tabular-nums">
            {formatKz(metrics.catalogRevenueKz)}
          </p>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8] tabular-nums">
            {events.length} eventos activos
          </p>
        </div>

        <div className="bg-[#EFF8FE] dark:bg-[#14161C] border border-[#CFE7F7] dark:border-[#89CFF0]/30 rounded-xl p-5 space-y-1">
          <p className="text-xs text-[#0369A1] dark:text-[#89CFF0]">
            Vendas nesta sessão (MCX)
          </p>
          <p className="font-mono text-2xl font-bold text-[#FF5A00] tabular-nums">
            {formatKz(metrics.mcxOrdersTotalKz)}
          </p>
          <p className="text-xs text-[#475569] dark:text-[#94A3B8] tabular-nums">
            {orders.length} {orders.length === 1 ? 'pedido liquidado' : 'pedidos liquidados'}
          </p>
        </div>

        <div className="bg-white dark:bg-[#14161C] border border-[#DCEBF6] dark:border-[#242834] rounded-xl p-5 space-y-1">
          <p className="text-xs text-[#475569] dark:text-[#94A3B8]">Ocupação agregada</p>
          <p className="font-mono text-2xl font-bold text-[#0A0A0C] dark:text-[#F8FAFC] tabular-nums">
            {metrics.occupancyPct}%
          </p>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8] tabular-nums">
            {metrics.totalSold.toLocaleString('pt-AO')} /{' '}
            {metrics.totalCapacity.toLocaleString('pt-AO')} lugares
          </p>
        </div>

        <div className="bg-white dark:bg-[#14161C] border border-[#DCEBF6] dark:border-[#242834] rounded-xl p-5 space-y-1">
          <p className="text-xs text-[#475569] dark:text-[#94A3B8]">
            Entradas validadas (QR)
          </p>
          <p className="font-mono text-2xl font-bold text-[#0284C7] dark:text-[#89CFF0] tabular-nums">
            {metrics.checkedInCount} / {tickets.length}
          </p>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">Controlo de portaria</p>
        </div>
      </div>

      {/* High-density Events Performance Table */}
      <div className="space-y-4">
        <h2 className="font-display text-lg font-bold text-[#0A0A0C] dark:text-[#F8FAFC]">
          Desempenho por evento
        </h2>

        <div className="bg-white dark:bg-[#14161C] border border-[#DCEBF6] dark:border-[#242834] rounded-xl overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#DCEBF6] dark:border-[#242834] bg-[#EFF8FE] dark:bg-[#101217] text-xs font-semibold text-[#475569] dark:text-[#94A3B8]">
                <th className="py-3 px-4">Evento</th>
                <th className="py-3 px-4">Data · Cidade</th>
                <th className="py-3 px-4 text-right">Vendidos / Lotação</th>
                <th className="py-3 px-4 text-right">Receita Bruta</th>
                <th className="py-3 px-4 text-right">Acção</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6F1F8] dark:divide-[#242834]">
              {events.map((evt) => {
                const cap = evt.tiers.reduce((s, t) => s + t.capacity, 0);
                const sold = evt.tiers.reduce((s, t) => s + t.sold, 0);
                const rev = evt.tiers.reduce((s, t) => s + t.sold * t.priceKz, 0);
                const pct = cap > 0 ? Math.round((sold / cap) * 100) : 0;
                const trend = getEventPriceTrend(evt);

                return (
                  <tr
                    key={evt.id}
                    className="hover:bg-[#F5FAFE] dark:hover:bg-[#1A1D26] transition-colors"
                  >
                    <td className="py-3.5 px-4">
                      <p className="font-semibold text-[#0A0A0C] dark:text-[#F8FAFC]">
                        {evt.title}
                      </p>
                      <p className="text-xs text-[#475569] dark:text-[#94A3B8]">
                        {evt.category} · {evt.venue}
                      </p>
                      {trend && (
                        <div className="mt-1">
                          <PriceChangeTag
                            currentPriceKz={trend.currentPriceKz}
                            previousPriceKz={trend.previousPriceKz}
                            compact
                          />
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-[#475569] dark:text-[#94A3B8] whitespace-nowrap tabular-nums">
                      {evt.dateLabel} · {evt.city}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-[#0A0A0C] dark:text-[#F8FAFC] tabular-nums whitespace-nowrap">
                      {sold} / {cap}{' '}
                      <span className="text-xs text-[#0284C7] dark:text-[#89CFF0]">
                        ({pct}%)
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono font-semibold text-[#0A0A0C] dark:text-[#F8FAFC] tabular-nums whitespace-nowrap">
                      {formatKz(rev)}
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => setEditingEvent(evt)}
                          className="inline-flex items-center gap-1 px-2.5 h-8 rounded-lg border border-[#CFE7F7] dark:border-[#2A2E38] bg-[#EFF8FE] dark:bg-[#0E1016] text-xs font-semibold text-[#0A0A0C] dark:text-[#89CFF0] hover:border-[#FF5A00] transition-colors"
                        >
                          <Pencil className="w-3.5 h-3.5 text-[#FF5A00]" />
                          <span>Editar ingressos</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onSelectEvent(evt)}
                          className="text-xs font-semibold text-[#FF5A00] hover:underline"
                        >
                          Abrir
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {editingEvent && (
        <EventTicketEditorModal
          event={editingEvent}
          onClose={() => setEditingEvent(null)}
          onSave={(updated) => {
            onUpdateEvent(updated);
            setEditingEvent(null);
          }}
        />
      )}
    </div>
  );
}
