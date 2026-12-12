/* Ses Stüdyosu: tempo-preserving pitch shift (phase vocoder with identity phase locking).
   Runs as a Web Worker (inlined from a <script type="text/x-worker"> block) and in Node for tests.
   Message in:  { id, x: Float32Array (one channel), semis }
   Messages out: { id, p: 0..1 } progress, then { id, out: Float32Array (same length) } */
(function () {
  'use strict';
  var N, HS, H2, win, cosT, sinT, rev, cache = {};
  function setup(n, hs) {
    HS = hs;
    if (N === n) return;
    var c = cache[n];
    if (!c) {
      var i, bits = Math.round(Math.log2(n)), h2 = n >> 1;
      c = { win: new Float64Array(n), cosT: new Float64Array(h2), sinT: new Float64Array(h2), rev: new Uint32Array(n) };
      for (i = 0; i < n; i++) c.win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n);
      for (i = 0; i < h2; i++) { c.cosT[i] = Math.cos((2 * Math.PI * i) / n); c.sinT[i] = -Math.sin((2 * Math.PI * i) / n); }
      for (i = 0; i < n; i++) { var r = 0, v = i; for (var b = 0; b < bits; b++) { r = (r << 1) | (v & 1); v >>= 1; } c.rev[i] = r; }
      cache[n] = c;
    }
    N = n; H2 = n >> 1; win = c.win; cosT = c.cosT; sinT = c.sinT; rev = c.rev;
  }
  // in-place radix-2 FFT; inv = true gives the unscaled inverse
  function fft(re, im, inv) {
    var i, j, t;
    for (i = 0; i < N; i++) { j = rev[i]; if (j > i) { t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
    for (var size = 2; size <= N; size <<= 1) {
      var half = size >> 1, step = N / size;
      for (i = 0; i < N; i += size) {
        for (j = 0; j < half; j++) {
          var k = j * step, wr = cosT[k], wi = inv ? -sinT[k] : sinT[k];
          var a = i + j, b2 = a + half;
          var xr = re[b2] * wr - im[b2] * wi, xi = re[b2] * wi + im[b2] * wr;
          re[b2] = re[a] - xr; im[b2] = im[a] - xi;
          re[a] += xr; im[a] += xi;
        }
      }
    }
  }
  function princ(a) { return a - 2 * Math.PI * Math.round(a / (2 * Math.PI)); }

  function pvShift(x, semis, onP, opt) {
    opt = opt || {};
    setup(opt.n || 4096, opt.hs || 1024);
    var L = x.length, out = new Float32Array(L);
    if (!semis) { out.set(x); return out; }
    var alpha = Math.pow(2, semis / 12), HA = HS / alpha;
    var Ly = Math.ceil(L * alpha) + N + 4, y = new Float32Array(Ly);
    var re = new Float64Array(N), im = new Float64Array(N);
    var mag = new Float64Array(H2 + 1), ph = new Float64Array(H2 + 1);
    var prevPh = new Float64Array(H2 + 1), synPh = new Float64Array(H2 + 1), prevSyn = new Float64Array(H2 + 1);
    var peaks = new Int32Array(H2 + 1), owner = new Int32Array(H2 + 1);
    var K = Math.ceil(((L - 1) * alpha + 4 + H2) / HS) + 1, prevPos = 0, k, i;
    var norm = HS / (0.375 * N); // 1 / sum of hann^2 over overlapping frames
    for (k = 0; k <= K; k++) {
      var pa = Math.round(k * HA) - H2, ps = k * HS - H2;
      for (i = 0; i < N; i++) { var s = pa + i; re[i] = s >= 0 && s < L ? x[s] * win[i] : 0; im[i] = 0; }
      fft(re, im, false);
      var mx = 0;
      for (i = 0; i <= H2; i++) { mag[i] = Math.sqrt(re[i] * re[i] + im[i] * im[i]); ph[i] = Math.atan2(im[i], re[i]); if (mag[i] > mx) mx = mag[i]; }
      if (k === 0) {
        for (i = 0; i <= H2; i++) synPh[i] = ph[i];
      } else {
        var hop = (pa + H2) - prevPos, np = 0, floor = mx * 1e-6;
        for (i = 1; i < H2; i++) if (mag[i] > floor && mag[i] > mag[i - 1] && mag[i] >= mag[i + 1]) peaks[np++] = i;
        if (!np) peaks[np++] = 1;
        // region of influence: boundary at the lowest bin between neighbouring peaks
        var p0 = 0;
        for (var q = 0; q < np; q++) {
          var pk = peaks[q], end = q + 1 < np ? peaks[q + 1] : H2 + 1, lo = pk;
          if (q + 1 < np) { var mn = Infinity; for (i = pk; i < end; i++) if (mag[i] < mn) { mn = mag[i]; lo = i; } } else lo = H2 + 1;
          for (i = p0; i < lo; i++) owner[i] = pk;
          p0 = lo;
        }
        for (i = p0; i <= H2; i++) owner[i] = peaks[np - 1];
        for (q = 0; q < np; q++) {
          var p = peaks[q], om = (2 * Math.PI * p) / N;
          var d = hop > 0 ? princ(ph[p] - prevPh[p] - om * hop) : 0;
          var f = hop > 0 ? om + d / hop : om;
          synPh[p] = prevSyn[p] + f * HS;
        }
        for (i = 0; i <= H2; i++) { var o = owner[i]; if (o !== i) synPh[i] = synPh[o] + (ph[i] - ph[o]); }
      }
      prevPos = pa + H2;
      for (i = 0; i <= H2; i++) { prevPh[i] = ph[i]; prevSyn[i] = princ(synPh[i]); }
      for (i = 0; i <= H2; i++) { re[i] = mag[i] * Math.cos(synPh[i]); im[i] = mag[i] * Math.sin(synPh[i]); }
      for (i = H2 + 1; i < N; i++) { re[i] = re[N - i]; im[i] = -im[N - i]; }
      fft(re, im, true);
      for (i = 0; i < N; i++) { var t = ps + i; if (t >= 0 && t < Ly) y[t] += re[i] * win[i] * norm / N; }
      if (onP && (k & 255) === 0) onP(k / K);
    }
    // resample: out[m] = y[m * alpha] (cubic Hermite)
    for (var m = 0; m < L; m++) {
      var u = m * alpha, j = Math.floor(u), fr = u - j;
      var y0 = y[j - 1] || 0, y1 = y[j] || 0, y2 = y[j + 1] || 0, y3 = y[j + 2] || 0;
      var c1 = 0.5 * (y2 - y0), c2 = y0 - 2.5 * y1 + 2 * y2 - 0.5 * y3, c3 = 0.5 * (y3 - y0) + 1.5 * (y1 - y2);
      out[m] = ((c3 * fr + c2) * fr + c1) * fr + y1;
    }
    return out;
  }

  if (typeof module !== 'undefined' && module.exports) { module.exports = { pvShift: pvShift }; return; }
  self.onmessage = function (e) {
    var d = e.data;
    var out = pvShift(d.x, d.semis, function (p) { self.postMessage({ id: d.id, p: p }); }, d.opt);
    self.postMessage({ id: d.id, out: out }, [out.buffer]);
  };
})();
