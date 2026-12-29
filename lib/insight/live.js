/* Interconnect Studio Insight, part 2: live engines.
   Two processes that can be advanced a little at a time, so a page can draw them as they happen:
     liveSim(g, opts)     a packet simulator that keeps running; its load can change while it runs,
     liveAttack(g, opts)  failures that arrive one after another, from a chosen adversary.
   Both are deterministic for a given seed. Neither touches the DOM. */
(function (root) {
  'use strict';
  function install(Net, I) {
    var rng = Net.rng, now = Net.now || function () { return Date.now(); }, U = I.util;
    var LIVE_MAX = 1536;

    /* ------------------------------------------------------------ the live packet simulator */
    /* Same model as the Simulate tab: every directed link carries one flit per cycle, packets of `length` flits queue in front of
       a link, a router adds `delay` cycles per hop, adaptive minimal routing picks the least busy productive link. Queues are
       unbounded, but sources stop offering packets while `cap` are in flight (they are counted as dropped), so a run past
       saturation stays bounded. */
    function liveSim(g, o) {
      o = o || {};
      var N = g.N, E = g.E, bv = o.bv, be = o.be, L = Math.max(1, Math.round(o.length || 4)), tr = o.delay === undefined ? 1 : o.delay, saf = o.switching === 'saf';
      if (N > LIVE_MAX) throw new Error('The live simulator handles up to ' + LIVE_MAX + ' vertices.');
      var lv = U.live(g, bv), M = lv.length; if (M < 2) throw new Error('Fewer than two fault-free vertices.');
      var A = U.adjacency(g, bv, be), off = A.off, nb = A.nb, ei = A.ei;
      var dist = new Int16Array(N * N).fill(-1), q = new Int32Array(N), i, j, h, t0, u, x;
      for (i = 0; i < M; i++) {
        var tg = lv[i], base = tg * N; h = 0; t0 = 0; dist[base + tg] = 0; q[t0++] = tg;
        while (h < t0) { u = q[h++]; for (j = off[u]; j < off[u + 1]; j++) { x = nb[j]; if (dist[base + x] < 0) { dist[base + x] = dist[base + u] + 1; q[t0++] = x; } } }
      }
      var pattern = o.pattern || 'uniform', dest = null, rnd = rng(o.seed || 7);
      if (pattern !== 'uniform') {
        dest = Net.patternDest(g, pattern, rng(o.seed || 99));
        for (i = 0; i < N; i++) if (dest[i] === i || (dest[i] >= 0 && bv && bv[dest[i]]) || (bv && bv[i])) dest[i] = -1;
      }
      var senders = dest ? lv.filter(function (s) { return dest[s] >= 0; }) : lv;
      var head = new Int32Array(2 * E); for (i = 0; i < E; i++) { head[2 * i] = g.edges[i][1]; head[2 * i + 1] = g.edges[i][0]; }
      var free = new Float64Array(2 * E), busy = new Float64Array(2 * E), busy0 = new Float64Array(2 * E), buckets = new Map(), pool = [];
      var cap = o.cap || Math.max(20000, M * 120);
      var sim = { t: 0, load: o.load || 0, N: M, length: L, inflight: 0, total: { made: 0, done: 0, dropped: 0 } };
      var w = { made: 0, done: 0, flits: 0, sumLat: 0, sumHop: 0, maxLat: 0, dropped: 0, from: 0 };
      var rate = 0, whole = 0, frac = 0;
      function setRates() { rate = sim.load / L; whole = Math.floor(rate); frac = rate - whole; }
      setRates();
      function push(time, p) { var l = buckets.get(time); if (l) l.push(p); else buckets.set(time, [p]); }
      function cycle() {
        var t = sim.t, si, s, k, d, p, list, qi, pk, uu, c, cc, f;
        if (rate > 0) {
          for (si = 0; si < senders.length; si++) {
            s = senders[si]; k = whole + (rnd() < frac ? 1 : 0);
            while (k--) {
              if (dest) d = dest[s]; else { do { d = lv[(rnd() * M) | 0]; } while (d === s); }
              if (dist[d * N + s] < 0) continue;
              if (sim.inflight >= cap) { w.dropped++; sim.total.dropped++; continue; }
              p = pool.length ? pool.pop() : {};
              p.born = t; p.at = s; p.dst = d; p.hop = 0; p.src = true;
              w.made++; sim.total.made++; sim.inflight++; push(t, p);
            }
          }
        }
        list = buckets.get(t);
        if (list) {
          buckets.delete(t);
          for (qi = 0; qi < list.length; qi++) {
            pk = list[qi]; uu = pk.at;
            if (uu === pk.dst) {
              var lat = t + L - 1 - pk.born;
              w.done++; sim.total.done++; w.flits += L; w.sumLat += lat; w.sumHop += pk.hop; if (lat > w.maxLat) w.maxLat = lat;
              sim.inflight--; pool.push(pk); continue;
            }
            var bs = pk.dst * N, want = dist[bs + uu] - 1, best = Infinity, ties = 0; c = -1;
            for (j = off[uu]; j < off[uu + 1]; j++) {
              if (dist[bs + nb[j]] !== want) continue;
              var ed = ei[j]; cc = 2 * ed + (g.edges[ed][0] === uu ? 0 : 1); f = free[cc]; if (f < t) f = t;
              if (f < best) { best = f; c = cc; ties = 1; } else if (f === best && rnd() * ++ties < 1) c = cc;
            }
            var ready = t + tr + (saf && !pk.src ? L - 1 : 0), start = free[c] > ready ? free[c] : ready;
            free[c] = start + L; busy[c] += L; pk.at = head[c]; pk.hop++; pk.src = false; push(start + 1, pk);
          }
        }
        sim.t = t + 1;
      }
      sim.setLoad = function (x) { sim.load = Math.max(0, +x || 0); setRates(); };
      sim.step = function (cycles) { while (cycles-- > 0) cycle(); };
      /* run for about `ms` milliseconds (at most `max` cycles); returns the cycles done */
      sim.run = function (ms, max) { var t1 = now(), n = 0, chunk = 16; while (n < (max || 1e9) && now() - t1 < ms) { var k = Math.min(chunk, (max || 1e9) - n); sim.step(k); n += k; } return n; };
      /* what happened since the last call: windowed rates, latency, queues and the busiest links */
      sim.sample = function () {
        var W = Math.max(1, sim.t - w.from), t = sim.t, i2, qmax = 0, qsum = 0, hot = -1, hu = 0, util = new Float64Array(E), uMax = 0, uSum = 0;
        for (i2 = 0; i2 < 2 * E; i2++) {
          var bl = free[i2] - t; if (bl > 0) { qsum += bl; if (bl > qmax) qmax = bl; }
          var ut = (busy[i2] - busy0[i2]) / W, e = i2 >> 1; if (ut > util[e]) util[e] = ut;
        }
        for (i2 = 0; i2 < E; i2++) { if (util[i2] > 1) util[i2] = 1; uSum += util[i2]; if (util[i2] > uMax) { uMax = util[i2]; hot = i2; } }
        var out = {
          t: t, window: W, offered: sim.load, injected: w.made * L / (M * W), accepted: w.flits / (M * W), latency: w.done ? w.sumLat / w.done : null, hops: w.done ? w.sumHop / w.done : null,
          maxLatency: w.maxLat, delivered: w.done, inflight: sim.inflight, queueMax: qmax / L, queueMean: qsum / (2 * E) / L, dropped: w.dropped, saturatedInjection: sim.inflight >= cap,
          utilMax: uMax, utilMean: E ? uSum / E : 0, hotLink: hot, util: util, cap: cap
        };
        busy0.set(busy); w = { made: 0, done: 0, flits: 0, sumLat: 0, sumHop: 0, maxLat: 0, dropped: 0, from: t };
        return out;
      };
      /* the figures that frame the picture: idle latency and the link bound on throughput */
      var tot = 0, cnt = 0, dd; for (i = 0; i < M; i++) for (j = 0; j < M; j++) if (i !== j) { dd = dist[lv[j] * N + lv[i]]; if (dd > 0) { tot += dd; cnt++; } }
      sim.meanDistance = cnt ? tot / cnt : 0;
      sim.zeroLoad = saf ? sim.meanDistance * (tr + L) : sim.meanDistance * (tr + 1) + L - 1;
      var db = I.describe(g, { bv: bv, be: be, sources: Math.min(M, 160), seed: 5 });
      sim.bound = db.linkLoad.bound; sim.cap = cap;
      sim.hotChannel = db.linkLoad.max;
      return sim;
    }

    /* Watches the windows of a live simulation and reports when the network crosses the critical load:
       the accepted load no longer follows the offered load, queues keep growing, or latency runs away. */
    function watchTraffic(sim) {
      var st = { bad: 0, good: 0, grow: 0, saturated: false, prevIn: 0, warned: false, hist: [] };
      return function (s) {
        var ev = [], ref = s.offered > 0 ? s.offered : s.injected;
        st.hist.push(s.inflight); if (st.hist.length > 8) st.hist.shift();
        /* saturated when the network no longer delivers what is offered (sources that are held back count as not delivered) */
        var lag = ref > 0.02 && s.accepted < 0.88 * ref;
        st.bad = lag ? st.bad + 1 : 0; st.good = !lag ? st.good + 1 : 0;
        st.grow = s.inflight > st.prevIn * 1.15 && s.inflight > sim.N * 0.6 ? st.grow + 1 : 0; st.prevIn = s.inflight;
        if (!st.saturated && (st.bad >= 3 || st.grow >= 4 || s.saturatedInjection)) {
          st.saturated = true;
          ev.push({ level: 'critical', code: 'saturated', t: s.t, text: 'Critical load reached: the network accepts ' + s.accepted.toFixed(3) + ' flits per node per cycle while ' + s.offered.toFixed(3) + ' are offered; queues are growing.' });
        } else if (st.saturated && st.good >= 4 && st.grow === 0 && !s.saturatedInjection && !(s.dropped > 0)) {
          st.saturated = false; st.warned = false;
          ev.push({ level: 'info', code: 'recovered', t: s.t, text: 'Back below the critical load: accepted load follows the offered load again.' });
        }
        if (!st.warned && !st.saturated && s.latency != null && sim.zeroLoad > 0 && s.latency > 3 * sim.zeroLoad) {
          st.warned = true;
          ev.push({ level: 'warning', code: 'latency', t: s.t, text: 'Latency is ' + (s.latency / sim.zeroLoad).toFixed(1) + ' times the idle latency: the network is close to its limit.' });
        }
        if (s.dropped > 0 && !st.drop) { st.drop = true; ev.push({ level: 'warning', code: 'dropped', t: s.t, text: 'Sources are holding packets back: too many are already in flight.' }); }
        return ev;
      };
    }

    /* ------------------------------------------------------------ live failures */
    /* The failures of a chosen adversary, one at a time. `step()` applies the next failure, measures the surviving network and
       returns what happened and which thresholds it crossed; `bv` and `be` always hold the current faults (the page draws them). */
    function liveAttack(g, o) {
      o = o || {};
      var N = g.N, E = g.E, element = o.element === 'link' ? 'link' : 'vertex', strategy = I.ATTACKS.indexOf(o.strategy) >= 0 ? o.strategy : 'random';
      var bv = new Uint8Array(N), be = new Uint8Array(E); if (o.bv) bv.set(o.bv); if (o.be) be.set(o.be);
      var rank = o.rank || I.sweep(g, { bv: o.bv, be: o.be, sources: Math.min(N, 150), seed: 3 });
      var next = I.makePicker(g, element, strategy, rng(o.seed || 17), rank, bv, be), nsrc = o.sources || (N > 1500 ? 14 : N > 400 ? 24 : 48);
      var total = element === 'link' ? E : N, limit = Math.min(o.limit || total - 2, total - 2), kappa = o.kappa == null ? null : o.kappa;
      var base = I.pathStats(g, bv, be, { sources: nsrc, seed: 21 });
      var A = { bv: bv, be: be, element: element, strategy: strategy, k: 0, base: base, last: base, history: [{ k: 0, st: base }], done: false, kappa: kappa };
      var fired = {}, isolatedSeen = false;
      function once(code, level, text, ev) { if (fired[code]) return; fired[code] = 1; ev.push({ level: level, code: code, k: A.k, text: text }); }
      A.step = function () {
        if (A.done) return null;
        if (A.k >= limit) { A.done = true; return null; }
        var pick = next(); if (pick < 0) { A.done = true; return null; }
        if (element === 'link') be[pick] = 1; else bv[pick] = 1;
        A.k++;
        var st = I.pathStats(g, bv, be, { sources: nsrc, seed: 21 + A.k }), ev = [], b = base;
        A.last = st; A.history.push({ k: A.k, st: st });
        if (kappa != null && A.k === kappa) once('kappa', 'info', kappa + ' ' + (element === 'link' ? 'link' : 'vertex') + ' faults are the fewest that can disconnect this network.', ev);
        if (!st.connected) once('split', 'critical', 'The network is no longer connected after ' + A.k + ' ' + (element === 'link' ? 'link' : 'vertex') + ' faults (' + st.comps + ' parts).', ev);
        if (st.share < 0.5) once('half', 'critical', 'More than half of the surviving vertices are cut off from the main part.', ev);
        if (!isolatedSeen) {
          var v, a, ie, j, dead;
          for (v = 0; v < N && !isolatedSeen; v++) {
            if (bv[v]) continue; a = g.adj[v]; ie = g.inc[v]; dead = true;
            for (j = 0; j < a.length; j++) if (!bv[a[j]] && !be[ie[j]]) { dead = false; break; }
            if (dead && st.live > 1) { isolatedSeen = true; once('isolated', 'warning', 'Vertex ' + (g.labels ? g.labels[v] : v) + ' has lost all its links and is cut off.', ev); }
          }
        }
        if (st.connected && b.diameter && st.diameter >= b.diameter + 2) once('diam', 'warning', 'The diameter has grown from ' + b.diameter + ' to ' + st.diameter + ' hops.', ev);
        if (st.mean != null && b.mean && st.mean > b.mean * 1.25) once('mean', 'warning', 'The mean distance is more than 25% above its fault-free value.', ev);
        return { k: A.k, element: element, id: pick, stats: st, events: ev };
      };
      return A;
    }

    I.liveSim = liveSim; I.watchTraffic = watchTraffic; I.liveAttack = liveAttack; I.LIVE_MAX = LIVE_MAX;
  }
  if (typeof module === 'object' && module.exports) module.exports = install;
  else install(root.Net, root.Insight);
})(typeof self !== 'undefined' ? self : this);
