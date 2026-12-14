/* ---------- karaoke ---------- */
/* Şarkılar telifsiz: Mutlu Yıllar (Hill kardeşler, 1893; kamu malı) ve Amazing Grace
   (ezgi New Britain 1829, söz John Newton 1779; ezgi hymnary.org MusicXML ile doğrulandı).
   mel: [vuruş, MIDI (yazılı ton), yeni hece 1/0], chords: [vuruş, akor]. */
const SONGS = [
  {
    id: 'mutlu-yillar', title: 'Mutlu Yıllar', by: 'Doğum günü şarkısı · telifsiz', lang: 'Türkçe',
    info: 'Kısa ısınma: iki tur, bir oktav atlama var.',
    bpm: 100, meter: 3, def: -8, pickup: 1,
    mel: [[.75, 60, 1], [.25, 60, 1], [1, 62, 1], [1, 60, 1], [1, 65, 1], [2, 64, 1],
      [.75, 60, 1], [.25, 60, 1], [1, 62, 1], [1, 60, 1], [1, 67, 1], [2, 65, 1],
      [.75, 60, 1], [.25, 60, 1], [1, 72, 1], [1, 69, 1], [1, 65, 1], [1, 64, 1], [1, 62, 1],
      [.75, 70, 1], [.25, 70, 1], [1, 69, 1], [1, 65, 1], [1, 67, 1], [3, 65, 1]],
    chords: [[3, 'F'], [3, 'C7'], [3, 'C7'], [3, 'F'], [3, 'F7'], [3, 'Bb'], [2, 'F/C'], [1, 'C7'], [3, 'F']],
    intro: { chords: [[3, 'F'], [3, 'C7']], clicks: true },
    inter: [[3, 'F'], [3, 'C7']],
    outro: [[4, 'F*']],
    verses: [
      ['Mut·lu yıl·lar sa·na', 'Mut·lu yıl·lar sa·na', 'Mut·lu yıl·lar can dos·tum', 'Mut·lu yıl·lar sa·na'],
      ['Mut·lu yıl·lar sa·na', 'Mut·lu yıl·lar sa·na', 'Mut·lu yıl·lar can dos·tum', 'Mut·lu yıl·lar sa·na']
    ]
  },
  {
    id: 'amazing-grace', title: 'Amazing Grace', by: 'Geleneksel · söz John Newton, 1779 · telifsiz', lang: 'İngilizce',
    info: 'Yavaş ve uzun notalı: notayı sonuna kadar tutmayı çalıştırır.',
    bpm: 72, meter: 3, def: -10, pickup: 1,
    mel: [[1, 62, 1],
      [2, 67, 1], [.5, 71, 1], [.5, 67, 0], [2, 71, 1], [1, 69, 1], [2, 67, 1], [1, 64, 1], [2, 62, 1],
      [1, 62, 1], [2, 67, 1], [.5, 71, 1], [.5, 67, 0], [2, 71, 1], [1, 69, 1], [5, 74, 1],
      [1, 71, 1], [1.5, 74, 1], [.5, 71, 0], [.5, 74, 1], [.5, 71, 0], [2, 67, 1], [1, 62, 1],
      [1.5, 64, 1], [.5, 67, 0], [.5, 67, 1], [.5, 64, 0], [2, 62, 1],
      [1, 62, 1], [2, 67, 1], [.5, 71, 1], [.5, 67, 0], [2, 71, 1], [1, 69, 1], [5, 67, 1]],
    chords: [[3, 'G'], [3, 'G'], [3, 'C'], [3, 'G'], [3, 'G'], [2, 'G'], [1, 'D'], [3, 'D'], [3, 'D7'],
      [3, 'G'], [3, 'G7'], [3, 'C'], [3, 'G'], [3, 'Em'], [2, 'G/D'], [1, 'D7'], [3, 'G'], [3, 'G']],
    intro: { chords: [[3, 'Em'], [2, 'G/D'], [1, 'D7'], [3, 'G'], [3, 'G']], mel: [[0, 2, 67], [2, .5, 71], [2.5, .5, 67], [3, 2, 71], [5, 1, 69], [6, 4.5, 67]] },
    inter: [[3, 'G'], [3, 'D7']],
    outro: [[3, 'C'], [4, 'G*']],
    verses: [
      ['A·ma·zing grace! How sweet the sound', 'That saved a wretch like me!', 'I once was lost, but now am found;', 'Was blind, but now I see.'],
      ['’Twas grace that taught my heart to fear,', 'And grace my fears re·lieved;', 'How pre·cious did that grace ap·pear', 'The hour I first be·lieved.'],
      ['Through ma·ny dan·gers, toils and snares,', 'I have al·rea·dy come;', '’Tis grace hath brought me safe thus far,', 'And grace will lead me home.']
    ]
  }
];

const EK1 = ['ı', 'i', 'si', 'ü', 'ü', 'i', 'sı', 'si', 'i', 'u'], EK10 = ['', 'u', 'si', 'u', 'ı', 'si', 'ı', 'i', 'i', 'ı'];
function ek(n) { n = Math.round(n); const s = n % 10 ? EK1[n % 10] : n % 100 ? EK10[(n / 10) % 10] : n % 1000 ? 'ü' : n ? 'i' : 'ı'; return n + '’' + s; }
const K = {
  song: null, arr: null, shift: 0, playing: false, t0: 0, ei: 0, si: 0, pi: 0, nodes: new Set(), g: null, timer: 0, raf: 0,
  pts: [], res: [], guide: LS.get('kGuide', true), rec: null, chunks: [], recCtx0: 0, recT0: 0, L: 0.06, outLat: 0,
  mic: false, li: -2, sj: -2, lastM: null, lastMT: 0, lastTake: null, ci: 0, uiT: 0, idleT: -1.5, users: [], ub: null, shT: 0, yt: null, ytId: null, ytOk: false, ytErr: false, ytMode: false, ytLast: null,
  yc: { tv: NaN, at: 0, s: [], re: true, on: false }, liveT: 0, liveA: 0, liveW: 0, tapT: 0, anchSt: -1e9, bg: null
};

function kChord(sym) {
  const m = /^([A-G])([b#]?)(m?)(7?)(?:\/([A-G])([b#]?))?(\*?)$/.exec(sym);
  const pc = (l, a) => ((({ C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 })[l] + (a === 'b' ? -1 : a === '#' ? 1 : 0)) + 12) % 12;
  const r = pc(m[1], m[2]);
  return { r: r, t: [0, m[3] ? 3 : 4, 7].concat(m[4] ? [10] : []), b: m[5] ? pc(m[5], m[6]) : r, hold: !!m[7] };
}
const kNear = (pc, lo) => lo + (((pc - lo) % 12) + 12) % 12;
function kSyl(line) {
  const out = [];
  for (const w of line.split(' ')) { const ps = w.split('·'); ps.forEach((p, j) => out.push({ txt: p, end: j === ps.length - 1 })); }
  return out;
}
function kArrange(song, shift) {
  const B = 60 / song.bpm, M = song.meter, ps = ((shift % 12) + 12) % 12, ev = [], notes = [], lines = [];
  const chords = (list, at) => {
    let b = at;
    for (const [d, sym] of list) {
      const c = kChord(sym), r = (c.r + ps) % 12;
      ev.push({ b: b, d: d, k: 'bass', m: kNear((c.b + ps) % 12, 38) });
      ev.push({ b: b, d: d, k: 'pad', ms: c.t.map(x => kNear((r + x) % 12, 53)) });
      const R = kNear(r, 50), third = R + c.t[1], pat = [R, R + 7, R + 12, third + 12, R + 12, c.t[3] ? R + 10 : R + 7];
      if (c.hold) {
        [R - 12, R, R + 7, R + 12, third + 12, R + 19].forEach((m, i) => ev.push({ b: b + i * 0.06, d: d + 1.5, k: 'ap', m: m, r: d + 1.5, v: 0.62 }));
      } else {
        for (let e = 0; e < d * 2; e++) {
          const at2 = b + e * 0.5, pos = Math.round(((at2 % M) + M) % M * 2) % (M * 2);
          ev.push({ b: at2, d: 0.5, k: 'ap', m: pat[pos % pat.length], r: Math.max(0.6, b + d - at2 + 0.35), v: pos === 0 ? 0.62 : 0.42 });
        }
      }
      b += d;
    }
    return b;
  };
  let end = chords(song.intro.chords, 0);
  const pm = ps > 6 ? ps - 12 : ps;
  if (song.intro.mel) for (const [b, d, m] of song.intro.mel) ev.push({ b: b, d: d, k: 'pm', m: m + pm });
  if (song.intro.clicks) for (let b = 0; b < end - 0.01; b++) ev.push({ b: b, d: 0.05, k: 'ck', acc: b % M === 0 });
  let body = end;
  song.verses.forEach((verse, vi) => {
    let b = body - song.pickup, si = -1;
    const vs = notes.length;
    song.mel.forEach(([d, m, ns], k) => {
      if (ns) si++;
      notes.push({ t0: b * B, t1: (b + d) * B, m: m + shift, s: ns ? si : -1, v: vi, first: k === 0 });
      ev.push({ b: b, d: d, k: 'g', m: m + shift });
      b += d;
    });
    let sIdx = 0;
    const firstOf = [];
    for (let i = vs; i < notes.length; i++) if (notes[i].s >= 0) firstOf[notes[i].s] = i;
    verse.forEach((ln, li) => {
      const syl = kSyl(ln).map(x => { x.ni = firstOf[sIdx++]; return x; });
      lines.push({ v: vi, li: li, syl: syl, txt: ln.replace(/·/g, ''), n0: syl[0].ni });
    });
    end = chords(song.chords, body);
    if (vi < song.verses.length - 1) end = chords(song.inter, end);
    body = end;
  });
  end = chords(song.outro, body);
  lines.forEach((L, i) => {
    const nx = lines[i + 1];
    L.n1 = nx && nx.v === L.v ? nx.n0 - 1 : (() => { let j = L.n0; while (j + 1 < notes.length && notes[j + 1].v === L.v) j++; return j; })();
    L.t0 = notes[L.n0].t0; L.t1 = notes[L.n1].t1;
  });
  notes.forEach((n, i) => { n.line = lines.findIndex(L => i >= L.n0 && i <= L.n1); });
  ev.sort((a, b) => a.b - b.b);
  let lo = 999, hi = -999;
  for (const n of notes) { lo = Math.min(lo, n.m); hi = Math.max(hi, n.m); }
  const pitches = Array.from(new Set(notes.map(n => n.m))).sort((a, b) => a - b);
  return { ev: ev, notes: notes, lines: lines, B: B, dur: (end + 1.5) * B + 1.2, lo: lo, hi: hi, pitches: pitches, center: (lo + hi) / 2 };
}

/* ---- ses üretimi (WebAudio) ---- */
const kHz = m => 440 * Math.pow(2, (m - 69) / 12);
let kW = null;
function kWaves(ctx) {
  if (kW && kW.ctx === ctx) return kW;
  const mk = amps => { const re = new Float32Array(amps.length + 1), im = new Float32Array(amps.length + 1); amps.forEach((a, i) => { im[i + 1] = a; }); return ctx.createPeriodicWave(re, im); };
  kW = { ctx: ctx, piano: mk([1, 0.42, 0.26, 0.15, 0.1, 0.06, 0.04, 0.025]), guide: mk([1, 0.2, 0.07, 0.03]) };
  return kW;
}
function kIR(ctx) {
  const len = Math.round(ctx.sampleRate * 1.9), buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = buf.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / len * 5.2) * (i < 90 ? i / 90 : 1); }
  return buf;
}
function kNode(n) { K.nodes.add(n); n.onended = () => { K.nodes.delete(n); }; return n; }
function kGraph() {
  const ctx = ensureCtx(), master = ctx.createGain(), comp = ctx.createDynamicsCompressor();
  master.gain.value = 0.95;
  comp.threshold.value = -16; comp.knee.value = 12; comp.ratio.value = 3; comp.attack.value = 0.008; comp.release.value = 0.25;
  const dry = ctx.createGain(), wet = ctx.createGain(), conv = ctx.createConvolver();
  wet.gain.value = 0.2;
  try { conv.buffer = kIR(ctx); } catch (e) {}
  dry.connect(master); wet.connect(conv); conv.connect(master); master.connect(comp); comp.connect(ctx.destination);
  const inst = {};
  for (const [k, v] of [['piano', 0.2], ['bass', 0.32], ['pad', 0.045], ['guide', 0.26], ['ck', 0.2]]) {
    const g = ctx.createGain(); g.gain.value = v; g.connect(dry); if (k !== 'ck') g.connect(wet); inst[k] = g;
  }
  return { master: master, comp: comp, inst: inst };
}
function kPiano(ctx, out, t, len, m, v) {
  len = Math.min(Math.max(len, 0.4), 3.4);
  const o = kNode(ctx.createOscillator()), f = ctx.createBiquadFilter(), g = ctx.createGain(), fr = kHz(m);
  o.setPeriodicWave(kWaves(ctx).piano); o.frequency.value = fr;
  f.type = 'lowpass'; f.Q.value = 0.4;
  f.frequency.setValueAtTime(Math.min(9000, fr * 10), t);
  f.frequency.exponentialRampToValueAtTime(Math.max(420, fr * 2.2), t + Math.min(1.4, len));
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(v, t + 0.005);
  g.gain.exponentialRampToValueAtTime(v * 0.38, t + 0.45);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(f); f.connect(g); g.connect(out);
  o.start(t); o.stop(t + len + 0.05);
}
function kBass(ctx, out, t, len, m) {
  const o = kNode(ctx.createOscillator()), f = ctx.createBiquadFilter(), g = ctx.createGain(), e = t + Math.max(0.25, len - 0.04);
  o.type = 'triangle'; o.frequency.value = kHz(m);
  f.type = 'lowpass'; f.frequency.value = 650;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(1, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.55, t + 0.35);
  g.gain.setValueAtTime(0.55, Math.max(t + 0.36, e - 0.01));
  g.gain.exponentialRampToValueAtTime(0.0001, e + 0.18);
  o.connect(f); f.connect(g); g.connect(out);
  o.start(t); o.stop(e + 0.25);
}
function kPad(ctx, out, t, len, ms) {
  const f = ctx.createBiquadFilter(), g = ctx.createGain(), e = t + len;
  f.type = 'lowpass'; f.frequency.value = 1100; f.Q.value = 0.3;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(1, t + Math.min(0.35, len * 0.4));
  g.gain.setValueAtTime(1, Math.max(t + 0.36, e - 0.05));
  g.gain.exponentialRampToValueAtTime(0.0001, e + 0.55);
  f.connect(g); g.connect(out);
  for (const m of ms) for (const dt of [-7, 7]) {
    const o = kNode(ctx.createOscillator());
    o.type = 'sawtooth'; o.frequency.value = kHz(m); o.detune.value = dt;
    o.connect(f); o.start(t); o.stop(e + 0.6);
  }
}
function kGuideV(ctx, out, t, len, m) {
  const o = kNode(ctx.createOscillator()), g = ctx.createGain(), lfo = kNode(ctx.createOscillator()), lg = ctx.createGain(), fr = kHz(m), e = t + Math.max(0.08, len - 0.03);
  o.setPeriodicWave(kWaves(ctx).guide); o.frequency.value = fr;
  lfo.frequency.value = 5.4; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(0, t + 0.22); lg.gain.linearRampToValueAtTime(fr * 0.006, t + 0.6);
  lfo.connect(lg); lg.connect(o.frequency);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(1, t + 0.04);
  g.gain.setValueAtTime(1, Math.max(t + 0.05, e - 0.06));
  g.gain.exponentialRampToValueAtTime(0.0001, e + 0.06);
  o.connect(g); g.connect(out);
  o.start(t); o.stop(e + 0.1); lfo.start(t); lfo.stop(e + 0.1);
}
function kClick(ctx, out, t, acc) {
  const o = kNode(ctx.createOscillator()), g = ctx.createGain();
  o.type = 'sine'; o.frequency.value = acc ? 2100 : 1500;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(acc ? 1 : 0.7, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
  o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.07);
}
function kSched() {
  const ctx = S.ctx;
  if (!K.playing || !ctx || !K.g) return;
  const B = K.arr.B, until = ctx.currentTime + 0.4, I = K.g.inst;
  while (K.ei < K.arr.ev.length && K.t0 + K.arr.ev[K.ei].b * B < until) {
    const e = K.arr.ev[K.ei++], t = Math.max(ctx.currentTime + 0.004, K.t0 + e.b * B), d = e.d * B;
    try {
      if (e.k === 'ap') kPiano(ctx, I.piano, t, e.r * B, e.m, e.v);
      else if (e.k === 'pm') kPiano(ctx, I.piano, t, d + 0.5, e.m, 0.95);
      else if (e.k === 'bass') kBass(ctx, I.bass, t, d, e.m);
      else if (e.k === 'pad') kPad(ctx, I.pad, t, d, e.ms);
      else if (e.k === 'g') { if (kGuideOn()) kGuideV(ctx, I.guide, t, d, e.m); }
      else if (e.k === 'ck') kClick(ctx, I.ck, t, e.acc);
    } catch (err) {}
  }
}

/* ---- şarkı listesi ---- */
function kRangeTxt(song, sh) { let lo = 999, hi = -999; for (const x of song.user ? song.notes : song.mel) { const m = song.user ? x[2] + (song.key || 0) : x[1]; lo = Math.min(lo, m); hi = Math.max(hi, m); } return D.nameOf(lo + sh) + '–' + D.nameOf(hi + sh); }
const kArr = (song, sh) => song.user ? kArrangeU(song, sh) : kArrange(song, sh);
function kShiftOf(song) { const v = LS.get('kShift', {})[song.id]; return typeof v === 'number' ? v : (song.def || 0); }
function renderSongs() {
  const best = LS.get('kBest', {});
  $('#userBox').hidden = !K.users.length; $('#pdHead').hidden = !K.users.length;
  $('#userList').innerHTML = K.users.map(s => {
    const sh = kShiftOf(s), a = kArrangeU(s, sh);
    return '<button class="song" data-id="' + esc(s.id) + '"><span class="s1"><b>' + esc(s.title) + '</b>' + (best[s.id] != null ? '<span class="best">En iyi %' + best[s.id] + '</span>' : '') + '</span>' +
      '<span class="s2">' + esc((s.artist ? s.artist + ' · ' : '') + (s.src || 'senin kaydından')) + '</span>' + (s.audio || s.yt ? '' : '<span class="s5">Altyapı dosyası seçilmedi</span>') +
      '<span class="t2"><span class="tag">' + fmtDur(a.dur) + '</span><span class="tag">' + esc(kRangeTxt(s, sh)) + '</span>' + (sh ? '<span class="tag">' + (sh > 0 ? '+' : '−') + Math.abs(sh) + ' ton</span>' : '') + '</span></button>';
  }).join('');
  $('#songList').innerHTML = SONGS.map(s => {
    const sh = kShiftOf(s), a = kArrange(s, sh);
    return '<button class="song" data-id="' + s.id + '"><span class="s1"><b>' + esc(s.title) + '</b>' + (best[s.id] != null ? '<span class="best">En iyi %' + best[s.id] + '</span>' : '') + '</span>' +
      '<span class="s2">' + esc(s.by) + '</span><span class="s4">' + esc(s.info) + '</span>' +
      '<span class="t2"><span class="tag">' + fmtDur(a.dur) + '</span><span class="tag">' + esc(s.lang) + '</span><span class="tag">' + esc(kRangeTxt(s, sh)) + '</span></span></button>';
  }).join('');
}
function kOpen(id) {
  const s = SONGS.find(x => x.id === id) || K.users.find(x => x.id === id);
  if (!s) return;
  K.song = s; K.shift = kShiftOf(s); K.arr = kArr(s, K.shift); K.res = []; K.pts = []; K.li = -2; K.sj = -2;
  $('#kUser').hidden = !s.user;
  if (s.user) { if (kSrc(s) === 'yt') K.shift = 0; kBkUI(); kSyncUI(); }
  kModeUI();
  $('#kList').hidden = true; $('#kPlay').hidden = false; $('#kRes').hidden = true;
  $('#kTitle').textContent = s.title;
  $('#kScore').hidden = true;
  kTonUI(); kGuideUI();
  kIdle();
  kGoUI();
  if (s.user) kPrepAudio();
  window.scrollTo(0, 0);
}
function kClose() { if (K.playing) kFinish(true); if (K.ub) kStopJob(K.ub); kYtPause(); $('#kPlay').hidden = true; $('#kList').hidden = false; renderSongs(); window.scrollTo(0, 0); }
function kTonUI() {
  const def = K.song.def || 0, base = K.song.user ? 0 : def, d = K.shift - base;
  $('#kRng').textContent = kRangeTxt(K.song, K.shift);
  $('#kDown').disabled = K.playing || K.shift <= def - 6;
  $('#kUp').disabled = K.playing || K.shift >= def + 6;
  $('#kTonNote').textContent = d === 0 ? (K.song.user ? 'Orijinal ton' : 'Senin sesine göre ayarlı') : (d > 0 ? d + ' yarım ses yukarı' : -d + ' yarım ses aşağı');
  if (K.song.user && kSrc(K.song) === 'yt') { $('#kDown').disabled = $('#kUp').disabled = true; $('#kTonNote').textContent = 'YouTube’da ton değişmez'; }
}
function kGuidePref() { return K.song && K.song.user ? !!K.song.gv : K.guide; }
function kGuideOn() { return K.song && K.song.user ? !!(K.song.gv && K.song.anch) : K.guide; }
function kGuideUI() { const b = $('#kGuide'), on = kGuidePref(); b.textContent = 'Melodi sesi: ' + (on ? 'açık' : 'kapalı'); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); }
function kSetShift(d) {
  if (K.playing || (K.song.user && kSrc(K.song) === 'yt')) return;
  const def = K.song.def || 0;
  K.shift = Math.max(def - 6, Math.min(def + 6, K.shift + d));
  const all = LS.get('kShift', {}); all[K.song.id] = K.shift; LS.set('kShift', all);
  K.arr = kArr(K.song, K.shift); K.res = []; K.pts = []; K.li = -2;
  kTonUI(); kIdle();
  if (K.song.user && K.ub) { kStopJob(K.ub); K.ub.busy = K.ub.base ? 'wait' : K.ub.busy; kGoUI(); clearTimeout(K.shT); K.shT = setTimeout(kPrepShift, 450); }
  const n = K.arr.notes[0];
  if (n) tone(n.m);
}
function kIdle() {
  $('#kGo').hidden = false; $('#kStop').hidden = true;
  $('#kLab').textContent = 'İlk nota';
  const n = K.arr.notes[0], p = D.parts(n.m);
  $('#kName').textContent = p.name; $('#kOct').textContent = p.oct; $('#kNote').classList.add('off');
  $('#kTime').textContent = '0:00 / ' + fmtDur(K.arr.dur);
  kVerdict('Başla’ya bas, müzik başlasın', '');
  kNeedle(null);
  $('#kCount').hidden = true;
  K.li = -2; kLyrics(-1);
  K.idleT = K.arr.notes[0].t0 - 0.6;
  kDraw(K.idleT);
}

/* ---- oynatma ---- */
async function kStart(fromVideo) {
  if (K.playing || !K.song) return;
  const yt = !!(K.song.user && kSrc(K.song) === 'yt');
  if (yt && !fromVideo && K.ytOk) { try { K.yt.seekTo(0, true); K.yt.playVideo(); } catch (e) {} }
  const ctx = ensureCtx();
  try { if (ctx.state !== 'running') await ctx.resume(); } catch (e) {}
  if (ctx.state !== 'running') { if (yt) kYtPause(); toast('Başlamak için Başla’ya bas.', 5000); return; }
  $('#kGo').disabled = true;
  K.mic = await startMic();
  $('#kGo').disabled = false;
  if (!K.mic) toast('Mikrofon kapalı: müzik çalar ama puan tutulmaz.', 5000);
  if (S.view !== 'kar' || K.playing) return;
  if (K.song.user && !kReady()) return;
  K.arr = kArr(K.song, K.shift);
  K.ei = 0; K.si = 0; K.pi = 0; K.ci = 0; K.pts = []; K.res = K.arr.notes.map(() => null); K.li = -2; K.sj = -2; K.lastM = null;
  K.g = kGraph();
  K.outLat = Math.min(0.5, (ctx.outputLatency || 0) + (ctx.baseLatency || 0));
  K.L = Math.min(0.6, K.outLat + 0.045);
  K.rec = null;
  if (K.mic && $('#kRec').checked) kRecStart();
  K.t0 = ctx.currentTime + 0.45; K.bg = null;
  K.ytMode = yt; K.ytLast = null; K.liveT = performance.now(); K.liveA = 0; K.liveW = performance.now(); K.tapT = 0; K.anchSt = -1e9; K.yc = { tv: NaN, at: 0, s: [], re: true, on: false };
  if (yt) { K.t0 = ctx.currentTime + 0.5 - K.outLat; setTimeout(() => { if (K.playing && K.ytMode && K.ytLast == null) toast('Video başlamadıysa videonun üstüne bir kez dokun.', 6000); }, 3000); }
  else if (K.song.user) {
    const src = kNode(ctx.createBufferSource()), bg = ctx.createGain(), buf = K.ub.buf, end = K.t0 + K.arr.dur;
    src.buffer = buf; bg.gain.value = 0.9;
    src.connect(bg); bg.connect(K.g.master);
    if (K.arr.dur < buf.duration - 0.3) { bg.gain.setValueAtTime(0.9, Math.max(K.t0, end - 3)); bg.gain.linearRampToValueAtTime(0.0001, end); }
    src.start(K.t0);
    K.bg = bg;
  }
  K.playing = true;
  kSched();
  K.timer = setInterval(kSched, 50);
  wake(true);
  $('#kGo').hidden = true; $('#kStop').hidden = false;
  window.scrollTo({ top: 0, behavior: 'smooth' });
  $('#kRes').hidden = true;
  $('#kScore').hidden = !K.mic; $('#kScore').textContent = '0/0 doğru';
  kTonUI();
  if (!K.raf) K.raf = requestAnimationFrame(kFrame);
}
function kNow() { return S.ctx ? S.ctx.currentTime - K.t0 - K.outLat : 0; }
function kAt(t) {
  const N = K.arr.notes;
  let i = Math.min(K.ci, N.length - 1);
  while (i > 0 && N[i].t0 > t) i--;
  while (i < N.length - 1 && N[i].t1 <= t) i++;
  K.ci = i;
  return N[i] && N[i].t0 <= t && t < N[i].t1 ? i : -1;
}
function kNext(t) { const N = K.arr.notes; for (let i = Math.max(0, K.ci - 1); i < N.length; i++) if (N[i].t0 > t) return i; return -1; }
function kPitch(m) {
  if (!K.playing || !S.ctx) return;
  const st = S.ctx.currentTime - K.t0 - K.L, N = K.arr.notes;
  let tg = -1;
  for (let i = Math.max(0, K.si - 2); i < N.length; i++) { if (N[i].t0 > st) break; if (st < N[i].t1) { tg = i; break; } }
  let mm = null;
  if (m != null) { const ref = tg >= 0 ? N[tg].m : K.arr.center; mm = m + 12 * Math.round((ref - m) / 12); }
  K.pts.push([st, mm, tg, m]);
  if (mm != null) { K.lastM = mm; K.lastMT = performance.now(); K.lastTg = tg; K.lastSt = st; }
}
function kJudge(n) {
  const len = n.t1 - n.t0;
  if (len < 0.22 || !K.mic) return { r: 'skip' };
  const a = n.t0 + Math.min(0.12, len * 0.25), b = n.t1 + 0.06, P = K.pts, ds = [], ts = [];
  let tot = 0;
  for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; if (p[0] < a) break; if (p[0] > b) continue; tot++; if (p[1] != null) { const v = p[3] != null ? p[3] + 12 * Math.round((n.m - p[3]) / 12) : p[1]; ds.push((v - n.m) * 100); ts.push(p[0]); } }
  if (!tot || ds.length / tot < 0.3) return { r: 'miss' };
  const dev = median(ds), out = { r: Math.abs(dev) <= 20 ? 'tam' : dev < 0 ? 'lo' : 'hi', dev: dev, near: Math.abs(dev) <= 50 };
  if (len >= 1.5 && ds.length >= 20) {
    const q = Math.floor(ds.length * 0.35), first = [], last = [];
    for (let i = 0; i < ds.length; i++) { if (ts[i] < a + (b - a) * 0.35) first.push(ds[i]); else if (ts[i] > b - (b - a) * 0.35) last.push(ds[i]); }
    if (first.length >= 5 && last.length >= 5 && q) out.drop = median(last) - median(first);
  }
  return out;
}
function kCount(upTo) {
  let n = 0, ok = 0, tam = 0;
  K.arr.notes.forEach((x, i) => { const r = K.res[i]; if (!r || r.r === 'skip' || x.t1 > upTo) return; n++; if (r.r === 'tam') tam++; if (r.r === 'tam' || r.near) ok++; });
  return { n: n, ok: ok, tam: tam };
}
function kScore() {
  const N = K.arr.notes, sNow = S.ctx.currentTime - K.t0 - K.L;
  let ch = false;
  while (K.si < N.length && N[K.si].t1 + 0.18 < sNow) { K.res[K.si] = kJudge(N[K.si]); K.si++; ch = true; }
  if (ch && K.mic) { const c = kCount(1e9); $('#kScore').textContent = c.ok + '/' + c.n + ' doğru'; }
  while (K.pi < K.pts.length && K.pts[K.pi][0] < sNow - 9) K.pi++;
}
function kFrame() {
  if (!K.playing) { K.raf = 0; return; }
  K.raf = requestAnimationFrame(kFrame);
  if (document.hidden) return;
  if (K.ytMode) kYtClock();
  const t = kNow();
  kScore();
  kLiveSync(t);
  kTapUI(t);
  kUI(t);
  kDraw(t);
  if (t > K.arr.dur && !K.ytMode) kFinish(false);
}
function kVerdict(t, c) { const v = $('#kVerdict'); if (v._t === t && v._c === c) return; v.textContent = t; v.className = 'verdict' + (c ? ' ' + c : ''); v._t = t; v._c = c; }
function kNeedle(c) { const n = $('#kNeedle'); if (c == null) { n.classList.add('off'); return; } n.classList.remove('off'); n.style.left = (50 + Math.max(-50, Math.min(50, c))) + '%'; }
function kUI(t) {
  const now = performance.now(), N = K.arr.notes, B = K.arr.B;
  const cur = kAt(t), nx = cur >= 0 ? -1 : kNext(t);
  const show = cur >= 0 ? cur : nx;
  if (now - K.uiT > 50) {
    K.uiT = now;
    $('#kTime').textContent = fmtDur(Math.max(0, t)) + ' / ' + fmtDur(K.ytMode ? Math.max(K.arr.dur, kYtDur()) : K.arr.dur);
    if (show >= 0 && (cur >= 0 || N[show].t0 - t < 4)) {
      const p = D.parts(N[show].m);
      $('#kLab').textContent = cur >= 0 ? 'Şimdi söyle' : 'Sıradaki';
      $('#kName').textContent = p.name; $('#kOct').textContent = p.oct;
      $('#kNote').classList.toggle('off', cur < 0);
    } else { $('#kLab').textContent = t < 0 || show < 0 ? '' : show === 0 ? 'Giriş' : 'Ara'; $('#kName').textContent = '—'; $('#kOct').textContent = ''; $('#kNote').classList.add('off'); }
    const fresh = cur >= 0 && K.lastM != null && now - K.lastMT < 180 && K.lastTg === cur && K.lastSt - N[cur].t0 > 0.1;
    if (K.mic && fresh) {
      const c = (K.lastM - N[cur].m) * 100, a = Math.abs(c);
      kNeedle(c);
      if (a <= 20) kVerdict('Tam ✓', 'ok');
      else if (a <= 100) kVerdict(c < 0 ? 'Biraz alçak, yükselt' : 'Biraz yüksek, alçalt', c < 0 ? 'lo' : 'hi');
      else kVerdict(Math.round(a / 100) + ' yarım ses ' + (c < 0 ? 'alçak' : 'yüksek'), c < 0 ? 'lo' : 'hi');
    } else {
      kNeedle(null);
      if (!$('#kTap').hidden) kVerdict('İlk sözü bekle', '');
      else if (cur >= 0) kVerdict(K.mic ? 'Söyle!' : 'Mikrofon kapalı', '');
      else if (nx >= 0 && N[nx].first && N[nx].t0 - t <= 3.2 * B && !(K.song.user && !K.song.anch)) kVerdict('Hazırlan', '');
      else if (nx >= 0 && t > 0 && N[nx].t0 - t < 2.5) kVerdict('Nefes al', '');
      else if (nx < 0 && t > 0) kVerdict(K.ytMode ? (K.rec ? 'Notalar bitti, kayıt sürüyor' : 'Notalar bitti') : 'Bitti, dinle', '');
      else kVerdict(t < 0 ? 'Başlıyor…' : 'Müzik çalıyor, dinle', '');
    }
    const cd = $('#kCount');
    if (nx >= 0 && N[nx].first && N[nx].t0 - t > 0 && N[nx].t0 - t <= 3 * B && !(K.song.user && !K.song.anch)) { cd.hidden = false; const v = String(Math.ceil((N[nx].t0 - t) / B - 0.001)); if (cd.textContent !== v) cd.textContent = v; }
    else cd.hidden = true;
  }
  let li = -1;
  for (let i = 0; i < K.arr.lines.length; i++) if (K.arr.lines[i].t0 - 0.12 <= t) li = i;
  const Lc = K.arr.lines[li];
  if (li < 0 || (Lc && t > Lc.t1 + 0.3 && K.arr.lines[li + 1])) li = li + 1;
  kLyrics(li, t);
}
function kLyrics(li, t) {
  const Ls = K.arr.lines;
  if (li < 0) li = 0;
  if (K.song && K.song.user) {
    if (li !== K.li) { const nx = Ls[li + 1]; $('#kLine').textContent = Ls.length ? 'Cümle ' + Math.min(li + 1, Ls.length) + ' / ' + Ls.length : ''; $('#kNext').textContent = nx ? 'Sonraki cümle ' + fmtDur(nx.t0) : 'Son cümle'; K.li = li; }
    return;
  }
  if (li !== K.li) {
    const L = Ls[li], nx = Ls[li + 1];
    $('#kLine').innerHTML = L ? L.syl.map((s, j) => '<span class="sy" data-j="' + j + '">' + esc(s.txt) + '</span>' + (s.end ? ' ' : '')).join('') : '';
    $('#kNext').textContent = nx ? nx.txt : '';
    K.li = li; K.sj = -2;
  }
  const L = Ls[li];
  if (!L || t == null) return;
  let sj = -1;
  for (let j = 0; j < L.syl.length; j++) if (K.arr.notes[L.syl[j].ni].t0 - 0.05 <= t) sj = j;
  if (sj === K.sj) return;
  K.sj = sj;
  const end = K.arr.notes[L.n1].t1;
  $('#kLine').querySelectorAll('.sy').forEach((el, j) => { el.className = 'sy' + (j < sj || (j === sj && t > end) ? ' on' : j === sj ? ' on cur' : ''); });
}
function kRR(g, x, y, w, h, r) { r = Math.max(0, Math.min(r, w / 2, h / 2)); g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function kDraw(t) {
  const c = cvx($('#kRoll'));
  if (!c || !K.arr) return;
  const dpr = c.dpr, gut = 62 * dpr, tw = c.w - gut, W = tw / dpr < 520 ? 6.5 : 9, past = W * 0.3, x0 = t - past, N = K.arr.notes;
  let lo = K.arr.lo - 1.6, hi = K.arr.hi + 1.6;
  const maxSpan = Math.max(10, Math.min(16, c.h / dpr / 18));
  if (hi - lo > maxSpan) {                       // wide songs: the view follows the notes on screen
    let a = 1e9, b = -1e9;
    for (const n of N) { if (n.t1 < x0) continue; if (n.t0 > x0 + W) break; a = Math.min(a, n.m); b = Math.max(b, n.m); }
    let cen = a <= b ? (a + b) / 2 : K.vc != null ? K.vc : (lo + hi) / 2;
    cen = Math.max(lo + maxSpan / 2, Math.min(hi - maxSpan / 2, cen));
    K.vc = K.vc == null || !K.playing ? cen : K.vc + (cen - K.vc) * 0.06;
    lo = K.vc - maxSpan / 2; hi = K.vc + maxSpan / 2;
  } else K.vc = null;
  const X = s => gut + ((s - x0) / W) * tw, g = c.g;
  const Y = paintGrid(c, lo, hi, null), rh = c.h / (hi - lo);
  const cur = t >= 0 ? kAt(t) : -1;
  for (let i = 0; i < N.length; i++) {
    const n = N[i];
    if (n.t1 < x0) continue;
    if (n.t0 > x0 + W) break;
    const xa = X(n.t0) + 1.5 * dpr, xb = Math.max(xa + 10 * dpr, X(n.t1) - 1.5 * dpr), hh = Math.max(9 * dpr, rh * 0.64), yc = Y(n.m);
    const r = K.res[i];
    let fill, stroke = null;
    if (r && r.r !== 'skip') fill = r.r === 'tam' ? 'rgba(67,227,154,.9)' : r.r === 'lo' ? 'rgba(138,184,255,.9)' : r.r === 'hi' ? 'rgba(255,173,94,.9)' : 'rgba(255,255,255,.13)';
    else if (i === cur) fill = '#ffffff';
    else if (n.t1 <= t) fill = 'rgba(255,255,255,.3)';
    else { fill = 'rgba(255,255,255,.2)'; stroke = 'rgba(255,255,255,.8)'; }
    kRR(g, xa, yc - hh / 2, xb - xa, hh, Math.min(hh / 2, 7 * dpr));
    g.fillStyle = fill; g.fill();
    if (stroke) { g.lineWidth = 1.5 * dpr; g.strokeStyle = stroke; g.stroke(); }
    if (r && r.r === 'miss') { g.lineWidth = 1.5 * dpr; g.strokeStyle = 'rgba(255,255,255,.45)'; g.stroke(); }
  }
  const xn = X(Math.max(t, x0));
  g.fillStyle = 'rgba(255,255,255,.95)';
  g.fillRect(xn - dpr, 0, 2 * dpr, c.h);
  const pts = [], cols = [];
  for (let i = K.pi; i < K.pts.length; i++) {
    const p = K.pts[i];
    if (p[0] < x0 - 0.3) continue;
    pts.push([X(p[0]), p[1] == null ? null : Y(p[1]), p[1]]);
    cols.push(p[1] == null ? null : p[2] >= 0 ? colOf(p[1], N[p[2]].m) : 'rgba(233,238,247,.6)');
  }
  paintTrail(c, pts, null, 0, cols);
  if (pts.length) {
    const lp = pts[pts.length - 1];
    if (lp[1] != null && performance.now() - K.lastMT < 200) { g.fillStyle = cols[cols.length - 1] || '#fff'; g.beginPath(); g.arc(lp[0], lp[1], 7 * dpr, 0, 7); g.fill(); }
  }
  g.fillStyle = '#0c1526';
  g.fillRect(0, 0, gut, c.h);
  g.fillStyle = 'rgba(255,255,255,.12)';
  g.fillRect(gut - dpr, 0, dpr, c.h);
  g.font = '700 ' + 15 * dpr + 'px Inter, system-ui, sans-serif';
  g.textBaseline = 'middle';
  const cm = cur >= 0 ? N[cur].m : null, placed = [];
  const order = K.arr.pitches.filter(m => m > lo + 0.4 && m < hi - 0.4).sort((a, b) => (b === cm) - (a === cm) || D.isSharp(a) - D.isSharp(b) || a - b);
  for (const m of order) {
    const yc = Y(m), txt = D.nameOf(m), lw = g.measureText(txt).width, on = m === cm;
    if (placed.some(y => Math.abs(y - yc) < 19 * dpr)) continue;
    placed.push(yc);
    if (on) { g.fillStyle = '#fff'; kRR(g, 4 * dpr, yc - 11 * dpr, Math.min(gut - 8 * dpr, lw + 12 * dpr), 22 * dpr, 6 * dpr); g.fill(); }
    g.fillStyle = on ? '#0c1526' : '#e9eef7';
    g.fillText(txt, 10 * dpr, yc + 0.5 * dpr);
  }
}
$('#kRoll')._draw = () => { if (!K.playing && K.arr) kDraw(K.idleT); };

/* ---- bitiş, sonuç, kayıt ---- */
function kFinish(user) {
  if (!K.playing) return;
  K.playing = false;
  clearInterval(K.timer); K.timer = 0;
  const ctx = S.ctx, g = K.g, tEnd = kNow();
  K.g = null; K.bg = null;
  if (g && ctx) {
    try { g.master.gain.setTargetAtTime(0, ctx.currentTime, user ? 0.03 : 0.25); } catch (e) {}
    const ns = Array.from(K.nodes);
    setTimeout(() => { ns.forEach(n => { try { n.stop(); } catch (e) {} }); try { g.comp.disconnect(); } catch (e) {} }, user ? 200 : 1600);
  }
  K.t0r = K.ytMode && K.yc.on && K.yc.t0p != null ? K.yc.t0p : K.t0;
  if (K.ytMode) { kYtPause(); K.ytMode = false; }
  K.arr.notes.forEach((n, i) => { if (!K.res[i] && n.t1 <= tEnd + 0.05) K.res[i] = kJudge(n); });
  const fix = K.song.user && K.mic ? kAutoSync(tEnd) : '';
  const sum = kSummary(tEnd);
  kRecStop(sum);
  setTimeout(() => { if (!K.playing && S.stream && S.view !== 'sing') stopMic(); }, 900);
  wake(false);
  kIdle();
  kTonUI();
  kDraw(K.idleT);
  if (K.mic && sum.n >= 4) { kShowRes(sum); if (fix) $('#kIns').textContent += ' ' + fix; }
  else if (K.mic && user) toast('Sonuç için en az birkaç nota söylemek gerek.');
  if (fix && !(K.mic && sum.n >= 4)) toast(fix, 6000);
}
function kSummary(tEnd) {
  const N = K.arr.notes, c = kCount(tEnd + 0.05), lines = [];
  let lo = 0, hi = 0, drops = 0, longs = 0;
  K.arr.lines.forEach((L, li) => {
    let n = 0, ok = 0, lw = 0, hg = 0;
    for (let i = L.n0; i <= L.n1; i++) {
      const r = K.res[i];
      if (!r || r.r === 'skip' || N[i].t1 > tEnd + 0.05) continue;
      n++;
      if (r.r === 'tam' || r.near) ok++;
      if (r.r === 'lo') lw++; if (r.r === 'hi') hg++;
      if (r.drop != null) { longs++; if (r.drop < -20) drops++; }
    }
    lo += lw; hi += hg;
    if (n) lines.push({ li: li, txt: L.txt, n: n, ok: ok, lo: lw, hi: hg, t0: L.t0 });
  });
  return { n: c.n, ok: c.ok, tam: c.tam, lines: lines, lo: lo, hi: hi, drops: drops, longs: longs };
}
function kShowRes(s) {
  const p = Math.round((s.ok / s.n) * 100);
  $('#kRes').hidden = false;
  $('#kPct').textContent = '%' + p;
  $('#kSum').textContent = s.n + ' notanın ' + ek(s.ok) + ' doğru, ' + ek(s.tam) + ' tam yerinde';
  $('#kLines').innerHTML = s.lines.map(L => '<div class="krow2"><span class="kt">' + esc(L.txt || (L.li + 1) + '. cümle · ' + fmtDur(L.t0)) + '</span><span class="tbar"><i style="width:' + Math.round((L.ok / L.n) * 100) + '%"></i></span><b>' + L.ok + '/' + L.n + '</b></div>').join('');
  const ins = [];
  const noTon = K.song.user && kSrc(K.song) === 'yt';
  const gd = kGuidePref();
  if (p >= 85) ins.push(noTon ? (gd ? 'Çok iyi! Şimdi melodi sesini kapatıp dene.' : 'Çok iyi!') : gd ? 'Çok iyi! Şimdi melodi sesini kapatıp dene ya da “Ton +” düğmesine bir kez bas.' : 'Çok iyi! “Ton +” düğmesine bir kez basıp tekrar dene, seni biraz zorlasın.');
  const w = s.lines.filter(L => L.n >= 3).sort((a, b) => a.ok / a.n - b.ok / b.n)[0];
  if (w && w.ok / w.n < 0.75) ins.push('En çok zorlandığın yer: ' + (w.txt ? '“' + w.txt + '” satırı' : (w.li + 1) + '. cümle') + ' (' + fmtDur(w.t0) + '). ' + (w.lo > w.hi ? 'Orada çoğunlukla alçak kaldın. ' : w.hi > w.lo ? 'Orada çoğunlukla yüksek kaldın. ' : '') + (gd ? 'Orayı melodiyi dinleyerek bir kez daha dene.' : 'Melodi sesini açıp orayı bir kez daha dene.'));
  else if (s.lo > s.hi * 1.5 && s.lo >= 3) ins.push('Kaçan notaların çoğunda biraz alçak kaldın: notaya bir tık yukarıdan gir.');
  else if (s.hi > s.lo * 1.5 && s.hi >= 3) ins.push('Kaçan notaların çoğunda biraz yüksek kaldın: notaya rahat, zorlamadan gir.');
  if (s.longs >= 2 && s.drops / s.longs >= 0.5) ins.push('Uzun notaların sonunda sesin düşüyor: notayı bitirirken nefesi karından destekle.');
  $('#kIns').textContent = ins.join(' ') || (gd ? 'Dengeli söyledin. Bir tur da melodi sesi kapalı dene.' : noTon ? 'Dengeli söyledin.' : 'Dengeli söyledin. “Ton +” ile bir basamak yukarı dene.');
  const best = LS.get('kBest', {});
  if (best[K.song.id] == null || p > best[K.song.id]) { const isNew = best[K.song.id] != null; best[K.song.id] = p; LS.set('kBest', best); if (isNew) $('#kIns').textContent = 'Yeni rekor! ' + $('#kIns').textContent; }
  setTimeout(() => $('#kRes').scrollIntoView({ behavior: 'smooth', block: 'start' }), 120);
}
function kRecStart() {
  const mime = pickMime();
  if (mime === null || !S.stream) return;
  let rec;
  try { rec = new MediaRecorder(S.stream, mime ? { mimeType: mime, audioBitsPerSecond: 128000 } : undefined); }
  catch (e) { try { rec = new MediaRecorder(S.stream); } catch (e2) { return; } }
  K.chunks = [];
  rec.ondataavailable = e => { if (e.data && e.data.size) K.chunks.push(e.data); };
  try { rec.start(1000); } catch (e) { return; }
  K.rec = rec; K.recCtx0 = S.ctx.currentTime; K.recT0 = Date.now();
}
function kRecStop(sum) {
  const r = K.rec;
  K.rec = null;
  if (!r) return;
  const meta2 = { song: K.song, shift: K.shift, arr: K.arr, res: K.res.slice(), off: (K.t0r != null ? K.t0r : K.t0) + K.outLat - K.recCtx0, t0: K.recT0, sum: sum, yt: K.song.user ? K.song.yt || '' : '' };
  let done = false;
  const fin = () => { if (done) return; done = true; kSave(r, meta2); };
  r.onstop = fin;
  try { if (r.state !== 'inactive') r.stop(); else fin(); } catch (e) { fin(); }
  setTimeout(fin, 4000);
}
async function kSave(r, x) {
  const type = r.mimeType || (K.chunks[0] && K.chunks[0].type) || 'audio/mp4';
  const blob = new Blob(K.chunks, { type: type });
  K.chunks = [];
  const dur = (Date.now() - x.t0) / 1000;
  if (!blob.size || dur < 8) { if (blob.size) toast('Kayıt çok kısaydı, saklanmadı.'); return; }
  const take = {
    id: 't' + Date.now(), created: x.t0, title: x.song.title, dur: dur, mime: type, size: blob.size, src: 'kar', mix: false,
    backing: { kind: 'kar', name: x.song.title }, target: null, blob: blob, stats: null, hop: 0.01, track: new Int16Array(0),
    kar: {
      song: x.song.id, title: x.song.title, shift: x.shift, off: Math.round(x.off * 1000) / 1000, yt: x.yt || undefined, n: x.sum.n, ok: x.sum.ok, tam: x.sum.tam,
      range: kRangeTxt(x.song, x.shift),
      notes: x.arr.notes.map((n, i) => ({ t0: Math.round(n.t0 * 1000) / 1000, t1: Math.round(n.t1 * 1000) / 1000, m: n.m, r: x.res[i] ? x.res[i].r : null, d: x.res[i] && x.res[i].dev != null ? Math.round(x.res[i].dev) : null }))
    }
  };
  try { await DB.put('takes', take); persist(); } catch (e) { toast('Kayıt telefona yazılamadı.', 0, { label: 'Paylaş', fn: () => shareBlob(blob, take) }); return; }
  S.takes.push(meta(take));
  renderTakes();
  K.lastTake = take.id;
  $('#kOpen').hidden = false;
  let ana = null;
  try { ana = await analyzeBlob(blob); } catch (e) { ana = null; }
  if (ana) {
    take.hop = ana.hop; take.track = encTrack(ana.track); take.stats = ana.stats; if (ana.dur) take.dur = ana.dur;
    try { await DB.put('takes', take); } catch (e) {}
    const i = S.takes.findIndex(q => q.id === take.id);
    if (i >= 0) S.takes[i] = meta(take);
    renderTakes();
  }
}

/* ---- senin şarkıların (yalnız bu telefonda) ---- */
// notes: [[t0, t1, m], ...] in seconds of the backing file, original key
function kArrangeU(song, shift) {
  const off = song.off || 0, raw = song.notes, notes = [], lines = [], ev = [];
  let l0 = 0;
  const mkLine = (a, b) => ({ v: 0, li: lines.length, syl: [], txt: '', n0: a, n1: b, t0: raw[a][0] + off, t1: raw[b][1] + off });
  for (let i = 0; i < raw.length; i++) {
    const [t0, t1, m] = raw[i], gap = i ? t0 - raw[i - 1][1] : 1e9;
    if (i && gap > 0.9) { lines.push(mkLine(l0, i - 1)); l0 = i; }
    const mk = m + shift + (song.key || 0);
    notes.push({ t0: t0 + off, t1: t1 + off, m: mk, s: -1, v: 0, first: gap > 4, line: lines.length });
    ev.push({ b: t0 + off, d: t1 - t0, k: 'g', m: mk });
  }
  if (raw.length) lines.push(mkLine(l0, raw.length - 1));
  let lo = 999, hi = -999;
  for (const n of notes) { lo = Math.min(lo, n.m); hi = Math.max(hi, n.m); }
  const pitches = Array.from(new Set(notes.map(n => n.m))).sort((a, b) => a - b);
  return { ev: ev, notes: notes, lines: lines, B: 1, dur: kUserDur(song), lo: lo, hi: hi, pitches: pitches, center: (lo + hi) / 2, user: true };
}
function kUserDur(song) {
  const last = song.notes.length ? song.notes[song.notes.length - 1][1] + (song.off || 0) : 0, full = song.dur || 0;
  return full ? Math.min(full, last + 4) : last + 4;
}
function kBkUI() { const y = !K.song.audio && K.song.yt; $('#kBkName').textContent = K.song.audio ? (K.song.audioName || 'Seçildi') : y ? 'YouTube: ' + (K.song.ytName || 'video') : 'Seçilmedi'; $('#kBkPick').textContent = K.song.audio ? 'Değiştir' : 'Dosya seç'; }
function kSyncUI() {
  const s = K.song, o = Math.round((s.off || 0) * 10) / 10;
  $('#kSyncTxt').textContent = !s.anch ? 'ayarlanmadı, ilk sözde dokun' : !o ? 'olduğu gibi' : 'çubuklar ' + kSec(o) + ' sn ' + (o > 0 ? 'geç' : 'erken');
  $('#kReAnch').hidden = !s.anch;
}
function kReady() { if (kSrc(K.song) === 'yt') return K.ytOk; const u = K.ub; return !!(u && u.id === K.song.id && u.buf && !u.busy && u.shift === K.shift); }
function kGoUI() {
  const b = $('#kGo');
  if (!K.song || !K.song.user) { b.textContent = '▶ Başla'; b.disabled = false; return; }
  const u = K.ub;
  if (kSrc(K.song) === 'yt') { if (K.ytErr) { b.textContent = '♪ Altyapı dosyasını seç'; b.disabled = false; } else { b.textContent = K.ytOk ? '▶ Başla' : 'Video açılıyor…'; b.disabled = !K.ytOk; } return; }
  if (!K.song.audio) { b.textContent = '♪ Altyapı dosyasını seç'; b.disabled = false; return; }
  if (!u || u.busy === 'dec') { b.textContent = 'Altyapı açılıyor…'; b.disabled = true; return; }
  if (u.busy === 'err') { b.textContent = '♪ Başka dosya seç'; b.disabled = false; return; }
  if (u.busy === 'pv' || u.busy === 'wait') { b.textContent = 'Ton hazırlanıyor ' + Math.round((u.p || 0) * 100) + '%'; b.disabled = true; return; }
  b.textContent = '▶ Başla'; b.disabled = !kReady();
}
async function kPrepAudio() {
  const s = K.song;
  if (!s || !s.user) return;
  if (!s.audio) { kGoUI(); return; }
  if (K.ub && K.ub.id === s.id && K.ub.audio === s.audio && K.ub.base && K.ub.base.duration >= Math.min(s.dur || 1e9, kUserDur(s) + 0.4)) { kPrepShift(); return; }
  if (K.ub) kStopJob(K.ub);
  const my = K.ub = { id: s.id, audio: s.audio, base: null, buf: null, shift: 0, busy: 'dec', p: 0, w: null };
  kGoUI();
  try {
    const ctx = ensureCtx(), data = await s.audio.arrayBuffer();
    const full = await new Promise((res, rej) => { const q = ctx.decodeAudioData(data, res, rej); if (q && q.then) q.then(res, rej); });
    if (K.ub !== my) return;
    if (Math.abs((s.dur || 0) - full.duration) > 0.05) { s.dur = full.duration; DB.put('songs', s).catch(() => {}); }
    const need = Math.min(full.duration, kUserDur(s) + 30);
    let base = full;
    if (need < full.duration - 1) {
      base = ctx.createBuffer(full.numberOfChannels, Math.ceil(need * full.sampleRate), full.sampleRate);
      for (let c = 0; c < full.numberOfChannels; c++) base.copyToChannel(full.getChannelData(c).subarray(0, base.length), c);
    }
    my.base = base; my.busy = null;
    if (K.song === s && !K.playing) { K.arr = kArr(s, K.shift); kIdle(); renderSongs(); }
    kPrepShift();
  } catch (e) {
    if (K.ub !== my) return;
    my.busy = 'err'; kGoUI();
    toast('Bu dosya açılamadı. Başka bir ses dosyası seç (mp3, m4a ya da wav).', 6000);
  }
}
function kStopJob(u) { if (u && u.w) { try { u.w.terminate(); } catch (e) {} u.w = null; } }
let kPVu = null;
function kPVUrl() { if (!kPVu) kPVu = URL.createObjectURL(new Blob([$('#pvSrc').textContent], { type: 'text/javascript' })); return kPVu; }
function kPrepShift() {
  const my = K.ub;
  if (!my || !my.base || my.id !== (K.song && K.song.id)) return;
  const sh = K.shift;
  kStopJob(my);
  if (!sh) { my.buf = my.base; my.shift = 0; my.busy = null; kGoUI(); return; }
  if (my.buf && my.buf !== my.base && my.shift === sh) { my.busy = null; kGoUI(); return; }
  const base = my.base, nch = base.numberOfChannels, out = S.ctx.createBuffer(nch, base.length, base.sampleRate);
  let w;
  try { w = new Worker(kPVUrl()); } catch (e) { my.busy = 'err'; kGoUI(); toast('Ton değiştirme bu telefonda çalışmadı.', 5000); return; }
  my.w = w; my.busy = 'pv'; my.p = 0; my.buf = null; kGoUI();
  let ch = 0;
  const next = () => { const x = base.getChannelData(ch).slice(); w.postMessage({ id: ch, x: x, semis: sh }, [x.buffer]); };
  w.onmessage = e => {
    if (K.ub !== my || my.w !== w) return;
    const d = e.data;
    if (d.p != null) { my.p = (ch + d.p) / nch; kGoUI(); return; }
    out.copyToChannel(d.out, ch);
    if (++ch < nch) { next(); return; }
    w.terminate(); my.w = null; my.buf = out; my.shift = sh; my.busy = null; kGoUI();
  };
  w.onerror = () => { if (my.w !== w) return; kStopJob(my); my.busy = 'err'; kGoUI(); toast('Ton değiştirilemedi. Tonu sıfıra alıp tekrar dene.', 5000); };
  next();
}
function kSrc(s) { return s && s.user ? (s.audio ? 'file' : s.yt ? 'yt' : null) : 'synth'; }
function kModeUI() {
  const yt = kSrc(K.song) === 'yt';
  $('#kPlay').classList.toggle('ytmode', yt);
  $('#kYtWrap').hidden = !yt;
  $('#kYtErr').hidden = true;
  if (yt) kYtLoad(K.song.yt);
}
async function kYtLoad(id) {
  K.ytErr = false;
  if (K.yt && K.ytId === id && K.ytOk) { kGoUI(); return; }
  K.ytOk = false; kGoUI();
  try { await ytReady(); } catch (e) { kYtFail('YouTube açılamadı. İnternet bağlantını kontrol et.'); return; }
  if (K.yt && K.yt.cueVideoById) { K.ytId = id; try { K.yt.cueVideoById(id); } catch (e) {} K.ytOk = true; kGoUI(); return; }
  K.ytId = id;
  K.yt = new window.YT.Player('kYtHolder', {
    videoId: id, host: 'https://www.youtube-nocookie.com',
    playerVars: { playsinline: 1, rel: 0, modestbranding: 1 },
    events: {
      onReady: () => { K.ytOk = true; kGoUI(); kYtTitle(); },
      onStateChange: e => { kYtTitle(); if (e.data === 1 && !K.playing && S.view === 'kar' && !$('#kPlay').hidden && kSrc(K.song) === 'yt') kStart(true); if (e.data === 0 && K.playing && K.ytMode) kFinish(false); },
      onError: e => { const c = e && e.data; kYtFail(c === 101 || c === 150 ? 'Bu videonun sahibi başka sitelerde oynatmayı kapatmış. Altyapıyı dosya olarak seçebilirsin.' : c === 100 ? 'Video bulunamadı ya da kaldırılmış.' : 'Video oynatılamadı.'); }
    }
  });
}
function kYtFail(msg) {
  K.ytOk = false; K.ytErr = true;
  const e = $('#kYtErr'), link = K.song && K.song.yt ? ' <a href="https://www.youtube.com/watch?v=' + esc(K.song.yt) + '" target="_blank" rel="noopener">YouTube’da aç</a>' : '';
  e.innerHTML = esc(msg) + link; e.hidden = false;
  kGoUI();
}
function kYtTitle() {
  try {
    const d = K.yt.getVideoData && K.yt.getVideoData(), s = K.song;
    if (d && d.title && s && s.user && s.yt && s.ytName !== d.title) { s.ytName = d.title; DB.put('songs', s).catch(() => {}); kBkUI(); }
  } catch (e) {}
}
function kYtPause() { try { if (K.yt && K.yt.pauseVideo) K.yt.pauseVideo(); } catch (e) {} }
// song clock follows the video: song time = video time (what is heard now).
// getCurrentTime() can be smooth or move in steps (0.25–1 s), so only fresh values steer the clock.
function kYtClock() {
  const now = S.ctx.currentTime, c = K.yc;
  let st = -1, tv = 0;
  try { st = K.yt.getPlayerState(); tv = +K.yt.getCurrentTime() || 0; } catch (e) {}
  if (st !== 1) { K.t0 = now - (c.on ? tv : -0.5) - K.outLat; c.re = true; return; }   // paused, buffering, ad, not started: hold
  const t0n = now - tv - K.outLat;
  if (tv !== c.tv) { c.tv = tv; c.at = now; }
  else if (!c.re) { if (now - c.at > 1.5) K.t0 = t0n; return; }                       // video time stuck: hold there
  K.ytLast = tv;
  if (c.re) { K.t0 = t0n; c.s = [t0n]; c.re = false; c.on = true; c.t0p = K.t0; return; }
  c.s.push(t0n); if (c.s.length > 9) c.s.shift();
  const r = c.s.slice(-3);
  if (r.length === 3 && Math.min(...r.map(x => Math.abs(x - K.t0))) > 0.25 && Math.max(...r) - Math.min(...r) < 0.15) { K.t0 = median(r); c.s = r; }  // seek or ad end
  else K.t0 += (median(c.s) - K.t0) * 0.2;
  c.t0p = K.t0;
}
function kYtDur() { try { return +K.yt.getDuration() || 0; } catch (e) { return 0; } }
// move the bars by d seconds (and k semitones); works while playing too
function kReplan(d, k, how, keep) {
  const s = K.song;
  s.off = Math.round(((s.off || 0) + d) * 100) / 100;
  if (k) s.key = (s.key || 0) + k;
  if (how) { s.anch = how; s.synced = true; }
  DB.put('songs', s).catch(() => {});
  K.arr = kArr(s, K.shift);
  kSyncUI(); kTonUI();
  if (!K.playing) { if (!keep) { K.res = []; K.pts = []; kIdle(); } return; }
  const sNow = S.ctx.currentTime - K.t0 - K.L, N = K.arr.notes;
  K.res = N.map(n => n.t1 + 0.18 < sNow ? kJudge(n) : null);
  K.si = K.res.findIndex(r => r == null); if (K.si < 0) K.si = N.length;
  K.ci = 0; K.li = -2; K.sj = -2;
  K.ei = K.arr.ev.findIndex(e => K.t0 + e.b * K.arr.B > S.ctx.currentTime + 0.45); if (K.ei < 0) K.ei = K.arr.ev.length;
  if (K.mic) { const c = kCount(1e9); $('#kScore').textContent = c.ok + '/' + c.n + ' doğru'; }
  if (K.bg && kSrc(s) === 'file' && K.ub && K.ub.buf) {     // backing fade-out follows the new end
    const g = K.bg.gain, now = S.ctx.currentTime, end = K.t0 + K.arr.dur;
    try { g.cancelScheduledValues(now); g.setValueAtTime(0.9, now); if (K.arr.dur < K.ub.buf.duration - 0.3) { g.setValueAtTime(0.9, Math.max(now, end - 3)); g.linearRampToValueAtTime(0.0001, Math.max(now + 0.05, end)); } } catch (e) {}
  }
}
const kSec = v => String(Math.round(Math.abs(v) * 10) / 10).replace('.', ',');
// how well the voice fits the bars moved by d seconds and k semitones (count of matching pitch points)
function kHits(P, N, d, k) {
  let h = 0, j = 0;
  for (const n of N) {
    const a = n.t0 + d + 0.05, b = n.t1 + d, m = n.m + k;
    while (j < P.length && P[j][0] < a) j++;
    for (let i = j; i < P.length && P[i][0] < b; i++) { const c = (((P[i][3] - m) % 12) + 12) % 12; if (c <= 0.5 || c >= 11.5) h++; }
  }
  return h;
}
// wide search: best offset and the best one at least 1 s away (repeating melodies give twin peaks)
function kFitW(P, N, R) {
  const sc = [];
  for (let d = -R; d <= R + 1e-9; d += 0.05) sc.push([d, kHits(P, N, d, 0)]);
  let b = sc[0];
  for (const x of sc) if (x[1] > b[1] || (x[1] === b[1] && Math.abs(x[0]) < Math.abs(b[0]))) b = x;
  let h2 = 0;
  for (const x of sc) if (Math.abs(x[0] - b[0]) >= 1 && x[1] > h2) h2 = x[1];
  let d = b[0], h = b[1];
  for (let e = b[0] - 0.05; e <= b[0] + 0.05 + 1e-9; e += 0.01) { const v = kHits(P, N, e, 0); if (v > h) { h = v; d = e; } }
  return { d: d, h: h, h2: h2, h0: kHits(P, N, 0, 0) };
}
// narrow search around the current timing
function kFitN(P, N, R) {
  let d = 0, h = kHits(P, N, 0, 0);
  const h0 = h;
  for (let e = -R; e <= R + 1e-9; e += 0.02) { const v = kHits(P, N, e, 0); if (v > h || (v === h && Math.abs(e) < Math.abs(d))) { h = v; d = e; } }
  return { d: d, h: h, h0: h0 };
}
function kFitData(tEnd, win) {
  const a = win ? tEnd - win : -1e9;
  return { P: K.pts.filter(p => p[3] != null && p[0] <= tEnd && p[0] >= a - 1.5), N: K.arr.notes.filter(n => n.t1 - n.t0 >= 0.2 && n.t1 <= tEnd - 0.1 && n.t0 >= a) };
}
// a clear single best offset; far moves also have to beat the current timing clearly
const kWideOk = f => f.h >= 80 && f.h >= f.h2 * 1.2 + 10 && (Math.abs(f.d) < 0.3 || f.h >= f.h0 * 1.3 + 20);
// tap at the first sung word: the first bar goes there
function kTapSync() {
  const s = K.song;
  if (!K.playing || !s || !s.user || !s.notes.length) return;
  const d = kNow() - 0.12 - (s.notes[0][0] + (s.off || 0));
  K.tapT = performance.now();
  kReplan(d, 0, 'tap');
  K.anchSt = kNow();
  $('#kTap').hidden = true;
  toast('Tamam, çubukları ilk söze göre ayarladım.', 3500);
}
function kTapUI(t) {
  const s = K.song, b = $('#kTap');
  const show = !!(K.playing && s && s.user && !s.anch && K.arr.notes.length && (!K.ytMode || K.yc.on) && t < Math.max(K.arr.notes[0].t0, 0) + 90);
  if (b.hidden === show) b.hidden = !show;
}
// while singing: the bars follow the voice
function kLiveSync(t) {
  const s = K.song;
  if (!s || !s.user || !K.mic || !K.arr.notes.length) return;
  const now = performance.now();
  if (now - (K.liveT || 0) < 2500) return;
  K.liveT = now;
  if (s.anch) {                                   // fine tuning on the last 25 s, at most every 6 s
    if (now - (K.liveA || 0) < 6000 || now - (K.tapT || 0) < 6000) return;
    const since = t - K.anchSt;
    if (since > 15 && now - (K.liveW || 0) > 8000) {   // a wrong tap (e.g. when the words appeared, not when sung): clearly better timing far away
      K.liveW = now;
      const w = kFitData(t, Math.min(since, 60));
      if (w.P.length >= 200 && w.N.length >= 8) {
        const f = kFitW(w.P, w.N, 30);
        if (Math.abs(f.d) >= 1 && f.h >= 80 && f.h >= f.h0 * 2 + 30 && f.h >= f.h2 * 1.3 + 10) {
          K.liveA = now; kReplan(f.d, 0, 'fit'); K.anchSt = t;
          toast('Çubukları sesine göre yeniden ayarladım (' + kSec(f.d) + ' sn ' + (f.d > 0 ? 'geç' : 'erken') + ').', 4000);
          return;
        }
      }
    }
    const { P, N } = kFitData(t, 25);
    if (P.length < 150 || N.length < 6) return;
    const f = kFitN(P, N, 1);
    if (Math.abs(f.d) >= 0.15 && f.h >= 40 && f.h >= f.h0 * 1.15 + 10) { K.liveA = now; kReplan(f.d, 0, null); }
    return;
  }
  if (t < K.arr.notes[0].t0 + 10 || t > K.arr.notes[K.arr.notes.length - 1].t1 + 5) return;
  const { P, N } = kFitData(t, 60);
  if (P.length < 300 || N.length < 10) return;
  const f = kFitW(P, N, 30);
  if (!kWideOk(f)) return;
  kReplan(f.d, 0, 'fit'); K.anchSt = t;
  if (Math.abs(f.d) >= 0.3) toast('Çubukları sesine göre ayarladım (' + kSec(f.d) + ' sn ' + (f.d > 0 ? 'geç' : 'erken') + ').', 4000);
}
// after a play: refine; returns a sentence or ''
function kAutoSync(tEnd) {
  const s = K.song, { P, N } = kFitData(tEnd + 0.15);
  if (P.length < 250 || N.length < 8) return '';
  let msg = '';
  if (s.anch) {
    const f = kFitN(P, N, 1);
    if (Math.abs(f.d) >= 0.1 && f.h >= 60 && f.h >= f.h0 * 1.08 + 10) { kReplan(f.d, 0, null, true); msg = 'Zamanlamayı sesine göre ' + kSec(f.d) + ' sn ' + (f.d > 0 ? 'geç' : 'erken') + ' aldım.'; }
  } else {
    const f = kFitW(P, N, 30);
    if (kWideOk(f)) { kReplan(f.d, 0, 'fit', true); msg = 'Çubukları sesine göre ayarladım (' + kSec(f.d) + ' sn ' + (f.d > 0 ? 'geç' : 'erken') + ').'; }
  }
  if (s.anch && kSrc(s) === 'yt') {               // a video in another key: only on clear evidence
    const P2 = P, N2 = K.arr.notes.filter(n => n.t1 - n.t0 >= 0.2 && n.t1 <= tEnd + 0.05), h0 = kHits(P2, N2, 0, 0);
    let bk = 0, bh = h0;
    for (let k = -3; k <= 3; k++) { if (!k) continue; const v = kHits(P2, N2, 0, k); if (v > bh) { bh = v; bk = k; } }
    if (bk && bh >= h0 * 1.4 + 30) { kReplan(0, bk, null, true); msg += (msg ? ' ' : '') + 'Notaları videonun tonuna göre ' + Math.abs(bk) + ' yarım ses ' + (bk > 0 ? 'yukarı' : 'aşağı') + ' kaydırdım.'; }
  }
  if (msg) K.res = K.arr.notes.map(n => n.t1 <= tEnd + 0.05 ? kJudge(n) : null);
  return msg ? msg + ' Sonuç buna göre.' : '';
}
async function kLoadUsers() {
  try { K.users = (await DB.all('songs')).sort((a, b) => (a.created || 0) - (b.created || 0)); } catch (e) { K.users = []; }
  renderSongs();
}
// link: ...#k=<base64url meta json>.<base64url varint notes>
function kDecodeLink(str) {
  const m = /[#&?]k=([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)/.exec(str || '');
  if (!m) return null;
  const bytes = x => { x = x.replace(/-/g, '+').replace(/_/g, '/'); while (x.length % 4) x += '='; const b = atob(x), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
  const meta = JSON.parse(new TextDecoder().decode(bytes(m[1]))), u = bytes(m[2]);
  let i = 0;
  const rd = () => { let v = 0, sh = 0, b; do { b = u[i++]; v += (b & 127) * Math.pow(2, sh); sh += 7; } while (b & 128 && i < u.length); return v; };
  const n = rd(), notes = [];
  let t = 0;
  for (let k = 0; k < n; k++) { t += rd() / 100; const d = rd() / 100, mm = u[i++]; notes.push([Math.round(t * 100) / 100, Math.round((t + d) * 100) / 100, mm]); }
  if (!meta.id || !meta.t || !notes.length || i > u.length) return null;
  return { meta: meta, notes: notes };
}
async function kImport(str, quiet) {
  let x = null;
  try { x = kDecodeLink(str); } catch (e) { x = null; }
  if (!x) { toast('Bu link bir şarkı linki değil ya da eksik kopyalanmış.', 5000); return false; }
  const old = K.users.find(s => s.id === x.meta.id) || null, ver = x.meta.v || 1, keep = !!old && ver <= (old.ver || 1);
  if (!quiet && !(await ask('“' + x.meta.t + '” ' + (keep ? 'güncellensin mi? Seçtiğin altyapı ve ayarların kalır.' : old ? 'güncellensin mi? Seçtiğin altyapı kalır, zamanlama baştan ayarlanır.' : 'Karaoke’ye eklensin mi?'), old ? 'Güncelle' : 'Ekle', 'ok'))) return false;
  const rec = {
    id: x.meta.id, user: true, title: x.meta.t, artist: x.meta.a || '', src: x.meta.s || '', notes: x.notes, def: x.meta.d || 0,
    off: keep ? old.off || 0 : x.meta.o || 0, audio: old ? old.audio : null, audioName: old ? old.audioName : '', dur: old ? old.dur : 0,
    yt: x.meta.y || (old ? old.yt : '') || '', ytName: old ? old.ytName || '' : '', key: keep ? old.key || 0 : 0, synced: keep ? !!old.synced : false,
    anch: keep ? old.anch || null : null, gv: old ? !!old.gv : false, created: old ? old.created : Date.now(), ver: old ? Math.max(ver, old.ver || 1) : ver
  };
  try { await DB.put('songs', rec); persist(); } catch (e) { toast('Şarkı telefona kaydedilemedi.', 5000); return false; }
  await kLoadUsers();
  if (K.ub && K.ub.id === rec.id) K.ub = null;
  showView('kar');
  kOpen(rec.id);
  toast((old ? '“' + rec.title + '” güncellendi.' : '“' + rec.title + '” eklendi.') + (!rec.audio && !rec.yt ? ' Şimdi altyapı dosyasını seç.' : rec.anch ? '' : ' Başla’ya bas, ilk söz başlayınca çubukların üstündeki düğmeye dokun.'), 6000);
  return true;
}
function kCheckHash() {
  if (!/[#&?]k=/.test(location.hash)) return;
  const h = location.hash;
  try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
  kImport(h);
}

/* ---- olaylar ---- */
$('#songList').onclick = e => { const b = e.target.closest('.song'); if (b) kOpen(b.dataset.id); };
$('#userList').onclick = e => { const b = e.target.closest('.song'); if (b) kOpen(b.dataset.id); };
$('#kBack').onclick = kClose;
$('#kGo').onclick = () => { if (K.playing) return; if (K.song && K.song.user && ((!K.song.audio && (!K.song.yt || K.ytErr)) || (K.song.audio && K.ub && K.ub.busy === 'err'))) { $('#kFile').click(); return; } kStart(); };
$('#kStop').onclick = () => { if (K.playing) kFinish(true); };
$('#kGuide').onclick = () => {
  const s = K.song;
  if (s && s.user) { s.gv = !s.gv; DB.put('songs', s).catch(() => {}); if (s.gv && !s.anch) toast('Melodi sesi, çubuklar müziğe oturunca başlar.', 4000); }
  else { K.guide = !K.guide; LS.set('kGuide', K.guide); }
  kGuideUI();
};
$('#kDown').onclick = () => kSetShift(-1);
$('#kUp').onclick = () => kSetShift(1);
$('#kRec').checked = LS.get('kRec', true);
$('#kRec').onchange = e => LS.set('kRec', e.target.checked);
$('#kAgain').onclick = () => { $('#kRes').hidden = true; window.scrollTo(0, 0); kStart(); };
$('#kOpen').onclick = () => { if (K.lastTake) openTake(K.lastTake); };
document.addEventListener('visibilitychange', () => { if (document.hidden && K.playing) kFinish(true); });
$('#kBkPick').onclick = () => $('#kFile').click();
$('#kFile').onchange = async e => {
  const f = e.target.files && e.target.files[0], s = K.song;
  e.target.value = '';
  if (!f || !s || !s.user) return;
  s.audio = f; s.audioName = f.name || 'Dosya'; s.dur = 0;
  try { await DB.put('songs', s); persist(); } catch (err) { toast('Dosya telefona kaydedilemedi, yine de çalıyorum.', 5000); }
  if (K.ub) kStopJob(K.ub);
  K.ub = null; kYtPause(); kBkUI(); kModeUI(); kTonUI(); renderSongs(); kPrepAudio();
};
function kNudge(d) {
  const s = K.song;
  if (!s || !s.user) return;
  K.liveA = performance.now();
  kReplan(d, 0, null);
}
$('#kEarly').onclick = () => kNudge(-0.2);
$('#kLate').onclick = () => kNudge(0.2);
$('#kTap').onclick = kTapSync;
$('#kReAnch').onclick = () => {
  const s = K.song;
  if (!s || !s.user) return;
  s.anch = null; s.synced = false;
  DB.put('songs', s).catch(() => {});
  kSyncUI(); kGuideUI();
  toast(K.playing ? 'Videoda ilk söz başlayınca çubukların üstündeki düğmeye dokun.' : 'Başla’ya bas, ilk söz başlayınca çubukların üstündeki düğmeye dokun.', 5000);
};
$('#kDel').onclick = async () => {
  const s = K.song;
  if (!s || !s.user) return;
  if (!(await ask('“' + s.title + '” bu telefondan silinsin mi? Kayıtların silinmez.', 'Sil'))) return;
  try { await DB.del('songs', s.id); } catch (e) {}
  if (K.ub && K.ub.id === s.id) { kStopJob(K.ub); K.ub = null; }
  K.users = K.users.filter(x => x.id !== s.id);
  kClose();
};
$('#kAdd').onclick = async () => {
  let txt = '';
  try { if (navigator.clipboard && navigator.clipboard.readText) txt = await navigator.clipboard.readText(); } catch (e) { txt = ''; }
  if (/[#&?]k=/.test(txt)) { kImport(txt); return; }
  $('#kImpRow').hidden = false; $('#kImp').focus();
};
$('#kImpGo').onclick = async () => { if (await kImport($('#kImp').value)) { $('#kImp').value = ''; $('#kImpRow').hidden = true; } };
if (KAR_ON) window.addEventListener('hashchange', kCheckHash);
