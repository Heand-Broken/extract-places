// 纯代码绘制 PNG 图标，不依赖任何图像库，也不调用生成式工具。
// 图案：靛蓝圆角方块 + 白色「对比表格」（两列 + 表头横线），寓意产品规格并排对比。
import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length, 0);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td), 0);
  return Buffer.concat([len, td, crc]);
}

const INDIGO = [51, 88, 196];
const WHITE = [255, 255, 255];

function draw(size) {
  const S = size * 4; // 超采样
  const px = Buffer.alloc(S * S * 4);
  const set = (x, y, c, a = 255) => {
    if (x < 0 || y < 0 || x >= S || y >= S) return;
    const i = (y * S + x) * 4;
    px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2]; px[i + 3] = a;
  };
  const r = S * 0.22;
  // 圆角方块背景
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const cx = Math.min(Math.max(x, r), S - r);
      const cy = Math.min(Math.max(y, r), S - r);
      const dx = x - cx, dy = y - cy;
      if (dx * dx + dy * dy <= r * r) set(x, y, INDIGO);
    }
  }
  const thick = Math.max(2, Math.round(S * 0.045));
  // 对比表：外框 + 中间竖线分两列 + 表头横线
  const fx0 = Math.round(S * 0.22), fx1 = Math.round(S * 0.78);
  const fy0 = Math.round(S * 0.24), fy1 = Math.round(S * 0.76);
  const line = (x0, y0, x1, y1) => {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    for (let i = 0; i <= steps; i++) {
      const x = Math.round(x0 + (x1 - x0) * i / steps);
      const y = Math.round(y0 + (y1 - y0) * i / steps);
      for (let t = -Math.floor(thick / 2); t <= Math.floor(thick / 2); t++) {
        set(x + t, y, WHITE);
        set(x, y + t, WHITE);
      }
    }
  };
  line(fx0, fy0, fx1, fy0);
  line(fx0, fy1, fx1, fy1);
  line(fx0, fy0, fx0, fy1);
  line(fx1, fy0, fx1, fy1);
  line(fx0, Math.round(S * 0.42), fx1, Math.round(S * 0.42));   // 表头分隔
  line(Math.round(S * 0.50), Math.round(S * 0.42), Math.round(S * 0.50), fy1); // 中间竖线
  // 表头下的两行短横线（象征字段行）
  for (const ry of [0.58, 0.70]) {
    line(Math.round(S * 0.26), Math.round(S * ry), Math.round(S * 0.46), Math.round(S * ry));
    line(Math.round(S * 0.54), Math.round(S * ry), Math.round(S * 0.74), Math.round(S * ry));
  }
  // 降采样到目标尺寸
  const out = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let rSum = 0, gSum = 0, bSum = 0, aSum = 0;
      for (let sy = 0; sy < 4; sy++) for (let sx = 0; sx < 4; sx++) {
        const i = ((y * 4 + sy) * S + (x * 4 + sx)) * 4;
        rSum += px[i]; gSum += px[i + 1]; bSum += px[i + 2]; aSum += px[i + 3];
      }
      const o = (y * size + x) * 4;
      out[o] = Math.round(rSum / 16); out[o + 1] = Math.round(gSum / 16);
      out[o + 2] = Math.round(bSum / 16); out[o + 3] = Math.round(aSum / 16);
    }
  }
  return out;
}

function png(size, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const raw = Buffer.alloc(size * (1 + size * 4));
  for (let y = 0; y < size; y++) {
    raw[y * (1 + size * 4)] = 0;
    rgba.copy(raw, y * (1 + size * 4) + 1, y * size * 4, (y + 1) * size * 4);
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

for (const s of [16, 32, 48, 128]) {
  const file = `public/icons/icon${s}.png`;
  writeFileSync(file, png(s, draw(s)));
  console.log('wrote', file);
}
