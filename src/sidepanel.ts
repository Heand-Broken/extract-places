import { detectLang, translator } from './lib/i18n';
import { getSettings, applyTheme, onSettingsChanged, type Settings } from './lib/settings';
import { type AppCtx, type ViewId } from './app';
import { mountList } from './views/list';
import { mountSettings } from './views/settings';

let settings: Settings;
let lang: ReturnType<typeof detectLang>;
let t: ReturnType<typeof translator>;
let current: ViewId = 'list';
let refreshFn: () => Promise<void> = async () => {};

function toast(msg: string) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('is-on');
  setTimeout(() => el.classList.remove('is-on'), 2400);
}

function syncChromeCopy() {
  const brand = document.getElementById('brand');
  if (brand) brand.textContent = t('app.name');
  const labels: Record<ViewId, string> = { list: t('nav.list'), settings: t('nav.settings') };  document.querySelectorAll<HTMLButtonElement>('.tab').forEach((btn) => {
    btn.textContent = labels[btn.dataset.view as ViewId] || btn.textContent || '';
    btn.classList.toggle('is-active', btn.dataset.view === current);
  });
  const hint = document.getElementById('shortcut-hint');
  if (hint) hint.textContent = 'Alt+Shift+L';
}

const ctx: AppCtx = {
  get t() {
    return (key: Parameters<typeof t>[0], vars?: Record<string, string | number>) => {
      const raw = t(key);
      return vars ? raw.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? '')) : raw;
    };
  },
  get lang() { return lang; },
  get settings() { return settings; },
  toast,
  navigate(view) { current = view; void render(); },
  async refresh() {
    await refreshFn();
    (ctx as unknown as { _rerun?: () => void })._rerun?.();
  },
};

async function render() {
  syncChromeCopy();
  const old = document.getElementById('main');
  if (!old) return;
  const main = document.createElement('main');
  main.id = 'main';
  main.className = 'main';
  main.setAttribute('role', 'tabpanel');
  old.replaceWith(main);
  refreshFn = async () => {};
  (ctx as unknown as { _rerun?: () => void })._rerun = undefined;

  if (current === 'list') await mountList(main, ctx);
  else await mountSettings(main, ctx);
  main.scrollTop = 0;
}

async function boot() {
  settings = await getSettings();
  lang = detectLang(settings.locale);
  t = translator(lang);
  applyTheme(settings.theme);
  document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';

  onSettingsChanged((s) => {
    settings = s;
    applyTheme(s.theme);
    void render();
  });

  document.querySelectorAll<HTMLButtonElement>('.tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      current = btn.dataset.view as ViewId;
      void render();
    });
  });

  await render();
}

void boot();
