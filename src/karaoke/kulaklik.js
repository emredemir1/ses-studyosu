const $ = s => document.querySelector(s), D = window.DSP;
const R = { v: 1, mic: '', mics: [], q: [], clap: null, vid: null, notes: [], vq: '' };
let ctx = null, tap = null, loop = null, lock = null, meter = null;
const show = id => { for (const s of document.querySelectorAll('section')) s.hidden = s.id !== id; window.scrollTo(0, 0); };
const err = t => { const e = $('#hata'); e.hidden = !t; e.textContent = t || ''; if (t) window.scrollTo(0, 0); };
const awake = async () => { try { lock = await navigator.wakeLock.request('screen'); } catch (e) {} };

/* ---- deneme müziği: tiz ziller ve iki kulağa dağılan sesler, kalite düşünce fark edilsin diye ---- */
async function makeLoop() {
  const sr = 48000, beat = 60 / 92, len = beat * 8 + 0.9, oc = new OfflineAudioContext(2, Math.ceil(len * sr), sr);
  const out = oc.createDynamicsCompressor(); out.threshold.value = -14; out.ratio.value = 3; out.connect(oc.destination);
  const nb = oc.createBuffer(1, sr, sr), nd = nb.getChannelData(0); for (let i = 0; i < sr; i++) nd[i] = Math.random() * 2 - 1;
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);
  const pan = p => { const n = oc.createStereoPanner(); n.pan.value = p; n.connect(out); return n; };
  const env = (g, t, v, d, a) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + (a || 0.004)); g.gain.exponentialRampToValueAtTime(0.0001, t + d); };
  const noise = (t, v, d, f, type, p) => { const s = oc.createBufferSource(), fl = oc.createBiquadFilter(), g = oc.createGain(); s.buffer = nb; fl.type = type; fl.frequency.value = f; env(g, t, v, d); s.connect(fl); fl.connect(g); g.connect(pan(p)); s.start(t, Math.random() * 0.5); s.stop(t + d + 0.02); };
  const osc = (t, m, v, d, type, p, a) => { const o = oc.createOscillator(), g = oc.createGain(); o.type = type; o.frequency.value = hz(m); env(g, t, v, d, a); o.connect(g); g.connect(pan(p)); o.start(t); o.stop(t + d + 0.02); return o; };
  const ch = [[45, [60, 64, 67, 71]], [41, [60, 64, 65, 69]], [48, [59, 64, 67, 72]], [43, [59, 62, 67, 69]]];
  const mel = [[0, 76], [0.75, 79], [1.5, 81], [2.5, 79], [3, 76], [4, 72], [4.75, 74], [5.5, 76], [6, 74], [6.75, 71], [7.25, 74]];
  for (let b = 0; b < 8; b++) {
    const t = b * beat, c = ch[b >> 1];
    if (b % 2 === 0) {
      c[1].forEach((m, i) => { osc(t + i * 0.012, m, 0.11, beat * 2.2, 'triangle', i % 2 ? 0.55 : -0.55, 0.012); osc(t + i * 0.012, m + 12, 0.03, beat * 1.2, 'sine', i % 2 ? -0.5 : 0.5); });
      osc(t, c[0], 0.42, beat * 0.95, 'triangle', 0, 0.01); osc(t + beat * 1.5, c[0] + 12, 0.26, beat * 0.5, 'triangle', 0, 0.01);
      const k = osc(t, 33, 0.95, 0.28, 'sine', 0); k.frequency.setValueAtTime(150, t); k.frequency.exponentialRampToValueAtTime(46, t + 0.11);
    } else { noise(t, 0.32, 0.16, 1900, 'bandpass', 0.05); noise(t, 0.16, 0.12, 6500, 'highpass', -0.05); }
    for (let e = 0; e < 4; e++) noise(t + e * beat / 4 + (e % 2 ? 0.012 : 0), e % 2 ? 0.05 : 0.12, 0.05 + (e === 2 ? 0.07 : 0), 9000, 'highpass', (b * 4 + e) % 4 < 2 ? -0.75 : 0.75);
  }
  for (const [b, m] of mel) { osc(b * beat, m, 0.15, 0.5, 'triangle', -0.2); osc(b * beat, m + 12, 0.05, 0.25, 'sine', 0.2); osc(b * beat + beat * 0.75, m, 0.05, 0.4, 'triangle', 0.75); }
  const buf = await oc.startRendering();
  buf._len = beat * 8;
  return buf;
}
function playLoop(c) {
  return new Promise(res => {
    const s = c.createBufferSource(), an = c.createAnalyser(), g = c.createGain();
    s.buffer = loop; an.fftSize = 1024; g.gain.value = 0.9; s.connect(g); g.connect(an); an.connect(c.destination);
    meter = an;
    const t0 = c.currentTime + 0.12; let done = false;
    const end = () => { if (done) return; done = true; meter = null; res(); };
    s.onended = end; s.start(t0); setTimeout(end, (loop.duration + 1.2) * 1000);
  });
}
/* çalan müziğin çubukları */
function bars() {
  const c = $('#dalga'), g = c.getContext('2d'), n = 21, lv = new Float32Array(n);
  let fd = null;
  const draw = () => {
    if ($('#s1').hidden) return;
    requestAnimationFrame(draw);
    const r = Math.min(3, window.devicePixelRatio || 1), w = c.clientWidth * r | 0, h = c.clientHeight * r | 0;
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    if (meter) { fd = fd || new Uint8Array(meter.frequencyBinCount); meter.getByteFrequencyData(fd); }
    g.clearRect(0, 0, w, h);
    const bw = w / (n * 1.55 + 1);
    for (let i = 0; i < n; i++) {
      const a = Math.floor(Math.pow(i / n, 1.7) * 330) + 1, b = Math.max(a + 1, Math.floor(Math.pow((i + 1) / n, 1.7) * 330) + 1);
      let v = 0; if (meter && fd) { for (let k = a; k < b; k++) v = Math.max(v, fd[k]); v = Math.pow(v / 255, 1.6); }
      lv[i] += (v - lv[i]) * (v > lv[i] ? 0.6 : 0.14);
      const hh = Math.max(bw, lv[i] * h * 0.86), x = bw * (0.8 + i * 1.55), y = (h - hh) / 2;
      g.fillStyle = i % 5 === 2 ? '#ffc14d' : '#fff2e0'; g.beginPath(); if (g.roundRect) g.roundRect(x, y, bw, hh, bw / 2); else g.rect(x, y, bw, hh); g.fill();
    }
  };
  requestAnimationFrame(draw);
}

/* ---- 1: dinle ---- */
let mode = 'phone';
async function rawLoop() {
  session('playback');
  if (tap) { tap.stop(); tap = null; }
  Mic.close();
  if (!ctx || ctx._mic) ctx = await newCtx(ctx);
  else await wake(ctx);
  $('#dBas').textContent = 'Dinle'; $('#dAlt').textContent = 'Önce mikrofon kapalıyken.';
  await playLoop(ctx);
}
let blocks = [];
async function micLoop() {
  $('#dBas').textContent = 'Bir daha dinle'; $('#dAlt').textContent = 'Mikrofon soruluyorsa izin ver.';
  await Mic.open(mode);
  await wait(700);
  ctx = await newCtx(ctx); ctx._mic = true;
  if (ctx.state !== 'running') { await gesture(); await wake(ctx); }
  blocks = [];
  tap = await tapMic(ctx, Mic.stream, (t, x) => { blocks.push([t, x]); if (blocks.length > 900) blocks.shift(); });
  await wait(700);
  const quiet = level(ctx.currentTime - 0.6, ctx.currentTime);
  $('#dAlt').textContent = 'Şimdi mikrofon açık.';
  const a = ctx.currentTime;
  await playLoop(ctx);
  const q = { m: mode, l: Mic.label(), sr: ctx.sampleRate, ms: Mic.rate(), ol: +(ctx.outputLatency || 0).toFixed(3), bl: +(ctx.baseLatency || 0).toFixed(3), q0: Math.round(quiet), q1: Math.round(level(a, ctx.currentTime)), a: '' };
  R.q.push(q); R.mics = Mic.list.map(d => d.label);
}
const gesture = () => new Promise(r => { $('#dDevam').hidden = false; $('#dSurdur').onclick = () => { $('#dDevam').hidden = true; r(); }; });
function level(a, b) { let e = 0, n = 0; for (const [t, x] of blocks) if (t >= a && t < b) { for (let i = 0; i < x.length; i++) e += x[i] * x[i]; n += x.length; } return n ? dB(Math.sqrt(e / n)) : -140; }
async function listen(both) {
  show('s1'); err(''); $('#dSoru').hidden = true; bars();
  try {
    if (!loop) loop = await makeLoop();
    if (both) await rawLoop();
    await micLoop();
  } catch (e) { micFail(e); return; }
  $('#dBas').textContent = 'Nasıldı?'; $('#dAlt').textContent = '';
  $('#dSoru').hidden = false;
}
function micFail(e) {
  show('s0');
  err(e && e.name === 'NotAllowedError' ? 'Mikrofona izin verilmedi. Ayarlar’da bu tarayıcının Mikrofon iznini aç, sonra yeniden başla.' : 'Mikrofon açılamadı (' + (e && e.name || 'hata') + '). Sayfayı yenileyip yeniden dene.');
}
$('#basla').onclick = async () => {
  if (!Mic.canUse()) return err('Bu görünüm mikrofonu açamıyor. Linki Safari’de ya da Chrome’da aç.');
  awake();
  session('playback');
  if (!ctx) { try { ctx = new AC({ latencyHint: 'interactive' }); } catch (e) { ctx = new AC(); } ctx.resume().catch(() => {}); }
  R.q = []; mode = 'phone';
  listen(true);
};
$('#dTekrar').onclick = () => { R.q.pop(); listen(true); };
document.querySelectorAll('[data-k]').forEach(b => b.onclick = async () => {
  const q = R.q[R.q.length - 1]; q.a = b.dataset.k;
  const other = Mic.list.some(d => !Mic.builtIn(d.label));
  if (q.a !== 'ayni' && mode === 'phone' && other) { mode = 'headset'; $('#dSoru').hidden = true; await listen(false); return; }
  const rank = { ayni: 0, biraz: 1, telefon: 2, yok: 3 }, best = R.q.slice().sort((x, y) => rank[x.a] - rank[y.a])[0];
  if (best.m !== mode) { mode = best.m; try { await Mic.open(mode); await wait(600); ctx = await newCtx(ctx); ctx._mic = true; if (tap) tap.stop(); tap = await tapMic(ctx, Mic.stream, (t, x) => { blocks.push([t, x]); if (blocks.length > 900) blocks.shift(); }); } catch (e) { return micFail(e); } }
  R.mic = Mic.label(); R.best = best;
  clapIntro('');
});

/* ---- 2: el çırp ---- */
const BEAT = 0.8, LEAD = 4, CLAPS = 10;
function clapIntro(t) { show('s2'); $('#cBas').textContent = 'Vuruşa el çırp'; $('#cAlt').hidden = false; if (t) $('#cAlt').textContent = t; $('#cSay').textContent = ''; $('#cNok').hidden = true; $('#cBasla').hidden = false; }
function beep(t, f) {
  const o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain(), g2 = ctx.createGain();
  o.frequency.value = f; o2.frequency.value = f * 2.76; g2.gain.value = 0.25;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.8, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
  o.connect(g); o2.connect(g2); g2.connect(g); g.connect(ctx.destination); o.start(t); o2.start(t); o.stop(t + 0.13); o2.stop(t + 0.13);
}
/* sesin ani yükseldiği anlar: 5 ms'lik pencerelerde, tiz ağırlıklı enerji */
function onsets(a, b) {
  const sr = ctx.sampleRate, w = Math.round(sr * 0.005), n = Math.ceil((b - a) * sr / w), e = new Float32Array(n);
  for (const [t, x] of blocks) { let p = 0, k0 = (t - a) * sr; if (k0 + x.length < 0 || k0 > n * w) continue; for (let i = 0; i < x.length; i++) { const d = x[i] - p; p = x[i]; const k = Math.floor((k0 + i) / w); if (k >= 0 && k < n) e[k] += d * d; } }
  const l = Array.from(e, v => 10 * Math.log10(v / w + 1e-10)), floor = l.slice().sort((x, y) => x - y)[Math.floor(n * 0.3)], out = [];
  for (let i = 6; i < n - 2; i++) {
    const base = Math.min(l[i - 6], l[i - 5], l[i - 4]);
    if (l[i] - base > 9 && l[i] > floor + 14 && l[i] >= l[i - 1] && (!out.length || i - out[out.length - 1].i > 30)) { let pk = l[i]; for (let k = i; k < Math.min(n, i + 6); k++) pk = Math.max(pk, l[k]); out.push({ i: i, t: a + i * w / sr, v: pk }); }
  }
  return out;
}
function clapFit(beats, t1) {
  const on = onsets(beats[0] - 0.35, t1), pick = [];
  for (const b of beats) { let best = null; for (const o of on) { const d = o.t - b; if (d > -0.22 && d < 0.56 && (!best || o.v > best.v)) best = { d: d, v: o.v }; } if (best) pick.push(best.d); }
  if (pick.length < 4) return { n: pick.length, d: NaN, s: NaN, all: pick };
  const m = med(pick), ok = pick.filter(d => Math.abs(d - m) < 0.13), d = med(ok);
  return { n: ok.length, d: d, s: med(ok.map(x => Math.abs(x - d))), all: pick };
}
$('#cBasla').onclick = async () => {
  await wake(ctx);
  $('#cBasla').hidden = true; $('#cGec').hidden = true; $('#cAlt').hidden = true; $('#cBas').textContent = 'Kulağınla takip et';
  const nk = $('#cNok'); nk.innerHTML = '<i></i>'.repeat(CLAPS); nk.hidden = false;
  blocks = [];
  const t0 = ctx.currentTime + 0.7, beats = [];
  for (let k = 0; k < LEAD + CLAPS; k++) { beep(t0 + k * BEAT, k < LEAD ? 620 : 980); if (k >= LEAD) beats.push(t0 + k * BEAT); }
  const lag = (R.best && R.best.ol || 0) + 0.02, end = t0 + (LEAD + CLAPS) * BEAT + 0.35;
  while (ctx.currentTime < end) {
    const t = ctx.currentTime - lag, k = Math.floor((t - t0) / BEAT);
    $('#cSay').textContent = k < LEAD ? 'Dinle' : 'Çırp';
    if (k >= LEAD) { const f = clapFit(beats.filter(b => b < ctx.currentTime - 0.6), ctx.currentTime); nk.querySelectorAll('i').forEach((e, i) => e.classList.toggle('on', i < f.all.length)); }
    await wait(120);
  }
  const f = clapFit(beats, ctx.currentTime);
  if (!(f.n >= 6 && f.s < 0.06) && !(R.clap && R.clap.tries >= 2)) {
    R.clap = { tries: ((R.clap && R.clap.tries) || 0) + 1, n: f.n, d: f.d, s: f.s };
    clapIntro(f.all.length < 5 ? 'Çırpmanı az duydum. Telefonu yakınına koy ve biraz daha sert çırp.' : 'Vuruşlar dağınık çıktı. Bir kez daha, yalnız kulağındaki sesi takip et.');
    $('#cGec').hidden = false;
    return;
  }
  R.clap = { tries: ((R.clap && R.clap.tries) || 0) + 1, n: f.n, d: f.d, s: f.s };
  sing();
};
$('#cGec').onclick = () => sing();

/* ---- 3: söyle ---- */
const V = { p: null, id: null, clk: makeVideoClock(), cc: null, on: false, tr: [], raf: 0, det: null, ring: null, st: -1, first: 0, last: 0 };
async function sing() {
  show('s3');
  V.tr = []; V.on = false; V.clk.reset(); V.cc = makeCtxClock(ctx);
  startPitch();
  if (!V.raf) V.raf = requestAnimationFrame(frame);
  openVideo(V.id || R.link || ytId(new URLSearchParams(location.hash.slice(1)).get('v') || ''));
}
async function openVideo(id) {
  if (!id) { $('#vLink').hidden = false; $('#vDurum').textContent = 'Video linkini yapıştır'; return; }
  V.id = id; V.st = -1; $('#vDurum').textContent = 'Video açılıyor';
  try { await ytApi(); } catch (e) { $('#vDurum').textContent = 'YouTube açılmadı'; $('#vBitir').disabled = false; return; }
  if (V.p) { try { V.p.destroy(); } catch (e) {} const h = document.createElement('div'); h.id = 'yt'; $('.video').innerHTML = ''; $('.video').appendChild(h); }
  V.p = new window.YT.Player('yt', {
    videoId: id, host: 'https://www.youtube-nocookie.com', playerVars: { playsinline: 1, rel: 0, iv_load_policy: 3, fs: 0, origin: location.origin },
    events: {
      onReady: () => { if (V.st < 0) $('#vDurum').textContent = 'Videoda ▶ düğmesine bas'; try { R.vid = { id: id, d: Math.round(V.p.getDuration() || 0), t: (V.p.getVideoData && V.p.getVideoData().title) || '' }; } catch (e) { R.vid = { id: id }; } },
      onStateChange: e => { V.st = e.data; if (e.data === 1) { if (!V.on) { V.on = true; V.first = performance.now(); $('#vBitir').disabled = false; } try { R.vid = { id: id, d: Math.round(V.p.getDuration() || 0), t: (V.p.getVideoData && V.p.getVideoData().title) || '' }; } catch (x) {} } if (e.data === 0) finish(); },
      onError: e => { R.verr = e.data; $('#vDurum').textContent = 'Video burada açılmıyor (' + e.data + ')'; $('#vLink').hidden = false; $('#vBitir').disabled = false; }
    }
  });
}
$('#vBaska').onclick = () => { $('#vLink').hidden = false; $('#vIn').focus(); };
$('#vAc').onclick = () => { const id = ytId($('#vIn').value); if (!id) { $('#vDurum').textContent = 'Bu link YouTube linki değil'; return; } $('#vLink').hidden = true; V.tr = []; V.on = false; V.clk.reset(); openVideo(id); };
/* 20 ms'de bir perde: [ctx zamanı, midi | null, dB] */
function startPitch() {
  const sr = ctx.sampleRate, dec = Math.max(1, Math.round(sr / 16000)), srd = sr / dec, W = Math.round(srd * 0.044), hop = Math.round(sr * 0.02);
  const det = D.makeDetector(srd, { minF: 65, maxF: 1100 }), trk = D.makeTracker();
  let buf = new Float32Array(0), t0 = 0;
  if (tap) tap.stop();
  tapMic(ctx, Mic.stream, (t, x) => {
    if (!buf.length || Math.abs(t - (t0 + buf.length / sr)) > 0.01) { buf = x; t0 = t; }
    else { const b = new Float32Array(buf.length + x.length); b.set(buf); b.set(x, buf.length); buf = b; }
    const need = W * dec;
    let p = 0;
    while (p + need <= buf.length) {
      const seg = D.decimate(buf.subarray(p, p + need), dec), r = det(seg), tc = t0 + (p + need / 2) / sr;
      const m = r.f > 0 && r.c > 0.82 && r.rms > 0.004 ? D.midiOf(r.f) : null;
      const sm = trk(m, tc * 1000);
      V.live = { m: sm, t: tc, rms: r.rms };
      if (V.on && V.clk.ok()) V.tr.push([V.clk.at(V.cc.perf(tc)), m, r.rms]);
      p += hop;
    }
    if (p) { buf = buf.slice(p); t0 += p / sr; }
  }).then(x => { tap = x; });
}
function frame() {
  if ($('#s3').hidden) { V.raf = 0; return; }
  V.raf = requestAnimationFrame(frame);
  V.cc.tick();
  if (V.p && V.p.getCurrentTime && V.st === 1) { try { V.clk.feed(V.p.getCurrentTime(), performance.now() / 1000); } catch (e) {} }
  const L = V.live, on = L && L.m != null && ctx.currentTime - L.t < 0.3;
  if (on) { const p = D.parts(L.m); $('#vNota').textContent = p.name + p.oct; } else $('#vNota').textContent = '–';
  if (V.on && V.st === 1) {
    const s = Math.floor(V.clk.ok() ? V.clk.at(performance.now() / 1000) : 0);
    $('#vDurum').textContent = (s / 60 | 0) + ':' + String(Math.max(0, s % 60)).padStart(2, '0') + ' · ' + (Mic.live() ? 'seni dinliyorum' : 'mikrofon kapandı');
    if (performance.now() - V.first > 125000) finish();
  }
  const c = $('#iz'), g = c.getContext('2d'), r = Math.min(3, window.devicePixelRatio || 1), w = c.clientWidth * r | 0, h = c.clientHeight * r | 0;
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  g.clearRect(0, 0, w, h);
  const T = V.tr, now = T.length ? T[T.length - 1][0] : 0;
  g.fillStyle = '#ffc14d';
  for (let i = T.length - 1; i >= 0 && T[i][0] > now - 8; i--) { const m = T[i][1]; if (m == null) continue; const x = w - (now - T[i][0]) / 8 * w, y = h - (m - 46) / 28 * h; g.beginPath(); g.arc(x, y, 3.2 * r, 0, 7); g.fill(); }
}
function finish() {
  if (V.fin) return; V.fin = true;
  try { V.p && V.p.pauseVideo && V.p.pauseVideo(); } catch (e) {}
  $('#vAltlar').hidden = true; $('#vSoru').hidden = false; $('#vSoru').scrollIntoView({ behavior: 'smooth', block: 'end' });
}
$('#vBitir').onclick = finish;
document.querySelectorAll('[data-v]').forEach(b => b.onclick = () => { R.vq = b.dataset.v; result(); });

/* ---- 4: sonuç ---- */
/* perde izini nota parçalarına indirir: [başlangıç, süre, midi] */
function segs(tr) {
  const out = [], hop = 0.02;
  let cur = null;
  const t = Float32Array.from(tr, p => p[1] == null ? NaN : p[1]); D.cleanTrack(t);
  for (let i = 0; i < tr.length; i++) {
    const m = t[i], tv = tr[i][0];
    if (!isNaN(m) && cur && tv - cur.e < 0.07 && Math.abs(m - med(cur.v.slice(-7))) < 0.7) { cur.v.push(m); cur.e = tv; }
    else { if (cur && cur.e - cur.a >= 0.06) out.push([cur.a, cur.e - cur.a + hop, med(cur.v)]); cur = isNaN(m) ? null : { a: tv, e: tv, v: [m] }; }
  }
  if (cur && cur.e - cur.a >= 0.06) out.push([cur.a, cur.e - cur.a + hop, med(cur.v)]);
  return out;
}
function pack(sg) {
  const b = []; let p = 0;
  const vi = v => { v = Math.max(0, Math.round(v)); for (;;) { const x = v & 127; v >>= 7; b.push(x | (v ? 128 : 0)); if (!v) break; } };
  for (const [a, d, m] of sg) { const c = Math.max(p, Math.round(a * 100)); vi(c - p); vi(d * 100); b.push(Math.max(0, Math.min(255, Math.round((m - 36) * 5)))); p = c; }
  let s = ''; for (const x of b) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
const say = v => isFinite(v) ? (Math.round(v * 100) / 100).toFixed(2).replace('.', ',') : '?';
function result() {
  show('s4');
  if (tap) tap.stop(); Mic.close(); try { lock && lock.release(); } catch (e) {}
  const q = R.best || {}, good = q.a === 'ayni' || q.a === 'biraz', sg = segs(V.tr), c = R.clap && isFinite(R.clap.d) ? R.clap : null;
  const vg = R.vq === 'net' || R.vq === 'kisik';
  $('#rBas').textContent = good && vg ? 'Kulaklığın uygun' : good || vg ? 'Yarı yarıya' : 'Müzik bozuluyor';
  $('#rAlt').textContent = good && vg ? 'Bu kulaklıkla karaoke yapılır.' : 'Sorun değil, bunu öğrenmek için denedik. Sonucu bana gönder, ona göre kurayım.';
  const T = { ayni: ['Aynı', 'iyi'], biraz: ['Biraz bozuk', 'orta'], telefon: ['Boğuk', 'kotu'], yok: ['Gelmedi', 'kotu'] }, U = { net: ['Net', 'iyi'], kisik: ['Kısık', 'orta'], telefon: ['Boğuk', 'kotu'], yok: ['Gelmedi', 'kotu'] };
  const card = (a, b, k, s) => '<div class="kart"><span>' + a + '</span><b class="' + k + '">' + b + '</b>' + (s ? '<small>' + s + '</small>' : '') + '</div>';
  const esc = s => String(s).replace(/[&<>"]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]));
  const a = T[q.a] || ['?', 'orta'], v = U[R.vq] || ['?', 'orta'];
  $('#rKart').innerHTML = card('Müzik, mikrofon açıkken', a[0], a[1], 'Dinleyen mikrofon: ' + esc(q.l || 'bilinmiyor')) +
    card('Videonun sesi', v[0], v[1], '') +
    card('Gecikme', c ? say(c.d) + ' sn' : 'Ölçülemedi', c && c.n >= 6 && c.s < 0.06 ? 'iyi' : 'orta', c ? 'Uygulama bunu kendi düzeltir.' : '') +
    card('Sesin', sg.length ? sg.length + ' nota' : 'Duyulmadı', sg.length > 8 ? 'iyi' : 'orta', '');
  const o = { v: 1, q: R.q, m: R.mics, c: R.clap && { n: R.clap.n, d: +(+R.clap.d).toFixed(3), s: +(+R.clap.s).toFixed(3), k: R.clap.tries }, y: R.vid, ye: R.verr, vq: R.vq, ua: navigator.userAgent.replace(/^Mozilla\/5\.0 /, ''), as: !!navigator.audioSession, n: sg.length };
  const txt = 'Kulaklık denemesi sonucu\n' + JSON.stringify(o) + '\nN1.' + pack(sg);
  $('#rMetin').value = txt;
  try { localStorage.setItem('kar.kulaklik', JSON.stringify({ at: Date.now(), mode: q.m, d: c ? c.d : null, ol: q.ol, a: q.a, vq: R.vq })); } catch (e) {}
}
$('#rKopya').onclick = async () => {
  const t = $('#rMetin');
  let ok = false;
  try { await navigator.clipboard.writeText(t.value); ok = true; } catch (e) { t.hidden = false; t.focus(); t.setSelectionRange(0, t.value.length); try { ok = document.execCommand('copy'); } catch (x) {} }
  $('#rKopya').textContent = ok ? 'Kopyalandı ✓' : 'Metni seçip kopyala';
  if (!ok) t.hidden = false;
};
$('#rYine').onclick = () => location.reload();
document.addEventListener('visibilitychange', () => { if (!document.hidden && ctx && ctx.state !== 'running') ctx.resume().catch(() => {}); });
