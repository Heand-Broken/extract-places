import type { AppCtx } from '../app';
import { esc } from '../app';
import type { PageData } from '../reader';
import { parsePlaces, type PlaceSpec } from '../lib/place-parser';
import {
  getList, addPlaces, setSelected, setAllSelected, updatePlace, removePlace, clearList,
  type PlaceEntry, type ListState,
} from '../lib/store';
import { toCsv, toMarkdown, toJsonLd } from '../lib/exporter';
import { pickAd, dismissAd, trackImpression, trackClick, type AdCreative } from '../lib/ads';

type View = 'list' | 'export';

interface State {
  captured: PlaceSpec[];
  capturedHost: string;
  showDetails: boolean;
  capturing: boolean;
  error: string;
  list: ListState;
  view: View;
}

const state: State = {
  captured: [], capturedHost: '', showDetails: false, capturing: false, error: '',
  list: { places: [], updatedAt: 0 }, view: 'list',
};

async function readPage(): Promise<{ data: PageData | null; error: string }> {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (!tab?.id || !tab.url || !/^https?:\/\//.test(tab.url)) return { data: null, error: 'need-tab' };
  const g = globalThis as unknown as { __MOCK_READ__?: () => unknown };
  if (g.__MOCK_READ__) return { data: g.__MOCK_READ__() as PageData, error: '' };
  try {
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['reader.js'] });
    const result = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => (window as unknown as { __EXTRACT_READER__?: unknown }).__EXTRACT_READER__,
    });
    const data = result?.[0]?.result as PageData | undefined;
    if (!data?.ok) return { data: null, error: data?.error || 'read-failed' };
    return { data, error: '' };
  } catch (err) {
    return { data: null, error: err instanceof Error ? err.message : String(err) };
  }
}

function sourceLabel(src: PlaceSpec['source'], t: AppCtx['t']): string {
  if (src === 'jsonld' || src === 'microdata') return t('jobs.source.jsonld');
  if (src === 'og') return t('jobs.source.og');
  if (src === 'dom') return t('jobs.source.dom');
  return t('jobs.source.manual');
}

function adHtml(ad: AdCreative | null, t: AppCtx['t']): string {
  if (!ad) return '';
  return `<div class="ad-card" data-ad-id="${esc(ad.id)}">
    <button class="ad-close" type="button" data-act="ad-dismiss" title="×">×</button>
    <div class="ad-sponsor">${esc(ad.sponsor)} · ${esc(t('ad.pro.title'))}</div>
    <div class="ad-body">${esc(t('ad.pro.body'))}</div>
    <a class="ad-cta" href="${esc(ad.url)}" target="_blank" rel="noopener">${esc(t('ad.pro.cta'))} →</a>
  </div>`;
}

function capturedCardHtml(ctx: AppCtx): string {
  const t = ctx.t;
  if (!state.captured.length) return '';
  const cards = state.captured.map((p, i) => {
    const rows = [
      ['jobs.field.company', p.address],
      ['jobs.field.location', p.phone],
      ['jobs.field.salary', p.hours],
      ['jobs.field.type', p.geo],
    ].map(([k, v]) => `<div class="job-fact"><span class="job-fact-k">${esc(t(k as Parameters<typeof t>[0]))}</span><span class="job-fact-v">${esc(v || t('jobs.field.unknown'))}</span></div>`).join('');
    const detail = state.showDetails ? `<div class="job-desc">${esc([p.kind && `Kind: ${p.kind}`, p.priceRange && `Price: ${p.priceRange}`, p.rating && `Rating: ${p.rating}`, p.url].filter(Boolean).join('\n'))}</div>` : '';
    return `<div class="job-card">
      <div class="job-head"><div class="job-title">${esc(p.name)}</div><div class="job-meta">${esc(state.capturedHost)} · ${esc(sourceLabel(p.source, t))}</div></div>
      <div class="job-facts">${rows}</div>${detail}<span class="capture-index">#${i + 1}</span>
    </div>`;
  }).join('');
  return `<div class="job-card found-head"><div class="job-title">${esc(t('jobs.foundHead'))} · ${state.captured.length}</div>${cards}</div>
    <button class="add-btn" type="button" data-act="add">${esc(t('jobs.addToList'))}</button>`;
}

function placeRowHtml(p: PlaceEntry, ctx: AppCtx): string {
  const t = ctx.t;
  return `<div class="job-row ${p.selected ? 'is-selected' : ''}" data-id="${esc(p.id)}">
    <button class="g-check" type="button" data-act="check" title="${esc(t('list.selectAll'))}">${p.selected ? '✓' : ''}</button>
    <div class="job-row-body">
      <div class="job-row-title">${esc(p.name)}</div>
      <div class="job-row-sub">${esc([p.kind, p.address, p.phone].filter(Boolean).join(' · ') || t('jobs.field.unknown'))}</div>
    </div>
    <button class="job-edit" type="button" data-act="edit" title="${esc(t('list.edit'))}">✎</button>
    <button class="g-remove" type="button" data-act="remove" title="${esc(t('list.remove'))}">×</button>
  </div>`;
}

function editRowHtml(p: PlaceEntry, ctx: AppCtx): string {
  const t = ctx.t;
  const fields = ['name', 'kind', 'address', 'phone', 'hours', 'geo', 'priceRange', 'rating', 'note'] as const;
  const labels: Record<string, string> = {
    name: t('jobs.field.title'), kind: 'Kind', address: t('jobs.field.company'),
    phone: t('jobs.field.location'), hours: t('jobs.field.salary'), geo: t('jobs.field.type'),
    priceRange: 'Price', rating: 'Rating', note: t('list.edit'),
  };
  return `<div class="job-row is-editing" data-id="${esc(p.id)}">
    <div class="edit-grid">
      ${fields.map((f) => `<label class="edit-field"><span>${esc(labels[f])}</span><input type="text" data-field="${f}" value="${esc(p[f])}" /></label>`).join('')}
    </div>
    <div class="edit-actions">
      <button class="primary-btn" type="button" data-act="save">${esc(t('list.save'))}</button>
      <button class="ghost-btn" type="button" data-act="cancel">${esc(t('list.cancel'))}</button>
    </div>
  </div>`;
}

let editingId: string | null = null;

function listBodyHtml(ctx: AppCtx): string {
  const t = ctx.t;
  const selected = state.list.places.filter((x) => x.selected);
  if (!state.list.places.length) {
    return `<div class="idle"><div class="idle-title">${esc(t('list.empty'))}</div><div class="idle-hint">${esc(t('list.emptyHint'))}</div></div>`;
  }
  const rows = state.list.places.map((p) => (editingId === p.id ? editRowHtml(p, ctx) : placeRowHtml(p, ctx))).join('');
  return `<div class="list-head"><div class="list-title">${esc(t('list.title'))}</div><div class="list-sub">${esc(t('list.fromJobs', { n: state.list.places.length }))}</div></div>
    <div class="job-list">${rows}</div>
    <div class="list-actions">
      <div class="action-row">
        <button class="ghost-btn" type="button" data-act="select-all">${esc(t('list.selectAll'))}</button>
        <button class="ghost-btn" type="button" data-act="deselect-all">${esc(t('list.deselectAll'))}</button>
        <button class="ghost-btn danger" type="button" data-act="clear">${esc(t('list.clear'))}</button>
      </div>
      <div class="action-row"><button class="primary-btn" type="button" data-act="export" ${selected.length < 1 ? 'disabled' : ''}>${esc(t('list.compare', { n: selected.length }))}</button></div>
      ${ctx.settings.manualEntry ? `<div class="manual-row"><input id="manual-input" type="text" placeholder="${esc(t('list.manualPlaceholder'))}" /><button class="ghost-btn" type="button" data-act="manual-add">${esc(t('list.manualAdd'))}</button></div>` : ''}
    </div>`;
}

function exportBodyHtml(ctx: AppCtx): string {
  const t = ctx.t;
  const selected = state.list.places.filter((x) => x.selected);
  const rows = selected.map((p, i) => `<div class="job-card export-card">
      <div class="job-head"><div class="job-title">${i + 1}. ${esc(p.name)}</div><div class="job-meta">${esc(sourceLabel(p.source, t))}</div></div>
      <div class="job-facts">
        <div class="job-fact"><span class="job-fact-k">${esc(t('jobs.field.company'))}</span><span class="job-fact-v">${esc(p.address || t('jobs.field.unknown'))}</span></div>
        <div class="job-fact"><span class="job-fact-k">${esc(t('jobs.field.location'))}</span><span class="job-fact-v">${esc(p.phone || t('jobs.field.unknown'))}</span></div>
        <div class="job-fact"><span class="job-fact-k">${esc(t('jobs.field.salary'))}</span><span class="job-fact-v">${esc(p.hours || t('jobs.field.unknown'))}</span></div>
        <div class="job-fact"><span class="job-fact-k">${esc(t('jobs.field.type'))}</span><span class="job-fact-v">${esc(p.geo || t('jobs.field.unknown'))}</span></div>
        <div class="job-fact"><span class="job-fact-k">${esc(t('jobs.field.date'))}</span><span class="job-fact-v">${esc(p.url || t('jobs.field.unknown'))}</span></div>
      </div>
    </div>`).join('');
  return `<div class="list-head"><div class="list-title">${esc(t('list.title'))}</div><div class="list-sub">${esc(t('list.fromJobs', { n: selected.length }))}</div></div>
    <div class="export-preview">${rows}</div>
    <div class="list-actions">
      <div class="action-row"><button class="ghost-btn" type="button" data-act="back">← ${esc(t('nav.list'))}</button></div>
      <div class="action-row">
        <button class="primary-btn" type="button" data-act="copy">${esc(t('list.copy'))}</button>
        <button class="ghost-btn" type="button" data-act="download-jsonld">${esc(t('list.downloadJsonld'))}</button>
        <button class="ghost-btn" type="button" data-act="download-csv">${esc(t('list.downloadCsv'))}</button>
        <button class="ghost-btn" type="button" data-act="download-md">${esc(t('list.downloadMd'))}</button>
        <button class="ghost-btn" type="button" data-act="print">${esc(t('list.print'))}</button>
      </div>
    </div>`;
}

function selectedPlaces(): PlaceEntry[] { return state.list.places.filter((x) => x.selected); }

async function download(text: string, mime: string, filename: string): Promise<void> {
  const blob = new Blob([text], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  await chrome.downloads.download({ url, filename, conflictAction: 'uniquify' });
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export async function mountList(root: HTMLElement, ctx: AppCtx): Promise<void> {
  const t = ctx.t;
  state.list = await getList();
  state.view = 'list';
  editingId = null;
  root.innerHTML = `
    <div class="grocery-toolbar">
      <button class="scan-btn" id="read-btn" type="button">${esc(t('jobs.capture'))}</button>
      <div class="tool-badges"><span class="tool-badge">${esc(t('jobs.badge.structured'))}</span><span class="tool-badge">${esc(t('jobs.badge.local'))}</span></div>
    </div>
    <div class="grocery-scroll" id="grocery-scroll"><div id="job-slot"></div><div id="list-slot"></div><div id="ad-slot"></div></div>`;

  const jobSlot = root.querySelector<HTMLElement>('#job-slot')!;
  const listSlot = root.querySelector<HTMLElement>('#list-slot')!;
  const adSlot = root.querySelector<HTMLElement>('#ad-slot')!;
  const readBtn = root.querySelector<HTMLButtonElement>('#read-btn')!;
  const scroll = root.querySelector<HTMLElement>('#grocery-scroll')!;

  function renderCaptured() { jobSlot.innerHTML = state.captured.length ? capturedCardHtml(ctx) : ''; }
  function renderList() {
    listSlot.innerHTML = state.view === 'export' ? exportBodyHtml(ctx) : listBodyHtml(ctx);
    readBtn.style.display = state.view === 'export' ? 'none' : '';
  }
  function noPlaceHtml() {
    return `<div class="no-job"><div class="idle-title">${esc(t('jobs.noJob'))}</div><div class="idle-hint">${esc(t('jobs.noJobHint'))}</div></div>`;
  }

  async function loadAd() {
    const ad = await pickAd('list-footer', ctx.settings.showAds);
    adSlot.innerHTML = adHtml(ad, t);
    if (ad) trackImpression(ad.id).catch(() => {});
  }
  await loadAd();
  renderCaptured();
  renderList();

  readBtn.addEventListener('click', async () => {
    if (state.capturing) return;
    state.capturing = true;
    readBtn.disabled = true;
    readBtn.textContent = t('jobs.capturing');
    const { data, error } = await readPage();
    readBtn.disabled = false;
    readBtn.textContent = t('jobs.recapture');
    state.capturing = false;
    if (!data) { state.error = error; state.captured = []; jobSlot.innerHTML = noPlaceHtml(); return; }
    const places = parsePlaces(data.jsonLd, data.microdataHtml, data.og, data.title, data.url);
    state.capturedHost = data.host;
    if (!places.length) { state.captured = []; jobSlot.innerHTML = noPlaceHtml(); return; }
    state.captured = places;
    state.showDetails = false;
    renderCaptured();
    scroll.scrollTop = 0;
  });

  scroll.addEventListener('click', async (e) => {
    const target = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
    if (!target) return;
    const act = target.dataset.act;
    if (act === 'add') {
      const { state: next, added } = await addPlaces(state.captured);
      state.list = next; renderList(); renderCaptured();
      ctx.toast(t(added ? 'jobs.added' : 'list.dupHint')); return;
    }
    if (act === 'check') {
      const id = target.closest<HTMLElement>('[data-id]')?.dataset.id;
      const p = state.list.places.find((x) => x.id === id);
      if (!id || !p) return;
      state.list = await setSelected(id, !p.selected); renderList(); return;
    }
    if (act === 'select-all' || act === 'deselect-all') { state.list = await setAllSelected(act === 'select-all'); renderList(); return; }
    if (act === 'remove') {
      const id = target.closest<HTMLElement>('[data-id]')?.dataset.id;
      if (!id) return; state.list = await removePlace(id); renderList(); return;
    }
    if (act === 'edit') { editingId = target.closest<HTMLElement>('[data-id]')?.dataset.id || null; renderList(); return; }
    if (act === 'cancel') { editingId = null; renderList(); return; }
    if (act === 'save') {
      const row = target.closest<HTMLElement>('[data-id]');
      const id = row?.dataset.id; if (!id) return;
      const patch: Record<string, string> = {};
      row?.querySelectorAll<HTMLInputElement>('input[data-field]').forEach((inp) => { patch[inp.dataset.field || ''] = inp.value; });
      state.list = await updatePlace(id, patch as Parameters<typeof updatePlace>[1]); editingId = null; renderList(); return;
    }
    if (act === 'clear') {
      if (!window.confirm(t('list.clearConfirm'))) return;
      await clearList(); state.list = { places: [], updatedAt: 0 }; editingId = null; renderList(); return;
    }
    if (act === 'manual-add') {
      const input = root.querySelector<HTMLInputElement>('#manual-input');
      const raw = input?.value.trim() || ''; if (!raw) return;
      const parts = raw.split(/\s*[—–|｜]\s*/).map((s) => s.trim()).filter(Boolean);
      const manual: PlaceSpec = {
        name: parts[0] || raw, kind: 'Place', address: parts[1] || '', phone: parts[2] || '',
        hours: '', geo: '', priceRange: '', rating: '', url: '', source: 'manual',
      };
      const { state: next, added } = await addPlaces([manual]);
      state.list = next; input!.value = ''; renderList(); ctx.toast(t(added ? 'jobs.added' : 'list.dupHint')); return;
    }
    if (act === 'export') {
      if (!selectedPlaces().length) { ctx.toast(t('list.compareEmpty')); return; }
      state.view = 'export'; renderList(); scroll.scrollTop = 0; return;
    }
    if (act === 'back') { state.view = 'list'; renderList(); return; }
    if (act === 'copy') {
      const text = toMarkdown(selectedPlaces(), ctx.lang);
      try { await navigator.clipboard.writeText(text); }
      catch {
        const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta);
        ta.select(); document.execCommand('copy'); ta.remove();
      }
      ctx.toast(t('list.copied')); return;
    }
    if (act === 'download-jsonld' || act === 'download-csv' || act === 'download-md') {
      const items = selectedPlaces();
      const isJson = act === 'download-jsonld'; const isCsv = act === 'download-csv';
      const text = isJson ? toJsonLd(items) : isCsv ? toCsv(items) : toMarkdown(items, ctx.lang);
      const mime = isJson ? 'application/ld+json' : 'text/plain';
      const ext = isJson ? 'jsonld' : isCsv ? 'csv' : 'md';
      await download(text, mime, `Extract Places/places.${ext}`);
      ctx.toast(t('list.downloaded')); return;
    }
    if (act === 'print') {
      const text = toMarkdown(selectedPlaces(), ctx.lang).replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const w = window.open('', '_blank');
      if (w) { w.document.write(`<html><head><title>${esc(t('list.title'))}</title></head><body><pre style="font:14px/1.6 system-ui;white-space:pre-wrap">${text}</pre></body></html>`); w.document.close(); w.print(); }
      return;
    }
    if (act === 'ad-dismiss') {
      const card = target.closest<HTMLElement>('[data-ad-id]');
      if (card?.dataset.adId) {
        await dismissAd(card.dataset.adId); card.remove();
        const ad = await pickAd('list-footer', ctx.settings.showAds);
        if (ad) trackClick(ad.id).catch(() => {});
      }
      return;
    }
    if (act === 'ad-cta') {
      const card = target.closest<HTMLElement>('[data-ad-id]');
      if (card?.dataset.adId) trackClick(card.dataset.adId).catch(() => {});
    }
  });
  (ctx as unknown as { _rerun?: () => void })._rerun = () => { renderList(); };
}
