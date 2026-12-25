'use strict';
/* 編輯模式：小畫家式工具 + 截圖標註工具 */
const Shapes = {
  heart(ctx, x, y, w, h) { ctx.moveTo(x + w / 2, y + h * 0.28); ctx.bezierCurveTo(x + w / 2, y + h * 0.05, x + w * 0.1, y - h * 0.08, x + w * 0.03, y + h * 0.28); ctx.bezierCurveTo(x - w * 0.05, y + h * 0.58, x + w * 0.3, y + h * 0.78, x + w / 2, y + h); ctx.bezierCurveTo(x + w * 0.7, y + h * 0.78, x + w * 1.05, y + h * 0.58, x + w * 0.97, y + h * 0.28); ctx.bezierCurveTo(x + w * 0.9, y - h * 0.08, x + w / 2, y + h * 0.05, x + w / 2, y + h * 0.28); ctx.closePath(); },
  star(ctx, x, y, w, h, n = 5, inner = 0.45) { for (let i = 0; i < n * 2; i++) { const r = i % 2 ? inner : 1, a = -Math.PI / 2 + i * Math.PI / n; ctx[i ? 'lineTo' : 'moveTo'](x + w / 2 + Math.cos(a) * r * w / 2, y + h / 2 + Math.sin(a) * r * h / 2); } ctx.closePath(); },
  round(ctx, x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); },
  hex(ctx, x, y, w, h) { for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + i * Math.PI / 3; ctx[i ? 'lineTo' : 'moveTo'](x + w / 2 + Math.cos(a) * w / 2 * 1.1, y + h / 2 + Math.sin(a) * h / 2); } ctx.closePath(); },
};

const Editor = {
  tool: 'select', color: '#e53935', fillMode: 'none', size: 6, sel: null, float: null, drag: null, num: 1,
  text: { family: '"Microsoft JhengHei","PingFang TC",sans-serif', bold: true, outline: 'white', bg: 'none' },
  COLORS: ['#e53935', '#ff9800', '#ffc93c', '#43a047', '#22a3a8', '#1e88e5', '#1f2f55', '#8e24aa', '#ff6b9d', '#795548', '#000000', '#ffffff'],
  TOOLS: [['select', '⬚', '選取', 'v'], ['hand', '✋', '平移', 'h'], ['pencil', '✏️', '鉛筆', 'p'], ['brush', '🖌️', '筆刷', 'b'], ['marker', '🖍️', '螢光筆', 'g'],
    ['eraser', '🧽', '橡皮擦', 'e'], ['fill', '🪣', '填色', 'f'], ['pick', '💧', '吸色', 'i'], ['text', '🔤', '文字', 't'], ['num', '①', '數字章', 'n'],
    ['arrow', '↗️', '箭頭', 'a'], ['line', '╱', '直線', 'l'], ['rect', '▭', '矩形', 'r'], ['round', '▢', '圓角', ''], ['ellipse', '◯', '橢圓', 'o'],
    ['tri', '△', '三角', ''], ['star', '☆', '星形', ''], ['heart', '♡', '愛心', ''], ['bubble', '💬', '對話框', ''], ['mosaic', '🔳', '馬賽克', 'm'],
    ['blur', '🌫️', '模糊', ''], ['cutout', '🪄', '去背', 'k'], ['sticker', '😀', '貼圖', 's']],
  cutOpt: { tol: 40, mode: 'global', clear: false },
  EMOJI: '😀 😂 😍 🥰 😎 🤔 😭 😡 👍 👏 🙏 💪 ❤️ ⭐ 🔥 ✨ 🎉 🎂 🎄 🎁 ☀️ 🌈 🌸 🐱 🐶 ✅ ❌ ⚠️ ❓ ❗ 💡 📌 👉 👆 🔒 💯'.split(' '),
};

Editor.init = function () {
  const E = this, P = $('#pEdit');
  P.append(
    el('h3', {}, '工具'),
    el('div', { class: 'grid', id: 'toolGrid' }, E.TOOLS.map(([id, ic, name, key]) => el('button', { class: 'tool', 'data-tool': id, title: name + (key ? `（${key.toUpperCase()}）` : ''), onclick: () => E.setTool(id) }, el('i', {}, ic), name))),
    el('div', { class: 'sub', id: 'subFloat', hidden: true }, el('h3', {}, '浮動圖層', el('small', {}, '拖曳移動・角落縮放・上方旋轉')),
      el('div', { class: 'grid c4' }, el('button', { class: 'btn teal', onclick: () => E.commitFloat() }, '✔ 固定'), el('button', { class: 'btn', onclick: () => E.cancelFloat() }, '✖ 取消'),
        el('button', { class: 'btn', onclick: () => { E.float.flip = !E.float.flip; A.render(); } }, '⇋ 翻轉'), el('button', { class: 'btn', onclick: () => { const f = E.float; E.commitFloat(); E.addFloat(f.src(), f); E.float.cx += 24; E.float.cy += 24; A.render(); } }, '⧉ 再一個'))),
    el('div', { class: 'sub', id: 'subText', hidden: true }, el('h3', {}, '文字內容'),
      el('textarea', { id: 'txtIn', placeholder: '在這裡打字…', oninput: e => E.updateText(e.target.value) }),
      el('div', { class: 'row' }, el('label', {}, '字型'), el('select', { id: 'txtFont', onchange: e => { E.text.family = e.target.value; E.updateText(); } },
        [['"Microsoft JhengHei","PingFang TC",sans-serif', '黑體'], ['"DFKai-SB","BiauKai","Kaiti TC",serif', '楷體'], ['"PMingLiU","Songti TC",serif', '明體'], ['"Comic Sans MS","Chalkboard SE",cursive', '手寫風'], ['Impact,"Arial Black",sans-serif', '粗黑英文'], ['Consolas,Menlo,monospace', '等寬']].map(([v, t]) => el('option', { value: v }, t)))),
      el('div', { class: 'chips', id: 'txtOpts' }, [['bold', '粗體'], ['o:white', '白邊'], ['o:black', '黑邊'], ['b:white', '白底'], ['b:yellow', '黃底'], ['b:dark', '黑底']].map(([k, t]) => el('button', { class: 'chip', 'data-k': k, onclick: () => E.toggleText(k) }, t)))),
    el('div', { class: 'sub', id: 'subSel', hidden: true }, el('h3', {}, '選取範圍', el('small', { id: 'selInfo' })),
      el('div', { class: 'grid c4' }, el('button', { class: 'btn teal', onclick: () => E.crop() }, '✂️ 裁切'), el('button', { class: 'btn', onclick: () => A.copy() }, '📑 複製'),
        el('button', { class: 'btn', onclick: () => E.cut() }, '剪下'), el('button', { class: 'btn', onclick: () => E.eraseSel() }, '清除'),
        el('button', { class: 'btn', onclick: () => E.regionFx('mosaic') }, '🔳 馬賽克'), el('button', { class: 'btn', onclick: () => E.regionFx('blur') }, '🌫️ 模糊'),
        el('button', { class: 'btn', onclick: () => E.spotlight() }, '🔦 聚光'), el('button', { class: 'btn', onclick: () => E.clearSel() }, '取消'))),
    el('div', { class: 'sub', id: 'subCut', hidden: true }, el('h3', {}, '去背', el('small', {}, '點圖片上要去掉的顏色')),
      el('button', { class: 'btn big', onclick: () => E.autoCut() }, '🪄 一鍵去背（自動找背景色）'),
      Modes.slider('容許度', 5, 120, E.cutOpt.tol, v => { E.cutOpt.tol = v; }, 'cutTol'),
      el('div', { class: 'chips', id: 'cutChips' }, [['global', '全圖同色'], ['connected', '只去相連區域']].map(([k, t]) => el('button', { class: 'chip', 'data-k': k, onclick: () => { E.cutOpt.mode = k; E.syncPanel(); } }, t)),
        el('button', { class: 'chip', id: 'cutClear', onclick: () => { E.cutOpt.clear = !E.cutOpt.clear; E.syncPanel(); } }, '🧽 橡皮擦擦成透明')),
      el('div', { class: 'row' }, el('button', { class: 'btn', style: 'flex:1', onclick: () => E.trim() }, '✂️ 裁掉透明邊'), el('button', { class: 'btn', style: 'flex:1', onclick: () => E.fillBg() }, '⬜ 透明補白底')),
      el('div', { class: 'note', html: '印章、簽名、Logo 用<b>全圖同色</b>；只想去掉外圍背景用<b>只去相連區域</b>。沒去乾淨就把容許度調高再按一次。存檔請選 <b>PNG</b> 才會保留透明。' })),
    el('div', { class: 'sub', id: 'subSticker', hidden: true }, el('h3', {}, 'Q版人物貼圖'),
      el('div', { class: 'stickers' }, Object.keys(MASCOTS).map(k => el('button', { title: k, onclick: () => E.addSticker(k) }, el('img', { src: MASCOTS[k], loading: 'lazy' })))),
      el('h3', {}, '表情符號'), el('div', { class: 'stickers' }, E.EMOJI.map(m => el('button', { onclick: () => E.addEmoji(m) }, m)))),
    el('h3', {}, '顏色'),
    el('div', { class: 'swatches', id: 'swatches' }, E.COLORS.map(c => el('button', { class: 'sw', style: `background:${c}`, 'data-c': c, onclick: () => E.setColor(c) })), el('input', { type: 'color', id: 'colorIn', value: E.color, oninput: e => E.setColor(e.target.value) })),
    el('div', { class: 'row' }, el('label', {}, '粗細'), el('input', { type: 'range', min: 1, max: 60, value: E.size, id: 'sizeIn', oninput: e => { E.size = +e.target.value; $('#sizeOut').textContent = E.size; } }), el('output', { id: 'sizeOut' }, E.size)),
    el('div', { class: 'row' }, el('label', {}, '形狀'), el('div', { class: 'chips', id: 'fillChips' }, [['none', '外框'], ['solid', '實心'], ['soft', '半透明']].map(([k, t]) => el('button', { class: 'chip', 'data-k': k, onclick: () => { E.fillMode = k; E.syncPanel(); } }, t)))),
    el('h3', {}, '影像'),
    el('div', { class: 'grid c4' }, el('button', { class: 'btn', onclick: () => E.rotate(-90) }, '↺ 左轉'), el('button', { class: 'btn', onclick: () => E.rotate(90) }, '↻ 右轉'),
      el('button', { class: 'btn', onclick: () => E.flipDoc(true) }, '⇋ 水平'), el('button', { class: 'btn', onclick: () => E.flipDoc(false) }, '⇅ 垂直'),
      el('button', { class: 'btn', onclick: () => E.resizeDlg() }, '📐 尺寸'), el('button', { class: 'btn', onclick: () => E.rotateDlg() }, '📏 轉正'),
      el('button', { class: 'btn', onclick: () => E.canvasDlg() }, '➕ 留邊'), el('button', { class: 'btn', onclick: () => E.selectAll() }, '⬚ 全選')),
  );
  const v = A.view, pts = new Map(); let pinch = null;
  v.addEventListener('pointerdown', e => {
    if (A.mode !== 'edit' || A.pending || !A.doc) return;
    pts.set(e.pointerId, e);
    if (pts.size === 2) { E.drag = null; const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), z: A.zoom, cx: (a.clientX + b.clientX) / 2, cy: (a.clientY + b.clientY) / 2 }; A.render(); return; }
    if (pts.size > 2) return;
    v.setPointerCapture(e.pointerId); E.touch = e.pointerType === 'touch'; E.down(A.pt(e), e);
  });
  v.addEventListener('pointermove', e => {
    if (A.mode !== 'edit' || !A.doc) return;
    if (pts.has(e.pointerId)) pts.set(e.pointerId, e);
    if (pinch && pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), cx = (a.clientX + b.clientX) / 2, cy = (a.clientY + b.clientY) / 2;
      const s = $('#scroller'); s.scrollLeft -= cx - pinch.cx; s.scrollTop -= cy - pinch.cy; pinch.cx = cx; pinch.cy = cy; A.setZoom(pinch.z * d / pinch.d, cx, cy); return; }
    if (E.drag) { E.move(A.pt(e), e); A.render(); }
  });
  const up = e => { pts.delete(e.pointerId); if (pinch) { if (pts.size < 2) pinch = null; return; } if (E.drag) { E.up(A.pt(e), e); A.render(); } };
  v.addEventListener('pointerup', up); v.addEventListener('pointercancel', up);
  E.setTool('select'); E.setColor(E.color);
};

Editor.setTool = function (t) {
  if (this.float && !(t === 'text' && this.float.kind === 'text')) this.commitFloat();
  this.tool = t; this.syncPanel();
  A.view.style.cursor = { hand: 'grab', text: 'text', pick: 'crosshair', select: 'crosshair' }[t] || 'crosshair';
  if (t === 'num') A.say(`數字章從 ${this.num} 開始，點圖片蓋章（雙擊按鈕歸 1）`, 'point');
  if (t === 'num' && this._lastNumClick && Date.now() - this._lastNumClick < 400) { this.num = 1; A.toast('數字章歸 1'); }
  if (t === 'num') this._lastNumClick = Date.now();
};
Editor.setColor = function (c) { this.color = c; $('#colorIn').value = c; if (this.float && this.float.kind === 'text') this.updateText(); this.syncPanel(); };
Editor.syncPanel = function () {
  const E = this;
  $$('#toolGrid .tool').forEach(b => b.classList.toggle('on', b.dataset.tool === E.tool));
  $$('#swatches .sw').forEach(b => b.classList.toggle('on', b.dataset.c === E.color));
  $$('#fillChips .chip').forEach(b => b.classList.toggle('on', b.dataset.k === E.fillMode));
  $('#subFloat').hidden = !E.float;
  $('#subText').hidden = !(E.float && E.float.kind === 'text');
  $('#subSel').hidden = !E.sel;
  $('#subSticker').hidden = E.tool !== 'sticker';
  $('#subCut').hidden = E.tool !== 'cutout';
  $$('#cutChips [data-k]').forEach(b => b.classList.toggle('on', b.dataset.k === E.cutOpt.mode)); $('#cutClear').classList.toggle('on', E.cutOpt.clear);
  if (E.sel) $('#selInfo').textContent = `${E.sel.w} × ${E.sel.h}`;
  const t = E.text; $$('#txtOpts .chip').forEach(b => { const k = b.dataset.k; b.classList.toggle('on', k === 'bold' ? t.bold : k[0] === 'o' ? t.outline === k.slice(2) : t.bg === k.slice(2)); });
};

/* ───── 指標事件 ───── */
Editor.down = function (p, e) {
  const E = this, d = A.doc;
  if (E.float) { const h = E.hitFloat(p); if (h) { E.drag = { type: 'float', h, p0: p, f0: { ...E.float } }; return; } E.commitFloat(); if (E.tool === 'text' || E.tool === 'sticker' || E.tool === 'select') return; }
  switch (E.tool) {
    case 'hand': { const s = $('#scroller'); E.drag = { type: 'pan', x: e.clientX, y: e.clientY, l: s.scrollLeft, t: s.scrollTop }; break; }
    case 'select':
      if (E.sel && p.x >= E.sel.x && p.x <= E.sel.x + E.sel.w && p.y >= E.sel.y && p.y <= E.sel.y + E.sel.h) { E.lift(); E.drag = { type: 'float', h: 'move', p0: p, f0: { ...E.float } }; }
      else { E.sel = null; E.drag = { type: 'sel', p0: p, p1: p }; E.syncPanel(); }
      break;
    case 'pencil': case 'brush': case 'marker': case 'eraser': E.drag = { type: 'stroke', s: { tool: E.tool, pts: [p], color: E.color, size: E.sz, clear: E.cutOpt.clear } }; break;
    case 'fill': A.busy('填色中…', () => { A.push(); E.flood(Math.floor(p.x), Math.floor(p.y)); A.render(); }); break;
    case 'pick': { const q = d.getContext('2d').getImageData(clamp(Math.floor(p.x), 0, d.width - 1), clamp(Math.floor(p.y), 0, d.height - 1), 1, 1).data; E.setColor('#' + [q[0], q[1], q[2]].map(v => v.toString(16).padStart(2, '0')).join('')); A.toast('已吸取顏色 ' + E.color); break; }
    case 'text': E.newText(p); break;
    case 'cutout': { const X = clamp(Math.floor(p.x), 0, d.width - 1), Y = clamp(Math.floor(p.y), 0, d.height - 1), q = d.getContext('2d').getImageData(X, Y, 1, 1).data;
      if (q[3] < 10) { A.say('這裡已經是透明的了', 'think'); break; } E.keyOut([q[0], q[1], q[2]], Y * d.width + X); break; }
    case 'num': { A.push(); const x = d.getContext('2d'), r = Math.max(14, E.sz * 3); x.beginPath(); x.arc(p.x, p.y, r, 0, 7); x.fillStyle = E.color; x.fill(); x.lineWidth = r * 0.14; x.strokeStyle = '#fff'; x.stroke();
      x.fillStyle = E.lum(E.color) > 0.6 ? '#1f2f55' : '#fff'; x.font = `bold ${r * 1.15}px "Segoe UI",sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(E.num++, p.x, p.y + r * 0.06); A.render(); break; }
    case 'sticker': A.say('從右邊（下面）挑一個貼圖點一下', 'point'); break;
    default: E.drag = { type: 'shape', tool: E.tool, p0: p, p1: p, shift: e.shiftKey };
  }
};
Editor.move = function (p, e) {
  const E = this, g = E.drag;
  if (g.type === 'pan') { const s = $('#scroller'); s.scrollLeft = g.l - (e.clientX - g.x); s.scrollTop = g.t - (e.clientY - g.y); }
  else if (g.type === 'sel') g.p1 = p;
  else if (g.type === 'stroke') { const l = g.s.pts[g.s.pts.length - 1]; if (Math.hypot(p.x - l.x, p.y - l.y) > 0.8 / A.zoom) g.s.pts.push(p); }
  else if (g.type === 'shape') { g.p1 = p; g.shift = e.shiftKey; }
  else if (g.type === 'float') {
    const f = E.float, f0 = g.f0;
    if (g.h === 'move') { f.cx = f0.cx + p.x - g.p0.x; f.cy = f0.cy + p.y - g.p0.y; }
    else if (g.h === 'rot') { f.a = Math.atan2(p.y - f.cy, p.x - f.cx) + Math.PI / 2; if (e.shiftKey) f.a = Math.round(f.a / (Math.PI / 12)) * Math.PI / 12; }
    else { const k = Math.max(0.03, Math.hypot(p.x - f0.cx, p.y - f0.cy) / Math.hypot(g.p0.x - f0.cx, g.p0.y - f0.cy)); f.w = f0.w * k; f.h = f0.h * k; }
  }
};
Editor.up = function (p) {
  const E = this, g = E.drag, d = A.doc; E.drag = null;
  if (g.type === 'sel') { const r = E.rect(g.p0, g.p1, true); if (r.w > 3 && r.h > 3) { E.sel = r; A.say('選好了！可以裁切、複製或打馬賽克', 'point'); } E.syncPanel(); }
  else if (g.type === 'stroke') { A.push(); E.drawStroke(d.getContext('2d'), g.s); }
  else if (g.type === 'shape') {
    if (Math.hypot(g.p1.x - g.p0.x, g.p1.y - g.p0.y) < 3) return;
    if (g.tool === 'mosaic' || g.tool === 'blur') { const r = E.rect(g.p0, g.p1, true); if (r.w > 3 && r.h > 3) { A.push(); E.applyRegion(g.tool, r); } }
    else { A.push(); E.drawShape(d.getContext('2d'), g); }
  }
};
Editor.rect = function (a, b, clampDoc) {
  let x = Math.min(a.x, b.x), y = Math.min(a.y, b.y), x2 = Math.max(a.x, b.x), y2 = Math.max(a.y, b.y);
  if (clampDoc) { x = clamp(Math.round(x), 0, A.doc.width); y = clamp(Math.round(y), 0, A.doc.height); x2 = clamp(Math.round(x2), 0, A.doc.width); y2 = clamp(Math.round(y2), 0, A.doc.height); }
  return { x, y, w: x2 - x, h: y2 - y };
};
/** 實際筆寬：大圖自動放大，免得 4K 截圖上線條細到看不見 */
Object.defineProperty(Editor, 'sz', { get() { return this.size * Math.max(1, A.doc ? Math.max(A.doc.width, A.doc.height) / 1200 : 1); } });
Editor.lum = c => { const n = parseInt(c.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * (n >> 8 & 255) + 0.114 * (n & 255)) / 255; };

/* ───── 繪製 ───── */
Editor.drawStroke = function (ctx, s) {
  ctx.save(); ctx.lineJoin = ctx.lineCap = 'round'; ctx.strokeStyle = s.color; ctx.lineWidth = s.size;
  if (s.tool === 'pencil') ctx.lineWidth = Math.max(1, s.size / 3);
  if (s.tool === 'marker') { ctx.lineWidth = s.size * 2.6 + 6; ctx.globalAlpha = 0.55; ctx.globalCompositeOperation = 'multiply'; ctx.lineCap = 'butt'; }
  if (s.tool === 'eraser') { ctx.lineWidth = s.size * 2 + 4; ctx.strokeStyle = '#fff'; if (s.clear) ctx.globalCompositeOperation = 'destination-out'; }
  const p = s.pts; ctx.beginPath(); ctx.moveTo(p[0].x, p[0].y);
  if (p.length < 3) { const q = p[p.length - 1]; ctx.lineTo(q.x + 0.01, q.y + 0.01); }
  else { for (let i = 1; i < p.length - 1; i++) ctx.quadraticCurveTo(p[i].x, p[i].y, (p[i].x + p[i + 1].x) / 2, (p[i].y + p[i + 1].y) / 2); ctx.lineTo(p[p.length - 1].x, p[p.length - 1].y); }
  ctx.stroke(); ctx.restore();
};
Editor.drawShape = function (ctx, g) {
  const E = this, t = g.tool; let { p0, p1 } = g;
  if (g.shift) {
    if (t === 'line' || t === 'arrow') { const a = Math.round(Math.atan2(p1.y - p0.y, p1.x - p0.x) / (Math.PI / 4)) * Math.PI / 4, l = Math.hypot(p1.x - p0.x, p1.y - p0.y); p1 = { x: p0.x + Math.cos(a) * l, y: p0.y + Math.sin(a) * l }; }
    else { const m = Math.max(Math.abs(p1.x - p0.x), Math.abs(p1.y - p0.y)); p1 = { x: p0.x + Math.sign(p1.x - p0.x) * m, y: p0.y + Math.sign(p1.y - p0.y) * m }; }
  }
  const r = E.rect(p0, p1), lw = Math.max(1, E.sz);
  ctx.save(); ctx.lineJoin = ctx.lineCap = 'round'; ctx.lineWidth = lw; ctx.strokeStyle = ctx.fillStyle = E.color; ctx.beginPath();
  if (t === 'mosaic' || t === 'blur') { ctx.setLineDash([8 / A.zoom, 6 / A.zoom]); ctx.lineWidth = 2 / A.zoom; ctx.strokeStyle = '#ff6b5e'; ctx.strokeRect(r.x, r.y, r.w, r.h); ctx.restore(); return; }
  if (t === 'line' || t === 'arrow') {
    const a = Math.atan2(p1.y - p0.y, p1.x - p0.x), hl = t === 'arrow' ? Math.min(lw * 3.2 + 10, Math.hypot(p1.x - p0.x, p1.y - p0.y) * 0.6) : 0;
    ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x - Math.cos(a) * hl * 0.8, p1.y - Math.sin(a) * hl * 0.8); ctx.stroke();
    if (t === 'arrow') { ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p1.x - Math.cos(a - 0.42) * hl * 1.15, p1.y - Math.sin(a - 0.42) * hl * 1.15); ctx.lineTo(p1.x - Math.cos(a + 0.42) * hl * 1.15, p1.y - Math.sin(a + 0.42) * hl * 1.15); ctx.closePath(); ctx.fill(); }
    ctx.restore(); return;
  }
  if (t === 'rect') ctx.rect(r.x, r.y, r.w, r.h);
  else if (t === 'round') Shapes.round(ctx, r.x, r.y, r.w, r.h, Math.min(r.w, r.h) * 0.2);
  else if (t === 'ellipse') ctx.ellipse(r.x + r.w / 2, r.y + r.h / 2, r.w / 2, r.h / 2, 0, 0, 7);
  else if (t === 'tri') { ctx.moveTo(r.x + r.w / 2, r.y); ctx.lineTo(r.x + r.w, r.y + r.h); ctx.lineTo(r.x, r.y + r.h); ctx.closePath(); }
  else if (t === 'star') Shapes.star(ctx, r.x, r.y, r.w, r.h);
  else if (t === 'heart') Shapes.heart(ctx, r.x, r.y, r.w, r.h);
  else if (t === 'bubble') { const bh = r.h * 0.78, rr = Math.min(r.w, bh) * 0.25; Shapes.round(ctx, r.x, r.y, r.w, bh, rr); ctx.moveTo(r.x + r.w * 0.2, r.y + bh - 1); ctx.lineTo(r.x + r.w * 0.14, r.y + r.h); ctx.lineTo(r.x + r.w * 0.42, r.y + bh - 1); }
  if (E.fillMode === 'solid') ctx.fill();
  else if (E.fillMode === 'soft') { ctx.globalAlpha = 0.28; ctx.fill(); ctx.globalAlpha = 1; ctx.stroke(); }
  else { if (t === 'bubble') { ctx.fillStyle = '#fff'; ctx.fill(); } ctx.stroke(); }
  ctx.restore();
};
Editor.applyRegion = function (kind, r) {
  const d = A.doc, x = d.getContext('2d'), src = mk(r.w, r.h); src.getContext('2d').drawImage(d, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h);
  if (kind === 'mosaic') { const b = Math.max(6, Math.round(Math.min(r.w, r.h) / 14), this.size), t = mk(Math.ceil(r.w / b), Math.ceil(r.h / b)); t.getContext('2d').drawImage(src, 0, 0, t.width, t.height);
    x.save(); x.imageSmoothingEnabled = false; x.drawImage(t, 0, 0, t.width, t.height, r.x, r.y, r.w, r.h); x.restore(); }
  else x.drawImage(F.blur(src, Math.max(6, Math.min(r.w, r.h) / 12)), r.x, r.y);
};
Editor.flood = function (sx, sy) {
  const d = A.doc, w = d.width, h = d.height; if (sx < 0 || sy < 0 || sx >= w || sy >= h) return;
  const x = d.getContext('2d'), im = x.getImageData(0, 0, w, h), px = im.data, n = parseInt(this.color.slice(1), 16), R = n >> 16, G = n >> 8 & 255, B = n & 255;
  const i0 = (sy * w + sx) * 4, r0 = px[i0], g0 = px[i0 + 1], b0 = px[i0 + 2], a0 = px[i0 + 3], tol = 40;
  const seen = new Uint8Array(w * h), ok = i => !seen[i] && Math.abs(px[i * 4] - r0) + Math.abs(px[i * 4 + 1] - g0) + Math.abs(px[i * 4 + 2] - b0) + Math.abs(px[i * 4 + 3] - a0) <= tol;
  const st = [sy * w + sx];
  while (st.length) {
    let i = st.pop(); if (!ok(i)) continue; const y = Math.floor(i / w); let l = i, r = i; const row = y * w;
    while (l > row && ok(l - 1)) l--; while (r < row + w - 1 && ok(r + 1)) r++;
    for (let j = l; j <= r; j++) { seen[j] = 1; px[j * 4] = R; px[j * 4 + 1] = G; px[j * 4 + 2] = B; px[j * 4 + 3] = 255; if (y > 0 && ok(j - w)) st.push(j - w); if (y < h - 1 && ok(j + w)) st.push(j + w); }
  }
  x.putImageData(im, 0, 0);
};

/* ───── 去背 ───── */
/** 把接近 bg 的顏色變透明。seed = 點擊位置的像素索引（一鍵去背時為 null）。邊緣依色差做半透明並還原顏色，不留白邊。 */
Editor.keyOut = function (bg, seed) {
  const E = this;
  return A.busy('去背中…', () => {
    const d = A.doc, w = d.width, h = d.height, x = d.getContext('2d'), im = x.getImageData(0, 0, w, h), p = im.data, tol = E.cutOpt.tol, fe = Math.max(14, tol * 0.6), lim = tol + fe; let n = 0;
    const dist = i => Math.max(Math.abs(p[i] - bg[0]), Math.abs(p[i + 1] - bg[1]), Math.abs(p[i + 2] - bg[2]));
    const kill = (i, dd) => { const a = dd <= tol ? 0 : (dd - tol) / fe; if (a > 0) for (let k = 0; k < 3; k++) p[i + k] = clamp((p[i + k] - bg[k] * (1 - a)) / a, 0, 255); p[i + 3] *= a; n++; };
    if (E.cutOpt.mode === 'global') { for (let i = 0; i < p.length; i += 4) { if (!p[i + 3]) continue; const dd = dist(i); if (dd < lim) kill(i, dd); } }
    else {
      const seen = new Uint8Array(w * h), st = [];
      if (seed != null) st.push(seed);
      else for (let y = 0; y < h; y++) for (let X = 0; X < w; X++) { const j = y * w + X; if (!p[j * 4 + 3]) continue; if (X === 0 || y === 0 || X === w - 1 || y === h - 1 || !p[(j - 1) * 4 + 3] || !p[(j + 1) * 4 + 3] || !p[(j - w) * 4 + 3] || !p[(j + w) * 4 + 3]) st.push(j); }
      while (st.length) {
        const j = st.pop(); if (seen[j]) continue; seen[j] = 1; const i = j * 4; if (!p[i + 3]) continue; const dd = dist(i); if (dd >= lim) continue; kill(i, dd); if (dd > tol) continue; // 半透明邊緣不再往外擴散
        const X = j % w; if (X > 0) st.push(j - 1); if (X < w - 1) st.push(j + 1); if (j >= w) st.push(j - w); if (j < w * (h - 1)) st.push(j + w);
      }
    }
    if (!n) return A.say('沒有找到可以去掉的顏色，把容許度調高試試', 'think');
    A.push(); x.putImageData(im, 0, 0); E.cutOpt.clear = true; E.syncPanel(); A.render();
    A.say('去背完成！存成 PNG 就是透明背景', 'laugh');
  });
};
Editor.autoCut = function () {
  if (!A.doc) return; this.commitFloat(); this.sel = null;
  const s = scaled(A.doc, 400), p = s.getContext('2d').getImageData(0, 0, s.width, s.height).data, cnt = new Map();
  for (let i = 0; i < p.length; i += 4) { if (p[i + 3] < 200) continue; const k = (p[i] >> 4) << 8 | (p[i + 1] >> 4) << 4 | p[i + 2] >> 4; let c = cnt.get(k); if (!c) cnt.set(k, c = [0, 0, 0, 0]); c[0]++; c[1] += p[i]; c[2] += p[i + 1]; c[3] += p[i + 2]; }
  let best = null; for (const c of cnt.values()) if (!best || c[0] > best[0]) best = c;
  if (!best) return A.say('整張都是透明的了', 'think');
  return this.keyOut([best[1] / best[0], best[2] / best[0], best[3] / best[0]], null);
};
Editor.trim = function () {
  if (!A.doc) return; this.commitFloat(); const d = A.doc, w = d.width, h = d.height, p = d.getContext('2d').getImageData(0, 0, w, h).data; let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (p[(y * w + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return A.say('整張都是透明的，沒東西可以留', 'confused'); if (x0 === 0 && y0 === 0 && x1 === w - 1 && y1 === h - 1) return A.say('四周沒有透明邊可以裁', 'think');
  const o = mk(x1 - x0 + 1, y1 - y0 + 1); o.getContext('2d').drawImage(d, -x0, -y0); this.sel = null; A.setDoc(o); A.say('透明邊裁掉了！', 'laugh');
};
Editor.fillBg = function () { if (!A.doc) return; this.commitFloat(); const d = A.doc, o = mk(d.width, d.height), x = o.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, o.width, o.height); x.drawImage(d, 0, 0); A.setDoc(o); };

/* ───── 浮動圖層（貼上的圖、貼圖、文字、搬移的選取） ───── */
Editor.addFloat = function (c, opt = {}) {
  this.commitFloat(); this.sel = null;
  const ctr = this.viewCenter(), w = opt.w || c.width, h = opt.h || c.height;
  this.float = { kind: opt.kind || 'img', c, cx: opt.cx ?? ctr.x, cy: opt.cy ?? ctr.y, w, h, a: opt.a || 0, flip: !!opt.flip, lifted: false, t: opt.t, src() { return this.c; } };
  this.syncPanel(); A.render(); return this.float;
};
Editor.viewCenter = function () { const b = $('#scroller').getBoundingClientRect(), p = A.pt({ clientX: b.left + b.width / 2, clientY: b.top + b.height / 2 }); return { x: clamp(p.x, 0, A.doc.width), y: clamp(p.y, 0, A.doc.height) }; };
Editor.addSticker = async function (k) {
  if (!A.doc) return A.say('先開一張圖片或空白畫布', 'point');
  if (!A.IMG[k]) A.IMG[k] = await A.loadImg(MASCOTS[k]);
  const img = A.IMG[k], c = mk(img.naturalWidth, img.naturalHeight); c.getContext('2d').drawImage(img, 0, 0);
  const s = Math.min(A.doc.width, A.doc.height) * 0.32 / Math.max(c.width, c.height);
  this.addFloat(c, { w: c.width * s, h: c.height * s }); A.say('拖曳移動、拉角落縮放，按 Enter 固定', 'wink');
};
Editor.addEmoji = function (m) {
  if (!A.doc) return A.say('先開一張圖片或空白畫布', 'point');
  const c = mk(280, 280), x = c.getContext('2d'); x.font = '220px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(m, 140, 152);
  const s = Math.min(A.doc.width, A.doc.height) * 0.16 / 280; this.addFloat(c, { w: 280 * s, h: 280 * s });
};
Editor.drawFloat = function (ctx, f) { ctx.save(); ctx.translate(f.cx, f.cy); ctx.rotate(f.a); if (f.flip) ctx.scale(-1, 1); ctx.imageSmoothingQuality = 'high'; ctx.drawImage(f.c, -f.w / 2, -f.h / 2, f.w, f.h); ctx.restore(); };
Editor.hitFloat = function (p) {
  const f = this.float, c = Math.cos(-f.a), s = Math.sin(-f.a), dx = p.x - f.cx, dy = p.y - f.cy, lx = dx * c - dy * s, ly = dx * s + dy * c, hr = (this.touch ? 24 : 12) / A.zoom;
  if (Math.hypot(lx, ly + f.h / 2 + 30 / A.zoom) < hr * 1.2) return 'rot';
  for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) if (Math.hypot(lx - sx * f.w / 2, ly - sy * f.h / 2) < hr) return 'size';
  return Math.abs(lx) <= f.w / 2 && Math.abs(ly) <= f.h / 2 ? 'move' : null;
};
Editor.commitFloat = function () {
  const f = this.float; if (!f) return; this.float = null;
  if (f.kind === 'text' && !f.t.text.trim()) { this.syncPanel(); A.render(); return; }
  if (!f.lifted) A.push(); this.drawFloat(A.doc.getContext('2d'), f); this.syncPanel(); A.render();
};
Editor.cancelFloat = function () { const f = this.float; if (!f) return false; this.float = null; if (f.lifted && A.hist.length) { A.doc = A.hist.pop(); } this.syncPanel(); A.syncBtns(); A.render(); return true; };
Editor.dropFloat = function () { this.float = null; this.sel = null; this.drag = null; this.syncPanel(); };
Editor.lift = function () { const r = this.sel, c = this.selCanvas(); A.push(); const x = A.doc.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(r.x, r.y, r.w, r.h); this.addFloat(c, { cx: r.x + r.w / 2, cy: r.y + r.h / 2 }); this.float.lifted = true; };

/* ───── 文字 ───── */
Editor.renderText = function (t) {
  const fs = 96, font = `${t.bold ? 'bold ' : ''}${fs}px ${t.family}`, lines = (t.text || ' ').split('\n'), m = mk(1, 1).getContext('2d'); m.font = font;
  const pad = fs * 0.28, lh = fs * 1.25, w = Math.max(...lines.map(l => m.measureText(l || ' ').width)) + pad * 2, h = lines.length * lh + pad * 1.4;
  const c = mk(w, h), x = c.getContext('2d');
  if (t.bg !== 'none') { x.fillStyle = { white: '#fff', yellow: '#ffe45c', dark: '#1f2f55' }[t.bg]; x.beginPath(); Shapes.round(x, 0, 0, c.width, c.height, fs * 0.28); x.fill(); }
  x.font = font; x.textBaseline = 'middle'; x.lineJoin = 'round';
  lines.forEach((l, i) => { const y = pad * 0.7 + lh * (i + 0.5); if (t.outline !== 'none') { x.strokeStyle = t.outline; x.lineWidth = fs * 0.16; x.strokeText(l, pad, y); } x.fillStyle = t.color; x.fillText(l, pad, y); });
  return c;
};
Editor.newText = function (p) {
  const t = { ...this.text, color: this.color, text: '' }, c = this.renderText({ ...t, text: '輸入文字' });
  const k = Math.max(this.sz * 5 + 10, 30 / A.zoom) / 96;
  const f = this.addFloat(c, { kind: 'text', t, w: c.width * k, h: c.height * k, cx: p.x + c.width * k / 2, cy: p.y }); f.k = k; f.ghost = true;
  const ta = $('#txtIn'); ta.value = ''; if (!A.isMobile) setTimeout(() => ta.focus(), 30); else A.say('在下面的框框輸入文字', 'point');
};
Editor.updateText = function (text) {
  const f = this.float; if (!f || f.kind !== 'text') return;
  if (text != null) f.t.text = text; Object.assign(f.t, this.text, { color: this.color });
  const k = f.w / f.c.width, left = f.cx - f.w / 2, top = f.cy - f.h / 2; f.ghost = !f.t.text;
  f.c = this.renderText(f.ghost ? { ...f.t, text: '輸入文字' } : f.t); f.w = f.c.width * k; f.h = f.c.height * k; if (!f.a) { f.cx = left + f.w / 2; f.cy = top + f.h / 2; }
  A.render();
};
Editor.toggleText = function (k) { const t = this.text; if (k === 'bold') t.bold = !t.bold; else if (k[0] === 'o') t.outline = t.outline === k.slice(2) ? 'none' : k.slice(2); else t.bg = t.bg === k.slice(2) ? 'none' : k.slice(2); this.updateText(); this.syncPanel(); };

/* ───── 選取範圍動作 ───── */
Editor.selCanvas = function () { const r = this.sel; if (!r || !A.doc) return null; const c = mk(r.w, r.h); c.getContext('2d').drawImage(A.doc, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h); return c; };
Editor.clearSel = function () { this.sel = null; this.syncPanel(); A.render(); };
Editor.selectAll = function () { if (!A.doc) return; this.commitFloat(); this.setTool('select'); this.sel = { x: 0, y: 0, w: A.doc.width, h: A.doc.height }; this.syncPanel(); A.render(); };
Editor.crop = function () { const c = this.selCanvas(); if (!c) return; this.sel = null; A.setDoc(c); A.say('裁好了！', 'laugh'); };
Editor.eraseSel = function () { const r = this.sel; if (!r) return; A.push(); const x = A.doc.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(r.x, r.y, r.w, r.h); A.render(); };
Editor.cut = async function () { await A.copy(); this.eraseSel(); this.clearSel(); };
Editor.regionFx = function (k) { if (!this.sel) return; A.push(); this.applyRegion(k, this.sel); this.clearSel(); };
Editor.spotlight = function () { const r = this.sel; if (!r) return; A.push(); const x = A.doc.getContext('2d'); x.save(); x.beginPath(); x.rect(0, 0, A.doc.width, A.doc.height); x.rect(r.x, r.y, r.w, r.h); x.fillStyle = 'rgba(0,0,0,.55)'; x.fill('evenodd'); x.strokeStyle = this.color; x.lineWidth = Math.max(2, this.sz / 2); x.strokeRect(r.x, r.y, r.w, r.h); x.restore(); this.clearSel(); };

/* ───── 整張影像 ───── */
Editor.rotate = function (deg) {
  if (!A.doc) return; this.commitFloat(); this.sel = null; const d = A.doc, rad = deg * Math.PI / 180, s = Math.abs(Math.sin(rad)), c = Math.abs(Math.cos(rad));
  const o = mk(d.width * c + d.height * s, d.height * c + d.width * s), x = o.getContext('2d');
  if (deg % 90) { x.fillStyle = '#fff'; x.fillRect(0, 0, o.width, o.height); }
  x.translate(o.width / 2, o.height / 2); x.rotate(rad); x.imageSmoothingQuality = 'high'; x.drawImage(d, -d.width / 2, -d.height / 2); A.setDoc(o);
};
Editor.flipDoc = function (horiz) { if (!A.doc) return; this.commitFloat(); const d = A.doc, o = mk(d.width, d.height), x = o.getContext('2d'); x.translate(horiz ? d.width : 0, horiz ? 0 : d.height); x.scale(horiz ? -1 : 1, horiz ? 1 : -1); x.drawImage(d, 0, 0); A.setDoc(o); };
Editor.resizeDlg = async function () {
  if (!A.doc) return; const d = A.doc, ar = d.width / d.height;
  const r = await A.ask('調整影像尺寸', [
    { key: 'w', label: '寬 (px)', type: 'number', value: d.width, min: 1, max: 8000, oninput: i => { if (i.lock.checked) i.h.value = Math.round(i.w.value / ar); } },
    { key: 'h', label: '高 (px)', type: 'number', value: d.height, min: 1, max: 8000, oninput: i => { if (i.lock.checked) i.w.value = Math.round(i.h.value * ar); } },
    { key: 'lock', label: '鎖定比例', type: 'check', value: true }]);
  if (!r || !r.w || !r.h) return; this.commitFloat();
  let src = d; if (r.w < d.width) src = scaled(d, Math.max(r.w, r.h) * 2 > Math.max(d.width, d.height) ? 1e9 : Math.max(r.w, r.h) * 2);
  const o = mk(clamp(r.w, 1, 8000), clamp(r.h, 1, 8000)), x = o.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, o.width, o.height); A.setDoc(o);
};
Editor.rotateDlg = async function () { if (!A.doc) return; const r = await A.ask('旋轉任意角度（轉正歪斜照片）', [{ key: 'a', label: '角度 (°)', type: 'number', value: 5, min: -180, max: 180, step: 0.5 }, { type: 'note', html: '正數順時針、負數逆時針，四角會補白。' }]); if (r && r.a) this.rotate(r.a); };
Editor.canvasDlg = async function () {
  if (!A.doc) return; const r = await A.ask('畫布留邊（四周加上空白）', [{ key: 'm', label: '邊寬 (px)', type: 'number', value: Math.round(Math.max(A.doc.width, A.doc.height) * 0.05), min: 1, max: 2000 }, { key: 'bg', label: '顏色', type: 'color', value: '#ffffff' }]);
  if (!r || !r.m) return; this.commitFloat(); const d = A.doc, o = mk(d.width + r.m * 2, d.height + r.m * 2), x = o.getContext('2d'); x.fillStyle = r.bg; x.fillRect(0, 0, o.width, o.height); x.drawImage(d, r.m, r.m); A.setDoc(o);
};

/* ───── 疊加顯示（選取框、預覽、把手） ───── */
Editor.overlay = function (ctx) {
  const E = this, g = E.drag, z = A.zoom, u = 1 / z;
  if (g && g.type === 'stroke') E.drawStroke(ctx, g.s);
  if (g && g.type === 'shape') E.drawShape(ctx, g);
  const r = g && g.type === 'sel' ? E.rect(g.p0, g.p1, true) : E.sel;
  if (r && r.w > 0 && r.h > 0) {
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, A.doc.width, A.doc.height); ctx.rect(r.x, r.y, r.w, r.h); ctx.fillStyle = 'rgba(31,47,85,.35)'; ctx.fill('evenodd');
    ctx.lineWidth = 1.5 * u; ctx.strokeStyle = '#fff'; ctx.strokeRect(r.x, r.y, r.w, r.h); ctx.setLineDash([6 * u, 5 * u]); ctx.strokeStyle = '#ff6b5e'; ctx.strokeRect(r.x, r.y, r.w, r.h); ctx.setLineDash([]);
    const t = `${r.w} × ${r.h}`; ctx.font = `600 ${13 * u}px "Segoe UI",sans-serif`; const tw = ctx.measureText(t).width + 12 * u, ty = r.y > 26 * u ? r.y - 24 * u : r.y + 4 * u;
    ctx.fillStyle = '#1f2f55'; ctx.fillRect(r.x, ty, tw, 20 * u); ctx.fillStyle = '#fff'; ctx.textBaseline = 'middle'; ctx.fillText(t, r.x + 6 * u, ty + 10.5 * u); ctx.restore();
  }
  const f = E.float;
  if (f) {
    if (f.ghost) ctx.globalAlpha = 0.35; E.drawFloat(ctx, f); ctx.globalAlpha = 1;
    ctx.save(); ctx.translate(f.cx, f.cy); ctx.rotate(f.a);
    ctx.lineWidth = 1.5 * u; ctx.strokeStyle = '#fff'; ctx.strokeRect(-f.w / 2, -f.h / 2, f.w, f.h); ctx.setLineDash([6 * u, 5 * u]); ctx.strokeStyle = '#22a3a8'; ctx.strokeRect(-f.w / 2, -f.h / 2, f.w, f.h); ctx.setLineDash([]);
    ctx.beginPath(); ctx.moveTo(0, -f.h / 2); ctx.lineTo(0, -f.h / 2 - 30 * u); ctx.stroke();
    const hs = (E.touch ? 9 : 6) * u; ctx.fillStyle = '#ffc93c'; ctx.strokeStyle = '#1f2f55'; ctx.lineWidth = 2 * u;
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { ctx.beginPath(); ctx.rect(sx * f.w / 2 - hs, sy * f.h / 2 - hs, hs * 2, hs * 2); ctx.fill(); ctx.stroke(); }
    ctx.beginPath(); ctx.arc(0, -f.h / 2 - 30 * u, hs * 1.2, 0, 7); ctx.fillStyle = '#22a3a8'; ctx.fill(); ctx.stroke(); ctx.restore();
  }
};

/* ───── 鍵盤 ───── */
Editor.key = function (e, k, ctrl) {
  const E = this, f = E.float;
  if (ctrl && k === 'a') { e.preventDefault(); return E.selectAll(); }
  if (ctrl && k === 'x') { e.preventDefault(); return E.cut(); }
  if (ctrl) return;
  if (k === 'escape') { if (!E.cancelFloat()) E.clearSel(); return; }
  if (k === 'enter') { if (f) E.commitFloat(); else if (E.sel) E.crop(); return; }
  if (k === 'delete' || k === 'backspace') { if (f) { E.float = null; E.syncPanel(); A.render(); } else if (E.sel) E.eraseSel(); return; }
  if (f && k.startsWith('arrow')) { e.preventDefault(); const s = e.shiftKey ? 10 : 1; f.cx += k === 'arrowleft' ? -s : k === 'arrowright' ? s : 0; f.cy += k === 'arrowup' ? -s : k === 'arrowdown' ? s : 0; return A.render(); }
  if (k === '[' || k === ']') { E.size = clamp(E.size + (k === ']' ? 2 : -2), 1, 60); $('#sizeIn').value = E.size; $('#sizeOut').textContent = E.size; return; }
  const t = E.TOOLS.find(t => t[3] === k); if (t) E.setTool(t[0]);
};
