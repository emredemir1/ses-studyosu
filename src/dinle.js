/* ---------- the same take, put right ---------- */
// Three ways to hear a take: as it was sung, the same voice on the notes that were meant, and that with a studio sound on it.
// Worked out on the phone while the page is open. Nothing is stored and the take itself never changes.
const VSAY = {
  sen: 'Aynı yeri bir de doğru notalarla dinle.',
  dogru: 'Senin sesin, doğru notalarla. Notaları söyleyişinden bulur, arada yanılabilir.',
  stud: 'Doğru notalar, üstüne stüdyo sesi. Şimdi Paylaş’a basarsan bu hâli gider.'
};
const VMAX = 420;                                // seconds: longer takes would need too much of the phone's memory
let vT = 0;
S.dV = 'sen'; S.dVU = {}; S.dVP = S.dClip = S.dFix = S.dWant = S.dRow = null;

function vCan(t) { return !!(t && t.stats && t.blob && !t.mix && dLen() <= VMAX); }
function vReset() {
  clearTimeout(vT);
  for (const k in S.dVU) URL.revokeObjectURL(S.dVU[k].url);
  clipOff();
  S.dV = 'sen'; S.dVU = {}; S.dVP = S.dFix = S.dWant = S.dRow = null;
}
function vOpen() {                               // the page is up: start working before he asks
  vPaint();
  if (vCan(S.cur)) vT = setTimeout(vPrep, 500);
}
// Is it only a voice? Between the lines a solo take falls almost silent, a song with instruments does not.
function vAlone(x, sr) {
  const w = Math.round(sr * 0.05), r = [];
  for (let i = 0; i + w <= x.length; i += w) { let e = 0; for (let j = i; j < i + w; j += 2) e += x[j] * x[j]; r.push(Math.sqrt(2 * e / w)); }
  r.sort((a, b) => a - b);
  return r.length < 40 || r[Math.floor(r.length * 0.9)] > 18 * r[Math.floor(r.length * 0.08)];
}
function vPrep() {
  const t = S.cur;
  if (S.dVP && S.dVP.t === t) return S.dVP.p;
  const V = S.dVP = { t: t, r: null }, gone = () => S.dVP !== V || S.view !== 'detail', tr = S.dTrack, hop = S.dHop, show = S.dShow, f = S.dEz;
  V.p = (async () => {
    const m = await decodeMono(t.blob, 32000);
    if (gone()) return null;
    if (!vAlone(m.x, m.sr)) return { music: true };
    const c = EZ.curve(tr, f, hop), y = await EZ.tune(m.x, m.sr, tr, hop, c, gone);
    if (!y || gone()) return null;
    S.dFix = show.map((v, i) => v + c[i]);
    return { x: m.x, y: y, sr: m.sr };
  })().catch(() => null).then(r => {
    if (S.dVP === V) { V.r = r; if (!r) S.dVP = null; vPaint(); }
    return r;
  });
  return V.p;
}
async function vMake(v) {
  if (S.dVU[v]) return true;
  const t = S.cur, r = await vPrep();
  if (!r || r.music) return false;
  const blob = v === 'stud' ? await vStudio(r.y, r.sr) : wavBlob(r.y, r.sr);
  if (S.cur !== t || S.view !== 'detail') return false;
  if (!S.dVU[v]) S.dVU[v] = { blob: blob, url: URL.createObjectURL(blob) };
  return true;
}
// The voice is evened out, cleared and set in a room. Between the lines the noise of the room he sang in steps back.
async function vStudio(y, sr) {
  const n = y.length, tr = S.dTrack, hop = S.dHop, N = tr.length, OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  let e = 0, k = 0;
  for (let i = 0; i < n; i += 7) { const f = Math.floor(i / sr / hop); if (f < N && !isNaN(tr[f])) { e += y[i] * y[i]; k++; } }
  const own = Math.sqrt(e / Math.max(1, k) + 1e-9), lift = Math.min(12, 0.1 / own), near = new Uint8Array(N), a = Math.round(0.3 / hop), b = Math.round(0.45 / hop);
  for (let i = 0, run = 0; i < N; i++) {          // a line: 0.3 s before its first note to 0.45 s after its last
    run = isNaN(tr[i]) ? 0 : run + 1;
    if (run === 8) near.fill(1, Math.max(0, i - 7 - a), i);
    if (run >= 8) near.fill(1, i, Math.min(N, i + b));
  }
  const c = new OAC(2, n + Math.round(sr * 1.6), sr), buf = c.createBuffer(1, n, sr), d = buf.getChannelData(0);
  for (let i = 0, g = 0; i < n; i++) { const f = Math.floor(i / sr / hop); g += ((f < N && near[f] ? 1 : 0.12) - g) * 0.0012; d[i] = y[i] * lift * g; }
  const eq = (type, f, gain, q) => { const o = c.createBiquadFilter(); o.type = type; o.frequency.value = f; if (gain) o.gain.value = gain; if (q) o.Q.value = q; return o; };
  const vol = v => { const o = c.createGain(); o.gain.value = v; return o; };
  const wait = (s, v, pan) => { const o = c.createDelay(0.2), g = vol(v); o.delayTime.value = s; o.connect(g); if (pan == null) return [o, g]; const m = c.createChannelMerger(2); g.connect(m, 0, pan); return [o, m]; };
  const src = c.createBufferSource(), press = c.createDynamicsCompressor(), dry = vol(0.9), room = c.createConvolver();
  src.buffer = buf;
  press.threshold.value = -24; press.knee.value = 14; press.ratio.value = 3; press.attack.value = 0.006; press.release.value = 0.16;
  let o = src;
  for (const q of [eq('highpass', 85), eq('peaking', 290, -2.5, 0.9), eq('peaking', 3200, 2.5, 0.8), eq('highshelf', 8500, 2.5), press]) { o.connect(q); o = q; }
  o.connect(dry); dry.connect(c.destination);
  for (const [s, v, pan] of [[0.011, 0.16, 0], [0.017, 0.16, 1]]) { const [i, m] = wait(s, v, pan); o.connect(i); m.connect(c.destination); }   // a little width
  const ir = c.createBuffer(2, Math.round(sr * 1.5), sr);
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 1073741823.5 - 1; };
  for (let ch = 0; ch < 2; ch++) {                // the tail of a small hall: noise that dies away, its brightness first
    const h = ir.getChannelData(ch);
    for (let i = 0, lp = 0; i < h.length; i++) { const t = i / sr; lp += (rnd() - lp) * (0.12 + 0.55 * Math.exp(-t * 3.5)); h[i] = lp * Math.exp(-t * 5.2) * Math.min(1, i / (sr * 0.004)); }
  }
  room.buffer = ir;
  const [pre, out] = wait(0.026, 0.3), low = eq('highpass', 230);
  o.connect(pre); out.connect(low); low.connect(room); room.connect(c.destination);
  src.start();
  const r = await new Promise((res, rej) => { c.oncomplete = q => res(q.renderedBuffer); try { const p = c.startRendering(); if (p && p.then) p.then(res, rej); } catch (q) { rej(q); } });
  const L = r.getChannelData(0), R = r.getChannelData(1);     // levelled, but never so much louder than the take that it startles
  let s = 0, m = 0;
  for (let i = 0; i < n; i += 5) { const f = Math.floor(i / sr / hop); if (f < N && !isNaN(tr[f])) { s += L[i] * L[i] + R[i] * R[i]; m += 2; } }
  const g = Math.max(0.05, Math.min(0.14, own * 2.8)) / Math.sqrt(s / Math.max(1, m) + 1e-9), soft = v => { const q = Math.abs(v); return q < 0.7 ? v : Math.sign(v) * (0.7 + 0.28 * Math.tanh((q - 0.7) / 0.28)); };
  for (let i = 0; i < L.length; i++) { L[i] = soft(L[i] * g); R[i] = soft(R[i] * g); }
  return wavBlob([L, R], sr);
}

/* playing them */
function vNow() { return !!S.dFix && (S.dClip ? S.dClip.both && ($('#dAudio').currentTime || 0) >= S.dClip.len + S.dClip.gap : S.dV !== 'sen'); }
function clipAt(t) { const c = S.dClip; return c.t0 + (t <= c.len ? t : t < c.len + c.gap ? c.len : Math.min(c.len, t - c.len - c.gap)); }
function clipOff() { if (S.dClip) { URL.revokeObjectURL(S.dClip.url); S.dClip = null; } }
// Back to a breath, so that both voices say the same words: the nearest silence of a quarter second, else the longest one of the last six seconds.
function vLine(t) {
  const tr = S.dTrack, hop = S.dHop, i0 = Math.min(tr.length - 1, Math.round(t / hop)), i1 = Math.max(0, i0 - Math.round(6 / hop));
  let best = 0, at = -1, sung = false;
  for (let i = i0; i >= i1; i--) {
    if (!isNaN(tr[i])) { sung = true; continue; }
    let j = i;
    while (j > i1 && isNaN(tr[j - 1])) j--;
    const rest = (i - j + 1) * hop;
    if (sung && rest >= 0.05 && rest > best) { best = rest; at = i + 1; if (rest >= 0.25) break; }
    i = j;
  }
  return at > 0 ? Math.max(0, at * hop - 0.12) : i1 === 0 ? 0 : sung ? t - 4 : t;
}
function vPlay(v, t, play) {
  const a = $('#dAudio'), r = S.dVP && S.dVP.r;
  if (v === 'sen' && r && r.x && (!S.dWav || S.dWav === 'wait')) S.dWav = URL.createObjectURL(wavBlob(r.x, r.sr));     // cut from the same sound as the other two
  const url = v !== 'sen' ? S.dVU[v].url : S.dWav && S.dWav !== 'wait' ? S.dWav : S.dUrl;
  S.dV = v; S.dStop = 0; S.dRow = null;
  S.dJump = url === S.dUrl ? [t, play] : null;   // dWhole() may still swap the file for its decoded sound: it goes on from here
  dLoad(url, t);
  clipOff();
  if (play) { audioMode(true); dLoud(); a.play().catch(() => {}); if (!dRaf) dRaf = requestAnimationFrame(dLoop); }
  vPaint();
  drawDetail();
}
async function vPick(v) {
  const a = $('#dAudio'), t = S.cur;
  if (v === S.dV && !S.dClip && !S.dWant) { if (a.paused) dStart(false); return; }
  S.dWant = v; S.dRow = null;
  if (v !== 'sen' && !S.dVU[v]) {
    unlockD();                                   // iPhone lets it start by itself later only if something played inside the tap
    vPaint();
    const ok = await vMake(v);
    if (S.cur !== t || S.view !== 'detail' || S.dWant !== v) return;
    if (!ok) { S.dWant = null; vPaint(); if (!(S.dVP && S.dVP.r)) toast('Bu kayıt şu an hazırlanamadı. Bir daha dokun.'); return; }
  }
  S.dWant = null;
  const at = vLine(dCur());
  momNow(-1);
  vPlay(v, at, true);
}
function vPaint() {
  const box = $('#dVer'), say = $('#dVerSay'), can = vCan(S.cur), r = S.dVP && S.dVP.r, turn = $('#dMom [data-go=yer]');
  if (turn) turn.hidden = !can || !!(r && r.music);
  box.hidden = !can || !!(r && r.music);
  say.hidden = !can;
  if (!can) return;
  const on = S.dWant || S.dV;
  box.querySelectorAll('button').forEach(b => { const k = b.dataset.v === on; b.classList.toggle('on', k); b.setAttribute('aria-pressed', k); });
  say.textContent = r && r.music ? 'Bu kayıtta sesinin yanında müzik ya da gürültü var. Doğru notalarla dinlemek, yalnız sesinin olduğu kayıtlarda oluyor.' : S.dWant && S.dWant !== 'sen' && !S.dVU[S.dWant] ? 'Hazırlanıyor…' : VSAY[on];
}
// A row of "Buraları dinle": first what he sang, then the same second on the right notes, in one piece of sound.
async function vPair(i) {
  const q = S.dMom[i], t = S.cur, a = $('#dAudio'), own = () => { vPlay('sen', Math.max(0, q.t - 1), true); S.dStop = q.t1 + 0.8; momNow(i); };
  if (q.kind === 'ok' || !vCan(t)) { own(); return; }
  if (!a.paused) a.pause();
  unlockD();
  S.dRow = i; S.dWant = null;
  momNow(i, 'Hazırlanıyor…');
  const r = await vPrep();
  if (S.cur !== t || S.view !== 'detail' || S.dRow !== i) return;      // he went on to something else
  S.dRow = null;
  if (!r || r.music) { own(); return; }
  const t0 = Math.max(0, q.t - 0.9), t1 = Math.min(r.x.length / r.sr, q.t1 + 0.7), n = Math.floor((t1 - t0) * r.sr), g = Math.round(0.5 * r.sr), at = Math.floor(t0 * r.sr), z = new Float32Array(2 * n + g), f = Math.round(0.02 * r.sr);
  for (let j = 0; j < n; j++) { const w = Math.min(1, j / f, (n - j) / f); z[j] = r.x[at + j] * w; z[n + g + j] = r.y[at + j] * w; }
  clipOff();
  S.dStop = 0; S.dJump = null;
  S.dClip = { i: i, t0: t0, len: n / r.sr, gap: g / r.sr, both: true, url: URL.createObjectURL(wavBlob(z, r.sr)) };
  dLoad(S.dClip.url, 0);
  audioMode(true);
  dLoud();
  a.play().catch(() => {});
  momNow(i, 'Önce söylediğin…');
}
function vTold() {                               // the row says which of the two is playing
  if (S.dClip && S.dNow === S.dClip.i && ($('#dAudio').currentTime || 0) >= S.dClip.len + S.dClip.gap * 0.5) momNow(S.dNow, 'Şimdi doğrusu', true);
}
