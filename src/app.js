{
'use strict';
const $ = s => document.querySelector(s);
// Karaoke is switched off for now (14 Dec 2026: syncing with YouTube videos was not reliable). Code stays in kar.js.
const KAR_ON = false;
const D = window.DSP, EZ = window.EZGI;
const LS = {
  get(k, d) { try { const v = localStorage.getItem('ss.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('ss.' + k, JSON.stringify(v)); } catch (e) {} }
};
const pad = n => String(n).padStart(2, '0');
const fmtDur = s => { s = Math.max(0, Math.round(s || 0)); return Math.floor(s / 60) + ':' + pad(s % 60); };
const fmtClock = ms => { const d = new Date(ms); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };
const dayKey = ms => { const d = new Date(ms); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
const AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const GUNLER = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
function dayLabel(ms) {
  const k = dayKey(ms), now = Date.now();
  if (k === dayKey(now)) return 'Bugün';
  if (k === dayKey(now - 864e5)) return 'Dün';
  const d = new Date(ms);
  return d.getDate() + ' ' + AYLAR[d.getMonth()] + ' ' + GUNLER[d.getDay()] + (d.getFullYear() !== new Date().getFullYear() ? ' ' + d.getFullYear() : '');
}
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const MINUS = '−';
const sgn = v => { v = Math.round(v); return (v > 0 ? '+' : v < 0 ? MINUS : '') + Math.abs(v); };
const pct = v => '%' + Math.round(v * 100);
const ten = v => Math.round(v * 10);     // "7 of 10 notes": easier to picture than a percentage
const tenTxt = v => ten(v) ? '10 notanın ' + ek(ten(v)) + ' tam yerinde' : 'Notalar henüz oturmadı';
const median = a => { const s = a.slice().sort((x, y) => x - y); return s[s.length >> 1]; };

/* ---------- storage ---------- */
function idb(name, version, stores) {
  let p = null;
  function open() {
    if (p) return p;
    p = new Promise((res, rej) => {
      if (!window.indexedDB) return rej(new Error('idb yok'));
      const r = indexedDB.open(name, version);
      r.onupgradeneeded = () => { for (const st of stores) if (!r.result.objectStoreNames.contains(st)) r.result.createObjectStore(st, { keyPath: 'id' }); };
      r.onsuccess = () => {
        const db = r.result;
        db.onclose = () => { p = null; };
        db.onversionchange = () => { p = null; db.close(); };
        res(db);
      };
      r.onerror = () => { p = null; rej(r.error); };
    });
    return p;
  }
  function once(store, mode, fn) {
    return open().then(db => new Promise((res, rej) => {
      const t = db.transaction(store, mode), q = fn(t.objectStore(store));
      let out;
      if (q) q.onsuccess = () => { out = q.result; };
      t.oncomplete = () => res(out);
      t.onerror = () => rej(t.error);
      t.onabort = () => rej(t.error || new Error('iptal'));
    }));
  }
  // The connection can drop while the app is in the background (WebKit bug 277615): reopen it and try once more.
  function run(store, mode, fn) {
    return once(store, mode, fn).catch(e => {
      if (e && e.name === 'QuotaExceededError') throw e;
      const old = p;
      p = null;
      if (old) old.then(db => db.close()).catch(() => {});
      return once(store, mode, fn);
    });
  }
  return {
    all: st => run(st, 'readonly', s => s.getAll()),
    get: (st, id) => run(st, 'readonly', s => s.get(id)),
    put: (st, v) => run(st, 'readwrite', s => s.put(v)),
    del: (st, id) => run(st, 'readwrite', s => s.delete(id))
  };
}
const DB = idb('ses-studyosu', 2, ['takes', 'backings', 'songs']);
function persist() { try { navigator.storage && navigator.storage.persist && navigator.storage.persist().catch(() => {}); } catch (e) {} }

/* ---------- ui helpers ---------- */
let toastT = 0;
function toast(msg, ms, action) {
  const el = $('#toast'), b = $('#toastBtn');
  $('#toastMsg').textContent = msg;
  el.hidden = false;
  if (action) { b.textContent = action.label; b.hidden = false; b.onclick = () => { el.hidden = true; action.fn(); }; } else b.hidden = true;
  clearTimeout(toastT);
  if (ms !== 0) toastT = setTimeout(() => { el.hidden = true; }, ms || 3500);
}
function ask(msg, yes, kind) {
  return new Promise(res => {
    const m = $('#modal');
    $('#modalMsg').textContent = msg;
    $('#modalYes').textContent = yes || 'Sil';
    $('#modalYes').className = 'btn' + (kind === 'ok' ? '' : ' danger');
    m.hidden = false;
    const done = v => { m.hidden = true; res(v); };
    $('#modalYes').onclick = () => done(true);
    $('#modalNo').onclick = () => done(false);
  });
}

/* ---------- canvases ---------- */
const RO = new ResizeObserver(es => {
  for (const e of es) {
    const cv = e.target, r = cv.getBoundingClientRect(), dpr = Math.min(3, window.devicePixelRatio || 1);
    cv.width = Math.max(1, Math.round(r.width * dpr));
    cv.height = Math.max(1, Math.round(r.height * dpr));
    cv._dpr = dpr;
    if (cv._draw) cv._draw();
  }
});
function cvx(cv) {
  if (!cv.width || cv.width < 2) return null;
  return { g: cv.getContext('2d'), w: cv.width, h: cv.height, dpr: cv._dpr || 1 };
}
const COL = { ok: '#43e39a', lo: '#8ab8ff', hi: '#ffad5e' };
function colOf(m, target) {
  const d = target != null ? (m - target) * 100 : (m - Math.round(m)) * 100;
  return Math.abs(d) <= 20 ? COL.ok : d < 0 ? COL.lo : COL.hi;
}
function paintGrid(c, lo, hi, target) {
  const { g, w, h } = c;
  g.fillStyle = '#0c1526';
  g.fillRect(0, 0, w, h);
  const rh = h / (hi - lo), Y = m => h - ((m - lo) / (hi - lo)) * h;
  for (let n = Math.floor(lo) - 1; n <= Math.ceil(hi) + 1; n++) {
    const yc = Y(n);
    if (D.isSharp(n)) { g.fillStyle = 'rgba(0,0,0,.32)'; g.fillRect(0, yc - rh / 2, w, rh); }
    const c0 = ((n % 12) + 12) % 12 === 0;
    g.fillStyle = c0 ? 'rgba(255,255,255,.3)' : 'rgba(255,255,255,.07)';
    g.fillRect(0, Math.round(yc + rh / 2), w, Math.max(1, Math.round(c.dpr * (c0 ? 1.5 : 1))));
  }
  if (target != null) {
    const yc = Y(target);
    g.fillStyle = 'rgba(255,255,255,.15)';
    g.fillRect(0, yc - rh * 0.2, w, rh * 0.4);
    g.setLineDash([9 * c.dpr, 7 * c.dpr]);
    g.strokeStyle = '#fff';
    g.lineWidth = 2 * c.dpr;
    g.beginPath(); g.moveTo(0, yc); g.lineTo(w, yc); g.stroke();
    g.setLineDash([]);
  }
  return Y;
}
function paintLabels(c, lo, hi, target) {
  const { g, h, dpr } = c, rh = h / (hi - lo) / dpr;
  g.font = '700 ' + 15 * dpr + 'px Inter, system-ui, sans-serif';
  g.textBaseline = 'middle';
  for (let n = Math.ceil(lo); n <= Math.floor(hi); n++) {
    if (D.isSharp(n) && n !== target) continue;
    const pcn = ((n % 12) + 12) % 12;
    if (rh < 15 && pcn !== 0 && pcn !== 7 && n !== target) continue;
    const yc = h - ((n - lo) / (hi - lo)) * h, txt = D.nameOf(n), tw = g.measureText(txt).width;
    if (yc < 11 * dpr || yc > h - 11 * dpr) continue;
    g.fillStyle = n === target ? '#fff' : 'rgba(12,21,38,.82)';
    g.fillRect(4 * dpr, yc - 10 * dpr, tw + 10 * dpr, 20 * dpr);
    g.fillStyle = n === target ? '#0c1526' : '#e9eef7';
    g.fillText(txt, 9 * dpr, yc + 0.5 * dpr);
  }
}
function paintTrail(c, pts, target, k, cols) {
  k = k || 6;
  const { g, dpr } = c, gap = 34 * dpr;
  g.lineWidth = 4.5 * dpr; g.lineCap = 'round'; g.lineJoin = 'round';
  let prev = null, col = null;
  const L = pts.length;
  for (let i = 0; i < L; i++) {
    const p = pts[i];
    if (p[1] == null) { prev = null; continue; }
    let cc;
    if (cols) cc = cols[i] || 'rgba(233,238,247,.6)';
    else {
      let sm = 0, sn = 0;
      for (let j = Math.max(0, i - k); j <= Math.min(L - 1, i + k); j++) { const q = pts[j]; if (q[1] != null && Math.abs(q[2] - p[2]) < 0.7) { sm += q[2]; sn++; } }
      cc = colOf(sm / sn, target);
    }
    if (cc !== col) { if (col) g.stroke(); g.beginPath(); g.strokeStyle = cc; col = cc; if (prev && p[0] - prev[0] < gap && Math.abs(p[2] - prev[2]) < 2.5) g.moveTo(prev[0], prev[1]); else g.moveTo(p[0], p[1]); }
    if (prev && p[0] - prev[0] < gap && Math.abs(p[2] - prev[2]) < 2.5) g.lineTo(p[0], p[1]);
    else { g.moveTo(p[0], p[1]); g.lineTo(p[0] + 0.1, p[1]); }
    prev = p;
  }
  if (col) g.stroke();
}

/* ---------- state ---------- */
const S = {
  ctx: null, stream: null, src: null, an: null, sink: null, buf: null, dec: null, d: 3, det: null, trk: null,
  live: [], center: null, target: LS.get('target', null), raf: 0, lastA: 0, lastUI: 0, lastVoice: -1e9, curM: null,
  ctT: -1, ctAt: 0, stall: 0, kickAt: 0, takesErr: false,
  rec: null, recId: '', recStop: true, recDur: 0, partP: null, chunks: [], recT0: 0, recLive: [], recTimer: 0, recMime: '', wl: null,
  bk: { kind: null }, bkSrc: null, bkGain: null, mix: null, mixMic: null, mixBkOn: false, yt: null,
  takes: [], cur: null, dTrack: null, dHop: 0.01, dUrl: null, view: 'sing'
};

/* ---------- audio core ---------- */
function ensureCtx() {
  if (!S.ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    try { S.ctx = new AC({ latencyHint: 'interactive' }); } catch (e) { S.ctx = new AC(); }
  }
  if (S.ctx.state !== 'running') { try { S.ctx.resume().catch(() => {}); } catch (e) {} }
  return S.ctx;
}
function setMic(state) {
  const b = $('#micState');
  b.className = 'pill' + (state === 'on' ? ' on' : state === 'rec' ? ' rec' : '');
  b.textContent = state === 'on' ? 'Mikrofon açık' : state === 'rec' ? '● Kayıtta' : state === 'wait' ? 'Açılıyor…' : 'Mikrofon kapalı';
  $('#micBig').hidden = state !== 'off';
  $('#lsBig').hidden = state !== 'off';
}
// iPhone: while the mic is on, Safari plays all page audio at call volume (WebKit bug 236219),
// so a recording is "listened to" by analysing the file, not through the mic.
const IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const HOME = navigator.standalone === true || (window.matchMedia && matchMedia('(display-mode: standalone)').matches);   // opened from the Home Screen
function audioMode(play) { try { const a = navigator.audioSession, t = play ? 'playback' : 'auto'; if (a && a.type !== t) a.type = t; } catch (e) {} }
function iosMicHint() {
  if (!IOS || S.iosHint) return;
  S.iosHint = true;
  toast('Mikrofon açıkken iPhone hoparlörü kısar. Kulaklık tak; kaydı dinletmek içinse “Kayıt dinlet”i kullan.', 7000);
}
function noMic(msg) {
  const p = $('#noMic');
  p.textContent = msg;
  p.hidden = false;
  setMic('off');
}
// With a Bluetooth headset iOS picks the headset's own mic, and everything you hear drops to phone-call quality.
// The phone's mic keeps the music clear, so take that one when there is a choice.
async function getMic() {
  const ask = id => navigator.mediaDevices.getUserMedia({ audio: Object.assign({ echoCancellation: false, noiseSuppression: false, autoGainControl: false }, id ? { deviceId: { exact: id } } : {}) });
  const label = st => { const t = st.getAudioTracks()[0]; return (t && t.label) || ''; }, own = l => /iphone|ipad|built-?in|dahili|yerleşik/i.test(l);
  let st;
  try { st = await ask(S.micId); } catch (e) { if (!S.micId) throw e; S.micId = ''; st = await ask(); }
  if (!IOS || S.micId || own(label(st))) return st;
  try {
    const phone = (await navigator.mediaDevices.enumerateDevices()).find(d => d.kind === 'audioinput' && own(d.label));
    if (!phone || !phone.deviceId) return st;
    st.getTracks().forEach(t => t.stop());
    st = await ask(phone.deviceId);
    S.micId = phone.deviceId;
  } catch (e) { if (label(st) && st.getAudioTracks()[0].readyState !== 'live') st = await ask(); }
  return st;
}
let micP = null;   // one request at a time: a second tap waits for the first one
function startMic() {
  if (S.stream) return Promise.resolve(true);
  if (!micP) micP = openMic().finally(() => { micP = null; });
  return micP;
}
async function openMic() {
  $('#noMic').hidden = true;
  if (!window.isSecureContext || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    noMic('Bu görünüm mikrofonu açamıyor. Uygulamayı iPhone’da Safari ile aç.');
    return false;
  }
  const ctx = ensureCtx();
  setMic('wait');
  audioMode(false);
  let stream;
  try { stream = await getMic(); } catch (e) {
    const n = e && e.name;
    noMic(n === 'NotAllowedError' || n === 'SecurityError'
      ? 'Mikrofon izni yok. Safari’de adres çubuğundaki sayfa menüsü (aA) › Web Sitesi Ayarları › Mikrofon › İzin Ver, sonra tekrar dokun.'
      : n === 'NotFoundError' ? 'Mikrofon bulunamadı.' : 'Mikrofon açılamadı. Başka bir uygulama kullanıyor olabilir: onu kapat, sonra tekrar dokun.');
    return false;
  }
  if (S.view !== 'sing' && S.view !== 'kar' && !C.on) { stream.getTracks().forEach(t => t.stop()); setMic('off'); return false; }   // left the page meanwhile
  S.stream = stream;
  try { if (ctx.state !== 'running') await Promise.race([ctx.resume(), new Promise(r => setTimeout(r, 1500))]); } catch (e) {}
  if (!S.stream) return false;
  S.src = ctx.createMediaStreamSource(stream);
  S.an = ctx.createAnalyser();
  S.an.fftSize = 2048;
  S.src.connect(S.an);
  S.sink = ctx.createGain();
  S.sink.gain.value = 0;
  S.an.connect(S.sink);
  S.sink.connect(ctx.destination);
  S.buf = new Float32Array(S.an.fftSize);
  S.d = Math.max(1, Math.round(ctx.sampleRate / 16000));
  S.dec = new Float32Array(Math.floor(S.an.fftSize / S.d));
  S.det = D.makeDetector(ctx.sampleRate / S.d, { minF: 65, maxF: 1200 });
  S.trk = D.makeTracker();
  const tr = stream.getAudioTracks()[0];
  if (tr) tr.addEventListener('ended', () => { if (S.rec) stopRec(); stopMic(); if (C.on) { C.msg = 'Mikrofon kapandı. Dokun, yeniden açayım.'; cBreak(PAUSE); } else toast('Mikrofon kapandı. Tekrar açmak için dokun.'); });
  setMic(S.rec ? 'rec' : 'on');
  if (bkPlaying()) iosMicHint();
  wake(true);
  S.ctT = -1; S.ctAt = performance.now(); S.stall = 0;
  if (!S.raf) S.raf = requestAnimationFrame(loop);
  return true;
}
function stopMic() {
  if (S.stream) S.stream.getTracks().forEach(t => t.stop());
  for (const n of [S.src, S.an, S.sink, S.mixMic]) { try { n && n.disconnect(); } catch (e) {} }
  S.stream = S.src = S.an = S.sink = S.mixMic = null;
  setMic('off');
  if (!C.on) wake(false);
  showNote(null, performance.now() + 1e6);
  $('#lvl').style.width = '0';
}
async function wake(on) {
  try {
    if (on && 'wakeLock' in navigator) { if (!S.wl) { S.wl = await navigator.wakeLock.request('screen'); S.wl.addEventListener('release', () => { S.wl = null; }); } }
    else if (!on && S.wl) { S.wl.release(); S.wl = null; }
  } catch (e) {}
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') { if (S.rec && S.chunks.length) savePart(S.rec); return; }
  if (S.stream) { wake(true); S.ctAt = performance.now(); if (S.ctx.state !== 'running') ensureCtx(); }
});
// After a call or another app the audio engine can stay paused, or say "running" with a frozen clock (WebKit bug 263627).
// Then the analyser repeats its last buffer: treat it as silence and wake the engine up.
function engineOk(now) {
  const c = S.ctx, ct = c.currentTime;
  if (ct !== S.ctT) { S.ctT = ct; S.ctAt = now; S.stall = 0; return true; }
  if (now - S.ctAt < 700) return true;
  if (!S.stall || now - S.kickAt > 2000) { S.stall++; kickCtx(); }
  return false;
}
function kickCtx() {
  const c = S.ctx;
  S.kickAt = performance.now();
  try { (c.state === 'running' ? c.suspend().then(() => c.resume()) : c.resume()).catch(() => {}); } catch (e) {}
}
document.addEventListener('pointerdown', () => { if (S.stream && S.stall) kickCtx(); }, true);

function loop(now) {
  if (!S.an) { S.raf = 0; drawLive(now); return; }
  S.raf = requestAnimationFrame(loop);
  if (document.hidden || now - S.lastA < 15) return;
  S.lastA = now;
  S.an.getFloatTimeDomainData(S.buf);
  const r = S.det(D.decimate(S.buf, S.d, S.dec));
  const alive = engineOk(now);
  const raw = alive && r.f > 0 && r.c >= 0.8 && r.rms >= 0.0025 ? D.midiOf(r.f) : null;   // low enough for quiet evening singing
  const m = S.trk(raw, now);
  if (S.view === 'kar') { kPitch(m); return; }
  if (C.on) { if (C.hear) C.hear(raw, m, r, now, alive); return; }
  S.live.push([now, m]);
  while (S.live.length && now - S.live[0][0] > 9000) S.live.shift();
  if (S.rec) S.recLive.push([(now - S.recT0) / 1000, m == null ? NaN : m]);
  const db = 20 * Math.log10(r.rms + 1e-9);
  $('#lvl').style.width = (alive ? Math.max(0, Math.min(100, ((db + 60) / 60) * 100)) : 0) + '%';
  showNote(m, now);
  drawLive(now);
}

const UI = { key: '', vt: '', vc: '' };
function verdictSet(t, c) {
  if (t === UI.vt && c === UI.vc) return;
  const v = $('#verdict');
  v.textContent = t;
  v.className = 'verdict' + (c ? ' ' + c : '');
  UI.vt = t; UI.vc = c;
}
function needle(c) {
  const n = $('#needle');
  if (c == null) { n.classList.add('off'); return; }
  n.classList.remove('off');
  n.style.left = (50 + Math.max(-50, Math.min(50, c))) + '%';
}
function showNote(m, now) {
  if (m == null) {
    const quiet = now - S.lastVoice;
    if (quiet > 300) $('#note').classList.add('off');
    if (quiet > 300) needle(null);
    if (quiet > 2500 && UI.key !== '—') {
      $('#nName').textContent = '—'; $('#nOct').textContent = '';
      UI.key = '—';
    }
    if (quiet > 600) verdictSet(!S.stream ? 'Mikrofonu aç, söylemeye başla' : S.stall > 1 ? 'Ses durdu, ekrana dokun' : S.rec ? 'Kayıtta, söyle' : 'Dinliyorum, söyle', '');
    return;
  }
  S.lastVoice = now; S.curM = m;
  const p = D.parts(m), key = p.name + p.oct;
  $('#note').classList.remove('off');
  if (key !== UI.key) { $('#nName').textContent = p.name; $('#nOct').textContent = p.oct; UI.key = key; }
  if (now - S.lastUI < 60) return;
  S.lastUI = now;
  let c, t, cls;
  if (S.target != null) {
    c = (m - S.target) * 100;
    const a = Math.abs(c);
    if (a <= 20) { t = 'Hedefte, tam ✓'; cls = 'ok'; }
    else if (a < 100) { t = c < 0 ? 'Biraz alçak, yükselt' : 'Biraz yüksek, alçalt'; cls = c < 0 ? 'lo' : 'hi'; }
    else { t = 'Hedefin ' + Math.round(a / 100) + ' yarım ses ' + (c < 0 ? 'altındasın' : 'üstündesin'); cls = c < 0 ? 'lo' : 'hi'; }
  } else {
    c = (m - p.n) * 100;
    if (Math.abs(c) <= 20) { t = 'Tam ✓'; cls = 'ok'; }
    else { t = c < 0 ? 'Biraz alçak' : 'Biraz yüksek'; cls = c < 0 ? 'lo' : 'hi'; }
  }
  needle(c);
  verdictSet(t, cls);
}
function drawLive(now) {
  const cv = $('#roll'), c = cvx(cv);
  if (!c) return;
  now = now || performance.now();
  const recent = [];
  for (const p of S.live) if (p[1] != null && now - p[0] < 4000) recent.push(p[1]);
  const want = S.target != null ? S.target : recent.length ? median(recent) : 55;
  S.center = S.center == null ? want : S.center + (want - S.center) * 0.07;
  const lo = S.center - 7, hi = S.center + 7, T = 8000, x0 = now - T;
  const Y = paintGrid(c, lo, hi, S.target);
  const pts = S.live.map(p => [((p[0] - x0) / T) * c.w, p[1] == null ? null : Y(p[1]), p[1]]);
  paintTrail(c, pts, S.target);
  const lastP = S.live.length ? S.live[S.live.length - 1] : null;
  if (lastP && lastP[1] != null) {
    c.g.fillStyle = colOf(lastP[1], S.target);
    c.g.beginPath(); c.g.arc(c.w - 7 * c.dpr, Y(lastP[1]), 7 * c.dpr, 0, 7); c.g.fill();
  }
  paintLabels(c, lo, hi, S.target);
}
$('#roll')._draw = () => drawLive();

/* ---------- target ---------- */
function renderChips() {
  let h = '';
  for (let n = 43; n <= 74; n++) h += '<button class="chip' + (D.isSharp(n) ? ' sh' : '') + (n === S.target ? ' on' : '') + '" data-n="' + n + '">' + D.nameOf(n) + '</button>';
  const el = $('#chips');
  el.innerHTML = h;
  const f = el.querySelector('[data-n="' + (S.target != null ? Math.max(43, S.target - 2) : 48) + '"]');
  if (f) el.scrollLeft = f.offsetLeft - el.offsetLeft - 4;
}
function setTarget(n, play) {
  S.target = n == null ? null : Math.round(n);
  LS.set('target', S.target);
  $('#tgtShow').hidden = S.target == null;
  if (S.target != null) $('#tgtName').textContent = D.nameOf(S.target);
  $('#tgtClear').hidden = S.target == null;
  $('#foTgtS').textContent = S.target == null ? '' : D.nameOf(S.target);
  $('#tgtPlay').disabled = S.target == null;
  document.querySelectorAll('.chip').forEach(b => b.classList.toggle('on', +b.dataset.n === S.target));
  if (S.target != null && play) tone(S.target);
  UI.vt = '';
  if (!S.an) drawLive();
}
let toneT = 0;
function tone(n) {
  // The silent switch mutes Web Audio unless the page is a "playback" session (WebKit bug 237322). With the mic on it is not needed.
  if (!S.stream) {
    audioMode(true);
    clearTimeout(toneT);
    toneT = setTimeout(() => { if (!S.stream && $('#dAudio').paused) audioMode(false); }, 1900);
  }
  const ctx = ensureCtx(), t0 = ctx.currentTime + 0.05, f = D.freqOf(n), dur = 1.5;
  const g = ctx.createGain();
  g.connect(ctx.destination);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(0.32, t0 + 0.02);
  g.gain.exponentialRampToValueAtTime(0.12, t0 + 0.45);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  [[1, 1], [2, 0.32], [3, 0.12]].forEach(([k, a]) => {
    const o = ctx.createOscillator(), og = ctx.createGain();
    o.type = 'sine'; o.frequency.value = f * k; og.gain.value = a;
    o.connect(og); og.connect(g);
    o.start(t0); o.stop(t0 + dur + 0.05);
  });
}

/* ---------- backing track ---------- */
const V = () => $('#bkVideo');
function ensureBkGraph() {
  const ctx = ensureCtx();
  if (!S.bkSrc) {
    try {
      S.bkSrc = ctx.createMediaElementSource(V());
      S.bkGain = ctx.createGain();
      S.bkGain.gain.value = +$('#bkVol').value;
      S.bkSrc.connect(S.bkGain);
      S.bkGain.connect(ctx.destination);
    } catch (e) { S.bkSrc = 'none'; }
  }
}
function showPlayer(kind) {
  $('#player').hidden = false;
  $('#foBk').open = true;
  $('#bkTitle').textContent = S.bk.name || '';
  $('#ytWrap').hidden = kind !== 'yt';
  $('#volRow').hidden = kind !== 'file';
  $('#ytErr').hidden = true;
  if (kind !== 'file') V().hidden = true;
  $('#bkPlay').textContent = '▶';
  renderBk();
}
function closeBacking() {
  bkPause();
  if (S.yt && S.yt.stopVideo) { try { S.yt.stopVideo(); } catch (e) {} }
  V().removeAttribute('src');
  try { V().load(); } catch (e) {}
  if (S.bk.url) URL.revokeObjectURL(S.bk.url);
  S.bk = { kind: null };
  $('#player').hidden = true;
  LS.set('lastBk', null);
  renderBk();
}
async function loadFileBacking(rec, quiet) {
  if (S.yt && S.yt.stopVideo) { try { S.yt.stopVideo(); } catch (e) {} }
  const el = V();
  el.pause();
  if (S.bk.url) URL.revokeObjectURL(S.bk.url);
  S.bk = { kind: 'file', id: rec.id, name: rec.name, url: URL.createObjectURL(rec.blob) };
  el.hidden = true;
  el.onloadedmetadata = () => { el.hidden = !(el.videoWidth > 0); bkTick(); };
  el.src = S.bk.url;
  el.load();
  showPlayer('file');
  LS.set('lastBk', rec.id);
  rec.used = Date.now();
  DB.put('backings', rec).then(renderBk).catch(() => {});
  if (!quiet) toast('Altyapı hazır: ' + rec.name);
}
function parseYt(u) {
  u = (u || '').trim();
  const m = u.match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#]*&)?v=|embed\/|shorts\/|live\/|v\/))([\w-]{11})/) || u.match(/^([\w-]{11})$/);
  return m ? m[1] : null;
}
let ytApi = null;
function ytReady() {
  if (window.YT && window.YT.Player) return Promise.resolve();
  if (!ytApi) ytApi = new Promise((res, rej) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { if (prev) prev(); res(); };
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    s.onerror = () => { ytApi = null; rej(new Error('yt')); };
    document.head.appendChild(s);
    setTimeout(() => { if (!(window.YT && window.YT.Player)) { ytApi = null; rej(new Error('zaman aşımı')); } }, 15000);
  });
  return ytApi;
}
function ytError(html) { const e = $('#ytErr'); e.innerHTML = html; e.hidden = false; }
async function loadYt(id, name) {
  V().pause();
  if (S.bk.url) URL.revokeObjectURL(S.bk.url);
  S.bk = { kind: 'yt', id: 'y' + id, ytId: id, name: name || 'YouTube videosu' };
  showPlayer('yt');
  LS.set('lastBk', S.bk.id);
  const rec = { id: S.bk.id, kind: 'yt', ytId: id, name: S.bk.name, used: Date.now() };
  DB.put('backings', rec).then(renderBk).catch(() => {});
  try { await ytReady(); } catch (e) { ytError('YouTube açılamadı. İnternet bağlantını kontrol et.'); return; }
  if (S.yt && S.yt.cueVideoById) { S.yt.cueVideoById(id); return; }
  S.yt = new window.YT.Player('ytHolder', {
    videoId: id, host: 'https://www.youtube-nocookie.com',
    playerVars: { playsinline: 1, rel: 0, modestbranding: 1 },
    events: { onReady: ytTitle, onStateChange: ytState, onError: ytErr }
  });
}
function ytTitle() {
  try {
    const d = S.yt.getVideoData && S.yt.getVideoData();
    if (d && d.title && S.bk.kind === 'yt' && d.title !== S.bk.name) {
      S.bk.name = d.title;
      $('#bkTitle').textContent = d.title;
      DB.get('backings', S.bk.id).then(r => { if (r) { r.name = d.title; return DB.put('backings', r); } }).then(renderBk).catch(() => {});
    }
  } catch (e) {}
}
function ytState(e) { ytTitle(); $('#bkPlay').textContent = e.data === 1 || e.data === 3 ? '❚❚' : '▶'; }
function ytErr(e) {
  const c = e && e.data, link = S.bk.ytId ? ' <a href="https://www.youtube.com/watch?v=' + esc(S.bk.ytId) + '" target="_blank" rel="noopener">YouTube’da aç</a>' : '';
  const msg = c === 101 || c === 150 ? 'Bu videonun sahibi başka sitelerde oynatmayı kapatmış. Başka bir karaoke videosu dene.'
    : c === 100 ? 'Video bulunamadı ya da gizli.' : c === 2 ? 'Link geçersiz görünüyor.' : 'Video oynatılamadı.';
  ytError(esc(msg) + link);
}
function bkPlaying() {
  if (S.bk.kind === 'file') return !V().paused;
  if (S.bk.kind === 'yt' && S.yt && S.yt.getPlayerState) { const s = S.yt.getPlayerState(); return s === 1 || s === 3; }
  return false;
}
async function bkPlay() {
  if (S.stream && IOS) iosMicHint();
  else if (!LS.get('hpHint', false)) { LS.set('hpHint', true); toast('Kulaklık tak: hoparlörden çalan müziği mikrofon da duyar, notalar şaşar.', 6000); }
  if (S.bk.kind === 'file') {
    ensureBkGraph();
    try { await V().play(); } catch (e) { toast('Altyapı başlamadı, ▶ ile başlat.'); }
  } else if (S.bk.kind === 'yt' && S.yt && S.yt.playVideo) {
    S.yt.playVideo();
    setTimeout(() => { if (S.bk.kind === 'yt' && !bkPlaying()) toast('Videoyu bir kez kendin başlat: videonun üstüne dokun.', 5000); }, 1800);
  }
}
function bkPause() {
  if (S.bk.kind === 'file') V().pause();
  else if (S.bk.kind === 'yt' && S.yt && S.yt.pauseVideo) { try { S.yt.pauseVideo(); } catch (e) {} }
}
function bkTimes() {
  if (S.bk.kind === 'file') return [V().currentTime || 0, V().duration || 0];
  if (S.bk.kind === 'yt' && S.yt && S.yt.getCurrentTime) { try { return [S.yt.getCurrentTime() || 0, S.yt.getDuration() || 0]; } catch (e) {} }
  return [0, 0];
}
let seeking = false;
function bkTick() {
  if (!S.bk.kind || $('#player').hidden) return;
  const [t, d] = bkTimes();
  if (!seeking) $('#bkSeek').value = d ? Math.round((t / d) * 1000) : 0;
  $('#bkTime').textContent = fmtDur(t) + (d ? ' / ' + fmtDur(d) : '');
  if (S.bk.kind === 'file') $('#bkPlay').textContent = V().paused ? '▶' : '❚❚';
}
setInterval(bkTick, 400);
async function renderBk() {
  let list = [];
  try { list = await DB.all('backings'); } catch (e) {}
  list.sort((a, b) => (b.used || 0) - (a.used || 0));
  $('#bkList').innerHTML = list.length ? list.map(b =>
    '<li><button class="pick' + (b.id === S.bk.id ? ' cur' : '') + '" data-id="' + esc(b.id) + '"><span class="k">' + (b.kind === 'yt' ? 'YouTube' : 'Dosya') + '</span><span class="nm">' + esc(b.name) + '</span></button><button class="x" data-del="' + esc(b.id) + '" aria-label="' + esc(b.name) + ' sil">×</button></li>'
  ).join('') : '<li class="none">Henüz altyapı yok. Bir dosya seç ya da YouTube linki ekle.</li>';
}
async function useBacking(id, quiet) {
  let r = null;
  try { r = await DB.get('backings', id); } catch (e) {}
  if (!r) return;
  if (r.kind === 'yt') { seg('yt'); loadYt(r.ytId, r.name); } else { seg('file'); loadFileBacking(r, quiet); }
}
function seg(k) {
  $('#segFile').classList.toggle('on', k === 'file');
  $('#segYt').classList.toggle('on', k === 'yt');
  $('#fileBox').hidden = k !== 'file';
  $('#ytBox').hidden = k !== 'yt';
}

/* ---------- recording ---------- */
function pickMime() {
  if (!window.MediaRecorder) return null;
  for (const t of ['audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus']) {
    try { if (MediaRecorder.isTypeSupported(t)) return t; } catch (e) {}
  }
  return '';
}
function mixStream() {
  const ctx = S.ctx;
  if (!S.mix) S.mix = ctx.createMediaStreamDestination();
  if (!S.mixMic) { S.mixMic = ctx.createGain(); S.src.connect(S.mixMic); S.mixMic.connect(S.mix); }
  if (S.bkGain && !S.mixBkOn) {
    const dl = ctx.createDelay(1);
    dl.delayTime.value = Math.min(0.4, Math.max(0.02, (ctx.outputLatency || 0) + (ctx.baseLatency || 0) + 0.02));
    S.bkGain.connect(dl); dl.connect(S.mix);
    S.mixBkOn = true;
  }
  return S.mix.stream;
}
let recBusy = false;   // the mic takes a moment to open: ignore a second tap meanwhile
async function startRec() {
  if (recBusy || S.rec) return;
  recBusy = true;
  if (!S.stream) $('#recNote').textContent = 'Mikrofon açılıyor…';
  try { await beginRec(); } finally {
    recBusy = false;
    if (!S.rec && $('#recNote').textContent === 'Mikrofon açılıyor…') $('#recNote').textContent = 'Kayıtlar telefonda saklanır';
  }
}
async function beginRec() {
  const mime = pickMime();
  if (mime === null) { toast('Bu tarayıcı kayıt yapamıyor. iPhone’da Safari’yi güncelle.', 6000); return; }
  const wantBk = $('#optSync').checked && S.bk.kind && !bkPlaying();
  const mixWanted = $('#optMix').checked && S.bk.kind === 'file';
  if ((wantBk && S.bk.kind === 'file') || mixWanted) ensureBkGraph();
  if (!(await startMic()) || S.view !== 'sing') return;
  const useMix = mixWanted && !!S.bkGain;
  let rec;
  try {
    const st = useMix ? mixStream() : S.stream;
    rec = new MediaRecorder(st, mime ? { mimeType: mime, audioBitsPerSecond: 128000 } : undefined);
  } catch (e) {
    try { rec = new MediaRecorder(S.stream); } catch (e2) { toast('Kayıt başlatılamadı.'); return; }
  }
  S.chunks = [];
  S.recMix = !!useMix;
  rec.ondataavailable = e => { if (S.rec === rec && e.data && e.data.size) { S.chunks.push(e.data); if (S.chunks.length % 15 === 0) savePart(rec); } };
  rec.onstop = () => { if (S.rec === rec) onRecStop(); };
  try { rec.start(1000); } catch (e) { toast('Kayıt başlatılamadı.'); return; }
  S.rec = rec;
  S.recStop = false; S.recDur = 0;
  S.recId = 't' + Date.now();
  S.recT0 = performance.now();
  S.recLive = [];
  S.recBk = S.bk.kind ? { kind: S.bk.kind, name: S.bk.name, ytId: S.bk.ytId || null } : null;
  if (wantBk) bkPlay();
  $('#recBtn').classList.add('on');
  $('#recLbl').textContent = 'Durdur';
  $('#recNote').textContent = S.recMix ? 'Ses + altyapı kaydediliyor' : 'Sesin kaydediliyor';
  setMic('rec');
  clearInterval(S.recTimer);
  S.recTimer = setInterval(() => { $('#recTime').textContent = fmtDur((performance.now() - S.recT0) / 1000).padStart(5, '0'); }, 250);
}
function recOff() {   // buttons and clock back to "not recording"
  if (S.recStop) return;
  S.recStop = true;
  S.recDur = (performance.now() - S.recT0) / 1000;
  clearInterval(S.recTimer);
  if ($('#optSync').checked) bkPause();
  $('#recBtn').classList.remove('on');
  $('#recLbl').textContent = 'Kaydet';
  setMic(S.stream ? 'on' : 'off');
}
function stopRec() {
  const r = S.rec;
  if (!r || S.recStop) return;   // a second tap must not cut the last second off
  recOff();
  try { if (r.state !== 'inactive') r.stop(); else onRecStop(); } catch (e) { onRecStop(); }
  setTimeout(() => { if (S.rec === r) onRecStop(); }, 4000);
}
// While recording, what is there so far is kept in the store: if the phone closes the app, only the last seconds are lost.
function newTake(blob, type) {
  return {
    id: S.recId, created: +S.recId.slice(1), title: S.recBk && S.recBk.name ? cleanName(S.recBk.name) : 'Kayıt',
    dur: S.recDur || (performance.now() - S.recT0) / 1000, mime: type, size: blob.size, src: 'rec', mix: S.recMix, backing: S.recBk, target: S.target,
    blob: blob, stats: null, hop: 0.01, track: new Int16Array(0)
  };
}
function recType(r) { return r.mimeType || (S.chunks[0] && S.chunks[0].type) || 'audio/mp4'; }
function savePart(r) {
  const type = recType(r), t = newTake(new Blob(S.chunks, { type: type }), type);
  t.part = true;
  S.partP = DB.put('takes', t).catch(() => {});
}
async function onRecStop() {
  const r = S.rec;
  if (!r) return;
  recOff();
  S.rec = null;
  const type = recType(r), blob = new Blob(S.chunks, { type: type });
  S.chunks = [];
  const note = s => { if (!S.rec && !recBusy) $('#recNote').textContent = s; };   // a new recording may be running by now
  note('Kayıt işleniyor…');
  if (!blob.size) { toast('Kayıt boş çıktı, tekrar dene.'); note('Kayıtlar telefonda saklanır'); return; }
  const take = newTake(blob, type), live = S.recLive;
  try {
    await Promise.race([S.partP, new Promise(r => setTimeout(r, 3000))]);   // never let an older part land on top
    await DB.put('takes', take);
    persist();
  } catch (e) {
    toast('Kayıt telefona yazılamadı. Hemen paylaş ile yedekle.', 0, { label: 'Paylaş', fn: () => shareBlob(blob, take) });
    note('Kaydedilemedi');
    return;
  }
  let ana = null;
  try { ana = await analyzeBlob(blob, p => note('Notalar çıkarılıyor ' + pct(p)), take.target != null); } catch (e) { ana = null; }
  if (!ana) ana = fromLive(live, take.target != null);
  else if (ana.dur) take.dur = ana.dur;
  take.hop = ana.hop; take.track = encTrack(ana.track); take.stats = ana.stats;
  try { await DB.put('takes', take); } catch (e) {}
  S.takes.push(Object.assign(meta(take), { wait: false }));
  renderTakes();
  if (!S.rec) $('#recTime').textContent = '00:00';
  note('Kaydedildi');
  toast('Kaydedildi' + (take.stats ? '. ' + tenTxt(take.stats.acc) + '.' : ''), 6000, { label: 'Gör', fn: () => openTake(take.id) });
}
function cleanName(s) { return String(s || 'Kayıt').replace(/\.[a-z0-9]{2,4}$/i, '').replace(/^\d{4}-\d{2}-\d{2}[ _.-]*(\d{1,2}[.:]\d{2}[ _-]*)?/, '').replace(/[_]+/g, ' ').replace(/\s*[\[(](official|karaoke|lyrics?|altyapı|sözleri)[^\])]*[\])]/ig, '').trim().slice(0, 80) || 'Kayıt'; }
function encTrack(tr) { const o = new Int16Array(tr.length); for (let i = 0; i < tr.length; i++) o[i] = isNaN(tr[i]) ? 0 : Math.round(tr[i] * 100); return o; }
function decTrack(a) { const o = new Float32Array(a ? a.length : 0); for (let i = 0; i < o.length; i++) o[i] = a[i] ? a[i] / 100 : NaN; return o; }
function meta(t) { return { id: t.id, created: t.created, title: t.title, dur: t.dur, stats: t.stats, src: t.src, mix: t.mix, backing: t.backing, part: !!t.part, wait: !(t.track && t.track.length), kar: t.kar ? { n: t.kar.n, ok: t.kar.ok, tam: t.kar.tam } : null }; }
async function decodeMono(blob, rate) {
  const ab = await blob.arrayBuffer();
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  let ctx;
  try { ctx = new OAC(1, rate || 16000, rate || 16000); } catch (e) { ctx = new OAC(1, 44100, 44100); }
  const buf = await new Promise((res, rej) => {
    try { const p = ctx.decodeAudioData(ab, res, rej); if (p && p.then) p.then(res, rej); } catch (e) { rej(e); }
  });
  const n = buf.length, ch = buf.numberOfChannels, x = new Float32Array(n);
  for (let c = 0; c < ch; c++) { const d = buf.getChannelData(c); for (let i = 0; i < n; i++) x[i] += d[i] / ch; }
  return { x: x, sr: buf.sampleRate, dur: buf.duration };
}
function wavBlob(x, sr) {   // 16 bit, one channel or a list of them
  const C = Array.isArray(x) ? x : [x], k = C.length, n = C[0].length, b = new DataView(new ArrayBuffer(44 + n * k * 2)), str = (o, s) => { for (let i = 0; i < s.length; i++) b.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); b.setUint32(4, 36 + n * k * 2, true); str(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, k, true);
  b.setUint32(24, sr, true); b.setUint32(28, sr * k * 2, true); b.setUint16(32, k * 2, true); b.setUint16(34, 16, true); str(36, 'data'); b.setUint32(40, n * k * 2, true);
  for (let c = 0; c < k; c++) { const y = C[c]; for (let i = 0, o = 44 + c * 2; i < n; i++, o += k * 2) b.setInt16(o, Math.max(-1, Math.min(1, y[i])) * 32767, true); }
  return new Blob([b.buffer], { type: 'audio/wav' });
}
const score = (tr, hop, fixed) => { const s = EZ.settle(tr, hop); return EZ.statsOf(EZ.find(s, hop, fixed), s, hop); };     // fixed: he had a target note to aim at
async function analyzeBlob(blob, onP, fixed) {
  const m = await decodeMono(blob);
  const a = await D.analyze(m.x, m.sr, { async: true, onProgress: onP });
  a.stats = score(decTrack(encTrack(a.track)), a.hop, fixed);       // counted on the track as it is kept
  a.dur = m.dur;
  return a;
}
function fromLive(pts, fixed) {
  const hop = 0.01, n = pts.length ? Math.ceil(pts[pts.length - 1][0] / hop) + 1 : 0, tr = new Float32Array(n).fill(NaN);
  let j = 0;
  for (let i = 0; i < n; i++) {
    const t = i * hop;
    while (j < pts.length - 1 && pts[j + 1][0] <= t) j++;
    if (pts[j] && Math.abs(pts[j][0] - t) < 0.04) tr[i] = pts[j][1];
  }
  D.cleanTrack(tr);
  return { hop: hop, track: tr, stats: score(tr, hop, fixed) };
}

/* ---------- takes list ---------- */
async function loadTakes() {
  let all = null;
  try { all = await DB.all('takes'); } catch (e) {}
  S.takes = (all || []).map(meta);
  S.takesErr = !all;
  renderTakes();
  if (all) {
    await finishTakes(all.filter(t => t.blob && !(t.track && t.track.length)).map(t => t.id));
    await freshTakes(all.filter(old).map(t => t.id));
  }
}
// Until 25 Dec 2026 a take was scored against the nearest piano note, not the note that was meant. Count those once more, one by one.
function old(t) { return !!(t.track && t.track.length && t.stats && t.stats.v !== EZ.V && !t.kar); }
async function freshTakes(ids) {
  let n = 0;
  for (const id of ids) {
    await new Promise(r => setTimeout(r, 60));
    if (S.rec) return;                          // the rest next time
    try {
      let t = await DB.get('takes', id);
      if (!t || !old(t)) continue;
      const s = score(decTrack(t.track), t.hop || 0.01, t.target != null);
      t = await DB.get('takes', id);            // renamed or deleted meanwhile?
      const m = S.takes.find(x => x.id === id);
      if (!t || !m) continue;
      t.stats = s;
      await DB.put('takes', t);
      m.stats = s; n++;
    } catch (e) {}
  }
  if (n) renderTakes();
}
// The app was closed while recording or before the notes were worked out: do it now.
async function finishTakes(ids) {
  for (const id of ids) {
    let ana = null, t = null;
    try { t = await DB.get('takes', id); if (t) ana = await analyzeBlob(t.blob, null, t.target != null); } catch (e) {}
    try { t = await DB.get('takes', id); } catch (e) { t = null; }   // renamed or deleted meanwhile?
    const m = S.takes.find(x => x.id === id);
    if (!t || !m) continue;
    if (ana) {
      t.hop = ana.hop; t.track = encTrack(ana.track); t.stats = ana.stats;
      if (ana.dur) t.dur = ana.dur;
      try { await DB.put('takes', t); } catch (e) {}
    }
    Object.assign(m, meta(t), { wait: false });
    renderTakes();
    if (ana && S.view === 'detail' && S.cur && S.cur.id === id && $('#dAudio').paused) openTake(id);
  }
}
function renderTakes() {
  const el = $('#takeList');
  $('#tTakesLbl').textContent = S.takes.length ? 'Kayıtlar (' + S.takes.length + ')' : 'Kayıtlar';
  $('#safNote').hidden = !(IOS && !HOME && S.takes.length);
  if (S.takesErr && !S.takes.length) { el.innerHTML = '<p class="empty">Kayıtlar şu an okunamadı. Uygulamayı kapatıp yeniden aç.</p>'; return; }
  if (!S.takes.length) {
    el.innerHTML = '<p class="empty">Henüz kayıt yok. <b>Söyle</b> sekmesinde Kaydet’e bas ya da telefonundaki bir ses kaydını <b>Kayıt dinlet</b> ile aç.</p>';
    return;
  }
  const sorted = S.takes.slice().sort((a, b) => b.created - a.created);
  let html = '', last = '';
  for (const t of sorted) {
    const k = dayKey(t.created), s = t.stats;
    if (k !== last) { html += '<h2 class="day">' + esc(dayLabel(t.created)) + '</h2>'; last = k; }
    html += '<button class="take" data-id="' + esc(t.id) + '"><span class="t1"><b>' + esc(t.title) + '</b><span>' + fmtClock(t.created) + ' · ' + fmtDur(t.dur) + '</span></span><span class="t2">' +
      (KAR_ON && t.kar && t.kar.n ? '<span class="tag big">' + t.kar.ok + '/' + t.kar.n + ' doğru nota</span>' : '') +
      (s ? '<span class="tag' + (KAR_ON && t.kar ? '' : ' big') + '">' + ten(s.acc) + '/10 tam yerinde</span>' : '<span class="tag">' + (t.wait ? 'notalar çıkarılıyor…' : 'nota bulunamadı') + '</span>') +
      (t.part ? '<span class="tag">yarım kalmış</span>' : '') + (t.src === 'file' ? '<span class="tag">dosyadan</span>' : '') + (KAR_ON && t.src === 'kar' ? '<span class="tag">karaoke</span>' : '') + (t.mix ? '<span class="tag">altyapılı</span>' : '') + '</span></button>';
  }
  el.innerHTML = html;
}
async function analyzeFile(file) {
  if (!file) return;
  toast('Kayıt açılıyor…', 0);
  try {
    const old = await sameTake(file);
    if (old) { $('#toast').hidden = true; await openAndPlay(old.id); return; }
    const a = await analyzeBlob(file, p => { $('#toastMsg').textContent = 'Notalar çıkarılıyor ' + pct(p); });
    const lm = file.lastModified;
    const t = {
      id: 't' + Date.now(), created: lm && lm < Date.now() && lm > 1.5e12 ? lm : Date.now(), title: cleanName(file.name),
      dur: a.dur, mime: file.type || 'audio/mp4', size: file.size, src: 'file', hop: a.hop, track: encTrack(a.track), stats: a.stats,
      blob: new Blob([file], { type: file.type || 'audio/mp4' })
    };
    $('#toast').hidden = true;
    try {
      await DB.put('takes', t);
      persist();
      S.takes.push(meta(t));
      renderTakes();
    } catch (e) { toast('Kayıt listeye eklenemedi, telefonda yer az olabilir. Yine de açıyorum.', 6000); }
    await openAndPlay(t.id, t);
  } catch (e) {
    toast('Bu dosya çözülemedi. m4a, mp3 ya da wav dene.', 6000);
  }
}
async function openAndPlay(id, t) {
  await openTake(id, t);
  if (S.view !== 'detail' || !S.cur || S.cur.id !== id) return;
  const k = $('#vDetail .dstage').getBoundingClientRect(), over = k.bottom + window.scrollY - (window.innerHeight - $('.tabs').offsetHeight);   // note, roll and ▶ in view
  if (over > 0) window.scrollTo({ top: Math.min(over, k.top + window.scrollY) });
  dStart(true);
}
async function sameTake(file) {   // the same file picked again: open the take that is already there
  try {
    const like = (await DB.all('takes')).filter(t => t.src === 'file' && t.blob && t.size === file.size && t.track && t.track.length);
    if (!like.length) return null;
    const a = new Uint8Array(await file.arrayBuffer());
    for (const t of like) {
      const b = new Uint8Array(await t.blob.arrayBuffer());
      if (a.length === b.length && a.every((v, i) => v === b[i])) return t;
    }
  } catch (e) {}
  return null;
}

/* ---------- take detail ---------- */
function showView(v) {
  if (v === 'kar' && !KAR_ON) v = 'sing';
  if (S.rec && v !== 'sing') { toast('Önce kaydı durdur.'); return; }
  if (C.on) cBreak(QUIT);
  if (K.playing && v !== 'kar') kFinish(true);
  S.view = v;
  $('#vCalis').hidden = v !== 'calis';
  $('#vSing').hidden = v !== 'sing';
  $('#vKar').hidden = v !== 'kar';
  $('#vTakes').hidden = v !== 'takes';
  $('#vDetail').hidden = v !== 'detail';
  $('#tCalis').classList.toggle('on', v === 'calis');
  $('#tSing').classList.toggle('on', v === 'sing');
  $('#tKar').classList.toggle('on', v === 'kar');
  $('#tTakes').classList.toggle('on', v === 'takes' || v === 'detail');
  if (v !== 'sing') { if (S.stream && !K.playing) stopMic(); bkPause(); }
  if (v !== 'detail') { $('#dAudio').pause(); vReset(); }
  if (v === 'sing' || v === 'kar') LS.set('view', v);
  if (v === 'calis') cHome();
  if (v === 'kar' && K.arr && !$('#kPlay').hidden) kDraw(K.idleT);
  window.scrollTo(0, 0);
}
async function openTake(id, t) {
  if (!t) try { t = await DB.get('takes', id); } catch (e) {}
  if (!t) { toast('Kayıt bulunamadı.'); return; }
  S.cur = t;
  S.dHop = t.hop || 0.01;
  S.dTrack = EZ.settle(decTrack(t.track), S.dHop);
  S.dEz = EZ.find(S.dTrack, S.dHop, t.target != null);
  yOther(t.id, S.dEz, S.dHop);
  if (old(t)) t.stats = EZ.statsOf(S.dEz, S.dTrack, S.dHop);
  S.dShow = S.dTrack.map(v => v - S.dEz.o);     // drawn on his own tuning, so that the lines of the grid are his notes
  S.dCol = new Array(S.dTrack.length).fill(null);
  for (const g of S.dEz.notes) {
    const cc = Math.abs(g.dev) <= EZ.TOL ? COL.ok : g.dev < 0 ? COL.lo : COL.hi;
    for (let i = Math.round(g.t0 / S.dHop); i < Math.min(S.dCol.length, Math.round(g.t1 / S.dHop)); i++) S.dCol[i] = cc;
  }
  S.dGuide = KAR_ON && t.kar && t.kar.notes ? t.kar.notes.map(n => ({ t0: n.t0 + t.kar.off, t1: n.t1 + t.kar.off, m: n.m, r: n.r })) : S.dEz.notes.filter(n => n.t1 - n.t0 >= 0.12);
  showView('detail');
  $('#dTitle').value = t.title;
  const dk = $('#dKar');
  if (KAR_ON && t.kar && t.kar.n) { dk.hidden = false; dk.textContent = 'Karaoke: ' + t.kar.n + ' notanın ' + ek(t.kar.ok) + ' doğru, ' + ek(t.kar.tam) + ' tam yerinde' + (t.kar.range ? ' · ' + t.kar.range : ''); }
  else dk.hidden = true;
  $('#dMeta').textContent = (t.part ? 'Yarım kalmış kayıt · ' : '') + dayLabel(t.created) + ' · ' + fmtClock(t.created) + ' · ' + fmtDur(t.dur) + (t.backing && t.backing.name ? ' · ' + t.backing.name : '') + (t.src === 'file' ? ' · dosyadan' : '') + (KAR_ON && t.src === 'kar' ? ' · karaoke' : '');
  const s = t.stats;
  $('#kAcc').textContent = s ? pct(s.acc) : '—';
  $('#kAvg').textContent = s ? Math.round(s.avg) : '—';
  $('#kRange').innerHTML = s ? esc(D.nameOf(s.lo)) + '–<wbr>' + esc(D.nameOf(s.hi)) : '—';
  const a = $('#dAudio');
  for (const u of [S.dUrl, S.dWav]) if (u && u !== 'wait') URL.revokeObjectURL(u);
  S.dUrl = URL.createObjectURL(t.blob);
  S.dWav = S.dJump = S.dAt = null;
  vReset();
  a.src = S.dUrl;
  a.load();
  renderSum(t);
  renderThirds(s);
  renderNotes(s);
  dRange();
  drawDetail();
  vOpen();
}
function dRange() {
  const s = S.cur && S.cur.stats;
  let lo = s ? s.lo - 2 : 48, hi = s ? s.hi + 2 : 62;
  if (KAR_ON && S.cur.kar && S.dGuide && S.dGuide.length) { for (const n of S.dGuide) { lo = Math.min(lo, n.m - 1.5); hi = Math.max(hi, n.m + 1.5); } }
  if (hi - lo < 12) { const c = (hi + lo) / 2; lo = c - 6; hi = c + 6; }
  S.dLo = lo - 0.5; S.dHi = hi + 0.5;
}
function dCur() { const t = S.dAt != null ? S.dAt : $('#dAudio').currentTime || 0; return S.dClip ? clipAt(t) : t; }
function dStart(auto) {
  const a = $('#dAudio');
  audioMode(true);
  dLoud();
  if (a.error) dAgain();
  const p = a.play();
  if (p && p.catch) p.catch(e => { if (!e || !/NotSupported|Abort/.test(e.name)) toast(auto ? 'Hazır. Dinlemek için ▶’e bas.' : 'Oynatılamadı.', 4000); });     // a sound that did not open is handled below
}
// Puts a sound into the player and goes to second t. A file that is still opening is not asked to jump: WebKit can then stay silent
// at that second for good. The jump waits in S.dAt until the file is open.
function dLoad(url, t) {
  const a = $('#dAudio'), open = a.src === url && a.readyState > 0;
  if (a.src !== url) { a.src = url; a.load(); }
  S.dAt = open ? null : t;
  if (open) a.currentTime = t;
}
function dOpen() { const t = S.dAt; S.dAt = null; if (t > 0) $('#dAudio').currentTime = t; }
let dTried = '';
function dAgain() { const a = $('#dAudio'); S.dAt = S.dAt != null ? S.dAt : a.currentTime || 0; a.load(); }
function dFail() {     // WebKit now and then fails to open a sound that is there: the same one is tried once more
  const a = $('#dAudio'), src = a.src, go = !a.paused;
  if (S.view !== 'detail' || !src.startsWith('blob:')) return;
  if (dTried === src) { if (go) { a.pause(); toast('Oynatılamadı.', 4000); } return; }
  dTried = src;
  setTimeout(() => { if (a.src !== src || S.view !== 'detail') return; dAgain(); if (go) a.play().catch(() => {}); }, 250);
}
const SILENT = 'data:audio/wav;base64,UklGRrQBAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YZABAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA';
let dTurn = 0;
function dLoud() { dTurn++; $('#dAudio').muted = false; }     // real playing begins: a silent start that is still on its way must not stop it
function unlockD() {   // a play() inside the tap lets the recording start by itself after the analysis (iOS)
  const a = $('#dAudio'), my = ++dTurn;
  if (!a.paused) return;
  try {
    if (!a.getAttribute('src')) a.src = SILENT;
    a.muted = true;
    const p = a.play(), done = () => { if (my !== dTurn) return; a.pause(); a.muted = false; };
    if (p && p.then) p.then(done, () => { if (my === dTurn) a.muted = false; }); else done();
  } catch (e) { a.muted = false; }
}
function dLen() { return S.dTrack ? S.dTrack.length * S.dHop : 0; }
function dDur() { const a = $('#dAudio'), n = dLen(); return S.dClip || S.dV !== 'sen' ? n : isFinite(a.duration) && a.duration > 0 && a.duration > n - 1 ? a.duration : n; }
// A recording is written in one-second pieces, and WebKit can take the first piece for the whole: the clock then says 0:01
// and a jump to a later place lands in the wrong spot. When the length does not fit, jumps use the decoded sound instead.
async function dWhole() {
  const a = $('#dAudio'), t = S.cur, n = dLen();
  if (!t || S.view !== 'detail' || S.dWav || S.dClip || S.dV !== 'sen' || n > 600 || (isFinite(a.duration) && a.duration > n - 1)) return;
  S.dWav = 'wait';
  let url = '';
  try { const m = await decodeMono(t.blob, 32000); url = URL.createObjectURL(wavBlob(m.x, m.sr)); } catch (e) {}
  if (S.cur !== t || S.dWav !== 'wait') { if (url) URL.revokeObjectURL(url); return; }
  S.dWav = url;
  if (url && S.dJump) dGo(S.dJump[0], S.dJump[1]);   // the tap came before the sound was ready
}
function dGo(t, play) {
  const a = $('#dAudio');
  if (S.dClip || S.dV !== 'sen') { vPlay(S.dV, t, play); return; }
  if (!S.dWav || S.dWav === 'wait') S.dJump = [t, play];
  dLoad(S.dWav && S.dWav !== 'wait' ? S.dWav : S.dUrl, t);
  if (play) { audioMode(true); a.play().catch(() => {}); if (!dRaf) dRaf = requestAnimationFrame(dLoop); }
}
function trackAt(t) {
  const tr = vNow() ? S.dFix : S.dShow, i = Math.round(t / S.dHop);
  for (let k = 0; k <= 4; k++) {
    if (i - k >= 0 && i - k < tr.length && !isNaN(tr[i - k])) return tr[i - k];
    if (i + k < tr.length && !isNaN(tr[i + k])) return tr[i + k];
  }
  return null;
}
function drawDetail() {
  if (!S.cur || S.view !== 'detail') return;
  const fix = vNow(), tr = fix ? S.dFix : S.dShow, hop = S.dHop, cur = dCur(), dur = dDur(), lo = S.dLo, hi = S.dHi, tg = S.cur.target != null ? S.cur.target : null;
  const c = cvx($('#dRoll'));
  if (c) {
    const W = 10, t0 = Math.max(0, Math.min(cur - W * 0.3, Math.max(0, dur - W)));
    const Y = paintGrid(c, lo, hi, tg);
    if (S.dGuide) {
      const hh = Math.max(8 * c.dpr, (c.h / (hi - lo)) * 0.6);
      for (const n of S.dGuide) {
        if (n.t1 < t0 || n.t0 > t0 + W) continue;
        const xa = ((n.t0 - t0) / W) * c.w + c.dpr, xb = Math.max(xa + 3 * c.dpr, ((n.t1 - t0) / W) * c.w - c.dpr);
        kRR(c.g, xa, Y(n.m) - hh / 2, xb - xa, hh, Math.min(hh / 2, 6 * c.dpr));
        c.g.fillStyle = 'rgba(255,255,255,.16)'; c.g.fill();
        c.g.lineWidth = 1.5 * c.dpr; c.g.strokeStyle = 'rgba(255,255,255,.55)'; c.g.stroke();
      }
    }
    const i0 = Math.max(0, Math.floor(t0 / hop)), i1 = Math.min(tr.length, Math.ceil((t0 + W) / hop));
    const line = (v, col) => {
      const pts = [], cols = [];
      for (let i = i0; i < i1; i++) { pts.push([((i * hop - t0) / W) * c.w, isNaN(v[i]) ? null : Y(v[i]), v[i]]); cols.push(typeof col === 'string' ? col : col[i]); }
      paintTrail(c, pts, tg, 15, cols);
    };
    if (fix) { line(S.dShow, 'rgba(233,238,247,.38)'); line(tr, COL.ok); } else line(tr, S.dCol);
    const x = ((cur - t0) / W) * c.w;
    c.g.fillStyle = '#fff';
    c.g.fillRect(x - c.dpr, 0, 2 * c.dpr, c.h);
    paintLabels(c, lo, hi, tg);
  }
  const o = cvx($('#dOver'));
  if (o) {
    o.g.fillStyle = '#0c1526';
    o.g.fillRect(0, 0, o.w, o.h);
    const n = tr.length, Yo = m => o.h - 4 * o.dpr - ((m - lo) / (hi - lo)) * (o.h - 18 * o.dpr), per = Math.max(1, n / o.w);
    for (let x = 0; x < o.w; x += Math.max(1, Math.round(o.dpr))) {
      const a = Math.floor(x * per), b = Math.min(n, Math.floor((x + 1) * per) + 1), v = [];
      for (let i = a; i < b; i++) if (!isNaN(tr[i])) v.push(tr[i]);
      if (!v.length) continue;
      const m = median(v), cc = fix ? COL.ok : S.dCol[Math.min(n - 1, Math.round((a + b) / 2))];
      o.g.fillStyle = cc || 'rgba(233,238,247,.5)';
      o.g.fillRect(x, Yo(m) - o.dpr, Math.max(1, Math.round(o.dpr)), 3 * o.dpr);
    }
    for (const q of S.dMom || []) {
      o.g.fillStyle = COL[MOM[q.kind][1]];
      o.g.beginPath(); o.g.arc(dur ? ((q.t + q.t1) / 2 / dur) * o.w : 0, 7 * o.dpr, 4 * o.dpr, 0, 7); o.g.fill();
    }
    const px = dur ? (cur / dur) * o.w : 0;
    o.g.fillStyle = '#fff';
    o.g.fillRect(px - o.dpr, 0, 2 * o.dpr, o.h);
  }
  const m = trackAt(cur), el = $('#dNote');
  if (m != null) {
    const aim = S.dEz.n[Math.round(cur / S.dHop)] || Math.round(m), p = D.parts(aim), cc = (m - aim) * 100, ok = fix || Math.abs(cc) <= EZ.TOL;
    el.classList.remove('off');
    $('#dName').textContent = p.name; $('#dOct').textContent = p.oct;
    $('#dCents').textContent = ok ? 'Tam ✓' : cc < 0 ? 'Biraz alçak' : 'Biraz yüksek';
    $('#dCents').style.color = ok ? COL.ok : cc < 0 ? COL.lo : COL.hi;
  } else { el.classList.add('off'); $('#dCents').textContent = ''; }
  $('#dTime').textContent = fmtDur(cur) + ' / ' + fmtDur(dur);
}
$('#dRoll')._draw = drawDetail;
$('#dOver')._draw = drawDetail;
let dRaf = 0;
function dLoop() { if (S.dStop && dCur() >= S.dStop) { S.dStop = 0; $('#dAudio').pause(); } vTold(); drawDetail(); dRaf = $('#dAudio').paused ? 0 : requestAnimationFrame(dLoop); }
// The result in plain words: how many notes were right, what stood out, which places to hear again and what to practise.
const MOM = { lo: ['Burada sesin düşük kaldı', 'lo'], hi: ['Burada biraz yükseğe kaçtın', 'hi'], mid: ['Burada ses iki nota arasında kaldı', 'hi'], drop: ['Uzun sesin sonu düştü', 'lo'], ok: ['Burası tertemiz', 'ok'] };
const HABIT = {
  up: 'Yukarı çıkarken notaya tam yetişemiyorsun.', down: 'Aşağı inerken notanın biraz üstünde kalıyorsun.',
  hiLow: 'Tiz notalarda biraz alttan kalıyorsun.', hiHigh: 'Tiz notalarda biraz yukarı kaçıyorsun.',
  loHigh: 'Kalın notalarda biraz yukarıda kalıyorsun.', loLow: 'Kalın notalarda biraz alta düşüyorsun.'
};
function tellTake(s, m) {
  const a = s.thirds[0], b = s.thirds[2], mean = s.root == null ? s.notes.reduce((x, n) => x + n.dev * n.n, 0) / s.n : 0, hab = EZ.habits(S.dEz)[0], gain = a && b ? b.acc - a.acc : 0;
  const first = gain >= 0.15 ? 'Başta dağınıktı, söyledikçe açıldın.' : gain <= -0.15 ? 'İyi başladın, sona doğru yoruldun.' : s.acc >= 0.5 ? 'Baştan sona dengeli söyledin.' : 'Başı da sonu da aynı düzeyde.';
  const sag = m.drops >= 3 || (m.drops > 1 && m.drops >= m.longs * 0.2);
  const more = sag ? 'Uzun seslerin sonu düşüyor.' : mean <= -10 ? 'Genelde biraz alttan söylüyorsun.' : mean >= 10 ? 'Genelde biraz yüksekten söylüyorsun.' : hab ? HABIT[hab.k] : '';
  const go = sag ? ['uzun', 'Sonları toparla', 'Uzun ses · 1 dakika'] : gain >= 0.15 ? ['hepsi', 'Önce ısın, sonra söyle', 'Bütün çalışma · 5 dakika'] : gain <= -0.15 ? ['nefes', 'Nefesini uzat', 'Nefes · 1 dakika'] : ['mer', 'Notalara daha temiz bas', 'Merdiven · 3 dakika'];
  return { t: first + (more ? ' ' + more : ''), go: go };
}
function renderSum(t) {
  const s = t.stats, el = $('#dSum'), mo = $('#dMom');
  S.dMom = []; S.dStop = 0; S.dNow = -1;
  if (!s) { el.innerHTML = '<p class="dsay">Bu kayıtta nota bulunamadı.</p>'; mo.innerHTML = ''; return; }
  const m = EZ.moments(S.dEz, 3), w = tellTake(s, m), n = ten(s.acc), key = x => String(x.title || '').trim().toLocaleLowerCase('tr');
  const old = key(t) === 'kayıt' ? null : S.takes.filter(x => x.id !== t.id && x.stats && x.created < t.created && key(x) === key(t)).sort((x, y) => y.created - x.created)[0];
  let dots = '';
  for (let i = 0; i < 10; i++) dots += '<i class="' + (i < n ? 'on' : '') + '"></i>';
  el.innerHTML = '<h2>' + tenTxt(s.acc) + '</h2><div class="ddots" aria-hidden="true">' + dots + '</div><p class="dsay">' + esc(w.t) + (old ? ' Bu şarkıda geçen sefer ' + (ten(old.stats.acc) === n ? 'de ' + n + ' idi.' : ten(old.stats.acc) + ' idi.') : '') + '</p>';
  S.dMom = m.bad.concat(m.good ? [m.good] : []).sort((x, y) => x.t - y.t);
  S.dGo = w.go.concat('Çalış');
  renderMoms();
}
const momTxt = q => yRight(S.cur.id, q) ? 'Burayı düzelttin' : MOM[q.kind][0];
function renderMoms() {
  const go = g => '<button class="mom go" data-go="' + g[0] + '"><span class="cname"><b>' + g[1] + '</b><span>' + g[2] + '</span></span><span class="gox">' + g[3] + '</span></button>';
  const bad = S.dMom.filter(q => q.kind !== 'ok').length, left = yLeft().length;
  $('#dMom').innerHTML = (S.dMom.length ? '<h2>Buraları dinle</h2>' + S.dMom.map((q, i) => '<button class="mom" data-i="' + i + '"><span class="cplayi ' + (yRight(S.cur.id, q) ? 'ok' : MOM[q.kind][1]) + '" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg></span><b>' + fmtDur(q.t) + '</b><span class="momt">' + momTxt(q) + '</span></button>').join('') : '') +
    (!bad || !vCan(S.cur) ? '' : left ? go(['yer', 'Kaçan ' + ['', '', 'iki ', 'üç '][left] + 'yeri düzelt', 'Kendi sesinden dinle, sen söyle', 'Başla']) : go(['soyle', 'Kaçan yer kalmadı', 'Şimdi baştan bir daha söyle', 'Söyle'])) + go(S.dGo);
}
function renderThirds(s) {
  const el = $('#dThirds'), lab = ['Başı', 'Ortası', 'Sonu'];
  if (!s) { el.innerHTML = '<p>Bu kayıtta nota bulunamadı.</p>'; return; }
  el.innerHTML = s.thirds.map((q, i) => '<div class="trow"><span>' + lab[i] + '</span><span class="tbar">' + (q ? '<i style="width:' + Math.round(q.acc * 100) + '%"></i>' : '') + '</span><b>' + (q ? pct(q.acc) + ' · ' + Math.round(q.avg) + ' sent' : '—') + '</b></div>').join('');
}
function renderNotes(s) {
  const el = $('#dNotes');
  if (!s) { el.innerHTML = ''; return; }
  const rows = s.notes.filter(n => n.dur >= 0.25).sort((a, b) => b.m - a.m);
  el.innerHTML = rows.map(n => {
    const d = Math.max(-50, Math.min(50, n.dev)), col = Math.abs(n.dev) <= EZ.TOL ? 'var(--ok)' : n.dev < 0 ? 'var(--lo)' : 'var(--hi)';
    const left = d < 0 ? 50 + d : 50, width = Math.abs(d);
    return '<div class="nrow"><span>' + esc(D.nameOf(n.m)) + '</span><span class="nbar"><span class="band"></span><i style="left:' + left + '%;width:' + Math.max(1, width) + '%;background:' + col + '"></i><span class="mid"></span></span><span class="v">' + sgn(n.dev) + ' · ' + Math.max(1, Math.round(n.dur)) + ' sn</span><button class="jump" data-t="' + n.worstT.toFixed(2) + '" aria-label="' + esc(D.nameOf(n.m)) + ' en çok kaçan yeri dinle">' + fmtDur(n.worstT) + '</button></div>';
  }).join('');
}
function seekTo(t, play, stop) {
  S.dStop = stop || 0;
  S.dRow = null;
  momNow(-1);
  dGo(Math.max(0, Math.min(dDur(), t)), play);
  drawDetail();
}
async function shareBlob(blob, t) {
  const type = (t.mime || blob.type || 'audio/mp4').split(';')[0];
  const ext = /mp4|m4a|aac/.test(type) ? 'm4a' : /webm/.test(type) ? 'webm' : /ogg/.test(type) ? 'ogg' : /mpeg|mp3/.test(type) ? 'mp3' : /wav/.test(type) ? 'wav' : 'm4a';
  const base = (t.title === 'Kayıt' ? fmtClock(t.created).replace(':', '.') + ' Kayıt' : t.title).replace(/[\\/:*?"<>|]+/g, ' ').trim();
  const ko = KAR_ON && t.kar && typeof t.kar.off === 'number' ? ' karaoke ' + (t.kar.off >= 0 ? '+' : '-') + Math.abs(t.kar.off).toFixed(2) : '';   // video time = recording time - off
  const name = dayKey(t.created) + ' ' + base + ko + '.' + ext;
  const file = new File([blob], name, { type: type });
  if (navigator.canShare && navigator.share) {
    try { if (navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: base }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 5000);
}

/*DINLE*/

/*KAR*/

/*CALIS*/

/*SENDE*/

/* ---------- events ---------- */
$('#micBig').onclick = () => startMic();
$('#micState').onclick = () => { if (S.rec) return; if (S.stream) stopMic(); else startMic(); };
$('#recBtn').onclick = () => { if (S.rec) stopRec(); else startRec(); };
$('#chips').onclick = e => { const b = e.target.closest('.chip'); if (!b) return; const n = +b.dataset.n; setTarget(n === S.target ? null : n, n !== S.target); };
$('#tgtClear').onclick = () => setTarget(null);
$('#tgtPlay').onclick = () => { if (S.target != null) tone(S.target); };
$('#tgtVoice').onclick = () => {
  if (S.curM != null && performance.now() - S.lastVoice < 1500) { setTarget(Math.round(S.curM), false); renderChips(); toast('Hedef: ' + D.nameOf(S.curM)); }
  else toast(S.stream ? 'Önce bir nota söyle, sonra dokun.' : 'Önce mikrofonu aç ve bir nota söyle.');
};
$('#segFile').onclick = () => seg('file');
$('#segYt').onclick = () => { seg('yt'); setTimeout(() => $('#ytUrl').focus(), 50); };
$('#fileIn').onchange = async e => {
  const f = e.target.files && e.target.files[0];
  e.target.value = '';
  if (!f) return;
  const rec = { id: 'b' + Date.now(), kind: 'file', name: cleanName(f.name), type: f.type, blob: new Blob([f], { type: f.type }), used: Date.now() };
  try { await DB.put('backings', rec); } catch (err) { toast('Dosya kaydedilemedi, yine de çalıyorum.'); }
  loadFileBacking(rec);
};
$('#ytBox').onsubmit = e => {
  e.preventDefault();
  const id = parseYt($('#ytUrl').value);
  if (!id) { toast('Bu bir YouTube linkine benzemiyor.'); return; }
  $('#ytUrl').value = '';
  $('#ytUrl').blur();
  loadYt(id);
};
$('#bkPlay').onclick = () => { if (bkPlaying()) bkPause(); else bkPlay(); setTimeout(bkTick, 100); };
$('#bkClose').onclick = closeBacking;
$('#bkSeek').addEventListener('input', () => { seeking = true; });
$('#bkSeek').addEventListener('change', () => {
  const [, d] = bkTimes(), t = (+$('#bkSeek').value / 1000) * d;
  if (S.bk.kind === 'file') V().currentTime = t; else if (S.yt && S.yt.seekTo) S.yt.seekTo(t, true);
  seeking = false;
});
$('#bkVol').addEventListener('input', e => { const v = +e.target.value; if (S.bkGain) S.bkGain.gain.value = v; else V().volume = v; LS.set('vol', v); });
$('#optSync').onchange = e => LS.set('sync', e.target.checked);
$('#optMix').onchange = e => LS.set('mix', e.target.checked);
$('#bkList').onclick = async e => {
  const del = e.target.closest('[data-del]');
  if (del) {
    const id = del.dataset.del;
    if (!(await ask('Bu altyapı listeden silinsin mi?'))) return;
    if (id === S.bk.id) closeBacking();
    try { await DB.del('backings', id); } catch (err) {}
    renderBk();
    return;
  }
  const b = e.target.closest('.pick');
  if (b) useBacking(b.dataset.id);
};
$('#tCalis').onclick = () => showView('calis');
$('#tSing').onclick = () => showView('sing');
$('#tKar').onclick = () => showView('kar');
$('#tTakes').onclick = () => showView('takes');
$('#takeList').onclick = e => { const b = e.target.closest('.take'); if (b) openTake(b.dataset.id); };
$('#anaIn').onchange = e => { const f = e.target.files && e.target.files[0]; e.target.value = ''; analyzeFile(f); };
$('#anaBtn').addEventListener('click', unlockD);
$('#lsBig').onclick = () => { unlockD(); $('#anaIn').click(); };
$('#dBack').onclick = () => showView('takes');
$('#dTitle').addEventListener('change', async e => {
  if (!S.cur) return;
  const v = e.target.value.trim() || 'Kayıt';
  S.cur.title = v;
  try { await DB.put('takes', S.cur); } catch (err) {}
  const m = S.takes.find(x => x.id === S.cur.id);
  if (m) m.title = v;
  renderTakes();
});
$('#dTitle').addEventListener('keydown', e => { if (e.key === 'Enter') e.target.blur(); });
$('#dPlay').onclick = () => { const a = $('#dAudio'), c = S.dClip; S.dStop = 0; S.dJump = S.dRow = null; momNow(-1); if (!a.paused) a.pause(); else if (c) vPlay(S.dV, c.t0, true); else dStart(false); };
$('#dVer').onclick = e => { const b = e.target.closest('button'); if (b) vPick(b.dataset.v); };
$('#dAudio').addEventListener('play', () => { $('#dPlay').textContent = '❚❚'; if (!dRaf) dRaf = requestAnimationFrame(dLoop); });
$('#dAudio').addEventListener('pause', () => {
  if (!$('#dAudio').paused) return;             // the word came late: something else is playing by now
  $('#dPlay').textContent = '▶'; if (S.dRow == null) momNow(-1); audioMode(false); drawDetail();
});
$('#dAudio').addEventListener('loadedmetadata', () => { dOpen(); drawDetail(); dWhole(); });
$('#dAudio').addEventListener('seeked', drawDetail);
$('#dAudio').addEventListener('error', dFail);
function overSeek(e) {
  const r = e.currentTarget.getBoundingClientRect();
  seekTo(((e.clientX - r.left) / r.width) * dDur(), false);
}
$('#dOver').addEventListener('pointerdown', e => { e.currentTarget.setPointerCapture(e.pointerId); overSeek(e); });
$('#dOver').addEventListener('pointermove', e => { if (e.buttons) overSeek(e); });
$('#dRoll').addEventListener('pointerdown', e => {
  const r = e.currentTarget.getBoundingClientRect(), W = 10, cur = dCur(), dur = dDur();
  const t0 = Math.max(0, Math.min(cur - W * 0.3, Math.max(0, dur - W)));
  seekTo(t0 + ((e.clientX - r.left) / r.width) * W, false);
});
$('#dMom').onclick = e => {
  const b = e.target.closest('.mom');
  if (!b) return;
  if (b.dataset.go === 'yer') { yStart(); return; }
  if (b.dataset.go === 'soyle') { showView('sing'); startMic(); return; }
  if (b.dataset.go) { const k = b.dataset.go; showView('calis'); cStart(k === 'hepsi' ? ['nefes', 'mer', 'uzun'] : [k]); return; }
  const i = +b.dataset.i, q = S.dMom[i];
  if (!q) return;
  if (S.dNow === i) { S.dRow = null; $('#dAudio').pause(); momNow(-1); return; }
  vPair(i);
};
function momNow(i, say, right) {      // the row that is being played shows it, a second tap stops it
  S.dNow = i;
  document.querySelectorAll('#dMom .mom[data-i]').forEach((b, k) => { const w = b.querySelector('.momt'), x = k === i && say || momTxt(S.dMom[k]); if (w.textContent !== x) w.textContent = x; b.classList.toggle('on', k === i); b.classList.toggle('right', k === i && !!right); b.querySelector('path').setAttribute('d', k === i ? 'M7 5h4v14H7zM13 5h4v14h-4z' : 'M8 5v14l11-7z'); });
}
$('#dNotes').onclick = e => { const b = e.target.closest('.jump'); if (b) seekTo(Math.max(0, +b.dataset.t - 1), true); };
$('#dShare').onclick = () => {        // what he is listening to is what goes out
  const v = S.cur && S.dVU[S.dV];
  if (v) shareBlob(v.blob, Object.assign({}, S.cur, { mime: 'audio/wav', title: S.cur.title + (S.dV === 'stud' ? ' (stüdyo)' : ' (doğrusu)') })); else if (S.cur) shareBlob(S.cur.blob, S.cur);
};
$('#dDel').onclick = async () => {
  if (!S.cur) return;
  if (!(await ask('“' + S.cur.title + '” kalıcı olarak silinsin mi?'))) return;
  $('#dAudio').pause();
  try { await DB.del('takes', S.cur.id); } catch (e) {}
  S.takes = S.takes.filter(x => x.id !== S.cur.id);
  S.cur = null;
  renderTakes();
  showView('takes');
  toast('Silindi.');
};

$('#cGo2').onclick = () => cStart(['nefes', 'mer', 'uzun']);
$('#cRows').onclick = e => { const b = e.target.closest('.crow'); if (b) cStart([b.dataset.k]); };
$('#cX').onclick = () => cBreak(QUIT);

/* ---------- start ---------- */
for (const id of ['#roll', '#dRoll', '#dOver', '#kRoll', '#cRoll', '#cMer']) RO.observe($(id));
$('#cMer')._draw = cHero;
renderSongs();
$('#optSync').checked = LS.get('sync', true);
$('#optMix').checked = LS.get('mix', false);
$('#bkVol').value = LS.get('vol', 0.8);
renderChips();
setTarget(S.target, false);
setMic('off');
loadTakes();
renderBk().then(() => { const id = LS.get('lastBk', null); if (id) useBacking(id, true); });
if (!window.isSecureContext || !(navigator.mediaDevices && navigator.mediaDevices.getUserMedia)) noMic('Bu görünüm mikrofonu açamıyor. Uygulamayı iPhone’da Safari ile aç.');
if (KAR_ON) {
  if (LS.get('view', 'sing') === 'kar') showView('kar');
  kLoadUsers().then(kCheckHash);
} else {
  $('#tKar').style.display = 'none';
  $('.tabs').style.gridTemplateColumns = '1fr 1fr 1fr';
  const karLink = () => { if (!/[#&?]k=/.test(location.hash)) return; try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {} showView('sing'); toast('Karaoke şimdilik kapalı. Kaydını Söyle sekmesinden alabilirsin.', 5000); };
  window.addEventListener('hashchange', karLink);
  karLink();
}
// Opens on today's practice until it is done, then on Söyle. A link can ask for a view: #calis, #soyle, #kayitlar.
function hashView() { const h = location.hash; return /^#calis/.test(h) ? 'calis' : /^#kayit/.test(h) ? 'takes' : /^#soyle/.test(h) ? 'sing' : null; }
window.addEventListener('hashchange', () => { cBack(); const v = hashView(); if (v && !S.rec) showView(v); });
cBack();
showView(hashView() || (LS.get('calisGun', '') === cDay() ? 'sing' : 'calis'));
const cShow = () => { $('#cEv').classList.remove('bekle'); if (!C.on) cHome(); };
cLoad().then(cShow);
setTimeout(cShow, 1500);     // the screen must not wait for a store that does not answer
}
