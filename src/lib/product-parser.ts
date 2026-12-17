/**
 * Product 解析器。把页面里的 schema.org/Product / Offer / AggregateOffer
 * 以及规格表归一化成稳定的 ProductSpec 结构。零依赖、纯函数。
 *
 * 纪律：只读取已有数据，缺失字段留空，不推断、不生成内容。
 */

export interface SpecKV {
  key: string;
  value: string;
}

export interface ProductSpec {
  name: string;
  brand: string;
  price: string;
  availability: string;
  specs: SpecKV[];
  url: string;
  source: 'jsonld' | 'microdata' | 'og' | 'dom' | 'manual';
}

type Obj = Record<string, unknown>;

/** 递归找出所有 @type 含 Product 的对象，覆盖 @graph / @type 数组 / 顶层数组。 */
function findProducts(node: unknown, out: Obj[] = []): Obj[] {
  if (!node || typeof node !== 'object') return out;
  if (Array.isArray(node)) {
    for (const x of node) findProducts(x, out);
    return out;
  }
  const o = node as Obj;
  const t = o['@type'];
  const types = Array.isArray(t) ? t.map(String) : typeof t === 'string' ? [t] : [];
  if (types.some((x) => /^(product|productgroup|individualproduct|someproducts)$/i.test(x))) out.push(o);
  for (const key of ['@graph', 'mainEntity', 'item', 'hasVariant', 'hasPart']) {
    if (o[key]) findProducts(o[key], out);
  }
  return out;
}

function asText(v: unknown): string {
  if (v == null) return '';
  if (typeof v === 'string') return v.replace(/\s+/g, ' ').trim();
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  if (Array.isArray(v)) return v.map(asText).filter(Boolean).join(', ');
  if (typeof v === 'object') {
    const o = v as Obj;
    if (o['@value'] != null) return asText(o['@value']);
    if (o.value != null) return asText(o.value);
    if (o.name != null) return asText(o.name);
    if (o.text != null) return asText(o.text);
  }
  return '';
}

/** 品牌：字符串 / Brand / 数组。 */
function brandOf(v: unknown): string {
  if (v == null) return '';
  if (typeof v === 'string') return v.trim();
  if (Array.isArray(v)) return v.map(brandOf).filter(Boolean)[0] || '';
  if (typeof v === 'object') {
    const o = v as Obj;
    return asText(o.name) || asText(o.legalName) || '';
  }
  return '';
}

/** 价格：Offer / AggregateOffer / QuantitativeValue / 字符串。带币种，区间用 – 连接。 */
function priceOf(v: unknown): string {
  if (v == null) return '';
  if (typeof v === 'string') return v.trim();
  if (typeof v === 'number') return formatNum(v);
  if (Array.isArray(v)) return v.map(priceOf).filter(Boolean).join(' · ');
  if (typeof v === 'object') {
    const o = v as Obj;
    const currency = asText(o.priceCurrency) || asText(o.currency) || '';
    if (o.lowPrice != null || o.highPrice != null) {
      const lo = o.lowPrice != null ? formatNum(o.lowPrice) : '';
      const hi = o.highPrice != null ? formatNum(o.highPrice) : '';
      const range = lo && hi ? `${lo}–${hi}` : lo || hi;
      return [currency, range].filter(Boolean).join(' ');
    }
    if (o.minPrice != null || o.maxPrice != null) {
      const lo = o.minPrice != null ? formatNum(o.minPrice) : '';
      const hi = o.maxPrice != null ? formatNum(o.maxPrice) : '';
      const range = lo && hi ? `${lo}–${hi}` : lo || hi;
      return [currency, range].filter(Boolean).join(' ');
    }
    if (o.price != null) {
      const p = typeof o.price === 'object' ? priceOf(o.price) : formatNum(o.price);
      return [currency, p].filter(Boolean).join(' ');
    }
    if (o.value != null) return priceOf(o.value);
    return asText(o);
  }
  return '';
}

function formatNum(v: unknown): string {
  if (typeof v === 'number') return v.toLocaleString('en-US');
  return asText(v);
}

/** 供货状态：完整 URL 时取最后一段。 */
function availabilityOf(v: unknown): string {
  const s = asText(v);
  if (!s) return '';
  const m = s.match(/\/([^/]+)$/);
  return (m ? m[1] : s).replace(/([a-z])([A-Z])/g, '$1 $2');
}

/** 从 Product 对象里抽 additionalProperty / hasAttribute 规格。 */
function specsFromJsonLd(o: Obj): SpecKV[] {
  const out: SpecKV[] = [];
  const keys = ['additionalProperty', 'hasAttribute', 'extraData'];
  for (const key of keys) {
    const raw = o[key];
    if (!raw) continue;
    const arr = Array.isArray(raw) ? raw : [raw];
    for (const item of arr) {
      if (!item || typeof item !== 'object') continue;
      const p = item as Obj;
      const k = asText(p.name) || asText(p.propertyID);
      const v = asText(p.value) || asText(p.valueReference);
      if (k && v) out.push({ key: k, value: v });
    }
  }
  // 常见扁平字段也纳入规格
  const flat = ['color', 'material', 'model', 'sku', 'gtin', 'weight', 'width', 'height', 'depth'];
  for (const k of flat) {
    const v = asText(o[k]);
    if (v) out.push({ key: k, value: v });
  }
  return dedupeSpecs(out);
}

function dedupeSpecs(specs: SpecKV[]): SpecKV[] {
  const seen = new Set<string>();
  const out: SpecKV[] = [];
  for (const s of specs) {
    const key = normKey(s.key);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push({ key: s.key.trim(), value: s.value.trim() });
  }
  return out;
}

/** 规格键归一化：小写、去空格、去冒号/斜杠等分隔符，用于跨产品对齐。只做字面归一，不判同义。 */
export function normKey(key: string): string {
  return key.toLowerCase().replace(/[\s:_：·・\-–—/\\()（）]/g, '').trim();
}

function fromJsonLdText(text: string, fallbackUrl: string): ProductSpec | null {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  const products = findProducts(data);
  if (!products.length) return null;
  const p = products[0];
  const name = asText(p.name);
  if (!name) return null;
  const offer = p.offers ?? p.offer ?? p;
  return {
    name,
    brand: brandOf(p.brand),
    price: priceOf(offer),
    availability: availabilityOf((offer as Obj)?.availability ?? p.availability),
    specs: specsFromJsonLd(p),
    url: asText(p.url) || fallbackUrl,
    source: 'jsonld',
  };
}

/** 微数据回退。 */
function fromMicrodata(html: string, fallbackUrl: string): ProductSpec | null {
  if (!html) return null;
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const root = doc.querySelector('[itemtype*="schema.org/Product"]');
  if (!root) return null;
  const prop = (name: string) =>
    Array.from(root.querySelectorAll(`[itemprop~="${name}"]`))
      .map((el) => (el.getAttribute('content') || el.textContent || '').trim())
      .filter(Boolean);
  const name = prop('name')[0] || '';
  if (!name) return null;
  return {
    name,
    brand: brandOf(prop('brand')[0]),
    price: priceOf(prop('price')[0]),
    availability: availabilityOf(prop('availability')[0]),
    specs: dedupeSpecs(
      Array.from(root.querySelectorAll('[itemprop~="additionalProperty"]')).map((el) => ({
        key: (el.querySelector('[itemprop~="name"]')?.textContent || '').trim(),
        value: (el.querySelector('[itemprop~="value"]')?.textContent || '').trim(),
      })).filter((s) => s.key && s.value),
    ),
    url: prop('url')[0] || fallbackUrl,
    source: 'microdata',
  };
}

/** OpenGraph 回退：og:title + product:price。 */
function fromOg(og: Record<string, string>, pageTitle: string, pageUrl: string): ProductSpec | null {
  const name = og['og:title'] || pageTitle || '';
  if (!name) return null;
  const price = og['product:price:amount']
    ? `${og['product:price:currency'] || ''} ${og['product:price:amount']}`.trim()
    : '';
  return {
    name,
    brand: og['product:brand'] || '',
    price,
    availability: og['product:availability'] || '',
    specs: [],
    url: og['og:url'] || pageUrl,
    source: 'og',
  };
}

/** DOM 启发式回退：抓页面里的规格表 <table> / <dl> / 参数列表。 */
function fromDom(candidates: string[], pageTitle: string, pageUrl: string): ProductSpec | null {
  for (const html of candidates) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const specs: SpecKV[] = [];
    // <table> 两列：左键右值
    for (const tr of Array.from(doc.querySelectorAll('tr'))) {
      const cells = Array.from(tr.querySelectorAll('th,td')).map((c) => (c.textContent || '').trim());
      if (cells.length >= 2 && cells[0] && cells[1]) specs.push({ key: cells[0], value: cells[1] });
    }
    // <dl> dt/dd
    const dts = Array.from(doc.querySelectorAll('dt'));
    for (const dt of dts) {
      const dd = dt.nextElementSibling;
      const k = (dt.textContent || '').trim();
      const v = (dd?.textContent || '').trim();
      if (k && v && dd?.tagName === 'DD') specs.push({ key: k, value: v });
    }
    // "键: 值" 行
    const text = (doc.body?.textContent || '');
    for (const line of text.split(/\n+/)) {
      const m = line.match(/^\s*([^:：]{2,30})[:：]\s*(.{1,120})\s*$/);
      if (m) specs.push({ key: m[1], value: m[2] });
    }
    const deduped = dedupeSpecs(specs);
    if (!deduped.length) continue;
    // 产品名从候选容器的 h1/h2 或传入的页面标题取
    const titleEl = doc.querySelector('h1, h2, [class*="title" i]');
    const name = (titleEl?.textContent || '').trim() || pageTitle;
    if (!name) continue;
    return { name: name.slice(0, 200), brand: '', price: '', availability: '', specs: deduped.slice(0, 80), url: pageUrl, source: 'dom' };
  }
  return null;
}

/** 主入口：JSON-LD → 微数据 → OpenGraph → DOM 规格表。 */
export function parseProduct(
  jsonLd: string[],
  microdataHtml: string,
  og: Record<string, string>,
  domCandidates: string[],
  pageTitle: string,
  pageUrl: string,
): ProductSpec | null {
  for (const text of jsonLd) {
    const p = fromJsonLdText(text, pageUrl);
    if (p) return p;
  }
  const md = fromMicrodata(microdataHtml, pageUrl);
  if (md) return md;
  const dom = fromDom(domCandidates, pageTitle, pageUrl);
  if (dom) return dom;
  return fromOg(og, pageTitle, pageUrl);
}
