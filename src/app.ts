import type { TKey, Lang } from './lib/i18n';
import type { Settings } from './lib/settings';

export interface AppCtx {
  t: (key: TKey, vars?: Record<string, string | number>) => string;
  lang: Lang;
  settings: Settings;
  toast: (msg: string) => void;
  navigate: (view: ViewId) => void;
  refresh: () => Promise<void>;
}

export type ViewId = 'list' | 'settings';

export function qs<T extends Element = HTMLElement>(sel: string, root: ParentNode = document): T {
  const el = root.querySelector(sel);
  if (!el) throw new Error(`missing element: ${sel}`);
  return el as T;
}

export function esc(s: string | number | undefined | null): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
