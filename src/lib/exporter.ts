/** 地点导出：CSV / Markdown / JSON-LD。零依赖、纯函数。 */
import type { PlaceEntry } from './store';

function csvCell(v: string): string {
  if (/[",\n\r]/.test(v)) return `"${v.replace(/"/g, '""')}"`;
  return v;
}

export function toCsv(items: PlaceEntry[]): string {
  const header = ['Name', 'Kind', 'Address', 'Phone', 'Hours', 'Coordinates', 'Price range', 'Rating', 'URL', 'Source'];
  const body = items.map((p) => [p.name, p.kind, p.address, p.phone, p.hours, p.geo, p.priceRange, p.rating, p.url, p.source]);
  return [header, ...body].map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

export function toMarkdown(items: PlaceEntry[], lang: 'zh' | 'en'): string {
  const out: string[] = [lang === 'zh' ? '# 拾址地点清单' : '# Extract Places', ''];
  for (const p of items) {
    out.push(`## ${p.name}`);
    const fields: [string, string][] = [
      [lang === 'zh' ? '类型' : 'Kind', p.kind],
      [lang === 'zh' ? '地址' : 'Address', p.address],
      [lang === 'zh' ? '电话' : 'Phone', p.phone],
      [lang === 'zh' ? '营业时间' : 'Hours', p.hours],
      [lang === 'zh' ? '坐标' : 'Coordinates', p.geo],
      [lang === 'zh' ? '价格区间' : 'Price range', p.priceRange],
      [lang === 'zh' ? '评分' : 'Rating', p.rating],
      [lang === 'zh' ? '来源' : 'Source', `${p.source}${p.url ? ` · ${p.url}` : ''}`],
    ].filter(([, v]) => v) as [string, string][];
    for (const [k, v] of fields) out.push(`- ${k}: ${v}`);
    out.push('');
  }
  return out.join('\n') + '\n';
}

export function toJsonLd(items: PlaceEntry[]): string {
  const graph = items.map((p) => {
    const kind = /^(restaurant|cafeorcoffeeshop|barorpub|store|hotel|localbusiness)$/i.test(p.kind) ? p.kind : 'Place';
    const o: Record<string, unknown> = { '@type': kind, name: p.name };
    if (p.address) o.address = { '@type': 'PostalAddress', streetAddress: p.address };
    if (p.phone) o.telephone = p.phone;
    if (p.hours) o.openingHours = p.hours;
    if (p.priceRange) o.priceRange = p.priceRange;
    if (p.rating) {
      const value = p.rating.split(' ')[0];
      o.aggregateRating = { '@type': 'AggregateRating', ratingValue: value };
    }
    if (p.geo) {
      const parts = p.geo.split(',').map((s) => s.trim());
      if (parts.length === 2 && parts[0] && parts[1]) {
        o.geo = { '@type': 'GeoCoordinates', latitude: parts[0], longitude: parts[1] };
      }
    }
    if (p.url) o.url = p.url;
    return o;
  });
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }, null, 2) + '\n';
}
