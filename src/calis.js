/* ---------- practice: breath, stairs, long note ---------- */
// The page plays a short tune, then listens to the answer. While the mic is on, an iPhone plays the page at call volume
// (WebKit bugs 236219, 326286), so there the mic is closed before every sound and opened again after it.
// Results live in their own database: nothing here can touch the recordings.
const CDB = idb('ses-studyosu-calis', 1, ['gun']);
const STAIR0 = 49, STAIRS = 14;     // step k starts on STAIR0 + k; the top step reaches La♯4
const HOLD_S = 8;                   // seconds of a long note
const IN = 25, NEAR = 50;           // cents: on the note, right note
const GOLD = '#ffd166';
const TUNES = [                     // one of them a day, semitones above the step
  { n: [0, 2, 4, 5, 7, 5, 4, 2, 0], d: 0.36 },
  { n: [0, 4, 7, 4, 0], d: 0.46 },
  { n: [7, 5, 4, 2, 0], d: 0.42 }
];
const QUIT = { why: 'quit' }, PAUSE = { why: 'pause' }, ENOUGH = { why: 'enough' };   // closed, interrupted, "finish here"
const C = {
  on: false, idle: false, why: null, msg: '', cut: new Set(), hear: null, raf: 0, sc: null, list: [], i: 0,
  days: [], loaded: false, tunes: new Map(), song: null, F: null, opens: []
};

/* waits that can be broken */
function cWait(setup) {
  if (C.why) return Promise.reject(C.why);
  return new Promise((res, rej) => {
    let clean = null, over = false;
    const end = (f, v) => { if (over) return; over = true; C.cut.delete(cut); if (clean) clean(); f(v); };
    const cut = why => end(rej, why);
    C.cut.add(cut);
    clean = setup(v => end(res, v), e => end(rej, e)) || null;
    if (over && clean) clean();
  });
}
function cBreak(why) { C.why = why; for (const f of Array.from(C.cut)) f(why); }
const cSleep = ms => cWait(ok => { const t = setTimeout(ok, ms); return () => clearTimeout(t); });

/* results */
const cDay = ms => dayKey((ms || Date.now()) - 4 * 36e5);    // a day ends at 04:00
const cDayNo = () => { const d = new Date(Date.now() - 4 * 36e5); return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5); };
const cToday = () => C.days.find(d => d.id === cDay()) || null;
const cBest = (key, old) => C.days.reduce((b, d) => (old && d.id === cDay()) ? b : Math.max(b, d[key] || 0), 0);
const cDone = d => !!(d && (d.tam || (d.mer && d.uzun)));
async function cLoad() {
  try { C.days = (await CDB.all('gun')).sort((a, b) => a.id < b.id ? -1 : 1); C.loaded = true; } catch (e) {}
}
async function cPut(fn) {
  if (!C.loaded) await cLoad();
  let d = cToday();
  if (!d) { d = { id: cDay() }; C.days.push(d); }
  fn(d);
  d.at = Date.now();
  if (cDone(d)) {
    LS.set('calisGun', d.id);
    if (!d.bas) { d.bas = C.t0; d.sn = Math.round((d.at - C.t0) / 1000); }     // when today's practice began, how long it took
  }
  try { await CDB.put('gun', d); persist(); } catch (e) { toast('Sonuç telefona yazılamadı.'); }
}
/* A link that opens this page may end with a return address (#f-<id>, #calis-f-<id> or #k=…&f-<id>): the page that keeps the day's plan.
   A finished practice is then written there with one tap. The address is only ever kept on the phone, never in this code. */
function cBack() { const m = /(?:^#|[-&])f-([1-9A-HJ-NP-Za-km-z]{22})$/.exec(location.hash); if (m) LS.set('donus', m[1]); }
const cMsg = d => 'ses-' + d.bas.toString(36) + '-' + Math.min(21600, d.sn).toString(36) + [['f', d.nefes], ['m', d.mer], ['u', d.uzun]].map(([k, v]) => v >= 1 ? '-' + k + Math.floor(v) : '').join('');
function cLink() {
  const to = LS.get('donus', ''), told = LS.get('yazilan', {}), t = cToday();
  if (!to || !cDone(t) || !t.bas || told[t.id] === cMsg(t)) return '';
  let s = cMsg(t);     // days that were not sent yet go along, as many as fit
  for (const d of C.days.slice().reverse()) if (d !== t && cDone(d) && d.bas > Date.now() - 8 * 864e5 && told[d.id] !== cMsg(d) && s.length < 90) s = cMsg(d) + '--' + s;
  return 'https://claude.ai/artifact/' + to + '#haber-' + s;
}
function cLinkUI() { const u = cLink(); for (const a of document.querySelectorAll('.cyaz')) { a.hidden = !u; if (u) a.href = u; } }
document.addEventListener('click', e => {
  const a = e.target.closest('.cyaz');
  if (!a) return;
  const told = {};
  for (const d of C.days) if (d.bas > Date.now() - 9 * 864e5) { const m = cMsg(d); if (a.href.includes(m) || LS.get('yazilan', {})[d.id] === m) told[d.id] = m; }
  LS.set('yazilan', told);
  setTimeout(cLinkUI, 600);
});
function cLearn(notes, devs) {     // how far off each note was, to pick the long notes from the weak ones
  cPut(d => {
    const all = d.nota || (d.nota = {});
    devs.forEach((v, i) => {
      if (v == null || Math.abs(v) > 90) return;
      const o = all[notes[i]] || (all[notes[i]] = [0, 0, 0]);
      o[0]++; o[1] += Math.round(v); o[2] += Math.round(Math.abs(v));
    });
  });
}

/* sound: a soft struck string, made here and played through one <audio>, so the silent switch does not matter */
function cSynth(seq, len) {
  const sr = 24000, x = new Float32Array(Math.ceil(len * sr)), amp = [1, 0.46, 0.3, 0.14, 0.09, 0.05];
  for (const s of seq) {
    const a = Math.round(s.t * sr), hold = Math.round(s.d * sr), rel = Math.round(0.14 * sr), n = Math.min(x.length - a, hold + rel);
    amp.forEach((v, h) => {
      const w = 2 * Math.PI * D.freqOf(s.m) * (h + 1) / sr, c = 2 * Math.cos(w), fall = Math.exp(-(1 + h * 0.6) / (1.4 * sr));
      let y1 = -Math.sin(w), y2 = -Math.sin(2 * w), e = v;
      for (let i = 0; i < n; i++) {
        const y = c * y1 - y2;
        y2 = y1; y1 = y; e *= fall;
        x[a + i] += y * e * Math.min(1, i / 120) * (i < hold ? 1 : 1 - (i - hold) / rel);
      }
    });
  }
  const r = [0.029, 0.043, 0.071].map(t => Math.round(t * sr));      // a little room
  let pk = 0;
  for (let i = x.length - 1; i >= 0; i--) {
    if (i >= r[2]) x[i] += 0.16 * x[i - r[0]] + 0.11 * x[i - r[1]] + 0.07 * x[i - r[2]];
    pk = Math.max(pk, Math.abs(x[i]));
  }
  for (let i = 0; i < x.length; i++) x[i] *= 0.8545 / pk;
  return URL.createObjectURL(wavBlob(x, sr));
}
function cTune(notes, d, last) {
  const key = notes.join() + '|' + d;
  let t = C.tunes.get(key);
  if (!t) {
    const lead = IOS ? 0.3 : 0.08;     // the iPhone needs a moment to go back to the loudspeaker after the mic
    const seq = notes.map((m, i) => ({ m: m, t: lead + i * d, d: i === notes.length - 1 ? last : d * 0.94 }));
    const len = seq[seq.length - 1].t + last + 0.2;
    t = { url: cSynth(seq, len), len: len, at: seq.map(s => s.t) };
    C.tunes.set(key, t);
  }
  return t;
}
function cUnlock() {     // must run inside the tap: later sounds may then start by themselves
  const a = $('#cAudio');
  try { a.src = SILENT; const p = a.play(); if (p && p.catch) p.catch(() => {}); } catch (e) {}
  ensureCtx();
}
const cSkip = () => { const a = $('#cAudio'); if (a.onended) a.onended(); };     // the rest of the tune is not needed
async function cPlay(tune, speed) {
  if (IOS && S.stream) { stopMic(); await cSleep(60); }
  if (!S.stream) audioMode(true);
  const a = $('#cAudio');
  a.defaultPlaybackRate = speed || 1;      // slower, at the same pitch
  a.src = tune.url;
  a.playbackRate = speed || 1;
  C.song = tune;
  try {
    await cWait((ok, no) => {
      const t = setTimeout(ok, tune.len * 1000 / (speed || 1) + 2500);     // 'ended' can get lost
      const bad = msg => { C.msg = msg; C.why = PAUSE; no(PAUSE); };
      a.onended = () => ok();
      a.onerror = () => bad('Ses çalınamadı. Dokun, yeniden çalayım.');
      const p = a.play();
      if (p && p.catch) p.catch(e => { if (e && e.name === 'NotAllowedError') bad('Telefon sesi durdurdu. Dokun, kaldığı yerden sürsün.'); });
      return () => { clearTimeout(t); a.onended = a.onerror = null; a.pause(); };
    });
  } finally { C.song = null; }
}
// Opens the mic if it is closed and hands every frame to fn(raw, m, r, now) until fn returns something.
async function cHear(fn) {
  if (C.why) throw C.why;
  const t0 = performance.now(), was = !!S.stream, ok = await startMic();
  if (C.why) { stopMic(); throw C.why; }
  if (!ok) { C.msg = $('#noMic').textContent || 'Mikrofon açılamadı.'; C.why = PAUSE; throw PAUSE; }
  return cWait((done, no) => {
    let live = false, dead = 0;
    C.hear = (raw, m, r, now, alive) => {
      if (!live) {
        if (r.rms < 1e-6 && now - t0 < 5000) return;      // the first buffers of a fresh mic are empty
        live = true;
        if (!was) C.opens.push(Math.round(now - t0));
      }
      if (alive) dead = 0; else if (!dead) dead = now; else if (now - dead > 4000) { C.msg = 'Mikrofon sustu. Dokun, yeniden açayım.'; C.why = PAUSE; no(PAUSE); return; }
      const v = fn(raw, m, r, now);
      if (v !== undefined) done(v);
    };
    return () => { C.hear = null; };
  });
}

/* screen */
function cSay(t, cls) { const e = $('#cEmir'); e.textContent = t; e.className = 'cemir' + (cls ? ' ' + cls : ''); }
function cNote(t, cls) { const e = $('#cHuk'); e.textContent = t || ''; e.className = 'chuk' + (cls ? ' ' + cls : ''); }
function cNum(n, unit, at) { const e = $('#cSayi'); e.hidden = n == null; if (n == null) return; const k = n + '|' + unit; if (e._k !== k) { e._k = k; e.innerHTML = '<b>' + n + '</b><span>' + esc(unit || '') + '</span>'; } e.className = 'csayi' + (at ? ' ' + at : ''); }
function cBtns(a, b) {     // [label, action, main?]
  [[$('#cB1'), a], [$('#cB2'), b]].forEach(([e, x]) => {
    e.hidden = !x;
    if (!x) return;
    e.textContent = x[0]; e.onclick = x[1]; e.className = 'cbtn' + (x[2] ? ' ana' : '');
  });
}
function cChoice(main, other) {     // waits for a tap: true for the main button
  return cWait(ok => {
    const tap = v => () => { cUnlock(); ok(v); };
    C.idle = true;
    cBtns([main, tap(true), true], other ? [other, tap(false)] : null);
    return () => { C.idle = false; cBtns(null, null); };
  });
}
function cStepsUI(k, old) {
  const e = $('#cSteps');
  e.hidden = k == null;
  if (k == null) return;
  let h = '';
  for (let i = 1; i <= STAIRS; i++) h += '<i class="' + (i < k ? 'on' : i === k ? 'now' : '') + (i === old ? ' old' : '') + '" style="height:' + Math.round(22 + 78 * i / STAIRS) + '%"></i>';
  e.innerHTML = h;
}
async function cTry(fn) {     // one round; after an interruption it waits for a tap and starts the round again
  for (;;) {
    try { return await fn(); } catch (e) { if (e !== PAUSE) throw e; }
    await cPaused();
  }
}
async function cPaused(msg) {
  const sc = C.sc;
  C.why = null; C.sc = null;
  stopMic();
  cNum(null);
  cSay('Durdu');
  cNote(msg || C.msg || 'Hazır olunca devam et.');
  C.msg = '';
  await cChoice('Devam et');
  C.sc = sc;
  cNote('');
}

/* 1. breath: how long can one breath of "sss" last? */
function cHissLevel() {     // dB between 3.5 and 9 kHz: hiss is there, voice and room noise mostly are not
  if (!C.F || C.F.length !== S.an.frequencyBinCount) C.F = new Float32Array(S.an.frequencyBinCount);
  if (S.an.smoothingTimeConstant !== 0.5) S.an.smoothingTimeConstant = 0.5;
  S.an.getFloatFrequencyData(C.F);
  const hz = S.ctx.sampleRate / S.an.fftSize, a = Math.round(3500 / hz), b = Math.min(C.F.length - 1, Math.round(9000 / hz));
  let s = 0;
  for (let i = a; i < b; i++) s += Math.max(-150, C.F[i]);
  return s / (b - a);
}
function cHissMeter() {     // feed(level, now) -> {on, sec, end}
  let base = [], fl = -150, up = 0, st = 0, low = 0, lev = 0;
  return (L, now, armed) => {
    if (!st) {
      if (L > -149) base.push(L);
      if (base.length > 120) base.shift();
      if (base.length < 12) return { on: false };
      if (!up) fl = base.slice().sort((a, b) => a - b)[base.length / 5 | 0];
      if (!armed || L < fl + 9) { up = 0; return { on: false }; }
      if (!up) up = now;
      if (now - up < 250) return { on: false };
      st = up; lev = L; low = 0;
    }
    if (L > Math.max(fl + 4.5, lev - 17)) { lev += (L - lev) * 0.01; low = 0; } else if (!low) low = now;
    const sec = ((low || now) - st) / 1000;
    if (low && now - low > 400) { st = up = 0; base = []; return sec < 2 ? { on: false } : { on: false, end: sec }; }     // under two seconds: a cough, not a try
    return { on: true, sec: sec };
  };
}
async function cHiss(best) {
  const goal = best < 30 ? 30 : Math.ceil((best + 1) / 10) * 10, sc = C.sc = { k: 'nefes', goal: goal, best: best, ph: 'wait', t: 0, at: 0 };
  cSay('Derin nefes al');
  cNote('Burnundan al, karnın şişsin.');
  cNum(null);
  cBtns(['Bu adımı geç', () => cBreak(ENOUGH)]);
  const meter = cHissMeter();
  let t0 = 0, said = false;
  const sec = await cHear((raw, m, r, now) => {
    if (!t0) { t0 = now; sc.at = now; sc.ph = 'in'; }
    const h = meter(cHissLevel(), now, now - t0 > 2500);
    if (h.end) return h.end;
    if (h.on) {
      if (sc.ph !== 'out') { sc.ph = 'out'; cSay('“sss”', 'ok'); cNote('Hep aynı hızda, sonuna kadar.'); }
      if (best && sc.t <= best && h.sec > best) cNote('En iyini geçtin, bırakma!', 'gold');
      sc.t = h.sec;
      cNum(Math.floor(h.sec), 'saniye');
    } else if (now - t0 > 4000 && sc.ph !== 'go') {
      sc.ph = 'go'; sc.t = 0;
      cNum(null);
      cSay('Şimdi “sss” diye ver', 'ok');
      cNote('Ne kadar uzun sürerse o kadar iyi. Hedef ' + goal + ' saniye.');
    } else if (now - t0 > 16000 && !said) { said = true; cNote('Duyamadım. “sss” sesini telefona doğru ver.'); }
  });
  sc.ph = 'end'; sc.t = sec;
  return sec;
}
async function cBreath() {
  cStepsUI(null);
  try {
    for (;;) {
      const old = cBest('nefes'), sec = await cTry(() => cHiss(old));
      stopMic();
      const s = Math.floor(sec), o = Math.floor(old);
      cPut(d => { d.nefes = Math.max(d.nefes || 0, Math.round(sec * 10) / 10); });
      cNum(s, 'saniye');
      cSay(!old ? 'Güzel başlangıç' : s > o ? 'Yeni en iyin' : s === o ? 'En iyine eşit' : 'Tamam', old && s > o ? 'gold' : 'ok');
      cNote(old && s > o ? 'Öncekinden ' + (s - o) + ' saniye uzun.' : s >= C.sc.goal ? 'Hedefi geçtin.' : old && s < o ? 'En iyin ' + o + ' saniye. Bir daha dene, daha yavaş ver.' : 'Hedefe ' + (C.sc.goal - s) + ' saniye kaldı.');
      if (await cChoice(cLast() ? 'Bitir' : 'Devam', 'Bir daha')) return;
    }
  } catch (e) { cEnough(e); }
}
function cEnough(e) { if (e !== ENOUGH) throw e; C.why = null; stopMic(); }
const cLast = () => C.i >= C.list.length - 1 && C.list.length < 2;

// The pitch reader may slip an octave for a moment on open vowels. A sound that is on the expected note but for the octave is that note.
const cOct = (v, to) => { const d = v - to; return Math.abs(Math.abs(d) - 12) < 1.5 ? v - 12 * Math.sign(d) : v; };
function cMatch(fr, notes) {
  if (fr.length < 3) return D.match(fr, notes);
  const t = EZ.settle(Float32Array.from(fr, p => p[1] == null ? NaN : p[1]), (fr[fr.length - 1][0] - fr[0][0]) / 1000 / (fr.length - 1));
  return D.match(fr.map((p, i) => [p[0], isNaN(t[i]) ? null : t[i]]), notes);
}

/* 2. stairs: hear a tune, sing it back, one step higher each time */
function cFollow(sc) {     // follows the answer live: which note is being sung now, for the picture and to know when it is over
  const N = sc.notes;
  let last = 0, voiced = 0, quiet = 0, first = [], t0 = 0;
  sc.at = 0; sc.got = N.map(() => 0); sc.oct = 0; sc.m = null; sc.tr = [];
  return (raw, m, now) => {
    if (!t0) t0 = now;
    const dt = last ? Math.min(60, now - last) : 16;
    last = now;
    if (raw == null) {
      quiet += dt;
      if (quiet > 120) { sc.m = null; if (sc.tr.length && sc.tr[sc.tr.length - 1]) sc.tr.push(null); }
      const done = sc.at === N.length - 1 && sc.got[sc.at] > 110;
      if (voiced > 200 && quiet > (done ? 260 : 1100)) return true;
      return !voiced && now - t0 > 6500 ? true : undefined;
    }
    quiet = 0; voiced += dt;
    if (first.length < 14) {
      first.push(raw);
      const md = median(first);
      sc.oct = [0, -12, 12].reduce((b, o) => Math.abs(md + o - N[0]) < Math.abs(md + b - N[0]) - 0.01 ? o : b, 0);
    }
    const v = cOct((m == null ? raw : m) + sc.oct, N[sc.at]);
    sc.m = v;
    const near = i => i < N.length && Math.abs(v - N[i]) < 0.62;
    if (near(sc.at)) { sc.got[sc.at] += dt; sc.skip = 0; }
    else if (near(sc.at + 1)) {
      sc.skip = (sc.skip || 0) + dt;
      if (sc.got[sc.at] > 60 || sc.skip > 130) { sc.at++; sc.got[sc.at] += sc.skip; sc.skip = 0; }
    } else if (sc.full && near(sc.at + 2)) {      // in a song a note may be left out
      sc.jump = (sc.jump || 0) + dt;
      if (sc.jump > 200) { sc.at += 2; sc.got[sc.at] += sc.jump; sc.jump = sc.skip = 0; }
    }
    sc.tr.push([sc.at + Math.min(1, sc.got[sc.at] / 320), v, colOf(v, N[sc.at])]);
    if (sc.tr.length > 400) sc.tr.shift();
    if (sc.at === N.length - 1 && sc.got[sc.at] > (sc.full || 900)) return true;
    if (now - t0 > 14000) return true;
  };
}
function cJudge(r, K) {
  const d = r.notes.map(o => o.dev), hit = d.filter(v => v != null && Math.abs(v) <= NEAR).length, low = d.filter(v => v != null && v < -IN).length, high = d.filter(v => v != null && v > IN).length;
  const o = { hit: hit, clean: d.every(v => v != null && Math.abs(v) <= IN), ok: hit >= Math.ceil(K * 0.7) };
  if (o.clean) o.t = 'Tertemiz';
  else if (o.ok) o.t = low > 1 && low > high * 2 ? 'Güzel, biraz alttan' : high > 1 && high > low * 2 ? 'Güzel, biraz yüksekten' : 'Güzel';
  else if (r.shift) o.t = r.shift < 0 ? 'Melodi doğru, yeri aşağıda kaldı' : 'Melodi doğru, yeri yukarı kaçtı';
  else o.t = 'Kaçtı';
  return o;
}
async function cStair(k, tune, old, miss) {
  const notes = tune.n.map(x => STAIR0 + k + x), sc = C.sc = { k: 'mer', notes: notes, ph: 'play', dev: null };
  let again = false;
  cStepsUI(k, old);
  cNum(null);
  $('#cAd').textContent = k + '. basamak';
  const end = ['Burada bitir', () => cBreak(ENOUGH)];
  for (;;) {
    again = false; sc.ph = 'play';
    cSay('Dinle');
    cNote(miss ? 'Aynı basamak, bir kez daha.' : k === 1 ? 'Sonra “la” diye aynısını söyle.' : k === 2 ? 'Zorlanırsan burada bitir, boğazını sıkma.' : '');
    cBtns(end, null);
    await cPlay(cTune(notes, tune.d, 0.7));
    sc.ph = 'open';
    const follow = cFollow(sc), fr = [];
    let ready = false;
    await cHear((raw, m, r, now) => {
      if (!ready) {
        ready = true; sc.ph = 'sing';
        cSay('Sıra sende', 'ok');
        if (k === 1) cNote('“La” diye söyle, acele etme.');
        cBtns(end, ['Tekrar çal', () => { again = true; }]);
      }
      if (again) return true;
      fr.push([now, raw]);
      return follow(raw, m, now);
    });
    if (again) continue;
    const r = cMatch(fr, notes), j = cJudge(r, notes.length);
    if (IOS) stopMic();
    if (r.n < 8) return { mute: true };
    sc.ph = 'end'; sc.dev = r.notes.map(o => o.dev);
    cBtns(end, null);
    cSay(j.t, j.clean ? 'gold' : j.ok ? 'ok' : 'hi');
    cNote(j.ok ? '' : miss ? 'Bugünlük burası yeter.' : 'Bir daha dinle.');
    if (j.ok) {      // counted here, so "finish here" during the praise does not lose the step
      C.top = k;
      cLearn(notes, sc.dev);
      cPut(d => { d.mer = Math.max(d.mer || 0, k); });
    }
    await cSleep(j.ok ? 800 : 1500);
    return j;
  }
}
async function cStairs() {
  const tune = TUNES[cDayNo() % TUNES.length], old = cBest('mer'), was = cBest('mer', true);
  let k = 1, miss = 0, mute = 0;
  try {
    while (k <= STAIRS) {
      const r = await cTry(() => cStair(k, tune, old, miss));
      if (r.mute) { if (++mute > 1) { mute = 0; await cPaused('Sesini duyamadım. Telefonu biraz yaklaştır, “la” diye söyle.'); } continue; }
      mute = 0;
      if (r.ok) { k++; miss = 0; } else if (++miss > 1) break;
    }
  } catch (e) { cEnough(e); }
  stopMic();
  const top = C.top;
  if (!top) return;
  $('#cAd').textContent = 'Merdiven';
  cStepsUI(null);
  C.sc = { k: 'son', top: top, old: was, at: performance.now() };
  cNum(null);
  cSay(top + '. basamak', top > was ? 'gold' : 'ok');
  cNote(top === STAIRS ? 'Merdivenin tepesi!' : !was ? 'İlk günün. Yarın bir üstünü dene.' : top > was ? 'Yeni tepen. Öncekinden ' + (top - was) + ' basamak yukarıda.' : top === was ? 'En iyine eşit. Yarın bir üstü.' : 'En iyin ' + was + '. basamak. Yarın yine çık.');
  await cChoice(cLast() ? 'Bitir' : 'Devam');
}

/* 3. long note: hold one note for eight seconds */
function cPick() {     // four notes inside today's range; the two in the middle are the ones that usually miss
  const top = STAIR0 + (C.top || cBest('mer') || 6) + 7, sum = {};
  for (const d of C.days.slice(-14)) for (const m in d.nota || {}) { const o = sum[m] || (sum[m] = [0, 0]); o[0] += d.nota[m][0]; o[1] += d.nota[m][2]; }
  const weak = Object.keys(sum).map(m => [+m, sum[m][1] / sum[m][0], sum[m][0]]).filter(x => x[2] >= 3 && x[1] >= 12 && x[0] > top - 12 && x[0] < top - 3).sort((a, b) => b[1] - a[1]).map(x => x[0]);
  const out = [top - 12, top - 3];
  for (const m of weak.concat([top - 8, top - 5, top - 10, top - 6])) if (out.length < 4 && out.every(x => Math.abs(x - m) > 1)) out.push(m);
  return out.sort((a, b) => a - b).map(m => ({ m: m, weak: weak.includes(m) }));
}
function cTell(p) {     // p: [[sec, cents]], one long note -> what happened, in plain words
  const part = (a, b) => { const v = p.filter(x => x[0] >= a && x[0] < b).map(x => x[1]); return v.length > 4 ? median(v) : null; };
  const len = p.length ? p[p.length - 1][0] : 0, mid = part(1, Math.max(1.5, len - 1.6)), a = part(0.1, 0.7), z = part(len - 1.2, len + 1);
  const core = p.filter(x => x[0] >= 1 && x[0] < Math.max(1.5, len - 1.6)).map(x => x[1]).sort((x, y) => x - y), q = f => core[Math.floor((core.length - 1) * f)];
  const wob = mid == null ? 0 : q(0.8) - q(0.2);
  if (len < HOLD_S * 0.55) return { t: 'Kısa kesildi', s: 'Nefesi baştan harcama, ' + HOLD_S + ' saniyeye yay.', k: 'len' };
  if (mid == null) return { t: 'Tamam', s: '', k: '' };
  if (Math.abs(mid) > NEAR) return mid < 0 ? { t: 'Sesin aşağıda kaldı', s: 'Duyduğun sesi önce içinden söyle, sonra başla.', k: 'lo' } : { t: 'Sesin yukarı kaçtı', s: 'Daha az bastır, duyduğun yere in.', k: 'hi' };
  if (wob > 50) return { t: 'Dalgalandı', s: 'Nefesi aynı hızda ver.', k: 'wob' };
  if (z != null && z - mid < -20) return { t: 'Sonunda düştü', s: 'Son iki saniyeye nefes sakla.', k: 'end' };
  if (a != null && a - mid < -40) return { t: 'Alttan girip çıktın', s: 'Sesi içinden duy, doğrudan üstüne bas.', k: 'start' };
  if (Math.abs(mid) > IN) return mid < 0 ? { t: 'Biraz alttan', s: 'Kıl payı aşağıda kaldın.', k: 'lo' } : { t: 'Biraz yüksekten', s: 'Kıl payı yukarıda kaldın.', k: 'hi' };
  return { t: 'Baştan sona yerinde', s: '', k: 'ok' };
}
async function cLong(x, i, n) {
  const sc = C.sc = { k: 'uzun', m: x.m, ph: 'play', p: [], t: 0, tell: null };
  let again = false;
  $('#cAd').textContent = 'Uzun ses ' + (i + 1) + '/' + n;
  const end = ['Burada bitir', () => cBreak(ENOUGH)];
  for (;;) {
    again = false; sc.ph = 'play'; sc.p = [];
    cNum(null);
    cSay('Dinle');
    cNote(x.weak ? 'Bu ses sende sık kaçıyor, üstüne gidiyoruz.' : i ? '' : 'Sonra aynı sesi “a” diye ' + HOLD_S + ' saniye tut.');
    cBtns(end, null);
    await cPlay(cTune([x.m], 1, 1.5));
    let t0 = 0, on = 0, last = 0, quiet = 0, good = 0, oct = null, ready = 0;
    const buf = [];
    const heard = await cHear((raw, m, r, now) => {
      if (!ready) { ready = now; sc.ph = 'sing'; cSay('Tut', 'ok'); cBtns(end, ['Tekrar çal', () => { again = true; }]); }
      if (again) return true;
      const dt = last ? Math.min(60, now - last) : 16;
      last = now;
      if (raw == null) {
        quiet += dt;
        if (!t0) { on = 0; buf.length = 0; return now - ready > 7000 ? false : undefined; }
        return quiet > 600 ? true : undefined;
      }
      quiet = 0;
      buf.push(oct == null ? raw : cOct(raw + oct, x.m) - oct);
      if (buf.length > 12) buf.shift();
      if (!t0) {
        on += dt;
        if (on < 140) return;
        t0 = now - on;
        const md = median(buf);
        oct = [0, -12, 12, -24].reduce((b, o) => Math.abs(md + o - x.m) < Math.abs(md + b - x.m) ? o : b, 0);
        cNote('');
      }
      const c = (buf.reduce((s, v) => s + v, 0) / buf.length + oct - x.m) * 100, sec = (now - t0) / 1000;
      if (Math.abs(c) <= IN) good += dt;
      sc.t = sec;
      sc.p.push([sec, c]);
      cNum(Math.min(HOLD_S, Math.round(good / 1000)), 'sn yerinde', 'ust');
      if (sec >= HOLD_S) return true;
    });
    if (again) continue;
    if (IOS) stopMic();
    if (!heard || sc.p.length < 10) return { mute: true };
    const r = cTell(sc.p), g = Math.min(HOLD_S, good / 1000);
    sc.ph = 'end'; sc.tell = r.k;
    cBtns(end, null);
    cSay(r.t, r.k === 'ok' ? 'gold' : g >= HOLD_S * 0.6 ? 'ok' : 'hi');
    cNote(r.s || HOLD_S + ' saniyenin ' + ek(Math.round(g)) + ' yerinde.');
    const mid = sc.p.filter(q => q[0] > 0.8).map(q => q[1]);
    if (mid.length > 20) cLearn([x.m, x.m, x.m], [median(mid), median(mid), median(mid)]);
    await cSleep(r.s ? 2600 : 1700);
    return { good: g };
  }
}
async function cLongs() {
  const list = cPick(), old = cBest('uzun', true), got = [];
  cStepsUI(null);
  let mute = 0;
  try {
    for (let i = 0; i < list.length; i++) {
      const r = await cTry(() => cLong(list[i], i, list.length));
      if (r.mute) { i--; if (++mute > 1) { mute = 0; await cPaused('Sesini duyamadım. Telefonu biraz yaklaştır, “a” diye söyle.'); } continue; }
      mute = 0;
      got.push(r.good);
    }
  } catch (e) { cEnough(e); }
  stopMic();
  if (!got.length) return;
  const avg = got.reduce((a, b) => a + b, 0) / got.length;
  cPut(d => { d.uzun = Math.max(d.uzun || 0, Math.round(avg * 10) / 10); });
  C.sc = { k: 'tuttu', got: got };
  $('#cAd').textContent = 'Uzun ses';
  cNum(null);
  cSay(HOLD_S + ' saniyenin ' + ek(Math.round(avg)) + ' yerinde', old && avg > old + 0.4 ? 'gold' : 'ok');
  cNote(!old ? got.length + ' sesin ortalaması.' : avg > old + 0.4 ? 'Bugüne kadarki en iyin.' : 'En iyin ' + ek(Math.round(old)) + '.');
  await cChoice(cLast() ? 'Bitir' : 'Devam');
}

/* the round */
const CPARTS = { nefes: ['Nefes', cBreath], mer: ['Merdiven', cStairs], uzun: ['Uzun ses', cLongs] };
async function cStart(list) {
  if (C.on || S.rec) return;
  Object.assign(C, { on: true, why: null, msg: '', list: list, i: 0, top: 0, opens: [], t0: Date.now() });
  $('#cYaz').hidden = $('#toast').hidden = true;
  cUnlock();
  $('#cOyun').hidden = false;
  document.documentElement.classList.add('cdur');
  $('#cSeg').innerHTML = list.length > 1 ? list.map(() => '<i></i>').join('') : '';
  wake(true);
  if (!C.raf) C.raf = requestAnimationFrame(cTick);
  let sing = false;
  try {
    for (; C.i < list.length; C.i++) {
      document.querySelectorAll('#cSeg i').forEach((e, i) => { e.className = i < C.i ? 'on' : i === C.i ? 'now' : ''; });
      $('#cAd').textContent = CPARTS[list[C.i]][0];
      cNum(null); cNote('');
      if (await CPARTS[list[C.i]][1]() === 'sing') sing = true;
    }
    if (list.length > 1) sing = await cFinish();
  } catch (e) {
    if (e !== QUIT) { console.error(e); toast('Çalışma yarıda kaldı. Bir daha başlat.'); }
  }
  cClose();
  if (sing) { showView('sing'); startMic(); }
}
async function cFinish() {
  const d = cToday();
  document.querySelectorAll('#cSeg i').forEach(e => { e.className = 'on'; });
  cStepsUI(null);
  if (!d || !(d.nefes || d.mer || d.uzun)) throw QUIT;
  if (C.opens.length) d.acilis = median(C.opens);     // how long the mic took to open, ms
  cPut(x => { x.tam = 1; });
  C.sc = { k: 'son', top: d.mer || 0, old: cBest('mer', true), at: performance.now() };
  $('#cAd').textContent = 'Bugünkü çalışman';
  cSay('Sesin açıldı', 'ok');
  cNote('');
  const box = (v, unit, name) => v ? '<div><b>' + v + '</b><span>' + unit + '</span><i>' + name + '</i></div>' : '';
  $('#cSon').innerHTML = box(Math.floor(d.nefes || 0), 'saniye', 'Nefes') + box(d.mer, 'basamak', 'Merdiven') + box(Math.round(d.uzun || 0), 'sn yerinde', 'Uzun ses');
  $('#cSon').hidden = false; $('#cHuk').hidden = true;
  cLinkUI();
  try { return await cChoice('Şimdi söyle', 'Kapat'); } finally { $('#cSon').hidden = $('#cYaz').hidden = true; $('#cHuk').hidden = false; }
}
function cClose() {
  Object.assign(C, { on: false, idle: false, why: null, sc: null, hear: null });
  cancelAnimationFrame(C.raf); C.raf = 0;
  const a = $('#cAudio');
  a.pause(); a.removeAttribute('src');
  for (const t of C.tunes.values()) URL.revokeObjectURL(t.url);
  C.tunes.clear();
  stopMic();
  audioMode(false);
  $('#cOyun').hidden = true;
  document.documentElement.classList.remove('cdur');
  cHome();
}
document.addEventListener('visibilitychange', () => { if (C.on && !C.idle && document.visibilityState !== 'visible') cBreak(PAUSE); });

/* pictures */
function cTick(now) { if (!C.on) { C.raf = 0; return; } C.raf = requestAnimationFrame(cTick); cDraw(now); }
function cDraw(now) {
  const c = cvx($('#cRoll')), s = C.sc;
  if (!c) return;
  c.g.clearRect(0, 0, c.w, c.h);
  if (!s) return;
  if (s.k === 'nefes') cDrawBreath(c, s, now);
  else if (s.k === 'mer') cDrawTune(c, s, now);
  else if (s.k === 'uzun') cDrawLong(c, s, now);
  else if (s.k === 'son') cDrawStairs(c, { done: Math.min(s.top, Math.floor((now - s.at) / 70)), goal: 0, old: s.old });
  else if (s.k === 'tuttu') cDrawHeld(c, s);
}
function cGlow(g, col, r) { g.shadowColor = col; g.shadowBlur = r; }
function cDrawBreath(c, s, now) {
  const { g, w, h, dpr } = c, x = w / 2, y = h / 2, R = Math.min(w, h) / 2 - 12 * dpr, ease = v => v < 0.5 ? 2 * v * v : 1 - Math.pow(2 - 2 * v, 2) / 2;
  const f = s.ph === 'in' || s.ph === 'go' ? 0.35 + 0.47 * ease(Math.min(1, (now - s.at) / 4000)) : s.ph === 'wait' ? 0.35 : 0.82 - 0.47 * Math.min(1, s.t / s.goal);
  g.fillStyle = 'rgba(138,184,255,.2)';
  g.beginPath(); g.arc(x, y, R * f, 0, 7); g.fill();
  g.lineWidth = 12 * dpr; g.lineCap = 'round';
  g.strokeStyle = 'rgba(255,255,255,.12)';
  g.beginPath(); g.arc(x, y, R, 0, 7); g.stroke();
  const arc = (v, col) => { if (v <= 0) return; g.strokeStyle = col; g.beginPath(); g.arc(x, y, R, -Math.PI / 2, -Math.PI / 2 + Math.min(1, v) * 2 * Math.PI); g.stroke(); };
  arc(s.t / s.goal, s.t >= s.goal || (s.best && s.t > s.best) ? GOLD : COL.ok);
  if (s.best && s.best < s.goal) {     // where the best try ended
    const a = -Math.PI / 2 + s.best / s.goal * 2 * Math.PI;
    g.strokeStyle = '#fff'; g.lineWidth = 3 * dpr;
    g.beginPath(); g.moveTo(x + Math.cos(a) * (R - 11 * dpr), y + Math.sin(a) * (R - 11 * dpr)); g.lineTo(x + Math.cos(a) * (R + 11 * dpr), y + Math.sin(a) * (R + 11 * dpr)); g.stroke();
  }
}
function cDrawTune(c, s, now) {
  const { g, w, h, dpr } = c, N = s.notes, K = N.length, gap = (K > 6 ? 6 : 12) * dpr, mx = 6 * dpr, pw = (w - 2 * mx - gap * (K - 1)) / K;
  const lo = Math.min(...N) - 1.5, hi = Math.max(...N) + 1.5, u = h / (hi - lo), Y = m => h - (m - lo) * u, ph = Math.min(26 * dpr, u * 0.9), X = i => mx + i * (pw + gap);
  let cur = -1;
  g.lineWidth = 3 * dpr; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = 'rgba(255,255,255,.13)';
  g.beginPath(); N.forEach((m, i) => g.lineTo(X(i) + pw / 2, Y(m))); g.stroke();
  if (s.ph === 'play' && C.song) { const t = $('#cAudio').currentTime; C.song.at.forEach((a, i) => { if (t >= a - 0.02) cur = i; }); }
  for (let i = 0; i < K; i++) {
    const x = X(i), y = Y(N[i]), box = (yy, hh) => rrect(g, x, yy - hh / 2, pw, hh, hh / 2);
    if (s.ph === 'play') {
      if (i === cur) cGlow(g, i === s.mark ? GOLD : 'rgba(255,255,255,.8)', 22 * dpr);
      g.fillStyle = i === s.mark ? (i === cur ? GOLD : '#b08d3e') : i === cur ? '#fff' : i < cur ? '#8b93a3' : '#2c3546';
      box(y, i === cur ? ph * 1.25 : ph); g.fill();
      cGlow(g, 'transparent', 0);
    } else if (s.ph === 'end') {
      const d = s.dev[i], ok = d != null && Math.abs(d) <= NEAR;
      g.lineWidth = (i === s.mark ? 3 : 2) * dpr; g.strokeStyle = i === s.mark ? GOLD : 'rgba(255,255,255,.4)'; g.fillStyle = '#0c1526';
      box(y, ph); g.fill(); g.stroke();
      if (d == null) continue;
      g.fillStyle = Math.abs(d) <= IN ? COL.ok : d < 0 ? COL.lo : COL.hi;
      box(y - Math.max(-120, Math.min(120, d)) / 100 * u * (ok ? 1 : 0.8), ph); g.fill();
    } else {
      const now2 = s.ph === 'sing' && i === s.at, got = s.got ? Math.min(1, s.got[i] / 200) : 0;
      g.fillStyle = '#182236';
      box(y, ph); g.fill();
      if (got > 0) { g.save(); box(y, ph); g.clip(); g.fillStyle = COL.ok; g.fillRect(x, y - ph, pw * got, ph * 2); g.restore(); }
      g.lineWidth = (now2 || i === s.mark ? 3 : 2) * dpr; g.strokeStyle = i === s.mark ? GOLD : now2 ? 'rgba(255,255,255,' + (0.75 + 0.25 * Math.sin(now / 180)) + ')' : 'rgba(255,255,255,.4)';
      box(y, ph); g.stroke();
    }
  }
  if (s.ph !== 'sing' || !s.tr) return;
  const px = q => { const i = Math.min(K - 1, Math.floor(q)), f = q - i; return X(i) + Math.min(1, f) * pw; };
  g.lineWidth = 5 * dpr; g.lineCap = 'round'; g.lineJoin = 'round';
  let pr = null;
  for (const p of s.tr) {
    if (!p) { pr = null; continue; }
    const q = [px(p[0]), Math.max(8 * dpr, Math.min(h - 8 * dpr, Y(p[1])))];
    if (pr) { g.strokeStyle = p[2]; g.beginPath(); g.moveTo(pr[0], pr[1]); g.lineTo(q[0], q[1]); g.stroke(); }
    pr = q;
  }
  if (s.m != null && pr) { const col = colOf(s.m, N[s.at]); cGlow(g, col, 18 * dpr); g.fillStyle = col; g.beginPath(); g.arc(pr[0], pr[1], 10 * dpr, 0, 7); g.fill(); cGlow(g, 'transparent', 0); }
}
function cDrawLong(c, s, now) {
  const { g, w, h, dpr } = c, y0 = h / 2, u = h / 3.4, bh = u * IN / 100, X = t => 8 * dpr + Math.min(1, t / HOLD_S) * (w - 16 * dpr), Y = cts => Math.max(10 * dpr, Math.min(h - 10 * dpr, y0 - cts / 100 * u));
  const lit = s.ph === 'play' ? 0.3 + 0.12 * Math.sin(now / 160) : 0.16;
  g.fillStyle = s.ph === 'play' ? 'rgba(255,255,255,' + lit + ')' : 'rgba(67,227,154,' + lit + ')';
  rrect(g, 0, y0 - bh, w, bh * 2, 12 * dpr); g.fill();
  if (s.tell === 'end' || s.tell === 'start') { g.fillStyle = 'rgba(138,184,255,.2)'; const a = s.tell === 'end' ? s.t - 1.4 : 0, b = s.tell === 'end' ? s.t : 0.8; g.fillRect(X(a), 0, X(b) - X(a), h); }
  g.fillStyle = 'rgba(255,255,255,.35)';
  for (let i = 0; i <= HOLD_S; i++) g.fillRect(X(i) - dpr, h - 10 * dpr, 2 * dpr, 10 * dpr);
  g.lineWidth = 6 * dpr; g.lineCap = 'round'; g.lineJoin = 'round';
  let pr = null;
  const col = v => Math.abs(v) <= IN ? COL.ok : v < 0 ? COL.lo : COL.hi;
  for (const p of s.p) {
    const q = [X(p[0]), Y(p[1])];
    if (pr) { g.strokeStyle = col(p[1]); g.beginPath(); g.moveTo(pr[0], pr[1]); g.lineTo(q[0], q[1]); g.stroke(); }
    pr = q;
  }
  if (s.ph === 'sing' && pr) { const v = s.p[s.p.length - 1][1]; cGlow(g, col(v), 20 * dpr); g.fillStyle = col(v); g.beginPath(); g.arc(pr[0], pr[1], 11 * dpr, 0, 7); g.fill(); cGlow(g, 'transparent', 0); }
}
function cDrawHeld(c, s) {     // each long note: how much of it was on the note
  const { g, w, h, dpr } = c, n = s.got.length, bh = 26 * dpr, gap = 22 * dpr, y0 = (h - n * bh - (n - 1) * gap) / 2;
  s.got.forEach((v, i) => {
    const y = y0 + i * (bh + gap);
    g.fillStyle = 'rgba(255,255,255,.13)'; rrect(g, 0, y, w, bh, bh / 2); g.fill();
    if (v > 0.3) { g.fillStyle = COL.ok; rrect(g, 0, y, Math.max(bh, w * v / HOLD_S), bh, bh / 2); g.fill(); }
  });
}
function cDrawStairs(c, o) {     // {done, goal, old}
  const { g, w, h, dpr } = c, gap = 5 * dpr, bw = (w - gap * (STAIRS - 1)) / STAIRS, top = 26 * dpr;
  for (let i = 1; i <= STAIRS; i++) {
    const x = (i - 1) * (bw + gap), bh = (h - top) * (0.12 + 0.88 * i / STAIRS), y = h - bh, r = Math.min(7 * dpr, bw / 3);
    rrect(g, x, y, bw, bh, r);
    if (i <= o.done) { g.fillStyle = COL.ok; g.fill(); }
    else if (i <= (o.soft || 0)) { g.fillStyle = 'rgba(67,227,154,.42)'; g.fill(); }
    else { g.fillStyle = 'rgba(255,255,255,.1)'; g.fill(); }
    if (i === o.goal) {
      g.lineWidth = 2.5 * dpr; g.strokeStyle = '#fff'; rrect(g, x + dpr, y + dpr, bw - 2 * dpr, bh - 2 * dpr, r); g.stroke();
      g.fillStyle = '#fff'; g.beginPath(); g.moveTo(x + bw / 2 - 7 * dpr, y - 19 * dpr); g.lineTo(x + bw / 2 + 7 * dpr, y - 19 * dpr); g.lineTo(x + bw / 2, y - 8 * dpr); g.fill();
    }
  }
}

/* home */
function cSpark(vals) {     // last ten practice days, today's dot in colour
  const v = vals.slice(-10);
  if (v.length < 3) return '';
  const lo = Math.min(...v), hi = Math.max(...v), X = i => 5 + i * 54 / (v.length - 1), Y = q => hi === lo ? 14 : 23 - (q - lo) / (hi - lo) * 18;
  return '<svg class="cspark" viewBox="0 0 64 28" aria-hidden="true"><polyline points="' + v.map((q, i) => X(i).toFixed(1) + ',' + Y(q).toFixed(1)).join(' ') + '"/><circle cx="' + X(v.length - 1).toFixed(1) + '" cy="' + Y(v[v.length - 1]).toFixed(1) + '" r="4.5"/></svg>';
}
function cHome() {
  const t = cToday(), mer = cBest('mer'), old = cBest('mer', true), done = cDone(t);
  const goal = Math.min(STAIRS, mer + 1), first = !mer;
  $('#cBas').textContent = done && t.mer ? 'Bugün ' + t.mer + '. basamak' : done ? 'Bugün çalıştın' : first ? 'Sesini aç' : mer >= STAIRS ? 'Merdivenin tepesi' : 'Bugün ' + goal + '. basamak';
  $('#cAlt').textContent = done ? (t.mer > old && old ? 'Yeni tepen. Sesin açık, şimdi söyle.' : 'Sesin açık, şimdi söyle.') : first ? '5 dakika sürer. Kulaklık gerekmez.' : mer >= STAIRS ? 'Bir daha çık, sesin açılsın.' : 'En iyin ' + mer + '. basamak. Bir üstüne çık.';
  $('#cGo').textContent = done ? 'Şimdi söyle' : 'Başla';
  $('#cGo').onclick = () => { if (done) { showView('sing'); startMic(); } else cStart(['nefes', 'mer', 'uzun']); };
  $('#cGo2').hidden = !done;
  cLinkUI();
  C.hero = done ? { done: t.mer || 0, soft: mer, goal: 0 } : { done: 0, soft: mer, goal: goal };
  const col = k => C.days.filter(d => d[k]).map(d => d[k]), n = cBest('nefes'), u = cBest('uzun');
  const row = (k, name, sub, val, unit) => '<button class="crow" data-k="' + k + '"><span class="cplayi" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg></span><span class="cname"><b>' + name + '</b>' + (val ? '' : '<span>' + sub + '</span>') + '</span>' + cSpark(col(k)) + (val ? '<span class="cval"><b>' + val + '</b><span>' + unit + '</span></span>' : '') + '</button>';
  $('#cRows').innerHTML = row('nefes', 'Nefes', 'Tek nefeste kaç saniye?', n ? Math.floor(n) : '', 'saniye') + row('mer', 'Merdiven', 'Çaldığımı aynen söyle', mer || '', 'basamak') + row('uzun', 'Uzun ses', 'Tek sesi kaydırmadan tut', u ? Math.round(u) : '', 'sn yerinde');
  const wk = (d => { d.setDate(d.getDate() - (d.getDay() + 6) % 7); return dayKey(d.getTime()); })(new Date(Date.now() - 4 * 36e5)), nd = C.days.filter(d => d.id >= wk).length;
  $('#cHafta').textContent = nd ? 'Bu hafta ' + nd + ' gün çalıştın.' : '';
  cHero();
}
function cHero() { const c = cvx($('#cMer')); if (!c || !C.hero) return; c.g.clearRect(0, 0, c.w, c.h); cDrawStairs(c, C.hero); }
