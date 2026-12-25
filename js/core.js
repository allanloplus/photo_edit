'use strict';
/* Allan's影像處理工具 — 核心：文件、歷史、縮放、匯入匯出、小幫手 */
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
function el(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const k in props) {
    const v = props[k];
    if (k === 'class') e.className = v; else if (k === 'html') e.innerHTML = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'style') e.style.cssText = v; else if (k === 'value') e.value = v;
    else if (v === true) e.setAttribute(k, ''); else if (v !== false && v != null) e.setAttribute(k, v);
  }
  for (const c of kids.flat(9)) { if (c == null || c === false) continue; e.append(c.nodeType ? c : document.createTextNode(c)); }
  return e;
}
function mk(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
function clone(c) { const o = mk(c.width, c.height); o.getContext('2d').drawImage(c, 0, 0); return o; }
function scaled(c, max) {
  const s = Math.min(1, max / Math.max(c.width, c.height)); if (s >= 1) return clone(c);
  let cur = c; // 逐步減半，縮圖比較不會有鋸齒
  while (cur.width * 0.5 > c.width * s) { const h = mk(cur.width / 2, cur.height / 2); const x = h.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(cur, 0, 0, h.width, h.height); cur = h; }
  const o = mk(c.width * s, c.height * s), x = o.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(cur, 0, 0, o.width, o.height); return o;
}
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

const A = {
  doc: null, zoom: 1, mode: 'edit', hist: [], redoStack: [], pending: null, modes: {}, IMG: {}, comparing: false,
  isMobile: matchMedia('(max-width:860px)').matches,
  get MAX() { return A.isMobile ? 2800 : 5000; }, get PREV() { return A.isMobile ? 900 : 1300; },
  fileName: 'Allan',
};

/* ───── 顯示 ───── */
A.current = () => A.mode === 'collage' ? Collage.canvas : A.mode === 'stamp' ? Stamp.canvas : A.pending ? (A.comparing ? A.pending.src : A.pending.out) : A.doc;
A.logical = () => {
  if (A.mode === 'collage') return [Collage.canvas.width, Collage.canvas.height];
  if (A.mode === 'stamp') return [Stamp.canvas.width, Stamp.canvas.height];
  if (A.pending) { const o = A.comparing ? A.pending.src : A.pending.out; return [o.width / A.pending.k, o.height / A.pending.k]; }
  return [A.doc.width, A.doc.height];
};
A.render = () => { if (A._raf) return; A._raf = requestAnimationFrame(() => { A._raf = 0; A.paint(); }); };
A.paint = () => {
  const src = A.current();
  document.body.classList.toggle('nodoc', !src);
  if (!src) { $('#stSize').textContent = '尚未開啟圖片'; return; }
  const v = A.view, ctx = A.vctx, [lw, lh] = A.logical();
  if (v.width !== src.width || v.height !== src.height) { v.width = src.width; v.height = src.height; }
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, v.width, v.height); ctx.drawImage(src, 0, 0);
  if (A.mode === 'edit' && !A.pending) Editor.overlay(ctx);
  if (A.mode === 'collage') Collage.overlay(ctx);
  const w = $('#wrap'); w.style.width = lw * A.zoom + 'px'; w.style.height = lh * A.zoom + 'px';
  $('#zoomTxt').textContent = Math.round(A.zoom * 100) + '%';
  $('#stSize').textContent = `📐 ${Math.round(lw)} × ${Math.round(lh)} px`;
};
A.fit = () => {
  if (!A.current()) return A.render();
  const s = $('#scroller'), [lw, lh] = A.logical(), pad = A.isMobile ? 20 : 48;
  A.zoom = clamp(Math.min((s.clientWidth - pad) / lw, (s.clientHeight - pad) / lh), 0.02, A.isMobile ? 4 : 1);
  A._sig = lw + 'x' + lh; A.render();
};
A.setZoom = (z, cx, cy) => {
  const s = $('#scroller'), r = A.view.getBoundingClientRect(), old = A.zoom;
  z = clamp(z, 0.05, 16); if (cx == null) { const b = s.getBoundingClientRect(); cx = b.left + b.width / 2; cy = b.top + b.height / 2; }
  const px = (cx - r.left) / old, py = (cy - r.top) / old;
  A.zoom = z; A.paint();
  const r2 = A.view.getBoundingClientRect();
  s.scrollLeft += r2.left + px * z - cx; s.scrollTop += r2.top + py * z - cy;
};
/** 螢幕座標 → 文件座標 */
A.pt = e => { const r = A.view.getBoundingClientRect(), [lw, lh] = A.logical(); return { x: (e.clientX - r.left) / r.width * lw, y: (e.clientY - r.top) / r.height * lh }; };

/* ───── 文件與歷史 ───── */
A.push = () => {
  if (!A.doc) return; A.hist.push(clone(A.doc)); A.redoStack.length = 0;
  let px = 0; for (const c of A.hist) px += c.width * c.height;
  while (A.hist.length > 25 || (px > (A.isMobile ? 6e7 : 2e8) && A.hist.length > 2)) { const c = A.hist.shift(); px -= c.width * c.height; }
  A.syncBtns();
};
A.docChanged = () => { const sig = A.doc ? A.doc.width + 'x' + A.doc.height : ''; if (sig !== A._sig) A.fit(); A.syncBtns(); A.render(); for (const m in A.modes) A.modes[m].docChanged && A.modes[m].docChanged(); };
A.setDoc = (c, keepHistory = true) => { if (window.Editor) Editor.dropFloat(); if (A.doc && keepHistory) A.push(); A.doc = c; A._sig = ''; A.docChanged(); };
A.undo = () => { if (A.pending) return A.fx.cancel(); if (Editor.cancelFloat()) return; if (!A.hist.length) return A.say('沒有可以復原的了～', 'confused'); A.redoStack.push(A.doc); A.doc = A.hist.pop(); Editor.clearSel(); A.docChanged(); };
A.redo = () => { if (!A.redoStack.length) return; A.hist.push(A.doc); A.doc = A.redoStack.pop(); Editor.clearSel(); A.docChanged(); };
A.syncBtns = () => { $$('[data-act=undo]').forEach(b => b.disabled = !A.hist.length && !A.pending); $$('[data-act=redo]').forEach(b => b.disabled = !A.redoStack.length); };

/* ───── 預覽式套用（修圖／特效／相框共用） ───── */
A.fx = {
  start(fn) {
    if (!A.doc) return A.say('先開一張圖片吧！', 'point');
    Editor.commitFloat(); Editor.clearSel();
    if (!A.pending) { const src = scaled(A.doc, A.PREV); A.pending = { src, k: src.width / A.doc.width, out: src }; }
    A.pending.fn = fn; $('#applybar').hidden = false; A.fx.update(); A.syncBtns();
  },
  update() {
    const p = A.pending; if (!p || p._t) return;
    p._t = setTimeout(() => { p._t = 0; if (A.pending !== p) return; try { p.out = p.fn(p.src); } catch (e) { console.error(e); A.say('這個效果出了點狀況…', 'confused'); }
      const [lw, lh] = A.logical(); if (lw + 'x' + lh !== A._sig) A.fit(); else A.render(); }, 16);
  },
  async apply() {
    const p = A.pending; if (!p) return;
    await A.busy('套用到原始解析度…', () => { const out = p.fn(A.doc); A.push(); A.doc = out; });
    A.pending = null; $('#applybar').hidden = true; A._sig = ''; A.docChanged();
    A.modes[A.mode].applied && A.modes[A.mode].applied(); A.say('套用完成！', 'laugh');
  },
  cancel() { if (!A.pending) return; A.pending = null; $('#applybar').hidden = true; A._sig = ''; A.fit(); A.syncBtns(); A.modes[A.mode].cancelled && A.modes[A.mode].cancelled(); },
};

/* ───── 匯入 ───── */
A.loadImg = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('圖片讀取失敗')); i.src = src; });
A.imgToCanvas = (img, max) => {
  const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height, s = Math.min(1, max / Math.max(w, h));
  const c = mk(w * s, h * s), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, c.width, c.height); return c;
};
A.loadFile = async (file, max = A.MAX) => { const u = URL.createObjectURL(file); try { return A.imgToCanvas(await A.loadImg(u), max); } finally { URL.revokeObjectURL(u); } };
A.openDoc = (c, name) => {
  if (A.pending) A.fx.cancel();
  if (name) A.fileName = name.replace(/\.[^.]+$/, '');
  A.setDoc(c);
  if (A.mode === 'collage' || A.mode === 'capture' || A.mode === 'stamp') A.setMode('edit'); else A.fit();
};
A.openFiles = async files => {
  files = [...files].filter(f => f.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp|jfif|avif)$/i.test(f.name));
  if (!files.length) return;
  try {
    if (A.mode === 'collage' || files.length > 1) { if (A.mode !== 'collage') A.setMode('collage'); await Collage.addFiles(files); return; }
    await A.busy('讀取圖片中…', async () => A.openDoc(await A.loadFile(files[0]), files[0].name));
    A.say('圖片進來囉！想怎麼處理？', 'smile');
  } catch (e) { console.error(e); A.say('這個檔案我打不開（HEIC 請先轉成 JPG）', 'confused'); }
};
A.pasteCanvas = c => {
  if (A.mode === 'collage') return Collage.addCanvas(c);
  if (A.doc && A.mode === 'edit' && !A.pending && c.width <= A.doc.width && c.height <= A.doc.height) { Editor.addFloat(c); A.say('貼成浮動圖層了，拖好位置按 Enter 固定', 'point'); }
  else { A.openDoc(c); A.say('貼上成功！', 'laugh'); }
};
A.pasteFromClipboard = async () => {
  try {
    const items = await navigator.clipboard.read();
    for (const it of items) { const t = it.types.find(t => t.startsWith('image/')); if (t) { const c = await A.loadFile(await it.getType(t)); return A.pasteCanvas(c); } }
    A.say('剪貼簿裡沒有圖片耶', 'confused');
  } catch (e) { A.say('請直接按 Ctrl+V 貼上（瀏覽器不讓我自己讀剪貼簿）', 'think'); }
};

/* ───── 匯出 ───── */
A.output = async () => {
  if (A.mode === 'collage') return Collage.renderFull();
  if (A.mode === 'stamp') { A.fileName = '印章'; return Stamp.renderFull(); }
  if (A.pending) await A.fx.apply();
  Editor.commitFloat(); return A.doc;
};
A.toBlob = (c, type = 'image/png', q = 0.92) => new Promise(ok => {
  if (type === 'image/jpeg') { const o = mk(c.width, c.height), x = o.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, o.width, o.height); x.drawImage(c, 0, 0); c = o; }
  c.toBlob(ok, type, q);
});
A.stamp = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`; };
A.copy = async () => {
  try {
    const sel = A.mode === 'edit' && Editor.selCanvas();
    const c = sel || await A.output(); if (!c) return A.say('還沒有圖片可以複製', 'confused');
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': A.toBlob(c) })]);
    A.toast(sel ? '已複製選取範圍 ✂️' : '已複製！可以直接貼到 Word / PPT 📑'); A.say('複製好了，去貼上吧！', 'wink');
  } catch (e) { console.error(e); A.say('複製失敗，改用「儲存」試試', 'confused'); }
};
A.save = async () => {
  const c = await A.output(); if (!c) return A.say('還沒有圖片可以儲存', 'confused');
  const base = `${A.fileName}_${A.stamp()}`;
  if (window.showSaveFilePicker && !A.isMobile) {
    try {
      const h = await showSaveFilePicker({ suggestedName: base + '.png', types: [{ description: 'PNG 圖片', accept: { 'image/png': ['.png'] } }, { description: 'JPEG 圖片', accept: { 'image/jpeg': ['.jpg'] } }, { description: 'WebP 圖片', accept: { 'image/webp': ['.webp'] } }] });
      const type = /\.jpe?g$/i.test(h.name) ? 'image/jpeg' : /\.webp$/i.test(h.name) ? 'image/webp' : 'image/png';
      const w = await h.createWritable(); await w.write(await A.toBlob(c, type)); await w.close();
      A.toast('已儲存 ' + h.name); A.say('存好囉！', 'laugh');
    } catch (e) { if (e.name !== 'AbortError') { console.error(e); A.say('儲存失敗…', 'confused'); } }
    return;
  }
  // 手機／不支援另存新檔的瀏覽器：圖片只會存在這台裝置上（不會上傳到任何地方）
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const canShare = !!(navigator.canShare && navigator.canShare({ files: [new File([''], 'a.png', { type: 'image/png' })] }));
  const photo = A.mode === 'collage' || A.mode === 'enhance' || A.mode === 'effect';
  const fields = [{ key: 'fmt', label: '格式', type: 'select', value: photo ? 'jpeg' : 'png', options: [['png', 'PNG（清晰、可保留透明）'], ['jpeg', 'JPG（檔案小、照片推薦）']] }];
  if (canShare) fields.push({ key: 'how', label: '存到哪裡', type: 'select', value: ios ? 'share' : 'down',
    options: ios ? [['share', '相簿（選單中點「儲存影像」）'], ['down', '「檔案」App 的下載項目']] : [['down', '相簿的「下載」分類（推薦）'], ['share', '傳給其他 App（LINE、雲端…）']] });
  fields.push({ type: 'note', html: ios ? '按儲存後會跳出分享選單，點「<b>儲存影像</b>」就會進到「<b>照片</b>」。' : '按儲存後，打開<b>相簿（圖片庫／Google 相簿）</b>，在「<b>下載 / Download</b>」分類就看得到。<br>圖片只存在這支手機，不會上傳。' });
  // 兩種格式先轉好：分享選單必須在「點按後立刻」呼叫，不能等轉檔
  const ready = canShare ? { png: await A.toBlob(c, 'image/png'), jpeg: await A.toBlob(c, 'image/jpeg') } : null;
  const r = await A.ask('儲存圖片', fields, '儲存');
  if (!r) return;
  const name = base + (r.fmt === 'png' ? '.png' : '.jpg'), blob = ready ? ready[r.fmt] : await A.toBlob(c, 'image/' + r.fmt);
  if (r.how === 'share') {
    try { await navigator.share({ files: [new File([blob], name, { type: blob.type })] }); A.say('交給你選的 App 囉！', 'laugh'); }
    catch (e) { if (e.name !== 'AbortError') A.say('分享失敗，改選「下載資料夾」試試', 'confused'); }
    return;
  }
  const a = el('a', { href: URL.createObjectURL(blob), download: name });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  A.toast(A.isMobile ? '已存到手機的「下載」資料夾 📥 ' + name : '已下載 ' + name, 5000); A.say(A.isMobile ? '存在手機的「下載」資料夾，相簿的「下載」分類也找得到' : '存好囉！', 'laugh', 7000);
};
A.share = async () => {
  const c = await A.output(); if (!c) return;
  const f = new File([await A.toBlob(c, 'image/jpeg', 0.93)], `${A.fileName}_${A.stamp()}.jpg`, { type: 'image/jpeg' });
  try { await navigator.share({ files: [f] }); } catch (e) { if (e.name !== 'AbortError') A.say('這台裝置不支援分享，請用「儲存」', 'confused'); }
};

/* ───── 小幫手 / 提示 ───── */
A.TIPS = ['按住 Ctrl 滾輪可以縮放畫面', '截圖後直接 Ctrl+V 貼進來最快', '選取範圍後按「複製」只會複製那一塊', '修圖、特效都可以按住「看原圖」比較', '拼貼完成按「送到編輯」還能加字加貼圖', '馬賽克工具很適合遮個資喔！', '印章、簽名用「去背」工具一鍵變透明 PNG', '數字章①②③ 做操作步驟說明超好用', '把多張圖一起拖進來會直接開拼貼'];
A.say = (text, mood = 'smile', ms = 4200) => {
  const img = $('#mascotImg'), b = $('#bubble');
  img.src = MASCOTS['allan_' + mood] || MASCOTS.allan_smile; img.classList.remove('pop'); void img.offsetWidth; img.classList.add('pop');
  b.textContent = text; b.classList.add('show'); clearTimeout(A._sayT);
  A._sayT = setTimeout(() => { b.classList.remove('show'); img.src = MASCOTS.allan_smile; }, ms);
};
A.toast = (t, ms = 2400) => { const e = $('#toast'); e.textContent = t; e.classList.add('show'); clearTimeout(A._toastT); A._toastT = setTimeout(() => e.classList.remove('show'), ms); };
A.busy = async (text, fn) => {
  $('#busyTxt').textContent = text; $('#busy').hidden = false;
  await new Promise(r => setTimeout(r, 40));
  try { return await fn(); } finally { $('#busy').hidden = true; }
};
/** 簡易表單對話框 → Promise<object|null> */
A.ask = (title, fields, okText = '確定') => new Promise(done => {
  const d = $('#dlg'), f = $('#dlgForm'); f.innerHTML = ''; f.append(el('h2', {}, title));
  const ins = {};
  for (const fd of fields) {
    let inp;
    if (fd.type === 'select') { inp = el('select', {}, fd.options.map(([v, t]) => el('option', { value: v }, t))); inp.value = fd.value; }
    else if (fd.type === 'check') { inp = el('input', { type: 'checkbox' }); inp.checked = !!fd.value; }
    else if (fd.type === 'note') { f.append(el('div', { class: 'note', html: fd.html })); continue; }
    else inp = el('input', { type: fd.type || 'text', value: fd.value ?? '', min: fd.min, max: fd.max, step: fd.step });
    ins[fd.key] = inp; f.append(el('div', { class: 'row' }, el('label', { style: 'min-width:76px' }, fd.label), inp));
    if (fd.oninput) inp.addEventListener('input', () => fd.oninput(ins));
  }
  let res = null;
  f.append(el('div', { class: 'foot' }, el('button', { class: 'btn', type: 'button', onclick: () => d.close() }, '取消'),
    el('button', { class: 'btn teal', type: 'button', onclick: () => { res = {}; for (const k in ins) res[k] = ins[k].type === 'checkbox' ? ins[k].checked : ins[k].type === 'number' ? +ins[k].value : ins[k].value; d.close(); } }, okText)));
  d.onclose = () => done(res); d.showModal();
});

/* ───── 版權頁 ───── */
A.about = () => {
  const d = $('#dlg'), f = $('#dlgForm'); f.innerHTML = '';
  f.append(
    el('div', { style: 'text-align:center;max-width:340px' },
      el('img', { src: MASCOTS.allan_wink, style: 'height:120px', alt: '' }),
      el('h2', { style: 'margin:6px 0 2px;font-size:20px' }, "Allan's 影像處理工具"),
      el('div', { style: 'color:#44527a;font-size:12.5px;margin-bottom:12px' }, '截圖・修圖・去背・拼貼・特效・相框・印章'),
      el('table', { class: 'keys', style: 'text-align:left' },
        el('tr', {}, el('td', { style: 'width:64px;font-weight:700' }, '製作'), el('td', {}, 'Allan Lo')),
        el('tr', {}, el('td', { style: 'font-weight:700' }, '日期'), el('td', {}, '2026/12/25')),
        el('tr', {}, el('td', { style: 'font-weight:700' }, '網站'), el('td', {}, el('a', { href: 'https://www.123hi.org', target: '_blank', rel: 'noopener', style: 'color:#1a4fa3;font-weight:600' }, 'https://www.123hi.org')))),
      el('div', { class: 'note', style: 'text-align:left' }, '所有圖片都只在你自己的裝置上處理，不會上傳到任何伺服器。'),
      el('div', { style: 'font-size:12px;color:#44527a' }, '© 2026 Allan Lo. All rights reserved.'),
      el('div', { style: 'font-size:11px;color:#8a93ad;margin-top:2px' }, '版本 1.0.5')),
    el('div', { class: 'foot', style: 'justify-content:center' }, el('button', { class: 'btn teal', type: 'button', style: 'padding:7px 28px', onclick: () => d.close() }, '關閉')));
  d.onclose = null; d.showModal();
};

/* ───── 模式 ───── */
A.setMode = m => {
  if (A.pending) A.fx.cancel();
  if (window.Editor) { Editor.commitFloat(); }
  const old = A.modes[A.mode]; if (old && old.leave && A.mode !== m) old.leave();
  A.mode = m;
  $$('#modes button').forEach(b => b.classList.toggle('on', b.dataset.mode === m));
  $$('#panel section').forEach(s => s.classList.toggle('on', s.dataset.mode === m));
  $('#panel').scrollTop = 0;
  const mo = A.modes[m]; if (mo && mo.enter) mo.enter();
  A._sig = ''; A.fit();
  const tips = { edit: '畫筆、文字、箭頭、馬賽克都在工具區', enhance: '按「自動優化」一鍵變美！', effect: '點一個風格試試，不喜歡再換', frame: '挑個相框，還能改框上的字', collage: '先加入照片，再挑版型', capture: '電腦版可以用熱鍵截圖喔', stamp: '選種類、填內容，印章就好了！' };
  if ('enhance effect frame'.includes(m) && !A.doc) A.say('先開一張圖片吧！', 'point'); else A.say(tips[m] || '', m === 'collage' ? 'wink' : 'talk');
};

/* ───── 啟動 ───── */
A.boot = () => {
  A.view = $('#view'); A.vctx = A.view.getContext('2d');
  $('#logo').src = MASCOTS.allan_smile; $('#mascotImg').src = MASCOTS.allan_smile; $('#busyImg').src = MASCOTS.allan_think;
  $('#wAllan').src = MASCOTS.allan_full; $('#wHelper').src = MASCOTS.helper_full;
  const acts = {
    open: () => $('#fileOpen').click(), camera: () => $('#fileCam').click(), paste: A.pasteFromClipboard, undo: A.undo, redo: A.redo, copy: A.copy, save: A.save, share: A.share,
    blank: async () => { const r = await A.ask('新增空白畫布', [{ key: 'w', label: '寬 (px)', type: 'number', value: 1280, min: 16, max: 5000 }, { key: 'h', label: '高 (px)', type: 'number', value: 720, min: 16, max: 5000 }, { key: 'bg', label: '底色', type: 'color', value: '#ffffff' }]);
      if (!r) return; const c = mk(clamp(r.w, 16, 5000), clamp(r.h, 16, 5000)), x = c.getContext('2d'); x.fillStyle = r.bg; x.fillRect(0, 0, c.width, c.height); A.fileName = 'Allan'; A.openDoc(c); },
  };
  A.acts = acts;
  document.addEventListener('click', e => {
    const b = e.target.closest('button[data-act],button[data-mode],button[data-go],button[data-z]'); if (!b) return;
    if (b.dataset.act) acts[b.dataset.act] && acts[b.dataset.act]();
    else if (b.dataset.mode || b.dataset.go) A.setMode(b.dataset.mode || b.dataset.go);
    else if (b.dataset.z) ({ in: () => A.setZoom(A.zoom * 1.25), out: () => A.setZoom(A.zoom / 1.25), fit: A.fit, one: () => A.setZoom(1) })[b.dataset.z]();
  });
  $('#fileOpen').onchange = e => { A.openFiles(e.target.files); e.target.value = ''; };
  $('#fileCam').onchange = e => { A.openFiles(e.target.files); e.target.value = ''; };
  $('#btnApply').onclick = A.fx.apply; $('#btnCancel').onclick = A.fx.cancel;
  const cmp = $('#btnCompare'), setCmp = v => { A.comparing = v; A.render(); };
  cmp.onpointerdown = () => setCmp(true); cmp.onpointerup = cmp.onpointerleave = cmp.onpointercancel = () => setCmp(false);
  $('#mascotImg').onclick = () => A.say('💡 ' + A.TIPS[Math.floor(Math.random() * A.TIPS.length)], ['point', 'wink', 'talk'][Math.floor(Math.random() * 3)], 5000);
  $('.brand').onclick = A.about; $('#credit').onclick = A.about;
  if (!navigator.share) $('#btnShare').style.display = 'none';
  if (!(navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia)) document.body.classList.add('mobile-nocap');

  // 貼上
  document.addEventListener('paste', async e => {
    const f = [...(e.clipboardData?.files || [])].find(f => f.type.startsWith('image/')); if (!f) return;
    e.preventDefault(); try { A.pasteCanvas(await A.loadFile(f)); } catch (err) { A.say('貼上失敗…', 'confused'); }
  });
  // 拖放
  let dragN = 0; const drop = $('#drop');
  addEventListener('dragenter', e => { if ([...e.dataTransfer.types].includes('Files')) { dragN++; drop.hidden = false; } });
  addEventListener('dragleave', () => { if (--dragN <= 0) { dragN = 0; drop.hidden = true; } });
  addEventListener('dragover', e => e.preventDefault());
  addEventListener('drop', e => { e.preventDefault(); dragN = 0; drop.hidden = true; A.openFiles(e.dataTransfer.files); });
  // 縮放
  $('#scroller').addEventListener('wheel', e => { if (!e.ctrlKey || !A.current()) return; e.preventDefault(); A.setZoom(A.zoom * (e.deltaY < 0 ? 1.15 : 1 / 1.15), e.clientX, e.clientY); }, { passive: false });
  addEventListener('resize', () => { A.isMobile = matchMedia('(max-width:860px)').matches; A.fit(); });
  // 快捷鍵
  addEventListener('keydown', e => {
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && e.target.type !== 'range' && e.target.type !== 'checkbox';
    if ($('#dlg').open) return;
    const k = e.key.toLowerCase(), c = e.ctrlKey || e.metaKey;
    if (c && k === 's') { e.preventDefault(); return A.save(); }
    if (c && k === 'o') { e.preventDefault(); return acts.open(); }
    if (typing) return;
    if (c && k === 'z') { e.preventDefault(); return e.shiftKey ? A.redo() : A.undo(); }
    if (c && k === 'y') { e.preventDefault(); return A.redo(); }
    if (c && k === 'c') { e.preventDefault(); return A.copy(); }
    if (c && (k === '=' || k === '+')) { e.preventDefault(); return A.setZoom(A.zoom * 1.25); }
    if (c && k === '-') { e.preventDefault(); return A.setZoom(A.zoom / 1.25); }
    if (c && k === '0') { e.preventDefault(); return A.fit(); }
    if (A.pending) { if (k === 'enter') A.fx.apply(); else if (k === 'escape') A.fx.cancel(); return; }
    if (A.mode === 'edit') Editor.key(e, k, c);
  });
  A.view.addEventListener('pointermove', e => { if (!A.current()) return; const p = A.pt(e); $('#stPos').textContent = `🖱️ ${Math.round(p.x)}, ${Math.round(p.y)}`; });

  Editor.init(); Modes.init(); Collage.init(); Stamp.init(); Capture.init();
  A.setMode('edit'); A.syncBtns();
  setTimeout(() => A.say('嗨！我是 Allan，點我有小技巧 👋', 'talk', 6000), 600);
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
};
