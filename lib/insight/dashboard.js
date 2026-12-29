/* Interconnect Studio Insight, part 4: what to show.
   Turns the numbers of part 1 into the charts, tiles and plain-language reading of the Insights tab.
   Three views:  describe (what the network is), explain (why it is that way), critical (what could hurt it).
   `run(g, opts)` does it all in one call: analysis, then SVG, CSV and table for every chart. */
(function (root) {
  'use strict';
  function install(Net, I) {
    var C = I.charts, fmt = C.fmt, pct = C.pct, U = I.util, MO = I.moore;
    var VIEWS = {
      describe: ['degree', 'distance', 'ecc', 'vload', 'lload', 'kinds', 'clustering', 'distmap'],
      explain: ['moore', 'reach', 'scale-d', 'scale-avg', 'scale-cost', 'kindload'],
      critical: ['rank-v', 'rank-e', 'loadcurve', 'attack-share', 'attack-reach', 'attack-mean', 'pconn']
    };
    var TITLES = {
      degree: 'Degree distribution', distance: 'Distance distribution', ecc: 'Eccentricity distribution', vload: 'Vertex load', lload: 'Link load', kinds: 'Link types', clustering: 'Clustering', distmap: 'Distance map',
      moore: 'Growth of the neighbourhood against the Moore limit', reach: 'Share of the network reached within k hops', 'scale-d': 'Diameter as the network grows', 'scale-avg': 'Mean distance as the network grows', 'scale-cost': 'Cost as the network grows', kindload: 'Traffic by link type',
      'rank-v': 'Most critical vertices', 'rank-e': 'Most critical links', loadcurve: 'Link load, busiest first', 'attack-share': 'Failures and attacks: the main part', 'attack-reach': 'Failures and attacks: pairs still connected', 'attack-mean': 'Failures and attacks: mean distance', pconn: 'Random faults: staying connected'
    };

    /* ------------------------------------------------------------ analysis for a set of views */
    function distanceMap(g, bv, be, cap) {
      var N = g.N, lv = U.live(g, bv), M = lv.length; if (M < 2 || M > cap) return null;
      var A = U.adjacency(g, bv, be), off = A.off, nb = A.nb, D = new Int16Array(M * M).fill(-1), pos = new Int32Array(N).fill(-1), i, j, h, t, u, q = new Int32Array(N), dist = new Int32Array(N);
      for (i = 0; i < M; i++) pos[lv[i]] = i;
      for (i = 0; i < M; i++) {
        dist.fill(-1); h = 0; t = 0; dist[lv[i]] = 0; q[t++] = lv[i];
        while (h < t) { u = q[h++]; for (j = off[u]; j < off[u + 1]; j++) if (dist[nb[j]] < 0) { dist[nb[j]] = dist[u] + 1; q[t++] = nb[j]; } }
        for (j = 0; j < M; j++) D[i * M + j] = dist[lv[j]];
      }
      var B = Math.min(M, 36), size = Math.ceil(M / B), n = Math.ceil(M / size), vals = [], a, b, x, y;
      for (a = 0; a < n; a++) {
        var row = [];
        for (b = 0; b < n; b++) {
          var s = 0, c = 0;
          for (x = a * size; x < Math.min(M, (a + 1) * size); x++) for (y = b * size; y < Math.min(M, (b + 1) * size); y++) if (D[x * M + y] >= 0) { s += D[x * M + y]; c++; }
          row.push(c ? s / c : null);
        }
        vals.push(row);
      }
      return { values: vals, size: size, live: lv, M: M };
    }

    /* views: any of 'describe', 'explain', 'critical' (an array or one name). Returns everything the charts need. */
    function analyse(g, o, progress) {
      o = o || {};
      var views = typeof o.views === 'string' ? [o.views] : (o.views || ['describe', 'explain', 'critical']), has = function (v) { return views.indexOf(v) >= 0; };
      var bv = o.bv, be = o.be, faults = U.countOf(bv, g.N) + U.countOf(be, g.E), element = o.element === 'link' ? 'link' : 'vertex', t0 = Date.now();
      var ctx = { N: g.N, E: g.E, faults: { v: U.countOf(bv, g.N), e: U.countOf(be, g.E) }, element: element, id: o.id, params: o.params, desc: I.describe(g, { bv: bv, be: be, sources: o.sources }), views: views };
      if (faults && has('describe')) ctx.base = I.describe(g, { sources: o.sources });
      var intact = ctx.base || ctx.desc;
      ctx.kinds = I.kindLoad(g, ctx.desc, { bv: bv, be: be });
      if (has('describe')) ctx.distmap = distanceMap(g, bv, be, 400);
      if (has('explain') || has('critical')) { try { var m = g.N <= 2500 ? Net.metrics(g) : null; ctx.girth = m ? m.girth : null; ctx.bipartite = m ? m.bipartite : null; } catch (e) { ctx.girth = null; } }
      if (has('explain') && o.id && !o.noScaling) ctx.scale = I.scaling(o.id, o.params, { maxN: o.maxN });
      if (has('critical')) {
        ctx.crit = I.critical(g, ctx.desc, { bv: bv, be: be, top: o.top || 8 });
        ctx.attack = I.attack(g, { element: element, desc: ctx.desc, trials: o.trials, seed: o.seed, bv: bv, be: be }, progress);
        var maxF = Math.max(8, Math.min(30, 3 * ctx.desc.degree.min)), mode = element === 'link' ? 'edge' : 'vertex';
        if (g.N >= 4 && !faults) ctx.mc = Net.faultExperiment(g, { mode: mode, maxF: maxF, trials: o.mcTrials || 60, seed: 5 });
      }
      ctx.intact = intact; ctx.ms = Date.now() - t0;
      return ctx;
    }

    /* ------------------------------------------------------------ the numbers behind the sentences */
    function bounds(ctx) {
      var d = ctx.desc, N = d.N, deg = d.degree.max, D = d.distance.diameter, m = d.distance.mean;
      var dmin = MO.minDiameter(N, deg), idealMean = MO.mean(N, deg);
      return { N: N, deg: deg, D: D, mean: m, dmin: dmin, gap: D - dmin, idealMean: idealMean, meanRatio: idealMean > 0 ? m / idealMean : 1, moore: MO.max(deg, D), efficiency: N / MO.max(deg, D) };
    }
    function plural(n, w, ws) { return n + ' ' + (n === 1 ? w : (ws || w + 's')); }
    function faultNote(ctx) { var f = ctx.faults, a = []; if (f.v) a.push(plural(f.v, 'faulty vertex', 'faulty vertices')); if (f.e) a.push(plural(f.e, 'faulty link')); return a.length ? ' with ' + a.join(' and ') : ''; }
    function elName(ctx, n) { return ctx.element === 'link' ? (n === 1 ? 'link' : 'links') : (n === 1 ? 'vertex' : 'vertices'); }

    /* the reading: short sentences in plain language, each with a tone for the tile or marker next to it */
    function narrate(ctx, o) {
      o = o || {}; var vlab = o.label || function (v) { return String(v); };
      var d = ctx.desc, b = bounds(ctx), out = [], ll = d.linkLoad, f = faultNote(ctx);
      out.push({ view: 'describe', tone: 'info', text: plural(d.N, 'vertex', 'vertices') + ' and ' + plural(d.E, 'link') + f + '. ' + (d.degree.regular ? 'Every vertex has degree ' + d.degree.max + '.' : 'Degrees run from ' + d.degree.min + ' to ' + d.degree.max + ' (mean ' + d.degree.mean.toFixed(2) + ').') });
      if (!d.distance.connected) out.push({ view: 'describe', tone: 'crit', text: 'The network is split into ' + d.distance.comps + ' parts. Distances below count only pairs inside the same part; the largest part holds ' + d.distance.giant + ' vertices.' });
      else out.push({ view: 'describe', tone: 'info', text: 'Any two vertices are at most ' + d.distance.diameter + ' hops apart; the mean is ' + d.distance.mean.toFixed(2) + ' hops.' + (d.sampled ? ' (Estimated from ' + d.sources + ' sampled sources.)' : '') });
      if (d.distance.connected && b.deg >= 2 && isFinite(b.dmin)) {
        var s = 'With degree ' + b.deg + ', no network of ' + d.N + ' vertices can have a diameter below ' + b.dmin + ' (the Moore bound). ';
        s += b.gap <= 0 ? 'This one reaches that limit.' : 'This one is ' + plural(b.gap, 'hop') + ' above it.';
        out.push({ view: 'explain', tone: b.gap <= 0 ? 'ok' : 'info', text: s });
        out.push({ view: 'explain', tone: 'info', text: 'The mean distance is ' + b.mean.toFixed(2) + ' hops against an ideal ' + b.idealMean.toFixed(2) + ' (' + b.meanRatio.toFixed(2) + ' times). A diameter-' + b.D + ' network of degree ' + b.deg + ' could hold up to ' + fmt(b.moore) + ' vertices; this one uses ' + pct(Math.min(1, b.efficiency)) + ' of that.' });
        var mean = d.reach.mean, k, kstar = -1; for (k = 2; k < mean.length; k++) if (mean[k] < Math.min(MO.at(b.deg, k), d.N) * 0.999) { kstar = k; break; }
        if (kstar > 0) out.push({ view: 'explain', tone: 'info', text: 'Why: from hop ' + kstar + ' on, the neighbourhood grows slower than the tree-like ideal (' + fmt(mean[kstar]) + ' new vertices against ' + fmt(Math.min(MO.at(b.deg, kstar), d.N)) + ')' + (ctx.girth ? ' because the shortest cycle has length ' + ctx.girth + ': different paths reach the same vertex' : ' because paths overlap and reach the same vertices again') + '.' });
      }
      if (ll.max > 0) {
        if (ll.uniform || ll.ratio < 1.0001) out.push({ view: 'explain', tone: 'ok', text: 'Every link carries the same load under uniform traffic, so no link is a bottleneck. The links limit throughput to ' + (isFinite(ll.bound) ? ll.bound.toFixed(2) : '–') + ' flits per node per cycle.' });
        else out.push({ view: 'explain', tone: ll.ratio > 2 ? 'warn' : 'info', text: 'The busiest link carries ' + ll.ratio.toFixed(2) + ' times the average and the top tenth of the links carry ' + pct(ll.topShare) + ' of the traffic. That link limits throughput to ' + (isFinite(ll.bound) ? ll.bound.toFixed(2) : '–') + ' flits per node per cycle.' });
      }
      var cr = ctx.crit;
      if (cr) {
        if (cr.cutVertices.length || cr.bridges.length) out.push({ view: 'critical', tone: 'crit', text: plural(cr.cutVertices.length, 'cut vertex', 'cut vertices') + ' and ' + plural(cr.bridges.length, 'bridge') + ': each one on its own disconnects part of the network.' });
        else out.push({ view: 'critical', tone: 'ok', text: 'No single vertex or link disconnects the network: there is no cut vertex and no bridge.' });
        if (d.distance.connected) out.push({ view: 'critical', tone: 'info', text: 'The least connected vertex has degree ' + cr.minDegree + ': ' + plural(cr.minDegree, 'well-placed failure') + ' can isolate it, so the network cannot be guaranteed to survive more than ' + plural(Math.max(0, cr.minDegree - 1), 'fault') + '.' });
        if (!cr.vertexUniform) out.push({ view: 'critical', tone: 'warn', text: (cr.vertices[0] ? 'Vertex ' + vlab(cr.vertices[0].v) + ' is among the busiest: ' : 'The busiest vertices: ') + (cr.vertices[0] ? pct(cr.vertices[0].load) : '') + ' of all shortest paths pass through it.' });
      }
      var at = ctx.attack;
      if (at) {
        var iso = at.strategies.isolate, rnd = at.strategies.random, hubs = at.strategies.hubs, nm = elName(ctx, 2);
        if (rnd) out.push({ view: 'critical', tone: rnd.split.hit ? 'info' : 'ok', text: rnd.split.hit ? 'Random failures: the network split in ' + rnd.split.hit + ' of ' + rnd.split.of + ' runs before ' + pct(at.K / at.total) + ' of the ' + nm + ' had failed, on average after ' + Math.round(rnd.split.value) + '.' : 'Random failures: the network stayed connected in every run up to ' + pct(at.K / at.total) + ' failed ' + nm + '.' });
        if (iso && iso.split.value >= 0) out.push({ view: 'critical', tone: 'crit', text: 'A cut-off adversary needs only ' + Math.round(iso.split.value) + ' ' + elName(ctx, Math.round(iso.split.value)) + ' to split it (' + (iso.split.value <= (cr ? cr.minDegree : 99) ? 'the minimum degree, as predicted' : 'by repeatedly isolating the weakest vertex') + ').' });
        if (hubs && rnd && hubs.split.value >= 0 && rnd.split.value >= 0 && hubs.split.value < rnd.split.value * 0.6) out.push({ view: 'critical', tone: 'warn', text: 'Targeting the best-connected ' + nm + ' splits it after ' + Math.round(hubs.split.value) + ', much earlier than random failures (about ' + Math.round(rnd.split.value) + ').' });
      }
      return out;
    }

    /* tiles: a headline number, a label, a line of context and a tone (ok, warn, crit or none) */
    function kpis(ctx, view) {
      var d = ctx.desc, b = bounds(ctx), ll = d.linkLoad, cr = ctx.crit, at = ctx.attack, out = [];
      if (view === 'describe') {
        out.push({ label: 'Vertices', value: String(d.N), sub: ctx.faults.v ? ctx.faults.v + ' faulty' : 'fault-free' });
        out.push({ label: 'Links', value: String(d.E), sub: ctx.faults.e ? ctx.faults.e + ' faulty' : (d.kinds.length > 1 ? d.kinds.length + ' types' : 'one type') });
        out.push({ label: 'Degree', value: d.degree.regular ? String(d.degree.max) : d.degree.min + '–' + d.degree.max, sub: d.degree.regular ? 'regular' : 'mean ' + d.degree.mean.toFixed(2) });
        out.push({ label: 'Diameter', value: d.distance.connected ? String(d.distance.diameter) : '∞', sub: 'radius ' + d.ecc.radius, tone: d.distance.connected ? null : 'crit' });
        out.push({ label: 'Mean distance', value: d.distance.mean.toFixed(2), sub: 'hops' });
        out.push({ label: 'Link balance', value: ll.ratio.toFixed(2) + '×', sub: ll.ratio < 1.0001 ? 'max / mean, even' : 'max / mean', tone: ll.ratio < 1.0001 ? 'ok' : ll.ratio > 2 ? 'warn' : null });
      } else if (view === 'explain') {
        out.push({ label: 'Diameter', value: d.distance.connected ? String(b.D) : '∞', sub: isFinite(b.dmin) ? 'Moore minimum ' + b.dmin : '', tone: b.gap <= 0 ? 'ok' : null });
        out.push({ label: 'Gap to ideal', value: isFinite(b.dmin) ? (b.gap > 0 ? '+' : '') + b.gap : '–', sub: 'hops above the limit', tone: b.gap <= 0 ? 'ok' : b.gap > 2 ? 'warn' : null });
        out.push({ label: 'Mean distance', value: b.mean.toFixed(2), sub: 'ideal ' + (isFinite(b.idealMean) ? b.idealMean.toFixed(2) : '–') });
        out.push({ label: 'Moore efficiency', value: pct(Math.min(1, b.efficiency)), sub: 'of ' + fmt(b.moore) + ' possible' });
        out.push({ label: 'Throughput bound', value: isFinite(ll.bound) ? ll.bound.toFixed(2) : '–', sub: 'flits / node / cycle' });
        if (ctx.girth) out.push({ label: 'Girth', value: String(ctx.girth), sub: ctx.bipartite ? 'bipartite' : 'shortest cycle' });
      } else if (view === 'critical' && cr) {
        out.push({ label: 'Cut vertices', value: String(cr.cutVertices.length), sub: 'single points of failure', tone: cr.cutVertices.length ? 'crit' : 'ok' });
        out.push({ label: 'Bridges', value: String(cr.bridges.length), sub: 'links that disconnect', tone: cr.bridges.length ? 'crit' : 'ok' });
        out.push({ label: 'Min degree', value: String(cr.minDegree), sub: 'faults to isolate a vertex', tone: cr.minDegree <= 1 ? 'crit' : cr.minDegree <= 2 ? 'warn' : null });
        out.push({ label: 'Busiest link', value: ll.ratio.toFixed(2) + '×', sub: 'of the mean load', tone: ll.ratio < 1.0001 ? 'ok' : ll.ratio > 2 ? 'warn' : null });
        if (at) {
          var iso = at.strategies.isolate, rnd = at.strategies.random;
          if (iso) out.push({ label: 'Targeted split', value: iso.split.value >= 0 ? String(Math.round(iso.split.value)) : '>' + at.K, sub: elName(ctx, 2) + ' to disconnect', tone: iso.split.value >= 0 && iso.split.value <= 2 ? 'crit' : null });
          if (rnd) out.push({ label: 'Random split', value: rnd.split.hit ? '~' + Math.round(rnd.split.value) : '>' + at.K, sub: elName(ctx, 2) + ' on average', tone: rnd.split.hit ? null : 'ok' });
        }
      }
      return out;
    }

    /* ------------------------------------------------------------ chart descriptions */
    function xTicksFrom(rows, key, max) {
      var vals = rows.map(function (r) { return r[key]; }), step = Math.max(1, Math.ceil(vals.length / (max || 6))), out = [], i; for (i = 0; i < vals.length; i += step) out.push(vals[i]); return out;
    }
    function binLabels(b, f) { var out = [], i; for (i = 0; i < b.counts.length; i++) out.push(f((b.edges[i] + b.edges[i + 1]) / 2)); return out; }
    function xfrac(v) { return (v * 100).toFixed(v < 0.1 && v > 0 ? 1 : 0) + '%'; }
    /* distinct values of a load list (within rounding), most loaded first: [{value, count}] */
    function loadClasses(values) {
      var sorted = Array.prototype.slice.call(values).sort(function (a, b) { return b - a; }), out = [], i;
      for (i = 0; i < sorted.length; i++) {
        var last = out[out.length - 1];
        if (last && Math.abs(sorted[i] - last.value) <= 1e-9 * Math.max(1, Math.abs(last.value))) last.count++; else out.push({ value: sorted[i], count: 1 });
      }
      return out;
    }
    /* few distinct values: show each one; otherwise bins */
    function loadBars(values, bins, f) {
      var cl = loadClasses(values);
      if (cl.length <= 8) { cl.reverse(); return { cats: cl.map(function (c) { return f(c.value); }), counts: cl.map(function (c) { return c.count; }), classes: true }; }
      return { cats: binLabels(bins, f), counts: bins.counts, classes: false };
    }
    var ATK_NAME = { vertex: { random: 'random failures', hubs: 'best-connected first', isolate: 'cut-off adversary' }, link: { random: 'random failures', hubs: 'busiest links first', isolate: 'cut-off adversary' } };

    var BUILD = {
      degree: function (ctx) {
        var d = ctx.desc, b = ctx.base, hi = Math.max(d.degree.hist.length, b ? b.degree.hist.length : 0), lo = 0, i;
        for (i = 0; i < hi; i++) if ((d.degree.hist[i] || 0) + (b ? (b.degree.hist[i] || 0) : 0) > 0) { lo = i; break; }
        var cats = [], s1 = [], s2 = [];
        for (i = lo; i < hi; i++) { cats.push(String(i)); s1.push(d.degree.hist[i] || 0); s2.push(b ? (b.degree.hist[i] || 0) : 0); }
        return { type: 'bars', title: TITLES.degree, caption: 'Number of vertices of each degree' + faultNote(ctx) + '.', cats: cats, catLabel: 'degree', xlabel: 'degree (links at a vertex)', ylabel: 'vertices',
          series: b ? [{ name: 'fault-free', values: s2 }, { name: 'with faults', values: s1 }] : [{ name: 'vertices', values: s1 }], note: d.degree.regular && !b ? 'regular: every vertex has degree ' + d.degree.max : '', summary: d.degree.regular ? 'All vertices have degree ' + d.degree.max + '.' : 'Degrees from ' + d.degree.min + ' to ' + d.degree.max + '.' };
      },
      distance: function (ctx) {
        var d = ctx.desc, b = ctx.base, K = Math.max(d.distance.hist.length, b ? b.distance.hist.length : 0), cats = [], s1 = [], s2 = [], i;
        for (i = 0; i < K; i++) { cats.push(String(i + 1)); s1.push(d.distance.pairs ? (d.distance.hist[i] || 0) / d.distance.pairs : 0); s2.push(b && b.distance.pairs ? (b.distance.hist[i] || 0) / b.distance.pairs : 0); }
        return { type: 'bars', title: TITLES.distance, caption: 'Share of vertex pairs at each distance (hops)' + faultNote(ctx) + '; mean ' + d.distance.mean.toFixed(2) + '.', cats: cats, catLabel: 'distance', xlabel: 'distance (hops)', ylabel: 'share of vertex pairs', yfmt: C.pctTick, valueFmt: pct,
          series: b ? [{ name: 'fault-free', values: s2 }, { name: 'with faults', values: s1 }] : [{ name: 'pairs', values: s1 }], note: 'mean ' + d.distance.mean.toFixed(2) + (d.distance.connected ? ' · diameter ' + d.distance.diameter : ' · ' + d.distance.comps + ' parts'), summary: 'Mean distance ' + d.distance.mean.toFixed(2) + ' hops.' };
      },
      ecc: function (ctx) {
        var d = ctx.desc, h = d.ecc.hist, cats = [], vals = [], i, lo = d.ecc.radius;
        for (i = lo; i < h.length; i++) { cats.push(String(i)); vals.push(h[i] || 0); }
        if (!cats.length) return null;
        return { type: 'bars', title: TITLES.ecc, caption: 'Number of vertices by eccentricity (distance to the farthest vertex); radius ' + d.ecc.radius + ', diameter ' + d.ecc.diameter + '.', cats: cats, catLabel: 'eccentricity', xlabel: 'eccentricity (hops to the farthest vertex)', ylabel: 'vertices', series: [{ name: 'vertices', values: vals }], note: 'radius ' + d.ecc.radius + ' · diameter ' + d.ecc.diameter, summary: 'Eccentricity from ' + d.ecc.radius + ' to ' + d.ecc.diameter + '.' };
      },
      vload: function (ctx) {
        var v = ctx.desc.vertexLoad; if (!v.values.length) return null;
        var vb = loadBars(v.values, v.bins, pct);
        if (v.uniform || v.ratio < 1.0001) return { message: 'Every vertex lies on ' + pct(v.mean) + ' of all shortest paths: the network has no hubs.', title: TITLES.vload };
        return { type: 'bars', title: TITLES.vload, caption: 'Vertices by the share of shortest paths that pass through them (all pairs, ties split evenly).', cats: vb.cats, catLabel: 'share of paths', xlabel: 'share of shortest paths through the vertex', ylabel: 'vertices', series: [{ name: 'vertices', values: vb.counts }], note: 'max / mean ' + v.ratio.toFixed(2), summary: 'The busiest vertex carries ' + v.ratio.toFixed(2) + ' times the mean.' };
      },
      lload: function (ctx) {
        var l = ctx.desc.linkLoad; if (!l.values.length) return null;
        var lb = loadBars(l.values, l.bins, fmt);
        if (l.uniform || l.ratio < 1.0001) return { message: 'Every link carries ' + fmt(l.mean) + ' flits per cycle when each node sends one flit per cycle to uniformly random destinations: the load is perfectly balanced.', title: TITLES.lload };
        return { type: 'bars', title: TITLES.lload, caption: 'Links by load (flits per cycle, both directions) when each node sends one flit per cycle to uniformly random destinations.', cats: lb.cats, catLabel: 'load', xlabel: 'load per link (flits per cycle)', ylabel: 'links', series: [{ name: 'links', values: lb.counts }], note: 'max / mean ' + l.ratio.toFixed(2), summary: 'The busiest link carries ' + l.ratio.toFixed(2) + ' times the mean.' };
      },
      kinds: function (ctx) {
        var k = ctx.desc.kinds; if (k.length < 2) return null;
        return { type: 'bars', title: TITLES.kinds, caption: 'Number of links of each type' + faultNote(ctx) + '.', cats: k.map(function (x) { return x.name.replace(/ link$/, ''); }), catLabel: 'link type', xlabel: 'link type', ylabel: 'links', series: [{ name: 'links', values: k.map(function (x) { return x.count; }) }], summary: k.length + ' link types.' };
      },
      clustering: function (ctx) {
        var c = ctx.desc.clustering;
        if (!c.any) return { message: 'No triangles: no two neighbours of a vertex are linked, so the clustering coefficient is 0 everywhere.', title: TITLES.clustering };
        return { type: 'bars', title: TITLES.clustering, caption: 'Vertices by local clustering coefficient (the share of neighbour pairs that are linked); mean ' + c.mean.toFixed(3) + '.', cats: binLabels(c.bins, function (x) { return x.toFixed(2); }), catLabel: 'clustering', xlabel: 'local clustering coefficient', ylabel: 'vertices', series: [{ name: 'vertices', values: c.bins.counts }], note: 'mean ' + c.mean.toFixed(3) + ' · ' + c.triangles + ' triangles', summary: 'Mean clustering ' + c.mean.toFixed(3) + '.' };
      },
      distmap: function (ctx, o) {
        var m = ctx.distmap; if (!m) return null;
        var lab = function (i) { var v = m.live[i * m.size]; return o && o.label ? o.label(v) : String(v); };
        var n = m.values.length, labels = []; for (var i = 0; i < n; i++) labels.push(m.size === 1 ? lab(i) : String(m.live[i * m.size]));
        return { type: 'heat', title: TITLES.distmap, caption: 'Distance in hops between every pair of vertices' + (m.size > 1 ? ' (averaged over blocks of ' + m.size + ' vertices)' : '') + '.', values: m.values, rowLabels: labels, colLabels: labels, rowName: 'from', colName: 'to', xlabel: 'to vertex', legendLabel: 'hops', valueFmt: function (v) { return v.toFixed(m.size > 1 ? 1 : 0); }, summary: 'Distance matrix.' };
      },
      moore: function (ctx) {
        var d = ctx.desc, b = bounds(ctx), r = d.reach, K = d.distance.hist.length, net = [], lim = [], i;
        if (K < 1 || b.deg < 2) return null;
        var band = [];
        for (i = 1; i <= K; i++) { net.push([i, r.mean[i] > 0 ? r.mean[i] : null]); lim.push([i, MO.at(b.deg, i)]); band.push([i, r.min[i] > 0 ? r.min[i] : null, r.max[i] > 0 ? r.max[i] : null]); }
        var varies = band.some(function (x) { return x[1] != null && x[2] != null && x[2] - x[1] > 1e-9; });
        return { type: 'lines', title: TITLES.moore, caption: 'Vertices at each distance from a vertex, against the most a network of degree ' + b.deg + ' could have (Moore limit).', xlabel: 'distance k (hops)', ylabel: 'vertices at distance k', logy: true, xticks: net.map(function (p) { return p[0]; }), markers: true,
          series: [{ name: 'this network' + (varies ? ' (mean, range)' : ''), pts: net, band: varies ? band : null }, { name: 'Moore limit', pts: lim, color: 1 }], summary: 'Growth against the Moore limit.' };
      },
      reach: function (ctx) {
        var d = ctx.desc, b = bounds(ctx), r = d.reach, K = r.cumMean.length, pts = [], ideal = [], band = [], k, cum = 0, N = d.N;
        if (K < 2) return null;
        for (k = 0; k < K; k++) { pts.push([k, r.cumMean[k] / N]); cum += MO.at(Math.max(2, b.deg), k); ideal.push([k, Math.min(1, cum / N)]); band.push([k, r.cumMin[k] / N, r.cumMax[k] / N]); }
        var varies = band.some(function (x) { return x[2] - x[1] > 1e-9; });
        return { type: 'lines', title: TITLES.reach, caption: 'Share of the vertices within k hops of a vertex, against the ideal tree-like growth for degree ' + b.deg + '.', xlabel: 'distance k (hops)', ylabel: 'share of vertices within k hops', yfmt: C.pctTick, ymax: 1, ymin: 0, xticks: pts.map(function (p) { return p[0]; }), markers: true,
          series: [{ name: 'this network' + (varies ? ' (mean, range)' : ''), pts: pts, band: varies ? band : null }, { name: 'ideal', pts: ideal, color: 1 }], refs: [{ x: d.distance.mean, label: 'mean distance ' + d.distance.mean.toFixed(2), level: 'ref' }], summary: 'Reach within k hops.' };
      },
      'scale-d': function (ctx) { return scaleChart(ctx, 'diameter', 'mooreD', 'Diameter', 'diameter', 'Moore lower bound', TITLES['scale-d'], 'Diameter of the family as its size grows, against the lowest possible for the same degree.'); },
      'scale-avg': function (ctx) { return scaleChart(ctx, 'avg', 'mooreAvg', 'Mean distance', 'mean distance (hops)', 'ideal', TITLES['scale-avg'], 'Mean distance of the family as its size grows, against the lowest possible for the same degree.'); },
      'scale-cost': function (ctx) {
        var s = ctx.scale; if (!s || s.rows.length < 2) return null;
        var rows = s.rows, cur = rows.filter(function (r) { return r.current; })[0] || { N: ctx.desc.N };
        return { type: 'lines', title: TITLES['scale-cost'], caption: 'Cost (degree × diameter) of the family as its size grows, against the Moore bound.', xlabel: 'vertices', ylabel: 'degree × diameter', logx: true, xticks: xTicksFrom(rows, 'N', 6), markers: true,
          series: [{ name: 'degree × diameter', pts: rows.map(function (r) { return [r.N, r.cost]; }) }, { name: 'Moore bound', pts: rows.map(function (r) { return [r.N, r.deg * r.mooreD]; }), color: 1 }, { name: 'degree', pts: rows.map(function (r) { return [r.N, r.deg]; }), color: 2 }], refs: [{ x: cur.N, label: 'this network', level: 'ref' }], summary: 'Cost as the network grows.' };
      },
      kindload: function (ctx) {
        var k = ctx.kinds; if (!k || k.rows.filter(function (r) { return r.count; }).length < 2) return null;
        var rows = k.rows.filter(function (r) { return r.count; });
        return { type: 'bars', title: TITLES.kindload, caption: 'Mean load per link for each link type under uniform traffic.' + (k.even ? ' All types carry the same load.' : ''), cats: rows.map(function (r) { return r.name.replace(/ link$/, ''); }), catLabel: 'link type', xlabel: 'link type', ylabel: 'load per link (flits per cycle)', series: [{ name: 'mean load per link', values: rows.map(function (r) { return r.mean; }) }], note: k.even ? 'even' : '', summary: 'Traffic by link type.' };
      },
      'rank-v': function (ctx, o) {
        var c = ctx.crit; if (!c) return null;
        if (c.vertexUniform) return { message: 'Every vertex is equally critical: each lies on the same share of shortest paths (' + pct(ctx.desc.vertexLoad.mean) + '), so there are no hubs to attack.', title: TITLES['rank-v'] };
        var label = (o && o.label) || function (v) { return String(v); }, cl = loadClasses(ctx.desc.vertexLoad.values), tied = cl[0].count > c.vertices.length;
        var rows = tied ? cl.slice(0, 6).map(function (x, i) { return { label: x.count + (x.count === 1 ? ' vertex' : ' vertices'), value: x.value, second: i === 0 && c.vertices[0] && c.vertices[0].impact ? impactText(c.vertices[0].impact) : '' }; })
          : c.vertices.map(function (x) { return { label: label(x.v), value: x.load, second: x.impact ? impactText(x.impact) : '' }; });
        return { type: 'hbars', title: TITLES['rank-v'], caption: tied ? 'Groups of vertices with the same share of shortest paths (' + cl[0].count + ' vertices tie for the highest), and what the network loses if one of the busiest fails.' : 'Vertices on the largest share of shortest paths, and what the network loses if one of them fails.', head: tied ? 'vertices with the same load' : 'vertex', rowLabel: 'vertex', valueLabel: 'share of shortest paths', valueFmt: pct,
          rows: rows, second: { head: 'if one fails', fmt: function (s2) { return s2; } }, summary: 'Most critical vertices.' };
      },
      'rank-e': function (ctx, o) {
        var c = ctx.crit; if (!c) return null;
        if (c.linkUniform) return { message: 'Every link is equally critical: all carry the same load, ' + fmt(ctx.desc.linkLoad.mean) + ' flits per cycle under uniform traffic.', title: TITLES['rank-e'] };
        var label = (o && o.label) || function (v) { return String(v); }, mean = ctx.desc.linkLoad.mean || 1, cl = loadClasses(ctx.desc.linkLoad.values), tied = cl[0].count > c.links.length;
        var rows = tied ? cl.slice(0, 6).map(function (x, i) { return { label: x.count + (x.count === 1 ? ' link' : ' links'), value: x.value / mean, second: i === 0 && c.links[0] && c.links[0].impact ? impactText(c.links[0].impact) : '' }; })
          : c.links.map(function (x) { return { label: label(x.u) + '–' + label(x.w), value: x.load / mean, second: x.impact ? impactText(x.impact) : '' }; });
        return { type: 'hbars', title: TITLES['rank-e'], caption: tied ? 'Groups of links with the same load (' + cl[0].count + ' links tie for the highest), relative to the mean, and what the network loses if one of the busiest fails.' : 'Links with the highest load under uniform traffic, relative to the mean, and what the network loses if one of them fails.', head: tied ? 'links with the same load' : 'link', rowLabel: 'link', valueLabel: 'load / mean', valueFmt: function (v) { return v.toFixed(2) + '×'; },
          rows: rows, second: { head: 'if one fails', fmt: function (s2) { return s2; } }, summary: 'Most critical links.' };
      },
      loadcurve: function (ctx) {
        var c = ctx.crit, l = ctx.desc.linkLoad; if (!c || !c.curve.length) return null;
        if (l.uniform || l.ratio < 1.0001) return { message: 'Perfectly balanced: all ' + l.values.length + ' links carry the same load, so the busiest link is no busier than the average and limits throughput to ' + (isFinite(l.bound) ? l.bound.toFixed(2) : '–') + ' flits per node per cycle.', title: TITLES.loadcurve };
        var mean = l.mean || 1;
        return { type: 'lines', title: TITLES.loadcurve, caption: 'Link loads sorted from the busiest to the least busy, relative to the mean; the busiest link limits throughput to ' + (isFinite(l.bound) ? l.bound.toFixed(2) : '–') + ' flits per node per cycle.', xlabel: 'links, busiest first (share of all links)', ylabel: 'load relative to the mean', xfmt: C.pctTick, yfmt: function (v) { return C.tick(v) + '×'; }, ymin: 0,
          series: [{ name: 'load', pts: c.curve.map(function (p) { return [p.rank, p.load / mean]; }), area: true, marker: false }], refs: [{ y: 1, label: 'mean link', level: 'ref' }], note: l.ratio < 1.0001 ? 'perfectly balanced' : 'Gini ' + l.gini.toFixed(2) + ' · top 10% carry ' + pct(l.topShare), summary: 'Load by link rank.' };
      },
      'attack-share': function (ctx) { return attackChart(ctx, 'share', 'Share of the surviving vertices still in the main part', TITLES['attack-share'], C.pctTick, 1, 'Share of the surviving ' + 'vertices connected to the largest part as ' + 'elements fail.'); },
      'attack-reach': function (ctx) { return attackChart(ctx, 'reach', 'Pairs of surviving vertices that can still communicate', TITLES['attack-reach'], C.pctTick, 1, 'Share of surviving vertex pairs that can still reach each other as elements fail.'); },
      'attack-mean': function (ctx) { return attackChart(ctx, 'mean', 'Mean distance in the main part (hops)', TITLES['attack-mean'], C.tick, null, 'Mean distance inside the main part as elements fail (estimated from sampled sources).'); },
      pconn: function (ctx) {
        var m = ctx.mc; if (!m) return { message: ctx.faults && (ctx.faults.v || ctx.faults.e) ? 'This chart counts random faults on a network that starts fault-free, so it is not drawn while faults are marked. Clear the faults to see it.' : 'Not available for a network this small.' };
        var mode = m.mode === 'edge' ? 'link' : 'vertex', rows = m.rows, minDeg = ctx.desc.degree.min;
        return { type: 'lines', title: TITLES.pconn, caption: 'Probability that the network is still connected after f random ' + mode + ' faults (' + m.trials + ' trials per point).', xlabel: 'number of random ' + mode + ' faults', ylabel: 'probability', yfmt: C.pctTick, ymax: 1, ymin: 0, xticks: rows.map(function (r) { return r.f; }), markers: true,
          series: [{ name: 'still connected', pts: rows.map(function (r) { return [r.f, r.pConn]; }) }, { name: 'share in the main part', pts: rows.map(function (r) { return [r.f, r.frac]; }), color: 1 }], refs: minDeg > 0 && minDeg <= rows[rows.length - 1].f ? [{ x: minDeg, label: 'min degree ' + minDeg, level: 'warning' }] : [], summary: 'Probability of staying connected.' };
      }
    };
    function impactText(im) { return im.connected === false ? 'cuts off ' + pct(im.cut) + ' of pairs' : (im.dMean != null ? (im.dMean >= 0 ? '+' : '') + (im.dMean * 100).toFixed(1) + '% distance' : '–'); }
    function scaleChart(ctx, key, ideal, name, ylab, idealName, title, caption) {
      var s = ctx.scale; if (!s || s.rows.length < 2) return null;
      var rows = s.rows, cur = rows.filter(function (r) { return r.current; })[0];
      var net = rows.map(function (r) { return [r.N, r[key]]; }), lim = rows.map(function (r) { return [r.N, r[ideal]]; });
      return { type: 'lines', title: title, caption: caption, xlabel: 'vertices (' + (s.label || s.param) + ' = ' + rows[0].value + ' to ' + rows[rows.length - 1].value + ')', ylabel: ylab, logx: true, xticks: xTicksFrom(rows, 'N', 6), markers: true, ymin: 0,
        series: [{ name: name, pts: net }, { name: idealName, pts: lim, color: 1 }], refs: cur ? [{ x: cur.N, label: 'this network', level: 'ref' }] : [], summary: title + '.' };
    }
    function attackChart(ctx, key, ylabel, title, yfmt, ymax, caption) {
      var at = ctx.attack; if (!at) return null;
      var xs = at.checkpoints.map(function (k) { return k / at.total; }), names = ATK_NAME[at.element], series = [], refs = [], ymin = null;
      ['random', 'hubs', 'isolate'].forEach(function (s, idx) {
        var r = at.strategies[s]; if (!r) return;
        var a = key === 'share' ? r.share : key === 'reach' ? r.reach : r.mean, pts = xs.map(function (x, i) { return [x, a.mean[i]]; });
        series.push({ name: names[s], pts: pts, band: s === 'random' && r.runs > 1 ? xs.map(function (x, i) { return [x, a.lo[i], a.hi[i]]; }) : null, color: idx });
      });
      if (key === 'mean') { var lo = Infinity; series.forEach(function (s) { s.pts.forEach(function (p) { if (p[1] != null && p[1] < lo) lo = p[1]; }); }); ymin = isFinite(lo) ? Math.max(0, Math.floor(lo * 0.9 * 10) / 10) : 0; }
      var iso = at.strategies.isolate, rnd = at.strategies.random;
      if (key !== 'mean') {
        if (iso && iso.split.value >= 0) refs.push({ x: iso.split.value / at.total, label: 'cut-off adversary splits it: ' + Math.round(iso.split.value), level: 'critical', row: 0 });
        if (rnd && rnd.split.hit >= Math.ceil(rnd.split.of / 2)) refs.push({ x: rnd.split.value / at.total, label: 'random: about ' + Math.round(rnd.split.value), level: 'warning', row: 1 });
        if (key === 'share') refs.push({ y: 0.5, label: 'half cut off', level: 'warning' });
      }
      var el = at.element === 'link' ? 'links' : 'vertices';
      return { type: 'lines', title: title, caption: caption + ' ' + (at.pre && (at.pre.v || at.pre.e) ? 'Counted on top of the faults already marked. ' : '') + (at.exactSmall ? '' : 'Distances use ' + at.sources + ' sampled sources.'), xlabel: (at.pre && (at.pre.v || at.pre.e) ? 'further ' : '') + '% of ' + el + ' failed', ylabel: ylabel, xfmt: C.pctTick, yfmt: yfmt, ymax: ymax == null ? undefined : ymax, ymin: ymin == null ? 0 : ymin, series: series, refs: refs, markers: false, summary: title + '.' };
    }

    /* ------------------------------------------------------------ build charts from an analysis */
    function build(ids, ctx, themeName, o) {
      o = o || {};
      var th = typeof themeName === 'string' ? C.theme(themeName, o) : themeName, out = [];
      ids.forEach(function (id) {
        var fn = BUILD[id]; if (!fn) return;
        var spec = fn(ctx, o); if (!spec) return;
        if (spec.message) { out.push({ id: id, title: spec.title || TITLES[id], message: spec.message }); return; }
        var r = C.render(spec, th, { fs: o.fs, w: o.w, title: o.title, width: o.width, height: o.height, h: o.h });
        out.push({ id: id, title: spec.title, caption: spec.caption, svg: r.svg, csv: r.csv, table: r.table, meta: r.meta, w: r.w, h: r.h, spec: o.keepSpec ? spec : undefined });
      });
      return out;
    }
    /* one call: analysis then charts. `view` is describe, explain, critical, or a list of chart ids. */
    function run(g, o, progress) {
      o = o || {};
      var ids = Array.isArray(o.charts) ? o.charts : (VIEWS[o.view] || [].concat(VIEWS.describe, VIEWS.explain, VIEWS.critical)), views = [];
      ['describe', 'explain', 'critical'].forEach(function (v) { if (ids.some(function (id) { return VIEWS[v].indexOf(id) >= 0; })) views.push(v); });
      var ctx = analyse(g, { bv: o.bv, be: o.be, id: o.id, params: o.params, views: views, element: o.element, sources: o.sources, noScaling: o.noScaling, maxN: o.maxN, trials: o.trials, seed: o.seed }, progress);
      return { ctx: ctx, charts: build(ids, ctx, o.theme || 'print', o), reading: narrate(ctx, o), tiles: { describe: kpis(ctx, 'describe'), explain: kpis(ctx, 'explain'), critical: kpis(ctx, 'critical') } };
    }
    I.dashboard = { VIEWS: VIEWS, TITLES: TITLES, analyse: analyse, build: build, run: run, narrate: narrate, kpis: kpis, bounds: bounds, ids: [].concat(VIEWS.describe, VIEWS.explain, VIEWS.critical) };

    /* the same analysis as an engine job, so the page can run it in a worker */
    var base = Net.runJob;
    Net.runJob = function (name, args, progress) {
      if (name === 'ins.analyse') return analyse(Net.fromSpec(args.spec), args.opts, progress);
      return base(name, args, progress);
    };
  }
  if (typeof module === 'object' && module.exports) module.exports = install;
  else install(root.Net, root.Insight);
})(typeof self !== 'undefined' ? self : this);
