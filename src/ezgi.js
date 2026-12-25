/* Ses Stüdyosu: which melody was meant, and the same voice put on those notes */
(function (G) {
  'use strict';
  const D = typeof module !== 'undefined' && module.exports ? require('./dsp.js') : G.DSP;

  /* ---------- the melody that was meant ----------
     The nearest semitone is a poor guess when the singer is often 30-50 cents off: it calls a low note "high" about as often as not.
     A song uses seven notes out of twelve and one tuning from start to end, so both are looked for first, over the whole recording. */
  const SETS = [
    { kind: 'dogal', set: [0, 2, 4, 5, 7, 9, 11], cost: 0 },      // major, and natural minor from its sixth note
    { kind: 'arm', set: [0, 2, 3, 5, 7, 8, 11], cost: 1 }];       // harmonic minor, and hicaz from its fifth note
  const V = 3;                                                    // how stats are counted; older ones in the store are counted again
  const TOL = 25;                                                 // cents: closer than this is "tam yerinde"
  const mod12 = v => ((v % 12) + 12) % 12;
  function median(a) {
    if (!a.length) return NaN;
    const s = Array.from(a).sort((x, y) => x - y), h = s.length >> 1;
    return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2;
  }

  // Vowels with a strong second harmonic make the pitch reader jump an octave up for a moment, sometimes for most of a second.
  // Nobody sings that: the track is cut where it leaps, and the pieces that only fit their neighbours an octave lower are put there.
  function settle(tr, hop) {
    const G = [], gap = Math.round(0.12 / hop), out = Float32Array.from(tr);
    for (let i = 0; i < tr.length;) {
      if (isNaN(tr[i])) { i++; continue; }
      const x = [tr[i]];
      let last = i;
      for (let j = i + 1; j < tr.length && j - last <= gap; j++) if (!isNaN(tr[j])) { if (Math.abs(tr[j] - tr[last]) > 5) break; last = j; x.push(tr[j]); }
      G.push({ a: i, b: last, m: median(x), cost: 4 + 5 * x.length * hop });      // a long high part is meant, a short one is a slip
      i = last + 1;
    }
    if (!G.length) return out;
    let c = [0, G[0].cost];
    const from = [];
    for (let k = 1; k < G.length; k++) {
      const w = Math.exp(-(G[k].a - G[k - 1].b) * hop / 2), leap = (t, s) => c[s] + w * Math.max(0, Math.abs(G[k].m - 12 * t - G[k - 1].m + 12 * s) - 5), f = [0, 1].map(t => leap(t, 1) < leap(t, 0) ? 1 : 0);
      c = [leap(0, f[0]), leap(1, f[1]) + G[k].cost];
      from.push(f);
    }
    for (let k = G.length - 1, s = c[1] < c[0] ? 1 : 0; k >= 0; k--) {
      if (s) for (let i = G[k].a; i <= G[k].b; i++) out[i] -= 12;
      if (k) s = from[k - 1][s];
    }
    return out;
  }

  function keyOf(tr, hop) {
    const H = D.holdsOf(tr, hop, 0.12);
    if (H.length < 12 || H.reduce((s, h) => s + h.t1 - h.t0, 0) < 5) return null;     // too little to go by
    let best = null;
    for (const q of SETS) for (let root = 0; root < 12; root++) {
      const S = q.set.map(v => (v + root) % 12);
      for (let o = -50; o < 50; o += 5) {
        let L = -q.cost - 8 * (o / 50) * (o / 50);
        for (const h of H) {
          const x = mod12(h.m - o / 100);
          let p = 0.03;
          for (const n of S) { let d = Math.abs(x - n); d = Math.min(d, 12 - d); p += Math.exp(-d * d / 0.2048); }
          L += Math.min(1, h.t1 - h.t0) * Math.log(p);
        }
        if (!best || L > best.L) best = { L: L, root: root, kind: q.kind, set: S, o: o / 100 };
      }
    }
    return best;
  }

  // Steps of constant pitch through the track (Viterbi): changing the note costs, and so does a note that is not in the set.
  function solve(tr, hop, o, set) {
    const st = Math.max(1, Math.round(0.02 / hop)), n = Math.ceil(tr.length / st), m = new Float32Array(n), out = new Int16Array(tr.length);
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < n; i++) {
      let v = NaN;
      for (let k = 0; k < st && i * st + k < tr.length; k++) if (!isNaN(tr[i * st + k])) v = tr[i * st + k] - o;
      m[i] = v;
      if (!isNaN(v)) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
    }
    if (lo > hi) return out;
    lo = Math.floor(lo) - 1; hi = Math.ceil(hi) + 1;
    const P = hi - lo + 1, off = new Float32Array(P), jump = new Float32Array(P), back = new Uint8Array(n * P);
    for (let q = 0; q < P; q++) { off[q] = !set || set.includes(mod12(q + lo)) ? 0 : 0.5; jump[q] = 3 + 3 * Math.max(0, q - 5); }
    let C = new Float64Array(P), N = new Float64Array(P);
    for (let i = 0; i < n; i++) {
      const v = m[i], rest = isNaN(v), g = rest ? 0.4 : 1;           // in a silence a new note is cheap
      for (let b = 0; b < P; b++) {
        let c = C[b], from = b;
        for (let a = 0; a < P; a++) { const d = C[a] + jump[a < b ? b - a : a - b] * g; if (d < c && a !== b) { c = d; from = a; } }
        back[i * P + b] = from;
        N[b] = c + (rest ? 0 : Math.min(1.6, Math.abs(v - b - lo) + off[b]));
      }
      const x = C; C = N; N = x;
    }
    let b = 0;
    for (let q = 1; q < P; q++) if (C[q] < C[b]) b = q;
    for (let i = n - 1; i >= 0; i--) {
      for (let k = 0; k < st && i * st + k < tr.length; k++) if (!isNaN(tr[i * st + k])) out[i * st + k] = b + lo;
      b = back[i * P + b];
    }
    return out;
  }

  // {n: note of each frame (0: silence), o: tuning in semitones, set, root, kind, notes: [{m, t0, t1, dev, end, wob, rest}]}
  // fixed: the singer had a note to aim at, so the notes are where the piano has them.
  function find(tr, hop, fixed) {
    const key = fixed ? null : keyOf(tr, hop), set = key ? key.set : null, n = solve(tr, hop, key ? key.o : 0, set);
    let o = 0;
    if (key) {
      const r = [];
      for (let i = 0; i < n.length; i++) if (n[i] && Math.abs(tr[i] - n[i]) < 1) r.push(tr[i] - n[i]);
      o = r.length ? median(r) : key.o;
    }
    const notes = [], gap = Math.round(0.06 / hop), quiet = Math.round(0.15 / hop);
    for (let i = 0; i < n.length;) {
      if (!n[i]) { i++; continue; }
      let last = i;
      const x = [tr[i]];
      for (let j = i + 1; j < n.length && j - last <= gap; j++) if (n[j]) { if (n[j] !== n[i]) break; last = j; x.push(tr[j]); }
      const d = (last + 1 - i) * hop;
      if (d >= 0.08) {
        const c = n[i] + o, mid = x.slice(Math.floor(x.length * 0.25), Math.ceil(x.length * 0.75)), m = median(mid), end = median(x.slice(-Math.max(3, Math.round(Math.min(0.25, d / 3) / hop))));
        let rest = 0;
        for (let k = last + 1; k < Math.min(n.length, last + 1 + quiet); k++) if (!n[k]) rest++;
        notes.push({ m: n[i], t0: i * hop, t1: (last + 1) * hop, dev: (m - c) * 100, end: (end - m) * 100, wob: median(mid.map(v => Math.abs(v - m))), rest: rest >= quiet * 0.7 });
      }
      i = last + 1;
    }
    return { n: n, o: o, set: set, root: key ? key.root : null, kind: key ? key.kind : null, notes: notes };
  }

  function summarize(a) {
    if (!a.length) return null;
    return { n: a.length, avg: a.reduce((s, q) => s + Math.abs(q.dev), 0) / a.length, acc: a.filter(q => Math.abs(q.dev) < TOL).length / a.length, dur: a.reduce((s, q) => s + q.t1 - q.t0, 0) };
  }
  // Same fields as DSP.statsOf, counted on the notes that were meant. v tells them from the older ones in the store.
  function statsOf(f, tr, hop) {
    const all = f.notes.filter(q => q.t1 - q.t0 >= 0.15), base = summarize(all);
    if (!base) return null;
    const by = new Map();
    for (const q of all) {
      const o = by.get(q.m) || { m: q.m, dur: 0, sum: 0, abs: 0, n: 0, worst: 0, worstT: q.t0 };
      o.dur += q.t1 - q.t0; o.sum += q.dev; o.abs += Math.abs(q.dev); o.n++;
      if (Math.abs(q.dev) > Math.abs(o.worst)) { o.worst = q.dev; o.worstT = q.t0; }
      by.set(q.m, o);
    }
    const notes = [...by.values()].map(o => ({ m: o.m, dur: o.dur, dev: o.sum / o.n, absd: o.abs / o.n, n: o.n, worst: o.worst, worstT: o.worstT })).sort((a, b) => a.m - b.m);
    let cum = 0, lo = null, hi = notes[notes.length - 1].m;
    for (const o of notes) {
      cum += o.dur;
      if (lo == null && cum >= base.dur * 0.05) lo = o.m;
      if (cum >= base.dur * 0.95) { hi = o.m; break; }
    }
    const T = tr.length * hop, thirds = [0, 1, 2].map(q => summarize(all.filter(s => { const c = (s.t0 + s.t1) / 2; return c >= q * T / 3 && c < (q + 1) * T / 3; })));
    let voiced = 0;
    for (let i = 0; i < tr.length; i++) if (!isNaN(tr[i])) voiced++;
    return { v: V, n: base.n, avg: base.avg, acc: base.acc, sung: base.dur, voiced: voiced * hop, lo: lo, hi: hi, min: notes[0].m, max: notes[notes.length - 1].m, notes: notes, thirds: thirds, o: f.o, root: f.root, kind: f.kind };
  }

  // Places worth hearing again. "Low" and "high" are said only when the other note of the scale is clearly further away;
  // a voice halfway between two of them is called just that.
  function moments(f, max) {
    const bad = [];
    let good = null, longs = 0, drops = 0;
    for (const s of f.notes) {
      const d = s.t1 - s.t0, w = Math.min(1.5, d), a = Math.abs(s.dev), y = s.dev < 0 ? -1 : 1;
      if (d < 0.28) continue;
      if (d >= 0.8) {
        longs++;
        if (s.end <= -25 && s.rest) { drops++; bad.push({ t: s.t0, t1: s.t1, kind: 'drop', w: -s.end * w * 0.9 }); continue; }
      }
      if (a >= 32) {
        let k = s.m + y;
        while (f.set && !f.set.includes(mod12(k))) k += y;
        const clear = Math.abs(k - s.m) * 100 - 2 * a > 30;
        bad.push({ t: s.t0, t1: s.t1, kind: !clear ? 'mid' : y < 0 ? 'lo' : 'hi', w: (a - 12) * w * (clear ? 1 : 0.45) });
      } else if (a <= 12 && d >= 0.6 && s.wob <= 0.2) { const g = Math.min(3, d) * (1 - a / 24); if (!good || g > good.w) good = { t: s.t0, t1: s.t1, kind: 'ok', w: g }; }
    }
    bad.sort((x, y) => y.w - x.w);
    const pick = [];
    for (const b of bad) if (pick.length < (max || 3) && pick.every(p => Math.abs(p.t - b.t) > 5)) pick.push(b);
    pick.sort((x, y) => x.t - y.t);
    return { bad: pick, good: good, longs: longs, drops: drops };
  }

  // What keeps coming back: leaps that stop short, high or low notes that lean one way, a tuning that slides. Strongest first, only when it is clear.
  function habits(f) {
    const all = f.notes.filter(q => q.t1 - q.t0 >= 0.15 && Math.abs(q.dev) < 90), out = [];
    const put = (k, a, sign) => {
      if (a.length < 8) return;
      const m = a.reduce((s, v) => s + v, 0) / a.length, sd = Math.sqrt(a.reduce((s, v) => s + (v - m) * (v - m), 0) / (a.length - 1)), t = m / (sd / Math.sqrt(a.length) + 1e-9);
      if (m * sign >= 12 && t * sign >= 2.2) out.push({ k: k, m: m, t: Math.abs(t), n: a.length });
    };
    const up = [], down = [];
    all.forEach((q, i) => {
      const p = all[i - 1];
      if (!p || q.t0 - p.t1 > 0.25) return;
      const d = q.m - p.m;
      if (d >= 2) up.push(q.dev); else if (d <= -2) down.push(q.dev);
    });
    put('up', up, -1);
    put('down', down, 1);
    const s = all.map(q => q.m).sort((a, b) => a - b), hi = s[Math.floor(s.length * 0.8)], lo = s[Math.floor(s.length * 0.2)];
    if (hi > lo + 3) {
      const H = all.filter(q => q.m >= hi).map(q => q.dev), L = all.filter(q => q.m <= lo).map(q => q.dev);
      put('hiLow', H, -1); put('hiHigh', H, 1); put('loHigh', L, 1); put('loLow', L, -1);
    }
    return out.sort((a, b) => b.t - a.t);
  }

  // The line around a missed place, to be sung once more: short enough to keep in mind, from a breath to a breath if it can be.
  // {t0, t1, m: notes to sing, ts: when each begins, at: which of them is the missed one}. A note sung twice in a row is one step here.
  function line(f, q) {
    const N = f.notes.filter(n => n.t1 - n.t0 >= 0.13 || n.t0 === q.t), j = N.findIndex(n => n.t0 === q.t);
    if (j < 0) return null;
    const pause = k => k <= 0 || k >= N.length ? 1 : N[k].t0 - N[k - 1].t1, last = q.kind === 'drop' ? j : N.length - 1;
    let best = null;
    for (let a = j; a >= 0 && N[j].t1 - N[a].t0 <= 6.5; a--) for (let b = j; b <= last && N[b].t1 - N[a].t0 <= 6.5; b++) {
      const m = [N[a].m], ts = [N[a].t0];
      let at = 0, held = 0;
      for (let k = a + 1; k <= b; k++) { if (N[k].m !== m[m.length - 1]) { m.push(N[k].m); ts.push(N[k].t0); } if (k === j) at = m.length - 1; held = Math.max(held, pause(k)); }
      if (m.length > 8) break;
      const len = N[b].t1 - N[a].t0, v = 2 * Math.min(1, pause(a) / 0.25) + 1.2 * Math.min(1, pause(b + 1) / 0.25) + 0.35 * Math.min(3, at) + 0.2 * Math.min(2, m.length - 1 - at) - 4 * Math.max(0, held - 0.2) - 0.3 * Math.max(0, len - 4.5);
      if (!best || v > best.v) best = { v: v, t0: N[a].t0, t1: N[b].t1, m: m, ts: ts, at: at };
    }
    return best;
  }
  // The other note a place could stand for: the next one of the song's scale, on the side the voice leaned to.
  function other(f, q) {
    const n = f.notes.find(x => x.t0 === q.t), y = n && n.dev < 0 ? -1 : 1;
    if (!n) return null;
    let k = n.m + y;
    while (f.set && !f.set.includes(mod12(k))) k += y;
    return k;
  }
  // The place that begins at t is note m after all: he knows the song, this only guessed.
  function take(f, hop, t, m) {
    const q = f.notes.find(x => Math.abs(x.t0 - t) < hop / 2);
    if (!q || q.m === m) return;
    for (let i = Math.round(q.t0 / hop); i < Math.min(f.n.length, Math.round(q.t1 / hop)); i++) if (f.n[i] === q.m) f.n[i] = m;
    q.dev += (q.m - m) * 100;
    q.m = m;
  }

  /* ---------- the same voice on those notes ---------- */
  // Semitones to add to each frame. Only the slow part of the pitch goes to the note, so vibrato and slides stay as they were sung.
  function curve(tr, f, hop) {
    const n = tr.length, c = new Float32Array(n).fill(NaN), W = Math.round(0.11 / hop), edge = Math.round(0.05 / hop);
    for (let i = 0; i < n;) {
      if (!f.n[i]) { i++; continue; }
      let last = i;
      for (let j = i; j < n && j - last <= 5; j++) if (f.n[j]) { if (f.n[j] !== f.n[i]) break; last = j; }
      const L = last + 1 - i, to = f.n[i] + f.o, sum = new Float64Array(L + 1), num = new Uint16Array(L + 1);
      for (let q = 0; q < L; q++) {
        const v = tr[i + q], ok = Math.abs(v - to) < 1.6;       // a slip of an octave does not count
        sum[q + 1] = sum[q] + (ok ? v : 0); num[q + 1] = num[q] + (ok ? 1 : 0);
      }
      const e = Math.min(edge, L >> 2);
      for (let q = 0; q < L; q++) {
        let u = Math.max(e, q - W), v = Math.min(L - e, q + W + 1);
        if (v - u < 2 * W + 1) { if (u <= e) v = Math.min(L - e, u + 2 * W + 1); else u = Math.max(e, v - 2 * W - 1); }
        const k = num[v] - num[u];
        if (k > 0) c[i + q] = (to - (sum[v] - sum[u]) / k) * 0.95;
      }
      i = last + 1;
    }
    for (let q = 0, old = -1; q <= n; q++) {                       // silences lead over from one note to the next
      if (q < n && isNaN(c[q])) continue;
      const a = old >= 0 ? c[old] : q < n ? c[q] : 0, b = q < n ? c[q] : a;
      for (let z = old + 1; z < q; z++) c[z] = a + (b - a) * (z - old) / (q - old);
      old = q;
    }
    const out = new Float32Array(n), R = Math.round(0.03 / hop);
    for (let q = 0; q < n; q++) {
      let s = 0, k = 0;
      for (let z = Math.max(0, q - R); z <= Math.min(n - 1, q + R); z++) { const w = 1 + R - Math.abs(z - q); s += c[z] * w; k += w; }
      out[q] = Math.max(-1.6, Math.min(1.6, s / k));
    }
    return out;
  }

  // Pitch-synchronous overlap-add. Every period of the voice is found by its likeness to the one before, then the periods are laid
  // closer together or further apart. Timbre, words and timing stay; with nothing to change the sound comes back as it was.
  function makeTuner(x, sr, tr, hop, c) {
    const n = x.length, A = [], P = [], V = [], calm = Math.round(sr * 0.006), fr = t => Math.min(tr.length - 1, Math.max(0, Math.floor(t / sr / hop)));
    let t = 0;
    function run() {                                              // marks of the next stretch: silence in fixed steps, a voiced part period by period
      const f = fr(t);
      if (isNaN(tr[f]) || f >= tr.length - 1) { A.push(t); P.push(calm); V.push(0); t += calm; return; }
      let last = f;
      for (let e = f; e < tr.length && e - last <= 3; e++) if (!isNaN(tr[e])) last = e;
      const end = Math.min(n, Math.round((last + 1) * hop * sr));
      const per = q => { let i = fr(q); for (let k = 0; isNaN(tr[i]) && k < 4; k++) i--; return sr / D.freqOf(tr[i]); };
      const M = [], Q = [];
      let T = per(t), m = t, top = -1;
      for (let i = t; i < Math.min(end, t + 1.2 * T); i++) { const v = Math.abs(x[i]); if (v > top) { top = v; m = i; } }
      M.push(m); Q.push(T);
      for (;;) {
        T = per(m);
        const L = Math.round(T / 2), a = Math.round(0.82 * T), z = Math.round(1.18 * T);
        if (m + T >= end) break;
        let to = Math.round(T);
        if (m + z + L < n && m - L >= 0) {
          let e0 = 1e-9;
          for (let i = -L; i < L; i++) e0 += x[m + i] * x[m + i];
          const like = (d, s) => {
            let q = 0, e1 = 1e-9;
            for (let i = -L; i < L; i += s) { const u = x[m + d + i]; q += x[m + i] * u; e1 += u * u; }
            const off = (d - T) / T;
            return q / Math.sqrt(e0 / s * e1) - 1.4 * off * off;
          };
          const s = 2 * Math.max(1, Math.floor(T / 90));
          let best = -9;
          for (let d = a; d <= z; d += s) { const v = like(d, 2); if (v > best) { best = v; to = d; } }
          const c0 = to;
          best = -9;
          for (let d = c0 - s; d <= c0 + s; d++) { const v = like(d, 1); if (v > best) { best = v; to = d; } }
        }
        m += to; M.push(m); Q.push(to);
      }
      // move the marks, smoothly, to where each period is loudest
      const co = M.map((q, i) => {
        const L = Math.round(Q[i] / 2);
        let re = 0, im = 0;
        for (let j = -L; j < L; j++) { const u = x[q + j] || 0, p = 2 * Math.PI * j / Q[i]; re += u * u * Math.cos(p); im += u * u * Math.sin(p); }
        return [re, im];
      });
      let old = A.length ? A[A.length - 1] : -1;
      for (let i = 0; i < M.length; i++) {
        let re = 0, im = 0;
        for (let j = Math.max(0, i - 12); j <= Math.min(M.length - 1, i + 12); j++) { re += co[j][0]; im += co[j][1]; }
        const q = Math.round(M[i] + Math.atan2(im, re) / 2 / Math.PI * Q[i]);
        if (q > old + 0.4 * Q[i] && q < n) { A.push(q); P.push(Q[i]); V.push(1); old = q; }
      }
      t = Math.max(end, old + calm);
    }
    const shift = s => { const f = s / sr / hop, i = Math.floor(f), a = c[Math.min(c.length - 1, i)] || 0, b = c[Math.min(c.length - 1, i + 1)] || 0; return a + (b - a) * (f - i); };
    const y = new Float32Array(n);
    let k = 0, ts = 0, before = 0, first = true, marked = false;
    return {
      y: y,
      get done() { return marked && ts >= n; },
      get part() { return marked ? 0.6 + 0.4 * Math.min(1, ts / n) : 0.6 * Math.min(1, t / n); },
      step() {
        if (!marked) {
          run();
          if (t >= n) { marked = true; ts = A[0]; before = ts - P[0]; for (let i = 0; i < ts; i++) y[i] = x[i]; }
          return;
        }
        for (let turn = 0; turn < 400 && ts < n; turn++) {
          while (k + 1 < A.length && Math.abs(A[k + 1] - ts) <= Math.abs(A[k] - ts)) k++;
          const T = k + 1 < A.length ? A[k + 1] - A[k] : P[k];
          let next = ts + (V[k] ? T * Math.pow(2, -shift(A[k]) / 12) : T), d = ts - A[k];
          if (!V[k]) { const r = Math.round(d); next += r - d; ts += r - d; d = r; }      // silence and consonants move by whole samples: nothing to interpolate
          const L = ts - before, R = next - ts, di = Math.floor(d), u = d - di, z = 1 - u, end = Math.min(n - 1, Math.floor(next));
          for (let i = Math.max(0, first ? Math.ceil(ts) : Math.ceil(before)); i <= end; i++) {
            const q = i - ts, w = 0.5 + 0.5 * Math.cos(Math.PI * q / (q < 0 ? L : R)), j = i - di;
            let v;
            if (u < 0.01) v = x[j] || 0;
            else {
              const a = x[j - 2] || 0, b = x[j - 1] || 0, e = x[j] || 0, g = x[j + 1] || 0;
              v = (((-0.5 * a + 1.5 * b - 1.5 * e + 0.5 * g) * z + (a - 2.5 * b + 2 * e - 0.5 * g)) * z + (0.5 * e - 0.5 * a)) * z + b;
            }
            y[i] += v * w;
          }
          first = false; before = ts; ts = next;
        }
      }
    };
  }
  // The corrected voice, worked out in slices of 30 ms so that the screen stays alive. stop() is asked between slices.
  async function tune(x, sr, tr, hop, c, stop) {
    const T = makeTuner(x, sr, tr, hop, c);
    while (!T.done) {
      const t0 = Date.now();
      while (!T.done && Date.now() - t0 < 30) T.step();
      if (T.done) break;
      await new Promise(r => setTimeout(r, 0));
      if (stop && stop()) return null;
    }
    return T.y;
  }

  const API = { V: V, TOL: TOL, settle: settle, find: find, statsOf: statsOf, moments: moments, habits: habits, line: line, other: other, take: take, curve: curve, makeTuner: makeTuner, tune: tune };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else G.EZGI = API;
})(this);
