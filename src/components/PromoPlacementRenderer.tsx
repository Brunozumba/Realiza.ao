import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Expand,
  Megaphone,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  PromoAccentTone,
  PromoBehavior,
  PromoCampaign,
  PromoTargetScreen,
  TicketEvent,
} from '../types';
import { sanitizeImageSource } from '../utils/media';

interface PromoPlacementRendererProps {
  campaigns: PromoCampaign[];
  screen: Exclude<PromoTargetScreen, 'all'>;
  events: TicketEvent[];
  onSelectEvent: (event: TicketEvent) => void;
}

function getSafeHref(url?: string): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return null;
}

function getToneClasses(tone: PromoAccentTone): {
  surface: string;
  accent: string;
  button: string;
  muted: string;
} {
  if (tone === 'orange') {
    return {
      surface:
        'bg-gradient-to-r from-[#FF5A00] via-[#E85200] to-[#13161E] text-white border-[#FF5A00]/40',
      accent: 'text-[#FFE2D1]',
      button: 'bg-white text-[#0A0A0C] hover:bg-[#EFF8FE]',
      muted: 'text-white/85',
    };
  }
  if (tone === 'blue') {
    return {
      surface:
        'bg-gradient-to-r from-[#EFF8FE] via-[#E1F3FD] to-[#FFFFFF] dark:from-[#0F1B26] dark:via-[#121F2D] dark:to-[#13161E] text-[#0A0A0C] dark:text-white border-[#89CFF0]/60 dark:border-[#89CFF0]/30',
      accent: 'text-[#0284C7] dark:text-[#89CFF0]',
      button: 'bg-[#FF5A00] text-white hover:bg-[#E04E00]',
      muted: 'text-[#475569] dark:text-[#CBD5E1]',
    };
  }
  return {
    surface:
      'bg-gradient-to-r from-[#0A0A0C] via-[#13161E] to-[#1A1F2B] text-white border-white/15',
    accent: 'text-[#89CFF0]',
    button: 'bg-[#FF5A00] text-white hover:bg-[#E04E00]',
    muted: 'text-white/75',
  };
}

function getBehaviorWrapperClass(behavior: PromoBehavior): string {
  switch (behavior) {
    case 'slide':
      return 'animate-promo-slide-in';
    case 'stretch':
      return 'animate-promo-stretch-in transition-all duration-500 ease-out hover:scale-[1.018] hover:shadow-[0_16px_40px_rgba(255,90,0,0.16)]';
    case 'float':
      return 'animate-promo-float';
    case 'fade':
      return 'animate-promo-fade-pulse transition-opacity duration-500';
    case 'zoom':
      return 'animate-promo-slide-in';
    case 'sticky_bar':
      return 'sticky top-14 z-30 shadow-md';
    default:
      return '';
  }
}

export function PromoPlacementRenderer({
  campaigns,
  screen,
  events,
  onSelectEvent,
}: PromoPlacementRendererProps) {
  const [dismissedIds, setDismissedIds] = useState<string[]>([]);
  const [bannerIndex, setBannerIndex] = useState(0);
  const [bannerPaused, setBannerPaused] = useState(false);
  const [stretchedIds, setStretchedIds] = useState<Record<string, boolean>>({});
  const [lightbox, setLightbox] = useState<{ src: string; title: string } | null>(null);

  const matching = useMemo(
    () =>
      campaigns.filter(
        (c) =>
          c.active &&
          !dismissedIds.includes(c.id) &&
          (c.targetScreen === 'all' || c.targetScreen === screen)
      ),
    [campaigns, dismissedIds, screen]
  );

  const tickers = useMemo(
    () => matching.filter((c) => c.kind === 'ticker' || c.behavior === 'sticky_bar'),
    [matching]
  );
  const banners = useMemo(
    () =>
      matching.filter(
        (c) =>
          (c.kind === 'banner' || c.kind === 'cta_bar') &&
          c.behavior !== 'sticky_bar'
      ),
    [matching]
  );
  const flyers = useMemo(
    () => matching.filter((c) => c.kind === 'flyer' || c.kind === 'ad_spotlight'),
    [matching]
  );
  const floatingCards = useMemo(
    () => matching.filter((c) => c.kind === 'floating_card'),
    [matching]
  );
  const activePopup = useMemo(
    () => matching.find((c) => c.kind === 'popup') || null,
    [matching]
  );

  // Track unique impressions per session for displayed campaigns
  useEffect(() => {
    for (const c of matching) {
      const storageKey = `realiza_imp_${c.id}`;
      try {
        if (window.sessionStorage.getItem(storageKey)) continue;
        window.sessionStorage.setItem(storageKey, '1');
      } catch {
        // proceed silently if sessionStorage unavailable
      }
      fetch(`/api/campaigns/${encodeURIComponent(c.id)}/track`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ event: 'impression' }),
      }).catch(() => {});
    }
  }, [matching]);

  // Auto-disappear timer for campaigns configured with autoHideSeconds > 0
  useEffect(() => {
    const timers: number[] = [];
    for (const c of matching) {
      if (c.autoHideSeconds && c.autoHideSeconds > 0) {
        const ms = c.autoHideSeconds * 1000;
        const id = window.setTimeout(() => {
          setDismissedIds((prev) => (prev.includes(c.id) ? prev : [...prev, c.id]));
        }, ms);
        timers.push(id);
      }
    }
    return () => {
      for (const id of timers) window.clearTimeout(id);
    };
  }, [matching]);

  // Automatic horizontal sliding carousel when multiple banners exist on this screen
  const safeBannerIdx = banners.length > 0 ? bannerIndex % banners.length : 0;
  useEffect(() => {
    if (bannerPaused || banners.length <= 1) return;
    const interval = window.setInterval(() => {
      setBannerIndex((prev) => (prev + 1) % banners.length);
    }, 5200);
    return () => window.clearInterval(interval);
  }, [bannerPaused, banners.length]);

  const dismiss = (id: string) => {
    setDismissedIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
  };

  const handleAction = (campaign: PromoCampaign) => {
    fetch(`/api/campaigns/${encodeURIComponent(campaign.id)}/track`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event: 'click' }),
    }).catch(() => {});

    if (campaign.targetEventId) {
      const target = events.find((e) => e.id === campaign.targetEventId);
      if (target) {
        if (campaign.kind === 'popup') dismiss(campaign.id);
        onSelectEvent(target);
        return;
      }
    }
    const safeUrl = getSafeHref(campaign.externalUrl);
    if (safeUrl) {
      const a = document.createElement('a');
      a.href = safeUrl;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.click();
    }
  };

  if (matching.length === 0 && !lightbox) return null;

  return (
    <>
      {/* 1. TICKER / STICKY BAR PLACEMENT */}
      {tickers.map((item) => {
        const tone = getToneClasses(item.accentTone);
        const isMarquee = item.behavior === 'slide' || item.kind === 'ticker';
        return (
          <div
            key={item.id}
            className={`w-full border-b ${tone.surface} ${
              item.behavior === 'sticky_bar' ? 'sticky top-14 z-30 shadow-sm' : ''
            } ${item.behavior === 'fade' ? 'animate-promo-fade-pulse' : ''}`}
          >
            <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 h-10 flex items-center justify-between gap-4 overflow-hidden">
              <div className="flex-1 min-w-0 overflow-hidden">
                {isMarquee ? (
                  <div className="flex w-max items-center gap-10 animate-promo-marquee hover:[animation-play-state:paused]">
                    {[0, 1].map((dup) => (
                      <div key={dup} className="flex items-center gap-3 text-xs font-semibold whitespace-nowrap">
                        <Megaphone className="w-3.5 h-3.5 shrink-0" />
                        <span>{item.title}</span>
                        {item.subtitle && (
                          <span className={`font-normal ${tone.muted}`}>
                            · {item.subtitle}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs font-semibold truncate flex items-center gap-2">
                    <Sparkles className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{item.title}</span>
                    {item.subtitle && (
                      <span className={`hidden sm:inline font-normal truncate ${tone.muted}`}>
                        — {item.subtitle}
                      </span>
                    )}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                {(item.targetEventId || getSafeHref(item.externalUrl)) && (
                  <button
                    type="button"
                    onClick={() => handleAction(item)}
                    className={`px-3 h-7 rounded-full text-[11px] font-bold whitespace-nowrap transition-colors ${tone.button}`}
                  >
                    {item.ctaLabel || 'Ver agora'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => dismiss(item.id)}
                  aria-label="Fechar aviso"
                  className="p-1 rounded-full hover:bg-black/15 transition-colors"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        );
      })}

      {/* 2. BANNERS (AUTOMATIC HORIZONTAL SLIDING TRACK WHEN >1 OR SLIDE BEHAVIOR) */}
      {banners.length > 0 && (
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 pt-4">
          <div
            onMouseEnter={() => setBannerPaused(true)}
            onMouseLeave={() => setBannerPaused(false)}
            className="relative overflow-hidden rounded-2xl"
          >
            <div
              style={{ transform: `translate3d(-${safeBannerIdx * 100}%, 0, 0)` }}
              className="flex w-full transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform"
            >
              {banners.map((banner) => {
                const tone = getToneClasses(banner.accentTone);
                const safeImg = sanitizeImageSource(banner.imageUrl);
                const isExpanded = Boolean(stretchedIds[banner.id]);
                const isStretch = banner.behavior === 'stretch';

                return (
                  <div key={banner.id} className="w-full min-w-full basis-full shrink-0 overflow-hidden">
                    <div
                      className={`relative rounded-2xl border overflow-hidden ${tone.surface} ${getBehaviorWrapperClass(banner.behavior)} ${
                        isStretch && isExpanded ? 'py-7 sm:py-8' : 'py-4 sm:py-5'
                      } px-5 sm:px-7 transition-all duration-500`}
                    >
                      <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
                        <div className="flex items-center gap-4 min-w-0 flex-1">
                          {safeImg && (
                            <button
                              type="button"
                              onClick={() =>
                                setLightbox({ src: safeImg, title: banner.title })
                              }
                              className={`rounded-xl overflow-hidden bg-[#0A0A0C] border border-white/15 shrink-0 flex items-center justify-center transition-all duration-500 ${
                                isStretch && isExpanded
                                  ? 'w-28 h-24 sm:w-40 sm:h-28'
                                  : 'w-20 h-16 sm:w-28 sm:h-20'
                              }`}
                            >
                              <img
                                src={safeImg}
                                alt={banner.title}
                                referrerPolicy="no-referrer"
                                className={`w-full h-full object-cover ${
                                  banner.behavior === 'zoom' ? 'animate-promo-zoom' : ''
                                }`}
                              />
                            </button>
                          )}

                          <div className="min-w-0 space-y-1">
                            <p className={`text-[11px] font-bold uppercase tracking-wider ${tone.accent}`}>
                              Destaque realiza.ao
                            </p>
                            <h3 className="font-display text-lg sm:text-xl font-extrabold leading-snug">
                              {banner.title}
                            </h3>
                            {banner.subtitle && (
                              <p
                                className={`text-xs sm:text-sm ${tone.muted} ${
                                  isExpanded ? '' : 'line-clamp-2'
                                }`}
                              >
                                {banner.subtitle}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {isStretch && (
                            <button
                              type="button"
                              onClick={() =>
                                setStretchedIds((prev) => ({
                                  ...prev,
                                  [banner.id]: !prev[banner.id],
                                }))
                              }
                              className="inline-flex items-center gap-1 px-3 h-9 rounded-full border border-current/25 text-xs font-semibold hover:opacity-85 whitespace-nowrap"
                            >
                              <Expand className="w-3.5 h-3.5" />
                              <span>{isExpanded ? 'Recolher' : 'Esticar'}</span>
                            </button>
                          )}
                          {(banner.targetEventId || getSafeHref(banner.externalUrl)) && (
                            <button
                              type="button"
                              onClick={() => handleAction(banner)}
                              className={`inline-flex items-center gap-1.5 px-4 h-9 rounded-full text-xs font-bold whitespace-nowrap transition-colors ${tone.button}`}
                            >
                              <span>{banner.ctaLabel || 'Ver evento'}</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => dismiss(banner.id)}
                            aria-label="Fechar banner"
                            className="w-8 h-8 rounded-full hover:bg-black/15 flex items-center justify-center"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {banners.length > 1 && (
              <div className="mt-2.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  {banners.map((b, i) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setBannerIndex(i)}
                      aria-label={`Ver banner ${i + 1}`}
                      className={`h-1.5 rounded-full transition-all duration-300 ${
                        i === safeBannerIdx
                          ? 'w-7 bg-[#FF5A00]'
                          : 'w-2 bg-[#CBD5E1] dark:bg-[#333846]'
                      }`}
                    />
                  ))}
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      setBannerIndex((p) => (p - 1 + banners.length) % banners.length)
                    }
                    aria-label="Banner anterior"
                    className="w-7 h-7 rounded-full border border-[#E2E8F0] dark:border-[#2A2E38] flex items-center justify-center text-[#475569] dark:text-[#CBD5E1] hover:border-[#FF5A00]"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setBannerIndex((p) => (p + 1) % banners.length)}
                    aria-label="Próximo banner"
                    className="w-7 h-7 rounded-full border border-[#E2E8F0] dark:border-[#2A2E38] flex items-center justify-center text-[#475569] dark:text-[#CBD5E1] hover:border-[#FF5A00]"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 3. FLYERS STRIP */}
      {flyers.length > 0 && (
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 pt-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {flyers.map((flyer) => {
              const tone = getToneClasses(flyer.accentTone);
              const safeImg = sanitizeImageSource(flyer.imageUrl);
              const isExpanded = Boolean(stretchedIds[flyer.id]);

              return (
                <article
                  key={flyer.id}
                  className={`rounded-2xl border overflow-hidden flex flex-col sm:flex-row items-stretch ${tone.surface} ${getBehaviorWrapperClass(flyer.behavior)}`}
                >
                  {safeImg && (
                    <button
                      type="button"
                      onClick={() =>
                        setLightbox({ src: safeImg, title: flyer.title })
                      }
                      className={`relative bg-[#0A0A0C] flex items-center justify-center shrink-0 overflow-hidden transition-all duration-500 ${
                        flyer.behavior === 'stretch' && isExpanded
                          ? 'sm:w-56 h-56 sm:h-auto'
                          : 'sm:w-40 h-44 sm:h-auto'
                      }`}
                    >
                      <img
                        src={safeImg}
                        alt={flyer.title}
                        referrerPolicy="no-referrer"
                        className={`max-w-full max-h-full object-contain ${
                          flyer.behavior === 'zoom' ? 'animate-promo-zoom' : ''
                        }`}
                      />
                    </button>
                  )}

                  <div className="flex-1 p-4 sm:p-5 flex flex-col justify-between gap-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-1">
                        <p className={`text-[11px] font-bold uppercase tracking-wider ${tone.accent}`}>
                          Flyer Oficial
                        </p>
                        <h3 className="font-display text-base sm:text-lg font-extrabold leading-snug">
                          {flyer.title}
                        </h3>
                        {flyer.subtitle && (
                          <p className={`text-xs ${tone.muted}`}>{flyer.subtitle}</p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => dismiss(flyer.id)}
                        aria-label="Fechar flyer"
                        className="p-1 rounded-full hover:bg-black/15 shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {flyer.behavior === 'stretch' && (
                        <button
                          type="button"
                          onClick={() =>
                            setStretchedIds((prev) => ({
                              ...prev,
                              [flyer.id]: !prev[flyer.id],
                            }))
                          }
                          className="inline-flex items-center gap-1 px-3 h-8 rounded-full border border-current/25 text-[11px] font-semibold"
                        >
                          <Expand className="w-3 h-3" />
                          <span>{isExpanded ? 'Normal' : 'Esticar flyer'}</span>
                        </button>
                      )}
                      {(flyer.targetEventId || getSafeHref(flyer.externalUrl)) && (
                        <button
                          type="button"
                          onClick={() => handleAction(flyer)}
                          className={`inline-flex items-center gap-1.5 px-3.5 h-8 rounded-full text-xs font-bold ${tone.button}`}
                        >
                          <span>{flyer.ctaLabel || 'Abrir'}</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* 4. FLOATING CARDS (BOTTOM-LEFT NON-INTRUSIVE OVERLAY) */}
      {floatingCards.length > 0 && (
        <div className="fixed bottom-5 left-5 z-40 max-w-xs w-[calc(100vw-2.5rem)] space-y-2.5 pointer-events-none">
          {floatingCards.slice(0, 2).map((card) => {
            const tone = getToneClasses(card.accentTone);
            const safeImg = sanitizeImageSource(card.imageUrl);
            return (
              <div
                key={card.id}
                className={`pointer-events-auto rounded-2xl border p-3.5 shadow-[0_18px_45px_rgba(0,0,0,0.28)] ${tone.surface} ${getBehaviorWrapperClass(card.behavior)}`}
              >
                <div className="flex items-start gap-3">
                  {safeImg && (
                    <img
                      src={safeImg}
                      alt={card.title}
                      referrerPolicy="no-referrer"
                      className="w-14 h-14 rounded-xl object-cover bg-[#0A0A0C] shrink-0"
                    />
                  )}
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-display text-sm font-bold leading-snug">
                        {card.title}
                      </p>
                      <button
                        type="button"
                        onClick={() => dismiss(card.id)}
                        aria-label="Fechar cartão"
                        className="p-0.5 rounded-full hover:bg-black/20 shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    {card.subtitle && (
                      <p className={`text-[11px] line-clamp-2 ${tone.muted}`}>
                        {card.subtitle}
                      </p>
                    )}
                    {(card.targetEventId || getSafeHref(card.externalUrl)) && (
                      <button
                        type="button"
                        onClick={() => handleAction(card)}
                        className={`mt-1 inline-flex items-center gap-1 px-3 h-7 rounded-full text-[11px] font-bold ${tone.button}`}
                      >
                        <span>{card.ctaLabel || 'Descobrir'}</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 5. POPUP MODAL */}
      {activePopup && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={activePopup.title}
          onClick={() => dismiss(activePopup.id)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-[3px]"
        >
          {(() => {
            const tone = getToneClasses(activePopup.accentTone);
            const safeImg = sanitizeImageSource(activePopup.imageUrl);
            return (
              <div
                onClick={(e) => e.stopPropagation()}
                className={`relative w-full max-w-lg rounded-3xl border overflow-hidden shadow-2xl ${tone.surface} ${getBehaviorWrapperClass(activePopup.behavior)}`}
              >
                <button
                  type="button"
                  onClick={() => dismiss(activePopup.id)}
                  aria-label="Fechar popup"
                  className="absolute top-3.5 right-3.5 z-10 w-9 h-9 rounded-full bg-black/45 hover:bg-black/70 text-white flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>

                {safeImg && (
                  <div className="h-56 w-full bg-[#0A0A0C] overflow-hidden flex items-center justify-center">
                    <img
                      src={safeImg}
                      alt={activePopup.title}
                      referrerPolicy="no-referrer"
                      className={`max-w-full max-h-full object-contain ${
                        activePopup.behavior === 'zoom' ? 'animate-promo-zoom' : ''
                      }`}
                    />
                  </div>
                )}

                <div className="p-6 space-y-4">
                  <div className="space-y-1.5">
                    <p className={`text-xs font-bold uppercase tracking-wider ${tone.accent}`}>
                      Aviso Oficial realiza.ao
                    </p>
                    <h2 className="font-display text-2xl font-extrabold leading-tight">
                      {activePopup.title}
                    </h2>
                    {activePopup.subtitle && (
                      <p className={`text-sm leading-relaxed ${tone.muted}`}>
                        {activePopup.subtitle}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
                    <button
                      type="button"
                      onClick={() => dismiss(activePopup.id)}
                      className="px-4 h-10 rounded-full border border-current/25 text-xs font-semibold hover:opacity-85"
                    >
                      Agora não
                    </button>
                    {(activePopup.targetEventId || getSafeHref(activePopup.externalUrl)) && (
                      <button
                        type="button"
                        onClick={() => handleAction(activePopup)}
                        className={`inline-flex items-center gap-1.5 px-5 h-10 rounded-full text-xs font-bold ${tone.button}`}
                      >
                        <span>{activePopup.ctaLabel || 'Ver evento'}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* FULL-SIZE ARTWORK LIGHTBOX */}
      {lightbox && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lightbox.title}
          onClick={() => setLightbox(null)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-3xl w-full rounded-2xl bg-[#0A0A0C] border border-white/15 overflow-hidden shadow-2xl"
          >
            <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between gap-3">
              <p className="text-xs font-semibold text-white truncate">{lightbox.title}</p>
              <button
                type="button"
                onClick={() => setLightbox(null)}
                aria-label="Fechar pré-visualização"
                className="w-8 h-8 rounded-full hover:bg-white/10 flex items-center justify-center text-white/80"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 flex items-center justify-center max-h-[80vh]">
              <img
                src={lightbox.src}
                alt={lightbox.title}
                referrerPolicy="no-referrer"
                className="max-w-full max-h-[72vh] object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
