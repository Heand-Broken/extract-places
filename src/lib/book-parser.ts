/**
 * Book 解析器。把页面里的 schema.org/Book、微数据与 OpenGraph 图书元数据
 * 归一化成稳定的 BookSpec 结构。零依赖、纯函数。
 * 纪律：只读取已有数据，缺失字段留空，不推断、不生成内容。
 */

export interface BookSpec {
  title: string;
  authors: string;
  isbn: string;
  publisher: string;
  published: string;
  language: string;
  pages: string;
  genre: string;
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

function findBooks(node: unknown, out: Obj[] = []): Obj[] {
  if (!node || typeof node !== 'object') return out;
  if (Array.isArray(node)) { for (const x of node) findBooks(x, out); return out; }
  const o = node as Obj;
  const t = o['@type'];
  const types = Array.isArray(t) ? t.map(String) : typeof t === 'string' ? [t] : [];
  if (types.some((x) => /^(book|ebook|audiobook|creativework)$/i.test(x.trim()))) out.push(o);
  for (const key of ['@graph', 'mainEntity', 'item', 'hasPart']) if (o[key]) findBooks(o[key], out);
  return out;
}

function isbnOf(v: unknown): string {
  if (v == null) return '';
  if (Array.isArray(v)) return v.map(isbnOf).filter(Boolean)[0] || '';
  if (typeof v === 'object') {
    const o = v as Obj;
    return asText(o.value) || asText(o.isbn) || asText(o.identifier) || '';
  }
  return asText(v);
}

function fromObj(o: Obj, fallbackUrl: string, source: BookSpec['source']): BookSpec | null {
  const title = asText(o.name) || asText(o.headline) || '';
  if (!title) return null;
  const authors = asText(o.author) || asText(o.creator) || asText(o.contributor) || '';
  const publisher = asText(o.publisher);
  const published = asText(o.datePublished) || asText(o.publicationDate) || '';
  const pages = asText(o.numberOfPages);
  const genre = asText(o.genre);
  return {
    title,
    authors,
    isbn: isbnOf(o.isbn) || isbnOf(o.identifier),
    publisher,
    published,
    language: asText(o.inLanguage),
    pages,
    genre,
    url: asText(o.url) || fallbackUrl,
    source,
  };
}

function fromJsonLdText(text: string, fallbackUrl: string): BookSpec[] {
  let data: unknown;
  try { data = JSON.parse(text); } catch { return []; }
  return findBooks(data).map((o) => fromObj(o, fallbackUrl, 'jsonld')).filter((x): x is BookSpec => !!x);
}

function fromMicrodata(html: string, fallbackUrl: string): BookSpec[] {
  if (!html) return [];
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const roots = Array.from(doc.querySelectorAll('[itemtype*="schema.org/Book"],[itemtype*="schema.org/EBook"],[itemtype*="schema.org/E Book"],[itemtype*="schema.org/AudioBook"]'));
  const out: BookSpec[] = [];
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
      authors: prop('author'),
      isbn: prop('isbn'),
      publisher: prop('publisher'),
      published: prop('datePublished'),
      language: prop('inLanguage'),
      pages: prop('numberOfPages'),
      genre: prop('genre'),
      url: prop('url') || fallbackUrl,
      source: 'microdata',
    });
  }
  return out;
}

function fromOg(og: Record<string, string>, pageTitle: string, pageUrl: string): BookSpec | null {
  const title = og['og:title'] || pageTitle || '';
  if (!title) return null;
  const authors = og['books:author'] || og['article:author'] || '';
  const isbn = og['books:isbn'] || '';
  const publisher = og['books:publisher'] || '';
  if (!authors && !isbn && !publisher) return null;
  return {
    title, authors, isbn, publisher,
    published: og['books:release_date'] || '',
    language: '', pages: '', genre: '',
    url: og['og:url'] || pageUrl,
    source: 'og',
  };
}

/** DOM 回退：抓页面中明显的 ISBN / 作者 / 出版社标签，不猜正文。 */
function fromDom(candidates: string[], pageTitle: string, pageUrl: string): BookSpec | null {
  for (const html of candidates) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const text = (doc.body?.textContent || '').replace(/\s+/g, ' ');
    const isbn = text.match(/\b(?:ISBN(?:-1[03])?:?\s*)?(97[89][-\s]?\d{1,5}[-\s]?\d{2,8}[-\s]?\d)\b/i)?.[1] || '';
    if (!isbn) continue;
    return {
      title: (doc.querySelector('h1')?.textContent || '').trim() || pageTitle,
      authors: '', isbn, publisher: '', published: '', language: '', pages: '', genre: '',
      url: pageUrl,
      source: 'dom',
    };
  }
  return null;
}

function dedupe(specs: BookSpec[]): BookSpec[] {
  const out: BookSpec[] = [];
  const keyOf = (s: BookSpec) => {
    const isbn = s.isbn.replace(/[-\s]/g, '');
    if (isbn) return `isbn:${isbn}`;
    return `url:${s.url.replace(/[?#].*$/, '')}|${s.title.toLowerCase()}`;
  };
  for (const s of specs) {
    const k = keyOf(s);
    const idx = out.findIndex((x) => keyOf(x) === k);
    if (idx < 0) { out.push(s); continue; }
    const cur = out[idx];
    out[idx] = {
      title: cur.title || s.title, authors: cur.authors || s.authors,
      isbn: cur.isbn || s.isbn, publisher: cur.publisher || s.publisher,
      published: cur.published || s.published, language: cur.language || s.language,
      pages: cur.pages || s.pages, genre: cur.genre || s.genre,
      url: cur.url || s.url, source: cur.source,
    };
  }
  return out;
}

export function parseBooks(
  jsonLd: string[],
  microdataHtml: string,
  og: Record<string, string>,
  domCandidates: string[],
  pageTitle: string,
  pageUrl: string,
): BookSpec[] {
  const all: BookSpec[] = [];
  for (const text of jsonLd) all.push(...fromJsonLdText(text, pageUrl));
  all.push(...fromMicrodata(microdataHtml, pageUrl));
  const ogBook = fromOg(og, pageTitle, pageUrl);
  if (ogBook) all.push(ogBook);
  const domBook = fromDom(domCandidates, pageTitle, pageUrl);
  if (domBook) all.push(domBook);
  return dedupe(all).slice(0, 100);
}
