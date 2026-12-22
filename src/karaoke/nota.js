/* Karaoke notaları: linkten şarkıyı okur, notaları söyleyenin sesine göre videoya oturtur, puanlar.
   DOM kullanmaz, node ile de denenir. Notalar depoda durmaz, yalnız linkte ve telefonda durur.
   Link: #k=<b64url JSON>.<b64url notalar>
   JSON: {i kimlik, v sürüm, t ad, a sanatçı, y video, b vuruş/dk, o ilk vuruşun video saniyesi (yoksa sesten bulunur),
          r video hızı / nota hızı, k videonun tonu (yarım ton, notalara göre), m kulaklık denendiyse seçilen mikrofon, n bölüm adları, s [[blok, vuruş, ad, 1 = emin değil], ...]}
   Notalar: her blok [adet, sonra her nota için (önceki başlangıçtan fark, süre, perde)], birim 1/8 vuruş.
   Perdenin en üst biti 1 ise nota emin değildir: çizilir, puana girmez. */
const Nota = (() => {
  const wrap = d => d - 12 * Math.round(d / 12);
  const enc = b => btoa(Array.from(b, x => String.fromCharCode(x)).join('')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const dec = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  const LEAD = 8; // blok başından önce başlayabilen notalar için pay (1/8 vuruş)

  function pack(meta, blocks) {
    const out = [];
    for (const bl of blocks) {
      out.push(bl.length); let p = -LEAD;
      for (const [s, d, m, g] of bl) { const a = Math.round(s * 8); out.push(a - p, Math.max(1, Math.round(d * 8)), m | (g ? 128 : 0)); p = a; }
    }
    if (out.some(x => !(x >= 0 && x < 256))) throw new Error('nota aralığı');
    return enc(new TextEncoder().encode(JSON.stringify(meta))) + '.' + enc(out);
  }

  function parse(k) {
    const [a, b] = String(k).split('.'), M = JSON.parse(new TextDecoder().decode(dec(a))), B = dec(b), blocks = [];
    for (let i = 0; i < B.length;) {
      const n = B[i++], bl = []; let p = -LEAD;
      for (let j = 0; j < n; j++, i += 3) { p += B[i]; bl.push({ s: p / 8, d: B[i + 1] / 8, m: B[i + 2] & 127, g: B[i + 2] > 127 }); }
      blocks.push(bl);
    }
    const u = 60 / M.b, S = { id: M.i || M.t, v: M.v || 1, t: M.t, a: M.a || '', y: M.y || '', mic: M.m || '', o: typeof M.o === 'number' ? M.o : null, r: M.r || 1, r0: M.r || 1, k: 0, k0: M.k || 0, u: u, secs: [], notes: [] };
    M.s.forEach(([bi, beat, ni, g], q) => {
      const sec = { i: q, n: (M.n || [])[ni] || '', s: beat * u, e: beat * u, g: !!g, a: S.notes.length };
      for (const x of blocks[bi]) S.notes.push({ i: S.notes.length, q: q, s: (beat + x.s) * u, e: (beat + x.s + x.d) * u, m: x.m, g: !!g || x.g });
      sec.b = S.notes.length; sec.s = S.notes[sec.a].s; sec.e = S.notes[sec.b - 1].e;
      S.secs.push(sec);
    });
    S.lo = Math.min(...S.notes.map(n => n.m)); S.hi = Math.max(...S.notes.map(n => n.m));
    tone(S, S.k0);
    return S;
  }
  /* video şarkının başka tondaki haliyse bütün notalar aynı miktarda kayar */
  function tone(S, k) { const d = k - S.k; for (const n of S.notes) n.m += d; S.lo += d; S.hi += d; S.k = k; }

  /* ---- sesten hizalama ----
     sung: [[video saniyesi, midi | null], ...] eşit adımlı. Notalar q0..q1 bölümlerinden. Kayma o aranır: video = o + r * nota */
  function raster(S, st, q0, q1) {
    const N = S.notes.filter(n => n.q >= q0 && n.q <= q1), end = Math.max(...N.map(n => n.e)) + 1, len = Math.ceil(end / st), P = new Float32Array(len).fill(NaN), W = new Float32Array(len);
    for (const n of N) for (let k = Math.max(0, Math.round(n.s / st)); k < Math.min(len, Math.round(n.e / st)); k++) { P[k] = n.m; W[k] = n.g ? 0.25 : 1; }
    return { P: P, W: W, st: st, len: len };
  }
  function scoreAt(R, sung, o, r, k0) {
    const { P, W, st, len } = R, j = Math.max(1, Math.round(0.1 / st)), up = k0 || 0;
    let q = 0, v = 0;
    for (const [t, m] of sung) {
      const k = Math.round((t - o) / r / st), inn = k >= 0 && k < len, w = inn ? W[k] : 0;
      if (m == null) { if (w > 0.5) q -= 0.3; continue; }
      v++;
      let best = 99, bw = 0;
      for (let c = -j; c <= j; c += j) { const kk = k + c; if (kk < 0 || kk >= len || !(W[kk] > 0)) continue; const d = Math.abs(wrap(m - up - P[kk])); if (d < best) { best = d; bw = W[kk]; } }
      if (best === 99) q -= 0.35;
      else q += bw * (best < 0.7 ? 1 : best < 1.3 ? 0.3 : -0.5);
    }
    return v ? q / v : -9;
  }
  function thin(sung, st) { const o = []; let last = -1e9; for (const p of sung) if (p[0] - last >= st * 0.98) { o.push(p); last = p[0]; } return o; }
  /* near verilirse, neredeyse eşit puanlı kaymalardan (tekrar eden nakaratlar) ona en yakını seçilir. k: notalar k yarım ton kaymış sayılır */
  function fit(S, sung, lo, hi, q0, q1, near, k) {
    const st = 0.06, x = thin(sung, st), R = raster(S, st, q0 || 0, q1 == null ? S.secs.length - 1 : q1), c = [];
    for (let o = lo; o <= hi; o += 0.08) c.push([scoreAt(R, x, o, S.r, k), o]);
    if (!c.length) return null;
    c.sort((a, b) => b[0] - a[0]);
    let best = c[0];
    if (near != null) for (const z of c) { if (z[0] < c[0][0] - 0.07) break; if (Math.abs(z[1] - near) < Math.abs(best[1] - near) - 0.7) best = z; }
    if (near != null) for (const z of c) if (Math.abs(z[1] - best[1]) < 0.5 && z[0] > best[0]) best = z;
    const other = c.find(z => Math.abs(z[1] - best[1]) > 0.7);
    let b = best;
    for (let o = best[1] - 0.12; o <= best[1] + 0.12; o += 0.02) { const q = scoreAt(R, x, o, S.r, k); if (q > b[0]) b = [q, o]; }
    // tepenin iki yanındaki eşit puanlı kaymaların ortası: tek uçtaki değere yapışmasın
    let a = b[1], z = b[1];
    while (a > b[1] - 0.3 && scoreAt(R, x, a - 0.02, S.r, k) > b[0] - 0.012) a -= 0.02;
    while (z < b[1] + 0.3 && scoreAt(R, x, z + 0.02, S.r, k) > b[0] - 0.012) z += 0.02;
    return { o: (a + z) / 2, q: b[0], gap: b[0] - (other ? other[0] : -1), n: x.reduce((s, p) => s + (p[1] == null ? 0 : st), 0) };
  }

  /* Ses, notaların hep aynı miktarda üstünde ya da altındaysa ton farkını bulur: { k: şimdiki tona göre yarım ton, o, q, sure }.
     raw: yaklaşık kayma. 2 yarım tondan büyük fark ancak iki ayrı bölümde de aynıysa sayılır, tek bölümde ikinci ses söyleniyor olabilir. */
  function findTone(S, sung, raw) {
    const c = [];
    for (let k = -5; k <= 6; k++) { const f = fit(S, sung, raw - 1.4, raw + 1.4, 0, S.secs.length - 1, null, k); if (!f) return null; f.k = k; c.push(f); }
    const z = c[5]; c.sort((a, b) => b.q - a.q);
    const b = c[0];
    b.sure = !!b.k && b.n >= 5 && b.q >= 0.5 && b.q - z.q >= (b.q >= 0.6 ? 0.18 : 0.3) && b.q - c[1].q >= 0.12;
    if (!b.sure || Math.abs(b.k) <= 2) return b;
    const names = new Set();
    for (const q of S.secs) {
      const x = sung.slice(lower(sung, b.o + q.s * S.r), lower(sung, b.o + q.e * S.r)), v = thin(x, 0.06);
      if (v.filter(p => p[1] != null).length * 0.06 >= 2.5 && scoreAt(raster(S, 0.06, q.i, q.i), v, b.o, S.r, b.k) >= 0.45) names.add(q.n);
    }
    b.sure = names.size >= 2;
    return b;
  }

  /* ---- puan ----
     Notanın sesli kısmı, küçük zamanlama hatası bağışlanarak ölçülür. ok: yerinde, near: yakın, miss: kaçtı, off: söylenmedi */
  const OK = 0.4, NEAR = 1.0;
  function judge(n, tr, off, r) {
    const a = off + n.s * r, b = off + n.e * r, d = b - a, x = [];
    for (let i = lower(tr, a - 0.2); i < tr.length && tr[i][0] <= b + 0.2; i++) x.push(tr[i]);
    let top = null;
    for (const sh of [0, -0.08, 0.08, -0.16, 0.16]) {
      let ok = 0, near = 0, voiced = 0, all = 0; const dev = [];
      for (const [t, m] of x) {
        if (t < a + sh || t >= b + sh) continue;
        all++; if (m == null) continue;
        const e = wrap(m - n.m); voiced++; dev.push(e);
        if (Math.abs(e) <= OK) ok++; else if (Math.abs(e) <= NEAR) near++;
      }
      if (!all) continue;
      const v = (ok + near * 0.5) / all - Math.abs(sh) * 0.3;
      if (!top || v > top.v) top = { v: v, ok: ok / all, near: near / all, voiced: voiced / all, dev: dev, sh: sh };
    }
    if (!top || top.voiced < 0.25) return { k: 'off', dev: null, sh: 0, d: d };
    const dv = top.dev.slice().sort((p, q) => p - q)[top.dev.length >> 1];
    const good = top.ok >= 0.45 * Math.min(1, top.voiced + 0.25), close = top.ok + top.near >= 0.45 * Math.min(1, top.voiced + 0.25);
    return { k: good ? 'ok' : close ? 'near' : 'miss', dev: dv, sh: top.sh, d: d };
  }
  function lower(tr, t) { let a = 0, b = tr.length; while (a < b) { const m = (a + b) >> 1; if (tr[m][0] < t) a = m + 1; else b = m; } return a; }

  /* Bölümlerde ölçülen kaymalardan p: [{ s, d, w }] ortak kayma (a) ve hız farkı (b): d = a + b * s.
     Tek tük yanlış ölçüme dayanıklıdır, az ölçümde hız farkını 0'a yakın tutar (lam). */
  function trend(p, lam) {
    let a = 0, b = 0, w = p.map(z => z.w);
    for (let k = 0; k < 4; k++) {
      let W = 0, ms = 0, md = 0, xx = 0, xy = 0;
      p.forEach((z, i) => { W += w[i]; ms += w[i] * z.s; md += w[i] * z.d; }); ms /= W; md /= W;
      p.forEach((z, i) => { xx += w[i] * (z.s - ms) * (z.s - ms); xy += w[i] * (z.s - ms) * (z.d - md); });
      b = xy / (xx + lam); a = md - b * ms;
      w = p.map(z => { const e = (z.d - a - b * z.s) / 0.15; return z.w / (1 + e * e); });
    }
    return { a: a, b: b };
  }
  const AHEAD = 40; // hız farkı en çok bu kadar saniye ilerisi için kullanılır, daha ötesi ölçülünce düzelir
  const mid = q => (q.s + q.e) / 2, center = (S, q) => q.o + mid(q) * S.r;
  /* her bölümün ortasını c[i] video saniyesine koyar, hız oranını r yapar */
  function lay(S, c, r) { S.r = r; S.secs.forEach((q, i) => { q.o = c[i] - mid(q) * r; }); }

  /* ---- söyleyeni izleme ----
     Notaların videodaki yerini (sec.o) söylerken bulur ve düzeltir. lag: sesin mikrofondan ekrana gecikmesi.
     placed doğruysa yer önceden bilinir. Değilse ilk ses ilk notaya oturtulur, sonra ezgiyle doğrulanır.
     tempo doğruysa videonun hızı da önceki bir söyleyişten bilinir, kolay kolay değiştirilmez.
     fixed: yer aranmaz, yalnız ince ayar yapılır (tek bölüm çalışırken).
     step(tv) bir şey değişince { t: 'ilk' | 'oturdu' | 'kaydi', since: s } döner. */
  function follower(S, lag, placed, tempo) {
    const x = [], all = S.secs.length - 1, len = S.secs[all].e, F = { sung: x, placed: placed, sure: placed, t0: NaN, lag: lag };
    let on = NaN, skip = -1e9, tryT = -1e9, doneQ = -1, lam = tempo ? 2500 : 400, base = null, pts = [];
    // yer yeniden bulununca ölçümler buradan başlar
    const rebase = (s, w) => { base = { c: S.secs.map(q => center(S, q)), r: S.r }; pts = [{ s: s, d: 0, w: w }]; };
    const lock = (o, tv) => { put(o - lag); F.sure = true; rebase((tv - o) / S.r, 0.5); };
    const cut = (a, b) => x.slice(lower(x, a), b == null ? x.length : lower(x, b)), voiced = w => w.reduce((s, p, i) => s + (p[1] != null && i ? Math.min(0.1, p[0] - w[i - 1][0]) : 0), 0);
    const now = tv => S.secs.find(q => q.o + q.e * S.r + lag > tv - 6) || S.secs[all];
    const put = o => { for (const q of S.secs) q.o = o; };
    if (placed) rebase(mid(S.secs[0]), 2);
    F.push = (tv, m) => {
      const l = x.length ? x[x.length - 1][0] : -1e9;
      if (tv <= l) { if (tv > l - 0.5) return false; x.length = lower(x, tv); if (F.sure) rebase(mid(S.secs[0]), 1); doneQ = -1; if (isNaN(F.t0) || tv < F.t0) F.t0 = tv; x.push([tv, m]); return true; }
      if (isNaN(F.t0)) F.t0 = tv;
      x.push([tv, m]); return false;
    };
    /* söyleme bitince: ölçülen bölümlerin ortak gidişi bütün bölümlere uygulanır. Bir dizeye erken ya da geç girmek
       notaların yerini değiştirmez, o own() ile puanda bağışlanır. Ölçülen bölüm sayısını döner. */
    F.settle = () => {
      let k = 0;
      for (let n = 0; n < 2; n++) {
        const p = S.secs.map(q => ({ s: mid(q), d: F.local(q), w: 1 })).filter(z => !isNaN(z.d)); k = p.length; if (k < 2) return k;
        p.push({ s: p.reduce((v, z) => v + z.s, 0) / k, d: 0, w: 1 }); // eldeki yer de bir ölçüm sayılır
        const t = trend(p, lam), far = Math.max(...p.map(z => z.s)) + AHEAD;
        lay(S, S.secs.map(q => center(S, q) + t.a + t.b * Math.min(mid(q), far)), S.r + t.b);
      }
      return k;
    };
    /* o bölüme ne kadar erken (-) ya da geç (+) girildi, sn. Belli değilse 0 */
    F.own = q => {
      const c = q.o + lag, w = cut(c + q.s * S.r - 1.2, c + q.e * S.r + 1.2), f = fit(S, w, c - 1, c + 1, q.i, q.i);
      return f && f.n >= 1.5 && f.q >= 0.45 && f.q - scoreAt(raster(S, 0.06, q.i, q.i), thin(w, 0.06), c, S.r) >= 0.1 ? f.o - c : 0;
    };
    /* bir bölümün kendi söylenişine göre kayması */
    F.local = (q, w) => {
      const c = q.o + lag, k = w || 0.8, f = q.g ? null : fit(S, cut(c + q.s * S.r - 1.2, c + q.e * S.r + 1.2), c - k, c + k, q.i, q.i);
      return f && f.n >= 3 && f.q >= 0.45 ? f.o - c : NaN;
    };
    F.step = tv => {
      if (tv - tryT < 1 && F.placed) return null;
      if (!F.placed) {
        // ilk sürekli ses: son 1 saniyenin yarısı sesli
        const w = cut(Math.max(skip, tv - 1)), i = w.findIndex(p => p[1] != null);
        if (i < 0 || voiced(w) < 0.5) return null;
        on = w[i][0]; put(on - lag - S.notes[0].s * S.r); F.placed = true; tryT = tv;
        return { t: 'ilk', since: -1e9 };
      }
      tryT = tv;
      if (!F.sure) {
        const o = S.secs[0].o, raw = o + lag;
        // ses devam etmediyse ilk nota değilmiş, yeniden bekle
        let need = 0, got = 0; for (const n of S.notes) { const a = raw + n.s * S.r, b = raw + n.e * S.r; if (b + 0.4 > tv || need > 6) break; need += b - a; got += voiced(cut(a - 0.1, b + 0.1)); }
        if (need > 2.2 && got < need * 0.35) { F.placed = false; skip = tv - 0.3; put(NaN); return { t: 'bekle', since: -1e9 }; }
        for (const s of [45, 20]) {
          const w = cut(Math.max(on - 1, tv - s)), k = voiced(w) >= 5 ? findTone(S, w, raw) : null;
          if (k && k.sure) { tone(S, S.k + k.k); lock(k.o, tv); return { t: 'ton', since: -1e9 }; }
          const f = fit(S, w, raw - 1.4, raw + 1.4);
          if (f && f.n >= 3 && f.q >= 0.45 && !(k && k.k && k.q > f.q + 0.1)) { lock(f.o, tv); return { t: 'oturdu', since: -1e9 }; }
        }
      }
      // ezgi olduğu yere tutmuyorsa şarkının başka bir yerinde aranır (videonun düzeni farklı olabilir)
      const q = now(tv), raw = q.o + lag, w = F.fixed ? [] : cut(tv - 20);
      if (voiced(w) >= 6.5) {
        const c = scoreAt(raster(S, 0.06, 0, all), thin(w, 0.06), raw, S.r);
        const k = c < 0.3 && F.sure ? findTone(S, w, raw) : null;
        if (k && k.sure && k.q >= 0.6 && k.q - c >= 0.45) { tone(S, S.k + k.k); return { t: 'ton', since: tv - 20 }; }
        const f = c >= 0.3 ? null : fit(S, w, F.sure ? tv - 20 - len * S.r : Math.min(-10, tv - 20 - len * S.r), F.sure ? tv : 90, 0, all, raw);
        // yeri bir kez doğrulanmış şarkıda atlama ancak bütün cümle kadar olur (8 vuruşun katı)
        const u8 = 8 * S.u * S.r, whole = f && (!F.sure || Math.abs((f.o - raw) / u8 - Math.round((f.o - raw) / u8)) * u8 < 0.45);
        if (whole && Math.abs(f.o - raw) > 0.7 && ((f.q >= 0.5 && c <= 0) || (f.q >= 0.62 && f.q - c >= 0.3 && f.n >= 8))) {
          const d = f.o - raw, s = F.sure; F.sure = true;
          for (const z of S.secs) if (!s || z.o + z.e * S.r > tv - 20) z.o += d;
          rebase((tv - f.o) / S.r, 0.5);
          return { t: 'kaydi', since: s ? tv - 20 : -1e9 };
        }
      }
      // biten her bölüm ölçülür, kalan bölümler ortak kaymaya ve hız farkına göre yerleşir
      for (const z of S.secs) if (z.i > doneQ && z.o + z.e * S.r + lag + 0.6 < tv) {
        doneQ = z.i; const d = F.local(z); if (!base || isNaN(d)) continue;
        pts.push({ s: mid(z), d: center(S, z) + d - base.c[z.i], w: 1 });
        const t = trend(pts, lam); lay(S, S.secs.map(y => y.i > z.i ? base.c[y.i] + t.a + t.b * Math.min(mid(y), mid(z) + AHEAD) : center(S, y)), base.r + t.b);
      }
      return null;
    };
    return F;
  }

  return { wrap: wrap, pack: pack, parse: parse, tone: tone, findTone: findTone, fit: fit, judge: judge, lower: lower, follower: follower, OK: OK, NEAR: NEAR };
})();
if (typeof module !== 'undefined') module.exports = Nota;
