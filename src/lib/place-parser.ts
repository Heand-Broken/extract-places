/**
 * Place 解析器。把页面里的 schema.org/Place / LocalBusiness / Restaurant，
 * 微数据与 OpenGraph 地点/商户元数据归一化成稳定的 PlaceSpec 结构。
 * 零依赖、纯函数。纪律：只读取已有数据，缺失字段留空，不推断、不生成内容。
 */

export interface PlaceSpec {
  name: string;
  kind: string;
  address: string;
  phone: string;
  hours: string;
  geo: string;
  priceRange: string;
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

function findPlaces(node: unknown, out: Obj[] = []): Obj[] {
  if (!node || typeof node !== 'object') return out;
  if (Array.isArray(node)) { for (const x of node) findPlaces(x, out); return out; }
  const o = node as Obj;
  const t = o['@type'];
  const types = Array.isArray(t) ? t.map(String) : typeof t === 'string' ? [t] : [];
  if (types.some((x) => /^(place|localbusiness|restaurant|cafeorcoffeeshop|barorpub|store|hotel|touristattraction|geographiclocation)$/i.test(x.trim()))) out.push(o);
  for (const key of ['@graph', 'mainEntity', 'item', 'hasPart', 'branchOf', 'location']) if (o[key]) findPlaces(o[key], out);
  return out;
}

function addressOf(v: unknown): string {
  if (v == null) return '';
  if (typeof v === 'string') return v.trim();
  if (Array.isArray(v)) return v.map(addressOf).filter(Boolean).join('; ');
  if (typeof v === 'object') {
    const o = v as Obj;
    return [
      asText(o.streetAddress),
      [asText(o.addressLocality), asText(o.addressRegion)].filter(Boolean).join(' '),
      asText(o.postalCode),
      asText(o.addressCountry),
    ].filter(Boolean).join(', ');
  }
  return '';
}

function geoOf(v: unknown): string {
  if (v == null) return '';
  if (typeof v === 'string') return v.trim();
  if (Array.isArray(v)) return v.map(geoOf).filter(Boolean)[0] || '';
  if (typeof v === 'object') {
    const o = v as Obj;
    const lat = asText(o.latitude);
    const lng = asText(o.longitude);
    return lat && lng ? `${lat}, ${lng}` : lat || lng;
  }
  return '';
}

function hoursOf(v: unknown): string {
  if (v == null) return '';
  if (typeof v === 'string') return v.trim();
  if (Array.isArray(v)) return v.map(hoursOf).filter(Boolean).join('; ');
  if (typeof v === 'object') {
    const o = v as Obj;
    const day = asText(o.dayOfWeek);
    const opens = asText(o.opens);
    const closes = asText(o.closes);
    return [day, opens && closes ? `${opens}–${closes}` : opens || closes].filter(Boolean).join(' ');
  }
  return '';
}

function ratingOf(v: unknown): string {
  if (v == null) return '';
  if (typeof v === 'string' || typeof v === 'number') return String(v);
  if (Array.isArray(v)) return v.map(ratingOf).filter(Boolean)[0] || '';
  if (typeof v === 'object') {
    const o = v as Obj;
    const value = asText(o.ratingValue) || asText(o.value);
    const best = asText(o.bestRating);
    const count = asText(o.reviewCount) || asText(o.ratingCount);
    let s = best && value ? `${value}/${best}` : value;
    if (count) s += ` (${count})`;
    return s;
  }
  return '';
}

function fromObj(o: Obj, fallbackUrl: string, source: PlaceSpec['source']): PlaceSpec | null {
  const name = asText(o.name) || asText(o.legalName) || '';
  if (!name) return null;
  const t = o['@type'];
  const type = Array.isArray(t) ? t.map(String)[0] : typeof t === 'string' ? t : '';
  return {
    name,
    kind: type || 'Place',
    address: addressOf(o.address),
    phone: asText(o.telephone) || asText(o.phone),
    hours: hoursOf(o.openingHoursSpecification) || hoursOf(o.openingHours),
    geo: geoOf(o.geo),
    priceRange: asText(o.priceRange),
    rating: ratingOf(o.aggregateRating) || ratingOf(o.rating),
    url: asText(o.url) || fallbackUrl,
    source,
  };
}

function fromJsonLdText(text: string, fallbackUrl: string): PlaceSpec[] {
  let data: unknown;
  try { data = JSON.parse(text); } catch { return []; }
  return findPlaces(data).map((o) => fromObj(o, fallbackUrl, 'jsonld')).filter((x): x is PlaceSpec => !!x);
}

function fromMicrodata(html: string, fallbackUrl: string): PlaceSpec[] {
  if (!html) return [];
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const roots = Array.from(doc.querySelectorAll('[itemtype*="schema.org/Place"],[itemtype*="schema.org/LocalBusiness"],[itemtype*="schema.org/Restaurant"]'));
  const out: PlaceSpec[] = [];
  for (const root of roots) {
    const prop = (name: string) => {
      const v = Array.from(root.querySelectorAll(`[itemprop~="${name}"]`))
        .map((el) => (el.getAttribute('content') || el.textContent || '').trim())
        .filter(Boolean);
      return v[0] || '';
    };
    const name = prop('name');
    if (!name) continue;
    const lat = prop('latitude');
    const lng = prop('longitude');
    out.push({
      name,
      kind: (root.getAttribute('itemtype') || '').split('/').pop() || 'Place',
      address: prop('address') || prop('streetAddress'),
      phone: prop('telephone') || prop('phone'),
      hours: prop('openingHours') || prop('opens'),
      geo: lat && lng ? `${lat}, ${lng}` : '',
      priceRange: prop('priceRange'),
      rating: prop('ratingValue'),
      url: prop('url') || fallbackUrl,
      source: 'microdata',
    });
  }
  return out;
}

function fromOg(og: Record<string, string>, pageTitle: string, pageUrl: string): PlaceSpec | null {
  const name = og['og:title'] || pageTitle || '';
  if (!name) return null;
  const address = [
    og['business:contact_data:street_address'],
    og['business:contact_data:locality'],
    og['business:contact_data:region'],
    og['business:contact_data:postal_code'],
    og['business:contact_data:country_name'],
  ].filter(Boolean).join(', ');
  const lat = og['place:location:latitude'] || '';
  const lng = og['place:location:longitude'] || '';
  const phone = og['business:contact_data:phone_number'] || '';
  const priceRange = og['restaurant:price_range'] || '';
  if (!address && !lat && !lng && !phone && !priceRange) return null;
  return {
    name, kind: 'Place', address, phone, hours: '',
    geo: lat && lng ? `${lat}, ${lng}` : '', priceRange, rating: '',
    url: og['og:url'] || pageUrl, source: 'og',
  };
}

function dedupe(specs: PlaceSpec[]): PlaceSpec[] {
  const out: PlaceSpec[] = [];
  const keyOf = (s: PlaceSpec) => {
    const a = s.address.replace(/\s+/g, '').toLowerCase();
    if (a) return `addr:${a}|${s.name.toLowerCase()}`;
    return `url:${s.url.replace(/[?#].*$/, '').replace(/\/$/, '')}|${s.name.toLowerCase()}`;
  };
  for (const s of specs) {
    const k = keyOf(s);
    const idx = out.findIndex((x) => keyOf(x) === k);
    if (idx < 0) { out.push(s); continue; }
    const cur = out[idx];
    out[idx] = {
      name: cur.name || s.name, kind: cur.kind || s.kind, address: cur.address || s.address,
      phone: cur.phone || s.phone, hours: cur.hours || s.hours, geo: cur.geo || s.geo,
      priceRange: cur.priceRange || s.priceRange, rating: cur.rating || s.rating,
      url: cur.url || s.url, source: cur.source,
    };
  }
  return out;
}

export function parsePlaces(
  jsonLd: string[],
  microdataHtml: string,
  og: Record<string, string>,
  pageTitle: string,
  pageUrl: string,
): PlaceSpec[] {
  const all: PlaceSpec[] = [];
  for (const text of jsonLd) all.push(...fromJsonLdText(text, pageUrl));
  all.push(...fromMicrodata(microdataHtml, pageUrl));
  const ogPlace = fromOg(og, pageTitle, pageUrl);
  if (ogPlace) all.push(ogPlace);
  return dedupe(all).slice(0, 100);
}
