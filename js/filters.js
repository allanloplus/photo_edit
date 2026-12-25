'use strict';
/* 影像演算法：調整、一鍵修圖、美肌、藝術特效。全部是 canvas → 新 canvas，不改來源。
   半徑一律用「長邊的千分比」，所以預覽（小圖）跟套用（原圖）看起來一致。 */
const F = {
  U: c => Math.max(c.width, c.height) / 1000,
  data: c => c.getContext('2d').getImageData(0, 0, c.width, c.height),
  from(im) { const c = mk(im.width, im.height); c.getContext('2d').putImageData(im, 0, 0); return c; },
  /** 逐像素處理：fn(px, i) 直接改 px[i..i+2] */
  map(c, fn) { const im = F.data(c), p = im.data; for (let i = 0; i < p.length; i += 4) fn(p, i); return F.from(im); },
  /** 大圖先縮到 max 處理再放大（油畫這類很吃運算的） */
  work(c, max, fn) { if (Math.max(c.width, c.height) <= max) return fn(c); const s = fn(scaled(c, max)), o = mk(c.width, c.height), x = o.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(s, 0, 0, o.width, o.height); return o; },
  hasFilter: (() => { try { const x = mk(1, 1).getContext('2d'); return typeof x.filter === 'string'; } catch (e) { return false; } })(),
};
F.blur = (c, r) => {
  if (r < 0.4) return clone(c);
  const o = mk(c.width, c.height), x = o.getContext('2d');
  if (F.hasFilter) { // 邊緣往外鋪一圈避免變透明
    const p = Math.ceil(r * 2), t = mk(c.width + p * 2, c.height + p * 2), tx = t.getContext('2d');
    tx.drawImage(c, 0, 0, 1, c.height, 0, p, p, c.height); tx.drawImage(c, c.width - 1, 0, 1, c.height, c.width + p, p, p, c.height);
    tx.drawImage(c, 0, 0, c.width, 1, p, 0, c.width, p); tx.drawImage(c, 0, c.height - 1, c.width, 1, p, c.height + p, c.width, p); tx.drawImage(c, p, p);
    x.filter = `blur(${r}px)`; x.drawImage(t, -p, -p); x.filter = 'none'; return o;
  }
  // 沒有 ctx.filter（舊版 Safari）：縮小再放大，重複兩次近似高斯
  const k = Math.max(1, r / 1.6); let s = mk(c.width / k, c.height / k), sx = s.getContext('2d'); sx.imageSmoothingQuality = 'high'; sx.drawImage(scaled(c, Math.max(s.width, s.height) * 2), 0, 0, s.width, s.height);
  const s2 = mk(s.width / 1.5, s.height / 1.5); s2.getContext('2d').drawImage(s, 0, 0, s2.width, s2.height);
  x.imageSmoothingQuality = 'high'; x.drawImage(s2, 0, 0, o.width, o.height); return o;
};
/** 把 b 以 alpha / 混合模式 疊到 a 上 */
F.mix = (a, b, alpha = 1, op = 'source-over') => { const o = clone(a), x = o.getContext('2d'); x.globalAlpha = alpha; x.globalCompositeOperation = op; x.drawImage(b, 0, 0, o.width, o.height); return o; };
F.gray = c => { const im = F.data(c), p = im.data, g = new Float32Array(c.width * c.height); for (let i = 0, j = 0; i < p.length; i += 4, j++) g[j] = 0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2]; return g; };
F.vignette = (c, amt, color = '0,0,0') => {
  if (!amt) return c; const o = clone(c), x = o.getContext('2d'), w = c.width, h = c.height, g = x.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.hypot(w, h) / 2);
  g.addColorStop(0, `rgba(${color},0)`); g.addColorStop(1, `rgba(${color},${amt})`); x.fillStyle = g; x.fillRect(0, 0, w, h); return o;
};
F.grain = (c, amt) => F.map(c, (p, i) => { const n = (Math.random() - 0.5) * amt; p[i] += n; p[i + 1] += n; p[i + 2] += n; });
F.sharpen = (c, amt, r) => {
  const b = F.data(F.blur(c, r || Math.max(0.8, F.U(c) * 1.2))).data, im = F.data(c), p = im.data;
  for (let i = 0; i < p.length; i += 4) { p[i] += (p[i] - b[i]) * amt; p[i + 1] += (p[i + 1] - b[i + 1]) * amt; p[i + 2] += (p[i + 2] - b[i + 2]) * amt; }
  return F.from(im);
};
/** 保邊平滑：小起伏抹平、大邊緣保留（美肌／卡通／水彩的底） */
F.surface = (c, r, T) => {
  const b = F.data(F.blur(c, r)).data, im = F.data(c), p = im.data;
  for (let i = 0; i < p.length; i += 4) for (let k = 0; k < 3; k++) { const d = p[i + k] - b[i + k]; let t = Math.abs(d) / T; t = t > 1 ? 1 : t * t; p[i + k] = b[i + k] + d * t; }
  return F.from(im);
};
/** 基本調整：參數皆為 -100..100（0 = 不變） */
F.adjust = (c, a) => {
  const br = (a.brightness || 0) * 1.1, ct = (a.contrast || 0) / 100, sat = 1 + (a.saturation || 0) / 100, tp = (a.warmth || 0) * 0.45, ex = Math.pow(2, (a.exposure || 0) / 100), sh = (a.shadows || 0) / 100, fade = (a.fade || 0) / 100;
  const cf = ct >= 0 ? 1 + ct * 1.4 : 1 + ct * 0.8, lut = new Uint8ClampedArray(256);
  for (let i = 0; i < 256; i++) { let v = i * ex + br; v = (v - 128) * cf + 128; if (sh) { const n = clamp(v / 255, 0, 1); v += sh * 70 * Math.pow(1 - n, 2.2) * (n > 0.02 ? 1 : n * 50); } if (fade) v = v * (1 - fade * 0.25) + fade * 40; lut[i] = v; }
  let o = F.map(c, (p, i) => {
    let r = lut[p[i]] + tp, g = lut[p[i + 1]], b = lut[p[i + 2]] - tp;
    if (sat !== 1) { const l = 0.299 * r + 0.587 * g + 0.114 * b; r = l + (r - l) * sat; g = l + (g - l) * sat; b = l + (b - l) * sat; }
    p[i] = r; p[i + 1] = g; p[i + 2] = b;
  });
  if (a.sharpen > 0) o = F.sharpen(o, a.sharpen / 55);
  if (a.sharpen < 0) o = F.mix(o, F.blur(o, F.U(o) * 6), -a.sharpen / 100);
  if (a.vignette) o = a.vignette > 0 ? F.vignette(o, a.vignette / 110) : F.vignette(o, -a.vignette / 110, '255,255,255');
  return o;
};
/** 一鍵自動優化：拉開色階、修正偏色、校正曝光、微加飽和與清晰 */
F.auto = c => {
  const s = F.data(scaled(c, 320)).data, hist = new Uint32Array(256); let sr = 0, sg = 0, sb = 0, n = 0;
  for (let i = 0; i < s.length; i += 4) { hist[Math.round(0.299 * s[i] + 0.587 * s[i + 1] + 0.114 * s[i + 2])]++; sr += s[i]; sg += s[i + 1]; sb += s[i + 2]; n++; }
  let lo = 0, hi = 255, med = 128, acc = 0; const cut = n * 0.006;
  for (let i = 0; i < 256; i++) { acc += hist[i]; if (acc > cut) { lo = i; break; } }
  acc = 0; for (let i = 255; i >= 0; i--) { acc += hist[i]; if (acc > cut) { hi = i; break; } }
  acc = 0; for (let i = 0; i < 256; i++) { acc += hist[i]; if (acc >= n / 2) { med = i; break; } }
  lo = Math.min(lo, 70); hi = Math.max(hi, 185); const range = Math.max(40, hi - lo);
  const m = clamp((med - lo) / range, 0.05, 0.95), gamma = clamp(Math.log(0.5) / Math.log(m), 0.65, 1.12);
  const avg = (sr + sg + sb) / 3, wb = 0.45, kr = 1 + (avg / sr - 1) * wb, kg = 1 + (avg / sg - 1) * wb, kb = 1 + (avg / sb - 1) * wb;
  const lut = new Float32Array(256); for (let i = 0; i < 256; i++) lut[i] = 255 * Math.pow(clamp((i - lo) / range, 0, 1), gamma);
  const o = F.map(c, (p, i) => { let r = lut[p[i]] * kr, g = lut[p[i + 1]] * kg, b = lut[p[i + 2]] * kb; const l = 0.299 * r + 0.587 * g + 0.114 * b; p[i] = l + (r - l) * 1.14; p[i + 1] = l + (g - l) * 1.14; p[i + 2] = l + (b - l) * 1.14; });
  return F.sharpen(o, 0.35);
};
/** 美肌：只在膚色區域做保邊平滑＋提亮。smooth / white 為 0..1 */
F.beauty = (c, smooth = 0.7, white = 0.35) => {
  const u = F.U(c), sm = F.data(F.surface(c, Math.max(2, u * 9), 26)).data, im = F.data(c), p = im.data;
  for (let i = 0; i < p.length; i += 4) {
    const r = p[i], g = p[i + 1], b = p[i + 2], cb = 128 - 0.169 * r - 0.331 * g + 0.5 * b, cr = 128 + 0.5 * r - 0.419 * g - 0.081 * b;
    let w = (1 - Math.abs(cb - 104) / 30) * (1 - Math.abs(cr - 152) / 27) * 2.6; w = w < 0 || r < 60 ? 0 : w > 1 ? 1 : w;
    const k = smooth * (0.18 + 0.82 * w), lift = white * (0.25 + 0.75 * w) * 0.22;
    for (let j = 0; j < 3; j++) { let v = p[i + j] + (sm[i + j] - p[i + j]) * k; p[i + j] = v + (255 - v) * lift; }
    if (w > 0.2) { p[i] += 3 * white * w; p[i + 2] += 2 * white * w; }
  }
  return F.sharpen(F.from(im), 0.18, Math.max(0.8, u));
};
/** 文件掃描風：把紙張底色洗白、字變清楚 */
F.docClean = c => {
  const bg = F.data(F.blur(c, F.U(c) * 40)).data;
  return F.sharpen(F.map(c, (p, i) => { for (let k = 0; k < 3; k++) { let v = p[i + k] / Math.max(40, bg[i + k]) * 245; v = (v - 128) * 1.25 + 128; p[i + k] = v; } }), 0.6);
};
F.PRESETS = [
  { id: 'auto', name: '自動優化', icon: '🪄', fn: F.auto },
  { id: 'beauty', name: '人像美肌', icon: '💆', fn: c => F.beauty(F.auto(c), 0.75, 0.4) },
  { id: 'white', name: '美白透亮', icon: '🤍', fn: c => F.adjust(F.beauty(c, 0.55, 0.9), { exposure: 8, shadows: 20, saturation: -4 }) },
  { id: 'vivid', name: '風景鮮豔', icon: '🏞️', fn: c => F.adjust(F.auto(c), { saturation: 32, contrast: 12, sharpen: 25 }) },
  { id: 'night', name: '夜景提亮', icon: '🌙', fn: c => F.adjust(c, { shadows: 85, exposure: 28, contrast: 8, saturation: 12, sharpen: 15 }) },
  { id: 'food', name: '美食誘人', icon: '🍜', fn: c => F.adjust(F.auto(c), { warmth: 20, saturation: 24, contrast: 10, sharpen: 30 }) },
  { id: 'hdr', name: 'HDR 質感', icon: '🌄', fn: c => { const d = F.sharpen(c, 0.9, F.U(c) * 22); return F.adjust(d, { shadows: 40, saturation: 16, sharpen: 30 }); } },
  { id: 'doc', name: '文件清晰', icon: '📄', fn: F.docClean },
  { id: 'soft', name: '柔焦夢幻', icon: '☁️', fn: c => F.mix(F.adjust(c, { exposure: 6 }), F.blur(c, F.U(c) * 14), 0.45, 'screen') },
];

/* ───── 藝術特效 ───── */
F.sketchMap = (c, r, pow = 1.5) => { // 0..1，越小線越黑
  const g = F.gray(c), bl = F.gray(F.blur(c, r)), o = new Float32Array(g.length);
  for (let i = 0; i < g.length; i++) { const v = Math.min(1, g[i] / (bl[i] + 1)); o[i] = Math.pow(v, pow); } return o;
};
F.edges = (c, r) => { // Sobel 強度 0..~1
  const w = c.width, h = c.height, g = F.gray(r ? F.blur(c, r) : c), o = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) for (let x = 1, i = y * w + 1; x < w - 1; x++, i++) {
    const gx = g[i - w + 1] + 2 * g[i + 1] + g[i + w + 1] - g[i - w - 1] - 2 * g[i - 1] - g[i + w - 1], gy = g[i + w - 1] + 2 * g[i + w] + g[i + w + 1] - g[i - w - 1] - 2 * g[i - w] - g[i - w + 1];
    o[i] = Math.sqrt(gx * gx + gy * gy) / 255;
  } return o;
};
F.paper = (c, amt = 10, blot = 0.06) => { // 紙紋＋顏料深淺
  const n = mk(Math.max(4, c.width / 90), Math.max(4, c.height / 90)), nx = n.getContext('2d'), nd = nx.createImageData(n.width, n.height);
  for (let i = 0; i < nd.data.length; i += 4) { nd.data[i] = nd.data[i + 1] = nd.data[i + 2] = Math.random() * 255; nd.data[i + 3] = 255; } nx.putImageData(nd, 0, 0);
  const big = mk(c.width, c.height), bx = big.getContext('2d'); bx.imageSmoothingQuality = 'high'; bx.drawImage(n, 0, 0, big.width, big.height); const bd = F.data(big).data;
  return F.map(c, (p, i) => { const k = 1 + (bd[i] / 255 - 0.5) * 2 * blot, g = (Math.random() - 0.5) * amt; p[i] = p[i] * k + g; p[i + 1] = p[i + 1] * k + g; p[i + 2] = p[i + 2] * k + g; });
};
F.fx = {
  sketch(c) { const s = F.sketchMap(c, F.U(c) * 9 + 1, 1.7); let j = 0; return F.paper(F.map(c, (p, i) => { const v = 40 + s[j++] * 210; p[i] = v; p[i + 1] = v; p[i + 2] = v + 3; }), 9, 0.03); },
  colorPencil(c) { const s = F.sketchMap(c, F.U(c) * 8 + 1, 1.5); let j = 0; return F.paper(F.map(c, (p, i) => { const k = s[j++], l = 0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2]; for (let q = 0; q < 3; q++) { const v = l + (p[i + q] - l) * 1.5; p[i + q] = (v + (255 - v) * 0.42) * (0.25 + 0.75 * k); } }), 9, 0.03); },
  watercolor(c) {
    return F.work(c, 1500, c => {
      const u = F.U(c); let b = F.surface(F.surface(c, u * 7 + 1, 60), u * 5 + 1, 45);
      const s = F.sketchMap(b, u * 5 + 1, 1.2); let j = 0;
      b = F.map(b, (p, i) => { const k = 0.72 + 0.28 * s[j++], l = 0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2]; for (let q = 0; q < 3; q++) { let v = l + (p[i + q] - l) * 1.3; v = Math.round(v / 14) * 14; p[i + q] = (v + (255 - v) * 0.16) * k; } });
      b = F.paper(F.mix(b, F.blur(b, u * 2), 0.5), 7, 0.12);
      const x = b.getContext('2d'), w = b.width, h = b.height, m = Math.min(w, h) * 0.07; // 邊緣留白，像畫在紙上
      for (const [x0, y0, x1, y1] of [[0, 0, 0, m], [0, h, 0, h - m], [0, 0, m, 0], [w, 0, w - m, 0]]) { const g = x.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, 'rgba(255,253,246,1)'); g.addColorStop(1, 'rgba(255,253,246,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); }
      return b;
    });
  },
  cartoon(c) {
    return F.work(c, 1800, c => {
      const u = F.U(c), b = F.surface(F.surface(c, u * 6 + 1, 50), u * 4 + 1, 40), e = F.edges(c, u * 1.2 + 0.5); let j = 0;
      return F.map(b, (p, i) => { const l = 0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2], ql = (Math.floor(l / 43) + 0.6) * 43, k = ql / (l + 1); let ed = (e[j++] - 0.32) / 0.4; ed = ed < 0 ? 0 : ed > 1 ? 1 : ed;
        for (let q = 0; q < 3; q++) { let v = p[i + q] * (0.4 + 0.6 * k); v = l + (v - l) * 1.45; p[i + q] = v * (1 - ed * 0.92); } });
    });
  },
  oil(c) {
    return F.work(c, 760, c => {
      const w = c.width, h = c.height, src = F.data(c).data, out = new ImageData(w, h), o = out.data, R = 3, L = 20, cnt = new Int32Array(L), sr = new Int32Array(L), sg = new Int32Array(L), sb = new Int32Array(L);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        cnt.fill(0); sr.fill(0); sg.fill(0); sb.fill(0);
        for (let dy = -R; dy <= R; dy++) { const yy = y + dy; if (yy < 0 || yy >= h) continue; for (let dx = -R; dx <= R; dx++) { const xx = x + dx; if (xx < 0 || xx >= w) continue; const i = (yy * w + xx) * 4, l = ((src[i] + src[i + 1] + src[i + 2]) * L / 768) | 0; cnt[l]++; sr[l] += src[i]; sg[l] += src[i + 1]; sb[l] += src[i + 2]; } }
        let m = 0; for (let k = 1; k < L; k++) if (cnt[k] > cnt[m]) m = k;
        const i = (y * w + x) * 4; o[i] = sr[m] / cnt[m]; o[i + 1] = sg[m] / cnt[m]; o[i + 2] = sb[m] / cnt[m]; o[i + 3] = 255;
      }
      return F.adjust(F.from(out), { saturation: 22, contrast: 8 });
    });
  },
  vintage(c) { const o = F.map(c, (p, i) => { const r = p[i], g = p[i + 1], b = p[i + 2], sr = r * 0.393 + g * 0.769 + b * 0.189, sg = r * 0.349 + g * 0.686 + b * 0.168, sb = r * 0.272 + g * 0.534 + b * 0.131; p[i] = (r * 0.3 + sr * 0.7) * 0.9 + 28; p[i + 1] = (g * 0.3 + sg * 0.7) * 0.88 + 22; p[i + 2] = (b * 0.3 + sb * 0.7) * 0.82 + 20; }); return F.grain(F.vignette(o, 0.55, '60,30,10'), 22); },
  bw(c) { return F.map(c, (p, i) => { let l = 0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2]; l = (l - 128) * 1.25 + 128; p[i] = p[i + 1] = p[i + 2] = l; }); },
  film(c) { const o = F.map(c, (p, i) => { const l = (0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2]) / 255, s = 1 - l; p[i] = p[i] * 0.92 + 18 + l * 16 - s * 8; p[i + 1] = p[i + 1] * 0.92 + 18 + s * 6; p[i + 2] = p[i + 2] * 0.9 + 20 + s * 20 - l * 14; }); return F.grain(F.vignette(o, 0.3), 16); },
  lomo(c) { return F.vignette(F.adjust(c, { contrast: 32, saturation: 42, warmth: 8 }), 0.85); },
  fresh(c) { return F.map(F.adjust(c, { exposure: 14, contrast: -14, saturation: -10, fade: 45 }), (p, i) => { p[i] -= 4; p[i + 1] += 4; p[i + 2] += 10; }); },
  dreamy(c) { const g = F.mix(c, F.blur(F.adjust(c, { exposure: 15 }), F.U(c) * 16 + 1), 0.6, 'screen'); return F.map(g, (p, i) => { p[i] += 10; p[i + 2] += 8; }); },
  autumn(c) { return F.vignette(F.adjust(c, { warmth: 45, saturation: 18, contrast: 8, fade: 20 }), 0.3, '70,30,0'); },
  cool(c) { return F.adjust(F.map(c, (p, i) => { p[i] *= 0.92; p[i + 2] = p[i + 2] * 1.06 + 8; }), { contrast: 10, saturation: -8, fade: 20 }); },
  manga(c) {
    return F.work(c, 1600, c => {
      const w = c.width, h = c.height, u = F.U(c), s = Math.max(4, Math.round(u * 7)), sm = mk(Math.ceil(w / s), Math.ceil(h / s)); sm.getContext('2d').drawImage(c, 0, 0, sm.width, sm.height);
      const d = F.data(sm).data, o = mk(w, h), x = o.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.fillStyle = '#1a1a1a';
      for (let gy = 0; gy < sm.height; gy++) for (let gx = 0; gx < sm.width; gx++) { const i = (gy * sm.width + gx) * 4; let l = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255; l = clamp((l - 0.12) / 0.7, 0, 1);
        if (l < 0.97) { const r = s * 0.72 * Math.sqrt(1 - l); x.beginPath(); x.arc(gx * s + s / 2 + (gy % 2 ? s / 2 : 0), gy * s + s / 2, r, 0, 7); x.fill(); } }
      const e = F.edges(c, u + 0.5); let j = 0; return F.map(o, (p, i) => { let ed = (e[j++] - 0.25) / 0.25; ed = ed < 0 ? 0 : ed > 1 ? 1 : ed; p[i] *= 1 - ed; p[i + 1] *= 1 - ed; p[i + 2] *= 1 - ed; });
    });
  },
  pop(c) { const pal = [[31, 47, 85], [226, 43, 120], [255, 140, 0], [255, 214, 64], [255, 250, 225]], b = F.surface(c, F.U(c) * 5 + 1, 45); return F.map(b, (p, i) => { const l = (0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2]) / 255, q = pal[Math.min(4, Math.floor(clamp((l - 0.08) / 0.84, 0, 0.999) * 5))]; p[i] = q[0]; p[i + 1] = q[1]; p[i + 2] = q[2]; }); },
  pixel(c) { const s = Math.max(3, Math.round(F.U(c) * 11)), t = mk(Math.ceil(c.width / s), Math.ceil(c.height / s)); t.getContext('2d').drawImage(c, 0, 0, t.width, t.height); const q = F.map(t, (p, i) => { p[i] = Math.round(p[i] / 36) * 36; p[i + 1] = Math.round(p[i + 1] / 36) * 36; p[i + 2] = Math.round(p[i + 2] / 36) * 36; }); const o = mk(c.width, c.height), x = o.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(q, 0, 0, t.width * s, t.height * s); return o; },
  neon(c) {
    return F.work(c, 1600, c => { const e = F.edges(c, F.U(c) * 0.8 + 0.3); let j = 0;
      const o = F.map(c, (p, i) => { const k = clamp((e[j++] - 0.06) * 1.5, 0, 1), m = Math.max(p[i], p[i + 1], p[i + 2], 1), l = 0.3 * p[i] + 0.59 * p[i + 1] + 0.11 * p[i + 2]; for (let q = 0; q < 3; q++) { const v = l + (p[i + q] * 255 / m - l) * 1.6; p[i + q] = v * k + 10 + (q === 2 ? 14 : 0); } });
      return F.mix(o, F.blur(o, F.U(c) * 5 + 1), 0.55, 'lighter'); });
  },
  emboss(c) { const w = c.width, g = F.gray(c), s = Math.max(1, Math.round(F.U(c))); let j = 0; return F.map(c, (p, i) => { const a = g[j - s * w - s] ?? g[j], b = g[j + s * w + s] ?? g[j]; j++; const v = 128 + (a - b) * 1.6; p[i] = v + 6; p[i + 1] = v + 3; p[i + 2] = v - 4; }); },
  glitch(c) {
    const w = c.width, h = c.height, s = F.data(c).data, im = F.data(c), p = im.data, sh = Math.round(F.U(c) * 9) + 2;
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; const off = new Int32Array(h); for (let y = 0; y < h;) { const len = Math.round(rnd() * h * 0.08) + 2, o = rnd() < 0.3 ? Math.round((rnd() - 0.5) * w * 0.12) : 0; for (let k = 0; k < len && y < h; k++) off[y++] = o; }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, x0 = ((x + off[y]) % w + w) % w, xr = Math.min(w - 1, x0 + sh), xb = Math.max(0, x0 - sh); p[i] = s[(y * w + xr) * 4]; p[i + 1] = s[(y * w + x0) * 4 + 1]; p[i + 2] = s[(y * w + xb) * 4 + 2]; if (y % 3 === 0) { p[i] *= 0.82; p[i + 1] *= 0.82; p[i + 2] *= 0.82; } }
    return F.from(im);
  },
  comicColor(c) { return F.work(c, 1600, c => { const u = F.U(c), s = Math.max(3, Math.round(u * 5)), b = F.fx.cartoon(c), o = clone(b), x = o.getContext('2d'); x.globalCompositeOperation = 'multiply'; x.fillStyle = 'rgba(0,0,0,.16)'; for (let y = 0; y < c.height; y += s) for (let xx = (y / s % 2) * s / 2; xx < c.width; xx += s) { x.beginPath(); x.arc(xx, y, s * 0.26, 0, 7); x.fill(); } return o; }); },
};
F.EFFECTS = [['sketch', '鉛筆素描'], ['colorPencil', '彩色鉛筆'], ['watercolor', '水彩畫'], ['cartoon', '卡通'], ['comicColor', '美式漫畫'], ['oil', '油畫'], ['manga', '黑白漫畫'], ['pop', '普普風'],
  ['vintage', '復古'], ['film', '底片'], ['lomo', 'LOMO'], ['bw', '黑白'], ['fresh', '日系清新'], ['dreamy', '夢幻柔光'], ['autumn', '暖秋'], ['cool', '冷調'], ['neon', '霓虹'], ['pixel', '像素風'], ['emboss', '浮雕'], ['glitch', '故障風']]
  .map(([id, name]) => ({ id, name, fn: F.fx[id] }));
