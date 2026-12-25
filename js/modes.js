'use strict';
/* 修圖／特效／相框 三個模式的面板（都走 A.fx 預覽 → 套用） */
const Modes = {
  enh: { preset: null, strength: 100, smooth: 0, white: 0, adj: {} },
  eff: { id: null, strength: 100 },
  frm: { id: null, text: '', color: '#ffffff' },
  SLIDERS: [['brightness', '亮度'], ['contrast', '對比'], ['saturation', '飽和'], ['warmth', '色溫'], ['exposure', '曝光'], ['shadows', '暗部'], ['sharpen', '清晰'], ['vignette', '暗角'], ['fade', '褪色']],
};
Modes.slider = function (label, min, max, val, on, id) {
  const out = el('output', {}, val), inp = el('input', { type: 'range', min, max, value: val, id, oninput: e => { out.textContent = e.target.value; on(+e.target.value); } });
  inp._out = out; return el('div', { class: 'row' }, el('label', {}, label), inp, out);
};
Modes.setSlider = (id, v) => { const i = $('#' + id); if (i) { i.value = v; i._out.textContent = v; } };
/** 產生縮圖按鈕；之後呼叫 refresh() 依目前圖片重畫 */
Modes.thumbs = function (host, list, render, pick) {
  const btns = list.map(it => { const cv = mk(96, 96); return { it, cv, b: el('button', { class: 'thumb', 'data-id': it.id, onclick: () => pick(it) }, cv, el('span', {}, it.name)) }; });
  host.append(...btns.map(b => b.b));
  let token = 0;
  return {
    mark(id) { btns.forEach(b => b.b.classList.toggle('on', b.it.id === id)); },
    refresh() {
      const my = ++token; if (!A.doc) return;
      const d = A.doc, s = Math.min(d.width, d.height), sq = mk(s, s); sq.getContext('2d').drawImage(d, (d.width - s) / 2, (d.height - s) / 2, s, s, 0, 0, s, s); const src = scaled(sq, 150); let i = 0;
      const step = () => { if (my !== token || i >= btns.length) return; const b = btns[i++]; try { const o = render(b.it, src), x = b.cv.getContext('2d'), k = Math.min(96 / o.width, 96 / o.height); x.clearRect(0, 0, 96, 96); x.imageSmoothingQuality = 'high'; x.drawImage(o, (96 - o.width * k) / 2, (96 - o.height * k) / 2, o.width * k, o.height * k); } catch (e) { console.warn(b.it.id, e); } setTimeout(step, 0); };
      step();
    },
  };
};

Modes.init = function () {
  const M = this;
  for (const k in MASCOTS) A.loadImg(MASCOTS[k]).then(i => A.IMG[k] = i);

  /* ── 修圖 ── */
  const e = M.enh, runEnh = () => {
    const any = e.preset || e.smooth || e.white || Object.values(e.adj).some(v => v);
    if (!any) { if (A.pending) A.fx.cancel(); return; }
    const st = { ...e, adj: { ...e.adj } };
    A.fx.start(src => { let o = src; if (st.preset) { const r = st.preset.fn(src); o = st.strength < 100 ? F.mix(src, r, st.strength / 100) : r; } if (st.smooth || st.white) o = F.beauty(o, st.smooth / 100, st.white / 100); if (Object.values(st.adj).some(v => v)) o = F.adjust(o, st.adj); return o; });
  };
  const resetEnh = () => { e.preset = null; e.strength = 100; e.smooth = e.white = 0; e.adj = {}; $$('#presetGrid .tool').forEach(b => b.classList.remove('on')); M.setSlider('enhStrength', 100); M.setSlider('enhSmooth', 0); M.setSlider('enhWhite', 0); M.SLIDERS.forEach(([k]) => M.setSlider('adj_' + k, 0)); };
  $('#pEnhance').append(
    el('h3', {}, '一鍵修圖', el('small', {}, '點一下就好')),
    el('div', { class: 'grid c3', id: 'presetGrid' }, F.PRESETS.map(p => el('button', { class: 'tool', 'data-id': p.id, onclick: ev => { if (!A.doc) return A.say('先開一張圖片吧！', 'point'); e.preset = e.preset === p ? null : p; $$('#presetGrid .tool').forEach(b => b.classList.toggle('on', e.preset && b.dataset.id === e.preset.id)); runEnh(); if (e.preset) A.say(`「${p.name}」效果如何？可以拉強度微調`, 'wink'); } }, el('i', {}, p.icon), p.name))),
    M.slider('強度', 0, 100, 100, v => { e.strength = v; runEnh(); }, 'enhStrength'),
    el('h3', {}, '美肌'),
    M.slider('磨皮', 0, 100, 0, v => { e.smooth = v; runEnh(); }, 'enhSmooth'),
    M.slider('美白', 0, 100, 0, v => { e.white = v; runEnh(); }, 'enhWhite'),
    el('h3', {}, '手動微調'),
    M.SLIDERS.map(([k, name]) => M.slider(name, k === 'fade' ? 0 : -100, 100, 0, v => { e.adj[k] = v; runEnh(); }, 'adj_' + k)),
    el('div', { class: 'row' }, el('button', { class: 'btn', onclick: () => { resetEnh(); A.fx.cancel(); } }, '↺ 全部重設')),
  );
  A.modes.enhance = { applied: resetEnh, cancelled: resetEnh };

  /* ── 特效 ── */
  const f = M.eff, runEff = () => { const it = F.EFFECTS.find(x => x.id === f.id); if (!it) return; const s = f.strength; A.fx.start(src => s < 100 ? F.mix(src, it.fn(src), s / 100) : it.fn(src)); };
  const effHost = el('div', { class: 'thumbs' });
  $('#pEffect').append(el('h3', {}, '一鍵藝術風格'), M.slider('強度', 10, 100, 100, v => { f.strength = v; runEff(); }, 'effStrength'), effHost);
  const effT = M.thumbs(effHost, F.EFFECTS, (it, src) => it.fn(src), it => { if (!A.doc) return A.say('先開一張圖片吧！', 'point'); f.id = it.id; effT.mark(it.id); runEff(); A.say(`「${it.name}」風格！喜歡就按套用`, 'laugh'); });
  const resetEff = () => { f.id = null; effT.mark(null); };
  A.modes.effect = { enter: () => effT.refresh(), docChanged: () => A.mode === 'effect' && effT.refresh(), applied: resetEff, cancelled: resetEff };

  /* ── 相框 ── */
  const g = M.frm, runFrm = () => { const it = FR.list.find(x => x.id === g.id); if (!it) return; const o = { text: g.text, color: g.colorSet ? g.color : null }; A.fx.start(src => it.fn(src, o)); };
  const frmHost = el('div', { class: 'thumbs' }), cols = ['#ffffff', '#1f2f55', '#000000', '#ffc93c', '#ff6b5e', '#ff8fb1', '#22a3a8', '#6a8dff', '#7bd36a', '#b07cf7'];
  $('#pFrame').append(
    el('h3', {}, '相框文字', el('small', {}, '有字的相框才會用到')),
    el('div', { class: 'row' }, el('input', { type: 'text', id: 'frmText', placeholder: '留空就用預設文字', oninput: ev => { g.text = ev.target.value; runFrm(); } })),
    el('h3', {}, '邊框顏色'),
    el('div', { class: 'swatches', id: 'frmCols' }, cols.map(c => el('button', { class: 'sw', style: `background:${c}`, 'data-c': c, onclick: () => { g.color = c; g.colorSet = true; $$('#frmCols .sw').forEach(b => b.classList.toggle('on', b.dataset.c === c)); runFrm(); } })), el('input', { type: 'color', value: '#ffffff', oninput: ev => { g.color = ev.target.value; g.colorSet = true; runFrm(); } })),
    el('h3', {}, '挑一個相框'), frmHost);
  const frmT = M.thumbs(frmHost, FR.list, (it, src) => it.fn(src, { text: '', color: null }), it => { if (!A.doc) return A.say('先開一張圖片吧！', 'point'); g.id = it.id; frmT.mark(it.id); runFrm(); A.say(it.usesText ? `「${it.name}」可以改上面的文字喔` : `「${it.name}」套上去了！`, 'wink'); });
  const resetFrm = () => { g.id = null; frmT.mark(null); };
  A.modes.frame = { enter: () => frmT.refresh(), docChanged: () => A.mode === 'frame' && frmT.refresh(), applied: resetFrm, cancelled: resetFrm };
};
