import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Award,
  Building2,
  Handshake,
  MessageSquareQuote,
  Sparkles,
  Star,
} from 'lucide-react';
import type {
  PartnerCategory,
  PlatformPartner,
  PlatformTestimonial,
} from '../types';
import { sanitizeImageSource } from '../utils/media';
import { PARTNER_CATEGORY_META } from '../utils/rbac';

interface PartnersTestimonialsSectionProps {
  partners: PlatformPartner[];
  testimonials: PlatformTestimonial[];
}

const FILTER_ORDER: Array<'all' | PartnerCategory> = [
  'all',
  'partner',
  'sponsor',
  'supporter',
  'client_company',
];

function getSafeExternalHref(raw?: string): string | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

export function PartnersTestimonialsSection({
  partners,
  testimonials,
}: PartnersTestimonialsSectionProps) {
  const [activeCategory, setActiveCategory] = useState<'all' | PartnerCategory>('all');

  const activePartners = useMemo(
    () => partners.filter((p) => p.active),
    [partners]
  );
  const activeTestimonials = useMemo(
    () => testimonials.filter((t) => t.active),
    [testimonials]
  );

  const visiblePartners = useMemo(() => {
    if (activeCategory === 'all') return activePartners;
    return activePartners.filter((p) => p.category === activeCategory);
  }, [activePartners, activeCategory]);

  if (activePartners.length === 0 && activeTestimonials.length === 0) {
    return null;
  }

  return (
    <div className="space-y-12">
      {/* 1. PARTNERS, SPONSORS, SUPPORTERS & CLIENT COMPANIES */}
      {activePartners.length > 0 && (
        <section aria-label="Parceiros, patrocinadores, apoios e empresas clientes" className="space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-[#0284C7] dark:text-[#89CFF0] flex items-center gap-1.5">
                <Handshake className="w-4 h-4 text-[#FF5A00]" />
                <span>Ecossistema realiza.ao em Angola</span>
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0A0A0C] dark:text-white">
                Parceiros, Patrocinadores, Apoios & Empresas Clientes
              </h2>
              <p className="text-xs sm:text-sm text-[#64748B] dark:text-[#94A3B8] max-w-2xl">
                Organizações, marcas patrocinadoras e produtoras que confiam na realiza.ao para vender bilhetes e operar portarias digitais em escala.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {FILTER_ORDER.map((cat) => {
                const count =
                  cat === 'all'
                    ? activePartners.length
                    : activePartners.filter((p) => p.category === cat).length;
                if (cat !== 'all' && count === 0) return null;
                const active = activeCategory === cat;
                const label =
                  cat === 'all'
                    ? 'Todos'
                    : cat === 'client_company'
                      ? 'Empresas Clientes'
                      : PARTNER_CATEGORY_META[cat].plural;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setActiveCategory(cat)}
                    className={`px-3.5 h-9 rounded-full text-xs font-semibold border transition-colors ${
                      active
                        ? 'bg-[#0A0A0C] dark:bg-[#FF5A00] text-white border-transparent'
                        : 'border-[#DCEBF6] dark:border-[#242834] bg-white dark:bg-[#13161E] text-[#475569] dark:text-[#CBD5E1] hover:border-[#FF5A00]'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {visiblePartners.map((partner) => {
              const safeLogo = sanitizeImageSource(partner.logoUrl);
              const safeHref = getSafeExternalHref(partner.websiteUrl);
              const meta = PARTNER_CATEGORY_META[partner.category];
              return (
                <article
                  key={partner.id}
                  className="group rounded-2xl border border-[#E6EEF5] dark:border-[#232734] bg-white dark:bg-[#13161E] p-5 flex flex-col justify-between gap-4 hover:border-[#89CFF0] dark:hover:border-[#FF5A00]/60 transition-colors"
                >
                  <div className="flex items-start gap-4">
                    <div className="w-14 h-14 rounded-2xl border border-[#DCEBF6] dark:border-[#282D3A] bg-[#EFF8FE] dark:bg-[#0A0A0C] flex items-center justify-center overflow-hidden shrink-0">
                      {safeLogo ? (
                        <img
                          src={safeLogo}
                          alt={partner.name}
                          className="w-full h-full object-contain p-2"
                        />
                      ) : partner.category === 'sponsor' ? (
                        <Award className="w-6 h-6 text-[#FF5A00]" />
                      ) : (
                        <Building2 className="w-6 h-6 text-[#0284C7] dark:text-[#89CFF0]" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-2 text-[11px] font-bold">
                        <span className="text-[#FF5A00]">{meta.badge}</span>
                        {partner.sector && (
                          <span className="text-[#64748B] dark:text-[#94A3B8] font-medium truncate">
                            · {partner.sector}
                          </span>
                        )}
                      </div>
                      <h3 className="font-display text-base font-bold text-[#0A0A0C] dark:text-white leading-snug">
                        {partner.name}
                      </h3>
                      {partner.description && (
                        <p className="text-xs leading-relaxed text-[#475569] dark:text-[#94A3B8] line-clamp-3">
                          {partner.description}
                        </p>
                      )}
                    </div>
                  </div>

                  {safeHref && (
                    <div className="pt-2 border-t border-[#F1F5F9] dark:border-[#1E222E] flex justify-end">
                      <a
                        href={safeHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#0284C7] dark:text-[#89CFF0] hover:text-[#FF5A00]"
                      >
                        <span>Visitar site oficial</span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* 2. CLIENT & COMPANY TESTIMONIALS — HOW REALIZA.AO HELPED */}
      {activeTestimonials.length > 0 && (
        <section
          aria-label="Comentários de clientes e empresas sobre a realiza.ao"
          className="rounded-3xl border border-[#DCEBF6] dark:border-[#232734] bg-[#EFF8FE]/65 dark:bg-[#11131B] p-6 sm:p-8 space-y-6"
        >
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-[#FF5A00] flex items-center gap-1.5">
                <MessageSquareQuote className="w-4 h-4" />
                <span>Resultados comprovados</span>
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0A0A0C] dark:text-white">
                O que dizem as empresas e clientes sobre a realiza.ao
              </h2>
            </div>
            <p className="text-xs text-[#475569] dark:text-[#94A3B8] max-w-sm">
              Histórias reais de produtoras, organizadores e empresas que modernizaram a bilheteira com a nossa tecnologia.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {activeTestimonials.map((tst) => {
              const safeAvatar = sanitizeImageSource(tst.avatarUrl);
              return (
                <article
                  key={tst.id}
                  className="rounded-2xl border border-white dark:border-[#232734] bg-white dark:bg-[#161922] p-5 flex flex-col justify-between gap-4 shadow-[0_6px_24px_rgba(10,10,12,0.04)]"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-0.5" aria-label={`Avaliação ${tst.rating} de 5`}>
                        {Array.from({ length: 5 }).map((_, idx) => (
                          <Star
                            key={idx}
                            className={`w-3.5 h-3.5 ${
                              idx < tst.rating
                                ? 'text-[#FF5A00] fill-[#FF5A00]'
                                : 'text-[#CBD5E1] dark:text-[#334155]'
                            }`}
                          />
                        ))}
                      </div>
                      {tst.impactHighlight && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0284C7] dark:text-[#89CFF0]">
                          <Sparkles className="w-3 h-3 text-[#FF5A00]" />
                          <span>{tst.impactHighlight}</span>
                        </span>
                      )}
                    </div>

                    <p className="text-sm leading-relaxed text-[#1E293B] dark:text-[#E2E8F0]">
                      “{tst.quote}”
                    </p>
                  </div>

                  <div className="pt-3 border-t border-[#F1F5F9] dark:border-[#232734] flex items-center gap-3">
                    {safeAvatar ? (
                      <img
                        src={safeAvatar}
                        alt={tst.authorName}
                        className="w-10 h-10 rounded-full object-cover border border-[#DCEBF6] dark:border-[#2A2E38] shrink-0"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-full bg-[#0A0A0C] dark:bg-[#FF5A00] text-white flex items-center justify-center text-xs font-bold shrink-0">
                        {tst.authorName
                          .split(' ')
                          .slice(0, 2)
                          .map((part) => part[0])
                          .join('')
                          .toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#0A0A0C] dark:text-white truncate">
                        {tst.authorName}
                      </p>
                      <p className="text-xs text-[#64748B] dark:text-[#94A3B8] truncate">
                        {tst.authorRole} · {tst.companyName}
                      </p>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
