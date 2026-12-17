export type Lang = 'zh' | 'en';

const DICT = {
  'app.name': { zh: '拾址 Extract', en: 'Extract Places' },
  'nav.list': { zh: '地点', en: 'Places' },
  'nav.settings': { zh: '设置', en: 'Settings' },

  'jobs.capture': { zh: '从当前页抓取地点', en: 'Capture place from this page' },
  'jobs.capturing': { zh: '抓取中…', en: 'Capturing…' },
  'jobs.recapture': { zh: '重新抓取', en: 'Capture again' },
  'jobs.badge.structured': { zh: '结构化数据解析', en: 'Structured data' },
  'jobs.badge.local': { zh: '无需账号', en: 'No account' },
  'jobs.idle': { zh: '把网页上的地点，变成一张清单', en: 'Turn place pages into one local list' },
  'jobs.idleHint': { zh: '打开商户页、餐厅页或地点页，点上面的按钮。只读页面已有的结构化数据，不上传、不猜测。', en: 'Open a business page, restaurant page or place page and hit the button above. Reads only structured data already in the page — no uploads, no guessing.' },
  'jobs.foundHead': { zh: '识别到的地点', en: 'Places found' },
  'jobs.addToList': { zh: '加入清单', en: 'Add to list' },
  'jobs.added': { zh: '已加入清单', en: 'Added to list' },
  'jobs.field.title': { zh: '名称', en: 'Name' },
  'jobs.field.company': { zh: '地址', en: 'Address' },
  'jobs.field.location': { zh: '电话', en: 'Phone' },
  'jobs.field.salary': { zh: '营业时间', en: 'Hours' },
  'jobs.field.type': { zh: '坐标', en: 'Coordinates' },
  'jobs.field.date': { zh: '来源', en: 'Source' },
  'jobs.field.unknown': { zh: '未提供', en: 'Not provided' },
  'jobs.noJob': { zh: '这个页面没有可识别的地点', en: 'No places found on this page' },
  'jobs.noJobHint': { zh: '带有 schema.org/Place、LocalBusiness、Restaurant 或商户 OpenGraph 标签的页面通常可识别。', en: 'Pages with schema.org/Place, LocalBusiness, Restaurant or business OpenGraph tags usually work.' },
  'jobs.source.jsonld': { zh: '结构化数据', en: 'Structured data' },
  'jobs.source.og': { zh: '页面元信息', en: 'Page metadata' },
  'jobs.source.dom': { zh: '页面文本识别', en: 'Page text' },
  'jobs.source.manual': { zh: '手动添加', en: 'Manual' },
  'jobs.desc': { zh: '详细信息', en: 'Details' },
  'jobs.showSpecs': { zh: '查看详情', en: 'Show details' },
  'jobs.hideSpecs': { zh: '收起详情', en: 'Hide details' },
  'jobs.open': { zh: '打开原页', en: 'Open original' },

  'list.title': { zh: '地点清单', en: 'Place list' },
  'list.fromJobs': { zh: '{n} 个地点', en: '{n} places' },
  'list.empty': { zh: '清单还是空的', en: 'Your place list is empty' },
  'list.emptyHint': { zh: '抓取一个地点，或手动添加。可从多个页面累积，重复地址会自动去重。', en: 'Capture a place or add one manually. Accumulate across sites — duplicate addresses are merged.' },
  'list.selectAll': { zh: '全选', en: 'Select all' },
  'list.deselectAll': { zh: '全不选', en: 'Deselect all' },
  'list.compare': { zh: '导出选中 ({n})', en: 'Export selected ({n})' },
  'list.copy': { zh: '复制 Markdown', en: 'Copy Markdown' },
  'list.downloadCsv': { zh: '下载 CSV', en: 'Download CSV' },
  'list.downloadMd': { zh: '下载 Markdown', en: 'Download Markdown' },
  'list.downloadJsonld': { zh: '下载 JSON-LD', en: 'Download JSON-LD' },
  'list.print': { zh: '打印', en: 'Print' },
  'list.clear': { zh: '清空', en: 'Clear' },
  'list.clearConfirm': { zh: '确定清空整个地点清单？此操作不可撤销。', en: 'Clear the whole place list? This cannot be undone.' },
  'list.copied': { zh: '已复制', en: 'Copied' },
  'list.downloaded': { zh: '已下载', en: 'Downloaded' },
  'list.manual': { zh: '手动添加地点', en: 'Add place manually' },
  'list.manualPlaceholder': { zh: '名称 — 地址 — 电话', en: 'Name — Address — Phone' },
  'list.manualAdd': { zh: '添加', en: 'Add' },
  'list.manualOff': { zh: '手动输入已在设置里关闭', en: 'Manual entry is off in Settings' },
  'list.remove': { zh: '移除', en: 'Remove' },
  'list.edit': { zh: '编辑', en: 'Edit' },
  'list.save': { zh: '保存', en: 'Save' },
  'list.cancel': { zh: '取消', en: 'Cancel' },
  'list.compareEmpty': { zh: '至少选中一个地点', en: 'Select at least one place' },
  'list.dupHint': { zh: '重复地点已自动去重', en: 'Duplicate places merged automatically' },
  'list.specs': { zh: '{n} 项信息', en: '{n} details' },
  'list.specRow': { zh: '字段', en: 'Field' },

  'settings.appearance': { zh: '外观', en: 'Appearance' },
  'settings.theme': { zh: '主题', en: 'Theme' },
  'settings.theme.auto': { zh: '跟随系统', en: 'Follow system' },
  'settings.theme.light': { zh: '浅色', en: 'Light' },
  'settings.theme.sepia': { zh: '米黄', en: 'Sepia' },
  'settings.theme.dark': { zh: '深色', en: 'Dark' },
  'settings.language': { zh: '语言', en: 'Language' },
  'settings.behavior': { zh: '行为', en: 'Behavior' },
  'settings.manual': { zh: '允许手动添加地点', en: 'Allow manual place entry' },
  'settings.manual.hint': { zh: '在没有结构化数据的页面上，可手动把地点加进清单。', en: 'Add places by hand on pages without structured data.' },
  'settings.ads': { zh: '广告与赞助', en: 'Ads & sponsorship' },
  'settings.ads.show': { zh: '显示赞助内容', en: 'Show sponsored content' },
  'settings.ads.hint': { zh: '关掉之后功能完全不变。赞助位只出现在扩展界面内。', en: 'Turning this off changes nothing else. Sponsored slots appear only inside the extension.' },
  'settings.about': { zh: '关于', en: 'About' },
  'settings.about.body': { zh: '拾址在你自己的浏览器里完成地点解析与导出。没有服务器，没有账号，没有统计；页面数据只存在本机。缺失字段留空，系统不猜测、不生成内容。', en: 'Extract Places does every parse and export inside your own browser. No server, no account, no tracking; your data stays on this device. Missing fields stay blank — nothing is guessed or generated.' },
  'settings.shortcut': { zh: '快捷键', en: 'Shortcut' },

  'ad.pro.title': { zh: 'Extract Pro 计划中', en: 'Extract Pro is planned' },
  'ad.pro.body': { zh: '整站批量抓取、字段差异高亮、历史记录。尚未开放购买。', en: 'Site-wide batches, field-diff highlights, history. Not for sale yet.' },
  'ad.pro.cta': { zh: '查看方案', en: 'See the plan' },
  'empty.title': { zh: '这里还空着', en: 'Nothing here yet' },
} as const;

export type TKey = keyof typeof DICT;

export function detectLang(pref: string): Lang {
  if (pref === 'zh' || pref === 'en') return pref;
  return navigator.language.toLowerCase().startsWith('zh') ? 'zh' : 'en';
}

export function translator(lang: Lang) {
  return (key: TKey): string => DICT[key]?.[lang] ?? key;
}
