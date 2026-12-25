/* Karaoke ortak ses katmanı: mikrofon seçimi, çıkış yolu, kesintisiz yakalama, video saati.
   iPhone'da mikrofon açılınca ses oturumu "görüşme" kipine geçer. Bluetooth kulaklıkta kulaklığın
   kendi mikrofonu seçilirse müzik telefon kalitesine düşer (HFP); iPhone'un mikrofonu seçilirse
   müzik yüksek kaliteli yolda (A2DP) kalabilir. Bu yüzden önce iPhone mikrofonu denenir. */
const AC = window.AudioContext || window.webkitAudioContext;
const wait = ms => new Promise(r => setTimeout(r, ms));
const med = a => { if (!a.length) return NaN; const s = a.slice().sort((x, y) => x - y), h = s.length >> 1; return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2; };
const dB = v => 20 * Math.log10(v + 1e-7);

function session(t) { try { const a = navigator.audioSession; if (a && a.type !== t) a.type = t; } catch (e) {} }

const Mic = {
  stream: null, dev: null, list: [],
  canUse() { return !!(window.isSecureContext && navigator.mediaDevices && navigator.mediaDevices.getUserMedia && AC); },
  builtIn(l) { return /iphone|ipad|built-?in|dahili|yerleşik/i.test(l || ''); },
  async get(id) {
    const a = { echoCancellation: false, noiseSuppression: false, autoGainControl: false };
    if (id) a.deviceId = { exact: id };
    return navigator.mediaDevices.getUserMedia({ audio: a });
  },
  /* which: 'phone' iPhone'un mikrofonu, 'default' telefonun kendi seçtiği (Bluetooth'ta çoğu kez kulaklığınki) */
  async open(which) {
    session('auto');
    if (!this.stream || !this.live()) { this.close(); this.stream = await this.get(); }
    try { this.list = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audioinput'); } catch (e) { this.list = []; }
    const cur = this.label(), phone = this.list.find(d => this.builtIn(d.label)), other = this.list.find(d => d.deviceId && !this.builtIn(d.label));
    const want = which === 'phone' ? phone : which === 'headset' ? other : null;
    if (want && want.label !== cur) {
      this.close();
      try { this.stream = await this.get(want.deviceId); } catch (e) { this.stream = await this.get(); }
    }
    return this.stream;
  },
  live() { const t = this.track(); return !!t && t.readyState === 'live'; },
  track() { return this.stream ? this.stream.getAudioTracks()[0] : null; },
  label() { const t = this.track(); return t ? t.label || '' : ''; },
  rate() { try { return this.track().getSettings().sampleRate || 0; } catch (e) { return 0; } },
  close() { if (this.stream) for (const t of this.stream.getTracks()) { try { t.stop(); } catch (e) {} } this.stream = null; }
};

/* Mikrofonu ses motorunun kendi saatiyle, boşluksuz yakalar: on(t, x) t = ilk örneğin ctx zamanı */
const TAP_SRC = `class Tap extends AudioWorkletProcessor{
constructor(){super();this.b=new Float32Array(1024);this.n=0;this.t=0;}
process(inp){const c=inp[0]&&inp[0][0];if(!c)return true;
if(this.n===0)this.t=currentFrame/sampleRate;
this.b.set(c,this.n);this.n+=c.length;
if(this.n>=1024){this.port.postMessage({t:this.t,x:this.b},[this.b.buffer]);this.b=new Float32Array(1024);this.n=0;}
return true;}}
registerProcessor('tap',Tap);`;
async function tapMic(ctx, stream, on) {
  const src = ctx.createMediaStreamSource(stream), sink = ctx.createGain();
  sink.gain.value = 0; sink.connect(ctx.destination);
  let node = null;
  if (ctx.audioWorklet && window.AudioWorkletNode) {
    try {
      const u = URL.createObjectURL(new Blob([TAP_SRC], { type: 'text/javascript' }));
      await ctx.audioWorklet.addModule(u); URL.revokeObjectURL(u);
      node = new AudioWorkletNode(ctx, 'tap', { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1, channelCountMode: 'explicit' });
      node.port.onmessage = e => on(e.data.t, e.data.x);
    } catch (e) { node = null; }
  }
  if (!node) {
    node = ctx.createScriptProcessor(1024, 1, 1);
    node.onaudioprocess = e => on(ctx.currentTime - 1024 / ctx.sampleRate, new Float32Array(e.inputBuffer.getChannelData(0)));
  }
  src.connect(node); node.connect(sink);
  return { src: src, node: node, stop() { try { src.disconnect(); node.disconnect(); sink.disconnect(); if (node.port) node.port.onmessage = null; } catch (e) {} } };
}

/* Mikrofondan 20 ms'de bir perde: on(ctx zamanı, midi | null, yumuşatılmış midi | null, ses düzeyi). raw verilirse gelen sesin kendisi: raw(ctx zamanı, örnekler) */
const GATE = 0.0022; // kısık sesle söylerken de duysun; iPhone mikrofonunun kendi gürültüsü bunun beşte biri kadar
async function pitchTap(ctx, stream, on, raw) {
  const D = window.DSP, sr = ctx.sampleRate, dec = Math.max(1, Math.round(sr / 16000)), srd = sr / dec, W = Math.round(srd * 0.044), hop = Math.round(sr * 0.02);
  const det = D.makeDetector(srd, { minF: 65, maxF: 1100 }), trk = D.makeTracker(), need = W * dec;
  let buf = new Float32Array(0), t0 = 0;
  return tapMic(ctx, stream, (t, x) => {
    if (raw) raw(t, x);
    if (!buf.length || Math.abs(t - (t0 + buf.length / sr)) > 0.01) { buf = x; t0 = t; }
    else { const b = new Float32Array(buf.length + x.length); b.set(buf); b.set(x, buf.length); buf = b; }
    let p = 0;
    while (p + need <= buf.length) {
      const r = det(D.decimate(buf.subarray(p, p + need), dec)), tc = t0 + (p + need / 2) / sr;
      const m = r.f > 0 && r.c > 0.82 && r.rms > GATE ? D.midiOf(r.f) : null;
      on(tc, m, trk(m, tc * 1000), r.rms);
      p += hop;
    }
    if (p) { buf = buf.slice(p); t0 += p / sr; }
  });
}

/* Perde izini nota parçalarına indirir: [[zaman, midi | null], ...] -> [[başlangıç, süre, midi], ...] */
function segs(tr) {
  const out = [], hop = 0.02, t = Float32Array.from(tr, p => p[1] == null ? NaN : p[1]);
  let cur = null;
  const end = () => { if (cur && cur.e - cur.a >= 0.06) out.push([cur.a, cur.e - cur.a + hop, med(cur.v)]); };
  window.DSP.cleanTrack(t);
  for (let i = 0; i < tr.length; i++) {
    const m = t[i], tv = tr[i][0];
    if (!isNaN(m) && cur && tv - cur.e < 0.07 && Math.abs(m - med(cur.v.slice(-7))) < 0.7) { cur.v.push(m); cur.e = tv; }
    else { end(); cur = isNaN(m) ? null : { a: tv, e: tv, v: [m] }; }
  }
  end();
  return out;
}
/* Parçaları kısa bir metne sığdırır: N1. ardından her parça için başlangıç farkı ve süre (10 ms), perde (1/5 yarım ton, 36'dan) */
function packSegs(sg) {
  const b = []; let p = 0;
  const vi = v => { v = Math.max(0, Math.round(v)); for (;;) { const x = v & 127; v >>= 7; b.push(x | (v ? 128 : 0)); if (!v) break; } };
  for (const [a, d, m] of sg) { const c = Math.max(p, Math.round(a * 100)); vi(c - p); vi(d * 100); b.push(Math.max(0, Math.min(255, Math.round((m - 36) * 5)))); p = c; }
  return 'N1.' + btoa(b.map(x => String.fromCharCode(x)).join('')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
const store = {
  get(k, d) { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
};
async function copyText(area) {
  try { await navigator.clipboard.writeText(area.value); return true; } catch (e) {}
  area.hidden = false; area.focus(); area.setSelectionRange(0, area.value.length);
  try { return document.execCommand('copy'); } catch (e) { return false; }
}

/* iPhone'da resume() dokunuş olmadan hiç bitmeyebilir, o yüzden süreli beklenir */
async function wake(c) { try { if (c.state !== 'running') await Promise.race([c.resume(), wait(900)]); } catch (e) {} return c.state === 'running'; }
/* Yeni ses motoru: mikrofon açıldıktan sonra kurulur, çünkü telefonun örnekleme hızı o anda değişebilir */
async function newCtx(old) {
  if (old) { try { await Promise.race([old.close(), wait(600)]); } catch (e) {} }
  let c; try { c = new AC({ latencyHint: 'interactive' }); } catch (e) { c = new AC(); }
  await wake(c);
  return c;
}

/* performance.now() <-> ctx zamanı. currentTime adım adım ilerler, bu yüzden son saniyenin en ileri farkı alınır */
function makeCtxClock(ctx) {
  let best = -1e9, at = 0, prev = -1e9;
  return {
    tick() { const n = performance.now() / 1000, d = ctx.currentTime - n; if (n - at > 1) { prev = best; best = d; at = n; } else if (d > best) best = d; return Math.max(best, prev - 0.004); },
    perf(t) { return t - this.tick(); }
  };
}

/* Videonun saati: getCurrentTime() kimi telefonda basamaklı gelir, yalnız yeni değerler kullanılır */
function makeVideoClock() {
  let last = NaN, s = [], off = NaN, bad = 0;
  return {
    reset() { last = NaN; s = []; off = NaN; bad = 0; },
    feed(tv, now) {
      if (!(tv >= 0) || tv === last) return;
      last = tv;
      const o = tv - now;
      if (!isNaN(off) && Math.abs(o - off) > 0.35) { if (++bad >= 3) { s = []; off = NaN; bad = 0; } else return; } else bad = 0;
      s.push(o); if (s.length > 45) s.shift();
      off = med(s);
    },
    ok() { return s.length >= 4; },
    at(now) { return now + off; }
  };
}

/* YouTube oynatıcı */
let ytReady = null;
function ytApi() {
  if (ytReady) return ytReady;
  ytReady = new Promise((res, rej) => {
    if (window.YT && window.YT.Player) return res();
    const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api';
    s.onerror = () => { ytReady = null; rej(new Error('yt')); };
    window.onYouTubeIframeAPIReady = () => res();
    document.head.appendChild(s);
  });
  return ytReady;
}
function ytId(s) { const m = /(?:youtu\.be\/|[?&]v=|\/embed\/|\/shorts\/|\/live\/)([\w-]{11})/.exec(s || '') || /^([\w-]{11})$/.exec((s || '').trim()); return m ? m[1] : null; }
