/* Interconnect Studio — Eulerian circuits and trails (added as a further part of the engine). No DOM access.
   A circuit walks every link exactly once and returns to its start. It exists when the links form one connected
   piece and every vertex has even degree (Euler 1736, Hierholzer 1873). Otherwise the links are split into the
   fewest possible trails: max(1, odd/2) for each connected piece, where odd counts its vertices of odd degree.
   Faulty vertices and links are left out, so faults change the degrees and the answer.
   The source is lib/euler.js; tools/embed-euler.js copies it into engine.bundle.js and studio.html. */
(function (root, factory) { root.Net = factory(root.Net); })(typeof self !== 'undefined' ? self : this, function (Net) {
  'use strict';
  var now = function () { return Date.now(); };

  /* the fault-free links: their ids, and for every vertex the pairs [neighbour, link id] */
  function liveLinks(g, o) {
    var bv = o.bv, be = o.be, ids = [], adj = [], i, e;
    for (i = 0; i < g.N; i++) adj.push([]);
    for (i = 0; i < g.E; i++) {
      e = g.edges[i];
      if ((be && be[i]) || (bv && (bv[e[0]] || bv[e[1]]))) continue;
      ids.push(i); adj[e[0]].push([e[1], i]); adj[e[1]].push([e[0], i]);
    }
    return { ids: ids, adj: adj };
  }

  /* connected pieces that hold at least one link, each with its vertices of odd degree */
  function pieces(g, adj) {
    var seen = new Uint8Array(g.N), out = [], s, q, h, v, k, w;
    for (s = 0; s < g.N; s++) {
      if (seen[s] || !adj[s].length) continue;
      seen[s] = 1; q = [s];
      for (h = 0; h < q.length; h++) {
        v = q[h];
        for (k = 0; k < adj[v].length; k++) { w = adj[v][k][0]; if (!seen[w]) { seen[w] = 1; q.push(w); } }
      }
      q.sort(function (a, b) { return a - b; });
      out.push({ vertices: q, odd: q.filter(function (x) { return adj[x].length % 2 === 1; }) });
    }
    return out;
  }

  function describe(g, o, d, parts) {
    var odd = [], trails = 0, isolated = 0, v;
    parts.forEach(function (p) { odd = odd.concat(p.odd); trails += Math.max(1, p.odd.length / 2); });
    odd.sort(function (a, b) { return a - b; });
    for (v = 0; v < g.N; v++) if (!(o.bv && o.bv[v]) && !d.adj[v].length) isolated++;
    var kind = !d.ids.length ? 'empty' : parts.length === 1 && !odd.length ? 'circuit' : parts.length === 1 && odd.length === 2 ? 'trail' : 'trails';
    return { kind: kind, links: d.ids.length, odd: odd, pieces: parts.length, isolated: isolated, trails: trails };
  }

  /* exact answer in O(vertices + links), without building the walk */
  function eulerStatus(g, opts) {
    var o = opts || {}, d = liveLinks(g, o);
    return describe(g, o, d, pieces(g, d.adj));
  }

  /* Hierholzer's algorithm without recursion; adj[v] lists [neighbour, edge id] */
  function hierholzer(adj, used, ptr, start) {
    var stack = [start], estack = [-1], verts = [], eids = [], v, a, e;
    while (stack.length) {
      v = stack[stack.length - 1];
      while (ptr[v] < adj[v].length && used[adj[v][ptr[v]][1]]) ptr[v]++;
      if (ptr[v] === adj[v].length) {
        stack.pop(); verts.push(v); e = estack.pop(); if (e >= 0) eids.push(e);
      } else {
        a = adj[v][ptr[v]++]; used[a[1]] = 1; stack.push(a[0]); estack.push(a[1]);
      }
    }
    return { v: verts.reverse(), e: eids.reverse() };
  }

  /* Join the odd vertices in pairs by virtual links, take a circuit, and cut it at the virtual links. */
  function decompose(g, d, parts, from) {
    var extra = 0; parts.forEach(function (p) { extra += p.odd.length / 2; });
    var used = new Uint8Array(g.E + extra), ptr = new Int32Array(g.N), next = g.E, walks = [];
    var adj = d.adj.map(function (a) { return a.slice(); });
    parts.forEach(function (p) {
      var i, j, t, odd = p.odd;
      for (i = 0; i < odd.length; i += 2, next++) { adj[odd[i]].push([odd[i + 1], next]); adj[odd[i + 1]].push([odd[i], next]); }
      var wanted = from != null && d.adj[from] && d.adj[from].length && p.vertices.indexOf(from) >= 0;
      var start = wanted ? from : (odd.length ? odd[0] : p.vertices[0]);
      var c = hierholzer(adj, used, ptr, start);
      if (!odd.length) { walks.push(c.v); return; }
      var m = c.e.length;
      for (j = 0; j < m; j++) if (c.e[j] >= g.E) break;
      var cur = [c.v[(j + 1) % m]];
      for (t = 0; t < m; t++) {
        var k = (j + 1 + t) % m, to = c.v[(k + 1) % m];
        if (c.e[k] >= g.E) { if (cur.length > 1) walks.push(cur); cur = [to]; } else cur.push(to);
      }
      if (cur.length > 1) walks.push(cur);
    });
    return walks;
  }

  /* Exchange tails of two trails at a shared vertex while that shortens the longer one.
     The number of trails and the links they cover do not change. A heuristic: it need not reach the best balance. */
  function balance(walks, budget) {
    var t0 = now(), changed = walks.length > 1;
    while (changed && now() - t0 < budget) {
      changed = false;
      /* one pass: an index of where every trail goes, then each trail takes part in at most one exchange */
      var at = [], done = new Uint8Array(walks.length);
      walks.forEach(function (w, b) { for (var j = 0; j < w.length; j++) (at[w[j]] || (at[w[j]] = [])).push([b, j]); });
      var order = walks.map(function (_, i) { return i; }).sort(function (x, y) { return walks[y].length - walks[x].length; });
      for (var q = 0; q < order.length; q++) {
        var a = order[q], A = walks[a], la = A.length - 1, best = la, pick = null;
        if (done[a] || la < 2) continue;
        for (var i = 0; i <= la; i++) {
          var here = at[A[i]];
          for (var h = 0; h < here.length; h++) {
            var b = here[h][0], j = here[h][1]; if (b === a || done[b]) continue;
            var lb = walks[b].length - 1;
            var x1 = i + (lb - j), y1 = j + (la - i), x2 = i + j, y2 = (la - i) + (lb - j);
            if (x1 > 0 && y1 > 0 && Math.max(x1, y1) < best) { best = Math.max(x1, y1); pick = [b, i, j, 1]; }
            if (x2 > 0 && y2 > 0 && Math.max(x2, y2) < best) { best = Math.max(x2, y2); pick = [b, i, j, 2]; }
          }
        }
        if (pick) {
          var B = walks[pick[0]], pi = pick[1], pj = pick[2];
          if (pick[3] === 1) { walks[a] = A.slice(0, pi + 1).concat(B.slice(pj + 1)); walks[pick[0]] = B.slice(0, pj + 1).concat(A.slice(pi + 1)); }
          else { walks[a] = A.slice(0, pi + 1).concat(B.slice(0, pj).reverse()); walks[pick[0]] = A.slice(pi).reverse().concat(B.slice(pj + 1)); }
          done[a] = 1; done[pick[0]] = 1; changed = true;
        }
      }
    }
    return walks;
  }

  /* independent check: every step is a fault-free link, and every fault-free link is walked exactly once */
  function verifyTrails(g, walks, bv, be) {
    var used = new Uint8Array(g.E), n = 0, live = 0, i, k, e, id;
    for (i = 0; i < g.E; i++) { e = g.edges[i]; if (!((be && be[i]) || (bv && (bv[e[0]] || bv[e[1]])))) live++; }
    var bad = function (why) { return { ok: false, reason: why, used: n, links: live }; };
    for (k = 0; k < walks.length; k++) {
      var w = walks[k];
      if (w.length < 2) return bad('walk ' + (k + 1) + ' has no link');
      for (i = 0; i + 1 < w.length; i++) {
        id = g.edgeId(w[i], w[i + 1]);
        if (id < 0) return bad('walk ' + (k + 1) + ' takes a step that is not a link');
        if ((be && be[id]) || (bv && (bv[w[i]] || bv[w[i + 1]]))) return bad('walk ' + (k + 1) + ' uses a faulty link');
        if (used[id]) return bad('a link is used twice');
        used[id] = 1; n++;
      }
    }
    return n === live ? { ok: true, reason: null, used: n, links: live } : bad((live - n) + ' links are missed');
  }

  /* A circuit made of Hamiltonian cycles walked one after the other, so that every lap visits every vertex once. */
  function lapCircuit(g, o, d, from, progress) {
    var v, deg = -1;
    for (v = 0; v < g.N; v++) {
      if (o.bv && o.bv[v]) continue;
      if (deg < 0) deg = d.adj[v].length;
      else if (d.adj[v].length !== deg) return { why: 'the vertices do not all have the same degree' };
    }
    var res = Net.hamDecompose(g, { bv: o.bv, be: o.be, ms: o.ms || 8000 }, progress);
    if (res.none) return { why: res.none };
    if (res.cycles.length * res.M !== d.ids.length) return { why: 'no Hamiltonian decomposition was found in ' + ((o.ms || 8000) / 1000) + ' s' };
    var start = from != null && d.adj[from].length ? from : res.cycles[0][0], walk = [];
    res.cycles.forEach(function (c) { var at = c.indexOf(start); walk = walk.concat(c.slice(at), c.slice(0, at)); });
    walk.push(start);
    return { walk: walk, laps: res.cycles.length, lapLength: res.M };
  }

  /* opts: bv, be (fault masks), from (start vertex), laps (use Hamiltonian cycles), ms (time for that search) */
  function eulerian(g, opts, progress) {
    var t0 = now(), o = opts || {}, d = liveLinks(g, o), parts = pieces(g, d.adj), res = describe(g, o, d, parts);
    var from = o.from != null && o.from >= 0 ? o.from : null;
    res.walks = []; res.laps = 0; res.lapLength = 0; res.note = null;
    if (res.kind !== 'empty') {
      if (o.laps) {
        if (res.kind === 'circuit') {
          var L = lapCircuit(g, o, d, from, progress);
          if (L.walk) { res.walks = [L.walk]; res.laps = L.laps; res.lapLength = L.lapLength; } else res.note = L.why;
        } else res.note = 'there is no Eulerian circuit';
      }
      if (!res.walks.length) {
        res.walks = balance(decompose(g, d, parts, from), o.balanceMs != null ? o.balanceMs : 500);
        if (res.kind === 'trail' && from != null && res.walks[0][res.walks[0].length - 1] === from) res.walks[0].reverse();
      }
    }
    res.check = verifyTrails(g, res.walks, o.bv, o.be);
    res.ms = now() - t0;
    return res;
  }

  var baseRunJob = Net.runJob;
  Net.runJob = function (name, args, progress) {
    if (name === 'euler') return eulerian(Net.fromSpec(args.spec), args.opts, progress);
    return baseRunJob(name, args, progress);
  };
  Net.eulerStatus = eulerStatus; Net.eulerian = eulerian; Net.verifyTrails = verifyTrails;
  return Net;
});
