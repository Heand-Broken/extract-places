import type { TKey } from './i18n';

export type AdSlotId = 'list-footer';

export interface AdCreative {
  id: string;
  slot: AdSlotId;
  sponsor: string;
  titleKey: TKey;
  bodyKey: TKey;
  ctaKey: TKey;
  url: string;
  active: boolean;
}

const DISMISS_KEY = 'extractAdsDismissed';
const STATS_KEY = 'extractAdsStats';
const SEEN_KEY = 'extractAdsSeen';

export const AD_CATALOG: AdCreative[] = [
  {
    id: 'extract-pro-places',
    slot: 'list-footer',
    sponsor: 'Extract',
    titleKey: 'ad.pro.title',
    bodyKey: 'ad.pro.body',
    ctaKey: 'ad.pro.cta',
    url: 'https://heand-broken.github.io/shelf-site/pro.html',
    active: true,
  },
];

async function readSet(): Promise<Set<string>> {
  const got = await chrome.storage.local.get(DISMISS_KEY);
  return new Set((got[DISMISS_KEY] as string[]) || []);
}

export async function pickAd(slot: AdSlotId, enabled: boolean): Promise<AdCreative | null> {
  if (!enabled) return null;
  const dismissed = await readSet();
  return AD_CATALOG.find((a) => a.slot === slot && a.active && !dismissed.has(a.id)) || null;
}

export async function dismissAd(id: string): Promise<void> {
  const set = await readSet();
  set.add(id);
  await chrome.storage.local.set({ [DISMISS_KEY]: [...set] });
}

export async function trackImpression(id: string): Promise<void> {
  const got = await chrome.storage.session.get(SEEN_KEY);
  const seen = (got[SEEN_KEY] as string[]) || [];
  if (seen.includes(id)) return;
  await chrome.storage.session.set({ [SEEN_KEY]: [...seen, id] });
  const all = await chrome.storage.local.get(STATS_KEY);
  const stats = (all[STATS_KEY] as Record<string, number>) || {};
  stats[id] = (stats[id] || 0) + 1;
  await chrome.storage.local.set({ [STATS_KEY]: stats });
}

export async function trackClick(id: string): Promise<void> {
  const all = await chrome.storage.local.get(STATS_KEY);
  const stats = (all[STATS_KEY] as Record<string, number>) || {};
  stats[id + ':click'] = (stats[id + ':click'] || 0) + 1;
  await chrome.storage.local.set({ [STATS_KEY]: stats });
}
