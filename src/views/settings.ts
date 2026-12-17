import type { AppCtx } from '../app';
import { esc } from '../app';
import { setSettings } from '../lib/settings';
import type { ThemeMode } from '../lib/settings';

export async function mountSettings(root: HTMLElement, ctx: AppCtx): Promise<void> {
  const t = ctx.t;
  const s = ctx.settings;

  root.innerHTML = `
    <section class="card">
      <h2 class="card-title">${esc(t('settings.appearance'))}</h2>
      <label class="field">
        <span>${esc(t('settings.theme'))}</span>
        <select id="set-theme">
          ${(['auto', 'light', 'sepia', 'dark'] as ThemeMode[]).map((m) =>
            `<option value="${m}" ${s.theme === m ? 'selected' : ''}>${esc(t(`settings.theme.${m}` as Parameters<typeof t>[0]))}</option>`
          ).join('')}
        </select>
      </label>
      <label class="field">
        <span>${esc(t('settings.language'))}</span>
        <select id="set-locale">
          <option value="auto" ${s.locale === 'auto' ? 'selected' : ''}>Auto</option>
          <option value="zh" ${s.locale === 'zh' ? 'selected' : ''}>中文</option>
          <option value="en" ${s.locale === 'en' ? 'selected' : ''}>English</option>
        </select>
      </label>
    </section>

    <section class="card">
      <h2 class="card-title">${esc(t('settings.behavior'))}</h2>
      <label class="switch-row">
        <span>${esc(t('settings.manual'))}</span>
        <input id="set-manual" type="checkbox" ${s.manualEntry ? 'checked' : ''} />
      </label>
      <p class="card-hint">${esc(t('settings.manual.hint'))}</p>
    </section>

    <section class="card">
      <h2 class="card-title">${esc(t('settings.ads'))}</h2>
      <label class="switch-row">
        <span>${esc(t('settings.ads.show'))}</span>
        <input id="set-ads" type="checkbox" ${s.showAds ? 'checked' : ''} />
      </label>
      <p class="card-hint">${esc(t('settings.ads.hint'))}</p>
    </section>

    <section class="card">
      <h2 class="card-title">${esc(t('settings.about'))}</h2>
      <p class="card-hint">${esc(t('settings.about.body'))}</p>
      <div class="about-shortcut">${esc(t('settings.shortcut'))}: <kbd>Alt+Shift+L</kbd></div>
    </section>
  `;

  root.querySelector<HTMLSelectElement>('#set-theme')!.addEventListener('change', (e) => {
    void setSettings({ theme: (e.target as HTMLSelectElement).value as ThemeMode });
  });
  root.querySelector<HTMLSelectElement>('#set-locale')!.addEventListener('change', (e) => {
    void setSettings({ locale: (e.target as HTMLSelectElement).value as 'auto' | 'zh' | 'en' });
  });
  root.querySelector<HTMLInputElement>('#set-manual')!.addEventListener('change', (e) => {
    void setSettings({ manualEntry: (e.target as HTMLInputElement).checked });
  });
  root.querySelector<HTMLInputElement>('#set-ads')!.addEventListener('change', (e) => {
    void setSettings({ showAds: (e.target as HTMLInputElement).checked });
  });
}
