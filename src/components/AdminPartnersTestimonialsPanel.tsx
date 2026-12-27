import { useState } from 'react';
import {
  Building2,
  Eye,
  EyeOff,
  Globe,
  Handshake,
  ImagePlus,
  MessageSquareQuote,
  Pencil,
  Plus,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import type {
  PartnerCategory,
  PlatformPartner,
  PlatformTestimonial,
} from '../types';
import { readImageFileAsDataUrl, sanitizeImageSource } from '../utils/media';
import { PARTNER_CATEGORY_META } from '../utils/rbac';

interface AdminPartnersTestimonialsPanelProps {
  adminToken: string;
  partners: PlatformPartner[];
  testimonials: PlatformTestimonial[];
  onRefresh: () => void;
  onShowcaseChanged: () => void;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}

const PARTNER_CATEGORIES: PartnerCategory[] = [
  'partner',
  'sponsor',
  'supporter',
  'client_company',
];

export function AdminPartnersTestimonialsPanel({
  adminToken,
  partners,
  testimonials,
  onRefresh,
  onShowcaseChanged,
  onNotice,
  onError,
}: AdminPartnersTestimonialsPanelProps) {
  const [subTab, setSubTab] = useState<'partners' | 'testimonials'>('partners');
  const [categoryFilter, setCategoryFilter] = useState<'all' | PartnerCategory>('all');
  const [busy, setBusy] = useState(false);

  // Partner form state
  const [partnerFormOpen, setPartnerFormOpen] = useState(false);
  const [editingPartnerId, setEditingPartnerId] = useState<string | null>(null);
  const [pName, setPName] = useState('');
  const [pCategory, setPCategory] = useState<PartnerCategory>('partner');
  const [pSector, setPSector] = useState('');
  const [pDescription, setPDescription] = useState('');
  const [pWebsite, setPWebsite] = useState('');
  const [pLogo, setPLogo] = useState('');
  const [pFeatured, setPFeatured] = useState(true);

  // Testimonial form state
  const [testimonialFormOpen, setTestimonialFormOpen] = useState(false);
  const [editingTestimonialId, setEditingTestimonialId] = useState<string | null>(null);
  const [tAuthorName, setTAuthorName] = useState('');
  const [tAuthorRole, setTAuthorRole] = useState('');
  const [tCompanyName, setTCompanyName] = useState('');
  const [tQuote, setTQuote] = useState('');
  const [tImpact, setTImpact] = useState('');
  const [tRating, setTRating] = useState(5);
  const [tAvatar, setTAvatar] = useState('');
  const [tFeatured, setTFeatured] = useState(true);

  const resetPartnerForm = () => {
    setEditingPartnerId(null);
    setPName('');
    setPCategory('partner');
    setPSector('');
    setPDescription('');
    setPWebsite('');
    setPLogo('');
    setPFeatured(true);
    setPartnerFormOpen(false);
  };

  const openEditPartner = (partner: PlatformPartner) => {
    setEditingPartnerId(partner.id);
    setPName(partner.name);
    setPCategory(partner.category);
    setPSector(partner.sector || '');
    setPDescription(partner.description || '');
    setPWebsite(partner.websiteUrl || '');
    setPLogo(partner.logoUrl || '');
    setPFeatured(partner.featured);
    setPartnerFormOpen(true);
  };

  const resetTestimonialForm = () => {
    setEditingTestimonialId(null);
    setTAuthorName('');
    setTAuthorRole('');
    setTCompanyName('');
    setTQuote('');
    setTImpact('');
    setTRating(5);
    setTAvatar('');
    setTFeatured(true);
    setTestimonialFormOpen(false);
  };

  const openEditTestimonial = (tst: PlatformTestimonial) => {
    setEditingTestimonialId(tst.id);
    setTAuthorName(tst.authorName);
    setTAuthorRole(tst.authorRole);
    setTCompanyName(tst.companyName);
    setTQuote(tst.quote);
    setTImpact(tst.impactHighlight || '');
    setTRating(tst.rating);
    setTAvatar(tst.avatarUrl || '');
    setTFeatured(tst.featured);
    setTestimonialFormOpen(true);
  };

  const handleUploadLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const res = await readImageFileAsDataUrl(file, 1.2);
    if (!res.ok) {
      onError(res.error);
      return;
    }
    setPLogo(res.dataUrl);
  };

  const handleUploadAvatar = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const res = await readImageFileAsDataUrl(file, 1.2);
    if (!res.ok) {
      onError(res.error);
      return;
    }
    setTAvatar(res.dataUrl);
  };

  const handleSubmitPartner = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const endpoint = editingPartnerId
        ? `/api/admin/partners/${encodeURIComponent(editingPartnerId)}`
        : '/api/admin/partners';
      const method = editingPartnerId ? 'PATCH' : 'POST';

      const res = await fetch(endpoint, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          name: pName.trim(),
          category: pCategory,
          sector: pSector.trim(),
          description: pDescription.trim(),
          websiteUrl: pWebsite.trim() || null,
          logoUrl: pLogo || null,
          featured: pFeatured,
          active: true,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        onError(data.error || 'Erro ao guardar parceiro.');
        return;
      }
      resetPartnerForm();
      onNotice(
        editingPartnerId
          ? 'Parceiro/empresa actualizado na vitrine pública.'
          : 'Novo parceiro/empresa publicado na vitrine realiza.ao.'
      );
      onRefresh();
      onShowcaseChanged();
    } catch {
      onError('Falha de ligação ao guardar parceiro.');
    } finally {
      setBusy(false);
    }
  };

  const handleTogglePartnerField = async (
    partner: PlatformPartner,
    patch: { active?: boolean; featured?: boolean }
  ) => {
    try {
      const res = await fetch(`/api/admin/partners/${encodeURIComponent(partner.id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify(patch),
      });
      if (res.ok) {
        onNotice('Visibilidade actualizada.');
        onRefresh();
        onShowcaseChanged();
      }
    } catch {
      onError('Erro ao actualizar parceiro.');
    }
  };

  const handleDeletePartner = async (id: string) => {
    try {
      const res = await fetch(`/api/admin/partners/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (res.ok) {
        onNotice('Registo removido da vitrine.');
        onRefresh();
        onShowcaseChanged();
      }
    } catch {
      onError('Erro ao remover parceiro.');
    }
  };

  const handleSubmitTestimonial = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const endpoint = editingTestimonialId
        ? `/api/admin/testimonials/${encodeURIComponent(editingTestimonialId)}`
        : '/api/admin/testimonials';
      const method = editingTestimonialId ? 'PATCH' : 'POST';

      const res = await fetch(endpoint, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          authorName: tAuthorName.trim(),
          authorRole: tAuthorRole.trim(),
          companyName: tCompanyName.trim(),
          quote: tQuote.trim(),
          impactHighlight: tImpact.trim() || null,
          rating: tRating,
          avatarUrl: tAvatar || null,
          featured: tFeatured,
          active: true,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        onError(data.error || 'Erro ao guardar depoimento.');
        return;
      }
      resetTestimonialForm();
      onNotice(
        editingTestimonialId
          ? 'Comentário actualizado com sucesso.'
          : 'Novo comentário publicado na página inicial.'
      );
      onRefresh();
      onShowcaseChanged();
    } catch {
      onError('Falha de ligação ao guardar comentário.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleTestimonial = async (
    tst: PlatformTestimonial,
    patch: { active?: boolean; featured?: boolean }
  ) => {
    try {
      const res = await fetch(`/api/admin/testimonials/${encodeURIComponent(tst.id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify(patch),
      });
      if (res.ok) {
        onNotice('Comentário actualizado.');
        onRefresh();
        onShowcaseChanged();
      }
    } catch {
      onError('Erro ao actualizar comentário.');
    }
  };

  const handleDeleteTestimonial = async (id: string) => {
    try {
      const res = await fetch(`/api/admin/testimonials/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (res.ok) {
        onNotice('Comentário removido.');
        onRefresh();
        onShowcaseChanged();
      }
    } catch {
      onError('Erro ao remover comentário.');
    }
  };

  const filteredPartners =
    categoryFilter === 'all'
      ? partners
      : partners.filter((p) => p.category === categoryFilter);

  const inputCls =
    'w-full px-3.5 h-10 rounded-xl border border-[#DCEBF6] dark:border-[#282D3A] bg-[#F7FBFE] dark:bg-[#0A0A0C] text-sm text-[#0A0A0C] dark:text-white focus:outline-none focus:bg-white dark:focus:bg-[#11131B] focus:border-[#FF5A00]';

  return (
    <div className="space-y-5">
      {/* Header & Sub-tab Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-[#0A0A0C] dark:text-white">
            Parceiros, Patrocinadores, Empresas & Comentários
          </h2>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
            Gira as marcas parceiras, apoios institucionais, empresas que usam a realiza.ao e histórias reais exibidas na página inicial.
          </p>
        </div>

        <div className="inline-flex items-center p-1 rounded-xl bg-[#F1F5F9] dark:bg-[#13161E] border border-[#E2E8F0] dark:border-[#232734] shrink-0">
          <button
            type="button"
            onClick={() => setSubTab('partners')}
            className={`inline-flex items-center gap-1.5 px-3.5 h-8 rounded-lg text-xs font-semibold transition-colors ${
              subTab === 'partners'
                ? 'bg-[#FF5A00] text-white'
                : 'text-[#64748B] dark:text-[#94A3B8]'
            }`}
          >
            <Handshake className="w-3.5 h-3.5" />
            <span>Marcas & Empresas ({partners.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('testimonials')}
            className={`inline-flex items-center gap-1.5 px-3.5 h-8 rounded-lg text-xs font-semibold transition-colors ${
              subTab === 'testimonials'
                ? 'bg-[#FF5A00] text-white'
                : 'text-[#64748B] dark:text-[#94A3B8]'
            }`}
          >
            <MessageSquareQuote className="w-3.5 h-3.5" />
            <span>Comentários ({testimonials.length})</span>
          </button>
        </div>
      </div>

      {/* TAB 1: PARTNERS, SPONSORS, SUPPORTERS & CLIENT COMPANIES */}
      {subTab === 'partners' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setCategoryFilter('all')}
                className={`px-3 h-8 rounded-lg text-xs font-semibold border transition-colors ${
                  categoryFilter === 'all'
                    ? 'bg-[#0A0A0C] dark:bg-[#89CFF0] text-white dark:text-[#0A0A0C] border-transparent'
                    : 'border-[#E2E8F0] dark:border-[#2A2E38] text-[#475569] dark:text-[#CBD5E1]'
                }`}
              >
                Todos ({partners.length})
              </button>
              {PARTNER_CATEGORIES.map((cat) => {
                const count = partners.filter((p) => p.category === cat).length;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(cat)}
                    className={`px-3 h-8 rounded-lg text-xs font-semibold border transition-colors ${
                      categoryFilter === cat
                        ? 'bg-[#0A0A0C] dark:bg-[#89CFF0] text-white dark:text-[#0A0A0C] border-transparent'
                        : 'border-[#E2E8F0] dark:border-[#2A2E38] text-[#475569] dark:text-[#CBD5E1]'
                    }`}
                  >
                    {PARTNER_CATEGORY_META[cat].plural} ({count})
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => {
                if (partnerFormOpen) {
                  resetPartnerForm();
                } else {
                  setPartnerFormOpen(true);
                }
              }}
              className="inline-flex items-center gap-1.5 px-4 h-9 rounded-xl bg-[#FF5A00] hover:bg-[#E04E00] text-white text-xs font-bold whitespace-nowrap"
            >
              {partnerFormOpen ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              <span>{partnerFormOpen ? 'Fechar formulário' : 'Adicionar Marca / Empresa'}</span>
            </button>
          </div>

          {partnerFormOpen && (
            <form
              onSubmit={handleSubmitPartner}
              className="rounded-2xl border border-[#DCEBF6] dark:border-[#232734] bg-white dark:bg-[#13161E] p-5 space-y-4"
            >
              <h3 className="font-display text-sm font-bold text-[#0A0A0C] dark:text-white">
                {editingPartnerId
                  ? 'Editar parceiro / empresa'
                  : 'Registar Parceiro, Patrocinador, Apoio ou Empresa Cliente'}
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
                    Nome da empresa / instituição
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={100}
                    value={pName}
                    onChange={(e) => setPName(e.target.value)}
                    placeholder="Ex.: Unitel, Baía Live Produções, BAI..."
                    className={inputCls}
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
                    Classificação na vitrine
                  </label>
                  <select
                    value={pCategory}
                    onChange={(e) => setPCategory(e.target.value as PartnerCategory)}
                    className={inputCls}
                  >
                    {PARTNER_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {PARTNER_CATEGORY_META[cat].label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
                    Sector / área de actuação
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={pSector}
                    onChange={(e) => setPSector(e.target.value)}
                    placeholder="Ex.: Telecomunicações, Festivais, Banca, Cultura"
                    className={inputCls}
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
                    Website oficial (opcional, https://)
                  </label>
                  <input
                    type="url"
                    maxLength={260}
                    value={pWebsite}
                    onChange={(e) => setPWebsite(e.target.value)}
                    placeholder="https://empresa.ao"
                    className={inputCls}
                  />
                </div>

                <div className="sm:col-span-2 space-y-1">
                  <label className="text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
                    Resumo da parceria ou uso da realiza.ao
                  </label>
                  <textarea
                    rows={2}
                    maxLength={260}
                    value={pDescription}
                    onChange={(e) => setPDescription(e.target.value)}
                    placeholder="Descreva o apoio, patrocínio ou resultados obtidos com a bilheteira digital..."
                    className="w-full p-3 rounded-xl border border-[#DCEBF6] dark:border-[#282D3A] bg-[#F7FBFE] dark:bg-[#0A0A0C] text-sm text-[#0A0A0C] dark:text-white focus:outline-none focus:border-[#FF5A00]"
                  />
                </div>

                <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex items-center gap-3">
                    <label className="inline-flex items-center gap-2 px-3.5 h-9 rounded-xl border border-dashed border-[#89CFF0] bg-[#EFF8FE] dark:bg-[#0A0A0C] text-xs font-semibold text-[#0A0A0C] dark:text-[#89CFF0] cursor-pointer">
                      <ImagePlus className="w-4 h-4 text-[#FF5A00]" />
                      <span>{pLogo ? 'Trocar logótipo' : 'Carregar logótipo'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleUploadLogo}
                        className="sr-only"
                      />
                    </label>
                    {sanitizeImageSource(pLogo) && (
                      <div className="flex items-center gap-2">
                        <img
                          src={sanitizeImageSource(pLogo)}
                          alt="Pré-visualização do logótipo"
                          className="h-9 w-16 object-contain rounded-lg border border-[#E2E8F0] dark:border-[#2A2E38] bg-white p-1"
                        />
                        <button
                          type="button"
                          onClick={() => setPLogo('')}
                          className="text-xs font-semibold text-[#DC2626] hover:underline"
                        >
                          Remover
                        </button>
                      </div>
                    )}
                  </div>

                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#334155] dark:text-[#CBD5E1] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={pFeatured}
                      onChange={(e) => setPFeatured(e.target.checked)}
                      className="accent-[#FF5A00] w-4 h-4"
                    />
                    <span>Destacar no topo da secção</span>
                  </label>
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={resetPartnerForm}
                  className="px-4 h-9 rounded-xl border border-[#E2E8F0] dark:border-[#2A2E38] text-xs font-semibold text-[#475569] dark:text-[#CBD5E1]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-5 h-9 rounded-xl bg-[#FF5A00] hover:bg-[#E04E00] disabled:opacity-60 text-white text-xs font-bold"
                >
                  {busy
                    ? 'A guardar...'
                    : editingPartnerId
                      ? 'Guardar alterações'
                      : 'Publicar na loja'}
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {filteredPartners.map((partner) => {
              const safeLogo = sanitizeImageSource(partner.logoUrl);
              return (
                <div
                  key={partner.id}
                  className={`rounded-2xl border p-4 bg-white dark:bg-[#13161E] flex flex-col justify-between gap-3 ${
                    partner.active
                      ? 'border-[#E8EDF2] dark:border-[#232734]'
                      : 'border-dashed border-[#CBD5E1] dark:border-[#2A2E38] opacity-65'
                  }`}
                >
                  <div className="flex items-start gap-3.5">
                    <div className="w-14 h-14 rounded-xl border border-[#E2EAF0] dark:border-[#2A2E38] bg-[#F8FAFC] dark:bg-[#0A0A0C] flex items-center justify-center overflow-hidden shrink-0">
                      {safeLogo ? (
                        <img
                          src={safeLogo}
                          alt={partner.name}
                          className="w-full h-full object-contain p-1.5"
                        />
                      ) : (
                        <Building2 className="w-6 h-6 text-[#FF5A00]" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-bold text-[#0284C7] dark:text-[#89CFF0]">
                          {PARTNER_CATEGORY_META[partner.category].badge}
                        </span>
                        {partner.sector && (
                          <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                            · {partner.sector}
                          </span>
                        )}
                      </div>
                      <h4 className="font-display text-sm font-bold text-[#0A0A0C] dark:text-white truncate">
                        {partner.name}
                      </h4>
                      {partner.description && (
                        <p className="text-xs text-[#475569] dark:text-[#94A3B8] line-clamp-2">
                          {partner.description}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="pt-2.5 border-t border-[#F1F5F9] dark:border-[#232734] flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 text-[#64748B] dark:text-[#94A3B8]">
                      {partner.websiteUrl && (
                        <a
                          href={partner.websiteUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[#0284C7] dark:text-[#89CFF0] hover:underline"
                        >
                          <Globe className="w-3.5 h-3.5" />
                          <span>Site</span>
                        </a>
                      )}
                      <span>{partner.active ? 'Visível' : 'Oculto'}</span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditPartner(partner)}
                        className="p-1.5 rounded-lg border border-[#E2E8F0] dark:border-[#2A2E38] text-[#475569] dark:text-[#CBD5E1] hover:border-[#FF5A00] hover:text-[#FF5A00]"
                        title="Editar"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleTogglePartnerField(partner, { featured: !partner.featured })
                        }
                        className={`p-1.5 rounded-lg border ${
                          partner.featured
                            ? 'border-[#FF5A00] text-[#FF5A00] bg-[#FF5A00]/10'
                            : 'border-[#E2E8F0] dark:border-[#2A2E38] text-[#94A3B8]'
                        }`}
                        title={partner.featured ? 'Remover destaque' : 'Destacar'}
                      >
                        <Star className={`w-3.5 h-3.5 ${partner.featured ? 'fill-current' : ''}`} />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleTogglePartnerField(partner, { active: !partner.active })
                        }
                        className="p-1.5 rounded-lg border border-[#E2E8F0] dark:border-[#2A2E38] text-[#475569] dark:text-[#CBD5E1] hover:border-[#89CFF0]"
                        title={partner.active ? 'Ocultar da loja' : 'Mostrar na loja'}
                      >
                        {partner.active ? (
                          <Eye className="w-3.5 h-3.5 text-[#16A34A]" />
                        ) : (
                          <EyeOff className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeletePartner(partner.id)}
                        className="p-1.5 rounded-lg text-[#94A3B8] hover:text-[#DC2626]"
                        title="Eliminar"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: TESTIMONIALS / COMMENTS ON HOW REALIZA.AO HELPED */}
      {subTab === 'testimonials' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
              Adicione comentários reais de clientes, produtores e empresas explicando como a realiza.ao impulsionou os seus eventos.
            </p>
            <button
              type="button"
              onClick={() => {
                if (testimonialFormOpen) {
                  resetTestimonialForm();
                } else {
                  setTestimonialFormOpen(true);
                }
              }}
              className="inline-flex items-center gap-1.5 px-4 h-9 rounded-xl bg-[#FF5A00] hover:bg-[#E04E00] text-white text-xs font-bold whitespace-nowrap shrink-0"
            >
              {testimonialFormOpen ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              <span>{testimonialFormOpen ? 'Fechar formulário' : 'Adicionar Comentário'}</span>
            </button>
          </div>

          {testimonialFormOpen && (
            <form
              onSubmit={handleSubmitTestimonial}
              className="rounded-2xl border border-[#DCEBF6] dark:border-[#232734] bg-white dark:bg-[#13161E] p-5 space-y-4"
            >
              <h3 className="font-display text-sm font-bold text-[#0A0A0C] dark:text-white">
                {editingTestimonialId
                  ? 'Editar comentário / depoimento'
                  : 'Publicar Novo Comentário sobre a realiza.ao'}
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
                    Nome do cliente / representante
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={90}
                    value={tAuthorName}
                    onChange={(e) => setTAuthorName(e.target.value)}
                    placeholder="Ex.: Ana Paula Ferreira"
                    className={inputCls}
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
                    Cargo / função
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={90}
                    value={tAuthorRole}
                    onChange={(e) => setTAuthorRole(e.target.value)}
                    placeholder="Ex.: Directora de Eventos"
                    className={inputCls}
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
                    Empresa / Organização
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={100}
                    value={tCompanyName}
                    onChange={(e) => setTCompanyName(e.target.value)}
                    placeholder="Ex.: Kilamba Live Produções"
                    className={inputCls}
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
                    Resultado / destaque de impacto (opcional)
                  </label>
                  <input
                    type="text"
                    maxLength={60}
                    value={tImpact}
                    onChange={(e) => setTImpact(e.target.value)}
                    placeholder="Ex.: +80% vendas em 24h · 0 filas"
                    className={inputCls}
                  />
                </div>

                <div className="sm:col-span-2 space-y-1">
                  <label className="text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
                    Comentário sobre o sistema e como ajudou
                  </label>
                  <textarea
                    rows={3}
                    required
                    minLength={12}
                    maxLength={500}
                    value={tQuote}
                    onChange={(e) => setTQuote(e.target.value)}
                    placeholder="Conte como a realiza.ao ajudou na venda de bilhetes, controlo na portaria ou recebimento via Multicaixa Express..."
                    className="w-full p-3 rounded-xl border border-[#DCEBF6] dark:border-[#282D3A] bg-[#F7FBFE] dark:bg-[#0A0A0C] text-sm text-[#0A0A0C] dark:text-white focus:outline-none focus:border-[#FF5A00]"
                  />
                </div>

                <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-4">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
                      <span>Avaliação:</span>
                      {[1, 2, 3, 4, 5].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setTRating(n)}
                          aria-label={`${n} estrelas`}
                          className="p-0.5"
                        >
                          <Star
                            className={`w-4 h-4 ${
                              n <= tRating
                                ? 'text-[#FF5A00] fill-[#FF5A00]'
                                : 'text-[#CBD5E1] dark:text-[#334155]'
                            }`}
                          />
                        </button>
                      ))}
                    </div>

                    <label className="inline-flex items-center gap-2 px-3 h-8 rounded-xl border border-dashed border-[#89CFF0] bg-[#EFF8FE] dark:bg-[#0A0A0C] text-xs font-semibold text-[#0A0A0C] dark:text-[#89CFF0] cursor-pointer">
                      <ImagePlus className="w-3.5 h-3.5 text-[#FF5A00]" />
                      <span>{tAvatar ? 'Trocar foto' : 'Foto (opcional)'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleUploadAvatar}
                        className="sr-only"
                      />
                    </label>
                    {sanitizeImageSource(tAvatar) && (
                      <button
                        type="button"
                        onClick={() => setTAvatar('')}
                        className="text-xs font-semibold text-[#DC2626] hover:underline"
                      >
                        Remover foto
                      </button>
                    )}
                  </div>

                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#334155] dark:text-[#CBD5E1] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={tFeatured}
                      onChange={(e) => setTFeatured(e.target.checked)}
                      className="accent-[#FF5A00] w-4 h-4"
                    />
                    <span>Destacar na página inicial</span>
                  </label>
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={resetTestimonialForm}
                  className="px-4 h-9 rounded-xl border border-[#E2E8F0] dark:border-[#2A2E38] text-xs font-semibold text-[#475569] dark:text-[#CBD5E1]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-5 h-9 rounded-xl bg-[#FF5A00] hover:bg-[#E04E00] disabled:opacity-60 text-white text-xs font-bold"
                >
                  {busy
                    ? 'A guardar...'
                    : editingTestimonialId
                      ? 'Guardar alterações'
                      : 'Publicar comentário'}
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {testimonials.map((tst) => {
              const safeAvatar = sanitizeImageSource(tst.avatarUrl);
              return (
                <div
                  key={tst.id}
                  className={`rounded-2xl border p-4 bg-white dark:bg-[#13161E] flex flex-col justify-between gap-3 ${
                    tst.active
                      ? 'border-[#E8EDF2] dark:border-[#232734]'
                      : 'border-dashed border-[#CBD5E1] dark:border-[#2A2E38] opacity-65'
                  }`}
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-0.5">
                        {Array.from({ length: 5 }).map((_, i) => (
                          <Star
                            key={i}
                            className={`w-3.5 h-3.5 ${
                              i < tst.rating
                                ? 'text-[#FF5A00] fill-[#FF5A00]'
                                : 'text-[#CBD5E1] dark:text-[#334155]'
                            }`}
                          />
                        ))}
                      </div>
                      {tst.impactHighlight && (
                        <span className="text-[11px] font-bold text-[#0284C7] dark:text-[#89CFF0]">
                          {tst.impactHighlight}
                        </span>
                      )}
                    </div>

                    <p className="text-xs leading-relaxed text-[#334155] dark:text-[#CBD5E1]">
                      “{tst.quote}”
                    </p>

                    <div className="flex items-center gap-2.5 pt-1">
                      {safeAvatar ? (
                        <img
                          src={safeAvatar}
                          alt={tst.authorName}
                          className="w-8 h-8 rounded-full object-cover border border-[#E2E8F0] dark:border-[#2A2E38]"
                        />
                      ) : (
                        <div className="w-8 h-8 rounded-full bg-[#EFF8FE] dark:bg-[#1A1F2B] text-[#0284C7] dark:text-[#89CFF0] flex items-center justify-center text-xs font-bold">
                          {tst.authorName.slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#0A0A0C] dark:text-white truncate">
                          {tst.authorName}
                        </p>
                        <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] truncate">
                          {tst.authorRole} · {tst.companyName}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="pt-2.5 border-t border-[#F1F5F9] dark:border-[#232734] flex items-center justify-between text-xs">
                    <span className="text-[#64748B] dark:text-[#94A3B8]">
                      {tst.active ? 'Visível na loja' : 'Oculto'}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditTestimonial(tst)}
                        className="p-1.5 rounded-lg border border-[#E2E8F0] dark:border-[#2A2E38] text-[#475569] dark:text-[#CBD5E1] hover:border-[#FF5A00] hover:text-[#FF5A00]"
                        title="Editar"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleToggleTestimonial(tst, { active: !tst.active })
                        }
                        className="p-1.5 rounded-lg border border-[#E2E8F0] dark:border-[#2A2E38] text-[#475569] dark:text-[#CBD5E1]"
                        title={tst.active ? 'Ocultar' : 'Mostrar'}
                      >
                        {tst.active ? (
                          <Eye className="w-3.5 h-3.5 text-[#16A34A]" />
                        ) : (
                          <EyeOff className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteTestimonial(tst.id)}
                        className="p-1.5 rounded-lg text-[#94A3B8] hover:text-[#DC2626]"
                        title="Eliminar"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
