'use strict';
/* 拼貼／拼接：格狀版型（自動產生）＋創意版型（長圖、拍立得散落、愛心、底片、斜切） */
const Collage = {
  photos: [], layout: null, ratio: '1:1', gap: 14, radius: 10, shape: 'rect', bg: { type: 'color', v: '#ffffff' }, sel: -1, seed: 1, cells: [], canvas: null,
  deco: { key: '', text: '' },
  RATIOS: { '1:1': [1, 1], '4:5': [4, 5], '3:4': [3, 4], '9:16': [9, 16], '4:3': [4, 3], '16:9': [16, 9] },
  CREATIVE: [['stitchV', '📜', '長圖直拼'], ['stitchH', '🎞️', '橫向拼接'], ['scrap', '📌', '拍立得散落'], ['heart', '💖', '愛心拼貼'], ['film', '🎬', '電影底片'], ['diag', '⚡', '斜切分割']],
  GRADS: [['#ffd9e2', '#dcecff'], ['#ffc93c', '#ff6b5e'], ['#22a3a8', '#d6f3e9'], ['#1f2f55', '#6a8dff'], ['#b07cf7', '#ff8fb1'], ['#f6ecd6', '#e0c9a0']],
};

Collage.gridLayouts = function (n) {
  const out = [], seen = new Set(), add = L => { const sig = JSON.stringify(Collage.unitCells(L, n).map(c => [c.x, c.y, c.w, c.h].map(v => v.toFixed(3)))); if (!seen.has(sig)) { seen.add(sig); out.push(L); } };
  const comps = [], rec = (rem, p) => { if (!rem) { comps.push(p.slice()); return; } if (p.length >= 4) return; for (let k = 1; k <= Math.min(4, rem); k++) { p.push(k); rec(rem - k, p); p.pop(); } }; rec(n, []);
  const good = comps.filter(p => Math.max(...p) - Math.min(...p) <= (n <= 4 ? 3 : 1)).sort((a, b) => Math.abs(a.length - Math.sqrt(n)) - Math.abs(b.length - Math.sqrt(n)));
  for (const p of good) { add({ id: 'r' + p.join(''), rows: p }); add({ id: 'c' + p.join(''), cols: p }); }
  if (n >= 3 && n <= 5) { add({ id: 'R1' + (n - 1), rows: [1, n - 1], wt: [2, 1] }); add({ id: 'C1' + (n - 1), cols: [1, n - 1], wt: [2, 1] }); add({ id: 'R' + (n - 1) + '1', rows: [n - 1, 1], wt: [1, 2] }); }
  return out.slice(0, 15);
};
Collage.unitCells = function (L) {
  const parts = L.rows || L.cols, wt = L.wt || parts.map(() => 1), tot = wt.reduce((a, b) => a + b, 0), cells = []; let pos = 0;
  parts.forEach((k, i) => { const th = wt[i] / tot; for (let j = 0; j < k; j++) cells.push(L.rows ? { x: j / k, y: pos, w: 1 / k, h: th } : { x: pos, y: j / k, w: th, h: 1 / k }); pos += th; });
  return cells;
};

Collage.init = function () {
  const C = this, P = $('#pCollage');
  P.append(
    el('h3', {}, '照片', el('small', { id: 'colCount' })),
    el('div', { class: 'photos', id: 'colPhotos' }),
    el('div', { class: 'sub', id: 'colSel', hidden: true }, el('h3', {}, '選中的照片', el('small', {}, '拖曳調位置・拖到別格可交換')),
      Modes.slider('縮放', 100, 300, 100, v => { const p = C.photos[C.sel]; if (p) { p.zoom = v / 100; C.update(); } }, 'colZoom'),
      el('div', { class: 'grid c3' }, el('button', { class: 'btn', onclick: () => { const p = C.photos[C.sel]; if (p) { p.rot = (p.rot + 1) % 4; C.update(); } } }, '↻ 旋轉'), el('button', { class: 'btn', onclick: () => { const p = C.photos[C.sel]; if (p) { p.flip = !p.flip; C.update(); } } }, '⇋ 翻轉'), el('button', { class: 'btn', onclick: () => C.remove(C.sel) }, '🗑️ 移除'))),
    el('h3', {}, '格狀版型'), el('div', { class: 'grid', id: 'colGrid' }),
    el('h3', {}, '創意版型'), el('div', { class: 'grid c3', id: 'colCreative' }, C.CREATIVE.map(([id, ic, name]) => el('button', { class: 'tool', 'data-id': id, onclick: () => C.setLayout({ id, creative: true }) }, el('i', {}, ic), name))),
    el('div', { class: 'row', id: 'colShuffleRow', hidden: true }, el('button', { class: 'btn', onclick: () => { C.seed++; C.photos.forEach(p => { p.sx = p.sy = 0; }); C.update(); } }, '🎲 重新洗牌')),
    el('h3', {}, '畫面比例'), el('div', { class: 'chips', id: 'colRatio' }, Object.keys(C.RATIOS).map(r => el('button', { class: 'chip', 'data-k': r, onclick: () => { C.ratio = r; C.sync(); C.update(); } }, r))),
    el('h3', {}, '格子形狀'), el('div', { class: 'chips', id: 'colShape' }, [['rect', '▢ 方形'], ['circle', '◯ 圓形'], ['heart', '♡ 愛心'], ['hex', '⬡ 六角'], ['star', '☆ 星星']].map(([k, t]) => el('button', { class: 'chip', 'data-k': k, onclick: () => { C.shape = k; C.sync(); C.update(); } }, t))),
    Modes.slider('間距', 0, 60, C.gap, v => { C.gap = v; C.update(); }, 'colGap'),
    Modes.slider('圓角', 0, 80, C.radius, v => { C.radius = v; C.update(); }, 'colRadius'),
    el('h3', {}, '背景'),
    el('div', { class: 'swatches', id: 'colBg' }, ['#ffffff', '#000000', '#fdf6e3', '#ffd9e2', '#d6f3e9', '#dcecff', '#ffc93c', '#1f2f55'].map(c => el('button', { class: 'sw', style: `background:${c}`, onclick: () => { C.bg = { type: 'color', v: c }; C.update(); } })),
      el('input', { type: 'color', value: '#ffffff', oninput: e => { C.bg = { type: 'color', v: e.target.value }; C.update(); } })),
    el('div', { class: 'swatches', style: 'margin-top:6px' }, C.GRADS.map(g => el('button', { class: 'sw', style: `background:linear-gradient(135deg,${g[0]},${g[1]});width:34px;border-radius:9px`, onclick: () => { C.bg = { type: 'grad', v: g }; C.update(); } })),
      el('button', { class: 'chip', onclick: () => { C.bg = { type: 'blur' }; C.update(); } }, '🌫️ 照片模糊')),
    el('h3', {}, 'Q版人物出場'),
    el('div', { class: 'stickers', id: 'colDeco' }, el('button', { 'data-k': '', onclick: () => C.setDeco('') }, '🚫'), ['allan_point', 'allan_laugh', 'allan_wink', 'helper_good', 'helper_cheer', 'helper_present', 'devil', 'nice', 'judge', 'staff_f', 'staff_m', 'allan_full', 'helper_full'].map(k => el('button', { 'data-k': k, onclick: () => C.setDeco(k) }, el('img', { src: MASCOTS[k] })))),
    el('div', { class: 'row' }, el('input', { type: 'text', placeholder: '人物要說的話（可留空）', oninput: e => { C.deco.text = e.target.value; C.update(); } })),
    el('div', { class: 'row' }, el('button', { class: 'btn big', onclick: () => C.toEditor() }, '✏️ 送到編輯（加字、貼圖、相框）')),
  );
  $('#fileMulti').onchange = e => { C.addFiles(e.target.files); e.target.value = ''; };
  const v = A.view; let drag = null;
  v.addEventListener('pointerdown', e => {
    if (A.mode !== 'collage') return; if (!C.photos.length) return $('#fileMulti').click();
    const p = A.pt(e), i = C.hit(p); C.sel = i >= 0 ? C.cells[i].pi : -1; C.sync(); A.render();
    if (i >= 0) { v.setPointerCapture(e.pointerId); const ph = C.photos[C.sel]; drag = { p0: p, ci: i, ox: ph.ox, oy: ph.oy, sx: ph.sx || 0, sy: ph.sy || 0, moved: false }; }
  });
  v.addEventListener('pointermove', e => {
    if (!drag || A.mode !== 'collage') return; const p = A.pt(e), c = C.cells[drag.ci], ph = C.photos[c.pi], dx = p.x - drag.p0.x, dy = p.y - drag.p0.y; if (Math.hypot(dx, dy) > 4) drag.moved = true;
    if (c.free) { ph.sx = drag.sx + dx / C.canvas.width; ph.sy = drag.sy + dy / C.canvas.height; }
    else { const ca = Math.cos(-(c.a || 0)), sa = Math.sin(-(c.a || 0)), lx = dx * ca - dy * sa, ly = dx * sa + dy * ca; if (c.dw > c.w + 1) ph.ox = clamp(drag.ox + lx / ((c.dw - c.w) / 2), -1, 1); if (c.dh > c.h + 1) ph.oy = clamp(drag.oy + ly / ((c.dh - c.h) / 2), -1, 1); }
    C.update();
  });
  const up = e => { if (!drag) return; const d = drag; drag = null; if (A.mode !== 'collage') return; const j = C.hit(A.pt(e)), a = C.cells[d.ci];
    if (d.moved && j >= 0 && C.cells[j].pi !== a.pi && !a.free) { const A1 = a.pi, B1 = C.cells[j].pi, ph = C.photos; ph[A1].ox = d.ox; ph[A1].oy = d.oy;[ph[A1], ph[B1]] = [ph[B1], ph[A1]]; C.sel = B1; C.sync(); C.update(); A.toast('已交換位置 🔄'); } };
  v.addEventListener('pointerup', up); v.addEventListener('pointercancel', up);
  A.modes.collage = { enter: () => { C.sync(); C.update(); } };
  C.sync(); C.canvas = C.draw(1000).canvas;
};

Collage.addFiles = async function (files) {
  const C = this; files = [...files].filter(f => f.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp|jfif)$/i.test(f.name)); if (!files.length) return;
  await A.busy(`讀取 ${files.length} 張照片…`, async () => { for (const f of files) { if (C.photos.length >= 16) { A.toast('最多 16 張喔'); break; } try { C.addPhoto(await A.loadFile(f, A.isMobile ? 1400 : 2000)); } catch (e) { console.warn(e); } } });
  C.relayout(); A.say(`${C.photos.length} 張照片就位！換個版型看看`, 'laugh');
};
Collage.addPhoto = function (c) { this.photos.push({ c, zoom: 1, ox: 0, oy: 0, rot: 0, flip: false, sx: 0, sy: 0, thumb: scaled(c, 120).toDataURL('image/jpeg', 0.7) }); };
Collage.addCanvas = function (c) { if (this.photos.length >= 16) return A.toast('最多 16 張喔'); this.addPhoto(c); this.relayout(); };
Collage.remove = function (i) { if (i < 0) return; this.photos.splice(i, 1); this.sel = -1; this.relayout(); };
Collage.relayout = function () { const n = this.photos.length; this.grids = n ? this.gridLayouts(n) : []; if (!this.layout || !this.layout.creative) this.layout = this.grids[0] || null; this.sync(); this.update(); };
Collage.setLayout = function (L) { if (!this.photos.length) return A.say('先加入照片吧！', 'point'); this.layout = L; this.photos.forEach(p => { p.sx = p.sy = 0; }); this.sync(); this.update(); };
Collage.setDeco = function (k) { this.deco.key = k; this.sync(); this.update(); if (k) A.say('人物出場！可以在下面輸入台詞', 'laugh'); };
Collage.sync = function () {
  const C = this, n = C.photos.length, id = C.layout && C.layout.id;
  $('#colCount').textContent = n ? `${n} 張` : '可一次選多張';
  const ph = $('#colPhotos'); ph.innerHTML = '';
  C.photos.forEach((p, i) => ph.append(el('button', { class: 'ph', style: i === C.sel ? 'outline:3px solid #ff6b5e' : '', onclick: () => { C.sel = i; C.sync(); A.render(); } }, el('img', { src: p.thumb }), el('b', { onclick: e => { e.stopPropagation(); C.remove(i); } }, '×'))));
  ph.append(el('button', { class: 'ph add', title: '加入照片', onclick: () => $('#fileMulti').click() }, '＋'));
  const g = $('#colGrid'); g.innerHTML = '';
  (C.grids || []).forEach(L => { const cv = mk(44, 44), x = cv.getContext('2d'); x.fillStyle = '#1f2f55'; for (const c of C.unitCells(L)) x.fillRect(c.x * 44 + 1.5, c.y * 44 + 1.5, c.w * 44 - 3, c.h * 44 - 3); g.append(el('button', { class: 'tool' + (L.id === id ? ' on' : ''), style: 'padding:4px', onclick: () => C.setLayout(L) }, cv)); });
  if (!n) g.append(el('div', { class: 'note', style: 'grid-column:1/-1;margin:0' }, '加入照片後，這裡會出現適合的版型'));
  $$('#colCreative .tool').forEach(b => b.classList.toggle('on', b.dataset.id === id));
  $$('#colRatio .chip').forEach(b => b.classList.toggle('on', b.dataset.k === C.ratio));
  $$('#colShape .chip').forEach(b => b.classList.toggle('on', b.dataset.k === C.shape));
  $$('#colDeco button').forEach(b => b.style.background = b.dataset.k === C.deco.key ? '#ffc93c' : '');
  $('#colShuffleRow').hidden = id !== 'scrap';
  const sp = C.photos[C.sel]; $('#colSel').hidden = !sp; if (sp) Modes.setSlider('colZoom', Math.round(sp.zoom * 100));
};
Collage.update = function () { const r = this.draw(A.isMobile ? 1000 : 1400), old = this.canvas; this.canvas = r.canvas; this.cells = r.cells; if (A.mode !== 'collage') return; if (!old || old.width !== r.canvas.width || old.height !== r.canvas.height) A.fit(); else A.render(); };
Collage.renderFull = function () { return this.draw(A.isMobile ? 2000 : 2600).canvas; };
Collage.toEditor = function () { if (!this.photos.length) return A.say('先加入照片吧！', 'point'); A.fileName = '拼貼'; A.openDoc(this.renderFull()); A.say('拼貼送過來了！可以繼續加字、貼圖、套相框', 'laugh'); };
Collage.hit = function (p) {
  for (let i = this.cells.length - 1; i >= 0; i--) { const c = this.cells[i], a = -(c.a || 0), cx = c.x + c.w / 2, cy = c.y + c.h / 2, dx = p.x - cx, dy = p.y - cy, lx = dx * Math.cos(a) - dy * Math.sin(a), ly = dx * Math.sin(a) + dy * Math.cos(a); if (Math.abs(lx) <= c.w / 2 && Math.abs(ly) <= c.h / 2) return i; }
  return -1;
};
Collage.overlay = function (ctx) {
  const u = 1 / A.zoom; for (const c of this.cells) { if (c.pi !== this.sel) continue; ctx.save(); ctx.translate(c.x + c.w / 2, c.y + c.h / 2); ctx.rotate(c.a || 0); ctx.lineWidth = 3 * u; ctx.strokeStyle = '#fff'; ctx.strokeRect(-c.w / 2, -c.h / 2, c.w, c.h); ctx.setLineDash([8 * u, 6 * u]); ctx.strokeStyle = '#ff6b5e'; ctx.strokeRect(-c.w / 2, -c.h / 2, c.w, c.h); ctx.restore(); }
};

/* ───── 繪製 ───── */
Collage.paintBg = function (x, W, H) {
  const b = this.bg;
  if (b.type === 'grad') { const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, b.v[0]); g.addColorStop(1, b.v[1]); x.fillStyle = g; x.fillRect(0, 0, W, H); }
  else if (b.type === 'blur' && this.photos.length) { const s = scaled(this.photos[0].c, 240), bl = F.blur(s, 10), k = Math.max(W / bl.width, H / bl.height); x.drawImage(bl, (W - bl.width * k) / 2, (H - bl.height * k) / 2, bl.width * k, bl.height * k); x.fillStyle = 'rgba(255,255,255,.12)'; x.fillRect(0, 0, W, H); }
  else { x.fillStyle = b.type === 'color' ? b.v : '#fff'; x.fillRect(0, 0, W, H); }
};
/** 把照片以「填滿」方式畫進 (X,Y,w,h)；回傳實際繪製尺寸供拖曳計算 */
Collage.cover = function (x, ph, X, Y, w, h) {
  const img = ph.c, odd = ph.rot % 2, iw = odd ? img.height : img.width, ih = odd ? img.width : img.height, s = Math.max(w / iw, h / ih) * ph.zoom, dw = iw * s, dh = ih * s;
  x.save(); x.translate(X + w / 2 + ph.ox * (dw - w) / 2, Y + h / 2 + ph.oy * (dh - h) / 2); x.rotate(ph.rot * Math.PI / 2); if (ph.flip) x.scale(-1, 1); x.imageSmoothingQuality = 'high'; x.drawImage(img, -img.width * s / 2, -img.height * s / 2, img.width * s, img.height * s); x.restore();
  return { dw, dh };
};
Collage.shapePath = function (x, X, Y, w, h, rad) {
  const s = this.shape, d = Math.min(w, h), sx = X + (w - d) / 2, sy = Y + (h - d) / 2; x.beginPath();
  if (s === 'circle') x.arc(X + w / 2, Y + h / 2, d / 2, 0, 7); else if (s === 'heart') Shapes.heart(x, sx, sy + d * 0.03, d, d * 0.94); else if (s === 'hex') Shapes.hex(x, sx + d * 0.045, sy, d * 0.91, d); else if (s === 'star') Shapes.star(x, sx, sy, d, d, 5, 0.5); else Shapes.round(x, X, Y, w, h, rad);
};
Collage.draw = function (long) {
  const C = this, n = C.photos.length, cells = [], L = C.layout, [ra, rb] = C.RATIOS[C.ratio], k = long / Math.max(ra, rb);
  let W = Math.round(ra * k), H = Math.round(rb * k), c, x; const g = C.gap / 1000 * long, rad = C.radius / 1000 * long * 1.5;
  const start = () => { c = mk(W, H); x = c.getContext('2d'); C.paintBg(x, W, H); };
  if (!n || !L) {
    start(); x.fillStyle = '#fdf6e3'; x.fillRect(0, 0, W, H); x.setLineDash([long * 0.02, long * 0.014]); x.strokeStyle = '#22a3a8'; x.lineWidth = long * 0.006; x.beginPath(); Shapes.round(x, W * 0.06, H * 0.06, W * 0.88, H * 0.88, long * 0.04); x.stroke(); x.setLineDash([]);
    const im = A.IMG.helper_cheer; if (im) { const h = H * 0.36, w = h * im.naturalWidth / im.naturalHeight; x.drawImage(im, (W - w) / 2, H * 0.16, w, h); }
    x.fillStyle = '#1f2f55'; x.textAlign = 'center'; x.font = `bold ${long * 0.052}px ${FR.FONT}`; x.fillText('＋ 點這裡加入照片', W / 2, H * 0.66); x.font = `${long * 0.03}px ${FR.FONT}`; x.fillStyle = '#44527a'; x.fillText('可以一次選很多張，或直接拖進來', W / 2, H * 0.73);
    return { canvas: c, cells };
  }
  const id = L.id;
  if (id === 'stitchV' || id === 'stitchH') {
    const vert = id === 'stitchV', base = long * 0.7; let tot = g;
    const sizes = C.photos.map(p => { const odd = p.rot % 2, iw = odd ? p.c.height : p.c.width, ih = odd ? p.c.width : p.c.height, s = (base - g * 2) / (vert ? iw : ih); tot += (vert ? ih : iw) * s + g; return [iw * s, ih * s]; });
    const lim = Math.min(1, 12000 / tot); W = vert ? base : tot; H = vert ? tot : base; if (lim < 1) { W *= lim; H *= lim; } W = Math.round(W); H = Math.round(H); start(); let pos = g * lim;
    C.photos.forEach((p, i) => { const w = sizes[i][0] * lim, h = sizes[i][1] * lim, X = vert ? g * lim : pos, Y = vert ? pos : g * lim; x.save(); x.beginPath(); Shapes.round(x, X, Y, w, h, rad * 0.6); x.clip(); const z = p.zoom; p.zoom = Math.max(1, z); const r = C.cover(x, p, X, Y, w, h); p.zoom = z; x.restore(); cells.push({ pi: i, x: X, y: Y, w, h, ...r }); pos += (vert ? h : w) + g * lim; });
  } else if (id === 'film') {
    const fw = long * 0.62, fh = fw * 0.72, side = fw * 0.13, gp = fw * 0.045; W = Math.round(fw + side * 2); H = Math.round(n * (fh + gp) + gp); const lim = Math.min(1, 12000 / H); c = mk(W * lim, H * lim); x = c.getContext('2d'); x.scale(lim, lim); x.fillStyle = '#141414'; x.fillRect(0, 0, W, H);
    x.fillStyle = '#f4efe2'; for (let Y = gp; Y < H - side * 0.3; Y += side * 0.62) for (const X of [side * 0.27, W - side * 0.73]) { x.beginPath(); Shapes.round(x, X, Y, side * 0.46, side * 0.36, side * 0.07); x.fill(); }
    C.photos.forEach((p, i) => { const X = side, Y = gp + i * (fh + gp); x.save(); x.beginPath(); Shapes.round(x, X, Y, fw, fh, fw * 0.015); x.clip(); const r = C.cover(x, p, X, Y, fw, fh); x.restore(); cells.push({ pi: i, x: X * lim, y: Y * lim, w: fw * lim, h: fh * lim, dw: r.dw * lim, dh: r.dh * lim }); });
  } else if (id === 'scrap') {
    start(); const rnd = FR.rnd(C.seed * 977 + n), cols = Math.ceil(Math.sqrt(n * W / H)), rows = Math.ceil(n / cols), cw = W / cols, ch = H / rows, side = Math.min(cw, ch) * (n === 1 ? 0.7 : 0.92);
    C.photos.forEach((p, i) => { const col = i % cols, row = Math.floor(i / cols), inRow = row === rows - 1 ? n - cols * (rows - 1) : cols, offX = (cols - inRow) * cw / 2;
      const cx = offX + (col + 0.5) * cw + (rnd() - 0.5) * cw * 0.18 + (p.sx || 0) * W, cy = (row + 0.5) * ch + (rnd() - 0.5) * ch * 0.16 + (p.sy || 0) * H, a = (rnd() - 0.5) * 0.36, b = side * 0.055, pw = side * 0.86, phh = side * 0.86, fw = pw + b * 2, fh = phh + b * 4.2;
      x.save(); x.translate(cx, cy); x.rotate(a); x.shadowColor = 'rgba(0,0,0,.32)'; x.shadowBlur = side * 0.06; x.shadowOffsetY = side * 0.02; x.fillStyle = '#fffef8'; x.fillRect(-fw / 2, -fh / 2, fw, fh); x.shadowColor = 'transparent'; x.beginPath(); x.rect(-pw / 2, -fh / 2 + b, pw, phh); x.clip(); const r = C.cover(x, p, -pw / 2, -fh / 2 + b, pw, phh); x.restore();
      x.save(); x.translate(cx, cy); x.rotate(a); x.globalAlpha = 0.8; x.fillStyle = ['#ffd3de', '#cdeee6', '#ffe9a8', '#dcecff'][i % 4]; x.fillRect(-side * 0.16, -fh / 2 - side * 0.035, side * 0.32, side * 0.08); x.restore();
      cells.push({ pi: i, x: cx - fw / 2, y: cy - fh / 2, w: fw, h: fh, a, free: true, ...r }); });
  } else if (id === 'heart') {
    start(); const m = Math.min(W, H) * 0.9, hx = (W - m) / 2, hy = (H - m) / 2 + m * 0.02, kk = Math.max(2, Math.ceil(Math.sqrt(n))), cs = m / kk, gg = g * 0.5;
    x.save(); x.beginPath(); Shapes.heart(x, hx, hy, m, m * 0.94); x.clip(); C.paintBg(x, W, H); x.fillStyle = 'rgba(255,255,255,.55)'; x.fillRect(0, 0, W, H);
    for (let r = 0, i = 0; r < kk; r++) for (let q = 0; q < kk; q++, i++) { const p = C.photos[i % n], X = hx + q * cs + gg / 2, Y = hy + r * cs + gg / 2, w = cs - gg; x.save(); x.beginPath(); Shapes.round(x, X, Y, w, w, rad * 0.5); x.clip(); const rr = C.cover(x, p, X, Y, w, w); x.restore(); cells.push({ pi: i % n, x: X, y: Y, w, h: w, ...rr }); }
    x.restore(); x.lineJoin = 'round'; x.strokeStyle = '#fff'; x.lineWidth = long * 0.012; x.beginPath(); Shapes.heart(x, hx, hy, m, m * 0.94); x.stroke();
  } else if (id === 'diag') {
    start(); const horiz = W >= H, sl = 0.16 / Math.max(1, n / 2), polys = [];
    for (let i = 0; i < n; i++) { const a0 = i / n, a1 = (i + 1) / n, t0 = i ? a0 + sl : 0, b0 = i ? a0 - sl : 0, t1 = i < n - 1 ? a1 + sl : 1, b1 = i < n - 1 ? a1 - sl : 1; polys.push(horiz ? [[t0 * W, 0], [t1 * W, 0], [b1 * W, H], [b0 * W, H]] : [[0, t0 * H], [W, b0 * H], [W, b1 * H], [0, t1 * H]]); }
    polys.forEach((pl, i) => { const xs = pl.map(p => p[0]), ys = pl.map(p => p[1]), X = Math.min(...xs), Y = Math.min(...ys), w = Math.max(...xs) - X, h = Math.max(...ys) - Y; x.save(); x.beginPath(); pl.forEach((p, j) => x[j ? 'lineTo' : 'moveTo'](p[0], p[1])); x.closePath(); x.clip(); const r = C.cover(x, C.photos[i], X, Y, w, h); x.restore(); const inset = horiz ? { x: X + sl * W, w: Math.max(10, w - sl * W * 2), y: Y, h } : { x: X, w, y: Y + sl * H, h: Math.max(10, h - sl * H * 2) }; cells.push({ pi: i, ...inset, dw: r.dw - (w - inset.w), dh: r.dh - (h - inset.h) }); });
    if (g > 0) { x.save(); x.lineWidth = g; x.lineJoin = 'miter'; const b = C.bg; x.strokeStyle = b.type === 'color' ? b.v : b.type === 'grad' ? (() => { const q = x.createLinearGradient(0, 0, W, H); q.addColorStop(0, b.v[0]); q.addColorStop(1, b.v[1]); return q; })() : '#fff'; polys.forEach(pl => { x.beginPath(); pl.forEach((p, j) => x[j ? 'lineTo' : 'moveTo'](p[0], p[1])); x.closePath(); x.stroke(); }); x.strokeRect(0, 0, W, H); x.restore(); }
  } else {
    start(); const uc = C.unitCells(L), iw = W - g, ih = H - g;
    uc.forEach((u, i) => { if (i >= n) return; const X = u.x * iw + g, Y = u.y * ih + g, w = u.w * iw - g, h = u.h * ih - g; x.save(); C.shapePath(x, X, Y, w, h, rad); x.clip(); const r = C.cover(x, C.photos[i], X, Y, w, h); x.restore(); cells.push({ pi: i, x: X, y: Y, w, h, ...r }); });
  }
  // Q版人物出場
  const dk = C.deco.key, im = dk && A.IMG[dk];
  if (im) { const cw = c.width, chh = c.height, h = Math.min(chh * 0.34, cw * 0.5), w = h * im.naturalWidth / im.naturalHeight, right = dk.startsWith('helper') || dk === 'nice' || dk === 'staff_f'; x.setTransform(1, 0, 0, 1, 0, 0);
    x.save(); x.shadowColor = 'rgba(0,0,0,.3)'; x.shadowBlur = h * 0.05; x.drawImage(im, right ? cw - w - h * 0.04 : h * 0.04, chh - h, w, h); x.restore();
    if (C.deco.text) { const bh = h * 0.3; FR.bubble(x, C.deco.text, right ? cw - w - h * 0.02 : w + h * 0.02, chh - h * 0.92, cw - w - h * 0.2, bh, !right); } }
  return { canvas: c, cells };
};
