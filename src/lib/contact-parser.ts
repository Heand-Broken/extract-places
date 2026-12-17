/**
 * Contact 解析器。把页面里的 schema.org/Person/Organization/ContactPoint、
 * 微数据、vCard 片段与 mailto:/tel: 链接归一化成稳定的 ContactSpec 结构。
 * 零依赖、纯函数。纪律：只读取已有数据，缺失字段留空，不推断、不生成内容。
 */

export interface ContactSpec {
  name: string;
  org: string;
  role: string;
  email: string;
  phone: string;
  url: string;
  address: string;
  source: 'jsonld' | 'microdata' | 'vcard' | 'link' | 'dom' | 'manual';
}

type Obj = Record<string, unknown>;

function asText(v: unknown): string {
  if (v == null) return '';
  if (typeof v === 'string') return v.replace(/\s+/g, ' ').trim();
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  if (Array.isArray(v)) return v.map(asText).filter(Boolean).join(', ');
  if (typeof v === 'object') {
    const o = v as Obj;
    for (const k of ['@value', 'value', 'name', 'text', 'email', 'telephone']) {
      if (o[k] != null) return asText(o[k]);
    }
  }
  return '';
}

function isContactType(type: string): boolean {
  return /^(person|organization|contactpoint|localbusiness|corporation|ngo|educationalorganization|governmentorganization)$/i.test(type);
}

/** 递归找出所有联系人对象，覆盖 @graph / @type 数组 / 顶层数组。 */
function findContacts(node: unknown, out: Obj[] = []): Obj[] {
  if (!node || typeof node !== 'object') return out;
  if (Array.isArray(node)) {
    for (const x of node) findContacts(x, out);
    return out;
  }
  const o = node as Obj;
  const t = o['@type'];
  const types = Array.isArray(t) ? t.map(String) : typeof t === 'string' ? [t] : [];
  if (types.some(isContactType)) out.push(o);
  for (const key of ['@graph', 'mainEntity', 'item', 'member', 'employee', 'contactPoint', 'contactPoints', 'founder', 'author']) {
    if (o[key]) findContacts(o[key], out);
  }
  return out;
}

function addressOf(v: unknown): string {
  if (v == null) return '';
  if (typeof v === 'string') return v.trim();
  if (Array.isArray(v)) return v.map(addressOf).filter(Boolean).join('; ');
  if (typeof v === 'object') {
    const o = v as Obj;
    const parts = [
      asText(o.streetAddress),
      [asText(o.addressLocality), asText(o.addressRegion)].filter(Boolean).join(' '),
      asText(o.postalCode),
      asText(o.addressCountry),
    ].filter(Boolean);
    return parts.join(', ');
  }
  return '';
}

function fromObj(o: Obj, fallbackUrl: string, source: ContactSpec['source']): ContactSpec | null {
  const name = asText(o.name) || asText(o.legalName) || asText(o.alternateName) || '';
  const email = asText(o.email);
  const phone = asText(o.telephone) || asText(o.phone);
  const org = asText(o.worksFor) || asText(o.affiliation) || asText(o.memberOf) || asText(o.organization) || '';
  const role = asText(o.jobTitle) || asText(o.position) || asText(o.contactType) || '';
  const url = asText(o.url) || fallbackUrl;
  const address = addressOf(o.address);
  if (!name && !email && !phone && !org) return null;
  return {
    name: name || email || phone || org,
    org,
    role,
    email,
    phone,
    url,
    address,
    source,
  };
}

function fromJsonLdText(text: string, fallbackUrl: string): ContactSpec[] {
  let data: unknown;
  try { data = JSON.parse(text); } catch { return []; }
  return findContacts(data)
    .map((o) => fromObj(o, fallbackUrl, 'jsonld'))
    .filter((x): x is ContactSpec => !!x);
}

/** 微数据回退：Person / Organization / ContactPoint 根节点。 */
function fromMicrodata(html: string, fallbackUrl: string): ContactSpec[] {
  if (!html) return [];
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const roots = Array.from(doc.querySelectorAll('[itemtype*="schema.org/Person"],[itemtype*="schema.org/Organization"],[itemtype*="schema.org/ContactPoint"]'));
  const out: ContactSpec[] = [];
  for (const root of roots) {
    const prop = (name: string) => {
      const v = Array.from(root.querySelectorAll(`[itemprop~="${name}"]`))
        .map((el) => (el.getAttribute('content') || el.textContent || '').trim())
        .filter(Boolean);
      return v[0] || '';
    };
    const spec: ContactSpec = {
      name: prop('name') || prop('legalName') || '',
      org: prop('worksFor') || prop('affiliation') || prop('organization') || '',
      role: prop('jobTitle') || prop('contactType') || '',
      email: prop('email'),
      phone: prop('telephone') || prop('phone'),
      url: prop('url') || fallbackUrl,
      address: prop('address'),
      source: 'microdata',
    };
    if (spec.name || spec.email || spec.phone || spec.org) out.push(spec);
  }
  return out;
}

/** vCard 文本回退：只解析行数足够像 vCard 的片段。 */
function fromVCard(text: string, fallbackUrl: string): ContactSpec[] {
  if (!/BEGIN:VCARD/i.test(text)) return [];
  const get = (key: string): string => {
    const m = text.match(new RegExp(`^${key}(?:;[^:\\n]*)?:(.+)$`, 'im'));
    return m ? m[1].trim().replace(/\\n/gi, '\n') : '';
  };
  const name = get('FN') || get('N').replace(/;/g, ' ').trim();
  if (!name && !get('EMAIL') && !get('TEL')) return [];
  return [{
    name,
    org: get('ORG').replace(/;/g, ' ').trim(),
    role: get('TITLE'),
    email: get('EMAIL'),
    phone: get('TEL'),
    url: get('URL') || fallbackUrl,
    address: get('ADR').replace(/;/g, ', ').trim(),
    source: 'vcard',
  }];
}

/** mailto:/tel: 链接回退，按邮箱/电话分组，不生成姓名。 */
function fromLinks(html: string, pageTitle: string, pageUrl: string): ContactSpec[] {
  if (!html) return [];
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const out: ContactSpec[] = [];
  const seen = new Set<string>();
  for (const a of Array.from(doc.querySelectorAll('a[href]'))) {
    const href = a.getAttribute('href') || '';
    let email = '';
    let phone = '';
    if (/^mailto:/i.test(href)) email = decodeURIComponent(href.slice(7)).split('?')[0].trim();
    if (/^tel:/i.test(href)) phone = decodeURIComponent(href.slice(4)).trim();
    const key = email || phone;
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push({
      name: '',
      org: pageTitle || '',
      role: '',
      email,
      phone,
      url: pageUrl,
      address: '',
      source: 'link',
    });
  }
  return out;
}

/** 合并同一实体：按 email / phone / name+org 去重，保留更多信息，不生成新内容。 */
function dedupe(specs: ContactSpec[]): ContactSpec[] {
  const out: ContactSpec[] = [];
  const keyOf = (s: ContactSpec) => {
    if (s.email) return `email:${s.email.toLowerCase()}`;
    if (s.phone) return `phone:${s.phone.replace(/[^\d+]/g, '')}`;
    return `name:${s.name.toLowerCase()}|${s.org.toLowerCase()}`;
  };
  for (const s of specs) {
    const k = keyOf(s);
    const idx = out.findIndex((x) => keyOf(x) === k);
    if (idx < 0) { out.push(s); continue; }
    const cur = out[idx];
    out[idx] = {
      name: cur.name || s.name,
      org: cur.org || s.org,
      role: cur.role || s.role,
      email: cur.email || s.email,
      phone: cur.phone || s.phone,
      url: cur.url || s.url,
      address: cur.address || s.address,
      source: cur.source,
    };
  }
  return out;
}

export function parseContacts(
  jsonLd: string[],
  microdataHtml: string,
  domCandidates: string[],
  pageTitle: string,
  pageUrl: string,
): ContactSpec[] {
  const all: ContactSpec[] = [];
  for (const text of jsonLd) all.push(...fromJsonLdText(text, pageUrl));
  all.push(...fromMicrodata(microdataHtml, pageUrl));
  all.push(...fromLinks(microdataHtml || domCandidates.join('\n'), pageTitle, pageUrl));
  for (const html of domCandidates) all.push(...fromVCard(html, pageUrl));
  return dedupe(all).slice(0, 100);
}
