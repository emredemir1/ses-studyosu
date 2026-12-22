/* Ses Stüdyosu DSP: McLeod pitch detection, Turkish note names, take analysis */
(function (G) {
  'use strict';
  var NAMES = ['Do', 'Do♯', 'Re', 'Re♯', 'Mi', 'Fa', 'Fa♯', 'Sol', 'Sol♯', 'La', 'La♯', 'Si'];
  var A4 = 440;

  function midiOf(f) { return 69 + 12 * Math.log2(f / A4); }
  function freqOf(m) { return A4 * Math.pow(2, (m - 69) / 12); }
  function pc(n) { return ((n % 12) + 12) % 12; }
  function nameOf(n) { n = Math.round(n); return NAMES[pc(n)] + (Math.floor(n / 12) - 1); }
  function parts(m) {
    var n = Math.round(m);
    return { n: n, name: NAMES[pc(n)], oct: Math.floor(n / 12) - 1, cents: Math.round((m - n) * 100) };
  }
  function isSharp(n) { var p = pc(n); return p === 1 || p === 3 || p === 6 || p === 8 || p === 10; }

  // Decimate by integer factor d with a triangle filter (two cascaded boxes).
  function decimate(x, d, out) {
    if (d <= 1) return x;
    var n = Math.floor(x.length / d), L = x.length, w = d * d;
    if (!out || out.length !== n) out = new Float32Array(n);
    for (var k = 0; k < n; k++) {
      var c = k * d + ((d - 1) >> 1), s = 0;
      for (var j = 1 - d; j <= d - 1; j++) {
        var i = c + j;
        if (i >= 0 && i < L) s += (d - (j < 0 ? -j : j)) * x[i];
      }
      out[k] = s / w;
    }
    return out;
  }

  // McLeod Pitch Method. Returns detect(x) -> {f, c (clarity 0..1), rms}
  function makeDetector(sr, o) {
    o = o || {};
    var minF = o.minF || 65, maxF = o.maxF || 1200, K = o.k || 0.9;
    var minLag = Math.max(2, Math.floor(sr / maxF));
    var capLag = Math.ceil(sr / minF);
    var buf = null, nsdf = null;
    return function (x) {
      var W = x.length, i, t, j;
      if (!buf || buf.length !== W) buf = new Float32Array(W);
      var mean = 0;
      for (i = 0; i < W; i++) mean += x[i];
      mean /= W;
      var e = 0;
      for (i = 0; i < W; i++) { var v = x[i] - mean; buf[i] = v; e += v * v; }
      var rms = Math.sqrt(e / W);
      var maxLag = Math.min(capLag, W - (W >> 2));
      if (e < 1e-9 || maxLag <= minLag + 2) return { f: 0, c: 0, rms: rms };
      if (!nsdf || nsdf.length < maxLag + 2) nsdf = new Float32Array(maxLag + 2);
      var m = 2 * e;
      nsdf[0] = 1;
      for (t = 1; t <= maxLag + 1; t++) {
        var a = buf[t - 1], b = buf[W - t];
        m -= a * a + b * b;
        var r = 0, n = W - t;
        for (j = 0; j < n; j++) r += buf[j] * buf[j + t];
        nsdf[t] = m > 1e-12 ? (2 * r) / m : 0;
      }
      // skip the lobe around lag 0
      t = 1;
      while (t <= maxLag && nsdf[t] > 0) t++;
      var peaks = [], gmax = 0;
      while (t <= maxLag) {
        while (t <= maxLag && nsdf[t] <= 0) t++;
        if (t > maxLag) break;
        var pk = t;
        while (t <= maxLag && nsdf[t] > 0) { if (nsdf[t] > nsdf[pk]) pk = t; t++; }
        if (pk >= minLag && pk < maxLag) {
          peaks.push(pk);
          if (nsdf[pk] > gmax) gmax = nsdf[pk];
        }
      }
      if (!peaks.length || gmax <= 0) return { f: 0, c: 0, rms: rms };
      var thr = K * gmax, ch = peaks[0];
      for (i = 0; i < peaks.length; i++) if (nsdf[peaks[i]] >= thr) { ch = peaks[i]; break; }
      var y0 = nsdf[ch - 1], y1 = nsdf[ch], y2 = nsdf[ch + 1];
      var den = y0 - 2 * y1 + y2, sh = den !== 0 ? (0.5 * (y0 - y2)) / den : 0;
      if (sh > 1 || sh < -1) sh = 0;
      var tau = ch + sh, clar = y1 - 0.25 * (y0 - y2) * sh;
      return { f: sr / tau, c: Math.min(1, clar), rms: rms };
    };
  }

  // Live smoother: median of the last 5 voiced estimates.
  function makeTracker() {
    var hist = [], last = null, lastT = -1e9;
    return function (raw, now) {
      hist.push(raw);
      if (hist.length > 5) hist.shift();
      var v = [];
      for (var i = 0; i < hist.length; i++) if (hist[i] != null) v.push(hist[i]);
      if (v.length >= 3 && raw != null) {
        v.sort(function (a, b) { return a - b; });
        last = v[v.length >> 1];
        lastT = now;
        return last;
      }
      if (now - lastT < 120 && last != null) return last;
      return null;
    };
  }

  // Clean an offline pitch track in place: octave folding, median-3, drop short blips.
  function cleanTrack(t) {
    var n = t.length, i, j, k;
    var src = Float32Array.from(t);
    for (i = 0; i < n; i++) {
      if (isNaN(src[i])) continue;
      var w = [];
      for (j = Math.max(0, i - 5); j <= Math.min(n - 1, i + 5); j++) if (!isNaN(src[j])) w.push(src[j]);
      w.sort(function (a, b) { return a - b; });
      var med = w[w.length >> 1], v = src[i];
      if (Math.abs(v - med - 12) < 1) v -= 12;
      else if (Math.abs(v - med + 12) < 1) v += 12;
      t[i] = v;
    }
    var s = Float32Array.from(t);
    for (i = 1; i < n - 1; i++) {
      var a = s[i - 1], b = s[i], c = s[i + 1];
      if (isNaN(a) || isNaN(b) || isNaN(c)) continue;
      t[i] = Math.max(Math.min(a, b), Math.min(Math.max(a, b), c));
    }
    i = 0;
    while (i < n) {
      if (isNaN(t[i])) { i++; continue; }
      j = i;
      while (j < n && !isNaN(t[j])) j++;
      if (j - i < 3) for (k = i; k < j; k++) t[k] = NaN;
      i = j;
    }
    return t;
  }

  function median(a) {
    if (!a.length) return NaN;
    var s = a.slice().sort(function (x, y) { return x - y; });
    var h = s.length >> 1;
    return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2;
  }

  // Note segments (coach-compatible): runs of frames with the same nearest semitone, >= minDur s.
  // dev = median cents of the middle half of the run.
  function segmentsOf(t, hop, minDur) {
    var segs = [], n = t.length, minLen = Math.max(2, Math.ceil((minDur || 0.15) / hop - 1e-9));
    var i = 0;
    while (i < n) {
      if (isNaN(t[i])) { i++; continue; }
      var note = Math.round(t[i]), j = i + 1;
      while (j < n && !isNaN(t[j]) && Math.round(t[j]) === note) j++;
      if (j - i >= minLen) {
        var a = i + Math.floor((j - i) * 0.25), b = i + Math.ceil((j - i) * 0.75), vals = [];
        for (var k = a; k < b; k++) vals.push((t[k] - note) * 100);
        segs.push({ m: note, t0: i * hop, t1: j * hop, dev: median(vals) });
      }
      i = j;
    }
    return segs;
  }

  function summarize(segs) {
    if (!segs.length) return null;
    var tot = 0, absSum = 0, ok = 0;
    for (var i = 0; i < segs.length; i++) {
      var ad = Math.abs(segs[i].dev);
      absSum += ad;
      if (ad < 20) ok++;
      tot += segs[i].t1 - segs[i].t0;
    }
    return { n: segs.length, avg: absSum / segs.length, acc: ok / segs.length, dur: tot };
  }

  function statsOf(t, hop) {
    var segs = segmentsOf(t, hop, 0.15);
    var base = summarize(segs);
    if (!base) return null;
    var by = {}, i;
    for (i = 0; i < segs.length; i++) {
      var s = segs[i], o = by[s.m] || (by[s.m] = { m: s.m, dur: 0, sum: 0, abs: 0, n: 0, worst: 0, worstT: 0 });
      o.dur += s.t1 - s.t0; o.sum += s.dev; o.abs += Math.abs(s.dev); o.n++;
      if (Math.abs(s.dev) > Math.abs(o.worst)) { o.worst = s.dev; o.worstT = s.t0; }
    }
    var notes = Object.keys(by).map(function (k) {
      var o = by[k];
      return { m: o.m, dur: o.dur, dev: o.sum / o.n, absd: o.abs / o.n, n: o.n, worst: o.worst, worstT: o.worstT };
    });
    notes.sort(function (a, b) { return a.m - b.m; });
    var cum = 0, lo = notes[0].m, hi = notes[notes.length - 1].m, gotLo = false;
    for (i = 0; i < notes.length; i++) {
      cum += notes[i].dur;
      if (!gotLo && cum >= base.dur * 0.05) { lo = notes[i].m; gotLo = true; }
      if (cum >= base.dur * 0.95) { hi = notes[i].m; break; }
    }
    var T = t.length * hop, thirds = [];
    for (var q = 0; q < 3; q++) {
      var part = segs.filter(function (s) { var c = (s.t0 + s.t1) / 2; return c >= (q * T) / 3 && c < ((q + 1) * T) / 3; });
      thirds.push(summarize(part));
    }
    var voiced = 0;
    for (i = 0; i < t.length; i++) if (!isNaN(t[i])) voiced++;
    return {
      n: base.n, avg: base.avg, acc: base.acc, sung: base.dur, voiced: voiced * hop,
      lo: lo, hi: hi, min: notes[0].m, max: notes[notes.length - 1].m,
      notes: notes, thirds: thirds
    };
  }

  // Offline analysis of mono samples. Returns {hop, track (Float32Array midi|NaN), stats}
  function analyze(x, sr, opt) {
    opt = opt || {};
    var d = Math.max(1, Math.round(sr / 16000));
    var y = d > 1 ? decimate(x, d) : x, fs = sr / d;
    var W = Math.round(fs * 0.0427), hop = Math.max(1, Math.round(fs * (opt.hop || 0.01)));
    var det = makeDetector(fs, { minF: 65, maxF: 1200 });
    var nF = Math.max(0, Math.floor((y.length - W) / hop) + 1);
    var mid = new Float32Array(nF), rmsA = new Float32Array(nF), cl = new Float32Array(nF);
    var i = 0, clarity = opt.clarity || 0.8;
    function finish() {
      var sorted = Array.prototype.slice.call(rmsA).sort(function (a, b) { return a - b; });
      var p95 = sorted[Math.floor(sorted.length * 0.95)] || 0;
      var gate = Math.max(0.002, p95 * 0.1);
      var track = new Float32Array(nF);
      for (var k = 0; k < nF; k++) track[k] = rmsA[k] >= gate && cl[k] >= clarity && mid[k] > 0 ? mid[k] : NaN;
      cleanTrack(track);
      var h = hop / fs;
      return { hop: h, track: track, stats: statsOf(track, h) };
    }
    function step(end) {
      for (; i < end; i++) {
        var r = det(y.subarray(i * hop, i * hop + W));
        rmsA[i] = r.rms; cl[i] = r.c; mid[i] = r.f > 0 ? midiOf(r.f) : 0;
      }
    }
    if (!opt.async) { step(nF); return finish(); }
    return new Promise(function (resolve) {
      (function loop() {
        step(Math.min(nF, i + 300));
        if (opt.onProgress) opt.onProgress(nF ? i / nF : 1);
        if (i < nF) setTimeout(loop, 0); else resolve(finish());
      })();
    });
  }

  // How well did a sung answer follow a short pattern? Free timing, any octave.
  // fr: [[ms, midi | null], ...] in time order, notes: [midi, ...] with no equal neighbours.
  // Returns {n, oct, shift, notes: [{dev (cents) | null, dur (s)}]}: shift is set when the tune is right but the whole answer sits higher or lower.
  function match(fr, notes) {
    var N = notes.length, n = fr.length, i, j, k, tr = new Float32Array(n), dt = new Float32Array(n);
    for (i = 0; i < n; i++) {
      tr[i] = fr[i][1] == null ? NaN : fr[i][1];
      dt[i] = i ? Math.min(0.05, (fr[i][0] - fr[i - 1][0]) / 1000) : 0.016;
    }
    cleanTrack(tr);
    var v = [], w = [];
    for (i = 0; i < n; i++) if (!isNaN(tr[i])) { v.push(tr[i]); w.push(dt[i]); }
    var empty = { n: 0, oct: 0, shift: 0, notes: notes.map(function () { return { dev: null, dur: 0 }; }) };
    if (v.length < 6) return empty;
    var oct = 0, best = Infinity;
    [0, -12, 12].forEach(function (o) {
      var c = 0;
      for (i = 0; i < v.length; i++) {
        var m = 3;
        for (j = 0; j < N; j++) m = Math.min(m, Math.abs(v[i] + o - notes[j]));
        c += m;
      }
      if (c < best - 1e-6) { best = c; oct = o; }
    });
    var SKIP = 4, F = v.length;   // leaving a note out costs as much as four frames a semitone off
    function path(sh) {           // best monotone frame -> note assignment
      var cost = new Float64Array(N), from = [], a, b, c;
      for (a = 0; a < N; a++) { c = v[0] + oct + sh - notes[a]; cost[a] = a * SKIP + Math.min(2.25, c * c); }
      for (k = 1; k < F; k++) {
        var nx = new Float64Array(N), fb = new Uint8Array(N);
        for (a = 0; a < N; a++) {
          var lo = Infinity, at = a;
          for (b = Math.max(0, a - 3); b <= a; b++) { c = cost[b] + (a - b > 1 ? (a - b - 1) * SKIP : 0); if (c < lo) { lo = c; at = b; } }
          c = v[k] + oct + sh - notes[a];
          nx[a] = lo + Math.min(2.25, c * c); fb[a] = at;
        }
        cost = nx; from.push(fb);
      }
      var e = N - 1, tot = Infinity;
      for (a = 0; a < N; a++) { c = cost[a] + (N - 1 - a) * SKIP; if (c < tot) { tot = c; e = a; } }
      var who = new Array(F);
      who[F - 1] = e;
      for (k = F - 1; k > 0; k--) who[k - 1] = from[k - 1][who[k]];
      return { cost: tot, who: who };
    }
    function judge(sh, who) {
      return notes.map(function (nt, a) {
        var x = [], d = 0;
        for (k = 0; k < F; k++) if (who[k] === a) { x.push((v[k] + oct + sh - nt) * 100); d += w[k]; }
        if (d < 0.07 || x.length < 3) return { dev: null, dur: d };
        var cut = Math.floor(x.length * 0.2);
        return { dev: median(x.slice(cut, x.length - cut)), dur: d };
      });
    }
    function good(q) { return q.filter(function (o) { return o.dev != null && Math.abs(o.dev) <= 50; }).length; }
    var p0 = path(0), q0 = judge(0, p0.who), g0 = good(q0), shift = 0;
    if (g0 < N * 0.7) {
      var bc = p0.cost;
      for (var s = -10; s <= 10; s++) {     // half semitones, +-5 semitones
        if (!s) continue;
        var p1 = path(-s / 2);
        if (p1.cost < bc) { var g1 = good(judge(-s / 2, p1.who)); if (g1 >= N * 0.7 && g1 > g0) { bc = p1.cost; shift = s / 2; } }
      }
    }
    return { n: F, oct: oct, shift: shift, notes: q0 };
  }

  // Held sounds: stretches where the voice stays around one pitch (vibrato is fine). Returns [{t0, t1, m, end}], m and end in midi.
  function holdsOf(t, hop, minDur) {
    var out = [], n = t.length, i = 0, gap = Math.round(0.06 / hop), slip = Math.round(0.05 / hop), k;
    while (i < n) {
      if (isNaN(t[i])) { i++; continue; }
      var c = t[i], j = i, last = i, far = 0, x = [t[i]];
      for (j = i + 1; j < n; j++) {
        if (isNaN(t[j])) { if (j - last > gap) break; continue; }
        if (Math.abs(t[j] - c) > 0.7) { if (++far > slip) break; continue; }
        far = 0; last = j; x.push(t[j]);
        c += (t[j] - c) * Math.min(1, hop / 0.15);
      }
      if ((last - i + 1) * hop >= minDur) {
        var q = Math.floor(x.length / 4), m = median(x.slice(q, x.length - q));
        var tail = x.slice(-Math.max(3, Math.round(Math.min(0.25, minDur / 3) / hop))), a = [];
        for (k = q; k < x.length - q; k++) a.push(Math.abs(x[k] - m));
        out.push({ t0: i * hop, t1: (last + 1) * hop, m: m, end: median(tail), wob: median(a) });
      }
      i = last + 1;
    }
    return out;
  }

  // Places worth hearing again. kind: 'lo' | 'hi' (held off pitch), 'mid' (between two notes), 'drop' (a long sound that sags at the end), 'ok' (the cleanest one)
  function moments(t, hop, max) {
    var h = holdsOf(t, hop, 0.3), bad = [], good = null, longs = 0, drops = 0, quiet = Math.round(0.15 / hop);
    h.forEach(function (s) {
      var dev = (s.m - Math.round(s.m)) * 100, a = Math.abs(dev), d = s.t1 - s.t0, w = Math.min(1.5, d), sag = (s.end - s.m) * 100, i = Math.round(s.t1 / hop), rest = 0;
      for (var k = i; k < Math.min(t.length, i + quiet); k++) if (isNaN(t[k])) rest++;
      if (d >= 0.8) {
        longs++;
        if (sag <= -25 && rest >= quiet * 0.7) { drops++; bad.push({ t: s.t0, t1: s.t1, kind: 'drop', w: -sag * w * 0.9 }); return; }
      }
      if (a >= 28) bad.push({ t: s.t0, t1: s.t1, kind: a >= 43 ? 'mid' : dev < 0 ? 'lo' : 'hi', w: (a - 12) * w });
      else if (a <= 12 && d >= 0.6 && s.wob <= 0.2) { var g = Math.min(3, d) * (1 - a / 24); if (!good || g > good.w) good = { t: s.t0, t1: s.t1, kind: 'ok', w: g }; }
    });
    bad.sort(function (x, y) { return y.w - x.w; });
    var pick = [];
    bad.forEach(function (b) { if (pick.length < (max || 3) && pick.every(function (p) { return Math.abs(p.t - b.t) > 5; })) pick.push(b); });
    pick.sort(function (x, y) { return x.t - y.t; });
    return { bad: pick, good: good, longs: longs, drops: drops };
  }

  var API = {
    NAMES: NAMES, midiOf: midiOf, freqOf: freqOf, nameOf: nameOf, parts: parts, isSharp: isSharp,
    decimate: decimate, makeDetector: makeDetector, makeTracker: makeTracker,
    cleanTrack: cleanTrack, segmentsOf: segmentsOf, statsOf: statsOf, analyze: analyze, match: match, holdsOf: holdsOf, moments: moments
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else G.DSP = API;
})(this);
