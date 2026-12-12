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

  var API = {
    NAMES: NAMES, midiOf: midiOf, freqOf: freqOf, nameOf: nameOf, parts: parts, isSharp: isSharp,
    decimate: decimate, makeDetector: makeDetector, makeTracker: makeTracker,
    cleanTrack: cleanTrack, segmentsOf: segmentsOf, statsOf: statsOf, analyze: analyze
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else G.DSP = API;
})(this);
