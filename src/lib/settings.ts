export type ThemeMode = 'auto' | 'light' | 'sepia' | 'dark';

export interface Settings {
  theme: ThemeMode;
  showAds: boolean;
  locale: 'auto' | 'zh' | 'en';
  manualEntry: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  theme: 'auto',
  showAds: true,
  locale: 'auto',
  manualEntry: true,
};

const KEY = 'settings';

export async function getSettings(): Promise<Settings> {
  const got = await chrome.storage.local.get(KEY);
  return { ...DEFAULT_SETTINGS, ...((got[KEY] as Partial<Settings>) || {}) };
}

export async function setSettings(patch: Partial<Settings>): Promise<Settings> {
  const next = { ...DEFAULT_SETTINGS, ...(await getSettings()), ...patch };
  await chrome.storage.local.set({ [KEY]: next });
  return next;
}

export function onSettingsChanged(fn: (s: Settings) => void): () => void {
  const listener = (
    changes: { [key: string]: chrome.storage.StorageChange },
    area: string,
  ) => {
    if (area === 'local' && changes[KEY]) fn({ ...DEFAULT_SETTINGS, ...(changes[KEY].newValue as Settings) });
  };
  chrome.storage.onChanged.addListener(listener);
  return () => chrome.storage.onChanged.removeListener(listener);
}

export function applyTheme(theme: ThemeMode): void {
  document.documentElement.dataset.theme =
    theme === 'auto'
      ? matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
      : theme;
}
