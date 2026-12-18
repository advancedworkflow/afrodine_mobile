/**
 * Tarif plateforme d'une promotion : même calcul que l'API
 * (afrodineapi/app/services/promotion_pricing.py) et que le web (afrodineui/src/utils/promotionPricing.js),
 * à partir de la configuration réglée par l'admin.
 */
import api from './api';

export type DisplayFormat = 'floating_left' | 'top_banner' | 'section';
export type MediaType = 'image' | 'video';

export interface PricingConfig {
  display_format: string;
  base_price?: number | string | null;
  price_per_day?: number | string | null;
  price_per_click?: number | string | null;
  price_per_view?: number | string | null;
  price_per_second?: number | string | null;
  min_duration_seconds?: number | null;
  pricing_mode?: string | null;
  is_active?: boolean;
}

// Valeurs de repli de l'API quand aucun tarif actif n'existe pour le format
const DEFAULT_BASE_PRICES: Record<string, number> = {
  floating_left: 7,
  top_banner: 10,
  section: 5,
};

const DEFAULT_PRICE_PER_DAY: Record<string, number> = {
  floating_left: 1.5,
  top_banner: 2,
  section: 1,
};

const VALID_MODES = new Set(['combined', 'calendar_only', 'seconds_only', 'engagement_only']);

const num = (v: unknown): number => {
  const n = typeof v === 'number' ? v : parseFloat(String(v));
  return Number.isFinite(n) ? n : 0;
};

export async function loadPricingConfig(): Promise<PricingConfig[]> {
  try {
    const res = await api.get('/promotions/public/pricing-config');
    return Array.isArray(res.data) ? res.data : [];
  } catch {
    return [];
  }
}

export function getConfigForFormat(configs: PricingConfig[], displayFormat: string): PricingConfig | null {
  return configs.find(c => c.display_format === displayFormat && c.is_active !== false) ?? null;
}

const parseDate = (value?: string | null): Date | null => {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
};

// Jours calendaires UTC, comme l'API : (fin.date() - debut.date()).days + 1
const durationDays = (start: Date | null, end: Date | null): number => {
  if (!start || !end || end < start) return 1;
  const dayIndex = (d: Date) => Math.floor(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) / 86400000);
  return Math.max(1, dayIndex(end) - dayIndex(start) + 1);
};

export function calculatePromotionServiceFee(
  config: PricingConfig | null,
  displayFormat: string,
  params: {
    startDate?: string | null;
    endDate?: string | null;
    displayDurationSeconds?: number | null;
    mediaType?: MediaType;
    isFeatured?: boolean;
  } = {},
): number {
  const fmt = displayFormat || 'section';
  const modeRaw = (config?.pricing_mode || 'combined').toLowerCase();
  const mode = VALID_MODES.has(modeRaw) ? modeRaw : 'combined';

  const basePrice = config?.base_price != null ? num(config.base_price) : DEFAULT_BASE_PRICES[fmt] ?? 0;
  const pricePerDay = config?.price_per_day != null ? num(config.price_per_day) : DEFAULT_PRICE_PER_DAY[fmt] ?? 0;
  const days = durationDays(parseDate(params.startDate), parseDate(params.endDate));
  const cal = basePrice + Math.max(0, days - 1) * pricePerDay;

  let sec = 0;
  if (params.displayDurationSeconds != null && config?.price_per_second != null && config?.min_duration_seconds != null) {
    sec = Math.max(0, params.displayDurationSeconds - config.min_duration_seconds) * num(config.price_per_second);
  }

  // L'app ne demande pas de clics/vues estimés : l'API compte alors 0 aussi.
  const eng = 0;

  let fee: number;
  if (mode === 'calendar_only') fee = cal;
  else if (mode === 'seconds_only') fee = basePrice + sec;
  else if (mode === 'engagement_only') fee = basePrice + eng;
  else fee = cal + sec + eng;

  if (params.mediaType === 'video') fee *= 1.25;
  if (params.isFeatured) fee *= 1.15;
  return Math.round(fee * 100) / 100;
}

export function getBasePrice(config: PricingConfig | null, displayFormat: string): number {
  return config?.base_price != null ? num(config.base_price) : DEFAULT_BASE_PRICES[displayFormat] ?? 0;
}

export function formatPromotionPrice(price: number): string {
  return `${price.toFixed(2).replace('.', ',')} €`;
}

export function getFormatDescription(format: DisplayFormat): string {
  const descriptions: Record<DisplayFormat, string> = {
    floating_left: 'Flottant à gauche',
    top_banner: 'Bande en haut',
    section: 'Section promotions',
  };
  return descriptions[format] ?? format;
}

export const DISPLAY_FORMATS: DisplayFormat[] = ['floating_left', 'top_banner', 'section'];

export const DURATION_OPTIONS = [5, 10, 15, 20, 25, 30];

export const MIN_SLIDE_DURATION = 5;
export const MAX_SLIDE_DURATION = 30;
