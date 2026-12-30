import {
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
  type ReactNode,
} from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Pause,
  Play,
  Ticket,
  X,
} from 'lucide-react';
import { EventImage } from './EventImage';

export interface GlassyCarouselItem {
  id: string;
  title: string;
  subtitle: string;
  image: string;
  accent?: string;
  description?: string;
  /** Category or venue header bar label */
  badge?: string;
  /** Formatted price label (e.g. "12.000 Kz") */
  priceLabel?: string;
  /** Optional status label (e.g. "ESGOTADO" or "Últimos bilhetes") */
  statusTag?: string;
  statusTone?: 'danger' | 'warning' | 'info';
  /** The live website or app represented by this screenshot. */
  href?: string;
  linkLabel?: string;
  /** An official YouTube watch URL. The player loads on demand. */
  trailerUrl?: string;
}

export interface GlassyCarouselProps {
  /** Required media records, using unique ids and publicly loadable images. */
  items: GlassyCarouselItem[];
  /** Initially selected index. Default 0; wraps to the collection length. */
  initialIndex?: number;
  /** website uses wide screenshots and links; poster uses 2:3 artwork. Default website. */
  layout?: 'website' | 'poster';
  /** Autoplay delay in milliseconds. Default 5500; minimum 2500. */
  interval?: number;
  /** Timed advance. Default true. Pauses for hover, card focus, dragging, open preview, hidden page and OS reduced motion. */
  autoPlay?: boolean;
  /** Accessible name of the region. */
  label?: string;
  /** Extra class on the component root. */
  className?: string;
  /** Instance-scoped CSS and custom properties. */
  style?: CSSProperties;
  /** Optional logo, light theme variant, accessible alt text and destination. */
  brand?: { image: string; lightImage?: string; alt: string; href?: string };
  /** Optional top bar slot (e.g. floating search bar positioned above the 3D stage). */
  topSlot?: ReactNode;
  /** Called with the selected record and its zero-based index. */
  onSelect?: (item: GlassyCarouselItem, index: number) => void;
  /** Called when the user clicks the primary buy action on the active slide or preview modal. */
  onPrimaryAction?: (item: GlassyCarouselItem) => void;
  /** Called when the user clicks to inspect full event details / sectors. */
  onOpenDetails?: (item: GlassyCarouselItem) => void;
}

const wrap = (value: number, length: number) =>
  ((value % length) + length) % length;

function projectDomain(url?: string, fallback?: string) {
  if (fallback) return fallback;
  try {
    return url ? new URL(url).hostname.replace(/^www\./, '') : 'realiza.ao';
  } catch {
    return 'realiza.ao';
  }
}

function trailerEmbed(url?: string) {
  if (!url) return undefined;
  try {
    const parsed = new URL(url);
    const videoId =
      parsed.hostname === 'youtu.be'
        ? parsed.pathname.slice(1)
        : /(^|\.)youtube\.com$/.test(parsed.hostname)
          ? parsed.searchParams.get('v')
          : null;
    return videoId && /^[\w-]{11}$/.test(videoId)
      ? `https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&rel=0&playsinline=1`
      : undefined;
  } catch {
    return undefined;
  }
}

export function GlassyCarousel({
  items,
  initialIndex = 0,
  layout = 'website',
  interval = 5500,
  autoPlay = true,
  label = 'Palco principal de eventos e bilhetes em destaque',
  className = '',
  style,
  brand,
  topSlot,
  onSelect,
  onPrimaryAction,
  onOpenDetails,
}: GlassyCarouselProps) {
  const [index, setIndex] = useState(
    Number.isFinite(initialIndex) ? Math.trunc(initialIndex) : 0
  );
  const [playing, setPlaying] = useState(autoPlay);
  const [reduced, setReduced] = useState(false);
  const [drag, setDrag] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [stageSize, setStageSize] = useState({ width: 1100, height: 420 });
  const [preview, setPreview] = useState<GlassyCarouselItem | null>(null);
  const [pageVisible, setPageVisible] = useState(true);
  const [hovered, setHovered] = useState(false);
  const [cardFocused, setCardFocused] = useState(false);

  const stage = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const gesture = useRef<{
    x: number;
    y: number;
    time: number;
    horizontal: boolean;
  } | null>(null);
  const suppressClickUntil = useRef(0);
  const focusSelection = useRef(false);
  const id = useId();

  const activeIndex = items.length ? wrap(index, items.length) : 0;
  const active = items[activeIndex];
  const cardWidth =
    layout === 'poster'
      ? Math.min(
          270,
          stageSize.width * 0.58,
          Math.max(100, (stageSize.height - 28) / 1.5)
        )
      : Math.min(420, stageSize.width * 0.72);
  const step = cardWidth * 0.78;
  const running =
    playing &&
    !reduced &&
    !preview &&
    !dragging &&
    pageVisible &&
    !hovered &&
    !cardFocused &&
    items.length > 1;
  const duration = Number.isFinite(interval) ? Math.max(2500, interval) : 5500;
  const before = Math.min(2, Math.floor((items.length - 1) / 2));
  const after = Math.min(2, Math.ceil((items.length - 1) / 2));
  const slots =
    items.length > 1
      ? Array.from(
          { length: before + after + 3 },
          (_, position) => index + position - before - 1
        )
      : [index];

  useEffect(() => setPlaying(autoPlay), [autoPlay]);

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    if (!stage.current) return;
    const measure = () =>
      setStageSize({
        width: stage.current!.clientWidth,
        height: stage.current!.clientHeight,
      });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(stage.current);
    return () => observer.disconnect();
  }, [items.length > 0]);

  useEffect(() => {
    const update = () => setPageVisible(!document.hidden);
    update();
    document.addEventListener('visibilitychange', update);
    return () => document.removeEventListener('visibilitychange', update);
  }, []);

  useEffect(() => {
    if (!running) return;
    const timer = window.setTimeout(() => setIndex((current) => current + 1), duration);
    return () => window.clearTimeout(timer);
  }, [running, index, duration]);

  useEffect(() => {
    if (active) onSelect?.(active, activeIndex);
  }, [active, activeIndex, onSelect]);

  useEffect(() => {
    if (focusSelection.current) {
      stage.current
        ?.querySelector<HTMLButtonElement>('.gc-card[data-active]')
        ?.focus({ preventScroll: true });
      focusSelection.current = false;
    }
  }, [index]);

  useEffect(() => {
    if (preview && dialog.current && !dialog.current.open) {
      dialog.current.showModal();
    }
    if (!preview && dialog.current?.open) {
      dialog.current.close();
    }
  }, [preview]);

  const select = (next: number) => {
    setIndex(next);
    setDrag(0);
  };

  const open = (item: GlassyCarouselItem) => {
    if (performance.now() > suppressClickUntil.current) {
      setPreview(item);
    }
  };

  const pointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (!event.isPrimary || (event.pointerType === 'mouse' && event.button !== 0)) {
      return;
    }
    gesture.current = {
      x: event.clientX,
      y: event.clientY,
      time: performance.now(),
      horizontal: false,
    };
  };

  const pointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const start = gesture.current;
    if (!start) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (!start.horizontal && Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) {
      gesture.current = null;
      return;
    }
    if (!start.horizontal && Math.abs(dx) > 8) {
      start.horizontal = true;
      event.currentTarget.setPointerCapture(event.pointerId);
      setDragging(true);
    }
    if (start.horizontal) {
      setDrag(Math.max(-1.2, Math.min(1.2, dx / step)));
    }
  };

  const pointerUp = (event: PointerEvent<HTMLDivElement>, cancel = false) => {
    const start = gesture.current;
    gesture.current = null;
    if (start?.horizontal) {
      const dx = event.clientX - start.x;
      const velocity = Math.abs(dx) / Math.max(1, performance.now() - start.time);
      if (
        !cancel &&
        (Math.abs(dx) > Math.min(55, cardWidth * 0.18) ||
          (Math.abs(dx) > 14 && velocity > 0.35))
      ) {
        setIndex((current) => current + (dx < 0 ? 1 : -1));
      }
      suppressClickUntil.current = performance.now() + 300;
    }
    setDrag(0);
    setDragging(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  if (!active) return null;

  const video = trailerEmbed(preview?.trailerUrl);
  const brandImages = brand && (
    <>
      <img
        className={brand.lightImage ? 'gc-logo-dark' : undefined}
        src={brand.image}
        alt={brand.alt}
      />
      {brand.lightImage && (
        <img className="gc-logo-light" src={brand.lightImage} alt={brand.alt} />
      )}
    </>
  );

  return (
    <section
      data-layout={layout}
      className={`gc-shell ${className}`}
      aria-label={label}
      aria-roledescription="carousel"
      style={
        {
          '--gc-card-width': `${cardWidth}px`,
          '--gc-accent': active.accent || '#FF5A00',
          '--gc-duration': `${duration}ms`,
          ...style,
        } as CSSProperties
      }
      onKeyDown={(event) => {
        if (preview || event.altKey || event.ctrlKey || event.metaKey) return;
        const targetEl = event.target as HTMLElement;
        if (
          targetEl.tagName === 'INPUT' ||
          targetEl.tagName === 'SELECT' ||
          targetEl.tagName === 'TEXTAREA'
        ) {
          return;
        }
        if (['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) {
          focusSelection.current = targetEl.closest('.gc-card') !== null;
        }
        if (event.key === 'ArrowRight') {
          event.preventDefault();
          select(index + 1);
        }
        if (event.key === 'ArrowLeft') {
          event.preventDefault();
          select(index - 1);
        }
        if (event.key === 'Home') {
          event.preventDefault();
          select(0);
        }
        if (event.key === 'End') {
          event.preventDefault();
          select(items.length - 1);
        }
      }}
    >
      {/* Dynamic Ticket Backdrop — identical atmosphere to the presentation slide, reacting to the active ticket */}
      <div className="gc-dynamic-backdrop" aria-hidden="true">
        {items.map((item, idx) => {
          const isActiveBg = idx === activeIndex;
          return (
            <div
              key={item.id}
              className={`gc-backdrop-layer ${isActiveBg ? 'gc-backdrop-active' : ''}`}
            >
              <EventImage
                src={item.image}
                alt=""
                title={item.title}
                priority={idx === 0 || isActiveBg}
                className="w-full h-full object-cover animate-hero-drift"
              />
            </div>
          );
        })}

        {/* Presentation-slide stage lighting & vignette */}
        <div className="absolute inset-0 bg-gradient-to-r from-[#07070A]/70 via-[#07070A]/36 to-[#07070A]/70" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#07070A]/96 via-[#07070A]/18 to-[#07070A]/58" />
        <div className="absolute -top-24 -left-24 w-[460px] h-[460px] rounded-full bg-[#FF5A00]/22 blur-[110px] pointer-events-none" />
        <div className="absolute -bottom-28 right-0 w-[520px] h-[420px] rounded-full bg-[#89CFF0]/18 blur-[120px] pointer-events-none" />
      </div>

      <div className="gc-atmosphere" aria-hidden="true" />

      {/* Top Row: Optional floating search bar slot or brand header */}
      {(topSlot || brand) && (
        <header className="gc-header">
          {topSlot ? (
            <div className="w-full">{topSlot}</div>
          ) : brand ? (
            brand.href ? (
              <a
                className="gc-brand"
                href={brand.href}
                target="_blank"
                rel="noreferrer"
              >
                {brandImages}
              </a>
            ) : (
              <span className="gc-brand">{brandImages}</span>
            )
          ) : null}
        </header>
      )}

      {/* 3D Coverflow Stage */}
      <div
        className="gc-stage"
        ref={stage}
        data-dragging={dragging || undefined}
        onPointerDown={pointerDown}
        onPointerMove={pointerMove}
        onPointerUp={(event) => pointerUp(event)}
        onPointerCancel={(event) => pointerUp(event, true)}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onFocusCapture={() => setCardFocused(true)}
        onBlurCapture={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
            setCardFocused(false);
          }
        }}
      >
        <div className="gc-floor" aria-hidden="true" />
        {slots.map((slot) => {
          const item = items[wrap(slot, items.length)];
          const d = slot - index;
          const offset = d + drag;
          const abs = Math.abs(offset);
          const x = offset * step;
          const selected = slot === index;
          const isHidden = d < -before || d > after;

          return (
            <button
              key={slot}
              type="button"
              className="gc-card"
              data-active={selected || undefined}
              tabIndex={selected ? 0 : -1}
              aria-label={
                selected
                  ? `Pré-visualizar ${item.title}`
                  : `Seleccionar ${item.title}`
              }
              aria-current={selected ? 'true' : undefined}
              aria-hidden={isHidden || undefined}
              onClick={() => {
                if (performance.now() < suppressClickUntil.current) return;
                if (selected) {
                  open(item);
                } else {
                  select(index + d);
                }
              }}
              style={
                {
                  transform: `translate3d(${x}px, 0, ${-Math.min(abs, 3) * 130}px) rotateY(${-Math.max(-42, Math.min(42, offset * 30))}deg) scale(${1 - Math.min(abs, 3) * 0.08})`,
                  opacity: isHidden ? 0 : 1,
                  zIndex: 10 - Math.abs(d),
                  pointerEvents: isHidden ? 'none' : undefined,
                  '--gc-item-accent': item.accent || '#FF5A00',
                  '--gc-shade': Math.min(abs, 2) * 0.24,
                } as CSSProperties
              }
            >
              {layout === 'website' && (
                <span className="gc-browser-bar" aria-hidden="true">
                  <span className="gc-browser-dots">
                    <i />
                    <i />
                    <i />
                  </span>
                  <span className="truncate">
                    {projectDomain(item.href, item.badge)}
                  </span>
                  <Maximize2 size={10} />
                </span>
              )}

              <span className="gc-poster">
                <EventImage
                  key={item.id}
                  src={item.image}
                  alt={item.title}
                  title={item.title}
                  priority={Math.abs(d) < 2}
                  className="w-full h-full object-cover object-center block pointer-events-none select-none"
                />
                <span className="gc-poster-shade" aria-hidden="true" />
                {item.statusTag && (
                  <span
                    className={`gc-status-tag ${
                      item.statusTone === 'danger'
                        ? 'bg-[#DC2626] text-white'
                        : item.statusTone === 'warning'
                          ? 'bg-[#FF5A00] text-white'
                          : 'bg-[#0A0A0C]/80 text-[#89CFF0] border border-[#89CFF0]/40'
                    }`}
                  >
                    {item.statusTag}
                  </span>
                )}
                {item.trailerUrl && (
                  <span className="gc-watch" aria-hidden="true">
                    <Play size={13} fill="currentColor" strokeWidth={0} /> Ver trailer
                  </span>
                )}
              </span>

              {layout === 'website' && (
                <span className="gc-card-info">
                  <span>
                    <strong className="truncate">{item.title}</strong>
                    <span className="truncate">
                      {item.subtitle}
                      {item.priceLabel ? ` · ${item.priceLabel}` : ''}
                    </span>
                  </span>
                  <ArrowUpRight size={19} aria-hidden="true" />
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Bottom Active Info, Direct Actions & Floating Glass Dock */}
      <div className="gc-bottom">
        <div className="gc-active-info">
          <h2>{active.title}</h2>
          <p>
            {active.subtitle}
            {active.priceLabel ? (
              <span className="font-mono font-semibold text-[#89CFF0] ml-2 tabular-nums">
                · A partir de {active.priceLabel}
              </span>
            ) : null}
          </p>

          {(onPrimaryAction || onOpenDetails) && (
            <div className="flex flex-wrap items-center justify-center gap-2.5 mt-3">
              {onPrimaryAction && (
                <button
                  type="button"
                  onClick={() => onPrimaryAction(active)}
                  className="inline-flex items-center justify-center gap-2 px-5 h-10 rounded-full bg-[#FF5A00] hover:bg-[#E04E00] text-white text-xs sm:text-sm font-bold shadow-[0_8px_24px_rgba(255,90,0,0.42)] transition-all whitespace-nowrap"
                >
                  <Ticket className="w-3.5 h-3.5 shrink-0" />
                  <span>Comprar Ingresso</span>
                </button>
              )}
              {onOpenDetails && (
                <button
                  type="button"
                  onClick={() => onOpenDetails(active)}
                  className="inline-flex items-center justify-center gap-1.5 px-4 h-10 rounded-full bg-white/10 hover:bg-white/20 backdrop-blur-md border border-white/20 text-white text-xs sm:text-sm font-semibold transition-all whitespace-nowrap"
                >
                  <span>Ver sectores</span>
                  <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                </button>
              )}
            </div>
          )}
        </div>

        <div className="gc-dock" role="group" aria-label="Controlos do carrossel">
          <span className="gc-position" aria-hidden="true">
            <span>{String(activeIndex + 1).padStart(2, '0')}</span>
            <span>/</span>
            <span>{String(items.length).padStart(2, '0')}</span>
          </span>
          <div className="gc-transport">
            <button
              type="button"
              onClick={() => select(index - 1)}
              aria-label="Slide anterior"
              disabled={items.length < 2}
            >
              <ChevronLeft size={19} />
            </button>
            <button
              type="button"
              className="gc-play-toggle"
              onClick={() => setPlaying((value) => !value)}
              aria-label={playing ? 'Pausar carrossel' : 'Reproduzir carrossel'}
              aria-pressed={playing}
              disabled={reduced || items.length < 2}
            >
              {playing ? (
                <Pause size={14} fill="currentColor" />
              ) : (
                <Play size={14} fill="currentColor" />
              )}
            </button>
            <button
              type="button"
              onClick={() => select(index + 1)}
              aria-label="Próximo slide"
              disabled={items.length < 2}
            >
              <ChevronRight size={19} />
            </button>
          </div>
        </div>

        <p className="gc-hint">
          <span>Arraste para explorar</span>
          <span className="gc-hint-separator">ou</span>
          <ArrowLeft size={12} />
          <ArrowRight size={12} />
          <span>para navegar</span>
        </p>
      </div>

      <p className="gc-sr-only" aria-live="polite" aria-atomic="true">
        {!playing && `${active.title}. ${activeIndex + 1} de ${items.length}.`}
      </p>

      {/* Native Glassy Preview Dialog */}
      <dialog
        ref={dialog}
        className="gc-dialog"
        aria-labelledby={`${id}-preview-title`}
        onCancel={() => setPreview(null)}
        onClose={() => setPreview(null)}
        onClick={(event) => {
          if (event.target === event.currentTarget) setPreview(null);
        }}
      >
        {preview && (
          <div className="gc-dialog-panel">
            <div className="gc-dialog-bar">
              <span>
                <i />{' '}
                {video
                  ? 'Trailer oficial'
                  : projectDomain(preview.href, preview.badge)}
              </span>
              <button type="button" onClick={() => setPreview(null)}>
                <X size={15} /> Fechar
              </button>
            </div>
            <div className="gc-project-preview">
              {video ? (
                <iframe
                  src={video}
                  title={`${preview.title} trailer oficial`}
                  allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                  allowFullScreen
                  referrerPolicy="strict-origin-when-cross-origin"
                />
              ) : (
                <EventImage
                  src={preview.image}
                  alt={preview.title}
                  title={preview.title}
                  priority
                  className="w-full h-full object-contain"
                />
              )}
            </div>
            <div className="gc-dialog-caption">
              <div>
                <h2 id={`${id}-preview-title`}>{preview.title}</h2>
                <p>{preview.description || preview.subtitle}</p>
              </div>
              <span className="font-mono tabular-nums">
                {preview.priceLabel || preview.subtitle}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 px-1 pt-2 pb-1">
              {onPrimaryAction && (
                <button
                  type="button"
                  onClick={() => {
                    const chosen = preview;
                    setPreview(null);
                    onPrimaryAction(chosen);
                  }}
                  className="inline-flex items-center gap-2 px-5 h-11 rounded-xl bg-[#FF5A00] hover:bg-[#E04E00] text-white text-xs font-bold transition-colors whitespace-nowrap"
                >
                  <Ticket size={15} />
                  <span>Comprar Ingresso · Multicaixa Express</span>
                </button>
              )}
              {onOpenDetails && (
                <button
                  type="button"
                  onClick={() => {
                    const chosen = preview;
                    setPreview(null);
                    onOpenDetails(chosen);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 h-11 rounded-xl border border-white/20 bg-white/10 hover:bg-white/15 text-white text-xs font-semibold transition-colors whitespace-nowrap"
                >
                  <span>Ver todos os sectores</span>
                  <ArrowUpRight size={15} />
                </button>
              )}
              {(preview.trailerUrl || preview.href) && (
                <a
                  className="gc-external"
                  href={preview.trailerUrl || preview.href}
                  target="_blank"
                  rel="noreferrer"
                >
                  {preview.trailerUrl
                    ? 'Ver no YouTube'
                    : preview.linkLabel || 'Visitar página'}{' '}
                  <ArrowUpRight size={15} />
                </a>
              )}
            </div>
          </div>
        )}
      </dialog>
    </section>
  );
}

export default GlassyCarousel;
