const $ = s => document.querySelector(s);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), perf = () => performance.now() / 1000;
const show = id => { for (const s of document.querySelectorAll('body>section')) s.hidden = s.id !== id; $('.tabs').hidden = id === 's1'; window.scrollTo(0, 0); };
const err = t => { const e = $('#hata'); e.hidden = !t; e.textContent = t || ''; if (t) { show('s0'); } };
const awake = async () => { try { lock = await navigator.wakeLock.request('screen'); } catch (e) {} };
let lock = null, ctx = null, tap = null, cc = null, S = null, run = null, raf = 0;

/* "10 notanın 7'si" için sayı eki */
function ek(n) {
  const b = { 1: 'i', 2: 'si', 3: 'ü', 4: 'ü', 5: 'i', 6: 'sı', 7: 'si', 8: 'i', 9: 'u' }, o = { 10: 'u', 20: 'si', 30: 'u', 40: 'ı', 50: 'si', 60: 'ı', 70: 'i', 80: 'i', 90: 'ı' };
  return n + '’' + (n % 10 ? b[n % 10] : n % 100 ? o[n % 100] : 'ü');
}

/* ---- şarkılar: linkle gelir, telefonda kalır. Sıra linkteki sıradır ---- */
function songs() { return store.get('kar.sarkilar', []); }
function addSong(k) {
  const s = Nota.parse(k), l = songs(), old = l.find(x => x.i === s.id);
  if (old && old.v > s.v) return Nota.parse(old.k);
  // yeni sürüm başka bir videoyla geldiyse eski video seçimi unutulur
  if (old && old.v < s.v && Nota.parse(old.k).ys[0] !== s.ys[0]) { const a = store.get('kar.video', {}); delete a[s.id]; store.set('kar.video', a); }
  store.set('kar.sarkilar', [{ i: s.id, v: s.v, t: s.t, a: s.a, h: s.gift, k: k }].concat(l.filter(x => x.i !== s.id)).slice(0, 60));
  return s;
}
function groups() {
  if (S.gr) return S.gr;
  const g = S.gr = [];
  for (const q of S.secs) { const l = g[g.length - 1]; if (l && l.n === q.n) l.b = q.i; else g.push({ n: q.n, a: q.i, b: q.i }); }
  const c = {}, k = {}; for (const x of g) c[x.n] = (c[x.n] || 0) + 1;
  for (const x of g) x.t = c[x.n] > 1 ? x.n + ' ' + (k[x.n] = (k[x.n] || 0) + 1) : x.n;
  return g;
}
/* linkte tek şarkı varsa o açılır, birkaç şarkı varsa liste */
function open(k) {
  const l = Nota.split(k); let s = null, bad = !l.length;
  for (const x of l.slice().reverse()) { try { s = addSong(x); } catch (e) { bad = true; } }
  S = l.length === 1 ? s : null;
  err(bad ? 'Bu linkteki şarkı okunamadı. Uygulamalarım’dan yeniden aç.' : ''); home();
}
const NASIL = $('#nasil').textContent;
function home() {
  drop(); show('s0');
  const l = songs(), ul = $('#liste'); ul.innerHTML = '';
  $('#sSarki').hidden = $('#sAlt').hidden = !S; $('#sListe').hidden = ul.hidden = !!S; $('#bos').hidden = !!l.length; $('#sec').hidden = !l.length;
  $('#sarkilar').hidden = l.length < 2;
  if (S) {
    setVideo(store.get('kar.video', {})[S.id] || S.ys[0] || '');
    $('#ad').textContent = S.t; $('#kim').textContent = S.a; $('#nasil').textContent = S.d || NASIL; document.title = S.t + ' · Ses Stüdyosu';
    $('#kulNot').hidden = !!(HP || S.mic); if (!HP && S.mic) { mode = S.mic; dv = nudged(); } $('#kulLink').href = 'kulaklik.html' + (S.y ? '#v=' + S.y : '');
    place(); $('#calis').hidden = !groups().some(practice);
    return;
  }
  document.title = 'Karaoke · Ses Stüdyosu';
  for (const x of l) {
    const li = document.createElement('li'), b = document.createElement('button'), t = document.createElement('span'), a = document.createElement('small');
    t.textContent = x.t; a.textContent = x.a; b.append(t, a); li.append(b); ul.append(li);
    b.onclick = () => { S = Nota.parse(x.k); err(''); history.pushState({ s: x.i }, ''); home(); };
    if (x.h && !store.get('kar.acilan', []).includes(x.i)) gift(x, li, b);
  }
}
/* hediye şarkı listede paketli durur: ilk dokunuş paketi açar, ikincisi şarkıya götürür */
function gift(x, li, b) {
  const go = b.onclick; li.className = 'hediye'; b.className = 'paket'; b.setAttribute('aria-label', 'Sana bir hediye var. Açmak için dokun.');
  b.insertAdjacentHTML('beforeend', '<i class="sol"><b>Sana bir<br>hediye</b><em>Dokun, aç</em></i><i class="sag"></i><svg viewBox="0 0 128 104" aria-hidden="true"><g stroke="#7d0a1e" stroke-width="3" stroke-linejoin="round" fill="#d81f3f"><path d="M60 54 34 98l16-5 6 11 14-46zM68 54l26 44-16-5-6 11-14-46z" fill="#b8142f"/><path d="M62 50C46 16 14 4 6 20S24 62 62 54zM66 50c16-34 48-46 56-30s-18 42-56 34z"/><path d="M54 48C42 30 26 22 20 27s10 22 34 24zM74 48c12-18 28-26 34-21s-10 22-34 24z" fill="#7d0a1e" stroke="none"/><rect x="51" y="38" width="26" height="26" rx="9"/></g></svg>');
  b.onclick = () => {
    store.set('kar.acilan', store.get('kar.acilan', []).concat(x.i)); b.classList.add('acildi'); b.removeAttribute('aria-label'); b.onclick = go;
    ['--iyi', '--krem', '--al', '--isik', '--yk', '--iyi', '--krem', '--al', '--isik', '--yk', '--iyi', '--al'].forEach((c, i) => {
      const p = document.createElement('i'), a = i * 2.4, r = 70 + i * 37 % 80; p.className = 'pul';
      p.style.cssText = 'width:' + (16 + i * 7 % 22) + 'px;background:var(' + c + ');--x:' + Math.round(Math.cos(a) * r * 1.25) + 'px;--y:' + Math.round(Math.sin(a) * r) + 'px'; p.onanimationend = () => p.remove(); li.append(p);
    });
  };
}
/* yeri bilinen bir nakarat tek başına çalışılabilir */
const practice = g => g.n === 'Nakarat' && !isNaN(S.secs[g.a].o);
/* listeye dönüş: telefonun geri hareketi de aynı yolu izler */
function toList() { if (history.state && history.state.s) history.back(); else { S = null; home(); } }
window.addEventListener('popstate', e => { stop(); const x = e.state && songs().find(z => z.i === e.state.s); S = x ? Nota.parse(x.k) : null; home(); });

/* ---- notaların videodaki yeri ----
   sec.o: şarkının 0'ı videoda hangi saniyede duyuluyor (bölüm bölüm). S.r: videonun hızı, S.k: tonu (notalara göre).
   lag(): sesin mikrofondan ekrana gecikmesi. dv: elle yapılan "geç/erken geliyor" ayarı, yalnız çizimi kaydırır, puana karışmaz. */
let HP = store.get('kar.kulaklik', null), mode = HP && HP.mode || 'phone';
function lag() { return HP && HP.d > 0 && HP.ol > 0 && HP.mode === mode ? clamp(HP.d - HP.ol, 0.02, 0.3) : mode === 'headset' ? 0.15 : 0.06; }
const nudged = () => store.get('kar.gecikme', {})[mode] || 0;
let dv = nudged(), tried = '';
const key = () => S.id + '|' + S.y;
function place() {
  const sv = store.get('kar.kayma', {})[key()];
  // ara müziğinin uzunluğu bilinmeyen parçalar (p > 0) ancak söylenince yerini bulur
  const put = o => { for (const q of S.secs) q.o = q.p ? NaN : o; };
  // linkte yeri olan videonun hızı kesindir (2). Eski bir söyleyişten başka hızla kalan yer o videoda geçmez
  const exact = S.o != null; S.placed = true; S.loose = false; S.tempo = exact ? 2 : 0; S.r = S.r0; Nota.tone(S, S.k0);
  if (sv && sv.o.length === S.secs.length && !(exact && (S.v > sv.v || Math.abs((sv.r || S.r0) - S.r0) > 1e-4))) { S.r = sv.r || S.r0; S.tempo = S.tempo || +!!sv.t; Nota.tone(S, sv.k || 0); S.secs.forEach((q, i) => { q.o = sv.o[i] == null ? NaN : sv.o[i]; }); }
  else if (exact) { put(S.o); S.loose = S.guess; }
  else {
    // kulaklık denemesinde aynı videoyla söylenen dizeler varsa yer oradan bulunur
    const d = store.get('kar.deneme', null), f = d && d.y === S.y && tried !== key() ? Nota.fit(S, frames(d.sg), -30, 90, 0, S.secs.filter(q => !q.p).length - 1) : null;
    tried = key();
    if (sure(f)) { put(f.o - lag()); savePlace(); }
    else { S.placed = false; put(NaN); }
  }
}
const sure = f => !!f && f.n >= 4.5 && ((f.q >= 0.5 && f.gap >= 0.12) || (f.q >= 0.2 && f.gap >= 0.25));
/* [[başlangıç, süre, midi], ...] parçalarını eşit adımlı ize çevirir */
function frames(sg) {
  const o = []; let t = sg.length ? sg[0][0] - 1 : 0;
  for (const [a, d, m] of sg) { for (; t < a; t += 0.05) o.push([t, null]); for (; t < a + d; t += 0.05) o.push([t, m]); }
  return o;
}
function savePlace() {
  if (!S.placed) return;
  const a = store.get('kar.kayma', {}); a[key()] = { v: S.v, at: Date.now(), o: S.secs.map(q => +q.o.toFixed(3)), r: +S.r.toFixed(5), k: S.k, t: !!S.tempo }; store.set('kar.kayma', a);
}
// at, end: notanın ekrandaki yeri. sa, sz: o notayı söyleyen sesin geldiği an
const at = n => S.secs[n.q].o + n.s * S.r + dv, end = n => S.secs[n.q].o + n.e * S.r + dv;
const sa = n => S.secs[n.q].o + n.s * S.r + run.L, sz = n => S.secs[n.q].o + n.e * S.r + run.L;

/* ---- video ---- */
const clk = makeVideoClock();
let yt = null, st = -1;
// linkteki yer (o) listedeki videolar içindir, elle verilen videonun yeri sesten bulunur
function setVideo(id) { const i = S.ys.indexOf(id), o = S.os[i]; S.y = id; S.o = o == null ? null : o; S.from = S.fs[i] || 0; }
function useVideo(id) { setVideo(id); place(); warn(''); track(); openVideo(S.from); }
/* şarkının video listesinde sıradaki. loop: sondan başa döner. Elle verilen video açılmazsa listeye geçilmez */
function nextVideo(loop) { const i = S.ys.indexOf(S.y) + 1, id = S.ys[loop ? i % S.ys.length : i || -1]; if (!id || id === S.y) return false; useVideo(id); return true; }
/* oynayan video bir dahaki sefer için hatırlanır */
function keepVideo() { const a = store.get('kar.video', {}); if ((a[S.id] || S.ys[0]) === S.y) return; if (S.y === S.ys[0]) delete a[S.id]; else a[S.id] = S.y; store.set('kar.video', a); }
async function openVideo(from) {
  if (yt && yt._y === S.y) { clk.reset(); try { yt.seekTo(from || 0, true); yt.playVideo(); } catch (e) {} return; }
  st = -1; clk.reset();
  try { await ytApi(); } catch (e) { return warn('YouTube açılmadı. İnternetini kontrol edip yeniden dene.'); }
  if (yt) { try { yt.destroy(); } catch (e) {} const h = document.createElement('div'); h.id = 'yt'; $('.video').replaceChildren(h); }
  yt = new window.YT.Player('yt', {
    videoId: S.y, host: 'https://www.youtube-nocookie.com', playerVars: { playsinline: 1, rel: 0, iv_load_policy: 3, fs: 0, origin: location.origin },
    events: {
      onReady: () => { try { if (from) yt.seekTo(from, true); yt.playVideo(); } catch (e) {} },
      onStateChange: e => { st = e.data; if (!run) return; if (st === 1) { clk.reset(); run.on = true; keepVideo(); } else if (st === 0) finish(); else run.on = false; },
      // 2, 5, 100, 101, 150: bu video açılmıyor, sıradaki denenir. Ötekiler videoyla ilgili değildir
      onError: e => { if (!run || ([2, 5, 100, 101, 150].includes(e.data) && nextVideo())) return; warn('Bu video burada açılmıyor (' + e.data + ').'); settings(); $('#vIn').focus(); }
    }
  });
  yt._y = S.y;
}
function warn(t) { const u = $('#uyari'); u.hidden = !t; u.textContent = t || ''; }

/* ---- söyleme ---- */
async function openMic() {
  await Mic.open(mode);
  await wait(400);
  ctx = await newCtx(ctx); cc = makeCtxClock(ctx);
  if (tap) tap.stop();
  tap = await pitchTap(ctx, Mic.stream, hear, keep);
}
async function begin(part) {
  if (!Mic.canUse()) return err('Bu görünüm mikrofonu açamıyor. Linki Safari’de ya da Chrome’da aç.');
  drop(); err(''); show('s1'); warn(''); awake();
  $('#bolum').textContent = 'Hazırlanıyor'; $('#skor').textContent = '';
  run = { part: part || null, on: false, F: null, res: {}, j: -1, tv: NaN, msg: '', msgT: 0, gate: GATE, intro: [], offRun: 0 };
  track();
  if (!raf) raf = requestAnimationFrame(frame);
  try { if (!Mic.live() || !ctx || ctx.state !== 'running' || !tap) await openMic(); }
  catch (e) {
    run = null;
    return err(e && e.name === 'NotAllowedError' ? 'Mikrofona izin verilmedi. Ayarlar’da bu tarayıcının Mikrofon iznini aç, sonra yeniden başla.' : 'Mikrofon açılamadı (' + (e && e.name || 'hata') + '). Sayfayı yenileyip yeniden dene.');
  }
  if (!run) return;
  const from = part ? Math.max(0, at(S.notes[S.secs[part.a].a]) - 3.6) : S.from;
  if (part) { run.from = from; run.to = end(S.notes[S.secs[part.b].b - 1]) + 1; }
  openVideo(from);
}
function track() { run.L = lag(); run.F = Nota.follower(S, run.L, S.placed, S.tempo); if (run.part) run.F.only(S.secs[run.part.a].p); run.res = {}; run.j = -1; run.intro = []; run.known = S.placed; run.bleed = false; run.rec = Kayit.recorder(); }
/* mikrofondan gelen her 20 ms */
function hear(tc, m, sm, rms) {
  if (!run || !run.on || !clk.ok()) return;
  const tv = clk.at(cc.perf(tc)), F = run.F;
  if (F.push(tv, m != null && rms >= run.gate ? m : null)) again(tv); // videoda geri sarıldı
  // söz başlamadan mikrofona gelen ses: kulaklık yoksa burada müzik duyulur
  const quiet = run.known ? tv < at(S.notes[0]) - 1.2 : tv < F.t0 + 7;
  if (quiet && !run.part) {
    run.intro.push([m != null && rms > 0.004, rms]);
    if (run.intro.length % 25 === 0 && run.intro.length >= 100) {
      const v = run.intro.filter(p => p[0]).length / run.intro.length, r = run.intro.map(p => p[1]).sort((a, b) => a - b);
      run.bleed = v > 0.4; if (run.bleed) warn('Mikrofon müziği duyuyor. Kulaklığın takılı ve bağlı mı?');
      else { warn(''); run.gate = clamp(r[Math.floor(r.length * 0.95)] * 1.8, GATE, 0.02); }
    }
  }
}
/* aynı sesin kendisi, kayıt için */
function keep(tc, x) { if (run && run.on && clk.ok()) run.rec.push(clk.at(cc.perf(tc)), tc, ctx.sampleRate, x); }
/* tv'den sonraki notalar yeniden puanlanır */
function again(tv) { run.j = -1; for (const n of S.notes) if (!(sz(n) + 0.35 <= tv)) delete run.res[n.i]; }
const inPart = n => !run.part || (n.q >= run.part.a && n.q <= run.part.b);
function follow(tv) {
  if (isNaN(run.F.t0)) return; // mikrofondan henüz ses gelmedi
  // müzik mikrofona karışıyorsa ilk ses müziktir, notalar ona oturtulmaz
  if (run.bleed && !run.known && tv < run.F.t0 + 8) return;
  const F = run.F, e = F.step(tv);
  if (e) { S.placed = F.placed; again(e.since); if (e.t === 'kaydi') note('Notalar yeniden oturdu'); else if (e.t === 'ton') note('Notalar videonun tonuna geçti'); }
  if (!S.placed) return;
  if (run.j < 0) { run.j = S.notes.findIndex(n => sa(n) >= F.t0 - 0.1 && inPart(n) && !run.res[n.i]); if (run.j < 0) run.j = S.notes.length; }
  while (run.j < S.notes.length && sz(S.notes[run.j]) + 0.35 < tv) {
    const n = S.notes[run.j++]; if (!inPart(n)) break;
    const r = run.res[n.i] = Nota.judge(n, F.sung, S.secs[n.q].o + run.L, S.r);
    if (n.g) continue;
    run.offRun = r.k === 'off' ? run.offRun + 1 : 0;
    if (run.offRun === 14) warn('Sesini duyamıyorum. Mikrofona biraz yaklaş.'); else if (run.offRun === 0 && !run.bleed && !$('#uyari').hidden) warn('');
  }
}
function note(t) { run.msg = t; run.msgT = perf(); }

/* ---- çizim ---- */
const cam = { lo: 50, hi: 72, set: false };
function frame() {
  if ($('#s1').hidden) { raf = 0; return; }
  raf = requestAnimationFrame(frame);
  const p = perf();
  if (cc && ctx) cc.tick();
  if (yt && yt.getCurrentTime && st === 1) { try { clk.feed(yt.getCurrentTime(), p); } catch (e) {} }
  if (run && run.on && clk.ok()) { run.tv = clk.at(p); follow(run.tv); if (run.to && run.tv > run.to) return finish(); if (S.placed && !S.more && run.tv > end(S.notes[S.notes.length - 1]) + 4) return finish(); }
  draw(run ? run.tv : NaN, p);
}
function pill(g, x, y, w, h) { const r = Math.min(h / 2, w / 2); g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else { g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); } }
let lastP = 0, hint = { d: 0, t: 0 };
function draw(tv, p) {
  const c = $('#sahne'), g = c.getContext('2d'), r = Math.min(3, window.devicePixelRatio || 1), W = c.clientWidth, H = c.clientHeight, dt = Math.min(0.1, p - lastP); lastP = p;
  if (c.width !== Math.round(W * r) || c.height !== Math.round(H * r)) { c.width = Math.round(W * r); c.height = Math.round(H * r); }
  g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, W, H);
  const x0 = Math.round(W * 0.27), pps = clamp(W * 0.25, 84, 150), L = (run ? run.L : 0) - dv; // sesin çizildiği yer: geldiği an - L
  const big = (t, y, s, col) => { g.font = '800 ' + s + 'px "Bricolage Grotesque",Figtree,sans-serif'; g.fillStyle = col || '#fff2e0'; g.textAlign = 'center'; g.textBaseline = 'middle'; lines(g, t, W - 40).forEach((l, i, a) => g.fillText(l, W / 2, y + (i - (a.length - 1) / 2) * s * 1.18)); };
  // sahne ışığı: şu an duyulan yer
  const b = g.createLinearGradient(x0 - 46, 0, x0 + 46, 0); b.addColorStop(0, 'rgba(255,193,77,0)'); b.addColorStop(0.5, 'rgba(255,193,77,.17)'); b.addColorStop(1, 'rgba(255,193,77,0)');
  g.fillStyle = b; g.fillRect(x0 - 46, 0, 92, H); g.fillStyle = 'rgba(255,242,224,.6)'; g.fillRect(x0 - 1, 0, 2, H);
  if (!run) return;
  if (isNaN(tv) || (st !== 1 && st !== 3)) {
    if (yt && st !== 1) big(isNaN(tv) ? (ctx && ctx.state !== 'running' ? 'Mikrofon için buraya dokun' : 'Videoda ▶ düğmesine bas') : 'Durdu. Videoda ▶ ile sürer.', H * 0.4, 28);
    if (isNaN(tv)) return;
  }
  const near = [], x = run.F.sung;
  if (S.placed) for (const n of S.notes) { const a = at(n), z = end(n); if (z > tv - x0 / pps - 0.3 && a < tv + (W - x0) / pps + 0.3) near.push([n, a, z]); }
  // görünen notalara göre dikey yer
  let lo = Infinity, hi = -Infinity;
  for (const [n] of near) { lo = Math.min(lo, n.m); hi = Math.max(hi, n.m); }
  if (lo === Infinity) { const nx = S.placed ? S.notes.find(n => at(n) > tv) : null; if (nx) { lo = S.notes.slice(nx.i, nx.i + 8).reduce((m, n) => Math.min(m, n.m), 99); hi = S.notes.slice(nx.i, nx.i + 8).reduce((m, n) => Math.max(m, n.m), 0); } else { lo = S.lo; hi = S.hi; } }
  lo -= 2.6; hi += 2.6; if (hi - lo < 12) { const m = (hi + lo) / 2; lo = m - 6; hi = m + 6; }
  const e = cam.set ? 1 - Math.exp(-dt / 0.45) : 1; cam.lo += (lo - cam.lo) * e; cam.hi += (hi - cam.hi) * e; cam.set = true;
  const top = 58, sp = (H - top - 14) / (cam.hi - cam.lo), Y = m => H - 14 - (m - cam.lo) * sp, X = t => x0 + (t - tv) * pps, h = clamp(sp * 0.9, 12, 28);
  // notalar
  for (const [n, a, z] of near) {
    const xa = X(a), w = Math.max(9, (z - a) * pps - 3), y = Y(n.m) - h / 2;
    if (n.g) { g.lineWidth = 2.5; g.strokeStyle = 'rgba(255,242,224,.62)'; pill(g, xa + 1.2, y + 1.2, w - 2.4, h - 2.4); g.stroke(); }
    else { g.fillStyle = z < tv - L ? 'rgba(255,242,224,.55)' : '#fff2e0'; pill(g, xa, y, w, h); g.fill(); }
    if (a > tv) continue;
    g.save(); pill(g, xa, y, w, h); g.clip();
    for (let i = Nota.lower(x, a + L - 0.03); i < x.length && x[i][0] < z + L + 0.03; i++) {
      if (x[i][1] == null) continue;
      const d = Math.abs(Nota.wrap(x[i][1] - n.m)); if (d > Nota.NEAR) continue;
      g.fillStyle = d <= Nota.OK ? '#5fe3a1' : '#ffc14d'; g.fillRect(X(x[i][0] - L) - 1.2, d <= Nota.OK ? y : y + h * 0.5, pps * 0.02 + 2.6, h);
    }
    g.restore();
  }
  // sesin
  const ref = t => { let q = null, best = 1.2; for (const [n, a, z] of near) { const d = t < a ? a - t : t > z ? t - z : 0; if (d < best) { best = d; q = n; } } return q ? [q.m, best === 0 && !q.g] : [(cam.lo + cam.hi) / 2, false]; };
  let pv = null, ball = null; g.lineWidth = 5; g.lineCap = 'round';
  for (let i = Nota.lower(x, tv + L - x0 / pps - 0.2); i < x.length; i++) {
    if (x[i][1] == null) { pv = null; continue; }
    const t = x[i][0] - L, [m, inn] = ref(t), d = Nota.wrap(x[i][1] - m), q = { x: X(t), y: Y(m + d), d: inn ? d : 0, inn: inn, t: x[i][0] };
    if (pv && Math.abs(pv.y - q.y) < sp * 4) { g.strokeStyle = !inn ? 'rgba(255,193,77,.8)' : d < -Nota.OK ? '#8fc0ff' : d > Nota.OK ? '#ff9d6c' : '#5fe3a1'; g.beginPath(); g.moveTo(pv.x, pv.y); g.lineTo(q.x, q.y); g.stroke(); }
    pv = ball = q;
  }
  if (ball && ball.t > tv - 0.25) {
    g.fillStyle = '#2a0a02'; g.beginPath(); g.arc(ball.x, ball.y, 13, 0, 7); g.fill();
    g.fillStyle = '#ffc14d'; g.beginPath(); g.arc(ball.x, ball.y, 10, 0, 7); g.fill();
    const off = ball.inn && Math.abs(ball.d) > 0.6 ? Math.sign(ball.d) : 0;
    if (off !== hint.d) hint = { d: off, t: p };
    if (off && p - hint.t > 0.22) { const s = -off, y = ball.y - s * 32, k = 15; g.fillStyle = off < 0 ? '#8fc0ff' : '#ff9d6c'; g.beginPath(); g.moveTo(ball.x, y - s * k); g.lineTo(ball.x - k, y + s * k * 0.55); g.lineTo(ball.x + k, y + s * k * 0.55); g.closePath(); g.fill(); }
  }
  // üst yazı: giriş için geri sayım, durum
  if (st === 1) {
    const nx = S.placed ? S.notes.find(n => at(n) > tv && (!run.part || n.q >= run.part.a)) : null, pr = nx && nx.i ? end(S.notes[nx.i - 1]) : -1e9, wt = nx ? at(nx) - tv : 0;
    const free = nx && nx.i && S.free.some(z => { const o = S.secs[S.notes[nx.i - 1].q].o; return tv > o + z[0] * S.r && tv < o + z[1] * S.r; }); // sözü olan ama notası bilinmeyen yer
    if (!S.placed) big('Sen söyle, notalar arkandan gelsin', 34, 23);
    else if (p - run.msgT < 2.2 && run.msg) big(run.msg, 32, 25, '#5fe3a1');
    else if (run.F.wait) big('Ara müzik. Sen girince notalar gelir.', 34, 23);
    else if (!nx && S.more && tv > end(S.notes[S.notes.length - 1]) + 1) big('Notalar buraya kadar. Sen söylemeye devam et.', 34, 23);
    else if (free && wt > 3) big('Bu bölümün notası yok, içinden geldiği gibi söyle', 34, 23);
    else if (nx && at(nx) - pr > 3.4 && tv > pr + 0.4) { if (wt <= 3) big(String(Math.max(1, Math.ceil(wt))), top + (H - top) * 0.32, 88, '#ffc14d'); else big('Söze ' + Math.round(wt) + ' sn', 32, 27); }
  }
  // başlık satırı
  if (S.placed) {
    const cur = S.notes.find(n => end(n) > tv - 0.2) || S.notes[S.notes.length - 1], gr = groups().find(z => cur.q >= z.a && cur.q <= z.b);
    set('#bolum', run.F.wait ? 'Ara müzik' : gr.t);
    let ok = 0, al = 0; for (const n of S.notes) { const z = run.res[n.i]; if (z && !n.g) { al++; if (z.k === 'ok') ok++; } }
    const h2 = al ? '<b>' + ok + '</b> / ' + al + ' nota' : ''; if ($('#skor')._h !== h2) { $('#skor')._h = h2; $('#skor').innerHTML = h2; }
  } else set('#bolum', S.t);
}
const set = (s, t) => { const e = $(s); if (e.textContent !== t) e.textContent = t; };
function lines(g, t, w) { const o = []; let l = ''; for (const k of t.split(' ')) { if (l && g.measureText(l + ' ' + k).width > w) { o.push(l); l = k; } else l = l ? l + ' ' + k : k; } o.push(l); return o; }

/* ---- sonuç ---- */
function finish() {
  if (!run || run.done) return; run.done = true; run.on = false;
  try { yt && yt.pauseVideo && yt.pauseVideo(); } catch (e) {}
  const F = run.F, x = F.sung, last = x.length ? x[x.length - 1][0] : -1;
  S.placed = F.close(sure);
  if (S.placed) {
    if (!run.part && F.settle() >= 4) S.tempo = S.tempo || 1;
    if (!F.loose) savePlace(); // hesapla bulunan yer söylenince doğrulanmadıysa saklanmaz
    run.res = {}; run.own = S.secs.map(F.own);
    for (const n of S.notes) if (!n.g && sa(n) >= F.t0 - 0.1 && sz(n) < last && inPart(n)) run.res[n.i] = Nota.judge(n, x, S.secs[n.q].o + run.L + run.own[n.q], S.r);
  }
  release(); report(); record();
}
/* mikrofon ve ekran kilidi bırakılır */
function release() { try { lock && lock.release(); } catch (e) {} lock = null; if (tap) { tap.stop(); tap = null; } Mic.close(); session('playback'); }
/* sonuçsuz bırakma */
function stop() { if (!run) return; run = null; if ($('#pencere').open) $('#pencere').close(); try { yt && yt.pauseVideo && yt.pauseVideo(); } catch (e) {} release(); }
function report() {
  show('s2');
  const R = run.res, id = Object.keys(R), n = id.length, cnt = k => id.filter(i => R[i].k === k).length, ok = cnt('ok'), near = cnt('near'), sang = n - cnt('off');
  const some = S.placed && n && sang >= 3, heard = run.F.sung.filter(p => p[1] != null).length * 0.02;
  $('#rOn').hidden = $('#rAc').hidden = $('#rBolBas').hidden = !some; $('#rBol').innerHTML = '';
  if (!some) {
    $('#rBas').textContent = heard < 3 ? 'Sesini duyamadım' : 'Notaları oturtamadım';
    $('#rAlt').textContent = heard < 3 ? 'Mikrofon izni açık mı, mikrofona yakın mısın? Bir daha deneyelim.' : 'En az iki dize söyleyince notalar müziğe oturur. Olmadıysa sonucu kopyalayıp bana gönder.';
    $('#rOgut').textContent = '';
  } else {
    const a = Math.round(ok / n * 10), b = Math.min(10 - a, Math.round(near / n * 10)), z = 10 - a - b;
    $('#rBas').textContent = a === 10 ? 'Notaların hepsi yerinde' : a === 0 ? 'Bu sefer tutmadı' : '10 notanın ' + ek(a) + ' yerinde';
    $('#rAlt').textContent = (a === 10 ? '' : a === 0 ? '10 notanın hiçbiri tam oturmadı' + (b ? ', ' + ek(b) + ' yakındı.' : '.') : [b ? ek(b) + ' yakındı' : '', z ? ek(z) + ' kaçtı' : ''].filter(Boolean).join(', ') + '.');
    $('#rOn').innerHTML = Array.from({ length: 10 }, (_, i) => '<i class="' + (i < a ? 'ok' : i < a + b ? 'near' : '') + '"></i>').join('');
    $('#rOgut').textContent = advice();
  }
  for (const g of groups()) {
    const ns = S.notes.filter(m => m.q >= g.a && m.q <= g.b && !m.g); if (!ns.length || isNaN(S.secs[g.a].o)) continue;
    const dn = ns.filter(m => R[m.i]), li = document.createElement('li'), bt = document.createElement('button'), t = document.createElement('span'), s = document.createElement('small'), k = dn.filter(m => R[m.i].k === 'ok').length;
    const w = S.secs.slice(g.a, g.b + 1).map(q => run.own ? run.own[q.i] : 0).reduce((m, v) => Math.abs(v) > Math.abs(m) ? v : m, 0);
    t.textContent = g.t; s.textContent = dn.length ? dn.length + ' notadan ' + (k ? ek(k) : 'hiçbiri') + ' yerinde' + (w <= -0.3 ? ', erken girdin' : w >= 0.3 ? ', geç girdin' : '') : 'Bu sefer söylenmedi'; bt.append(t, s);
    if (dn.length) { const sr = document.createElement('div'); sr.className = 'serit'; for (const m of ns) { const i = document.createElement('i'); if (R[m.i]) i.className = R[m.i].k; sr.append(i); } bt.append(sr); }
    bt.onclick = () => begin(g); li.append(bt); $('#rBol').append(li);
  }
  $('#rBolBas').hidden = !$('#rBol').children.length;
  $('#yine').textContent = run.part ? 'Bir daha' : 'Baştan söyle'; $('#tum').hidden = !run.part; $('#baska').hidden = songs().length < 2;
  const sg = segs(run.F.sung), o = { v: 1, s: S.id, sv: S.v, y: S.y, d: yt && yt.getDuration ? Math.round(yt.getDuration() || 0) : 0, p: run.part ? [run.part.a, run.part.b] : 0, o: S.placed ? S.secs.map(q => +q.o.toFixed(2)) : 0, h: +S.r.toFixed(5), k: S.k, w: run.own ? run.own.map(v => +v.toFixed(2)) : 0, r: [ok, near, n], g: S.notes.map(m => R[m.i] ? ({ ok: 'o', near: 'y', miss: 'x', off: '-' })[R[m.i].k] : '.').join(''), l: +run.L.toFixed(3), dv: dv, m: mode, b: run.bleed ? 1 : 0, ga: +run.gate.toFixed(4), e: +(run.F.sung.length ? run.F.sung[run.F.sung.length - 1][0] : 0).toFixed(1), hp: HP, ua: navigator.userAgent.replace(/^Mozilla\/5\.0 /, '') };
  $('#metin').hidden = true; $('#metin').value = 'Karaoke sonucu\n' + JSON.stringify(o) + '\n' + packSegs(sg); $('#kopya').textContent = 'Sonucu kopyala';
}
/* en iyi ve en çok kaçan bölüm, tek cümle */
function advice() {
  const g = {};
  for (const n of S.notes) { const r = run.res[n.i]; if (!r) continue; const k = S.secs[n.q].n, z = g[k] = g[k] || { n: 0, ok: 0, d: [] }; z.n++; if (r.k === 'ok') z.ok++; if (r.dev != null && r.k !== 'ok') z.d.push(r.dev); }
  const l = Object.keys(g).filter(k => g[k].n >= 6).sort((a, b) => g[b].ok / g[b].n - g[a].ok / g[a].n);
  if (!l.length) return '';
  const w = l[l.length - 1]; if (g[w].ok >= g[w].n * 0.9) return '';
  const m = med(g[w].d), how = !g[w].d.length ? '' : m < -0.25 ? 'Tutmayan notalarda sesin biraz altta kalmış.' : m > 0.25 ? 'Tutmayan notalarda sesin biraz üste çıkmış.' : 'Tutmayan notalar bazen altta bazen üstte kalmış.';
  return l.length > 1 ? 'En sağlam yerin: ' + l[0] + '. En çok zorlandığın yer: ' + w + '. ' + how : how;
}

/* ---- kayıt ---- */
let take = null; // { blob, url, dur, t: şarkının adı, bars: [[yükseklik, 'ok' | 'near' | 'miss' | ''], ...] }
function drop() {
  if (!take) return;
  const a = $('#kSes'); a.pause(); a.removeAttribute('src'); a.load(); URL.revokeObjectURL(take.url); take = null; $('#kayit').hidden = true;
}
function record() {
  const r = run;
  setTimeout(() => { // önce sonuç çizilsin
    if (run !== r || $('#s2').hidden) return;
    const b = Kayit.build(r.rec, r.F.sung); r.rec = null; if (!b) return;
    const blob = Kayit.wav(b.x, b.sr);
    take = { blob: blob, url: URL.createObjectURL(blob), dur: b.dur, t: S.t, bars: bars(b, r) };
    want = null; $('#kSes').src = take.url; $('#kayit').hidden = false;
    $('#kEkle').hidden = false; $('#kEkle').disabled = false; $('#kEkle').textContent = 'Kayıtlar’a ekle'; $('#kAc').hidden = true;
    $('#kNot').textContent = 'Yalnız senin sesin, sözsüz uzun aralar çıkarıldı. Saklamazsan silinir.';
    strip();
  }, 60);
}
/* kaydın çubukları: boyu sesin yüksekliği, rengi o andaki notanın sonucu */
function bars(b, r) {
  const n = clamp(Math.floor(($('#s2').clientWidth - 72) / 9), 20, 60), h = b.x.length / n, sum = Array.from({ length: n }, () => ({})), o = [];
  if (r.own) for (const m of S.notes) {
    const z = r.res[m.i], c = S.secs[m.q].o + r.L + r.own[m.q], a = b.at(c + m.s * S.r), e = b.at(c + m.e * S.r); if (!z || isNaN(a) || isNaN(e)) continue;
    for (let i = Math.floor(a / b.dur * n); i <= Math.min(n - 1, Math.floor(e / b.dur * n)); i++) { const w = Math.min(e, (i + 1) / n * b.dur) - Math.max(a, i / n * b.dur); if (w > 0) sum[i][z.k] = (sum[i][z.k] || 0) + w; }
  }
  for (let i = 0; i < n; i++) {
    let s = 0, k = 0; for (let j = Math.floor(i * h); j < (i + 1) * h; j += 7) { s += b.x[j] * b.x[j]; k++; }
    const z = Object.keys(sum[i]).sort((p, q) => sum[i][q] - sum[i][p])[0]; o.push([Math.sqrt(s / Math.max(1, k)), z === 'off' ? 'miss' : z || '']);
  }
  const top = Math.max(...o.map(x => x[0]), 0.01); return o.map(([v, k]) => [clamp(v / top, 0.1, 1), k]);
}
let stripF = 0;
const clock = t => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
function strip() {
  if (!take) return;
  const c = $('#kSerit'), g = c.getContext('2d'), a = $('#kSes'), r = Math.min(3, window.devicePixelRatio || 1), W = c.clientWidth, H = c.clientHeight, n = take.bars.length, w = W / n, t = a.currentTime || 0;
  c.width = Math.round(W * r); c.height = Math.round(H * r); g.setTransform(r, 0, 0, r, 0, 0);
  take.bars.forEach(([v, k], i) => {
    const h = Math.max(8, v * (H - 8)), x = i * w + 1.5, y = (H - h) / 2;
    if (k === 'miss') { g.lineWidth = 2; g.strokeStyle = '#fff2e0'; pill(g, x + 1, y + 1, w - 5, h - 2); g.stroke(); }
    else { g.fillStyle = k === 'ok' ? '#5fe3a1' : k === 'near' ? '#ffc14d' : 'rgba(255,242,224,.38)'; pill(g, x, y, w - 3, h); g.fill(); }
  });
  if (t > 0 && !a.ended) { const x = clamp(t / take.dur * W, 2, W - 2); g.fillStyle = '#1c0309'; g.fillRect(x - 4, 0, 8, H); g.fillStyle = '#fff2e0'; g.fillRect(x - 2, 0, 4, H); }
  $('#kSure').textContent = clock(t > 0 && !a.ended ? t : take.dur);
  $('#kCal').classList.toggle('on', !a.paused); $('#kCal').setAttribute('aria-label', a.paused ? 'Kendini dinle' : 'Durdur');
  cancelAnimationFrame(stripF); if (!a.paused) stripF = requestAnimationFrame(strip);
}
let want = null, retried = ''; // want: dosya açılınca gidilecek saniye
function listen(from) {
  const a = $('#kSes'); if (!take) return;
  session('playback');
  if (from != null) { if (a.readyState) a.currentTime = from; else want = from; } // dosya açılmadan istenen atlama Safari'de sessizlik bırakabiliyor
  const p = a.play(); if (p && p.catch) p.catch(e => { if (e && e.name !== 'AbortError') setTimeout(() => { if (a.error || a.paused) $('#kNot').textContent = 'Kayıt çalınamadı (' + e.name + '). İndirip dinleyebilirsin.'; }, 900); });
}
$('#kSes').addEventListener('loadedmetadata', () => { const t = want; want = null; if (t > 0) $('#kSes').currentTime = t; });
/* WebKit duran bir sesi ara sıra açamıyor: aynı ses bir kez daha denenir */
$('#kSes').addEventListener('error', () => {
  const a = $('#kSes'), src = a.src, go = !a.paused; if (!take || src !== take.url || retried === src) return;
  retried = src; if (want == null) want = a.currentTime || 0;
  setTimeout(() => { if (!take || a.src !== src) return; a.load(); if (go) listen(null); }, 250);
});
/* telefonda paylaşma ekranı açılır (Dosyalar'a kaydet, WhatsApp...), bilgisayarda dosya iner */
async function save() {
  const d = new Date(), name = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') + ' ' + take.t.replace(/[\\/:*?"<>|]+/g, ' ').trim() + '.wav', f = new File([take.blob], name, { type: 'audio/wav' });
  if (matchMedia('(pointer:coarse)').matches && navigator.canShare && navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f] }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = name; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 20000);
}
$('#kCal').onclick = () => { const a = $('#kSes'); if (a.paused) listen(a.ended ? 0 : null); else a.pause(); };
$('#kSerit').onclick = e => { const b = e.currentTarget.getBoundingClientRect(); listen(take ? Math.max(0, (e.clientX - b.left) / b.width * take.dur - 0.3) : 0); };
for (const k of ['play', 'pause', 'ended', 'seeked']) $('#kSes').addEventListener(k, strip);
window.addEventListener('resize', strip);
$('#kIndir').onclick = () => { if (take) save(); };
/* kaydı stüdyonun Kayıtlar'ına koyar */
async function add() {
  if (!take || take.in) return true;
  const k = take, b = $('#kEkle'); b.disabled = true; b.textContent = 'Ekleniyor…';
  try {
    k.in = await Kayit.toStudio(k.blob, k.t, k.dur); store.set('ss.kayitSayisi', store.get('ss.kayitSayisi', 0) + 1); tabs();
    if (take === k) { b.hidden = true; $('#kAc').href = './#kayit-' + k.in; $('#kAc').hidden = false; $('#kNot').textContent = 'Kaydın Kayıtlar’da duruyor.'; }
    return true;
  } catch (e) { b.disabled = false; b.textContent = 'Kayıtlar’a ekle'; $('#kNot').textContent = 'Eklenemedi, telefonda yer az olabilir. İndirip saklayabilirsin.'; return false; }
}
$('#kEkle').onclick = add;

/* ---- düğmeler ---- */
$('#basla').onclick = () => begin(null);
$('#calis').onclick = () => begin(groups().find(practice));
$('#sarkilar').onclick = $('#baska').onclick = toList;
$('#bitir').onclick = () => { if (!run || !run.F || !run.F.sung.length) { stop(); home(); } else finish(); };
$('#yine').onclick = () => begin(run.part);
$('#tum').onclick = () => begin(null);
$('#kopya').onclick = async () => { const ok = await copyText($('#metin')); $('#kopya').textContent = ok ? 'Kopyalandı ✓' : 'Metni seçip kopyala'; if (!ok) $('#metin').hidden = false; };
const micBtns = () => document.querySelectorAll('[data-mik]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mik === mode)));
function settings() { micBtns(); $('#geri').disabled = $('#ileri').disabled = !S.placed; $('#vSira').hidden = S.ys.length < 2; if (!$('#pencere').open) $('#pencere').showModal(); }
$('#ayar').onclick = settings;
$('#pKapat').onclick = () => $('#pencere').close();
const nudge = d => { dv = +clamp(dv + d, -0.9, 0.9).toFixed(2); const a = store.get('kar.gecikme', {}); a[mode] = dv; store.set('kar.gecikme', a); note(d < 0 ? 'Notalar öne alındı' : 'Notalar geriye alındı'); $('#pencere').close(); };
$('#geri').onclick = () => nudge(-0.15);
$('#ileri').onclick = () => nudge(0.15);
document.querySelectorAll('[data-mik]').forEach(b => b.onclick = async () => { mode = b.dataset.mik; dv = nudged(); micBtns(); try { await openMic(); } catch (e) { warn('Mikrofon değişmedi.'); } });
$('#vAc').onclick = () => { const id = ytId($('#vIn').value); if (!id) { $('#vIn').value = ''; $('#vIn').placeholder = 'Bu bir YouTube linki değil'; return; } $('#pencere').close(); useVideo(id); };
$('#vSira').onclick = () => { $('#pencere').close(); nextVideo(true); };
$('#sahne').addEventListener('pointerdown', () => { if (ctx && ctx.state !== 'running') wake(ctx); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && ctx && ctx.state !== 'running') wake(ctx); });

/* ---- sekmeler: Ses Stüdyosu'nun öbür ekranları başka sayfada (index.html) ---- */
function tabs() { const n = store.get('ss.kayitSayisi', 0); $('#tKayitAd').textContent = n ? 'Kayıtlar (' + n + ')' : 'Kayıtlar'; }
$('#tKar').onclick = e => { e.preventDefault(); if (S && songs().length > 1) toList(); else home(); };
// saklanmamış kayıt varken Kayıtlar'a giden, kaydı orada bulur
$('#tKayit').onclick = async e => { if (!take || take.in) return; e.preventDefault(); const to = e.currentTarget.href; if (await add()) location.href = to; };
tabs();

/* ---- açılış ---- */
// stüdyonun linkiyle gelen şarkılar burada bekler, listeye girer
const GELEN = store.get('kar.gelen', ''); if (GELEN) { store.set('kar.gelen', ''); for (const x of Nota.split(GELEN).reverse()) { try { addSong(x); } catch (e) {} } }
const K0 = /[#&]k=([^&]+)/.exec(location.hash), W0 = history.state && songs().find(z => z.i === history.state.s);
if (K0) open(K0[1]); else if (W0) { S = Nota.parse(W0.k); home(); } else { const l = songs(); if (l.length === 1) open(l[0].k); else home(); }
window.addEventListener('hashchange', () => { const k = /[#&]k=([^&]+)/.exec(location.hash); if (k && $('#s1').hidden) open(k[1]); });
