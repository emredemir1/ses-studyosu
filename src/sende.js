/* ---------- your turn: a missed place, heard in his own corrected voice and sung once more ---------- */
// The line around each missed place plays as he sang it, but on the right notes. Then he sings it, and hears at once whether the place came right.
// Nothing of this is recorded. Only which places came right is kept, on the phone.
const YNEAR = 30;                                // cents: this close, the place is put right
const YSAY = {
  lo: 'Altın notada sesini biraz yukarı al.',
  hi: 'Altın notada biraz daha aşağıda dur.',
  mid: 'Altın notanın tam üstüne bas.',
  drop: 'Nefesini sona sakla, sesi düşürmeden bitir.'
};
function yKeep(store, id, change) {              // one small note for each take, for the last forty of them
  const all = LS.get(store, {}), v = change(all[id]);
  delete all[id];
  all[id] = v;
  for (const k of Object.keys(all).slice(0, -40)) delete all[k];
  LS.set(store, all);
}
const yKey = q => Math.round(q.t * 10);
const yRight = (id, q) => (LS.get('duzelen', {})[id] || []).includes(yKey(q));
const yLeft = () => S.cur ? S.dMom.filter(q => q.kind !== 'ok' && !yRight(S.cur.id, q)) : [];
// Places where he said that the song has the other note.
function yOther(id, f, hop) { const o = LS.get('obur', {})[id]; for (const t in o || {}) EZ.take(f, hop, +t, o[t]); }

async function yStart() {                        // called from the tap
  const t = S.cur, list = S.dMom.filter(q => q.kind !== 'ok');
  if (C.on || S.rec || !list.length || !vCan(t)) return;
  $('#dAudio').pause();
  const Y = C.yer = { id: t.id, list: list, k: Math.max(0, list.findIndex(q => !yRight(t.id, q))), f: S.dEz, tr: S.dTrack, hop: S.dHop, r: null, other: false };
  await cStart(['yer']);
  if (S.view !== 'detail' || S.cur !== t) return;
  if (Y.other) await openTake(t.id, t);          // the other note counts everywhere now
  renderMoms();
  vPaint();
  $('#dMom').scrollIntoView({ block: 'center' });
}
async function cPlaces() {
  const Y = C.yer;
  $('#cAd').textContent = 'Kaçan yerler';
  Y.r = S.dVP && S.dVP.r;
  if (!Y.r) { cSay('Hazırlanıyor…'); Y.r = await vPrep(); if (C.why) throw C.why; }
  if (!Y.r || Y.r.music) { toast(Y.r ? 'Bu kayıtta sesinin yanında müzik var, burada çalışılamıyor.' : 'Bu kayıt şu an hazırlanamadı. Bir daha dokun.'); return; }
  try {
    for (;;) {
      $('#cSeg').innerHTML = Y.list.length > 1 ? Y.list.map((q, i) => '<i class="' + (i === Y.k ? 'now' : yRight(Y.id, q) ? 'on' : '') + '"></i>').join('') : '';
      const next = i => Y.list.findIndex((q, k) => k > i && !yRight(Y.id, q)), to = await yPlace(Y, Y.list[Y.k], next(Y.k) < 0);
      if (to === 'sing') return to;
      Y.k = next(Y.k);
      if (Y.k < 0) return;
    }
  } catch (e) { cEnough(e); }
}
CPARTS.yer = ['Kaçan yerler', cPlaces];

async function yPlace(Y, q, last) {              // up to three tries at one place
  let miss = 0, mute = 0;
  $('#cAd').textContent = Y.list.length > 1 ? (Y.k + 1) + '. yer · ' + fmtDur(q.t) : fmtDur(q.t);
  for (;;) {
    const L = EZ.line(Y.f, q), tune = await yTune(Y, L);
    if (C.why) throw C.why;
    const r = await cTry(() => yRound(Y, q, L, tune, miss));
    if (r.swap) {
      const m = EZ.other(Y.f, q);
      EZ.take(Y.f, Y.hop, q.t, m);
      yKeep('obur', Y.id, o => Object.assign(o || {}, { [q.t.toFixed(3)]: m }));
      Y.other = true;
      continue;
    }
    if (r.mute) { if (++mute > 1) { mute = 0; await cPaused('Sesini duyamadım. Telefonu biraz yaklaştır.'); } continue; }
    mute = 0;
    if (!r.ok) {
      if (++miss < 3) continue;
      cNote('Bugünlük burası yeter, yarın yine dene.');
    }
    const all = Y.list.every(z => yRight(Y.id, z));
    if (last && all) cNote((Y.list.length > 1 ? 'Kaçan yer kalmadı.' : 'Orası artık yerinde.') + ' Şimdi şarkıyı baştan söyle.');
    if (await cChoice(!last ? 'Sıradaki yer' : all ? 'Şimdi söyle' : 'Bitir', 'Bir daha')) return last && all ? 'sing' : '';
    miss = 0;
  }
}
// The line as a sound: loud enough also when the take is quiet, with a moment of silence in front for the iPhone's loudspeaker.
async function yTune(Y, L) {
  const key = 'yer|' + L.t0 + '|' + L.m.join();
  if (C.tunes.has(key)) return C.tunes.get(key);
  const sr = Y.r.sr, i0 = Math.max(0, Math.floor((L.t0 - 0.12) / Y.hop)), i1 = Math.min(Y.tr.length, Math.ceil((L.t1 + 0.3) / Y.hop)), a = Math.round(i0 * Y.hop * sr), b = Math.min(Y.r.x.length, Math.round(i1 * Y.hop * sr));
  const y = Y.other ? await EZ.tune(Y.r.x.subarray(a, b), sr, Y.tr.subarray(i0, i1), Y.hop, EZ.curve(Y.tr, Y.f, Y.hop).subarray(i0, i1)) : Y.r.y.subarray(a, b);
  const lead = IOS ? 0.3 : 0.08, z = new Float32Array(Math.round(lead * sr) + y.length), f = Math.round(0.015 * sr);
  let e = 0, pk = 0.001;
  for (let i = 0; i < y.length; i++) { e += y[i] * y[i]; pk = Math.max(pk, Math.abs(y[i])); }
  const g = Math.min(0.9 / pk, 0.16 / Math.sqrt(e / y.length + 1e-9), 12);
  for (let i = 0; i < y.length; i++) z[z.length - y.length + i] = y[i] * g * Math.min(1, i / f, (y.length - i) / f);
  const tune = { url: URL.createObjectURL(wavBlob(z, sr)), len: z.length / sr, at: L.ts.map(t => lead + t - i0 * Y.hop) };
  if (C.on) C.tunes.set(key, tune); else URL.revokeObjectURL(tune.url);
  return tune;
}
async function yRound(Y, q, L, tune, miss) {
  const N = L.m.map(m => m + Y.f.o), K = N.length, sc = C.sc = { k: 'mer', notes: N, mark: L.at, ph: 'play', dev: null, full: Math.max(900, (L.t1 - L.ts[K - 1]) * 1000 + 900) };
  const end = ['Burada bitir', () => cBreak(ENOUGH)];
  let act = '';
  for (;;) {
    act = ''; sc.ph = 'play';
    cNum(null);
    cSay(miss ? 'Bir daha dinle' : 'Dinle');
    cNote(miss > 1 ? 'Bu kez yavaş. ' + YSAY[q.kind] : miss ? YSAY[q.kind] : q.kind === 'mid' ? 'Altın nota iki türlü olabilir. Şarkıdaki bu değilse öbürünü çal.' : 'Kendi sesin, doğru notalarla. Altın nota, kaçan yer.');
    cBtns(end, q.kind === 'mid' ? ['Öbür nota', () => { act = 'swap'; cSkip(); }] : null);
    await cPlay(tune, miss > 1 ? 0.8 : 1);
    if (act) return { swap: true };
    sc.ph = 'open';
    const follow = cFollow(sc), fr = [];
    let ready = false;
    await cHear((raw, m, r, now) => {
      if (!ready) {
        ready = true; sc.ph = 'sing';
        cSay('Sıra sende', 'ok');
        cNote('Sözleriyle ya da “la” diye söyle.');
        cBtns(end, ['Tekrar çal', () => { act = 'again'; }]);
      }
      if (act) return true;
      fr.push([now, raw]);
      return follow(raw, m, now);
    });
    if (act) continue;
    const r = cMatch(fr, N);
    if (IOS) stopMic();
    if (r.n < 8) return { mute: true };
    const j = yJudge(Y, q, r, fr, N, L);
    if (j.ok) {                                  // kept at once: he may close the screen as soon as he reads it
      yKeep('duzelen', Y.id, a => Array.from(new Set((a || []).concat(yKey(q)))));
      cPut(d => { d.yer = (d.yer || 0) + 1; });
    }
    sc.ph = 'end'; sc.dev = r.notes.map(o => o.dev);
    cBtns(end, null);
    cSay(j.t, j.ok ? 'gold' : 'hi');
    cNote(j.s);
    await cSleep(j.ok ? 500 : 2000);
    return j;
  }
}
function yJudge(Y, q, r, fr, N, L) {
  const K = N.length, d = r.notes[L.at].dev, near = r.notes.filter(o => o.dev != null && Math.abs(o.dev) <= NEAR).length;
  if (K > 2 && near < Math.ceil(K * 0.6)) return r.shift ? { t: 'Melodi doğru, yeri ' + (r.shift < 0 ? 'aşağıda' : 'yukarıda'), s: 'Duyduğun yerden başla.' } : { t: 'Melodi karıştı', s: 'Önce dinle, aynısını içinden geçir, sonra söyle.' };
  if (d == null) return { t: 'Altın nota kaçtı', s: 'Orada biraz daha dur.' };
  if (q.kind === 'drop' && Math.abs(d) <= YNEAR) {
    const was = [];                              // the same note in the take, measured the same way
    for (let i = Math.round(L.ts[L.at] / Y.hop); i < Math.min(Y.tr.length, L.t1 / Y.hop); i++) was.push([i * Y.hop * 1000, isNaN(Y.tr[i]) ? null : Y.tr[i]]);
    const e = yEnd(fr, N[L.at], r.oct);
    if (e.len < yEnd(was, N[L.at], 0).len * 0.55) return { t: 'Kısa kesildi', s: 'Son sesi biraz daha tut.' };
    return e.fell < -25 ? { t: 'Sonu yine düştü', s: YSAY.drop } : { ok: true, t: 'Düzeldi', s: 'Uzun ses bu kez sonuna kadar yerinde.' };
  }
  if (Math.abs(d) <= YNEAR) return { ok: true, t: 'Düzeldi', s: q.kind === 'hi' ? 'Orada yükseğe kaçıyordun, şimdi tam yerinde.' : q.kind === 'mid' ? 'Arada kalan ses şimdi tam yerinde.' : 'Orada sesin düşük kalıyordu, şimdi tam yerinde.' };
  return { t: Math.abs(d) <= 60 ? 'Az kaldı' : 'Henüz değil', s: d < 0 ? YSAY.lo : YSAY.hi };
}
function yEnd(fr, note, oct) {                   // the last long note: how long it was held, how many cents its end sank
  const p = fr.filter(x => x[1] != null).map(x => [x[0], cOct(x[1] + oct, note) - note]);
  let z = p.length;                              // a short flick as the voice lets go is not part of the note, sinking for longer is
  while (z > 0 && Math.abs(p[z - 1][1]) >= 1.6 && p[p.length - 1][0] - p[z - 1][0] < 250) z--;
  const sank = z < p.length && p[z][1] < 0 && p[p.length - 1][0] - p[z][0] > 120;
  let i = z;
  while (i > 0 && Math.abs(p[i - 1][1]) < 1.6 && (i === z || p[i][0] - p[i - 1][0] < 250)) i--;
  const s = p.slice(i, z);
  if (s.length < 6) return { len: 0, fell: 0 };
  const t1 = s[s.length - 1][0], len = (t1 - s[0][0]) / 1000, core = s.slice(Math.floor(s.length * 0.25), Math.ceil(s.length * 0.75)).map(x => x[1]);
  return { len: len, fell: sank ? -100 : (median(s.filter(x => t1 - x[0] <= 250).map(x => x[1])) - median(core)) * 100 };
}
