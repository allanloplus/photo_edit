'use strict';
/* 印章產生器：填內容 → 即時產生透明底印章，可蓋到圖片或存成 PNG。
   所有尺寸都以 S（輸出長邊）為比例，預覽與輸出一致。填過的內容只存在這台裝置的 localStorage。 */
const Stamp = {
  tpl: 'personal', canvas: null,
  common: { color: '#d0282d', font: 'kai', wear: 12, rot: 0 },
  FONTS: { kai: ['楷體', '"DFKai-SB","標楷體","BiauKai","Kaiti TC","KaiTi",serif'], ming: ['明體', '"PMingLiU","MingLiU","Songti TC","Noto Serif TC",serif'], hei: ['黑體', '"Microsoft JhengHei","PingFang TC","Noto Sans TC",sans-serif'] },
  COLORS: ['#d0282d', '#b71c1c', '#1a4fa3', '#0d7a5f', '#6a1b9a', '#222222', '#c98a00'],
  STATUS: ['核准', '已審核', '已簽核', '已確認', '機密', '極機密', '密', '限閱', '內部使用', '管制文件', '非管制文件', '參考用', '草稿', '作廢', '正本', '副本', '影本', '與正本相符', '已付款', '已收訖', '已歸檔', '已結案', '急件', '最速件', '符合', '不符合', '觀察事項', '待改善', 'APPROVED', 'CONFIDENTIAL', 'DRAFT', 'VOID', 'COPY', 'PAID'],
  TPLS: [
    { id: 'personal', icon: '🈴', name: '個人章', data: { name: '王小明', shape: 'square', carve: 'yang', yin: true },
      fields: [['name', '姓名', 'text'], ['shape', '外型', 'select', [['square', '方形'], ['round', '圓形'], ['oval', '橢圓（便章）']]], ['carve', '刻法', 'select', [['yang', '陽刻（紅字）'], ['yin', '陰刻（白字紅底）']]], ['yin', '三個字時補「印」', 'check']] },
    { id: 'date', icon: '📅', name: '職章日期章', data: { title: '經理', name: '王小明', withDate: true, date: '', fmt: 'west', style: 'round' },
      fields: [['title', '職位', 'text', '可留空'], ['name', '姓名', 'text'], ['withDate', '加上日期', 'check'], ['date', '日期', 'date'], ['fmt', '日期格式', 'select', [['west', '2026.12.25'], ['slash', '2026/12/25'], ['roc', '115.12.25'], ['rocFull', '115年12月25日']]], ['style', '外型', 'select', [['round', '圓形日戳'], ['bar', '橫式長條']]]] },
    { id: 'quote', icon: '💰', name: '報價章', data: { company: '○○科技股份有限公司', main: '報價專用章', l3: '統一編號：00000000', l4: 'TEL：(02)0000-0000' },
      fields: [['company', '公司名稱', 'text'], ['main', '主文字', 'text'], ['l3', '第三行', 'text', '可留空'], ['l4', '第四行', 'text', '可留空']] },
    { id: 'invoice', icon: '🧾', name: '發票章', data: { company: '○○科技股份有限公司', taxid: '00000000', owner: '○○○', addr: '○○市○○區○○路○號○樓', tel: '' },
      fields: [['company', '公司名稱', 'text'], ['taxid', '統一編號', 'text'], ['owner', '負責人', 'text'], ['addr', '地址', 'text'], ['tel', '電話', 'text', '可留空']] },
    { id: 'company', icon: '🏢', name: '公司章', data: { company: '○○科技股份有限公司', shape: 'square', suffix: '印', carve: 'yang', center: '★', bottom: '' },
      fields: [['company', '公司名稱', 'text'], ['shape', '外型', 'select', [['square', '方形大章'], ['ring', '圓形（文字環繞）']]], ['suffix', '方形結尾字', 'select', [['印', '印'], ['之印', '之印'], ['章', '章'], ['', '不加']]], ['carve', '方形刻法', 'select', [['yang', '陽刻（紅字）'], ['yin', '陰刻（白字紅底）']]], ['center', '圓形中央', 'text', '★ 或文字'], ['bottom', '圓形下方', 'text', '例：合約專用章']] },
    { id: 'cert', icon: '✅', name: '驗證通過章', data: { top: 'ISO/IEC 27001:2022', bottom: '資訊安全管理系統', main: '稽核通過', sub: 'AUDIT PASSED', withDate: true, date: '', fmt: 'west' },
      fields: [['top', '上方環繞', 'text'], ['bottom', '下方環繞', 'text'], ['main', '中央主文字', 'text'], ['sub', '中央副文字', 'text', '可留空'], ['withDate', '加上日期', 'check'], ['date', '日期', 'date'], ['fmt', '日期格式', 'select', [['west', '2026.12.25'], ['slash', '2026/12/25'], ['roc', '115.12.25'], ['rocFull', '115年12月25日']]]] },
    { id: 'status', icon: '📑', name: '文件狀態章', data: { text: '核准', line2: '', withDate: false, date: '', fmt: 'west', style: 'double' },
      fields: [['text', '文字', 'text'], ['line2', '第二行', 'text', '例：簽核人、文件編號'], ['withDate', '加上日期', 'check'], ['date', '日期', 'date'], ['fmt', '日期格式', 'select', [['west', '2026.12.25'], ['slash', '2026/12/25'], ['roc', '115.12.25'], ['rocFull', '115年12月25日']]], ['style', '樣式', 'select', [['double', '雙框'], ['single', '單框'], ['filled', '實心反白'], ['round', '圓形']]]] },
  ],
};
Stamp.today = () => { const d = new Date(), z = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`; };
Stamp.fmtDate = (iso, fmt) => { const [y, m, d] = (iso || Stamp.today()).split('-'); return fmt === 'slash' ? `${y}/${m}/${d}` : fmt === 'roc' ? `${y - 1911}.${m}.${d}` : fmt === 'rocFull' ? `${y - 1911}年${+m}月${+d}日` : `${y}.${m}.${d}`; };

/* ───── 繪圖小工具 ───── */
/** 把單一個字撐滿指定格子（印章的字都是撐滿的） */
Stamp.glyph = function (x, ch, cx, cy, w, h, font, maxStretch = 1.6) {
  x.save(); x.font = `bold 200px ${font}`; x.textAlign = 'left'; x.textBaseline = 'alphabetic';
  const m = x.measureText(ch), l = m.actualBoundingBoxLeft, r = m.actualBoundingBoxRight, a = m.actualBoundingBoxAscent, d = m.actualBoundingBoxDescent, gw = Math.max(1, l + r), gh = Math.max(1, a + d);
  let sx = w / gw, sy = h / gh; const k = Math.min(sx, sy); sx = Math.min(sx, k * maxStretch); sy = Math.min(sy, k * maxStretch);
  x.translate(cx, cy); x.scale(sx, sy); x.fillText(ch, -(r - l) / 2, -(d - a) / 2); x.restore();
};
/** 直書多欄（右起），字數自動分欄 */
Stamp.columns = function (x, chars, X, Y, W, H, font, gap) {
  const n = chars.length; if (!n) return; const cols = n <= 2 ? 1 : n <= 6 ? 2 : n <= 12 ? 3 : 4, base = Math.floor(n / cols), extra = n % cols, cw = (W - gap * (cols - 1)) / cols; let i = 0;
  for (let c = 0; c < cols; c++) { const cnt = base + (c >= cols - extra ? 1 : 0), ch = (H - gap * (cnt - 1)) / cnt, cx = X + W - cw / 2 - c * (cw + gap); for (let r = 0; r < cnt; r++) Stamp.glyph(x, chars[i++], cx, Y + ch / 2 + r * (ch + gap), cw, ch, font); }
};
/** 橫書一行，自動縮到 maxW 以內；spread>0 時把字距拉開 */
Stamp.line = function (x, t, cx, cy, maxW, size, font, spread = 0) {
  if (!t) return; x.save(); x.textBaseline = 'middle'; const set = s => { x.font = `bold ${s}px ${font}`; }; set(size);
  const chars = [...t]; let w = x.measureText(t).width, gap = spread && chars.length > 1 ? Math.min(size * spread, Math.max(0, (maxW - w) / (chars.length - 1))) : 0;
  while (w + gap * (chars.length - 1) > maxW && size > 4) { size *= 0.95; set(size); w = x.measureText(t).width; if (gap) gap = Math.min(size * spread, Math.max(0, (maxW - w) / (chars.length - 1))); }
  if (!gap) { x.textAlign = 'center'; x.fillText(t, cx, cy + size * 0.04); }
  else { x.textAlign = 'left'; let px = cx - (w + gap * (chars.length - 1)) / 2; for (const c of chars) { x.fillText(c, px, cy + size * 0.04); px += x.measureText(c).width + gap; } }
  x.restore();
};
/** 多行依權重分配高度 */
Stamp.rows = function (x, X, Y, W, H, rows, font) {
  rows = rows.filter(r => r.t); const tot = rows.reduce((s, r) => s + r.w, 0); let y = Y;
  for (const r of rows) { const h = H * r.w / tot; Stamp.line(x, r.t, X + W / 2, y + h / 2, W, h * 0.78, r.font || font, r.spread || 0); y += h; }
};
/** 沿圓弧排字。bottom=true 時排在下半圈、字頭朝圓心外正讀 */
Stamp.arc = function (x, t, cx, cy, r, size, font, bottom, maxSpan = Math.PI * 1.25) {
  const chars = [...t]; if (!chars.length) return; x.save(); x.font = `bold ${size}px ${font}`; x.textAlign = 'center'; x.textBaseline = 'middle';
  const ws = chars.map(c => x.measureText(c).width), total = ws.reduce((a, b) => a + b, 0) + size * 0.18 * (chars.length - 1); let span = total / r, k = 1; if (span > maxSpan) { k = maxSpan / span; span = maxSpan; }
  let ang = bottom ? Math.PI / 2 + span / 2 : -Math.PI / 2 - span / 2; const dir = bottom ? -1 : 1;
  chars.forEach((c, i) => { const da = (ws[i] / r) * k, a = ang + dir * da / 2; x.save(); x.translate(cx + Math.cos(a) * r, cy + Math.sin(a) * r); x.rotate(bottom ? a - Math.PI / 2 : a + Math.PI / 2); x.scale(k < 0.75 ? Math.max(0.6, k / 0.75) : 1, 1); x.fillText(c, 0, 0); x.restore(); ang += dir * (da + (size * 0.18 / r) * k); });
  x.restore();
};
Stamp.wear = function (c, amt, seed) { // 仿舊：印泥不均、缺角
  if (!amt) return; const x = c.getContext('2d'), r = FR.rnd(seed), S = Math.max(c.width, c.height); x.save(); x.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < amt * 55; i++) { x.globalAlpha = 0.35 + r() * 0.65; x.beginPath(); x.arc(r() * c.width, r() * c.height, S * (0.0012 + r() * r() * 0.006), 0, 7); x.fill(); }
  for (let i = 0; i < amt * 0.5; i++) { const g = x.createRadialGradient(0, 0, 0, 0, 0, 1), px = r() * c.width, py = r() * c.height, rad = S * (0.03 + r() * 0.09); x.save(); x.translate(px, py); x.scale(rad, rad * (0.4 + r() * 0.6)); g.addColorStop(0, `rgba(0,0,0,${0.12 + r() * 0.3})`); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.globalAlpha = 1; x.beginPath(); x.arc(0, 0, 1, 0, 7); x.fill(); x.restore(); }
  x.restore();
};

/* ───── 各種印章 ───── */
Stamp.seal = function (S, chars, shape, carve, color, font) { // 方／圓／橢圓的姓名章、公司大章
  const oval = shape === 'oval', W = oval ? S * 0.6 : S, H = S, c = mk(W, H), x = c.getContext('2d'), big = chars.length > 4, lw = S * (big ? 0.03 : 0.045), p = lw / 2 + S * 0.004;
  const path = () => { x.beginPath(); if (shape === 'square') Shapes.round(x, p, p, W - p * 2, H - p * 2, S * 0.05); else x.ellipse(W / 2, H / 2, W / 2 - p, H / 2 - p, 0, 0, 7); };
  x.fillStyle = x.strokeStyle = color; x.lineWidth = lw; path();
  if (carve === 'yin') { x.fill(); x.globalCompositeOperation = 'destination-out'; } else x.stroke();
  const m = shape === 'square' ? lw * (carve === 'yin' ? 1.5 : 2.1) : oval ? 0 : (W - W * 0.69) / 2, bw = oval ? W * 0.5 : W - m * 2, bh = oval ? H * 0.74 : H - m * 2;
  Stamp.columns(x, chars, (W - bw) / 2, (H - bh) / 2, bw, bh, font, S * (big ? 0.022 : 0.035)); return c;
};
Stamp.draw = {
  personal(S, o, col, font) { const ch = [...(o.name || '').replace(/\s/g, '')]; if (o.shape !== 'oval' && o.yin && ch.length === 3) ch.push('印'); return Stamp.seal(S, ch, o.shape, o.carve, col, font); },
  company(S, o, col, font) {
    if (o.shape !== 'ring') return Stamp.seal(S, [...(o.company || '').replace(/\s/g, ''), ...o.suffix], 'square', o.carve, col, font);
    const c = mk(S, S), x = c.getContext('2d'), m = S / 2; x.fillStyle = x.strokeStyle = col; x.lineWidth = S * 0.028; x.beginPath(); x.arc(m, m, S * 0.48, 0, 7); x.stroke();
    Stamp.arc(x, o.company || '', m, m, S * 0.375, S * 0.105, font, false, Math.PI * (o.bottom ? 1.15 : 1.45));
    if (o.bottom) Stamp.arc(x, o.bottom, m, m, S * 0.385, S * 0.085, font, true, Math.PI * 0.6);
    const ct = o.center || ''; if (ct === '★' || ct === '☆') { x.beginPath(); Shapes.star(x, m - S * 0.13, m - S * 0.14, S * 0.26, S * 0.26, 5, 0.4); x.fill(); } else Stamp.line(x, ct, m, m, S * 0.46, S * 0.13, font);
    return c;
  },
  date(S, o, col, font) {
    const dt = o.withDate ? Stamp.fmtDate(o.date, o.fmt) : '', num = '"Arial","Helvetica",sans-serif', df = /年/.test(dt) ? font : num;
    if (o.style === 'bar') {
      const W = S, H = S * (dt ? 0.44 : 0.27), c = mk(W, H), x = c.getContext('2d'), lw = S * 0.016, p = lw; x.fillStyle = x.strokeStyle = col; x.lineWidth = lw; x.beginPath(); Shapes.round(x, p, p, W - p * 2, H - p * 2, S * 0.035); x.stroke();
      const top = dt ? H * 0.6 : H, t = (o.title ? o.title + '　' : '') + (o.name || ''); Stamp.line(x, t, W / 2, top / 2 + p * 0.4, W - S * 0.1, top * 0.6, font, 0.12);
      if (dt) { x.lineWidth = lw * 0.6; x.beginPath(); x.moveTo(S * 0.05, top); x.lineTo(W - S * 0.05, top); x.stroke(); Stamp.line(x, dt, W / 2, top + (H - top - p) / 2, W - S * 0.14, (H - top) * 0.58, df, 0.1); }
      return c;
    }
    const c = mk(S, S), x = c.getContext('2d'), m = S / 2, R = S * 0.48, lw = S * 0.028; x.fillStyle = x.strokeStyle = col; x.lineWidth = lw; x.beginPath(); x.arc(m, m, R, 0, 7); x.stroke();
    const chord = y => 2 * Math.sqrt(Math.max(0, R * R - (y - m) * (y - m))) - S * 0.1, hl = y => { const w = chord(y) + S * 0.1 - lw; x.lineWidth = lw * 0.6; x.beginPath(); x.moveTo(m - w / 2, y); x.lineTo(m + w / 2, y); x.stroke(); };
    if (!dt) { if (o.title) { hl(S * 0.42); Stamp.line(x, o.title, m, S * 0.27, chord(S * 0.2), S * 0.15, font, 0.1); Stamp.line(x, o.name, m, S * 0.65, chord(S * 0.78), S * 0.24, font, 0.1); } else Stamp.line(x, o.name, m, m, S * 0.78, S * 0.3, font, 0.08); return c; }
    if (o.title) { hl(S * 0.38); hl(S * 0.62); Stamp.line(x, o.title, m, S * 0.25, chord(S * 0.17), S * 0.16, font, 0.1); Stamp.line(x, dt, m, m, S * 0.86, S * 0.135, df); Stamp.line(x, o.name, m, S * 0.76, chord(S * 0.85), S * 0.18, font, 0.1); }
    else { hl(S * 0.6); Stamp.line(x, o.name, m, S * 0.36, chord(S * 0.22), S * 0.25, font, 0.1); Stamp.line(x, dt, m, S * 0.74, chord(S * 0.82), S * 0.125, df); }
    return c;
  },
  quote(S, o, col, font) {
    const n = [o.l3, o.l4].filter(Boolean).length, W = S, H = S * (0.36 + n * 0.09), c = mk(W, H), x = c.getContext('2d'), lw = S * 0.016; x.fillStyle = x.strokeStyle = col;
    x.lineWidth = lw; x.beginPath(); Shapes.round(x, lw, lw, W - lw * 2, H - lw * 2, S * 0.03); x.stroke(); x.lineWidth = lw * 0.4; x.beginPath(); Shapes.round(x, lw * 2.6, lw * 2.6, W - lw * 5.2, H - lw * 5.2, S * 0.02); x.stroke();
    Stamp.rows(x, S * 0.07, S * 0.055, W - S * 0.14, H - S * 0.11, [{ t: o.company, w: 1.05, spread: 0.1 }, { t: o.main, w: 1.45, spread: 0.35 }, { t: o.l3, w: 0.75 }, { t: o.l4, w: 0.75 }], font); return c;
  },
  invoice(S, o, col, font) {
    const W = S, H = S * (o.tel ? 0.72 : 0.64), c = mk(W, H), x = c.getContext('2d'), lw = S * 0.02; x.fillStyle = x.strokeStyle = col; x.lineWidth = lw; x.beginPath(); Shapes.round(x, lw, lw, W - lw * 2, H - lw * 2, S * 0.025); x.stroke();
    Stamp.rows(x, S * 0.06, S * 0.045, W - S * 0.12, H - S * 0.09, [{ t: o.company, w: 1.2, spread: 0.08 }, { t: '統一發票專用章', w: 1.35, spread: 0.3 }, { t: o.taxid && '統一編號：' + o.taxid, w: 0.95, spread: 0.06 }, { t: o.owner && '負責人：' + o.owner, w: 0.95, spread: 0.06 }, { t: o.addr, w: 0.8 }, { t: o.tel && 'TEL：' + o.tel, w: 0.8 }], font); return c;
  },
  cert(S, o, col, font) {
    const c = mk(S, S), x = c.getContext('2d'), m = S / 2, dt = o.withDate ? Stamp.fmtDate(o.date, o.fmt) : ''; x.fillStyle = x.strokeStyle = col;
    for (const [r, w] of [[0.482, 0.024], [0.445, 0.007], [0.3, 0.009]]) { x.lineWidth = S * w; x.beginPath(); x.arc(m, m, S * r, 0, 7); x.stroke(); }
    for (let i = 0; i < 72; i++) { const a = i * Math.PI / 36; x.beginPath(); x.arc(m + Math.cos(a) * S * 0.464, m + Math.sin(a) * S * 0.464, S * 0.0035, 0, 7); x.fill(); }
    const lat = /^[\x00-\x7f]*$/, en = '"Arial","Helvetica",sans-serif';
    Stamp.arc(x, o.top || '', m, m, S * 0.372, S * 0.074, lat.test(o.top || '') ? en : font, false, Math.PI * 0.82); Stamp.arc(x, o.bottom || '', m, m, S * 0.376, S * 0.07, lat.test(o.bottom || '') ? en : font, true, Math.PI * 0.82);
    for (const sx of [-1, 1]) { x.beginPath(); Shapes.star(x, m + sx * S * 0.372 - S * 0.026, m - S * 0.026, S * 0.052, S * 0.052, 5, 0.42); x.fill(); }
    // 中央：打勾＋副文字 / 反白主文字橫幅 / 日期
    x.lineWidth = S * 0.024; x.lineCap = x.lineJoin = 'round'; x.beginPath(); x.moveTo(m - S * 0.065, m - S * 0.185); x.lineTo(m - S * 0.02, m - S * 0.14); x.lineTo(m + S * 0.07, m - S * 0.235); x.stroke();
    x.save(); x.beginPath(); x.arc(m, m, S * 0.3, 0, 7); x.clip(); x.fillRect(0, m - S * 0.085, S, S * 0.17); x.globalCompositeOperation = 'destination-out'; Stamp.line(x, o.main || '', m, m, S * 0.5, S * 0.125, font, 0.12); x.restore();
    if (o.sub) Stamp.line(x, o.sub, m, m + S * (dt ? 0.135 : 0.16), S * 0.44, S * 0.05, lat.test(o.sub) ? en : font, 0.05);
    if (dt) Stamp.line(x, dt, m, m + S * (o.sub ? 0.205 : 0.16), S * 0.36, S * 0.052, /年/.test(dt) ? font : en);
    return c;
  },
  status(S, o, col, font) {
    const dt = o.withDate ? Stamp.fmtDate(o.date, o.fmt) : '', extra = [o.line2, dt].filter(Boolean), lat = /^[\x00-\x7f]*$/.test(o.text || ''), mf = lat ? 'Impact,"Arial Black","Arial",sans-serif' : font, num = /年/.test(dt) ? font : '"Arial",sans-serif';
    if (o.style === 'round') {
      const c = mk(S, S), x = c.getContext('2d'), m = S / 2; x.fillStyle = x.strokeStyle = col; x.lineWidth = S * 0.03; x.beginPath(); x.arc(m, m, S * 0.48, 0, 7); x.stroke(); x.lineWidth = S * 0.008; x.beginPath(); x.arc(m, m, S * 0.44, 0, 7); x.stroke();
      Stamp.rows(x, S * 0.14, m - S * (extra.length ? 0.27 : 0.17), S * 0.72, S * (extra.length ? 0.54 : 0.34), [{ t: o.text, w: 1.6, spread: 0.2, font: mf }, { t: o.line2, w: 0.7 }, { t: dt, w: 0.65, font: num }], font); return c;
    }
    const n = [...(o.text || '')].length, W = S, H = S * (clamp(1.7 / Math.max(2, lat ? n * 0.55 : n), 0.2, 0.5) + extra.length * 0.1), c = mk(W, H), x = c.getContext('2d'), lw = S * 0.026; x.fillStyle = x.strokeStyle = col;
    x.lineWidth = lw; x.beginPath(); Shapes.round(x, lw, lw, W - lw * 2, H - lw * 2, S * 0.04);
    if (o.style === 'filled') { x.fill(); x.globalCompositeOperation = 'destination-out'; } else { x.stroke(); if (o.style === 'double') { x.lineWidth = lw * 0.32; x.beginPath(); Shapes.round(x, lw * 2.5, lw * 2.5, W - lw * 5, H - lw * 5, S * 0.025); x.stroke(); } }
    Stamp.rows(x, S * 0.08, S * 0.055, W - S * 0.16, H - S * 0.11, [{ t: o.text, w: 1.7, spread: 0.3, font: mf }, { t: o.line2, w: 0.62 }, { t: dt, w: 0.58, font: num }], font); return c;
  },
};
Stamp.render = function (S) {
  const T = this.TPLS.find(t => t.id === this.tpl), cm = this.common; let c;
  try { c = this.draw[T.id](S, T.data, cm.color, this.FONTS[cm.font][1]); } catch (e) { console.error(e); c = mk(S, S); }
  this.wear(c, cm.wear, 7 + T.id.length * 13);
  if (cm.rot) { const a = cm.rot * Math.PI / 180, s = Math.abs(Math.sin(a)), k = Math.abs(Math.cos(a)), o = mk(c.width * k + c.height * s, c.height * k + c.width * s), x = o.getContext('2d'); x.translate(o.width / 2, o.height / 2); x.rotate(a); x.imageSmoothingQuality = 'high'; x.drawImage(c, -c.width / 2, -c.height / 2); c = o; }
  return c;
};
Stamp.renderFull = function () { return this.render(1400); };
Stamp.update = function () {
  const old = this.canvas; this.canvas = this.render(700); this.save();
  if (A.mode !== 'stamp') return; if (!old || old.width !== this.canvas.width || old.height !== this.canvas.height) A.fit(); else A.render();
};
Stamp.save = function () { try { const d = {}; this.TPLS.forEach(t => d[t.id] = t.data); localStorage.setItem('allan_stamp', JSON.stringify({ tpl: this.tpl, common: this.common, data: d })); } catch (e) { /* 無痕模式等存不了就算了 */ } };
Stamp.load = function () { try { const s = JSON.parse(localStorage.getItem('allan_stamp') || 'null'); if (!s) return; if (this.TPLS.some(t => t.id === s.tpl)) this.tpl = s.tpl; Object.assign(this.common, s.common); this.TPLS.forEach(t => { Object.assign(t.data, s.data && s.data[t.id]); }); } catch (e) { /* 壞掉就用預設 */ } };

/* ───── 面板 ───── */
Stamp.init = function () {
  const K = this; K.load(); K.TPLS.forEach(t => { if ('date' in t.data) t.data.date = K.today(); });
  $('#pStamp').append(
    el('h3', {}, '印章種類'),
    el('div', { class: 'grid c4', id: 'stTpls' }, K.TPLS.map(t => el('button', { class: 'tool', 'data-id': t.id, onclick: () => { K.tpl = t.id; K.fields(); K.update(); } }, el('i', {}, t.icon), t.name))),
    el('div', { id: 'stFields' }),
    el('h3', {}, '顏色'), el('div', { class: 'swatches', id: 'stCols' }, K.COLORS.map(c => el('button', { class: 'sw', style: `background:${c}`, 'data-c': c, onclick: () => { K.common.color = c; K.sync(); K.update(); } })), el('input', { type: 'color', value: K.common.color, oninput: e => { K.common.color = e.target.value; K.sync(); K.update(); } })),
    el('div', { class: 'row' }, el('label', {}, '字型'), el('select', { id: 'stFont', onchange: e => { K.common.font = e.target.value; K.update(); } }, Object.entries(K.FONTS).map(([k, v]) => el('option', { value: k }, v[0])))),
    Modes.slider('仿舊', 0, 60, K.common.wear, v => { K.common.wear = v; K.update(); }, 'stWear'),
    Modes.slider('傾斜', -30, 30, K.common.rot, v => { K.common.rot = v; K.update(); }, 'stRot'),
    el('div', { class: 'row' }, el('button', { class: 'btn big', onclick: () => K.place() }, '🔖 蓋到圖片上')),
    el('div', { class: 'row' }, el('button', { class: 'btn', style: 'flex:1', onclick: () => { A.fileName = '印章'; A.openDoc(K.renderFull()); } }, '✏️ 當成新圖編輯'), el('button', { class: 'btn', style: 'flex:1', onclick: () => A.save() }, '💾 存成 PNG')),
    el('div', { class: 'note', html: '印章是<b>透明底</b>，按上方「複製」可直接貼到 Word／PPT／PDF。填過的內容只記在這台裝置，下次打開還在。' }),
  );
  $('#stFont').value = K.common.font; K.fields(); K.canvas = K.render(700);
  A.modes.stamp = { enter: () => { K.sync(); K.update(); } };
};
Stamp.sync = function () { $$('#stTpls .tool').forEach(b => b.classList.toggle('on', b.dataset.id === this.tpl)); $$('#stCols .sw').forEach(b => b.classList.toggle('on', b.dataset.c === this.common.color)); };
Stamp.fields = function () {
  const K = this, T = K.TPLS.find(t => t.id === K.tpl), host = $('#stFields'), d = T.data; host.innerHTML = ''; host.append(el('h3', {}, T.name + '內容'));
  if (T.id === 'status') host.append(el('div', { class: 'chips', style: 'max-height:118px;overflow:auto;margin-bottom:6px' }, K.STATUS.map(s => el('button', { class: 'chip', onclick: () => { d.text = s; K.fields(); K.update(); } }, s))));
  for (const [key, label, type, extra] of T.fields) {
    let inp;
    if (type === 'select') { inp = el('select', { onchange: e => { d[key] = e.target.value; K.update(); } }, extra.map(([v, t]) => el('option', { value: v }, t))); inp.value = d[key]; }
    else if (type === 'check') { inp = el('input', { type: 'checkbox', style: 'width:20px;height:20px;accent-color:#22a3a8', onchange: e => { d[key] = e.target.checked; K.update(); } }); inp.checked = !!d[key]; host.append(el('label', { class: 'row', style: 'cursor:pointer' }, inp, label)); continue; }
    else inp = el('input', { type: type === 'date' ? 'date' : 'text', value: d[key] ?? '', placeholder: extra || '', oninput: e => { d[key] = e.target.value; K.update(); } });
    host.append(el('div', { class: 'row' }, el('label', { style: 'min-width:62px' }, label), inp));
  }
  K.sync();
};
Stamp.place = function () {
  const c = this.renderFull();
  if (!A.doc) { A.fileName = '印章'; A.openDoc(c); return A.say('還沒有開圖片，先把印章當成新圖開啟了', 'talk'); }
  A.setMode('edit'); const k = Math.min(A.doc.width, A.doc.height) * 0.3 / Math.max(c.width, c.height); Editor.setTool('select'); Editor.addFloat(c, { w: c.width * k, h: c.height * k });
  A.say('拖到要蓋的位置、拉角落調大小，按 Enter 蓋下去！', 'point');
};
