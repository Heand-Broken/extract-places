/**
 * Media 解析器。把页面里的 schema.org/Movie / TVSeries / TVEpisode、
 * 微数据与 OpenGraph 影视元数据归一化成稳定的 MediaSpec 结构。
 * 零依赖、纯函数。纪律：只读取已有数据，缺失字段留空，不推断、不生成内容。
 */

export interface MediaSpec {
  title: string;
  kind: string;
  year: string;
  director: string;
  actors: string;
  genre: string;
  duration: string;
  rating: string;
  url: string;
  source: 'jsonld' | 'microdata' | 'og' | 'dom' | 'manual';
}

type Obj = Record<string, unknown>;

function asText(v: unknown): string {
  if (v == null) return '';
  if (typeof v === 'string') return v.replace(/\s+/g, ' ').trim();
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  if (Array.isArray(v)) return v.map(asText).filter(Boolean).join(', ');
  if (typeof v === 'object') {
    const o = v as Obj;
    for (const k of ['@value', 'value', 'name', 'text']) if (o[k] != null) return asText(o[k]);
  }
  return '';
}

function findMedia(node: unknown, out: Obj[] = []): Obj[] {
  if (!node || typeof node !== 'object') return out;
  if (Array.isArray(node)) { for (const x of node) findMedia(x, out); return out; }
  const o = node as Obj;
  const t = o['@type'];
  const types = Array.isArray(t) ? t.map(String) : typeof t === 'string' ? [t] : [];
  if (types.some((x) => /^(movie|tvseries|TVEpisode|tvseason|film)$/i.test(x.trim()))) out.push(o);
  for (const key of ['@graph', 'mainEntity', 'item', 'hasPart', 'episode']) if (o[key]) findMedia(o[key], out);
  return out;
}

function ratingOf(v: unknown): string {
  if (v == null) return '';
  if (typeof v === 'string' || typeof v === 'number') return String(v);
  if (Array.isArray(v)) return v.map(ratingOf).filter(Boolean)[0] || '';
  if (typeof v === 'object') {
    const o = v as Obj;
    const value = asText(o.ratingValue) || asText(o.value);
    const best = asText(o.bestRating);
    return best && value ? `${value}/${best}` : value;
  }
  return '';
}

function durationOf(v: unknown): string {
  if (v == null) return '';
  if (typeof v === 'string') return v.trim();
  if (typeof v === 'object') {
    const o = v as Obj;
    return asText(o.value) || asText(o.elapsedTime) || '';
  }
  return asText(v);
}

function fromObj(o: Obj, fallbackUrl: string, source: MediaSpec['source']): MediaSpec | null {
  const title = asText(o.name) || asText(o.headline) || '';
  if (!title) return null;
  const t = o['@type'];
  const type = Array.isArray(t) ? t.map(String)[0] : typeof t === 'string' ? t : '';
  return {
    title,
    kind: type || 'Movie',
    year: asText(o.datePublished) || asText(o.copyrightYear) || '',
    director: asText(o.director),
    actors: asText(o.actor),
    genre: asText(o.genre),
    duration: durationOf(o.duration),
    rating: ratingOf(o.aggregateRating) || ratingOf(o.rating),
    url: asText(o.url) || fallbackUrl,
    source,
  };
}

function fromJsonLdText(text: string, fallbackUrl: string): MediaSpec[] {
  let data: unknown;
  try { data = JSON.parse(text); } catch { return []; }
  return findMedia(data).map((o) => fromObj(o, fallbackUrl, 'jsonld')).filter((x): x is MediaSpec => !!x);
}

function fromMicrodata(html: string, fallbackUrl: string): MediaSpec[] {
  if (!html) return [];
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const roots = Array.from(doc.querySelectorAll('[itemtype*="schema.org/Movie"],[itemtype*="schema.org/TVSeries"],[itemtype*="schema.org/TVEpisode"]'));
  const out: MediaSpec[] = [];
  for (const root of roots) {
    const prop = (name: string) => {
      const v = Array.from(root.querySelectorAll(`[itemprop~="${name}"]`))
        .map((el) => (el.getAttribute('content') || el.textContent || '').trim())
        .filter(Boolean);
      return v[0] || '';
    };
    const title = prop('name');
    if (!title) continue;
    out.push({
      title,
      kind: (root.getAttribute('itemtype') || '').split('/').pop() || 'Movie',
      year: prop('datePublished'),
      director: prop('director'),
      actors: prop('actor'),
      genre: prop('genre'),
      duration: prop('duration'),
      rating: prop('ratingValue'),
      url: prop('url') || fallbackUrl,
      source: 'microdata',
    });
  }
  return out;
}

function fromOg(og: Record<string, string>, pageTitle: string, pageUrl: string): MediaSpec | null {
  const title = og['og:title'] || pageTitle || '';
  if (!title) return null;
  const director = og['video:director'] || '';
  const actors = og['video:actor'] || '';
  const genre = og['video:genre'] || '';
  const duration = og['video:duration'] || '';
  if (!director && !actors && !genre && !duration) return null;
  return {
    title, kind: og['video:type'] || 'Movie', year: og['video:release_date'] || '',
    director, actors, genre, duration, rating: '',
    url: og['og:url'] || pageUrl, source: 'og',
  };
}

function dedupe(specs: MediaSpec[]): MediaSpec[] {
  const out: MediaSpec[] = [];
  const keyOf = (s: MediaSpec) => `url:${s.url.replace(/[?#].*$/, '').replace(/\/$/, '')}|${s.title.toLowerCase()}`;
  for (const s of specs) {
    const k = keyOf(s);
    const idx = out.findIndex((x) => keyOf(x) === k);
    if (idx < 0) { out.push(s); continue; }
    const cur = out[idx];
    out[idx] = {
      title: cur.title || s.title, kind: cur.kind || s.kind, year: cur.year || s.year,
      director: cur.director || s.director, actors: cur.actors || s.actors,
      genre: cur.genre || s.genre, duration: cur.duration || s.duration,
      rating: cur.rating || s.rating, url: cur.url || s.url, source: cur.source,
    };
  }
  return out;
}

export function parseMedia(
  jsonLd: string[],
  microdataHtml: string,
  og: Record<string, string>,
  pageTitle: string,
  pageUrl: string,
): MediaSpec[] {
  const all: MediaSpec[] = [];
  for (const text of jsonLd) all.push(...fromJsonLdText(text, pageUrl));
  all.push(...fromMicrodata(microdataHtml, pageUrl));
  const ogMedia = fromOg(og, pageTitle, pageUrl);
  if (ogMedia) all.push(ogMedia);
  return dedupe(all).slice(0, 100);
}
