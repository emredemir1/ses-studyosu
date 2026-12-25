/* Söyleyenin sesi. Mikrofondan gelen örnekler videonun saatine dizilir: videoda geri sarılınca o yerden sonrası yeniden yazılır.
   Ses hiçbir yere gönderilmez ve saklanmaz. İndirilmez ya da Ses Stüdyosu'na eklenmezse yeni söyleyişte silinir. */
const Kayit = (() => {
  const GAP = 4, PRE = 0.6, POST = 0.9; // bundan uzun sözsüz yerler atlanır; sözün önünde ve arkasında bırakılan pay (sn)

  function recorder() {
    const seg = []; // { tv: ilk örneğin video saniyesi, tc: sıradaki örneğin ses motoru zamanı, sr, x: [Int16Array, ...], n }
    function cut(tv) {
      for (let s; (s = seg[seg.length - 1]);) {
        const n = Math.max(0, Math.round((tv - s.tv) * s.sr));
        if (n >= s.n) return;
        if (!n) { seg.pop(); continue; }
        while (s.n - s.x[s.x.length - 1].length >= n) s.n -= s.x.pop().length;
        const l = s.x[s.x.length - 1]; s.x[s.x.length - 1] = l.slice(0, l.length - (s.n - n)); s.n = n;
        return;
      }
    }
    return {
      seg: seg,
      push(tv, tc, sr, x) {
        let s = seg[seg.length - 1];
        // video durdu, atladı ya da mikrofon değişti: yeni parça
        if (!s || s.sr !== sr || Math.abs(tc - s.tc) > 0.01 || Math.abs(tv - s.tv - s.n / sr) > 0.3) { cut(tv); seg.push(s = { tv: tv, tc: tc, sr: sr, x: [], n: 0 }); }
        const y = new Int16Array(x.length);
        for (let i = 0; i < y.length; i++) y[i] = Math.max(-1, Math.min(1, x[i])) * 32767;
        s.x.push(y); s.n += y.length; s.tc = tc + y.length / sr;
      }
    };
  }

  /* sözlü yerler: [[başlangıç, bitiş], ...] video saniyesi. Tek başına duran çok kısa sesler (öksürük, tıkırtı) sayılmaz */
  function phrases(sung) {
    const v = [];
    for (const [t, m] of sung) if (m != null) { const l = v[v.length - 1]; if (l && t - l[1] < 0.1) { l[1] = t; l[2]++; } else v.push([t, t, 1]); }
    const o = [];
    for (const [a, b, n] of v) { if (n < 7) continue; const l = o[o.length - 1]; if (l && a - l[1] < GAP) l[1] = b; else o.push([a, b]); }
    return o.map(([a, b]) => [a - PRE, b + POST]);
  }

  /* o.x'in o0. örneğinden başlayarak video saniyesi t0..t1 arasını yazar */
  function copy(seg, x, sr, o0, t0, t1) {
    for (const s of seg) {
      const k = s.sr / sr, i0 = Math.max(0, Math.ceil((s.tv - t0) * sr)), i1 = Math.min(Math.round((t1 - t0) * sr), Math.floor((s.tv + s.n / s.sr - t0) * sr) - 1), f = Math.round(sr * 0.006);
      let c = 0, base = 0;
      for (let i = i0; i < i1; i++) {
        const p = (t0 - s.tv) * s.sr + i * k, j = Math.max(0, Math.floor(p));
        while (c < s.x.length && j >= base + s.x[c].length) base += s.x[c++].length;
        if (c >= s.x.length) break;
        const a = s.x[c][j - base], b = j + 1 < base + s.x[c].length ? s.x[c][j + 1 - base] : c + 1 < s.x.length ? s.x[c + 1][0] : a;
        const e = Math.min(1, (i - i0) / f, (i1 - i) / f); // ek yerlerinde tık sesi olmasın
        if (o0 + i < x.length) x[o0 + i] += (a + (b - a) * (p - j)) / 32768 * e;
      }
    }
  }

  /* Dinlenecek ses: sözlü yerler art arda, düşük uğultu alınmış, kısık söyleyiş duyulur düzeye çıkarılmış.
     at(tv): videodaki o an kayıtta kaçıncı saniyede (atlanan yerdeyse NaN) */
  function build(rec, sung) {
    const seg = rec.seg.filter(s => s.n), ph = seg.length ? phrases(sung) : [];
    if (!ph.length) return null;
    const count = {}; for (const s of seg) count[s.sr] = (count[s.sr] || 0) + s.n;
    const sr = +Object.keys(count).sort((a, b) => count[b] - count[a])[0], last = seg[seg.length - 1];
    ph[0][0] = Math.max(ph[0][0], seg[0].tv); ph[ph.length - 1][1] = Math.min(ph[ph.length - 1][1], last.tv + last.n / last.sr);
    const X = Math.round(sr * 0.12), n = ph.reduce((k, [a, b]) => k + Math.round((b - a) * sr) - X, X), x = new Float32Array(n), map = [];
    let o = 0;
    for (const [a, b] of ph) {
      const len = Math.round((b - a) * sr), y = new Float32Array(len);
      copy(seg, y, sr, 0, a, b);
      for (let i = 0; i < X; i++) { y[i] *= i / X; y[len - 1 - i] *= i / X; }
      for (let i = 0; i < len && o + i < n; i++) x[o + i] += y[i];
      map.push([a, b, o / sr]); o += len - X;
    }
    level(x, sr);
    return { x: x, sr: sr, dur: n / sr, at: tv => { for (const [a, b, s] of map) if (tv >= a && tv <= b) return s + tv - a; return NaN; } };
  }

  function level(x, sr) {
    const w = 2 * Math.PI * 70 / sr, q = Math.sin(w) / Math.SQRT2, c = Math.cos(w), a0 = 1 + q, b0 = (1 + c) / 2 / a0, b1 = -(1 + c) / a0, a1 = -2 * c / a0, a2 = (1 - q) / a0;
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < x.length; i++) { const v = x[i], y = b0 * v + b1 * x1 + b0 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = v; y2 = y1; y1 = y; x[i] = y; }
    const h = Math.round(sr * 0.05), r = [];
    for (let i = 0; i + h <= x.length; i += h) { let s = 0; for (let j = i; j < i + h; j++) s += x[j] * x[j]; r.push(Math.sqrt(s / h)); }
    r.sort((a, b) => a - b);
    const g = Math.max(0.5, Math.min(40, 0.17 / (r[Math.floor(r.length * 0.85)] || 1)));
    for (let i = 0; i < x.length; i++) { const v = x[i] * g, a = Math.abs(v); x[i] = a < 0.7 ? v : Math.sign(v) * (0.7 + 0.28 * Math.tanh((a - 0.7) / 0.28)); }
  }

  function wav(x, sr) {
    const b = new ArrayBuffer(44 + x.length * 2), d = new DataView(b), t = (o, s) => { for (let i = 0; i < 4; i++) d.setUint8(o + i, s.charCodeAt(i)); };
    t(0, 'RIFF'); d.setUint32(4, 36 + x.length * 2, true); t(8, 'WAVE'); t(12, 'fmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true);
    d.setUint32(24, sr, true); d.setUint32(28, sr * 2, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); t(36, 'data'); d.setUint32(40, x.length * 2, true);
    const y = new Int16Array(b, 44); for (let i = 0; i < x.length; i++) y[i] = x[i] * 32767;
    return new Blob([b], { type: 'audio/wav' });
  }

  /* Ses Stüdyosu'nun Kayıtlar ekranına ekler (aynı sitenin deposu). Notalarını stüdyo açılınca kendisi çıkarır. Döndürdüğü: kaydın kimliği */
  function toStudio(blob, title, dur) {
    return new Promise((res, rej) => {
      const r = indexedDB.open('ses-studyosu');
      r.onupgradeneeded = () => { for (const s of ['takes', 'backings', 'songs']) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s, { keyPath: 'id' }); };
      r.onerror = () => rej(r.error);
      r.onsuccess = () => {
        const db = r.result, now = Date.now(), t = db.transaction('takes', 'readwrite'), no = () => { db.close(); rej(t.error); };
        t.oncomplete = () => { db.close(); res('t' + now); }; t.onerror = t.onabort = no;
        t.objectStore('takes').put({ id: 't' + now, created: now, title: title, dur: dur, mime: 'audio/wav', size: blob.size, src: 'kar', mix: false, backing: null, target: null, blob: blob, stats: null, hop: 0.01, track: new Int16Array(0) });
      };
    });
  }

  return { recorder: recorder, build: build, wav: wav, toStudio: toStudio };
})();
if (typeof module !== 'undefined') module.exports = Kayit;
