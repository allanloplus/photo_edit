'use strict';
/* 截圖：① 瀏覽器內建擷取（免安裝） ② 連動電腦版熱鍵小工具（desktop/allan_capture.pyw） */
const Capture = { linked: false, seq: -1, fails: 0 };
Capture.init = function () {
  const K = this, can = !!(navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia);
  $('#pCapture').append(
    el('h3', {}, '熱鍵截圖小工具', el('small', { id: 'capLink' }, '未連線')),
    el('div', { id: 'capRemote', hidden: true }, el('div', { class: 'grid c3' },
      el('button', { class: 'tool', onclick: () => K.remote('region') }, el('i', {}, '⛶'), '框選區域'),
      el('button', { class: 'tool', onclick: () => K.remote('full') }, el('i', {}, '🖥️'), '整個螢幕'),
      el('button', { class: 'tool', onclick: () => K.remote('window') }, el('i', {}, '🪟'), '目前視窗'))),
    el('table', { class: 'keys' },
      el('tr', {}, el('td', {}, el('kbd', {}, 'PrtSc'), ' 或 ', el('kbd', {}, 'Ctrl'), '+', el('kbd', {}, 'Shift'), '+', el('kbd', {}, 'A')), el('td', {}, '框選區域')),
      el('tr', {}, el('td', {}, el('kbd', {}, 'Ctrl'), '+', el('kbd', {}, 'PrtSc')), el('td', {}, '整個螢幕')),
      el('tr', {}, el('td', {}, el('kbd', {}, 'Alt'), '+', el('kbd', {}, 'PrtSc')), el('td', {}, '目前視窗'))),
    el('div', { class: 'note', id: 'capHelp', html: '在電腦上雙擊資料夾裡的 <b>啟動Allan影像工具.bat</b>，就會常駐熱鍵。<br>截圖會<b>自動複製到剪貼簿</b>（可直接貼到 Word／PPT），同時送進這個編輯器。熱鍵可在 <code>desktop/config.json</code> 修改。' }),
    el('h3', {}, '瀏覽器直接擷取', el('small', {}, '免安裝')),
    can ? el('div', { class: 'grid c2' }, el('button', { class: 'btn', onclick: () => K.grab(0) }, '📸 立即擷取'), el('button', { class: 'btn', onclick: () => K.grab(3) }, '⏱️ 3 秒後擷取'))
      : el('div', { class: 'note' }, '手機瀏覽器不支援擷取螢幕。請用手機內建截圖後，按上方「開啟」或「貼上」匯入就能編修囉！'),
    el('div', { class: 'note', html: '擷取後會進到「編輯」，用 <b>⬚ 選取</b> 框出要的範圍按 <b>裁切</b>，再用箭頭、文字、馬賽克、數字章標註。' }),
  );
  if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) { K.poll(); K.timer = setInterval(() => K.poll(), 900); }
};
Capture.grab = async function (delay) {
  let stream;
  try { stream = await navigator.mediaDevices.getDisplayMedia({ video: { displaySurface: 'monitor' }, audio: false }); } catch (e) { return A.say('取消擷取了', 'confused'); }
  try {
    const v = document.createElement('video'); v.srcObject = stream; v.muted = true; await v.play();
    for (let i = delay; i > 0; i--) { A.toast(`${i} 秒後擷取…`, 950); await new Promise(r => setTimeout(r, 1000)); }
    await new Promise(r => setTimeout(r, 350));
    const c = mk(v.videoWidth, v.videoHeight); c.getContext('2d').drawImage(v, 0, 0);
    A.fileName = '截圖'; A.openDoc(c); Editor.setTool('select'); A.say('截到了！框選要的範圍再按「裁切」', 'laugh');
  } finally { stream.getTracks().forEach(t => t.stop()); }
};
Capture.poll = async function () {
  const K = this;
  try {
    const r = await fetch('/api/shot', { cache: 'no-store' }); if (!r.ok) throw 0; const j = await r.json();
    if (!K.linked) { K.linked = true; $('#capLink').textContent = '✅ 已連線'; $('#capRemote').hidden = false; if (K.seq < 0) K.seq = new URLSearchParams(location.search).has('shot') ? j.seq - 1 : j.seq; }
    if (j.seq > K.seq && j.seq > 0) { K.seq = j.seq; const b = await (await fetch('/api/shot.png?s=' + j.seq, { cache: 'no-store' })).blob(); const c = await A.loadFile(b);
      if (A.mode === 'collage') Collage.addCanvas(c); else { A.fileName = '截圖'; A.openDoc(c); Editor.setTool('select'); }
      A.toast('📸 截圖進來了（也已複製到剪貼簿）'); A.say('截圖到手！要標註還是直接貼到 Word？', 'laugh'); }
  } catch (e) { if (!K.linked && ++K.fails >= 3) clearInterval(K.timer); /* 不是由小工具開啟的就不用一直問 */ if (K.linked) { K.linked = false; $('#capLink').textContent = '未連線'; $('#capRemote').hidden = true; } }
};
Capture.remote = async function (mode) { try { await fetch('/api/capture?mode=' + mode, { method: 'POST' }); } catch (e) { A.say('小工具沒有回應，請重新啟動 .bat', 'confused'); } };
