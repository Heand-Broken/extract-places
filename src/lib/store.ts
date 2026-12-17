/** 地点清单的本地持久化。所有数据留在本机 chrome.storage.local。 */
import type { PlaceSpec } from './place-parser';

export interface PlaceEntry extends PlaceSpec {
  id: string;
  selected: boolean;
  note: string;
  addedAt: number;
}

export interface ListState {
  places: PlaceEntry[];
  updatedAt: number;
}

const KEY = 'places-list';
const EMPTY: ListState = { places: [], updatedAt: 0 };

export async function getList(): Promise<ListState> {
  const got = await chrome.storage.local.get(KEY);
  const raw = got[KEY] as ListState | undefined;
  if (!raw || !Array.isArray(raw.places)) return { ...EMPTY, places: [] };
  return raw;
}

export async function saveList(state: ListState): Promise<void> {
  await chrome.storage.local.set({ [KEY]: { ...state, updatedAt: Date.now() } });
}

function makeId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function identity(p: PlaceSpec): string {
  const a = p.address.replace(/\s+/g, '').toLowerCase();
  if (a) return `addr:${a}|${p.name.toLowerCase()}`;
  return `url:${p.url.replace(/[?#].*$/, '').replace(/\/$/, '')}|${p.name.toLowerCase()}`;
}

export async function addPlaces(specs: PlaceSpec[]): Promise<{ state: ListState; added: number }> {
  const cur = await getList();
  const keys = new Set(cur.places.map(identity));
  const next = [...cur.places];
  let added = 0;
  for (const s of specs) {
    const k = identity(s);
    if (keys.has(k)) continue;
    keys.add(k);
    next.push({ ...s, id: makeId(), selected: true, note: '', addedAt: Date.now() });
    added++;
  }
  const state: ListState = { places: next, updatedAt: Date.now() };
  if (added) await saveList(state);
  return { state, added };
}

export async function setSelected(id: string, selected: boolean): Promise<ListState> {
  const cur = await getList();
  const next = { ...cur, places: cur.places.map((x) => (x.id === id ? { ...x, selected } : x)) };
  await saveList(next);
  return next;
}

export async function setAllSelected(selected: boolean): Promise<ListState> {
  const cur = await getList();
  const next = { ...cur, places: cur.places.map((x) => ({ ...x, selected })) };
  await saveList(next);
  return next;
}

export async function updatePlace(id: string, patch: Partial<PlaceSpec> & { note?: string }): Promise<ListState> {
  const cur = await getList();
  const next = { ...cur, places: cur.places.map((x) => (x.id === id ? { ...x, ...patch } : x)) };
  await saveList(next);
  return next;
}

export async function removePlace(id: string): Promise<ListState> {
  const cur = await getList();
  const next = { ...cur, places: cur.places.filter((x) => x.id !== id) };
  await saveList(next);
  return next;
}

export async function clearList(): Promise<void> {
  await saveList({ places: [], updatedAt: 0 });
}
