import type { ResaleListing, TicketEvent } from '../types';

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
]);

export function sanitizeImageSource(raw: string | undefined | null): string {
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/src/assets/')) return trimmed;
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return '';
  }
  return '';
}

export function readImageFileAsDataUrl(
  file: File,
  maxSizeMb = 2.5
): Promise<{ ok: true; dataUrl: string } | { ok: false; error: string }> {
  return new Promise((resolve) => {
    if (!ALLOWED_IMAGE_MIME_TYPES.has(file.type.toLowerCase())) {
      resolve({
        ok: false,
        error: 'Formato não suportado. Utilize PNG, JPG, WEBP ou GIF.',
      });
      return;
    }
    if (file.size > maxSizeMb * 1024 * 1024) {
      resolve({
        ok: false,
        error: `A imagem deve ter no máximo ${maxSizeMb} MB.`,
      });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const safe = sanitizeImageSource(result);
      if (!safe) {
        resolve({ ok: false, error: 'Não foi possível validar a imagem carregada.' });
        return;
      }
      resolve({ ok: true, dataUrl: safe });
    };
    reader.onerror = () => {
      resolve({ ok: false, error: 'Falha ao ler o ficheiro de imagem.' });
    };
    reader.readAsDataURL(file);
  });
}

export interface PriceTrendSummary {
  direction: 'down' | 'up';
  previousPriceKz: number;
  currentPriceKz: number;
  deltaKz: number;
  pct: number;
}

export function computePriceTrend(
  currentPriceKz: number,
  previousPriceKz?: number
): PriceTrendSummary | null {
  if (
    typeof previousPriceKz !== 'number' ||
    !Number.isFinite(previousPriceKz) ||
    previousPriceKz <= 0 ||
    previousPriceKz === currentPriceKz
  ) {
    return null;
  }
  const deltaKz = currentPriceKz - previousPriceKz;
  const pct = Math.max(1, Math.round((Math.abs(deltaKz) / previousPriceKz) * 100));
  return {
    direction: deltaKz < 0 ? 'down' : 'up',
    previousPriceKz,
    currentPriceKz,
    deltaKz,
    pct,
  };
}

/**
 * Finds the most relevant recent price change on an event's official tiers
 * or active fan-to-fan resale listings so buyers see immediately if prices dropped or rose.
 */
export function getEventPriceTrend(
  event: TicketEvent,
  activeResaleListings: ResaleListing[] = []
): PriceTrendSummary | null {
  const candidates: Array<{ trend: PriceTrendSummary; updatedAt: string }> = [];

  for (const tier of event.tiers) {
    const trend = computePriceTrend(tier.priceKz, tier.previousPriceKz);
    if (trend) {
      candidates.push({
        trend,
        updatedAt: tier.priceUpdatedAt || '',
      });
    }
  }

  for (const listing of activeResaleListings) {
    if (listing.eventId !== event.id || listing.status !== 'ACTIVE' || listing.quantityAvailable <= 0) {
      continue;
    }
    const trend = computePriceTrend(listing.priceKz, listing.previousPriceKz);
    if (trend) {
      candidates.push({
        trend,
        updatedAt: listing.priceUpdatedAt || listing.createdAt,
      });
    }
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return candidates[0].trend;
}
