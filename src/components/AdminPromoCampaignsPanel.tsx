import { useState } from 'react';
import {
  Eye,
  EyeOff,
  ImagePlus,
  Megaphone,
  Pencil,
  Plus,
  Save,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type {
  PromoAccentTone,
  PromoBehavior,
  PromoCampaign,
  PromoCreativeKind,
  PromoTargetScreen,
  TicketEvent,
} from '../types';
import { readImageFileAsDataUrl } from '../utils/media';

interface AdminPromoCampaignsPanelProps {
  campaigns: PromoCampaign[];
  events: TicketEvent[];
  onCreateCampaign: (campaign: PromoCampaign) => void;
  onUpdateCampaign: (campaign: PromoCampaign) => void;
  onToggleCampaign: (campaignId: string) => void;
  onDeleteCampaign: (campaignId: string) => void;
}

const KIND_OPTIONS: Array<{ id: PromoCreativeKind; label: string; hint: string }> = [
  { id: 'banner', label: 'Banner Principal', hint: 'Faixa larga de destaque (desliza em carrossel se houver vários)' },
  { id: 'flyer', label: 'Flyer Promocional', hint: 'Cartaz editorial sem cortes com ampliação' },
  { id: 'popup', label: 'Popup Modal', hint: 'Janela destacada ao abrir a tela escolhida' },
  { id: 'ticker', label: 'Faixa Deslizante (Ticker)', hint: 'Barra contínua no topo da tela' },
  { id: 'floating_card', label: 'Cartão Flutuante', hint: 'Aviso elegante flutuante no canto inferior' },
];

const SCREEN_OPTIONS: Array<{ id: PromoTargetScreen; label: string }> = [
  { id: 'all', label: 'Todas as telas (Sistema + Utilizadores)' },
  { id: 'home', label: 'Tela Inicial (Loja de Eventos)' },
  { id: 'event_detail', label: 'Página do Evento / Bilheteira' },
  { id: 'agenda_ofertas', label: 'Agenda Pública & Ofertas' },
  { id: 'user_dashboard', label: 'Painel do Utilizador (Conta)' },
];

const BEHAVIOR_OPTIONS: Array<{ id: PromoBehavior; label: string; desc: string }> = [
  { id: 'slide', label: 'Deslizar (Slide)', desc: 'Desliza horizontalmente de forma suave e automática' },
  { id: 'fade', label: 'Desaparecer (Fade)', desc: 'Pulsa suavemente e pode desaparecer após temporizador' },
  { id: 'stretch', label: 'Esticar / Expandir', desc: 'Estica ao aparecer e permite expandir no clique/hover' },
  { id: 'float', label: 'Flutuar', desc: 'Movimento flutuante contínuo que chama atenção' },
  { id: 'zoom', label: 'Zoom cinematográfico', desc: 'Aproximação suave contínua na arte do banner/flyer' },
  { id: 'sticky_bar', label: 'Barra fixa no topo', desc: 'Fixa-se no topo da tela enquanto o utilizador navega' },
];

const TONE_OPTIONS: Array<{ id: PromoAccentTone; label: string; swatch: string }> = [
  { id: 'orange', label: 'Laranja Mecânico', swatch: 'bg-[#FF5A00]' },
  { id: 'dark', label: 'Preto Editorial', swatch: 'bg-[#0A0A0C]' },
  { id: 'blue', label: 'Azul Bebé', swatch: 'bg-[#89CFF0]' },
];

const KIND_LABELS: Record<PromoCreativeKind, string> = {
  banner: 'Banner',
  flyer: 'Flyer',
  popup: 'Popup',
  ticker: 'Faixa Ticker',
  floating_card: 'Cartão Flutuante',
};

const SCREEN_LABELS: Record<PromoTargetScreen, string> = {
  all: 'Todas as telas',
  home: 'Tela Inicial',
  event_detail: 'Página do Evento',
  agenda_ofertas: 'Agenda & Ofertas',
  user_dashboard: 'Painel do Utilizador',
};

const BEHAVIOR_LABELS: Record<PromoBehavior, string> = {
  slide: 'Deslizar',
  fade: 'Desaparecer / Fade',
  stretch: 'Esticar',
  float: 'Flutuar',
  zoom: 'Zoom',
  sticky_bar: 'Barra Fixa',
};

export function AdminPromoCampaignsPanel({
  campaigns,
  events,
  onCreateCampaign,
  onUpdateCampaign,
  onToggleCampaign,
  onDeleteCampaign,
}: AdminPromoCampaignsPanelProps) {
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [ctaLabel, setCtaLabel] = useState('Ver ingressos');
  const [kind, setKind] = useState<PromoCreativeKind>('banner');
  const [targetScreen, setTargetScreen] = useState<PromoTargetScreen>('home');
  const [behavior, setBehavior] = useState<PromoBehavior>('slide');
  const [accentTone, setAccentTone] = useState<PromoAccentTone>('dark');
  const [targetEventId, setTargetEventId] = useState<string>('');
  const [externalUrl, setExternalUrl] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [autoHideSeconds, setAutoHideSeconds] = useState<string>('0');
  const [error, setError] = useState<string | null>(null);

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setSubtitle('');
    setCtaLabel('Ver ingressos');
    setKind('banner');
    setTargetScreen('home');
    setBehavior('slide');
    setAccentTone('dark');
    setTargetEventId('');
    setExternalUrl('');
    setImageUrl('');
    setAutoHideSeconds('0');
    setError(null);
  };

  const openCreateForm = () => {
    resetForm();
    setFormOpen(true);
  };

  const openEditForm = (campaign: PromoCampaign) => {
    setEditingId(campaign.id);
    setTitle(campaign.title);
    setSubtitle(campaign.subtitle || '');
    setCtaLabel(campaign.ctaLabel || 'Ver ingressos');
    setKind(campaign.kind);
    setTargetScreen(campaign.targetScreen);
    setBehavior(campaign.behavior);
    setAccentTone(campaign.accentTone);
    setTargetEventId(campaign.targetEventId || '');
    setExternalUrl(campaign.externalUrl || '');
    setImageUrl(campaign.imageUrl || '');
    setAutoHideSeconds(String(campaign.autoHideSeconds || 0));
    setError(null);
    setFormOpen(true);
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const res = await readImageFileAsDataUrl(file);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setImageUrl(res.dataUrl);
    setError(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (title.trim().length < 3) {
      setError('Indique um título com pelo menos 3 caracteres.');
      return;
    }

    const trimmedUrl = externalUrl.trim();
    if (trimmedUrl && !/^https?:\/\//i.test(trimmedUrl)) {
      setError('O link externo deve começar com https:// ou http://.');
      return;
    }

    const hideSecs = Math.max(0, Math.min(120, Math.round(Number(autoHideSeconds) || 0)));

    if (editingId) {
      const existing = campaigns.find((c) => c.id === editingId);
      if (existing) {
        onUpdateCampaign({
          ...existing,
          title: title.trim(),
          subtitle: subtitle.trim() || undefined,
          ctaLabel: ctaLabel.trim() || 'Ver agora',
          kind,
          targetScreen,
          behavior,
          accentTone,
          targetEventId: targetEventId || undefined,
          externalUrl: trimmedUrl || undefined,
          imageUrl: imageUrl || undefined,
          autoHideSeconds: hideSecs,
        });
      }
    } else {
      const newCampaign: PromoCampaign = {
        id: `cmp-${Date.now()}`,
        title: title.trim(),
        subtitle: subtitle.trim() || undefined,
        ctaLabel: ctaLabel.trim() || 'Ver agora',
        kind,
        targetScreen,
        behavior,
        accentTone,
        targetEventId: targetEventId || undefined,
        externalUrl: trimmedUrl || undefined,
        imageUrl: imageUrl || undefined,
        autoHideSeconds: hideSecs,
        active: true,
        createdAt: new Date().toISOString(),
      };
      onCreateCampaign(newCampaign);
    }

    resetForm();
    setFormOpen(false);
  };

  const inputCls =
    'w-full px-3.5 h-10 rounded-xl border border-[#DCEBF6] dark:border-[#282D3A] bg-[#F7FBFE] dark:bg-[#0A0A0C] text-sm text-[#0A0A0C] dark:text-white focus:outline-none focus:bg-white dark:focus:bg-[#11131B] focus:border-[#FF5A00]';

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-[#0A0A0C] dark:text-white">
            Banners, Flyers, Popups & Avisos ({campaigns.length})
          </h2>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
            Publique peças promocionais nas telas do sistema e no Painel do Utilizador e defina o comportamento (deslizar, desaparecer, esticar, flutuar, zoom ou barra fixa).
          </p>
        </div>

        <button
          type="button"
          onClick={() => (formOpen ? setFormOpen(false) : openCreateForm())}
          className="inline-flex items-center gap-1.5 px-4 h-10 rounded-xl bg-[#FF5A00] hover:bg-[#E04E00] text-white text-xs font-semibold whitespace-nowrap"
        >
          {formOpen ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          <span>{formOpen ? 'Fechar editor' : 'Nova Peça / Campanha'}</span>
        </button>
      </div>

      {/* Create / Edit Campaign Form */}
      {formOpen && (
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-[#DCEBF6] dark:border-[#232734] bg-white dark:bg-[#13161E] p-5 sm:p-6 space-y-5"
        >
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E8EDF2] dark:border-[#232734]">
            <h3 className="font-display text-base font-bold text-[#0A0A0C] dark:text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#FF5A00]" />
              <span>
                {editingId ? 'Editar campanha promocional' : 'Criar banner, flyer ou popup'}
              </span>
            </h3>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs font-semibold text-[#64748B] hover:text-[#FF5A00]"
              >
                Limpar formulário
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Kind */}
            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
                Formato da peça
              </label>
              <select
                value={kind}
                onChange={(e) => setKind(e.target.value as PromoCreativeKind)}
                className={inputCls}
              >
                {KIND_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                {KIND_OPTIONS.find((k) => k.id === kind)?.hint}
              </p>
            </div>

            {/* Target Screen */}
            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
                Onde exibir (Tela de destino)
              </label>
              <select
                value={targetScreen}
                onChange={(e) => setTargetScreen(e.target.value as PromoTargetScreen)}
                className={inputCls}
              >
                {SCREEN_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Behavior Selector */}
            <div className="md:col-span-2 space-y-1.5">
              <span className="block text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
                Comportamento / Animação na tela
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {BEHAVIOR_OPTIONS.map((opt) => {
                  const selected = behavior === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setBehavior(opt.id)}
                      className={`p-3 rounded-xl border text-left transition-all ${
                        selected
                          ? 'border-[#FF5A00] bg-[#FFF7ED] dark:bg-[#241309]'
                          : 'border-[#DCEBF6] dark:border-[#262A35] bg-[#F8FAFC] dark:bg-[#0E1016] hover:border-[#89CFF0]'
                      }`}
                    >
                      <p className="text-xs font-bold text-[#0A0A0C] dark:text-white">
                        {opt.label}
                      </p>
                      <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] mt-0.5 leading-snug">
                        {opt.desc}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Title & Subtitle */}
            <div className="md:col-span-2 space-y-1">
              <label className="text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
                Título da campanha
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex.: Flash Sale 24h — Lote VIP com 15% OFF no Festival Baía de Luanda"
                className={inputCls}
              />
            </div>

            <div className="md:col-span-2 space-y-1">
              <label className="text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
                Descrição / Texto complementar
              </label>
              <input
                type="text"
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder="Use o cupão BUYTICKET10 no checkout Multicaixa Express."
                className={inputCls}
              />
            </div>

            {/* Linked Event & CTA */}
            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
                Ligar a um evento (ao clicar abre o evento)
              </label>
              <select
                value={targetEventId}
                onChange={(e) => setTargetEventId(e.target.value)}
                className={inputCls}
              >
                <option value="">Sem evento vinculado</option>
                {events.map((evt) => (
                  <option key={evt.id} value={evt.id}>
                    {evt.title} ({evt.dateLabel})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
                Texto do botão (CTA)
              </label>
              <input
                type="text"
                value={ctaLabel}
                onChange={(e) => setCtaLabel(e.target.value)}
                placeholder="Ex.: Garantir bilhete"
                className={inputCls}
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
                Link externo opcional (https://...)
              </label>
              <input
                type="url"
                value={externalUrl}
                onChange={(e) => setExternalUrl(e.target.value)}
                placeholder="https://realiza.ao/..."
                className={inputCls}
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
                Desaparecer automaticamente após (segundos · 0 = permanente)
              </label>
              <input
                type="number"
                min={0}
                max={120}
                value={autoHideSeconds}
                onChange={(e) => setAutoHideSeconds(e.target.value)}
                className={`${inputCls} font-mono tabular-nums`}
              />
            </div>

            {/* Accent Tone */}
            <div className="space-y-1.5">
              <span className="block text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
                Paleta visual (Cores realiza.ao)
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {TONE_OPTIONS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setAccentTone(t.id)}
                    className={`inline-flex items-center gap-2 px-3 h-9 rounded-xl border text-xs font-semibold transition-colors ${
                      accentTone === t.id
                        ? 'border-[#FF5A00] bg-[#EFF8FE] dark:bg-[#1C2130] text-[#0A0A0C] dark:text-white'
                        : 'border-[#DCEBF6] dark:border-[#262A35] text-[#64748B] dark:text-[#94A3B8]'
                    }`}
                  >
                    <span className={`w-3 h-3 rounded-full ${t.swatch}`} />
                    <span>{t.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Image Upload */}
            <div className="space-y-1.5">
              <span className="block text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
                Imagem do banner / flyer / popup
              </span>
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-2 px-3.5 h-9 rounded-xl border border-dashed border-[#89CFF0] bg-[#EFF8FE] dark:bg-[#0A0A0C] text-xs font-semibold text-[#0A0A0C] dark:text-[#89CFF0] hover:border-[#FF5A00] cursor-pointer">
                  <ImagePlus className="w-4 h-4 text-[#FF5A00]" />
                  <span>{imageUrl ? 'Trocar imagem' : 'Carregar banner / flyer'}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    onChange={handleImageUpload}
                    className="sr-only"
                  />
                </label>
                {imageUrl && (
                  <div className="flex items-center gap-2">
                    <img
                      src={imageUrl}
                      alt="Pré-visualização da campanha"
                      className="w-14 h-9 rounded-lg object-contain bg-[#0A0A0C] border border-[#DCEBF6] dark:border-[#262A35]"
                    />
                    <button
                      type="button"
                      onClick={() => setImageUrl('')}
                      className="text-xs font-semibold text-[#DC2626] hover:underline"
                    >
                      Remover
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {error && (
            <p className="text-xs font-semibold text-[#DC2626] dark:text-[#F87171]">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => {
                resetForm();
                setFormOpen(false);
              }}
              className="px-4 h-9 rounded-xl border border-[#E2E8F0] dark:border-[#2A2E38] text-xs font-semibold text-[#475569] dark:text-[#CBD5E1]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-5 h-9 rounded-xl bg-[#FF5A00] hover:bg-[#E04E00] text-white text-xs font-bold"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{editingId ? 'Guardar alterações' : 'Publicar nas telas'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Existing Campaigns List */}
      {campaigns.length === 0 ? (
        <div className="rounded-2xl border border-[#E8EDF2] dark:border-[#232734] bg-[#F8FAFC] dark:bg-[#13161E] p-10 text-center space-y-3">
          <Megaphone className="w-8 h-8 text-[#89CFF0] mx-auto" />
          <p className="font-display text-base font-bold text-[#0A0A0C] dark:text-white">
            Nenhuma campanha promocional criada ainda
          </p>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8] max-w-md mx-auto">
            Crie banners deslizantes, flyers expansíveis, popups ou faixas de aviso para exibir na loja ou no Painel do Utilizador.
          </p>
          <button
            type="button"
            onClick={openCreateForm}
            className="inline-flex items-center gap-1.5 px-4 h-9 rounded-full bg-[#FF5A00] text-white text-xs font-bold"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Criar primeira peça</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3">
          {campaigns.map((c) => {
            const linkedEvt = events.find((e) => e.id === c.targetEventId);
            return (
              <div
                key={c.id}
                className="rounded-2xl border border-[#E8EDF2] dark:border-[#232734] bg-white dark:bg-[#13161E] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  {c.imageUrl ? (
                    <img
                      src={c.imageUrl}
                      alt={c.title}
                      className="w-16 h-12 rounded-xl object-cover bg-[#0A0A0C] border border-[#DCEBF6] dark:border-[#262A35] shrink-0"
                    />
                  ) : (
                    <div className="w-16 h-12 rounded-xl bg-[#EFF8FE] dark:bg-[#0A0A0C] border border-[#DCEBF6] dark:border-[#262A35] flex items-center justify-center text-[#FF5A00] shrink-0">
                      <Megaphone className="w-5 h-5" />
                    </div>
                  )}

                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-semibold">
                      <span className="text-[#FF5A00]">{KIND_LABELS[c.kind]}</span>
                      <span className="text-[#94A3B8]">·</span>
                      <span className="text-[#0284C7] dark:text-[#89CFF0]">
                        {SCREEN_LABELS[c.targetScreen]}
                      </span>
                      <span className="text-[#94A3B8]">·</span>
                      <span className="text-[#475569] dark:text-[#CBD5E1]">
                        {BEHAVIOR_LABELS[c.behavior]}
                      </span>
                      {c.autoHideSeconds ? (
                        <>
                          <span className="text-[#94A3B8]">·</span>
                          <span className="font-mono text-[#64748B]">
                            Oculta em {c.autoHideSeconds}s
                          </span>
                        </>
                      ) : null}
                    </div>
                    <p className="font-semibold text-sm text-[#0A0A0C] dark:text-white truncate">
                      {c.title}
                    </p>
                    <p className="text-xs text-[#64748B] dark:text-[#94A3B8] truncate">
                      {c.subtitle || (linkedEvt ? `Ligado a: ${linkedEvt.title}` : 'Sem subtítulo')}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onToggleCampaign(c.id)}
                    className={`inline-flex items-center gap-1 px-2.5 h-8 rounded-lg border text-xs font-semibold transition-colors ${
                      c.active
                        ? 'border-[#BBF7D0] dark:border-[#166534] bg-[#F0FDF4] dark:bg-[#0D2818] text-[#15803D] dark:text-[#4ADE80]'
                        : 'border-[#E2E8F0] dark:border-[#2A2E38] text-[#64748B]'
                    }`}
                  >
                    {c.active ? (
                      <>
                        <Eye className="w-3.5 h-3.5" />
                        <span>Activa</span>
                      </>
                    ) : (
                      <>
                        <EyeOff className="w-3.5 h-3.5" />
                        <span>Pausada</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditForm(c)}
                    className="inline-flex items-center gap-1 px-2.5 h-8 rounded-lg border border-[#CFE7F7] dark:border-[#2A2E38] bg-[#EFF8FE] dark:bg-[#0E1016] text-xs font-semibold text-[#0A0A0C] dark:text-[#89CFF0] hover:border-[#FF5A00]"
                  >
                    <Pencil className="w-3.5 h-3.5 text-[#FF5A00]" />
                    <span>Editar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteCampaign(c.id)}
                    aria-label={`Eliminar campanha ${c.title}`}
                    className="p-1.5 rounded-lg text-[#94A3B8] hover:text-[#DC2626] hover:bg-[#FEF2F2] dark:hover:bg-[#2A1215]"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
