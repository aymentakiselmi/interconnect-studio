/* Interconnect Studio engine 1.0.0. No DOM access. Generated from the page build; do not edit. */
/* Interconnect Studio — network engine.
   Generators, layouts and graph algorithms. No DOM access: runs in Node and in the browser. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Net = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var MAXN = 5040;
  var bin = function (x, n) { var s = x.toString(2); while (s.length < n) s = '0' + s; return s; };
  var pop = function (x) { var c = 0; while (x) { c += x & 1; x >>>= 1; } return c; };
  var invGray = function (g) { var r = 0; while (g) { r ^= g; g >>>= 1; } return r; };
  var dimKinds = function (n) { var a = []; for (var i = 0; i < n; i++) a.push({ name: 'dimension ' + i }); return a; };
  var range = function (n) { var a = new Array(n); for (var i = 0; i < n; i++) a[i] = i; return a; };

  /* ------------------------------------------------------------------ graph container */
  function makeGraph(o) {
    var N = o.N, seen = new Map(), edges = [], mask = new Map(), asym = 0;
    for (var q = 0; q < o.edges.length; q++) {
      var e = o.edges[q], u = e[0], v = e[1];
      if (u === v) continue;
      var a = u < v ? u : v, b = u < v ? v : u, key = a * N + b;
      mask.set(key, (mask.get(key) || 0) | (u < v ? 1 : 2));
      if (!seen.has(key)) { seen.set(key, edges.length); edges.push([a, b, e[2] || 0, e[3] ? 1 : 0]); }
    }
    if (o.checkSym) mask.forEach(function (m) { if (m !== 3) asym++; });
    var adj = [], inc = [];
    for (var i = 0; i < N; i++) { adj.push([]); inc.push([]); }
    edges.forEach(function (ed, id) { adj[ed[0]].push(ed[1]); adj[ed[1]].push(ed[0]); inc[ed[0]].push(id); inc[ed[1]].push(id); });
    return {
      id: o.id || '', N: N, E: edges.length, edges: edges, adj: adj, inc: inc,
      labels: o.labels, kinds: o.kinds || [{ name: 'edge' }],
      bits: o.bits || 0, val: o.val || null, perm: o.perm || null, coords: o.coords || null,
      meta: o.meta || {}, asym: asym,
      edgeId: function (x, y) { var k = x < y ? x * N + y : y * N + x; return seen.has(k) ? seen.get(k) : -1; }
    };
  }

  /* n-bit vertex set, neighbour function returns [[v, kind], ...] */
  function bitGraph(n, nbrs, kinds) {
    var N = 1 << n, E = [], labels = [], val = [];
    for (var u = 0; u < N; u++) {
      labels.push(bin(u, n)); val.push(u);
      var l = nbrs(u);
      for (var j = 0; j < l.length; j++) E.push([u, l[j][0], l[j][1]]);
    }
    return makeGraph({ N: N, edges: E, labels: labels, kinds: kinds, bits: n, val: val, checkSym: true });
  }

  function permGraph(n, gens, kinds) {
    var list = [];
    (function rec(pre, rest) {
      if (!rest.length) { list.push(pre); return; }
      for (var i = 0; i < rest.length; i++) rec(pre.concat([rest[i]]), rest.filter(function (_, j) { return j !== i; }));
    })([], range(n).map(function (x) { return x + 1; }));
    var idx = new Map(); list.forEach(function (p, i) { idx.set(p.join(''), i); });
    var E = [];
    list.forEach(function (p, i) {
      gens(p).forEach(function (r) { E.push([i, idx.get(r[0].join('')), r[1]]); });
    });
    return makeGraph({ N: list.length, edges: E, labels: list.map(function (p) { return p.join(''); }), kinds: kinds, perm: list, meta: { permN: n }, checkSym: true });
  }

  /* ------------------------------------------------------------------ registry */
  var REG = {}, ORDER = [];
  function reg(d) { REG[d.id] = d; ORDER.push(d.id); }
  var GROUPS = ['Hypercube family', 'Cayley graphs', 'Meshes and tori', 'Bounded-degree networks', 'Trees and others'];
  var BITLAYOUTS = ['circular', 'cube', 'levels', 'concentric', 'force'];
  var pN = function (min, max, def, step) { return { k: 'n', label: 'n', min: min, max: max, def: def, step: step || 1 }; };

  reg({
    id: 'hypercube', group: GROUPS[0], name: 'Hypercube', ref: 'Qₙ',
    desc: 'Two vertices are adjacent when their labels differ in exactly one bit.',
    formula: { N: '2ⁿ', deg: 'n', diam: 'n' },
    params: [pN(1, 12, 4)], size: function (p) { return Math.pow(2, p.n); },
    title: function (p) { return { base: 'Q', sub: '' + p.n }; }, layouts: BITLAYOUTS,
    gen: function (p) {
      return bitGraph(p.n, function (u) { var r = []; for (var i = 0; i < p.n; i++) r.push([u ^ (1 << i), i]); return r; }, dimKinds(p.n));
    }
  });

  reg({
    id: 'folded', group: GROUPS[0], name: 'Folded hypercube', ref: 'El-Amawy and Latifi, 1991',
    desc: 'The hypercube plus an edge joining every vertex to its bitwise complement.',
    formula: { N: '2ⁿ', deg: 'n + 1', diam: '⌈n/2⌉' },
    params: [pN(2, 12, 4)], size: function (p) { return Math.pow(2, p.n); },
    title: function (p) { return { base: 'FQ', sub: '' + p.n }; }, layouts: BITLAYOUTS,
    gen: function (p) {
      var n = p.n, m = (1 << n) - 1;
      return bitGraph(n, function (u) { var r = []; for (var i = 0; i < n; i++) r.push([u ^ (1 << i), i]); r.push([u ^ m, n]); return r; },
        dimKinds(n).concat([{ name: 'complement edge' }]));
    }
  });

  reg({
    id: 'enhanced', group: GROUPS[0], name: 'Enhanced hypercube', ref: 'Tzeng and Wei, 1991',
    desc: 'The hypercube plus an edge from each vertex to the vertex with its k lowest bits complemented.',
    formula: { N: '2ⁿ', deg: 'n + 1', diam: '' },
    params: [pN(3, 12, 5), { k: 'k', label: 'k', min: 2, max: 12, def: 3, step: 1, le: 'n' }],
    size: function (p) { return Math.pow(2, p.n); },
    title: function (p) { return { base: 'Q', sub: p.n + ',' + Math.min(p.k, p.n) }; }, layouts: BITLAYOUTS,
    gen: function (p) {
      var n = p.n, k = Math.min(p.k, n), m = (1 << k) - 1;
      return bitGraph(n, function (u) { var r = []; for (var i = 0; i < n; i++) r.push([u ^ (1 << i), i]); r.push([u ^ m, n]); return r; },
        dimKinds(n).concat([{ name: 'enhancing edge' }]));
    }
  });

  /* Efe's crossed cube. Differing bit x; if x is odd bit x-1 is equal; every lower bit pair is pair-related (01 ~ 11). */
  function cqNeighbor(u, x) {
    var v = u ^ (1 << x), start = (x & 1) ? x - 2 : x - 1;
    for (var h = start; h >= 1; h -= 2) if ((u >> (h - 1)) & 1) v ^= (1 << h);
    return v;
  }
  reg({
    id: 'crossed', group: GROUPS[0], name: 'Crossed cube', ref: 'Efe, 1992',
    desc: 'Like the hypercube, but the two lowest bit pairs below the differing bit are cross-related (01 ↔ 11).',
    formula: { N: '2ⁿ', deg: 'n', diam: '⌈(n+1)/2⌉' },
    params: [pN(2, 12, 4)], size: function (p) { return Math.pow(2, p.n); },
    title: function (p) { return { base: 'CQ', sub: '' + p.n }; }, layouts: BITLAYOUTS,
    gen: function (p) {
      return bitGraph(p.n, function (u) { var r = []; for (var x = 0; x < p.n; x++) r.push([cqNeighbor(u, x), x]); return r; }, dimKinds(p.n));
    }
  });

  reg({
    id: 'mobius', group: GROUPS[0], name: 'Möbius cube', ref: 'Cull and Larson, 1995',
    desc: 'Dimension i complements bit i if bit i+1 is 0, and all bits i..0 if bit i+1 is 1 (virtual top bit = type).',
    formula: { N: '2ⁿ', deg: 'n', diam: '' },
    params: [pN(2, 12, 4), { k: 't', label: 'type', min: 0, max: 1, def: 0, step: 1 }],
    size: function (p) { return Math.pow(2, p.n); },
    title: function (p) { return { base: 'MQ', sub: '' + p.n, sup: '' + p.t }; }, layouts: BITLAYOUTS,
    gen: function (p) {
      var n = p.n;
      return bitGraph(n, function (u) {
        var r = [];
        for (var i = 0; i < n; i++) {
          var up = (i === n - 1) ? p.t : ((u >> (i + 1)) & 1);
          r.push([up ? (u ^ ((1 << (i + 1)) - 1)) : (u ^ (1 << i)), i]);
        }
        return r;
      }, dimKinds(n));
    }
  });

  /* Twisted cube (n odd). Dimension c = 2j-1 flips bits c and c+1 when P_{c-1}(u) = 0, where P_k = XOR of bits k..0. */
  reg({
    id: 'twisted', group: GROUPS[0], name: 'Twisted cube', ref: 'Hilbers et al., 1987',
    desc: 'Defined for odd n. An odd dimension c is diverted to flip bits c and c+1 whenever the parity of bits c-1..0 is 0.',
    formula: { N: '2ⁿ', deg: 'n', diam: '⌈(n+1)/2⌉' },
    params: [pN(3, 11, 5, 2)], size: function (p) { return Math.pow(2, p.n); },
    title: function (p) { return { base: 'TQ', sub: '' + p.n }; }, layouts: BITLAYOUTS,
    gen: function (p) {
      var n = p.n;
      return bitGraph(n, function (u) {
        var r = [];
        for (var c = 0; c < n; c++) {
          var v = u ^ (1 << c);
          if ((c & 1) && c + 1 < n) { if (pop(u & ((1 << c) - 1)) % 2 === 0) v ^= (1 << (c + 1)); }
          r.push([v, c]);
        }
        return r;
      }, dimKinds(n));
    }
  });

  reg({
    id: 'ltq', group: GROUPS[0], name: 'Locally twisted cube', ref: 'Yang, Evans and Megson, 2005',
    desc: 'Dimensions 0 and 1 are hypercube edges; dimension i ≥ 2 also flips bit i-1 when bit 0 is 1.',
    formula: { N: '2ⁿ', deg: 'n', diam: '' },
    params: [pN(2, 12, 4)], size: function (p) { return Math.pow(2, p.n); },
    title: function (p) { return { base: 'LTQ', sub: '' + p.n }; }, layouts: BITLAYOUTS,
    gen: function (p) {
      var n = p.n;
      return bitGraph(n, function (u) {
        var r = [];
        for (var i = 0; i < n; i++) { var v = u ^ (1 << i); if (i >= 2 && (u & 1)) v ^= (1 << (i - 1)); r.push([v, i]); }
        return r;
      }, dimKinds(n));
    }
  });

  reg({
    id: 'augmented', group: GROUPS[0], name: 'Augmented cube', ref: 'Choudum and Sunitha, 2002',
    desc: 'Each vertex is joined to the vertices obtained by complementing bit i, or bits i..0 for i ≥ 1.',
    formula: { N: '2ⁿ', deg: '2n − 1', diam: '' },
    params: [pN(2, 11, 4)], size: function (p) { return Math.pow(2, p.n); },
    title: function (p) { return { base: 'AQ', sub: '' + p.n }; }, layouts: BITLAYOUTS,
    gen: function (p) {
      var n = p.n;
      return bitGraph(n, function (u) {
        var r = [];
        for (var i = 0; i < n; i++) { r.push([u ^ (1 << i), i]); if (i >= 1) r.push([u ^ ((1 << (i + 1)) - 1), n - 1 + i]); }
        return r;
      }, dimKinds(n).concat(range(n - 1).map(function (i) { return { name: 'augmented ' + (i + 1) }; })));
    }
  });

  reg({
    id: 'fibonacci', group: GROUPS[0], name: 'Fibonacci cube', ref: 'Hsu, 1993',
    desc: 'The subgraph of the hypercube induced by the n-bit strings with no two consecutive 1s.',
    formula: { N: 'F(n+2)', deg: 'varies', diam: 'n' },
    params: [pN(2, 17, 6)], size: function (p) { var a = 1, b = 2; for (var i = 1; i < p.n; i++) { var t = a + b; a = b; b = t; } return p.n === 1 ? 2 : b; },
    title: function (p) { return { base: 'Γ', sub: '' + p.n }; }, layouts: BITLAYOUTS,
    gen: function (p) {
      var n = p.n, vs = [], idx = new Map();
      for (var v = 0; v < (1 << n); v++) if ((v & (v >> 1)) === 0) { idx.set(v, vs.length); vs.push(v); }
      var E = [];
      vs.forEach(function (v, i) { for (var d = 0; d < n; d++) { var w = v ^ (1 << d); if (idx.has(w)) E.push([i, idx.get(w), d]); } });
      return makeGraph({ N: vs.length, edges: E, labels: vs.map(function (v) { return bin(v, n); }), kinds: dimKinds(n), bits: n, val: vs });
    }
  });

  var fact = function (n) { var r = 1; for (var i = 2; i <= n; i++) r *= i; return r; };
  var PERMLAYOUTS = ['hier', 'circular', 'concentric', 'force'];

  reg({
    id: 'star', group: GROUPS[1], name: 'Star graph', ref: 'Akers and Krishnamurthy, 1989',
    desc: 'Vertices are permutations of 1..n; an edge swaps the first symbol with the i-th one.',
    formula: { N: 'n!', deg: 'n − 1', diam: '⌊3(n−1)/2⌋' },
    params: [pN(3, 7, 4)], size: function (p) { return fact(p.n); },
    title: function (p) { return { base: 'S', sub: '' + p.n }; }, layouts: PERMLAYOUTS,
    gen: function (p) {
      var n = p.n;
      return permGraph(n, function (a) {
        var r = []; for (var i = 1; i < n; i++) { var q = a.slice(); var t = q[0]; q[0] = q[i]; q[i] = t; r.push([q, i]); } return r;
      }, range(n - 1).map(function (i) { return { name: 'swap 1↔' + (i + 2) }; }));
    }
  });

  reg({
    id: 'pancake', group: GROUPS[1], name: 'Pancake graph', ref: 'Akers and Krishnamurthy, 1989',
    desc: 'Vertices are permutations of 1..n; an edge reverses a prefix of length 2..n.',
    formula: { N: 'n!', deg: 'n − 1', diam: '' },
    params: [pN(3, 7, 4)], size: function (p) { return fact(p.n); },
    title: function (p) { return { base: 'P', sub: '' + p.n }; }, layouts: PERMLAYOUTS,
    gen: function (p) {
      var n = p.n;
      return permGraph(n, function (a) {
        var r = []; for (var L = 2; L <= n; L++) r.push([a.slice(0, L).reverse().concat(a.slice(L)), L - 2]); return r;
      }, range(n - 1).map(function (i) { return { name: 'flip ' + (i + 2) }; }));
    }
  });

  reg({
    id: 'bubble', group: GROUPS[1], name: 'Bubble-sort graph', ref: 'Akers and Krishnamurthy, 1989',
    desc: 'Vertices are permutations of 1..n; an edge swaps two adjacent symbols.',
    formula: { N: 'n!', deg: 'n − 1', diam: 'n(n−1)/2' },
    params: [pN(3, 7, 4)], size: function (p) { return fact(p.n); },
    title: function (p) { return { base: 'B', sub: '' + p.n }; }, layouts: PERMLAYOUTS,
    gen: function (p) {
      var n = p.n;
      return permGraph(n, function (a) {
        var r = []; for (var i = 0; i < n - 1; i++) { var q = a.slice(); var t = q[i]; q[i] = q[i + 1]; q[i + 1] = t; r.push([q, i]); } return r;
      }, range(n - 1).map(function (i) { return { name: 'swap ' + (i + 1) + '↔' + (i + 2) }; }));
    }
  });

  function kary(p, wrap) {
    var k = p.k, n = p.n, N = Math.pow(k, n), E = [], coords = [], labels = [];
    for (var u = 0; u < N; u++) {
      var c = [], t = u; for (var d = 0; d < n; d++) { c.push(t % k); t = Math.floor(t / k); }
      coords.push(c); labels.push(c.slice().reverse().join(''));
    }
    for (var u2 = 0; u2 < N; u2++) {
      var c2 = coords[u2];
      for (var d2 = 0; d2 < n; d2++) {
        var step = Math.pow(k, d2);
        if (c2[d2] + 1 < k) E.push([u2, u2 + step, d2, 0]);
        else if (wrap && k > 2) E.push([u2, u2 - (k - 1) * step, d2, 1]);
      }
    }
    return makeGraph({ N: N, edges: E, labels: labels, kinds: dimKinds(n), coords: coords, meta: { k: k, n: n, wrap: !!wrap } });
  }
  var KP = [{ k: 'k', label: 'k', min: 2, max: 64, def: 4, step: 1 }, { k: 'n', label: 'n', min: 1, max: 6, def: 2, step: 1 }];
  reg({
    id: 'torus', group: GROUPS[2], name: 'Torus (k-ary n-cube)', ref: 'Dally, 1990',
    desc: 'kⁿ vertices addressed by n digits in 0..k-1; neighbours differ by ±1 (mod k) in one digit.',
    formula: { N: 'kⁿ', deg: '2n', diam: 'n⌊k/2⌋' },
    params: KP, size: function (p) { return Math.pow(p.k, p.n); },
    title: function (p) { return { base: 'Q', sub: '' + p.n, sup: '' + p.k }; }, layouts: ['grid', 'circular', 'concentric', 'force'],
    gen: function (p) { return kary(p, true); }
  });
  reg({
    id: 'mesh', group: GROUPS[2], name: 'Mesh', ref: 'k × k × … grid',
    desc: 'The k-ary n-cube without wrap-around links.',
    formula: { N: 'kⁿ', deg: '≤ 2n', diam: 'n(k−1)' },
    params: KP, size: function (p) { return Math.pow(p.k, p.n); },
    title: function (p) { return { base: 'M', sub: '' + p.n, sup: '' + p.k }; }, layouts: ['grid', 'circular', 'concentric', 'force'],
    gen: function (p) { return kary(p, false); }
  });

  reg({
    id: 'ccc', group: GROUPS[3], name: 'Cube-connected cycles', ref: 'Preparata and Vuillemin, 1981',
    desc: 'Each hypercube vertex is replaced by an n-cycle; vertex (x, i) also links to (x ⊕ 2ⁱ, i).',
    formula: { N: 'n·2ⁿ', deg: '3', diam: '2n + ⌊n/2⌋ − 2' },
    params: [pN(3, 9, 3)], size: function (p) { return p.n * Math.pow(2, p.n); },
    title: function (p) { return { base: 'CCC', sub: '' + p.n }; }, layouts: ['ccc', 'circular', 'concentric', 'force'],
    gen: function (p) {
      var n = p.n, C = 1 << n, E = [], labels = [];
      for (var x = 0; x < C; x++) for (var i = 0; i < n; i++) {
        var id = x * n + i; labels.push(bin(x, n) + ',' + i);
        E.push([id, x * n + (i + 1) % n, 0]); E.push([id, (x ^ (1 << i)) * n + i, 1]);
      }
      return makeGraph({ N: n * C, edges: E, labels: labels, kinds: [{ name: 'cycle edge' }, { name: 'cube edge' }], meta: { n: n } });
    }
  });

  function butterfly(n, wrapped) {
    var W = 1 << n, L = wrapped ? n : n + 1, E = [], labels = [];
    for (var i = 0; i < L; i++) for (var w = 0; w < W; w++) {
      labels.push(bin(w, n) + ',' + i);
      if (i < n) {
        var j = (i + 1) % n === i + 1 || !wrapped ? i + 1 : 0, wrap = wrapped && i === n - 1 ? 1 : 0;
        if (wrapped) j = (i + 1) % n;
        E.push([i * W + w, j * W + w, 0, wrap]); E.push([i * W + w, j * W + (w ^ (1 << i)), 1, wrap]);
      }
    }
    return makeGraph({ N: L * W, edges: E, labels: labels, kinds: [{ name: 'straight edge' }, { name: 'cross edge' }], meta: { n: n, wrapped: wrapped } });
  }
  reg({
    id: 'butterfly', group: GROUPS[3], name: 'Butterfly', ref: 'FFT network',
    desc: 'n+1 levels of 2ⁿ vertices; (w, i) joins (w, i+1) straight and (w ⊕ 2ⁱ, i+1) crosswise.',
    formula: { N: '(n+1)·2ⁿ', deg: '2 – 4', diam: '2n' },
    params: [pN(1, 8, 3)], size: function (p) { return (p.n + 1) * Math.pow(2, p.n); },
    title: function (p) { return { base: 'BF', sub: '' + p.n }; }, layouts: ['butterfly', 'circular', 'concentric', 'force'],
    gen: function (p) { return butterfly(p.n, false); }
  });
  reg({
    id: 'wbutterfly', group: GROUPS[3], name: 'Wrapped butterfly', ref: 'Leighton, 1992',
    desc: 'The butterfly with its first and last levels identified; 4-regular.',
    formula: { N: 'n·2ⁿ', deg: '4', diam: '⌊3n/2⌋' },
    params: [pN(3, 9, 3)], size: function (p) { return p.n * Math.pow(2, p.n); },
    title: function (p) { return { base: 'WBF', sub: '' + p.n }; }, layouts: ['butterfly', 'wbutterfly', 'circular', 'concentric', 'force'],
    gen: function (p) { return butterfly(p.n, true); }
  });

  reg({
    id: 'debruijn', group: GROUPS[3], name: 'de Bruijn graph', ref: 'de Bruijn, 1946 (undirected)',
    desc: 'Vertex u is joined to (2u + b) mod 2ⁿ for b ∈ {0, 1}; loops removed.',
    formula: { N: '2ⁿ', deg: '≤ 4', diam: 'n' },
    params: [pN(2, 12, 4)], size: function (p) { return Math.pow(2, p.n); },
    title: function (p) { return { base: 'DB', sub: '' + p.n }; }, layouts: BITLAYOUTS,
    gen: function (p) {
      var n = p.n, N = 1 << n, m = N - 1, E = [], labels = [], val = [];
      for (var u = 0; u < N; u++) { labels.push(bin(u, n)); val.push(u); for (var b = 0; b < 2; b++) E.push([u, ((u << 1) & m) | b, b]); }
      return makeGraph({ N: N, edges: E, labels: labels, kinds: [{ name: 'shift in 0' }, { name: 'shift in 1' }], bits: n, val: val });
    }
  });
  reg({
    id: 'shuffle', group: GROUPS[3], name: 'Shuffle-exchange', ref: 'Stone, 1971',
    desc: 'Exchange edges flip bit 0; shuffle edges rotate the label one position left.',
    formula: { N: '2ⁿ', deg: '≤ 3', diam: '2n − 1' },
    params: [pN(2, 12, 4)], size: function (p) { return Math.pow(2, p.n); },
    title: function (p) { return { base: 'SE', sub: '' + p.n }; }, layouts: BITLAYOUTS,
    gen: function (p) {
      var n = p.n, N = 1 << n, m = N - 1, E = [], labels = [], val = [];
      for (var u = 0; u < N; u++) { labels.push(bin(u, n)); val.push(u); E.push([u, u ^ 1, 0]); E.push([u, ((u << 1) & m) | (u >> (n - 1)), 1]); }
      return makeGraph({ N: N, edges: E, labels: labels, kinds: [{ name: 'exchange' }, { name: 'shuffle' }], bits: n, val: val });
    }
  });

  reg({
    id: 'bintree', group: GROUPS[4], name: 'Complete binary tree', ref: 'depth h',
    desc: 'Vertices are numbered level by level from 1; vertex i has children 2i and 2i+1.',
    formula: { N: '2ʰ⁺¹ − 1', deg: '≤ 3', diam: '2h' },
    params: [{ k: 'h', label: 'h', min: 1, max: 11, def: 3, step: 1 }], size: function (p) { return Math.pow(2, p.h + 1) - 1; },
    title: function (p) { return { base: 'T', sub: '' + p.h }; }, layouts: ['tree', 'circular', 'concentric', 'force'],
    gen: function (p) {
      var N = Math.pow(2, p.h + 1) - 1, E = [], labels = [];
      for (var i = 0; i < N; i++) { labels.push('' + (i + 1)); if (2 * i + 1 < N) E.push([i, 2 * i + 1, 0]); if (2 * i + 2 < N) E.push([i, 2 * i + 2, 1]); }
      return makeGraph({ N: N, edges: E, labels: labels, kinds: [{ name: 'left child' }, { name: 'right child' }], meta: { h: p.h } });
    }
  });
  reg({
    id: 'gpetersen', group: GROUPS[4], name: 'Generalized Petersen', ref: 'GP(n, k); GP(5, 2) is the Petersen graph',
    desc: 'An outer n-cycle, an inner star polygon {n/k}, and n spokes.',
    formula: { N: '2n', deg: '3', diam: '' },
    params: [{ k: 'n', label: 'n', min: 3, max: 128, def: 5, step: 1 }, { k: 'k', label: 'k', min: 1, max: 63, def: 2, step: 1, half: 'n' }],
    size: function (p) { return 2 * p.n; },
    title: function (p) { return { base: 'GP', text: '(' + p.n + ', ' + Math.min(p.k, Math.floor((p.n - 1) / 2)) + ')' }; }, layouts: ['petersen', 'circular', 'concentric', 'force'],
    gen: function (p) {
      var n = p.n, k = Math.max(1, Math.min(p.k, Math.floor((n - 1) / 2))), E = [], labels = [];
      for (var i = 0; i < n; i++) { labels.push('u' + i); }
      for (var j = 0; j < n; j++) labels.push('v' + j);
      for (var a = 0; a < n; a++) { E.push([a, (a + 1) % n, 0]); E.push([a, n + a, 1]); E.push([n + a, n + (a + k) % n, 2]); }
      return makeGraph({ N: 2 * n, edges: E, labels: labels, kinds: [{ name: 'outer cycle' }, { name: 'spoke' }, { name: 'inner polygon' }], meta: { n: n, k: k } });
    }
  });
  reg({
    id: 'ring', group: GROUPS[4], name: 'Ring', ref: 'Cₙ',
    desc: 'A cycle on n vertices.', formula: { N: 'n', deg: '2', diam: '⌊n/2⌋' },
    params: [{ k: 'n', label: 'n', min: 3, max: 512, def: 8, step: 1 }], size: function (p) { return p.n; },
    title: function (p) { return { base: 'C', sub: '' + p.n }; }, layouts: ['circular', 'concentric', 'force'],
    gen: function (p) {
      var E = [], labels = []; for (var i = 0; i < p.n; i++) { labels.push('' + i); E.push([i, (i + 1) % p.n, 0]); }
      return makeGraph({ N: p.n, edges: E, labels: labels });
    }
  });
  reg({
    id: 'complete', group: GROUPS[4], name: 'Complete graph', ref: 'Kₙ',
    desc: 'Every pair of the n vertices is adjacent.', formula: { N: 'n', deg: 'n − 1', diam: '1' },
    params: [{ k: 'n', label: 'n', min: 2, max: 48, def: 6, step: 1 }], size: function (p) { return p.n; },
    title: function (p) { return { base: 'K', sub: '' + p.n }; }, layouts: ['circular', 'concentric', 'force'],
    gen: function (p) {
      var E = [], labels = []; for (var i = 0; i < p.n; i++) { labels.push('' + i); for (var j = i + 1; j < p.n; j++) E.push([i, j, 0]); }
      return makeGraph({ N: p.n, edges: E, labels: labels });
    }
  });

  function defaults(id) { var o = {}; REG[id].params.forEach(function (q) { o[q.k] = q.def; }); return o; }
  function normalize(id, p) {
    var d = REG[id], o = {};
    d.params.forEach(function (q) {
      var v = p && p[q.k] != null ? +p[q.k] : q.def;
      v = Math.max(q.min, Math.min(q.max, v));
      if (q.parity === 'even') { if (v % 2 !== 0) v = Math.min(q.max, v + 1); }
      else if ((q.parity === 'odd' || (q.step === 2 && !q.parity)) && v % 2 === 0) v = Math.min(q.max, v + 1);
      o[q.k] = v;
    });
    var guard = 0;
    while (d.size(o) > MAXN && guard++ < 50) {
      var q0 = d.params[d.shrink || 0]; if (o[q0.k] > q0.min) o[q0.k] -= q0.step; else break;
    }
    return o;
  }
  function build(id, p) {
    var d = REG[id], pp = normalize(id, p), g = d.gen(pp);
    g.id = id; g.params = pp; g.def = d;
    return g;
  }

  /* ------------------------------------------------------------------ algorithms */
  function bfs(g, s, bv, be) {
    var N = g.N, dist = new Int32Array(N).fill(-1), prev = new Int32Array(N).fill(-1), q = new Int32Array(N), h = 0, t = 0;
    if (bv && bv[s]) return { dist: dist, prev: prev };
    dist[s] = 0; q[t++] = s;
    while (h < t) {
      var u = q[h++], a = g.adj[u], ie = g.inc[u];
      for (var i = 0; i < a.length; i++) {
        var v = a[i];
        if (dist[v] >= 0 || (bv && bv[v]) || (be && be[ie[i]])) continue;
        dist[v] = dist[u] + 1; prev[v] = u; q[t++] = v;
      }
    }
    return { dist: dist, prev: prev };
  }

  /* compressed adjacency, cached on the graph; a fault mask gives a filtered copy */
  function csrOf(g, bv, be) {
    var N = g.N, off, nb, i, j, k, x, a, ie;
    if (!bv && !be && g._csr) return g._csr;
    off = new Int32Array(N + 1); var tot = 0;
    for (i = 0; i < N; i++) {
      off[i] = tot;
      if (bv && bv[i]) continue;
      a = g.adj[i]; ie = g.inc[i];
      for (j = 0; j < a.length; j++) if (!(bv && bv[a[j]]) && !(be && be[ie[j]])) tot++;
    }
    off[N] = tot; nb = new Int32Array(tot); k = 0;
    for (i = 0; i < N; i++) {
      if (bv && bv[i]) continue;
      a = g.adj[i]; ie = g.inc[i];
      for (j = 0; j < a.length; j++) if (!(bv && bv[a[j]]) && !(be && be[ie[j]])) nb[k++] = a[j];
    }
    var c = { off: off, nb: nb };
    if (!bv && !be) g._csr = c;
    return c;
  }
  function metrics(g, bv, be) {
    var N = g.N, act = [], i;
    for (i = 0; i < N; i++) if (!(bv && bv[i])) act.push(i);
    var C = csrOf(g, bv, be), off = C.off, nb = C.nb, E = 0, minD = Infinity, maxD = 0;
    for (i = 0; i < act.length; i++) {
      var d = off[act[i] + 1] - off[act[i]];
      E += d; if (d < minD) minD = d; if (d > maxD) maxD = d;
    }
    E /= 2;
    var comp = new Int32Array(N).fill(-1), comps = 0, largest = 0;
    var diam = 0, sum = 0, pairs = 0, girth = Infinity, bip = true, dd = new Int32Array(N), pv = new Int32Array(N), q = new Int32Array(N);
    for (i = 0; i < act.length; i++) {
      var s = act[i];
      dd.fill(-1); var h = 0, t = 0; dd[s] = 0; pv[s] = -1; q[t++] = s;
      while (h < t) {
        var x = q[h++], dx = dd[x], px = pv[x], kEnd = off[x + 1];
        for (var k = off[x]; k < kEnd; k++) {
          var y = nb[k], dy = dd[y];
          if (dy < 0) { dd[y] = dx + 1; pv[y] = x; q[t++] = y; sum += dx + 1; }
          else if (y !== px) {
            var cyc = dx + dy + 1; if (cyc < girth) girth = cyc;
            if (dy === dx) bip = false;
          }
        }
      }
      if (comp[s] < 0) { for (var m = 0; m < t; m++) comp[q[m]] = comps; comps++; if (t > largest) largest = t; }
      if (t > 1 && dd[q[t - 1]] > diam) diam = dd[q[t - 1]];
      pairs += t - 1;
    }
    return {
      N: act.length, E: E, minDeg: act.length ? minD : 0, maxDeg: maxD, regular: minD === maxD,
      comps: comps, connected: comps <= 1, largest: largest, diameter: comps <= 1 ? diam : Infinity, diamComp: diam,
      avg: pairs ? sum / pairs : 0, girth: girth === Infinity ? null : girth, bipartite: bip
    };
  }

  function shortestPath(g, s, t, bv, be) {
    var r = bfs(g, s, bv, be);
    if (r.dist[t] < 0) return null;
    var p = [t]; while (p[p.length - 1] !== s) p.push(r.prev[p[p.length - 1]]);
    return p.reverse();
  }

  /* Node-disjoint s-t paths of minimum total length: min-cost max-flow on the vertex-split network. */
  function disjointPaths(g, s, t, bv, be) {
    if (s === t || (bv && (bv[s] || bv[t]))) return [];
    var N = g.N, V = 2 * N, M = (N + 2 * g.E) * 2 + 8;
    var head = new Int32Array(V).fill(-1), nxt = new Int32Array(M), to = new Int32Array(M), cap = new Int32Array(M), cost = new Int32Array(M), ec = 0;
    function add(u, v, c, w) {
      to[ec] = v; cap[ec] = c; cost[ec] = w; nxt[ec] = head[u]; head[u] = ec++;
      to[ec] = u; cap[ec] = 0; cost[ec] = -w; nxt[ec] = head[v]; head[v] = ec++;
    }
    for (var v = 0; v < N; v++) if (!(bv && bv[v]) && v !== s && v !== t) add(2 * v, 2 * v + 1, 1, 0);
    for (var e = 0; e < g.E; e++) {
      if (be && be[e]) continue;
      var a = g.edges[e][0], b = g.edges[e][1];
      if ((bv && (bv[a] || bv[b]))) continue;
      add(2 * a + 1, 2 * b, 1, 1); add(2 * b + 1, 2 * a, 1, 1);
    }
    var S = 2 * s + 1, T = 2 * t, flow = 0;
    var dist = new Int32Array(V), inq = new Uint8Array(V), pe = new Int32Array(V), queue = new Int32Array(V + 1);
    for (;;) {
      dist.fill(1e9); inq.fill(0); pe.fill(-1);
      var qh = 0, qt = 0; dist[S] = 0; queue[qt++] = S; inq[S] = 1;
      while (qh !== qt) {
        var u = queue[qh]; qh = (qh + 1) % (V + 1); inq[u] = 0;
        for (var ed = head[u]; ed >= 0; ed = nxt[ed]) {
          if (cap[ed] > 0 && dist[u] + cost[ed] < dist[to[ed]]) {
            dist[to[ed]] = dist[u] + cost[ed]; pe[to[ed]] = ed;
            if (!inq[to[ed]]) { inq[to[ed]] = 1; queue[qt] = to[ed]; qt = (qt + 1) % (V + 1); }
          }
        }
      }
      if (dist[T] >= 1e9) break;
      for (var x = T; x !== S; x = to[pe[x] ^ 1]) { cap[pe[x]] -= 1; cap[pe[x] ^ 1] += 1; }
      flow++;
    }
    var paths = [];
    for (var f = head[S]; f >= 0; f = nxt[f]) {
      if ((f & 1) || cap[f] !== 0) continue;
      var path = [s], cur = to[f];
      for (var guard = 0; guard < N + 2; guard++) {
        var vtx = cur >> 1; path.push(vtx);
        if (vtx === t) break;
        var nxtNode = -1;
        for (var h2 = head[2 * vtx + 1]; h2 >= 0; h2 = nxt[h2]) if (!(h2 & 1) && cap[h2] === 0 && to[h2] !== 2 * vtx) { nxtNode = to[h2]; break; }
        if (nxtNode < 0) break;
        cur = nxtNode;
      }
      if (path[path.length - 1] === t) paths.push(path);
    }
    paths.sort(function (p, q2) { return p.length - q2.length; });
    return paths;
  }

  /* Backtracking Hamiltonian cycle with Warnsdorff ordering and local degree pruning; bounded by time.
     o = { bv: banned vertices, be: banned edges, ms: time budget, rand: random tie-breaking function }.
     Returns { status: 'found', cycle } | { status: 'none' } (proved, within the allowed subgraph) | { status: 'timeout' }. */
  function nowMs() { return typeof performance !== 'undefined' ? performance.now() : Date.now(); }
  function hamCycle(g, o) {
    o = o || {};
    var bv = o.bv, be = o.be, N = g.N, rand = o.rand, act = [], i, j;
    for (i = 0; i < N; i++) if (!(bv && bv[i])) act.push(i);
    var M = act.length; if (M < 3) return { status: 'none' };
    var nb = new Array(N), A = new Uint8Array(N * N), cnt = new Int32Array(N), tk = new Float64Array(N);
    for (var q0 = 0; q0 < M; q0++) {
      i = act[q0];
      var l = [], a0 = g.adj[i], ie0 = g.inc[i];
      for (j = 0; j < a0.length; j++) {
        var w0 = a0[j];
        if ((bv && bv[w0]) || (be && be[ie0[j]])) continue;
        l.push(w0); A[i * N + w0] = 1;
      }
      if (l.length < 2) return { status: 'none' };
      nb[i] = l; cnt[i] = l.length; tk[i] = rand ? rand() : i;
    }
    var start = act[0];
    for (i = 0; i < M; i++) if (cnt[act[i]] < cnt[start] || (cnt[act[i]] === cnt[start] && tk[act[i]] < tk[start])) start = act[i];
    var vis = new Uint8Array(N), path = [start];
    vis[start] = 1; nb[start].forEach(function (w) { cnt[w]--; });
    var t0 = nowMs(), limit = o.ms || 1500, steps = 0, aborted = false;
    function rec(head) {
      if (path.length === M) return A[head * N + start] === 1;
      var cand = [], ad = nb[head];
      for (var q = 0; q < ad.length; q++) if (!vis[ad[q]]) cand.push(ad[q]);
      cand.sort(function (a, b) { return cnt[a] - cnt[b] || tk[a] - tk[b]; });
      for (var k = 0; k < cand.length; k++) {
        if ((++steps & 255) === 0 && nowMs() - t0 > limit) { aborted = true; return false; }
        var c = cand[k];
        vis[c] = 1; path.push(c);
        var an = nb[c], z;
        for (z = 0; z < an.length; z++) cnt[an[z]]--;
        var ok = true;
        for (z = 0; z < an.length && ok; z++) {
          var y = an[z]; if (vis[y]) continue;
          if (cnt[y] + 1 + A[y * N + start] < 2) ok = false;
        }
        for (z = 0; z < ad.length && ok; z++) {
          var y2 = ad[z]; if (vis[y2]) continue;
          if (cnt[y2] + A[y2 * N + c] + A[y2 * N + start] < 2) ok = false;
        }
        if (ok && rec(c)) return true;
        for (z = 0; z < an.length; z++) cnt[an[z]]++;
        vis[c] = 0; path.pop();
        if (aborted) return false;
      }
      return false;
    }
    var found = rec(start);
    if (found) return { status: 'found', cycle: path.slice() };
    return { status: aborted ? 'timeout' : 'none' };
  }

  /* ------------------------------------------------------------------ layouts */
  function cubePos(n) {
    var N = 1 << n, out = new Array(N), d = [[1, 0], [0, 1], [0.62, 0.46]], W = 1.62, H = 1.46, gap = 0.8, i, v;
    var cx = (d[0][0] + d[1][0] + d[2][0]) / 2, cy = (d[0][1] + d[1][1] + d[2][1]) / 2;
    var trans = []; // translations for dims >= 4
    for (i = 4; i < n; i++) {
      if (i % 2 === 0) { trans[i] = [W + gap, 0]; W = 2 * W + gap; } else { trans[i] = [0, H + gap]; H = 2 * H + gap; }
    }
    for (v = 0; v < N; v++) {
      var x = 0, y = 0;
      for (i = 0; i < Math.min(n, 3); i++) if ((v >> i) & 1) { x += d[i][0]; y += d[i][1]; }
      if (n >= 4 && ((v >> 3) & 1)) { x = cx + (x - cx) * 0.5; y = cy + (y - cy) * 0.5; }
      for (i = 4; i < n; i++) if ((v >> i) & 1) { x += trans[i][0]; y += trans[i][1]; }
      out[v] = [x, y];
    }
    return out;
  }

  function layoutCircular(g, o) {
    o = o || {}; var N = g.N, slot = new Array(N), i;
    if (o.order === 'ham' && o.ham && o.ham.length === N) { o.ham.forEach(function (v, k) { slot[v] = k; }); }
    else if (o.order === 'gray' && g.bits) {
      var idx = range(N).sort(function (a, b) { return invGray(g.val[a]) - invGray(g.val[b]); });
      idx.forEach(function (v, k) { slot[v] = k; });
    } else for (i = 0; i < N; i++) slot[i] = i;
    var pos = new Array(N), R = 1;
    for (i = 0; i < N; i++) { var a = -Math.PI / 2 + 2 * Math.PI * slot[i] / N; pos[i] = [R * Math.cos(a), R * Math.sin(a)]; }
    return { pos: pos, radial: true, center: [0, 0], labelDir: 'out' };
  }

  function layoutCube(g) {
    var cp = cubePos(g.bits), pos = [];
    for (var i = 0; i < g.N; i++) pos.push([cp[g.val[i]][0], -cp[g.val[i]][1]]);
    return { pos: pos, radial: false, labelDir: 'out' };
  }

  function layoutLevels(g) {
    var lv = {}, pos = new Array(g.N), maxc = 0, i;
    for (i = 0; i < g.N; i++) { var w = pop(g.val[i]); (lv[w] = lv[w] || []).push(i); }
    Object.keys(lv).forEach(function (w) {
      var l = lv[w]; if (l.length > maxc) maxc = l.length;
      l.forEach(function (v, k) { pos[v] = [+w * 1.7, (k - (l.length - 1) / 2) * 1]; });
    });
    return { pos: pos, radial: false, labelDir: [0, -1] };
  }

  function layoutConcentric(g, o) {
    o = o || {};
    var N = g.N, root = Math.min(o.root || 0, N - 1), r = bfs(g, root), dist = r.dist, maxd = 0, i;
    for (i = 0; i < N; i++) if (dist[i] > maxd) maxd = dist[i];
    var shells = [];
    for (i = 0; i < N; i++) { var d = dist[i] < 0 ? maxd + 1 : dist[i]; (shells[d] = shells[d] || []).push(i); }
    var ang = new Float64Array(N), pos = new Array(N), prevR = 0;
    for (var s = 0; s < shells.length; s++) {
      var S = shells[s]; if (!S) continue;
      if (s === 0) { pos[S[0]] = [0, 0]; continue; }
      var keyed = S.map(function (v) {
        var sx = 0, sy = 0, c = 0, a = g.adj[v];
        for (var j = 0; j < a.length; j++) if (dist[a[j]] === s - 1) { sx += Math.cos(ang[a[j]]); sy += Math.sin(ang[a[j]]); c++; }
        var th = c ? Math.atan2(sy, sx) : 0; if (th < 0) th += 2 * Math.PI;
        return [v, th];
      });
      keyed.sort(function (a, b) { return a[1] - b[1] || a[0] - b[0]; });
      var m = keyed.length, R = Math.max(prevR + 1.5, m * 1.15 / (2 * Math.PI));
      keyed.forEach(function (kv, k) {
        var a = -Math.PI / 2 + 2 * Math.PI * k / m; ang[kv[0]] = a; pos[kv[0]] = [R * Math.cos(a), R * Math.sin(a)];
      });
      prevR = R;
    }
    return { pos: pos, radial: true, center: [0, 0], labelDir: 'out' };
  }

  function layoutForce(g, o) {
    var N = g.N, init = layoutConcentric(g, o).pos, x = new Float64Array(N), y = new Float64Array(N), i, j;
    var seed = 20240607, rnd = function () { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
    for (i = 0; i < N; i++) { x[i] = init[i][0] + (rnd() - 0.5) * 0.2; y[i] = init[i][1] + (rnd() - 0.5) * 0.2; }
    var iters = N <= 200 ? 320 : N <= 500 ? 200 : N <= 800 ? 120 : 80, t = Math.sqrt(N) * 0.1 + 0.5, dx = new Float64Array(N), dy = new Float64Array(N);
    for (var it = 0; it < iters; it++) {
      dx.fill(0); dy.fill(0);
      for (i = 0; i < N; i++) for (j = i + 1; j < N; j++) {
        var ex = x[i] - x[j], ey = y[i] - y[j], d2 = ex * ex + ey * ey + 1e-4, f = 1 / d2;
        dx[i] += ex * f; dy[i] += ey * f; dx[j] -= ex * f; dy[j] -= ey * f;
      }
      for (var e = 0; e < g.E; e++) {
        var a = g.edges[e][0], b = g.edges[e][1], fx = x[a] - x[b], fy = y[a] - y[b], dd = Math.sqrt(fx * fx + fy * fy) + 1e-6;
        dx[a] -= fx * dd; dy[a] -= fy * dd; dx[b] += fx * dd; dy[b] += fy * dd;
      }
      for (i = 0; i < N; i++) {
        var len = Math.sqrt(dx[i] * dx[i] + dy[i] * dy[i]) + 1e-9, s = Math.min(len, t) / len;
        x[i] += dx[i] * s; y[i] += dy[i] * s;
      }
      t *= 0.985;
    }
    var pos = new Array(N); for (i = 0; i < N; i++) pos[i] = [x[i], y[i]];
    return { pos: pos, radial: false, labelDir: 'out' };
  }

  function bendToward(pu, pv, D, peak) {
    var dx = pv[0] - pu[0], dy = pv[1] - pu[1], L = Math.sqrt(dx * dx + dy * dy) || 1;
    var px = -dy / L, py = dx / L, sgn = (px * D[0] + py * D[1]) >= 0 ? 1 : -1;
    return sgn * 2 * peak / L;
  }

  function layoutGrid(g) {
    var k = g.meta.k, n = g.meta.n, N = g.N, pos = new Array(N), i, off = [0.4, 0.33];
    if (n >= 3) {
      var best = -1;
      for (var a = 0.2; a <= 0.8; a += 0.05) for (var b = 0.2; b <= 0.8; b += 0.05) {
        var md = 1e9;
        for (var z1 = 0; z1 < k; z1++) for (var z2 = z1 + 1; z2 < k; z2++) {
          var sx = (z2 - z1) * a, sy = (z2 - z1) * b;
          for (var dx = -(k - 1); dx <= k - 1; dx++) for (var dy = -(k - 1); dy <= k - 1; dy++) {
            var ex = sx + dx, ey = sy + dy, d = Math.sqrt(ex * ex + ey * ey); if (d < md) md = d;
          }
        }
        if (md > best) { best = md; off = [a, b]; }
      }
    }
    var W = (k - 1) + (n >= 3 ? (k - 1) * off[0] : 0), H = (k - 1) + (n >= 3 ? (k - 1) * off[1] : 0), gap = 1.6, trans = [];
    for (var d2 = 3; d2 < n; d2++) {
      if (d2 % 2 === 1) { trans[d2] = [W + gap, 0]; W = 2 * W + gap; } else { trans[d2] = [0, H + gap]; H = 2 * H + gap; }
    }
    for (i = 0; i < N; i++) {
      var c = g.coords[i], x = c[0], y = n >= 2 ? c[1] : 0;
      if (n >= 3) { x += c[2] * off[0]; y -= c[2] * off[1]; }
      for (var q = 3; q < n; q++) if (c[q]) { x += trans[q][0]; y -= trans[q][1]; }
      pos[i] = [x, y];
    }
    var bend = new Float64Array(g.E);
    g.edges.forEach(function (e, id) {
      if (!e[3]) return;
      var dim = e[2], D, peak;
      var pk = n >= 3 ? 0.3 : 0.42;
      if (dim === 0) { D = [0, -1]; peak = pk; } else if (dim === 1) { D = [-1, 0]; peak = pk; }
      else if (dim === 2) { D = [-0.7, -0.7]; peak = 0.5; } else { D = [0, -1]; peak = 0.9; }
      bend[id] = bendToward(pos[e[0]], pos[e[1]], D, peak);
    });
    return { pos: pos, radial: false, bend: bend, labelDir: [0, -1] };
  }

  function layoutTree(g) {
    var h = g.meta.h, d = g.meta.arity || 2, N = g.N, pos = new Array(N), leaves = Math.pow(d, h), first = (leaves - 1) / (d - 1), xs = new Array(N), lv = new Array(N), i, c, s;
    var start = 0, size = 1;
    for (var l = 0; l <= h; l++) { for (i = start; i < start + size && i < N; i++) lv[i] = l; start += size; size *= d; }
    for (i = N - 1; i >= 0; i--) {
      if (lv[i] === h) xs[i] = i - first; else { s = 0; for (c = 1; c <= d; c++) s += xs[d * i + c]; xs[i] = s / d; }
      pos[i] = [xs[i], lv[i] * Math.max(1.8, leaves / 14)];
    }
    return { pos: pos, radial: false, labelDir: [0, -1] };
  }

  function layoutButterfly(g) {
    var n = g.meta.n, W = 1 << n, pos = new Array(g.N), L = g.meta.wrapped ? n : n + 1;
    for (var i = 0; i < L; i++) for (var w = 0; w < W; w++) pos[i * W + w] = [i * 3.2, w];
    var bend = null;
    if (g.meta.wrapped) {
      bend = new Float64Array(g.E);
      g.edges.forEach(function (e, id) { if (e[3]) bend[id] = bendToward(pos[e[0]], pos[e[1]], [0, e[2] ? 1 : -1], 0.9 + (e[2] ? 0.35 : 0)); });
    }
    return { pos: pos, radial: false, bend: bend, labelDir: [0, -1] };
  }

  function layoutWButterfly(g) {
    var n = g.meta.n, W = 1 << n, pos = new Array(g.N);
    for (var i = 0; i < n; i++) for (var w = 0; w < W; w++) {
      var a = -Math.PI / 2 + 2 * Math.PI * (w + i * 0.18) / W, R = 2.2 + i * 1.5;
      pos[i * W + w] = [R * Math.cos(a), R * Math.sin(a)];
    }
    return { pos: pos, radial: false, labelDir: 'out' };
  }

  function layoutCCC(g) {
    var n = g.meta.n, C = 1 << n, pos = new Array(g.N), centers, rho, x, i;
    if (n <= 3) { var cp = cubePos(n); centers = cp.map(function (p) { return [p[0], -p[1]]; }); rho = 0.2; }
    else { var Rc = C * 3.6 / (2 * Math.PI); rho = n === 4 ? 0.95 : 1.0; centers = []; for (x = 0; x < C; x++) { var a = -Math.PI / 2 + 2 * Math.PI * x / C; centers.push([Rc * Math.cos(a), Rc * Math.sin(a)]); } }
    for (x = 0; x < C; x++) for (i = 0; i < n; i++) {
      var th = -Math.PI / 2 + 2 * Math.PI * i / n;
      pos[x * n + i] = [centers[x][0] + rho * Math.cos(th), centers[x][1] + rho * Math.sin(th)];
    }
    return { pos: pos, radial: false, labelDir: 'out' };
  }

  function layoutHier(g) {
    var n = g.meta.permN, N = g.N, pos = new Array(N), ratio = 0.36, R0 = 1;
    for (var vi = 0; vi < N; vi++) {
      var p = g.perm[vi], rem = range(n).map(function (x) { return x + 1; }), x = 0, y = 0, th = -Math.PI / 2, R = R0;
      for (var d = 0; d < n - 1; d++) {
        var s = p[n - 1 - d], j = rem.indexOf(s), m = rem.length;
        var a = (d === 0 ? -Math.PI / 2 : th) + 2 * Math.PI * j / m + (m === 2 ? Math.PI / 2 : 0);
        if (d === 0) a = -Math.PI / 2 + 2 * Math.PI * j / m;
        x += R * Math.cos(a); y += R * Math.sin(a); th = a;
        R *= ratio; rem.splice(j, 1);
      }
      pos[vi] = [x, y];
    }
    return { pos: pos, radial: false, labelDir: 'out' };
  }

  function layoutPetersen(g) {
    var n = g.meta.n, pos = new Array(2 * n);
    for (var i = 0; i < n; i++) {
      var a = -Math.PI / 2 + 2 * Math.PI * i / n;
      pos[i] = [Math.cos(a), Math.sin(a)]; pos[n + i] = [0.5 * Math.cos(a), 0.5 * Math.sin(a)];
    }
    return { pos: pos, radial: false, labelDir: 'out' };
  }

  var LAYOUTS = {
    circular: { name: 'Circular', fn: layoutCircular },
    cube: { name: 'Cube projection', fn: layoutCube },
    levels: { name: 'Layered by weight', fn: layoutLevels },
    concentric: { name: 'Concentric (BFS)', fn: layoutConcentric },
    force: { name: 'Force-directed', fn: layoutForce },
    grid: { name: 'Lattice', fn: layoutGrid },
    tree: { name: 'Tree', fn: layoutTree },
    butterfly: { name: 'Columns by level', fn: layoutButterfly },
    wbutterfly: { name: 'Rings by level', fn: layoutWButterfly },
    ccc: { name: 'Cycles on cube', fn: layoutCCC },
    hier: { name: 'Nested clusters', fn: layoutHier },
    petersen: { name: 'Polygons', fn: layoutPetersen }
  };
  function layout(g, id, o) {
    if ((id === 'cube' || id === 'levels') && !g.bits) id = 'circular';
    var r = LAYOUTS[id].fn(g, o || {}); r.id = id; return r;
  }

  return {
    REG: REG, ORDER: ORDER, GROUPS: GROUPS, LAYOUTS: LAYOUTS, MAXN: MAXN,
    defaults: defaults, normalize: normalize, build: build, layout: layout,
    bfs: bfs, metrics: metrics, shortestPath: shortestPath, disjointPaths: disjointPaths, hamCycle: hamCycle,
    bin: bin, pop: pop, cqNeighbor: cqNeighbor, makeGraph: makeGraph,
    reg: reg, range: range, now: nowMs,
    _: { bitGraph: bitGraph, permGraph: permGraph, dimKinds: dimKinds, pN: pN, BITLAYOUTS: BITLAYOUTS, PERMLAYOUTS: PERMLAYOUTS, fact: fact, bendToward: bendToward, cubePos: cubePos, invGray: invGray }
  };
});

/* Interconnect Studio — analysis engine (second part).
   Edge-disjoint Hamiltonian cycles, exact connectivity and bisection, isomorphism, traffic loads,
   Monte-Carlo fault experiments, embeddings and the job runner used by the web worker. No DOM access. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./engine.js'));
  else root.Net = factory(root.Net);
})(typeof self !== 'undefined' ? self : this, function (Net) {
  'use strict';

  var makeGraph = Net.makeGraph, now = Net.now, range = Net.range, hamCycle = Net.hamCycle;

  function rng(seed) {
    var a = (seed >>> 0) || 1;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ---------------------------------------------------------------- graph transfer to the worker */
  function toSpec(g) {
    return { id: g.id, N: g.N, edges: g.edges, labels: g.labels, kinds: g.kinds, bits: g.bits, val: g.val, perm: g.perm, coords: g.coords, meta: g.meta };
  }
  function fromSpec(s) {
    return makeGraph({ id: s.id, N: s.N, edges: s.edges, labels: s.labels, kinds: s.kinds, bits: s.bits, val: s.val, perm: s.perm, coords: s.coords, meta: s.meta });
  }

  function usableDeg(g, v, bv, be) {
    var c = 0, a = g.adj[v], ie = g.inc[v];
    for (var j = 0; j < a.length; j++) if (!(bv && bv[a[j]]) && !(be && be[ie[j]])) c++;
    return c;
  }
  function firstActive(g, bv) { for (var i = 0; i < g.N; i++) if (!(bv && bv[i])) return i; return -1; }

  /* number of vertices reached from the first active vertex */
  function reachCount(g, bv, be) {
    var s = firstActive(g, bv); if (s < 0) return 0;
    var seen = new Uint8Array(g.N), q = [s], h = 0; seen[s] = 1;
    while (h < q.length) {
      var u = q[h++], a = g.adj[u], ie = g.inc[u];
      for (var j = 0; j < a.length; j++) {
        var w = a[j]; if (seen[w] || (bv && bv[w]) || (be && be[ie[j]])) continue;
        seen[w] = 1; q.push(w);
      }
    }
    return q.length;
  }
  function activeCount(g, bv) { var c = 0; for (var i = 0; i < g.N; i++) if (!(bv && bv[i])) c++; return c; }

  /* sizes of the two colour classes when the (connected) active subgraph is bipartite, else null */
  function bipartiteSides(g, bv, be) {
    var s = firstActive(g, bv); if (s < 0) return null;
    var col = new Int8Array(g.N).fill(-1), q = [s], h = 0, cnt = [1, 0]; col[s] = 0;
    while (h < q.length) {
      var u = q[h++], a = g.adj[u], ie = g.inc[u];
      for (var j = 0; j < a.length; j++) {
        var w = a[j]; if ((bv && bv[w]) || (be && be[ie[j]])) continue;
        if (col[w] < 0) { col[w] = 1 - col[u]; cnt[col[w]]++; q.push(w); }
        else if (col[w] === col[u]) return null;
      }
    }
    return cnt;
  }

  /* ---------------------------------------------------------------- edge-disjoint Hamiltonian cycles */
  function verifyCycles(g, cycles, bv, be) {
    var M = activeCount(g, bv), used = new Uint8Array(g.E);
    for (var c = 0; c < cycles.length; c++) {
      var cy = cycles[c], seen = new Uint8Array(g.N);
      if (cy.length !== M) return { ok: false, msg: 'cycle ' + (c + 1) + ' has ' + cy.length + ' vertices, expected ' + M };
      for (var k = 0; k < cy.length; k++) {
        var u = cy[k], v = cy[(k + 1) % cy.length];
        if (seen[u] || (bv && bv[u])) return { ok: false, msg: 'cycle ' + (c + 1) + ' repeats or uses a removed vertex' };
        seen[u] = 1;
        var e = g.edgeId(u, v);
        if (e < 0) return { ok: false, msg: 'cycle ' + (c + 1) + ' uses a non-edge' };
        if (be && be[e]) return { ok: false, msg: 'cycle ' + (c + 1) + ' uses a removed edge' };
        if (used[e]) return { ok: false, msg: 'cycles share an edge' };
        used[e] = 1;
      }
    }
    return { ok: true, msg: '' };
  }

  /* ---- 2-factor route: split a regular graph into 2-factors, then merge their cycles by alternating-trail switches ---- */
  /* Edmonds' blossom algorithm; returns match[] (partner or -1) */
  function maxMatching(g, rnd) {
    var N = g.N, match = new Int32Array(N).fill(-1), p = new Int32Array(N), base = new Int32Array(N), used = new Uint8Array(N), blossom = new Uint8Array(N), mark = new Uint8Array(N);
    var adj = g.adj.map(function (a) { return a.slice(); });
    if (rnd) adj.forEach(function (a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } });
    function lca(a, b) {
      mark.fill(0);
      for (;;) { a = base[a]; mark[a] = 1; if (match[a] === -1) break; a = p[match[a]]; }
      for (;;) { b = base[b]; if (mark[b]) return b; b = p[match[b]]; }
    }
    function markPath(v, b, ch) { while (base[v] !== b) { blossom[base[v]] = blossom[base[match[v]]] = 1; p[v] = ch; ch = match[v]; v = p[match[v]]; } }
    function findPath(root) {
      used.fill(0); p.fill(-1); for (var i = 0; i < N; i++) base[i] = i;
      used[root] = 1; var q = [root], qh = 0;
      while (qh < q.length) {
        var v = q[qh++];
        for (var k = 0; k < adj[v].length; k++) {
          var to = adj[v][k];
          if (base[v] === base[to] || match[v] === to) continue;
          if (to === root || (match[to] !== -1 && p[match[to]] !== -1)) {
            var cb = lca(v, to); blossom.fill(0); markPath(v, cb, to); markPath(to, cb, v);
            for (var j = 0; j < N; j++) if (blossom[base[j]]) { base[j] = cb; if (!used[j]) { used[j] = 1; q.push(j); } }
          } else if (p[to] === -1) {
            p[to] = v;
            if (match[to] === -1) return to;
            used[match[to]] = 1; q.push(match[to]);
          }
        }
      }
      return -1;
    }
    for (var v0 = 0; v0 < N; v0++) {
      if (match[v0] !== -1) continue;
      var v = findPath(v0);
      while (v !== -1) { var pv = p[v], ppv = match[pv]; match[v] = pv; match[pv] = v; v = ppv; }
    }
    return match;
  }

  /* inE: Uint8Array over edges; every vertex has degree 2k in it. Returns colour per edge (0..k-1) or null. */
  function twoFactorize(g, inE, k) {
    var N = g.N, E = g.E, ptr = new Int32Array(N), usedE = new Uint8Array(E), tail = new Int32Array(E).fill(-1), head = new Int32Array(E).fill(-1), v, j;
    for (var s = 0; s < N; s++) {
      for (;;) {
        var cur = s, moved = false;
        for (;;) {
          var a = g.inc[cur], e = -1;
          while (ptr[cur] < a.length) { var c = a[ptr[cur]++]; if (inE[c] && !usedE[c]) { e = c; break; } }
          if (e < 0) break;
          usedE[e] = 1; tail[e] = cur; head[e] = g.edges[e][0] === cur ? g.edges[e][1] : g.edges[e][0]; cur = head[e]; moved = true;
        }
        if (!moved) break;
      }
    }
    var out = new Array(N); for (v = 0; v < N; v++) out[v] = [];
    for (var e2 = 0; e2 < E; e2++) if (inE[e2]) out[tail[e2]].push(e2);
    var col = new Int32Array(E).fill(-1), matchR = new Int32Array(N), seen = new Int32Array(N), tick = 0;
    function aug(u, c) {
      for (var i = 0; i < out[u].length; i++) {
        var e = out[u][i]; if (col[e] >= 0) continue;
        var w = head[e]; if (seen[w] === tick) continue; seen[w] = tick;
        if (matchR[w] < 0 || aug(g.edges[matchR[w]][0] === w && tail[matchR[w]] !== w ? tail[matchR[w]] : tail[matchR[w]], c)) { matchR[w] = e; return true; }
      }
      return false;
    }
    for (var c = 0; c < k; c++) {
      matchR.fill(-1);
      for (var u = 0; u < N; u++) { tick++; if (!aug(u, c)) return null; }
      for (v = 0; v < N; v++) col[matchR[v]] = c;
    }
    for (j = 0; j < E; j++) if (inE[j] && col[j] < 0) return null;
    return col;
  }

  /* Alternating-trail switching between pairs of 2-factors until every factor is a single cycle (or time runs out). */
  function mergeFactors(g, col, k, ms, rnd, progress) {
    var N = g.N, E = g.E, t0 = now(), fe = new Int32Array(k * N * 2), fill = new Int32Array(k * N), i, e, c;
    for (e = 0; e < E; e++) { c = col[e]; if (c < 0) continue; var ed = g.edges[e]; fe[(c * N + ed[0]) * 2 + fill[c * N + ed[0]]++] = e; fe[(c * N + ed[1]) * 2 + fill[c * N + ed[1]]++] = e; }
    var seen = new Int32Array(N), tick = 0;
    function cycles(c) {
      tick++; var cnt = 0;
      for (var v = 0; v < N; v++) {
        if (seen[v] === tick) continue;
        cnt++; var cur = v, pe = -1;
        do {
          seen[cur] = tick;
          var s0 = fe[(c * N + cur) * 2], s1 = fe[(c * N + cur) * 2 + 1], ne = (s0 === pe) ? s1 : s0, ed2 = g.edges[ne];
          pe = ne; cur = ed2[0] === cur ? ed2[1] : ed2[0];
        } while (cur !== v);
      }
      return cnt;
    }
    var cnt = new Int32Array(k); for (c = 0; c < k; c++) cnt[c] = cycles(c);
    function total() { var t = 0; for (var x = 0; x < k; x++) t += cnt[x] - 1; return t; }
    var pr = new Uint8Array(N), prStamp = new Int32Array(N), moveTick = 0, vStamp = new Int32Array(N), vTick = 0;
    function refill(v, a, b) {
      var s = [0, 0], ia = 0, ib = 0, inc = g.inc[v];
      for (var q = 0; q < inc.length; q++) { var ee = inc[q], cc = col[ee]; if (cc === a) fe[(a * N + v) * 2 + ia++] = ee; else if (cc === b) fe[(b * N + v) * 2 + ib++] = ee; }
    }
    function trail(a, b) {
      moveTick++;
      var s, e0, tr = [], x, ec, oc, ee;
      var starts = []; for (var z = 0; z < N; z++) if (true) { starts = null; break; }
      s = Math.floor(rnd() * N); e0 = fe[(a * N + s) * 2 + (rnd() < 0.5 ? 0 : 1)];
      tr.push(e0); ec = a; ee = e0; x = g.edges[e0][0] === s ? g.edges[e0][1] : g.edges[e0][0];
      for (var guard = 0; guard < 4 * E + 8; guard++) {
        if (prStamp[x] !== moveTick) { prStamp[x] = moveTick; pr[x] = rnd() < 0.5 ? 1 : 0; }
        var idx = fe[(ec * N + x) * 2] === ee ? 0 : 1; oc = ec === a ? b : a;
        var partner = fe[(oc * N + x) * 2 + (idx ^ pr[x])];
        if (partner === e0) return tr;
        tr.push(partner); var pd = g.edges[partner]; x = pd[0] === x ? pd[1] : pd[0]; ee = partner; ec = oc;
      }
      return tr;
    }
    function flip(tr, a, b) {
      var j, v; vTick++;
      for (j = 0; j < tr.length; j++) col[tr[j]] = col[tr[j]] === a ? b : a;
      for (j = 0; j < tr.length; j++) { var ed = g.edges[tr[j]]; for (var t = 0; t < 2; t++) { v = ed[t]; if (vStamp[v] !== vTick) { vStamp[v] = vTick; refill(v, a, b); } } }
    }
    var moves = 0, tot = total(), lastBest = tot, lastAt = 0, patience = 4000 + 40 * N;
    while (tot > 0 && now() - t0 < ms) {
      if (tot < lastBest) { lastBest = tot; lastAt = moves; }
      if (moves - lastAt > patience) break;
      var cand = []; for (c = 0; c < k; c++) if (cnt[c] > 1) cand.push(c);
      var a = cand[Math.floor(rnd() * cand.length)], b = Math.floor(rnd() * (k - 1)); if (b >= a) b++;
      var tr = trail(a, b), before = cnt[a] + cnt[b];
      flip(tr, a, b);
      var na = cycles(a), nb = cycles(b), after = na + nb;
      if (after <= before || (after === before + 1 && rnd() < 0.02)) { cnt[a] = na; cnt[b] = nb; tot = total(); }
      else flip(tr, a, b);
      moves++;
      if (progress && (moves & 255) === 0) progress({ phase: 'merge', moves: moves, excess: tot, found: cnt.reduce(function (s, x) { return s + (x === 1 ? 1 : 0); }, 0), bound: k, elapsed: now() - t0 });
    }
    var ham = []; for (c = 0; c < k; c++) if (cnt[c] === 1) ham.push(c);
    var cyc = ham.map(function (c) {
      var path = [], cur = 0, pe = -1;
      do { path.push(cur); var s0 = fe[(c * N + cur) * 2], s1 = fe[(c * N + cur) * 2 + 1], ne = s0 === pe ? s1 : s0, ed3 = g.edges[ne]; pe = ne; cur = ed3[0] === cur ? ed3[1] : ed3[0]; } while (cur !== 0);
      return path;
    });
    return { cycles: cyc, moves: moves, excess: tot };
  }

  /* regular graph route; returns { cycles, k } or null when the graph is not suitable */
  function factorRoute(g, ms, rnd, progress) {
    var N = g.N, E = g.E, d = g.adj[0].length, v, e;
    for (v = 1; v < N; v++) if (g.adj[v].length !== d) return null;
    if (d < 4) return null;
    var inE = new Uint8Array(E).fill(1), k, note = '';
    if (d % 2 === 1) {
      /* set a perfect matching aside, keeping the rest connected: edge kinds that touch every vertex once, then blossom matchings */
      var chosen = null, tried = 0, removedMask;
      function connectedWithout(mask) { return reachCount(g, null, mask) === N; }
      if (g.kinds && g.kinds.length > 1) {
        for (var ki = 0; ki < g.kinds.length && !chosen; ki++) {
          var cnt = new Int32Array(N), okk = true; removedMask = new Uint8Array(E);
          for (e = 0; e < E; e++) if (g.edges[e][2] === ki) { cnt[g.edges[e][0]]++; cnt[g.edges[e][1]]++; removedMask[e] = 1; }
          for (v = 0; v < N; v++) if (cnt[v] !== 1) { okk = false; break; }
          if (okk && connectedWithout(removedMask)) chosen = removedMask;
        }
      }
      if (!chosen && N % 2 === 0) {
        for (tried = 0; tried < 8 && !chosen; tried++) {
          var m = maxMatching(g, rnd), perfect = true; removedMask = new Uint8Array(E);
          for (v = 0; v < N; v++) { if (m[v] < 0) { perfect = false; break; } if (m[v] > v) removedMask[g.edgeId(v, m[v])] = 1; }
          if (!perfect) return null;
          if (connectedWithout(removedMask)) chosen = removedMask;
        }
      }
      if (!chosen) return null;
      for (e = 0; e < E; e++) if (chosen[e]) inE[e] = 0;
      note = 'one perfect matching set aside';
      k = (d - 1) / 2;
    } else k = d / 2;
    var col = twoFactorize(g, inE, k); if (!col) return null;
    var r = mergeFactors(g, col, k, ms, rnd, progress);
    return { cycles: r.cycles, k: k, moves: r.moves, note: note };
  }

  function hamDecompose(g, o, progress) {
    o = o || {};
    var bv = o.bv, be = o.be, N = g.N, E = g.E, t0 = now(), total = o.ms || 8000, rnd = rng(o.seed || 20240607);
    var M = 0, minDeg = Infinity, v;
    for (v = 0; v < N; v++) if (!(bv && bv[v])) { M++; var d = usableDeg(g, v, bv, be); if (d < minDeg) minDeg = d; }
    var res = { cycles: [], bound: 0, minDeg: M ? minDeg : 0, attempts: 0, optimal: false, none: null, timedOut: false, ms: 0, M: M, E: 0, route: '' };
    var Eact = 0; for (var e0 = 0; e0 < E; e0++) { var ed = g.edges[e0]; if (!(be && be[e0]) && !(bv && (bv[ed[0]] || bv[ed[1]]))) Eact++; }
    res.E = Eact;
    if (M < 3) { res.none = 'fewer than three vertices'; return res; }
    var bound = Math.floor(minDeg / 2); res.bound = bound;
    var target = o.limit ? Math.min(bound, Math.max(1, o.limit | 0)) : bound; res.target = target;
    if (bound < 1) { res.none = 'a vertex has fewer than two edges'; return res; }
    if (reachCount(g, bv, be) < M) { res.none = 'the graph is disconnected'; return res; }
    var sides = bipartiteSides(g, bv, be);
    if (sides && sides[0] !== sides[1]) { res.none = 'bipartite with unequal sides (' + sides[0] + ' and ' + sides[1] + ' vertices)'; return res; }
    var best = [];
    /* regular graphs of degree >= 4: 2-factorisation followed by cycle merging */
    if (!bv && !be && target >= 2) {
      var fr = factorRoute(g, total * 0.5, rnd, progress);
      if (fr) { best = fr.cycles.slice(0, target); res.route = 'factors'; res.note = fr.note; res.moves = fr.moves; }
      if (best.length === target) { res.cycles = best; res.optimal = true; res.ms = now() - t0; return res; }
    }
    var per = Math.max(120, Math.min(1500, total / (2 * target)));
    while (now() - t0 < total) {
      res.attempts++;
      var used = new Uint8Array(E), e;
      if (be) for (e = 0; e < E; e++) if (be[e]) used[e] = 1;
      var cycles = [], c;
      for (c = 0; c < target; c++) {
        var left = total - (now() - t0); if (left <= 0) { res.timedOut = true; break; }
        var r = hamCycle(g, { bv: bv, be: used, ms: Math.min(per, left), rand: rnd });
        if (r.status !== 'found') {
          if (c === 0 && r.status === 'none') { res.none = 'exhaustive search found no Hamiltonian cycle'; res.ms = now() - t0; return res; }
          break;
        }
        cycles.push(r.cycle);
        for (var k = 0; k < r.cycle.length; k++) used[g.edgeId(r.cycle[k], r.cycle[(k + 1) % r.cycle.length])] = 1;
        if (cycles.length < target && reachCount(g, bv, used) < M) break;
      }
      if (cycles.length > best.length) { best = cycles; res.route = 'search'; }
      if (progress) progress({ attempts: res.attempts, found: best.length, bound: bound, elapsed: now() - t0 });
      if (best.length === target) break;
      if (res.timedOut) break;
    }
    res.cycles = best; res.optimal = best.length === target; res.ms = now() - t0;
    if (!res.optimal && now() - t0 >= total) res.timedOut = true;
    return res;
  }

  /* ---------------------------------------------------------------- unit-capacity flows */
  function Flow(V, maxArcs) {
    this.V = V; this.head = new Int32Array(V).fill(-1);
    this.nxt = new Int32Array(maxArcs); this.to = new Int32Array(maxArcs); this.cap0 = new Int32Array(maxArcs);
    this.cap = new Int32Array(maxArcs); this.ec = 0;
    this.pe = new Int32Array(V); this.q = new Int32Array(V); this.stamp = new Int32Array(V); this.tick = 0;
  }
  Flow.prototype.arc = function (u, v, c, rc) {
    var e = this.ec;
    this.to[e] = v; this.cap0[e] = c; this.nxt[e] = this.head[u]; this.head[u] = e;
    this.to[e + 1] = u; this.cap0[e + 1] = rc; this.nxt[e + 1] = this.head[v]; this.head[v] = e + 1;
    this.ec += 2;
  };
  /* largest number of arc-disjoint paths S -> T, counting no further than limit */
  Flow.prototype.run = function (S, T, limit) {
    var cap = this.cap, head = this.head, nxt = this.nxt, to = this.to, pe = this.pe, q = this.q, stamp = this.stamp, flow = 0;
    cap.set(this.cap0.subarray(0, this.ec));
    while (flow < limit) {
      this.tick++; var tk = this.tick, qh = 0, qt = 0;
      q[qt++] = S; stamp[S] = tk;
      var hit = false;
      while (qh < qt && !hit) {
        var u = q[qh++];
        for (var e = head[u]; e >= 0; e = nxt[e]) {
          var w = to[e];
          if (cap[e] > 0 && stamp[w] !== tk) {
            stamp[w] = tk; pe[w] = e; q[qt++] = w;
            if (w === T) { hit = true; break; }
          }
        }
      }
      if (!hit) break;
      for (var x = T; x !== S; x = to[pe[x] ^ 1]) { cap[pe[x]]--; cap[pe[x] ^ 1]++; }
      flow++;
    }
    return flow;
  };

  function connectivity(g, o) {
    o = o || {};
    var N = g.N, t0 = now(), ms = o.ms || 8000, i, j, minDeg = Infinity;
    for (i = 0; i < N; i++) if (g.adj[i].length < minDeg) minDeg = g.adj[i].length;
    var res = { minDeg: minDeg, kappa: null, lambda: null, kappaExact: true, lambdaExact: true };
    if (N < 2) { res.kappa = 0; res.lambda = 0; return res; }
    var connected = reachCount(g, null, null) === N;
    if (!connected) { res.kappa = 0; res.lambda = 0; return res; }
    /* edge connectivity: fix vertex 0, minimum over all other terminals */
    var F = new Flow(N, 4 * g.E + 4);
    g.edges.forEach(function (ed) { F.arc(ed[0], ed[1], 1, 1); });
    var lam = minDeg;
    for (j = 1; j < N && lam > 0; j++) {
      var f = F.run(0, j, lam); if (f < lam) lam = f;
      if ((j & 31) === 0 && now() - t0 > ms / 2) { res.lambdaExact = false; break; }
    }
    res.lambda = lam;
    /* vertex connectivity: Even's algorithm on the split graph */
    if (g.E === N * (N - 1) / 2) { res.kappa = N - 1; return res; }
    var V = new Flow(2 * N, 2 * (N + 2 * g.E) + 8), v;
    for (v = 0; v < N; v++) V.arc(2 * v, 2 * v + 1, 1, 0);
    g.edges.forEach(function (ed) { V.arc(2 * ed[0] + 1, 2 * ed[1], 1, 0); V.arc(2 * ed[1] + 1, 2 * ed[0], 1, 0); });
    var k = minDeg, pairs = 0, t1 = now();
    outer:
    for (i = 0; i <= k && i < N; i++) {
      for (j = i + 1; j < N; j++) {
        if (g.edgeId(i, j) >= 0) continue;
        var ff = V.run(2 * i + 1, 2 * j, k); if (ff < k) k = ff;
        if (k === 0) break outer;
        if ((++pairs & 15) === 0 && now() - t1 > ms) { res.kappaExact = false; break outer; }
      }
    }
    res.kappa = k;
    return res;
  }

  /* ---------------------------------------------------------------- bisection width */
  function popcnt32(x) { x = x - ((x >>> 1) & 0x55555555); x = (x & 0x33333333) + ((x >>> 2) & 0x33333333); return (((x + (x >>> 4)) & 0x0F0F0F0F) * 0x01010101) >>> 24; }

  function bisectExact(g) {
    var N = g.N, adj = new Array(N), v, full = N === 32 ? -1 : ((1 << N) - 1);
    for (v = 0; v < N; v++) { var m = 0; g.adj[v].forEach(function (w) { m |= (1 << w); }); adj[v] = m; }
    var half = N >> 1, even = N % 2 === 0, best = Infinity, bestS = 0, m2 = even ? N - 1 : N, k = even ? half - 1 : half;
    if (k === 0) { var S0 = even ? 1 : 1; return { value: 0, exact: true, side: sideOf(N, even ? 1 : 1) }; }
    var x = (1 << k) - 1, lim = 1 << m2;
    while (x < lim) {
      var S = even ? (1 | (x << 1)) : x, comp = ~S & full, cut = 0, t = S;
      while (t) { var lb = t & -t, idx = 31 - Math.clz32(lb); cut += popcnt32(adj[idx] & comp); t ^= lb; if (cut >= best) break; }
      if (cut < best) { best = cut; bestS = S; }
      var c = x & -x, r = x + c; x = (((r ^ x) >>> 2) / c) | r;
    }
    return { value: best, exact: true, side: sideOf(N, bestS) };
  }
  function sideOf(N, mask) { var s = new Uint8Array(N); for (var i = 0; i < N; i++) s[i] = (mask >>> i) & 1; return s; }

  /* Fiduccia–Mattheyses passes from random or BFS-grown starting halves. */
  function bisectHeuristic(g, o) {
    var N = g.N, t0 = now(), ms = o.ms || 2500, rnd = rng(o.seed || 7), bestCut = Infinity, bestSide = null, i, restarts = 0;
    var half = N >> 1, lowSize = half - 1;
    function cutOf(side) { var c = 0; for (var e = 0; e < g.E; e++) if (side[g.edges[e][0]] !== side[g.edges[e][1]]) c++; return c; }
    function start(mode) {
      var side = new Uint8Array(N), idx;
      if (mode === 0) {
        idx = range(N); for (i = N - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)), t = idx[i]; idx[i] = idx[j]; idx[j] = t; }
      } else {
        var s0 = Math.floor(rnd() * N), seen = new Uint8Array(N), q = [s0]; seen[s0] = 1; idx = [];
        for (var h = 0; h < q.length; h++) {
          idx.push(q[h]); var a = g.adj[q[h]].slice();
          for (var z = a.length - 1; z > 0; z--) { var y = Math.floor(rnd() * (z + 1)), tt = a[z]; a[z] = a[y]; a[y] = tt; }
          for (var j2 = 0; j2 < a.length; j2++) if (!seen[a[j2]]) { seen[a[j2]] = 1; q.push(a[j2]); }
        }
        for (i = 0; i < N; i++) if (!seen[i]) idx.push(i);
      }
      for (i = 0; i < half; i++) side[idx[i]] = 1;
      return side;
    }
    function pass(side) {
      var gain = new Int32Array(N), locked = new Uint8Array(N), sz = [N - half, half], v, cur = cutOf(side), bestHere = cur, bestAt = 0, moves = [], u;
      for (v = 0; v < N; v++) { var ext = 0, int_ = 0; g.adj[v].forEach(function (w) { if (side[w] === side[v]) int_++; else ext++; }); gain[v] = ext - int_; }
      for (var step = 0; step < N; step++) {
        var pick = -1, pg = -1e9;
        for (v = 0; v < N; v++) {
          if (locked[v]) continue;
          if (sz[side[v]] - 1 < lowSize) continue;
          if (gain[v] > pg) { pg = gain[v]; pick = v; }
        }
        if (pick < 0) break;
        locked[pick] = 1; moves.push(pick);
        var from = side[pick]; side[pick] = 1 - from; sz[from]--; sz[1 - from]++; cur -= gain[pick];
        gain[pick] = -gain[pick];
        for (var q = 0; q < g.adj[pick].length; q++) {
          u = g.adj[pick][q];
          gain[u] += (side[u] === side[pick]) ? -2 : 2;
        }
        if ((sz[0] === N - half && sz[1] === half) || (N % 2 === 0 && sz[0] === sz[1])) { if (cur < bestHere) { bestHere = cur; bestAt = moves.length; } }
      }
      for (var m = moves.length - 1; m >= bestAt; m--) side[moves[m]] = 1 - side[moves[m]];
      return bestHere;
    }
    while (now() - t0 < ms || restarts < 2) {
      var side = start(restarts % 2), prev = Infinity, cutNow = cutOf(side), guard = 0;
      while (cutNow < prev && guard++ < 25) { prev = cutNow; cutNow = pass(side); }
      var cc = cutOf(side); if (cc < bestCut) { bestCut = cc; bestSide = side.slice(); }
      restarts++;
      if (restarts > 400) break;
    }
    return { value: bestCut, exact: false, side: bestSide, restarts: restarts };
  }
  function bisection(g, o) {
    o = o || {};
    if (g.N <= 24) return bisectExact(g);
    return bisectHeuristic(g, o);
  }

  /* ---------------------------------------------------------------- isomorphism */
  function distSig(g) {
    var N = g.N, sig = new Array(N), dist = new Int32Array(N), q = new Int32Array(N);
    for (var s = 0; s < N; s++) {
      dist.fill(-1); var h = 0, t = 0; dist[s] = 0; q[t++] = s; var cnt = [];
      while (h < t) {
        var u = q[h++]; cnt[dist[u]] = (cnt[dist[u]] || 0) + 1;
        var a = g.adj[u]; for (var j = 0; j < a.length; j++) if (dist[a[j]] < 0) { dist[a[j]] = dist[u] + 1; q[t++] = a[j]; }
      }
      sig[s] = g.adj[s].length + ':' + cnt.join(',');
    }
    return sig;
  }

  function isomorphic(g1, g2, o) {
    o = o || {}; var t0 = now(), ms = o.ms || 6000;
    if (g1.N !== g2.N) return { iso: false, reason: 'different vertex counts (' + g1.N + ' and ' + g2.N + ')' };
    if (g1.E !== g2.E) return { iso: false, reason: 'different edge counts (' + g1.E + ' and ' + g2.E + ')' };
    var N = g1.N, n2 = 2 * N, v;
    var s1 = distSig(g1), s2 = distSig(g2), a1 = s1.slice().sort(), a2 = s2.slice().sort();
    for (v = 0; v < N; v++) if (a1[v] !== a2[v]) return { iso: false, reason: 'the distance profiles of the vertices differ' };
    var adjU = new Array(n2);
    for (v = 0; v < N; v++) { adjU[v] = g1.adj[v]; adjU[N + v] = g2.adj[v].map(function (w) { return w + N; }); }
    var keys = {}, list = []; s1.concat(s2).forEach(function (k) { if (!(k in keys)) { keys[k] = 0; list.push(k); } });
    list.sort(); list.forEach(function (k, i) { keys[k] = i; });
    var col0 = new Int32Array(n2); s1.concat(s2).forEach(function (k, i) { col0[i] = keys[k]; });
    var timedOut = false;

    function refine(col) {
      var ncls = 0, seenC = {}; for (var i = 0; i < n2; i++) if (!(col[i] in seenC)) { seenC[col[i]] = 1; ncls++; }
      for (;;) {
        var ks = new Array(n2), i2;
        for (i2 = 0; i2 < n2; i2++) {
          var nc = adjU[i2].map(function (w) { return col[w]; }).sort(function (a, b) { return a - b; });
          ks[i2] = col[i2] + '|' + nc.join(',');
        }
        var uniq = Object.create(null), ul = [];
        for (i2 = 0; i2 < n2; i2++) if (!(ks[i2] in uniq)) { uniq[ks[i2]] = 0; ul.push(ks[i2]); }
        ul.sort(); ul.forEach(function (k, ix) { uniq[k] = ix; });
        var nx = new Int32Array(n2), c1 = new Int32Array(ul.length), c2 = new Int32Array(ul.length);
        for (i2 = 0; i2 < n2; i2++) { nx[i2] = uniq[ks[i2]]; if (i2 < N) c1[nx[i2]]++; else c2[nx[i2]]++; }
        for (i2 = 0; i2 < ul.length; i2++) if (c1[i2] !== c2[i2]) return null;
        col = nx;
        if (ul.length === ncls) return col;
        ncls = ul.length;
      }
    }

    function search(col0_) {
      if (now() - t0 > ms) { timedOut = true; return null; }
      var col = refine(col0_); if (!col) return null;
      var cnt = new Map(), i;
      for (i = 0; i < N; i++) cnt.set(col[i], (cnt.get(col[i]) || 0) + 1);
      var target = -1, size = 1e9;
      cnt.forEach(function (c, k) { if (c > 1 && c < size) { size = c; target = k; } });
      if (target < 0) {
        var at = new Map(); for (i = N; i < n2; i++) at.set(col[i], i - N);
        var map = new Int32Array(N);
        for (i = 0; i < N; i++) map[i] = at.get(col[i]);
        for (var e = 0; e < g1.E; e++) if (g2.edgeId(map[g1.edges[e][0]], map[g1.edges[e][1]]) < 0) return null;
        return map;
      }
      var v1 = -1; for (i = 0; i < N; i++) if (col[i] === target) { v1 = i; break; }
      var maxc = 0; for (i = 0; i < n2; i++) if (col[i] > maxc) maxc = col[i];
      for (var w = N; w < n2; w++) {
        if (col[w] !== target) continue;
        var c2 = col.slice(); c2[v1] = maxc + 1; c2[w] = maxc + 1;
        var r = search(c2); if (r) return r;
        if (timedOut) return null;
      }
      return null;
    }
    var map = search(col0);
    if (map) return { iso: true, map: map, reason: 'an explicit isomorphism was found and checked', ms: now() - t0 };
    if (timedOut) return { iso: null, reason: 'the search ran out of time', ms: now() - t0 };
    return { iso: false, reason: 'no vertex correspondence preserves adjacency', ms: now() - t0 };
  }

  /* ---------------------------------------------------------------- traffic loads */
  var PATTERNS = ['uniform', 'permutation', 'complement', 'reversal', 'transpose', 'shuffle', 'tornado'];
  function destination(g, pattern, rnd) {
    var N = g.N, d = new Int32Array(N).fill(-1), i;
    if (pattern === 'permutation') {
      var p = range(N); for (i = N - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)), t = p[i]; p[i] = p[j]; p[j] = t; }
      for (i = 0; i < N; i++) d[i] = p[i];
    } else if (pattern === 'tornado') {
      for (i = 0; i < N; i++) d[i] = (i + Math.ceil(N / 2) - 1) % N;
    } else if (g.bits && g.val) {
      var n = g.bits, mask = (1 << n) - 1, at = new Map(); g.val.forEach(function (x, v) { at.set(x, v); });
      for (i = 0; i < N; i++) {
        var x = g.val[i], y;
        if (pattern === 'complement') y = ~x & mask;
        else if (pattern === 'reversal') { y = 0; for (var b = 0; b < n; b++) if ((x >> b) & 1) y |= 1 << (n - 1 - b); }
        else if (pattern === 'transpose') { var h = n >> 1; y = ((x & ((1 << h) - 1)) << (n - h)) | (x >> h); }
        else if (pattern === 'shuffle') y = ((x << 1) & mask) | (x >> (n - 1));
        else y = x;
        d[i] = at.has(y) ? at.get(y) : -1;
      }
    }
    return d;
  }
  function patternAvailable(g, pattern) {
    if (pattern === 'uniform' || pattern === 'permutation' || pattern === 'tornado') return true;
    return !!(g.bits && g.val);
  }

  /* Each source-destination pair spreads one unit of traffic evenly over all of its shortest paths. */
  function edgeLoad(g, pattern, o) {
    o = o || {}; pattern = pattern || 'uniform';
    var N = g.N, E = g.E, load = new Float64Array(E), rnd = rng(o.seed || 99);
    var dist = new Int32Array(N), sigma = new Float64Array(N), delta = new Float64Array(N), order = new Int32Array(N), s, pairs = 0;
    var dest = pattern === 'uniform' ? null : destination(g, pattern, rnd);
    for (s = 0; s < N; s++) {
      if (dest && (dest[s] < 0 || dest[s] === s)) continue;
      dist.fill(-1); sigma.fill(0); delta.fill(0);
      var h = 0, t = 0; dist[s] = 0; sigma[s] = 1; order[t++] = s;
      while (h < t) {
        var u = order[h++], a = g.adj[u];
        for (var j = 0; j < a.length; j++) {
          var w = a[j];
          if (dist[w] < 0) { dist[w] = dist[u] + 1; order[t++] = w; }
          if (dist[w] === dist[u] + 1) sigma[w] += sigma[u];
        }
      }
      if (!dest) {
        pairs += t - 1;
        for (var k = t - 1; k > 0; k--) {
          var wv = order[k], aw = g.adj[wv], iw = g.inc[wv];
          for (var q = 0; q < aw.length; q++) {
            var pv = aw[q];
            if (dist[pv] === dist[wv] - 1) { var c = sigma[pv] / sigma[wv] * (1 + delta[wv]); load[iw[q]] += c; delta[pv] += c; }
          }
        }
      } else {
        var d = dest[s]; if (dist[d] < 0) continue;
        pairs++; delta[d] = 1;
        for (var k2 = t - 1; k2 > 0; k2--) {
          var w2 = order[k2]; if (delta[w2] === 0) continue;
          var a2 = g.adj[w2], i2 = g.inc[w2];
          for (var q2 = 0; q2 < a2.length; q2++) {
            var p2 = a2[q2];
            if (dist[p2] === dist[w2] - 1) { var c2 = sigma[p2] / sigma[w2] * delta[w2]; load[i2[q2]] += c2; delta[p2] += c2; }
          }
        }
      }
    }
    var mx = 0, mn = Infinity, sum = 0;
    for (var e = 0; e < E; e++) { var x = load[e]; sum += x; if (x > mx) mx = x; if (x < mn) mn = x; }
    return { load: load, max: mx, min: E ? mn : 0, mean: E ? sum / E : 0, total: sum, pairs: pairs, imbalance: sum > 0 ? mx / (sum / E) : 0, pattern: pattern };
  }

  /* ---------------------------------------------------------------- Monte-Carlo faults */
  function faultExperiment(g, o) {
    o = o || {};
    var N = g.N, E = g.E, mode = o.mode === 'edge' ? 'edge' : 'vertex', rnd = rng(o.seed || 31337), t0 = now();
    var maxF = Math.max(1, Math.min(o.maxF || 8, (mode === 'vertex' ? N - 2 : E - 1))), trials = Math.max(5, o.trials || 100);
    var pool = mode === 'vertex' ? N : E, budget = o.budget || 6e7;
    var ns = Math.max(3, Math.min(N, Math.floor(budget / (trials * (maxF + 1) * Math.max(1, 2 * E)))));
    var sampled = ns < N;
    var out = [], bv = new Uint8Array(N), be = new Uint8Array(E), idx = range(pool);
    var dist = new Int32Array(N), q = new Int32Array(N), comp = new Int32Array(N);
    function bfsFrom(s) {
      dist.fill(-1); var h = 0, t = 0; dist[s] = 0; q[t++] = s;
      while (h < t) {
        var u = q[h++], a = g.adj[u], ie = g.inc[u];
        for (var j = 0; j < a.length; j++) { var w = a[j]; if (dist[w] >= 0 || bv[w] || be[ie[j]]) continue; dist[w] = dist[u] + 1; q[t++] = w; }
      }
      return t;
    }
    for (var f = 0; f <= maxF; f++) {
      var nConn = 0, fracSum = 0, diamSum = 0, diamMax = 0, avgSum = 0, nDiam = 0;
      for (var tr = 0; tr < trials; tr++) {
        bv.fill(0); be.fill(0);
        for (var k = 0; k < f; k++) {
          var r = k + Math.floor(rnd() * (pool - k)), tmp = idx[k]; idx[k] = idx[r]; idx[r] = tmp;
          if (mode === 'vertex') bv[idx[k]] = 1; else be[idx[k]] = 1;
        }
        var live = 0, i; for (i = 0; i < N; i++) if (!bv[i]) live++;
        comp.fill(-1); var largest = 0, ncomp = 0, rootLargest = -1;
        for (i = 0; i < N; i++) {
          if (bv[i] || comp[i] >= 0) continue;
          var sz = bfsFrom(i); for (var z = 0; z < sz; z++) comp[q[z]] = ncomp;
          if (sz > largest) { largest = sz; rootLargest = i; }
          ncomp++;
        }
        fracSum += live ? largest / live : 0;
        if (ncomp === 1) {
          nConn++;
          var srcs = []; if (!sampled) { for (i = 0; i < N; i++) if (!bv[i]) srcs.push(i); }
          else { for (var c = 0; c < ns; c++) { var cand; do { cand = Math.floor(rnd() * N); } while (bv[cand]); srcs.push(cand); } }
          var dmax = 0, ssum = 0, scnt = 0;
          for (var si = 0; si < srcs.length; si++) {
            var tt = bfsFrom(srcs[si]);
            for (var zz = 0; zz < tt; zz++) { var dd = dist[q[zz]]; if (dd > dmax) dmax = dd; ssum += dd; }
            scnt += tt - 1;
          }
          diamSum += dmax; if (dmax > diamMax) diamMax = dmax; avgSum += scnt ? ssum / scnt : 0; nDiam++;
        }
      }
      out.push({ f: f, pConn: nConn / trials, frac: fracSum / trials, diamMean: nDiam ? diamSum / nDiam : null, diamMax: nDiam ? diamMax : null, avgDist: nDiam ? avgSum / nDiam : null });
      if (o.progress) o.progress({ f: f, of: maxF });
    }
    return { mode: mode, trials: trials, maxF: maxF, rows: out, sampled: sampled, sources: ns, ms: now() - t0 };
  }

  /* ---------------------------------------------------------------- embeddings */
  function distMatrix(g) {
    if (g._D) return g._D;
    var N = g.N, D = new Int16Array(N * N).fill(-1), q = new Int32Array(N);
    for (var s = 0; s < N; s++) {
      var base = s * N, h = 0, t = 0; D[base + s] = 0; q[t++] = s;
      while (h < t) { var u = q[h++], a = g.adj[u]; for (var j = 0; j < a.length; j++) if (D[base + a[j]] < 0) { D[base + a[j]] = D[base + u] + 1; q[t++] = a[j]; } }
    }
    g._D = D; return D;
  }

  var GUESTS = {
    cycle: { name: 'Cycle', params: [{ k: 'n', label: 'n', min: 3, max: 5000, def: 16 }] },
    path: { name: 'Path', params: [{ k: 'n', label: 'n', min: 2, max: 5000, def: 16 }] },
    mesh: { name: '2-D mesh', params: [{ k: 'a', label: 'rows', min: 2, max: 70, def: 4 }, { k: 'b', label: 'columns', min: 2, max: 70, def: 4 }] },
    torus: { name: '2-D torus', params: [{ k: 'a', label: 'rows', min: 3, max: 70, def: 4 }, { k: 'b', label: 'columns', min: 3, max: 70, def: 4 }] },
    tree: { name: 'Complete binary tree', params: [{ k: 'h', label: 'height', min: 1, max: 11, def: 3 }] },
    quadtree: { name: 'Quadtree', params: [{ k: 'h', label: 'height', min: 1, max: 5, def: 2 }] },
    hypercube: { name: 'Hypercube', params: [{ k: 'd', label: 'dimension', min: 1, max: 12, def: 3 }] }
  };
  function guestGraph(kind, p) {
    var E = [], labels = [], pos = [], N, i, j, meta = { guest: kind };
    if (kind === 'cycle' || kind === 'path') {
      N = p.n; for (i = 0; i < N; i++) { labels.push('' + i); pos.push([Math.cos(-Math.PI / 2 + 2 * Math.PI * i / N), Math.sin(-Math.PI / 2 + 2 * Math.PI * i / N)]); if (i + 1 < N) E.push([i, i + 1, 0]); }
      if (kind === 'cycle') E.push([N - 1, 0, 0]);
      if (kind === 'path') pos = range(N).map(function (x) { return [x, 0]; });
      meta.len = N;
    } else if (kind === 'mesh' || kind === 'torus') {
      var A = p.a, B = p.b; N = A * B; meta.A = A; meta.B = B;
      for (i = 0; i < A; i++) for (j = 0; j < B; j++) {
        var id = i * B + j; labels.push(i + ',' + j); pos.push([j, -i]);
        if (j + 1 < B) E.push([id, id + 1, 0]); else if (kind === 'torus') E.push([id, i * B, 0, 1]);
        if (i + 1 < A) E.push([id, id + B, 1]); else if (kind === 'torus') E.push([id, j, 1, 1]);
      }
    } else if (kind === 'tree') {
      N = Math.pow(2, p.h + 1) - 1;
      for (i = 0; i < N; i++) {
        labels.push('' + (i + 1)); var lvl = Math.floor(Math.log2(i + 1)); pos.push([(i + 1 - Math.pow(2, lvl) + 0.5) / Math.pow(2, lvl), lvl]);
        if (2 * i + 1 < N) E.push([i, 2 * i + 1, 0]); if (2 * i + 2 < N) E.push([i, 2 * i + 2, 1]);
      }
    } else if (kind === 'quadtree') {
      N = (Math.pow(4, p.h + 1) - 1) / 3;
      var start = 0, size = 1, lv = 0;
      for (i = 0; i < N; i++) {
        if (i >= start + size) { start += size; size *= 4; lv++; }
        labels.push('' + (i + 1)); pos.push([(i - start + 0.5) / size, lv]);
        for (j = 0; j < 4; j++) if (4 * i + 1 + j < N) E.push([i, 4 * i + 1 + j, j]);
      }
    } else { // hypercube
      var d = p.d; N = 1 << d; var cp = Net._.cubePos(d);
      for (i = 0; i < N; i++) { labels.push(Net.bin(i, d)); pos.push([cp[i][0], -cp[i][1]]); for (var b = 0; b < d; b++) if (!((i >> b) & 1)) E.push([i, i | (1 << b), b]); }
      meta.d = d;
    }
    var g = makeGraph({ id: 'guest-' + kind, N: N, edges: E, labels: labels, meta: meta });
    g.guestPos = pos; g.guestKind = kind;
    return g;
  }

  function grayCode(i) { return i ^ (i >> 1); }
  function ceilLog2(x) { var b = 0; while ((1 << b) < x) b++; return b; }

  function initialMap(host, guest, method, rnd) {
    var H = host.N, G = guest.N, map = new Int32Array(G), i, used = 'index';
    var byVal = null;
    if (host.val) { byVal = new Map(); host.val.forEach(function (x, v) { byVal.set(x, v); }); }
    if (method === 'ham' && (guest.guestKind === 'cycle' || guest.guestKind === 'path')) {
      var hc = hamCycle(host, { ms: 1500, rand: rnd });
      if (hc.status === 'found') { for (i = 0; i < G; i++) map[i] = hc.cycle[Math.floor(i * hc.cycle.length / G)]; return { map: map, used: 'Hamiltonian cycle' }; }
    }
    if (method === 'gray' && host.bits && byVal) {
      var ok = true, kind = guest.guestKind, vals = new Array(G);
      if (kind === 'cycle' || kind === 'path') { for (i = 0; i < G; i++) vals[i] = grayCode(i); }
      else if (kind === 'mesh' || kind === 'torus') {
        var A = guest.meta.A, B = guest.meta.B, bb = ceilLog2(B);
        for (i = 0; i < G; i++) { var r = Math.floor(i / B), c = i % B; vals[i] = (grayCode(r) << bb) | grayCode(c); }
      } else if (kind === 'hypercube') { for (i = 0; i < G; i++) vals[i] = i; }
      else ok = false;
      if (ok) {
        for (i = 0; i < G && ok; i++) { if (!byVal.has(vals[i])) ok = false; else map[i] = byVal.get(vals[i]); }
        var seen = new Set(Array.from(map)); if (seen.size !== G) ok = false;
        if (ok) return { map: map, used: 'Gray code' };
      }
    }
    if (method === 'index') { for (i = 0; i < G; i++) map[i] = G <= H ? i : Math.floor(i * H / G); return { map: map, used: 'label order' }; }
    /* greedy breadth-first placement around the centre of the host */
    var D = distMatrix(host), cap = Math.ceil(G / H), occ = new Int32Array(H), best = 0, bestEcc = 1e9;
    for (var v = 0; v < H; v++) { var ecc = 0; for (var w = 0; w < H; w++) if (D[v * H + w] > ecc) ecc = D[v * H + w]; if (ecc < bestEcc) { bestEcc = ecc; best = v; } }
    var order = [], seenG = new Uint8Array(G), root = 0, maxDeg = -1;
    for (i = 0; i < G; i++) if (guest.adj[i].length > maxDeg) { maxDeg = guest.adj[i].length; root = i; }
    var qg = [root]; seenG[root] = 1;
    for (var h = 0; h < qg.length; h++) { order.push(qg[h]); guest.adj[qg[h]].forEach(function (x) { if (!seenG[x]) { seenG[x] = 1; qg.push(x); } }); }
    for (i = 0; i < G; i++) if (!seenG[i]) order.push(i);
    var placed = new Int32Array(G).fill(-1);
    order.forEach(function (u, k) {
      var nbrs = guest.adj[u].filter(function (x) { return placed[x] >= 0; }), bestH = -1, bestC = 1e18;
      if (!nbrs.length) { for (var hh = 0; hh < H; hh++) if (occ[hh] < cap) { var cs = D[best * H + hh]; if (k === 0 ? hh === best : cs * 1 < bestC) { bestC = cs; bestH = hh; if (k === 0) break; } } }
      else {
        for (var hh2 = 0; hh2 < H; hh2++) {
          if (occ[hh2] >= cap) continue;
          var cost = 0; for (var z = 0; z < nbrs.length; z++) { var dd = D[hh2 * H + placed[nbrs[z]]]; cost += dd * dd; }
          cost += 0.001 * D[best * H + hh2] + 0.0001 * rnd();
          if (cost < bestC) { bestC = cost; bestH = hh2; }
        }
      }
      placed[u] = bestH; occ[bestH]++;
    });
    for (i = 0; i < G; i++) map[i] = placed[i];
    return { map: map, used: 'greedy breadth-first placement' };
  }

  function embedCost(guest, map, D, H) {
    var f = 0; for (var e = 0; e < guest.E; e++) { var d = D[map[guest.edges[e][0]] * H + map[guest.edges[e][1]]]; f += d * d; }
    return f;
  }

  function anneal(host, guest, map, o, rnd) {
    var H = host.N, G = guest.N, D = distMatrix(host), cap = Math.ceil(G / H), t0 = now(), ms = o.ms || 1500, i;
    var occ = new Array(H); for (i = 0; i < H; i++) occ[i] = [];
    for (i = 0; i < G; i++) occ[map[i]].push(i);
    var f = embedCost(guest, map, D, H), best = f, bestMap = map.slice(), target = guest.E;
    if (f === target) return { map: map, cost: f };
    function local(u, other) {
      var s = 0, a = guest.adj[u], hu = map[u];
      for (var j = 0; j < a.length; j++) { if (a[j] === other) continue; var d = D[hu * H + map[a[j]]]; s += d * d; }
      return s;
    }
    var T0 = Math.max(1.5, f / Math.max(1, guest.E) * 0.6), T = T0, iter = 0, total = 0;
    while (true) {
      if ((iter & 1023) === 0) {
        var el = now() - t0; if (el > ms) break;
        T = T0 * Math.pow(0.02 / T0, el / ms);
      }
      iter++;
      var u = Math.floor(rnd() * G), nu = guest.adj[u];
      if (!nu.length) continue;
      var x = nu[Math.floor(rnd() * nu.length)], hx = map[x], nh = host.adj[hx], tgt = rnd() < 0.08 ? hx : nh[Math.floor(rnd() * nh.length)], hu = map[u];
      if (tgt === hu) continue;
      var before, after, w = -1;
      if (occ[tgt].length < cap) {
        before = local(u, -1); map[u] = tgt; after = local(u, -1); map[u] = hu;
      } else {
        w = occ[tgt][Math.floor(rnd() * occ[tgt].length)];
        if (w === u) continue;
        before = local(u, w) + local(w, u); var adjUW = guest.edgeId(u, w) >= 0 ? 1 : 0;
        if (adjUW) { var d0 = D[hu * H + tgt]; before += d0 * d0; }
        map[u] = tgt; map[w] = hu;
        after = local(u, w) + local(w, u);
        if (adjUW) { var d1 = D[tgt * H + hu]; after += d1 * d1; }
        map[u] = hu; map[w] = tgt;
      }
      var delta = after - before;
      if (delta <= 0 || rnd() < Math.exp(-delta / T)) {
        if (w < 0) { occ[hu].splice(occ[hu].indexOf(u), 1); occ[tgt].push(u); map[u] = tgt; }
        else { occ[hu].splice(occ[hu].indexOf(u), 1); occ[tgt].splice(occ[tgt].indexOf(w), 1); occ[hu].push(w); occ[tgt].push(u); map[u] = tgt; map[w] = hu; }
        f += delta;
        if (f < best) { best = f; bestMap = map.slice(); if (best === target) break; }
      }
    }
    return { map: bestMap, cost: best };
  }

  function embedMetrics(host, guest, map) {
    var H = host.N, G = guest.N, D = distMatrix(host), GE = guest.E, i, e;
    var dil = new Int32Array(GE), maxD = 0, sum = 0;
    for (e = 0; e < GE; e++) { var d = D[map[guest.edges[e][0]] * H + map[guest.edges[e][1]]]; dil[e] = d; if (d > maxD) maxD = d; sum += d; }
    var loadH = new Int32Array(H), maxLoad = 0; for (i = 0; i < G; i++) { loadH[map[i]]++; if (loadH[map[i]] > maxLoad) maxLoad = loadH[map[i]]; }
    /* congestion: route every guest edge along a shortest host path, preferring lightly loaded edges, then rip up and re-route once */
    var load = new Float64Array(host.E), routes = new Array(GE), cost = new Float64Array(H), par = new Int32Array(H), parE = new Int32Array(H), stamp = new Int32Array(H), tick = 0;
    function route(s, t) {
      if (s === t) return { path: [s], edges: [] };
      var dst = D[s * H + t], cur = [s]; tick++; stamp[s] = tick; cost[s] = 0;
      for (var layer = 0; layer < dst; layer++) {
        var nxt = [];
        for (var z = 0; z < cur.length; z++) {
          var u = cur[z], a = host.adj[u], ie = host.inc[u];
          for (var j = 0; j < a.length; j++) {
            var w = a[j];
            if (D[s * H + w] !== layer + 1 || D[w * H + t] !== dst - layer - 1) continue;
            var nc = cost[u] + 2 * load[ie[j]] + 1;
            if (stamp[w] !== tick) { stamp[w] = tick; cost[w] = nc; par[w] = u; parE[w] = ie[j]; nxt.push(w); }
            else if (nc < cost[w]) { cost[w] = nc; par[w] = u; parE[w] = ie[j]; }
          }
        }
        cur = nxt;
      }
      var path = [t], edges = []; for (var x = t; x !== s; x = par[x]) { edges.push(parE[x]); path.push(par[x]); }
      return { path: path.reverse(), edges: edges };
    }
    var order = range(GE).sort(function (a, b) { return dil[b] - dil[a]; });
    for (var pass = 0; pass < 2; pass++) {
      for (var oi = 0; oi < order.length; oi++) {
        e = order[oi];
        if (routes[e]) routes[e].edges.forEach(function (x) { load[x]--; });
        var r = route(map[guest.edges[e][0]], map[guest.edges[e][1]]);
        r.edges.forEach(function (x) { load[x]++; }); routes[e] = r;
      }
    }
    var maxC = 0, sumC = 0, used = 0; for (e = 0; e < host.E; e++) { if (load[e] > maxC) maxC = load[e]; sumC += load[e]; if (load[e] > 0) used++; }
    return {
      dilation: maxD, meanDilation: GE ? sum / GE : 0, congestion: maxC, meanCongestion: used ? sumC / used : 0, hostEdgesUsed: used,
      load: maxLoad, expansion: H / G, dil: dil, hostLoad: load, routes: routes.map(function (r) { return r.path; })
    };
  }

  function embed(host, guest, o) {
    o = o || {};
    var H = host.N, G = guest.N, rnd = rng(o.seed || 4242), t0 = now();
    if (G > 4 * H) return { error: 'The guest has more than four times as many vertices as the host.' };
    var method = o.method || 'auto';
    var ini = initialMap(host, guest, method, rnd), map = ini.map, how = ini.used;
    if (method === 'auto' || o.anneal) {
      var r = anneal(host, guest, map, { ms: o.ms || 1500 }, rnd); map = r.map; how += ' + simulated annealing';
    }
    var m = embedMetrics(host, guest, map);
    var seen = {}, injective = true; for (var i = 0; i < G; i++) { if (seen[map[i]]) injective = false; seen[map[i]] = 1; }
    m.map = map; m.method = how; m.injective = injective; m.ms = now() - t0; m.G = G; m.H = H;
    return m;
  }

  /* ---------------------------------------------------------------- job runner (also used by the worker) */
  function runJob(name, args, progress) {
    var g = args.spec ? fromSpec(args.spec) : null;
    switch (name) {
      case 'ham': { var r = hamDecompose(g, args.opts || {}, progress); r.check = verifyCycles(g, r.cycles, (args.opts || {}).bv, (args.opts || {}).be); return r; }
      case 'conn': return connectivity(g, args.opts);
      case 'bisect': return bisection(g, args.opts);
      case 'iso': return isomorphic(g, fromSpec(args.spec2), args.opts);
      case 'load': return edgeLoad(g, args.pattern, args.opts);
      case 'faults': { var o = args.opts || {}; o.progress = progress; return faultExperiment(g, o); }
      case 'embed': { var gg = guestGraph(args.kind, args.params); return embed(g, gg, args.opts); }
      default: throw new Error('unknown job ' + name);
    }
  }

  Net.rng = rng; Net.toSpec = toSpec; Net.fromSpec = fromSpec;
  Net.reachCount = reachCount; Net.bipartiteSides = bipartiteSides;
  Net.hamDecompose = hamDecompose; Net.verifyCycles = verifyCycles;
  Net.connectivity = connectivity; Net.bisection = bisection; Net.isomorphic = isomorphic;
  Net.edgeLoad = edgeLoad; Net.PATTERNS = PATTERNS; Net.patternAvailable = patternAvailable; Net.patternDest = destination;
  Net.faultExperiment = faultExperiment;
  Net.GUESTS = GUESTS; Net.guestGraph = guestGraph; Net.distMatrix = distMatrix; Net.embed = embed; Net.embedMetrics = embedMetrics;
  Net.runJob = runJob;
  return Net;
});

/* Interconnect Studio — more networks, custom networks and block layouts (third part of the engine). No DOM access. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./engine-x.js'));
  else root.Net = factory(root.Net);
})(typeof self !== 'undefined' ? self : this, function (Net) {
  'use strict';

  var reg = Net.reg, REG = Net.REG, GROUPS = Net.GROUPS, LAYOUTS = Net.LAYOUTS, range = Net.range, bin = Net.bin, pop = Net.pop, makeGraph = Net.makeGraph;
  var U = Net._, bitGraph = U.bitGraph, dimKinds = U.dimKinds, pN = U.pN, BITLAYOUTS = U.BITLAYOUTS;
  var G_CUBE = GROUPS[0], G_BOUND = GROUPS[3];
  var G_DC = 'Data-centre networks', G_CUSTOM = 'Custom';
  GROUPS.push(G_DC, G_CUSTOM);

  /* ------------------------------------------------------------------ new networks */
  reg({
    id: 'dualcube', group: G_CUBE, name: 'Dual-cube', ref: 'Li and Zhou, 2000',
    desc: 'Two classes of nodes. A node has n−1 hypercube links on the lower half of its address if its class bit is 0, on the upper half if it is 1, and one cross link to the other class.',
    formula: { N: '2²ⁿ⁻¹', deg: 'n', diam: '2n' },
    params: [pN(2, 6, 3)], size: function (p) { return Math.pow(2, 2 * p.n - 1); },
    title: function (p) { return { base: 'DC', sub: '' + p.n }; }, layouts: BITLAYOUTS.concat(['groups']),
    gen: function (p) {
      var n = p.n, m = 2 * n - 1, kinds = [];
      for (var j = 0; j < n - 1; j++) kinds.push({ name: 'cube dimension ' + j });
      kinds.push({ name: 'cross edge' });
      return bitGraph(m, function (u) {
        var r = [], cls = (u >> (m - 1)) & 1, base = cls ? n - 1 : 0;
        for (var j = 0; j < n - 1; j++) r.push([u ^ (1 << (base + j)), j]);
        r.push([u ^ (1 << (m - 1)), n - 1]);
        return r;
      }, kinds);
    }
  });

  reg({
    id: 'exchanged', group: G_CUBE, name: 'Exchanged hypercube', ref: 'Loh, Hsu and Pan, 2005',
    desc: 'Address a | b | c with s, t and 1 bits. Every node has an exchange edge on c; a-bits are hypercube dimensions when c = 1, b-bits when c = 0.',
    formula: { N: '2ˢ⁺ᵗ⁺¹', deg: 's + 1 or t + 1', diam: '' },
    params: [{ k: 's', label: 's', min: 1, max: 6, def: 2, step: 1 }, { k: 't', label: 't', min: 1, max: 6, def: 2, step: 1 }],
    size: function (p) { return Math.pow(2, p.s + p.t + 1); },
    title: function (p) { return { base: 'EH', text: '(' + p.s + ', ' + p.t + ')' }; }, layouts: BITLAYOUTS.concat(['groups']),
    gen: function (p) {
      var s = p.s, t = p.t, n = s + t + 1, kinds = [{ name: 'exchange edge' }], i;
      for (i = 0; i < s; i++) kinds.push({ name: 'a-dimension ' + i });
      for (i = 0; i < t; i++) kinds.push({ name: 'b-dimension ' + i });
      return bitGraph(n, function (u) {
        var r = [[u ^ 1, 0]], j;
        if (u & 1) for (j = 0; j < s; j++) r.push([u ^ (1 << (t + 1 + j)), 1 + j]);
        else for (j = 0; j < t; j++) r.push([u ^ (1 << (1 + j)), 1 + s + j]);
        return r;
      }, kinds);
    }
  });

  reg({
    id: 'hamming', group: G_CUBE, name: 'Generalized hypercube', ref: 'Hamming graph H(q, n); Bhuyan and Agrawal, 1984',
    desc: 'qⁿ nodes with n digits in 0..q−1; two nodes are adjacent when they differ in exactly one digit.',
    formula: { N: 'qⁿ', deg: 'n(q − 1)', diam: 'n' },
    params: [{ k: 'q', label: 'q', min: 2, max: 6, def: 3, step: 1 }, { k: 'n', label: 'n', min: 1, max: 4, def: 2, step: 1 }], shrink: 1,
    size: function (p) { return Math.pow(p.q, p.n); },
    title: function (p) { return { base: 'H', text: '(' + p.q + ', ' + p.n + ')' }; }, layouts: ['circular', 'groups', 'concentric', 'force'],
    gen: function (p) {
      var q = p.q, n = p.n, N = Math.pow(q, n), E = [], coords = [], labels = [], u, d;
      for (u = 0; u < N; u++) { var c = [], t = u; for (d = 0; d < n; d++) { c.push(t % q); t = Math.floor(t / q); } coords.push(c); labels.push(c.slice().reverse().join('')); }
      for (u = 0; u < N; u++) for (d = 0; d < n; d++) {
        var step = Math.pow(q, d);
        for (var x = coords[u][d] + 1; x < q; x++) E.push([u, u + (x - coords[u][d]) * step, d]);
      }
      return makeGraph({ N: N, edges: E, labels: labels, kinds: dimKinds(n), coords: coords, meta: { hamming: true, q: q, n: n } });
    }
  });

  reg({
    id: 'kautz', group: G_BOUND, name: 'Kautz graph', ref: 'Kautz, 1968 (undirected)',
    desc: 'Nodes are strings of length k+1 over d+1 symbols with no two equal neighbours; x₀x₁…x_k joins x₁…x_k y for every y ≠ x_k.',
    formula: { N: '(d+1)·dᵏ', deg: '≤ 2d', diam: '≤ k + 1' },
    params: [{ k: 'd', label: 'd', min: 2, max: 4, def: 2, step: 1 }, { k: 'k', label: 'k', min: 1, max: 8, def: 3, step: 1 }], shrink: 1,
    size: function (p) { return (p.d + 1) * Math.pow(p.d, p.k); },
    title: function (p) { return { base: 'K', text: '(' + p.d + ', ' + p.k + ')' }; }, layouts: ['circular', 'concentric', 'force'],
    gen: function (p) {
      var d = p.d, L = p.k + 1, list = [], idx = new Map();
      (function rec(pre) {
        if (pre.length === L) { idx.set(pre.join(''), list.length); list.push(pre.slice()); return; }
        for (var s = 0; s <= d; s++) { if (pre.length && pre[pre.length - 1] === s) continue; pre.push(s); rec(pre); pre.pop(); }
      })([]);
      var E = [];
      list.forEach(function (w, i) {
        for (var s = 0; s <= d; s++) { if (s === w[L - 1]) continue; E.push([i, idx.get(w.slice(1).concat([s]).join('')), 0]); }
      });
      return makeGraph({ N: list.length, edges: E, labels: list.map(function (w) { return w.join(''); }), kinds: [{ name: 'shift edge' }], meta: { d: d, k: p.k } });
    }
  });

  reg({
    id: 'fattree', group: G_DC, name: 'Fat-tree', ref: 'Al-Fares, Loukissas and Vahdat, 2008',
    desc: 'k pods, each with k/2 aggregation and k/2 edge switches; (k/2)² core switches; optionally k³/4 hosts on the edge switches.',
    formula: { N: '5k²/4 (+ k³/4 hosts)', deg: 'k', diam: '4 (6 with hosts)' },
    params: [{ k: 'k', label: 'k', min: 2, max: 24, def: 4, step: 2, parity: 'even' }, { k: 'hosts', label: 'hosts', min: 0, max: 1, def: 0, step: 1 }],
    size: function (p) { return 5 * p.k * p.k / 4 + (p.hosts ? p.k * p.k * p.k / 4 : 0); },
    title: function (p) { return { base: 'FT', sub: '' + p.k }; }, layouts: ['fattree', 'groups', 'circular', 'concentric', 'force'],
    gen: function (p) {
      var k = p.k, h = k / 2, nCore = h * h, withHosts = !!p.hosts, N = nCore + k * k + (withHosts ? k * h * h : 0);
      var E = [], labels = [], layerOf = new Array(N), groupOf = new Array(N), pod, a, e, j, t, i;
      for (i = 0; i < nCore; i++) { labels.push('c' + i); layerOf[i] = 0; groupOf[i] = -1; }
      for (pod = 0; pod < k; pod++) {
        for (a = 0; a < h; a++) { var ia = nCore + pod * k + a; labels.push('a' + pod + '.' + a); layerOf[ia] = 1; groupOf[ia] = pod; }
        for (e = 0; e < h; e++) { var ie = nCore + pod * k + h + e; labels.push('e' + pod + '.' + e); layerOf[ie] = 2; groupOf[ie] = pod; }
      }
      var hostBase = nCore + k * k;
      if (withHosts) for (pod = 0; pod < k; pod++) for (e = 0; e < h; e++) for (t = 0; t < h; t++) {
        var ih = hostBase + (pod * h + e) * h + t; labels.push('h' + pod + '.' + e + '.' + t); layerOf[ih] = 3; groupOf[ih] = pod;
      }
      for (pod = 0; pod < k; pod++) {
        for (a = 0; a < h; a++) {
          for (j = 0; j < h; j++) E.push([a * h + j, nCore + pod * k + a, 0]);
          for (e = 0; e < h; e++) E.push([nCore + pod * k + a, nCore + pod * k + h + e, 1]);
        }
        if (withHosts) for (e = 0; e < h; e++) for (t = 0; t < h; t++) E.push([nCore + pod * k + h + e, hostBase + (pod * h + e) * h + t, 2]);
      }
      return makeGraph({
        N: N, edges: E, labels: labels,
        kinds: [{ name: 'core–aggregation link' }, { name: 'aggregation–edge link' }, { name: 'edge–host link' }],
        meta: { fat: true, k: k, h: h, nCore: nCore, hosts: withHosts, layerOf: layerOf, layerNames: ['core', 'aggregation', 'edge', 'host'], groupOf: groupOf, groupName: 'pod' }
      });
    }
  });

  reg({
    id: 'dragonfly', group: G_DC, name: 'Dragonfly', ref: 'Kim, Dally, Scott and Abts, 2008',
    desc: 'a·h + 1 groups of a routers; routers inside a group form a clique, and every pair of groups is joined by one global link (h per router).',
    formula: { N: 'a(ah + 1)', deg: 'a − 1 + h', diam: '3' },
    params: [{ k: 'a', label: 'a', min: 2, max: 16, def: 4, step: 1 }, { k: 'h', label: 'h', min: 1, max: 8, def: 2, step: 1 }],
    size: function (p) { return p.a * (p.a * p.h + 1); },
    title: function (p) { return { base: 'DF', text: '(' + p.a + ', ' + p.h + ')' }; }, layouts: ['groups', 'circular', 'concentric', 'force'],
    gen: function (p) {
      var a = p.a, h = p.h, G = a * h + 1, N = a * G, E = [], labels = [], groupOf = [], g, r, r2, d;
      for (g = 0; g < G; g++) for (r = 0; r < a; r++) {
        labels.push(g + '.' + r); groupOf.push(g);
        for (r2 = r + 1; r2 < a; r2++) E.push([g * a + r, g * a + r2, 0]);
      }
      for (g = 0; g < G; g++) for (d = 1; d < G; d++) E.push([g * a + Math.floor((d - 1) / h), ((g + d) % G) * a + Math.floor((G - d - 1) / h), 1]);
      return makeGraph({ N: N, edges: E, labels: labels, kinds: [{ name: 'local link' }, { name: 'global link' }], meta: { dragonfly: true, a: a, h: h, G: G, groupOf: groupOf, groupName: 'group' } });
    }
  });

  /* existing bit-string and permutation families can also be drawn as recursive blocks */
  ['hypercube', 'folded', 'enhanced', 'crossed', 'mobius', 'twisted', 'ltq', 'augmented', 'fibonacci', 'debruijn', 'shuffle', 'star', 'pancake', 'bubble'].forEach(function (id) {
    if (REG[id].layouts.indexOf('groups') < 0) REG[id].layouts = REG[id].layouts.concat(['groups']);
  });

  /* ------------------------------------------------------------------ groups (blocks of the recursive construction) */
  function groupInfo(g, p) {
    var N = g.N, raw = new Int32Array(N).fill(-1), v, info = { kind: '', fixed: true, maxP: 0, p: 0 }, labelOf = function (k) { return '' + k; };
    if (g.meta && g.meta.groupOf) {
      for (v = 0; v < N; v++) raw[v] = g.meta.groupOf[v];
      var nm = g.meta.groupName || 'group'; labelOf = function (k) { return nm + ' ' + k; }; info.kind = 'named';
    } else if (g.bits && g.val && g.bits >= 2) {
      var n = g.bits, pp = Math.max(1, Math.min(n - 1, p || 1)); info.fixed = false; info.maxP = n - 1; info.p = pp; info.kind = 'prefix';
      for (v = 0; v < N; v++) raw[v] = g.val[v] >> (n - pp);
      labelOf = function (k) { return bin(k, pp) + '∗'; };
    } else if (g.perm && g.meta.permN >= 3) {
      var pn = g.meta.permN; info.kind = 'suffix';
      for (v = 0; v < N; v++) raw[v] = g.perm[v][pn - 1];
      labelOf = function (k) { var s = ''; for (var i = 0; i < pn - 1; i++) s += '∗'; return s + k; };
    } else if (g.coords && g.meta && g.meta.n >= 2 && (g.meta.k || g.meta.q)) {
      var dn = g.meta.n; info.kind = 'prefix';
      for (v = 0; v < N; v++) raw[v] = g.coords[v][dn - 1];
      labelOf = function (k) { var s = '' + k; for (var i = 1; i < dn; i++) s += '∗'; return s; };
    } else return null;
    var keys = {}, list = [];
    for (v = 0; v < N; v++) if (raw[v] >= 0 && !(raw[v] in keys)) { keys[raw[v]] = 0; list.push(raw[v]); }
    list.sort(function (a, b) { return a - b; }); list.forEach(function (k, i) { keys[k] = i; });
    var of = new Int32Array(N); for (v = 0; v < N; v++) of[v] = raw[v] >= 0 ? keys[raw[v]] : -1;
    info.of = of; info.count = list.length; info.labels = list.map(labelOf);
    return info;
  }

  function layoutGroups(g, o) {
    o = o || {};
    var gi = groupInfo(g, o.gbits);
    if (!gi || gi.count < 2) return LAYOUTS.circular.fn(g, o);
    var G = gi.count, mem = [], loose = [], i, v, N = g.N;
    for (i = 0; i < G; i++) mem.push([]);
    for (v = 0; v < N; v++) if (gi.of[v] >= 0) mem[gi.of[v]].push(v); else loose.push(v);
    var local = new Array(N), radius = 1;
    function circle(list, order) {
      var m = list.length, r = Math.max(0.95, m * 0.9 / (2 * Math.PI));
      order.forEach(function (x, k) { var a = -Math.PI / 2 + 2 * Math.PI * k / m; local[x] = [r * Math.cos(a), r * Math.sin(a)]; });
      return m === 1 ? 0 : r;
    }
    var bitsLow = g.bits && gi.kind === 'prefix' ? g.bits - gi.p : 0;
    for (var gk = 0; gk < G; gk++) {
      var list = mem[gk], rg;
      if (bitsLow >= 1 && bitsLow <= 3 && g.val) {
        var cp = U.cubePos(bitsLow), mask = (1 << bitsLow) - 1, seenLow = {}, okc = true;
        list.forEach(function (x) { var lo = g.val[x] & mask; if (seenLow[lo]) okc = false; seenLow[lo] = 1; });
        if (okc) {
          var cx = 0, cy = 0; list.forEach(function (x) { var q = cp[g.val[x] & mask]; cx += q[0]; cy += -q[1]; }); cx /= list.length; cy /= list.length;
          rg = 0; list.forEach(function (x) { var q = cp[g.val[x] & mask]; local[x] = [q[0] - cx, -q[1] - cy]; rg = Math.max(rg, Math.hypot(local[x][0], local[x][1])); });
          radius = Math.max(radius, rg); continue;
        }
      }
      var order;
      if (g.bits && g.val && gi.kind === 'prefix') {
        var lowMask = (1 << Math.max(0, bitsLow)) - 1;
        order = list.slice().sort(function (a, b) { return U.invGray(g.val[a] & lowMask) - U.invGray(g.val[b] & lowMask); });
      } else {
        var bv = new Uint8Array(N).fill(1); list.forEach(function (x) { bv[x] = 0; });
        var hc = list.length >= 3 && list.length <= 200 ? Net.hamCycle(g, { bv: bv, ms: 120 }) : { status: 'none' };
        if (hc.status === 'found') order = hc.cycle;
        else {
          order = []; var seen = {}, q = [list[0]]; seen[list[0]] = 1;
          for (var h = 0; h < q.length; h++) { order.push(q[h]); g.adj[q[h]].forEach(function (w) { if (!seen[w] && gi.of[w] === gk) { seen[w] = 1; q.push(w); } }); }
          list.forEach(function (x) { if (!seen[x]) order.push(x); });
        }
      }
      radius = Math.max(radius, circle(list, order));
    }
    var centres = [], R = radius, a;
    if (G === 2) centres = [[-1.5 * R, 0], [1.5 * R, 0]];
    else if (G === 4) centres = [[-1.5 * R, -1.5 * R], [1.5 * R, -1.5 * R], [-1.5 * R, 1.5 * R], [1.5 * R, 1.5 * R]];
    else { var Rc = 1.6 * R / Math.sin(Math.PI / G); for (i = 0; i < G; i++) { a = -Math.PI / 2 + 2 * Math.PI * i / G; centres.push([Rc * Math.cos(a), Rc * Math.sin(a)]); } }
    var pos = new Array(N);
    for (i = 0; i < G; i++) mem[i].forEach(function (x) { pos[x] = [centres[i][0] + local[x][0], centres[i][1] + local[x][1]]; });
    if (loose.length) { var rl = Math.max(1, loose.length * 0.9 / (2 * Math.PI)); loose.forEach(function (x, k) { var a2 = -Math.PI / 2 + 2 * Math.PI * k / loose.length; pos[x] = [rl * Math.cos(a2), rl * Math.sin(a2)]; }); }
    return { pos: pos, radial: false, labelDir: 'out' };
  }

  function layoutFatTree(g) {
    var m = g.meta, k = m.k, h = m.h, nCore = m.nCore, pos = new Array(g.N), sp = m.hosts ? Math.max(1.5, h * 0.9) : 1.5, gap = sp * 0.9, podW = h * sp, pod, i, t;
    var total = k * podW + (k - 1) * gap, dy = Math.max(3, sp * 1.8);
    for (i = 0; i < nCore; i++) pos[i] = [(i + 0.5) / nCore * total, 0];
    for (pod = 0; pod < k; pod++) {
      var x0 = pod * (podW + gap);
      for (i = 0; i < h; i++) {
        pos[nCore + pod * k + i] = [x0 + (i + 0.5) * sp, dy];
        pos[nCore + pod * k + h + i] = [x0 + (i + 0.5) * sp, 2 * dy];
        if (m.hosts) for (t = 0; t < h; t++) pos[nCore + k * k + (pod * h + i) * h + t] = [x0 + (i + 0.5) * sp + (t - (h - 1) / 2) * (sp * 0.85 / h) * 1.0, 3 * dy];
      }
    }
    return { pos: pos, radial: false, labelDir: [0, -1] };
  }
  LAYOUTS.groups = { name: 'Recursive blocks', fn: layoutGroups };
  LAYOUTS.fattree = { name: 'Tiers', fn: layoutFatTree };

  /* ------------------------------------------------------------------ custom networks */
  reg({
    id: 'custom', group: G_CUSTOM, name: 'Custom network', ref: 'edge list or bit-string rule',
    desc: 'Your own graph: paste an edge list, or give a rule that lists the neighbours of a bit-string address.',
    formula: { N: '', deg: '', diam: '' },
    params: [], size: function () { return 3; },
    title: function (p) { return { base: (p && p.name) || 'G' }; }, layouts: ['circular', 'concentric', 'force', 'cube', 'levels', 'groups', 'std'],
    gen: function () { return makeGraph({ N: 3, edges: [[0, 1, 0], [1, 2, 0], [2, 0, 0]], labels: ['0', '1', '2'] }); }
  });

  function finishCustom(g, params) { g.id = 'custom'; g.def = REG.custom; g.params = params; return g; }

  /* Edge list: "u v" lines, "u-v", "u,v", "u -> v", or adjacency lines "u: v w x". Comments start with #, % or //. */
  function parseEdgeList(text, name) {
    var warnings = [], names = [], lines = String(text || '').split(/\r?\n/), pairs = [], loops = 0, i;
    function add(a, b) { pairs.push([a, b]); }
    function declare(x) { if (names.indexOf(x) < 0) names.push(x); }
    var seenName = Object.create(null);
    function touch(x) { if (!(x in seenName)) { seenName[x] = names.length; names.push(x); } }
    for (i = 0; i < lines.length; i++) {
      var line = lines[i].replace(/(#|%|\/\/).*$/, '').trim(); if (!line) continue;
      if (line.indexOf(':') >= 0) {
        var parts = line.split(':'), left = parts[0].trim(), right = parts.slice(1).join(':').trim().split(/[\s,;]+/).filter(Boolean);
        if (!left) return { error: 'Line ' + (i + 1) + ': nothing before the colon.' };
        touch(left); right.forEach(function (r) { touch(r); add(left, r); });
        continue;
      }
      line = line.replace(/\s*(<->|<-|->|--|–|—|=>)\s*/g, ' ');
      var tk = line.split(/[\s,;]+/).filter(Boolean);
      if (tk.length === 1 && /^[^\s-]+-[^\s-]+$/.test(tk[0])) tk = tk[0].split('-');
      if (tk.length === 1) { touch(tk[0]); continue; }
      touch(tk[0]); touch(tk[1]); add(tk[0], tk[1]);
      if (tk.length > 2 && !/^[-+]?[\d.]+(e[-+]?\d+)?$/i.test(tk[2])) warnings.push('Line ' + (i + 1) + ': only the first two names were used.');
    }
    if (!names.length) return { error: 'No vertices found. Enter one edge per line, for example “0 1”.' };
    var allInt = names.every(function (x) { return /^\d+$/.test(x); });
    var ordered = names.slice();
    if (allInt) ordered.sort(function (a, b) { return +a - +b; });
    if (ordered.length > Net.MAXN) return { error: 'The graph has ' + ordered.length + ' vertices; the studio draws at most ' + Net.MAXN + '.' };
    var idx = Object.create(null); ordered.forEach(function (x, k) { idx[x] = k; });
    var edges = [], dup = 0, seenE = Object.create(null);
    pairs.forEach(function (pr) {
      var a = idx[pr[0]], b = idx[pr[1]];
      if (a === b) { loops++; return; }
      var key = a < b ? a + ',' + b : b + ',' + a; if (seenE[key]) { dup++; return; } seenE[key] = 1;
      edges.push([a, b, 0]);
    });
    if (edges.length > 30000) return { error: 'The graph has more than 30,000 edges.' };
    if (loops) warnings.push(loops + ' self-loop' + (loops > 1 ? 's were' : ' was') + ' ignored.');
    if (dup) warnings.push(dup + ' repeated edge' + (dup > 1 ? 's were' : ' was') + ' merged.');
    var g = makeGraph({ N: ordered.length, edges: edges, labels: ordered, kinds: [{ name: 'edge' }], meta: { custom: 'list' } });
    if (Net.reachCount(g, null, null) < g.N) warnings.push('The graph is not connected.');
    return { g: finishCustom(g, { name: name || 'G', source: 'list' }), warnings: warnings };
  }

  /* ---- safe expression language for neighbour rules (no eval) ---- */
  var FUNCS = {
    bit: { n: 2, f: function (e, a) { return (a[0] >> a[1]) & 1; } },
    pop: { n: 1, f: function (e, a) { return pop(a[0] >>> 0); } },
    par: { n: 2, f: function (e, a) { return pop((a[0] & ((1 << a[1]) - 1)) >>> 0) & 1; } },
    rot: { n: 1, f: function (e, a) { return ((a[0] << 1) & ((1 << e.n) - 1)) | ((a[0] >> (e.n - 1)) & 1); } },
    rev: { n: 1, f: function (e, a) { var y = 0; for (var b = 0; b < e.n; b++) if ((a[0] >> b) & 1) y |= 1 << (e.n - 1 - b); return y; } },
    cq: { n: 2, f: function (e, a) { return Net.cqNeighbor(a[0], a[1]); } },
    min: { n: 2, f: function (e, a) { return Math.min(a[0], a[1]); } },
    max: { n: 2, f: function (e, a) { return Math.max(a[0], a[1]); } },
    abs: { n: 1, f: function (e, a) { return Math.abs(a[0]); } }
  };
  var VARS = { u: 1, i: 1, n: 1, N: 1, dims: 1 };
  var BINPREC = [['||'], ['&&'], ['|'], ['^'], ['&'], ['==', '!='], ['<', '<=', '>', '>='], ['<<', '>>'], ['+', '-'], ['*', '/', '%']];

  function tokenize(src) {
    var toks = [], i = 0, m, re = /\s*(0x[0-9a-fA-F]+|0b[01]+|\d+|[A-Za-z_]\w*|<<|>>|<=|>=|==|!=|&&|\|\||[-+*\/%&|^~!<>?:(),])/y;
    while (i < src.length) {
      if (/^\s*$/.test(src.slice(i))) break;
      re.lastIndex = i; m = re.exec(src);
      if (!m) throw new Error('Unexpected character “' + src.slice(i).trim().charAt(0) + '” at position ' + (i + 1));
      var t = m[1]; i = re.lastIndex;
      if (/^(0x|0b|\d)/.test(t)) toks.push({ t: 'num', v: t.indexOf('0b') === 0 ? parseInt(t.slice(2), 2) : Number(t) });
      else if (/^[A-Za-z_]/.test(t)) toks.push({ t: 'id', v: t });
      else toks.push({ t: 'op', v: t });
      if (toks.length > 800) throw new Error('The rule is too long.');
    }
    return toks;
  }

  function compileRule(src) {
    src = String(src || '');
    if (src.length > 3000) throw new Error('The rule is too long.');
    var toks = tokenize(src), pos = 0, depth = 0;
    function peek() { return toks[pos]; }
    function isOp(v) { var t = toks[pos]; return t && t.t === 'op' && t.v === v; }
    function need(v) { if (!isOp(v)) throw new Error('Expected “' + v + '”' + (toks[pos] ? ' but found “' + toks[pos].v + '”' : ' at the end of the rule')); pos++; }
    function cond() {
      var c = bin(0);
      if (isOp('?')) { pos++; var a = cond(); need(':'); var b = cond(); return function (e) { return c(e) !== 0 ? a(e) : b(e); }; }
      return c;
    }
    function bin(level) {
      if (level >= BINPREC.length) return unary();
      var left = bin(level + 1);
      for (;;) {
        var t = peek(), op = null;
        if (t && t.t === 'op' && BINPREC[level].indexOf(t.v) >= 0) op = t.v; else break;
        pos++; var right = bin(level + 1); left = mk(op, left, right);
      }
      return left;
    }
    function mk(op, a, b) {
      switch (op) {
        case '||': return function (e) { return (a(e) !== 0 || b(e) !== 0) ? 1 : 0; };
        case '&&': return function (e) { return (a(e) !== 0 && b(e) !== 0) ? 1 : 0; };
        case '|': return function (e) { return a(e) | b(e); };
        case '^': return function (e) { return a(e) ^ b(e); };
        case '&': return function (e) { return a(e) & b(e); };
        case '==': return function (e) { return a(e) === b(e) ? 1 : 0; };
        case '!=': return function (e) { return a(e) !== b(e) ? 1 : 0; };
        case '<': return function (e) { return a(e) < b(e) ? 1 : 0; };
        case '<=': return function (e) { return a(e) <= b(e) ? 1 : 0; };
        case '>': return function (e) { return a(e) > b(e) ? 1 : 0; };
        case '>=': return function (e) { return a(e) >= b(e) ? 1 : 0; };
        case '<<': return function (e) { return a(e) << b(e); };
        case '>>': return function (e) { return a(e) >> b(e); };
        case '+': return function (e) { return a(e) + b(e); };
        case '-': return function (e) { return a(e) - b(e); };
        case '*': return function (e) { return a(e) * b(e); };
        case '/': return function (e) { var y = b(e); if (y === 0) throw new Error('Division by zero'); return Math.trunc(a(e) / y); };
        default: return function (e) { var y = b(e); if (y === 0) throw new Error('Modulo by zero'); var r = a(e) % y; return r < 0 ? r + Math.abs(y) : r; };
      }
    }
    function unary() {
      if (++depth > 120) throw new Error('The rule is nested too deeply.');
      var r;
      if (isOp('-')) { pos++; var a = unary(); r = function (e) { return -a(e); }; }
      else if (isOp('+')) { pos++; r = unary(); }
      else if (isOp('!')) { pos++; var b = unary(); r = function (e) { return b(e) === 0 ? 1 : 0; }; }
      else if (isOp('~')) { pos++; var c = unary(); r = function (e) { return ~c(e); }; }
      else r = primary();
      depth--; return r;
    }
    function primary() {
      var t = toks[pos];
      if (!t) throw new Error('The rule ends early');
      pos++;
      if (t.t === 'num') { var v = t.v; return function () { return v; }; }
      if (t.t === 'op' && t.v === '(') { var inner = cond(); need(')'); return inner; }
      if (t.t === 'id') {
        if (isOp('(')) {
          var fn = FUNCS[t.v]; if (!fn) throw new Error('Unknown function “' + t.v + '”. Available: ' + Object.keys(FUNCS).join(', '));
          pos++; var args = [];
          if (!isOp(')')) { args.push(cond()); while (isOp(',')) { pos++; args.push(cond()); } }
          need(')');
          if (args.length !== fn.n) throw new Error(t.v + ' takes ' + fn.n + ' argument' + (fn.n > 1 ? 's' : ''));
          return function (e) { var vals = new Array(args.length); for (var q = 0; q < args.length; q++) vals[q] = args[q](e); return fn.f(e, vals); };
        }
        if (!VARS[t.v]) throw new Error('Unknown name “' + t.v + '”. Use u, i, n, N, dims.');
        var nm = t.v; return function (e) { return e[nm]; };
      }
      throw new Error('Unexpected “' + t.v + '”');
    }
    var f = cond();
    if (pos < toks.length) throw new Error('Unexpected “' + toks[pos].v + '” after the end of the expression');
    return f;
  }

  /* N = 2ⁿ vertices with n-bit addresses; the rule gives, for vertex u and index i < dims, one neighbour of u (negative = none). */
  function fromRule(o) {
    var n = Math.max(1, Math.min(10, o.n | 0)), dims = Math.max(1, Math.min(40, (o.dims || n) | 0)), warnings = [], f;
    try { f = compileRule(o.rule); } catch (err) { return { error: String(err.message || err) }; }
    var N = 1 << n, env = { u: 0, i: 0, n: n, N: N, dims: dims }, bad = null;
    var g = bitGraph(n, function (u) {
      var r = [];
      for (var i = 0; i < dims; i++) {
        env.u = u; env.i = i;
        var v;
        try { v = f(env); } catch (err) { if (!bad) bad = 'u = ' + u + ', i = ' + i + ': ' + (err.message || err); return r; }
        if (typeof v !== 'number' || v !== v) { if (!bad) bad = 'u = ' + u + ', i = ' + i + ': the rule did not give a number'; return r; }
        if (v < 0 || v === u) continue;
        if (v >= N) { if (!bad) bad = 'u = ' + u + ', i = ' + i + ' gives ' + v + ', outside 0…' + (N - 1); return r; }
        r.push([v, i]);
      }
      return r;
    }, dimKinds(dims));
    if (bad) return { error: 'The rule fails for ' + bad };
    if (g.asym > 0) warnings.push('The rule is not symmetric: ' + g.asym + ' link' + (g.asym > 1 ? 's have' : ' has') + ' no reverse. Both directions were added.');
    if (Net.reachCount(g, null, null) < g.N) warnings.push('The graph is not connected.');
    var used = {}; g.edges.forEach(function (e) { used[e[2]] = 1; });
    g.kinds = g.kinds.filter(function (k, ix) { return true; });
    return { g: finishCustom(g, { name: o.name || 'G', source: 'rule', n: n, dims: dims, rule: o.rule }), warnings: warnings };
  }

  var RULE_EXAMPLES = [
    { id: 'hypercube', name: 'Hypercube', n: 4, dims: 4, rule: 'u ^ (1 << i)' },
    { id: 'folded', name: 'Folded hypercube', n: 4, dims: 5, rule: 'i < n ? u ^ (1 << i) : u ^ (N - 1)' },
    { id: 'crossed', name: 'Crossed cube (Efe)', n: 4, dims: 4, rule: 'cq(u, i)' },
    { id: 'mobius', name: 'Möbius cube (type 0)', n: 4, dims: 4, rule: '(i < n - 1 && bit(u, i + 1)) ? u ^ ((2 << i) - 1) : u ^ (1 << i)' },
    { id: 'ltq', name: 'Locally twisted cube', n: 4, dims: 4, rule: 'u ^ (1 << i) ^ ((i >= 2 && (u & 1)) ? (1 << (i - 1)) : 0)' },
    { id: 'twisted', name: 'Twisted cube (n odd)', n: 5, dims: 5, rule: '(i % 2 == 1 && i + 1 < n && par(u, i) == 0) ? u ^ (3 << i) : u ^ (1 << i)' },
    { id: 'augmented', name: 'Augmented cube', n: 4, dims: 7, rule: 'i < n ? u ^ (1 << i) : u ^ ((2 << (i - n + 1)) - 1)' },
    { id: 'shuffle', name: 'Shuffle-exchange', n: 4, dims: 2, rule: 'i == 0 ? u ^ 1 : rot(u)' },
    { id: 'debruijn', name: 'de Bruijn', n: 4, dims: 2, rule: '(2 * u + i) % N' },
    { id: 'custom1', name: 'Hypercube with antipodal and rotation links', n: 4, dims: 6, rule: 'i < n ? u ^ (1 << i) : (i == n ? u ^ (N - 1) : rot(u))' }
  ];
  var LIST_EXAMPLE = '# one edge per line: two names separated by a space, comma or dash\n0 1\n1 2\n2 3\n3 0\n0 2\n';

  /* nothing here changes the numbers of the first part; export */
  Net.groupInfo = groupInfo; Net.parseEdgeList = parseEdgeList; Net.compileRule = compileRule; Net.fromRule = fromRule;
  Net.RULE_EXAMPLES = RULE_EXAMPLES; Net.LIST_EXAMPLE = LIST_EXAMPLE; Net.finishCustom = finishCustom;
  return Net;
});

/* Interconnect Studio — quadtree and trivalent (3-regular) graphs (fourth part of the engine). No DOM access. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./engine-nets.js'));
  else root.Net = factory(root.Net);
})(typeof self !== 'undefined' ? self : this, function (Net) {
  'use strict';

  var reg = Net.reg, REG = Net.REG, GROUPS = Net.GROUPS, LAYOUTS = Net.LAYOUTS, makeGraph = Net.makeGraph;
  var G_TREE = GROUPS[4], G_TRI = 'Trivalent graphs';
  GROUPS.splice(GROUPS.indexOf('Custom'), 0, G_TRI);

  /* ------------------------------------------------------------------ quadtree */
  var QUAD = ['north-west child', 'north-east child', 'south-west child', 'south-east child'];
  reg({
    id: 'quadtree', group: G_TREE, name: 'Quadtree', ref: 'Finkel and Bentley, 1974',
    desc: 'Complete 4-ary tree of height h: every internal vertex has four children, one for each quadrant of its square. Vertices are numbered level by level from 1; vertex i has children 4i−2, 4i−1, 4i and 4i+1.',
    formula: { N: '(4ʰ⁺¹ − 1)/3', deg: '≤ 5', diam: '2h' },
    params: [{ k: 'h', label: 'h', min: 1, max: 5, def: 2, step: 1 }], size: function (p) { return (Math.pow(4, p.h + 1) - 1) / 3; },
    title: function (p) { return { base: 'QT', sub: '' + p.h }; }, layouts: ['tree', 'radial', 'concentric', 'force'],
    gen: function (p) {
      var N = (Math.pow(4, p.h + 1) - 1) / 3, E = [], labels = [], i, c;
      for (i = 0; i < N; i++) {
        labels.push('' + (i + 1));
        for (c = 0; c < 4; c++) if (4 * i + 1 + c < N) E.push([i, 4 * i + 1 + c, c]);
      }
      return makeGraph({ N: N, edges: E, labels: labels, kinds: QUAD.map(function (n) { return { name: n }; }), meta: { h: p.h, arity: 4 } });
    }
  });

  /* Radial tree: root in the middle, one ring per level, leaves spread evenly over the circle. */
  function layoutRadial(g) {
    var h = g.meta.h, d = g.meta.arity || 2, N = g.N, leaves = Math.pow(d, h), first = (leaves - 1) / (d - 1), ang = new Array(N), lvl = new Array(N), pos = new Array(N), i, c, s;
    var start = 0, size = 1;
    for (var l = 0; l <= h; l++) { for (i = start; i < start + size && i < N; i++) lvl[i] = l; start += size; size *= d; }
    for (i = N - 1; i >= 0; i--) {
      if (lvl[i] === h) ang[i] = -Math.PI / 2 + 2 * Math.PI * (i - first + 0.5) / leaves;
      else { s = 0; for (c = 1; c <= d; c++) s += ang[d * i + c]; ang[i] = s / d; }
    }
    var rOut = Math.max(h * 1.7, leaves * 1.25 / (2 * Math.PI)), rho = rOut / h;
    for (i = 0; i < N; i++) pos[i] = lvl[i] === 0 ? [0, 0] : [lvl[i] * rho * Math.cos(ang[i]), lvl[i] * rho * Math.sin(ang[i])];
    return { pos: pos, radial: false, center: [0, 0], labelDir: 'out' };
  }
  LAYOUTS.radial = { name: 'Radial tree', fn: layoutRadial };
  REG.bintree.layouts = ['tree', 'radial', 'circular', 'concentric', 'force'];
  (function () { var o = Net.ORDER, k = o.indexOf('quadtree'); o.splice(k, 1); o.splice(o.indexOf('bintree') + 1, 0, 'quadtree'); })();

  /* ------------------------------------------------------------------ trivalent graphs */
  /* LCF notation: a Hamiltonian cycle 0..n-1, and vertex i also joined to i + code[i mod k]. */
  function lcfGraph(codes, rep, meta) {
    var k = codes.length, n = k * rep, E = [], labels = [], i, j;
    for (i = 0; i < n; i++) { labels.push('' + i); E.push([i, (i + 1) % n, 0]); }
    for (i = 0; i < n; i++) { j = (((i + codes[i % k]) % n) + n) % n; E.push([i, j, 1]); }
    return makeGraph({ N: n, edges: E, labels: labels, kinds: [{ name: 'cycle edge' }, { name: 'chord' }], meta: meta || { std: 'circular' } });
  }
  function rep(a, t) { var r = []; for (var i = 0; i < t; i++) r = r.concat(a); return r; }

  function petersen() {
    var E = [], labels = [], i;
    for (i = 0; i < 5; i++) labels.push('u' + i);
    for (i = 0; i < 5; i++) labels.push('v' + i);
    for (i = 0; i < 5; i++) { E.push([i, (i + 1) % 5, 0]); E.push([i, 5 + i, 1]); E.push([5 + i, 5 + (i + 2) % 5, 2]); }
    return makeGraph({ N: 10, edges: E, labels: labels, kinds: [{ name: 'outer cycle' }, { name: 'spoke' }, { name: 'inner pentagram' }], meta: { std: 'polygons', n: 5, k: 2 } });
  }
  /* Coxeter graph: the 28 triples of a 7-set that are not lines of the Fano plane, adjacent when disjoint. */
  function coxeter() {
    var lines = {}, i, a, b, c, list = [], labels = [], E = [];
    for (i = 0; i < 7; i++) lines[[i, (i + 1) % 7, (i + 3) % 7].sort(function (x, y) { return x - y; }).join('')] = 1;
    for (a = 0; a < 7; a++) for (b = a + 1; b < 7; b++) for (c = b + 1; c < 7; c++) { var key = '' + a + b + c; if (!lines[key]) { list.push([a, b, c]); labels.push(key); } }
    for (i = 0; i < list.length; i++) for (var j = i + 1; j < list.length; j++) {
      var u = list[i], v = list[j];
      if (u.every(function (x) { return v.indexOf(x) < 0; })) E.push([i, j, 0]);
    }
    /* the cyclic shift i -> i + 1 (mod 7) has four orbits of seven vertices; each orbit is a ring */
    var orbit = [], shift = [], reps = 0, idx = {}, RAD = [0.22, 0.47, 0.82, 0.97], TURN = [0, 0.01, 0.98, 0.03], pos = [];
    labels.forEach(function (l, k) { idx[l] = k; orbit.push(-1); shift.push(0); });
    for (i = 0; i < list.length; i++) if (orbit[i] < 0) {
      for (var s = 0; s < 7; s++) { var j2 = idx[list[i].map(function (x) { return (x + s) % 7; }).sort(function (x, y) { return x - y; }).join('')]; orbit[j2] = reps; shift[j2] = s; }
      reps++;
    }
    for (i = 0; i < list.length; i++) { var an = -Math.PI / 2 + 2 * Math.PI * (shift[i] + TURN[orbit[i]]) / 7; pos.push([RAD[orbit[i]] * Math.cos(an), RAD[orbit[i]] * Math.sin(an)]); }
    return makeGraph({ N: list.length, edges: E, labels: labels, kinds: [{ name: 'disjoint triples' }], meta: { std: 'pos', pos: pos } });
  }

  /* name: caption and slider text; n: vertices (for the slider and for matching sizes) */
  var CAT = [
    { name: 'Complete graph K4', n: 4, make: function () { return lcfGraph([2], 4, { std: 'tutte' }); } },
    { name: 'Utility graph K3,3', n: 6, make: function () { return lcfGraph([3, -3], 3); } },
    { name: 'Petersen graph', n: 10, make: petersen },
    { name: 'Franklin graph', n: 12, make: function () { return lcfGraph([5, -5], 6); } },
    { name: 'Frucht graph', n: 12, make: function () { return lcfGraph([-5, -2, -4, 2, 5, -2, 2, 5, -2, -5, 4, 2], 1, { std: 'tutte' }); } },
    { name: 'Heawood graph', n: 14, make: function () { return lcfGraph([5, -5], 7); } },
    { name: 'Möbius–Kantor graph', n: 16, make: function () { return lcfGraph([5, -5], 8); } },
    { name: 'Pappus graph', n: 18, make: function () { return lcfGraph([5, 7, -7, 7, -7, -5], 3); } },
    { name: 'Desargues graph', n: 20, make: function () { return lcfGraph([5, -5, 9, -9], 5); } },
    { name: 'Dodecahedron', n: 20, make: function () { return lcfGraph([10, 7, 4, -4, -7, 10, -4, 7, -7, 4], 2, { std: 'tutte' }); } },
    { name: 'Nauru graph', n: 24, make: function () { return lcfGraph([5, -9, 7, -7, 9, -5], 4); } },
    { name: 'McGee graph', n: 24, make: function () { return lcfGraph([12, 7, -7], 8); } },
    { name: 'Coxeter graph', n: 28, make: coxeter },
    { name: 'Tutte–Coxeter graph', n: 30, make: function () { return lcfGraph([-13, -9, 7, -7, 9, 13], 5); } },
    { name: 'Gray graph', n: 54, make: function () { return lcfGraph([-25, 7, -7, 13, -13, 25], 9); } },
    { name: 'Foster graph', n: 90, make: function () { return lcfGraph([17, -9, 37, -37, 9, -17], 15); } }
  ];
  var CAT_NAMES = CAT.map(function (c) { return c.name; });

  reg({
    id: 'cubic', group: G_TRI, name: 'Named trivalent graph', ref: 'LCF notation: Frucht, 1976; Foster census',
    desc: 'Well-known 3-regular graphs. Most are drawn from their LCF notation: a Hamiltonian cycle on the circle and one chord per vertex.',
    formula: { N: '', deg: '3', diam: '' }, sym: { base: 'CG' },
    params: [{ k: 'g', label: 'graph', min: 1, max: CAT.length, def: 6, step: 1, names: CAT_NAMES }],
    size: function (p) { return CAT[p.g - 1].n; },
    title: function (p) { return { name: CAT[p.g - 1].name, base: '' }; }, layouts: ['std', 'circular', 'concentric', 'force'],
    gen: function (p) { return CAT[p.g - 1].make(); }
  });

  /* circular ladder (prism) and Möbius ladder */
  reg({
    id: 'ladder', group: G_TRI, name: 'Circular and Möbius ladder', ref: 'prism graph; Guy and Harary, 1967',
    desc: 'Two n-cycles joined by n rungs (twist 0), or one 2n-cycle with a link between opposite vertices (twist 1, the Möbius ladder).',
    formula: { N: '2n', deg: '3', diam: '⌊n/2⌋ + 1 (circular), ⌈n/2⌉ (Möbius)' },
    params: [{ k: 'n', label: 'n', min: 3, max: 512, def: 6, step: 1 }, { k: 'twist', label: 'twist', min: 0, max: 1, def: 0, step: 1, names: ['circular', 'Möbius'] }],
    size: function (p) { return 2 * p.n; },
    title: function (p) { return p.twist ? { name: 'Möbius ladder', base: 'M', sub: '' + p.n } : { name: 'Circular ladder', base: 'CL', sub: '' + p.n }; }, layouts: ['std', 'circular', 'concentric', 'force'],
    gen: function (p) {
      var n = p.n, E = [], labels = [], i;
      for (i = 0; i < 2 * n; i++) labels.push('' + i);
      if (p.twist) {
        for (i = 0; i < 2 * n; i++) { E.push([i, (i + 1) % (2 * n), 0]); if (i < n) E.push([i, i + n, 1]); }
        return makeGraph({ N: 2 * n, edges: E, labels: labels, kinds: [{ name: 'rim edge' }, { name: 'rung' }], meta: { std: 'circular', n: n, twist: 1 } });
      }
      for (i = 0; i < n; i++) { E.push([i, (i + 1) % n, 0]); E.push([n + i, n + (i + 1) % n, 0]); E.push([i, n + i, 1]); }
      return makeGraph({ N: 2 * n, edges: E, labels: labels, kinds: [{ name: 'rail edge' }, { name: 'rung' }], meta: { std: 'polygons', n: n, twist: 0 } });
    }
  });

  /* honeycomb torus: hexagonal lattice drawn as a brick wall, wrapped in both directions */
  reg({
    id: 'honeycomb', group: G_TRI, name: 'Honeycomb torus', ref: 'hexagonal torus; Stojmenovic, 1997',
    desc: 'Vertex (r, c) is joined to its two horizontal neighbours, and vertically to the row below when r + c is even. Both directions wrap around, so every face is a hexagon.',
    formula: { N: 'r·c', deg: '3', diam: '' },
    params: [{ k: 'r', label: 'rows', min: 4, max: 64, def: 4, step: 2, parity: 'even' }, { k: 'c', label: 'columns', min: 4, max: 64, def: 6, step: 2, parity: 'even' }],
    size: function (p) { return p.r * p.c; },
    title: function (p) { return { base: 'HT', text: '(' + p.r + ', ' + p.c + ')' }; }, layouts: ['std', 'circular', 'concentric', 'force'],
    gen: function (p) {
      var R = p.r, C = p.c, E = [], labels = [], r, c;
      for (r = 0; r < R; r++) for (c = 0; c < C; c++) {
        var id = r * C + c; labels.push(r + ',' + c);
        E.push([id, r * C + (c + 1) % C, 0, c === C - 1 ? 1 : 0]);
        if ((r + c) % 2 === 0) E.push([id, ((r + 1) % R) * C + c, 1, r === R - 1 ? 1 : 0]);
      }
      return makeGraph({ N: R * C, edges: E, labels: labels, kinds: [{ name: 'horizontal link' }, { name: 'vertical link' }], meta: { std: 'brick', R: R, C: C } });
    }
  });

  /* random 3-regular graph: configuration model, retried until it is simple and connected */
  function randomCubic(n, seed) {
    var rnd = Net.rng(seed * 7919 + n * 104729), tries, i, j, k;
    for (tries = 0; tries < 4000; tries++) {
      var stubs = []; for (i = 0; i < n; i++) stubs.push(i, i, i);
      for (i = stubs.length - 1; i > 0; i--) { j = Math.floor(rnd() * (i + 1)); k = stubs[i]; stubs[i] = stubs[j]; stubs[j] = k; }
      var seen = {}, E = [], ok = true;
      for (i = 0; i < stubs.length && ok; i += 2) {
        var a = Math.min(stubs[i], stubs[i + 1]), b = Math.max(stubs[i], stubs[i + 1]);
        if (a === b || seen[a * n + b]) ok = false; else { seen[a * n + b] = 1; E.push([a, b, 0]); }
      }
      if (!ok) continue;
      var adj = []; for (i = 0; i < n; i++) adj.push([]);
      E.forEach(function (e) { adj[e[0]].push(e[1]); adj[e[1]].push(e[0]); });
      var vis = new Uint8Array(n), q = [0], h = 0; vis[0] = 1;
      while (h < q.length) { var u = q[h++]; adj[u].forEach(function (w) { if (!vis[w]) { vis[w] = 1; q.push(w); } }); }
      if (q.length === n) return E;
    }
    /* never reached in practice: fall back to the Möbius ladder */
    var F = []; for (i = 0; i < n; i++) { F.push([i, (i + 1) % n, 0]); if (i < n / 2) F.push([i, i + n / 2, 0]); }
    return F;
  }
  reg({
    id: 'randcubic', group: G_TRI, name: 'Random trivalent graph', ref: 'configuration model, Bollobás, 1980',
    desc: 'A uniformly random 3-regular graph on n vertices (simple and connected). The same n and seed always give the same graph.',
    formula: { N: 'n', deg: '3', diam: '' },
    params: [{ k: 'n', label: 'n', min: 4, max: 2000, def: 20, step: 2, parity: 'even' }, { k: 'seed', label: 'seed', min: 1, max: 99, def: 1, step: 1 }],
    size: function (p) { return p.n; },
    title: function (p) { return { base: 'RC', text: '(' + p.n + ', ' + p.seed + ')' }; }, layouts: ['force', 'concentric', 'circular'],
    gen: function (p) {
      var labels = []; for (var i = 0; i < p.n; i++) labels.push('' + i);
      return makeGraph({ N: p.n, edges: randomCubic(p.n, p.seed), labels: labels, kinds: [{ name: 'edge' }], meta: { std: 'concentric' } });
    }
  });

  /* standard drawing: whatever the graph carries as its customary picture */
  function layoutBrick(g) {
    var R = g.meta.R, C = g.meta.C, pos = new Array(g.N), r, c, w = Math.sqrt(3) / 2;
    for (r = 0; r < R; r++) for (c = 0; c < C; c++) pos[r * C + c] = [c * w, 1.5 * r + ((r + c) % 2 === 0 ? 0 : -0.5)];
    var bend = new Float64Array(g.E);
    g.edges.forEach(function (e, id) {
      if (!e[3]) return;
      bend[id] = Net._.bendToward(pos[e[0]], pos[e[1]], e[2] === 0 ? [0, -1] : [-1, 0], e[2] === 0 ? 1.0 : 0.7);
    });
    return { pos: pos, radial: false, bend: bend, labelDir: [0, -1] };
  }
  /* Tutte's barycentric drawing of a planar 3-connected graph: one cycle is the outer face, every other vertex sits at the mean of its neighbours.
     Short cycles are tried as the outer face; the drawing with no crossings and the largest gap between vertices wins. */
  function tutteFor(g, cyc, iters) {
    var N = g.N, px = new Float64Array(N), py = new Float64Array(N), fixed = new Uint8Array(N), i, it, w;
    cyc.forEach(function (v, k) { var an = -Math.PI / 2 + 2 * Math.PI * k / cyc.length; px[v] = Math.cos(an); py[v] = Math.sin(an); fixed[v] = 1; });
    for (it = 0; it < iters; it++) {
      for (w = 0; w < N; w++) {
        if (fixed[w]) continue;
        var sx = 0, sy = 0, nb = g.adj[w];
        for (i = 0; i < nb.length; i++) { sx += px[nb[i]]; sy += py[nb[i]]; }
        px[w] = sx / nb.length; py[w] = sy / nb.length;
      }
    }
    var pos = new Array(N); for (i = 0; i < N; i++) pos[i] = [px[i], py[i]];
    return pos;
  }
  function crossings(g, pos) {
    var c = 0, i, j, d = function (a, b, q) { return (b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]); };
    for (i = 0; i < g.E; i++) for (j = i + 1; j < g.E; j++) {
      var e = g.edges[i], f = g.edges[j];
      if (e[0] === f[0] || e[0] === f[1] || e[1] === f[0] || e[1] === f[1]) continue;
      var p1 = pos[e[0]], p2 = pos[e[1]], p3 = pos[f[0]], p4 = pos[f[1]];
      if (d(p3, p4, p1) * d(p3, p4, p2) < -1e-12 && d(p1, p2, p3) * d(p1, p2, p4) < -1e-12) c++;
    }
    return c;
  }
  function layoutTutte(g) {
    var N = g.N, cands = [], known = {}, s, i, girth = 1e9;
    for (s = 0; s < N; s++) {
      var dist = new Int32Array(N).fill(-1), par = new Int32Array(N).fill(-1), q = [s]; dist[s] = 0;
      for (var h = 0; h < q.length; h++) {
        var u = q[h], a = g.adj[u];
        for (i = 0; i < a.length; i++) {
          var v = a[i];
          if (dist[v] < 0) { dist[v] = dist[u] + 1; par[v] = u; q.push(v); }
          else if (v !== par[u] && dist[v] >= dist[u]) {
            var len = dist[u] + dist[v] + 1; if (len < girth) girth = len;
            if (len > girth + 3 || cands.length >= 80) continue;
            var A = [], seen = {}, x = u, B = [], y = v;
            while (x >= 0) { A.push(x); seen[x] = A.length; x = par[x]; }
            while (y >= 0 && !seen[y]) { B.push(y); y = par[y]; }
            var cyc = A.slice(0, seen[y]).concat(B.reverse()), key = cyc.slice().sort(function (m, n) { return m - n; }).join(',');
            if (!known[key]) { known[key] = 1; cands.push(cyc); }
          }
        }
      }
    }
    if (!cands.length) return LAYOUTS.circular.fn(g, {});
    var bestCyc = null, bestScore = null;
    cands.forEach(function (cyc) {
      var pos = tutteFor(g, cyc, 300), md = 1e9, j;
      for (i = 0; i < N; i++) for (j = i + 1; j < N; j++) md = Math.min(md, Math.hypot(pos[i][0] - pos[j][0], pos[i][1] - pos[j][1]));
      var sc = [crossings(g, pos), -md];
      if (!bestScore || sc[0] < bestScore[0] || (sc[0] === bestScore[0] && sc[1] < bestScore[1] - 1e-9)) { bestScore = sc; bestCyc = cyc; }
    });
    return { pos: tutteFor(g, bestCyc, 3000), radial: false, center: [0, 0], labelDir: 'out' };
  }

  LAYOUTS.std = {
    name: 'Standard drawing',
    fn: function (g, o) {
      var m = g.meta || {};
      if (m.std === 'polygons') { var r = LAYOUTS.petersen.fn(g, o); r.labelDir = 'out'; return r; }
      if (m.std === 'brick') return layoutBrick(g);
      if (m.std === 'tutte') return layoutTutte(g);
      if (m.std === 'pos') return { pos: m.pos, radial: false, center: [0, 0], labelDir: 'out' };
      if (m.std === 'concentric') return LAYOUTS.concentric.fn(g, o);
      return LAYOUTS.circular.fn(g, o);
    }
  };

  Net.CATALOGUE = CAT;
  return Net;
});
/* Interconnect Studio — research tools (fifth part of the engine): path and cycle embeddings, symmetry,
   worst-case fault tolerance, wide diameter and network summaries. No DOM access.
   Every positive answer is a witness that can be checked; 'none' is returned only after an exhaustive search. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./engine-tri.js'));
  else root.Net = factory(root.Net);
})(typeof self !== 'undefined' ? self : this, function (Net) {
  'use strict';
  var now = Net.now, rng = Net.rng;

  /* ------------------------------------------------------------------ the fault-free part of a graph */
  function subGraph(g, bv, be) {
    var N = g.N, nb = new Array(N), A = new Uint8Array(N * N), act = [], v, j, E = 0;
    for (v = 0; v < N; v++) {
      nb[v] = [];
      if (bv && bv[v]) continue;
      act.push(v);
      var a = g.adj[v], ie = g.inc[v];
      for (j = 0; j < a.length; j++) {
        if ((bv && bv[a[j]]) || (be && be[ie[j]])) continue;
        nb[v].push(a[j]); A[v * N + a[j]] = 1; E++;
      }
    }
    var col = new Int8Array(N).fill(-1), bip = true;
    act.forEach(function (s) {
      if (col[s] >= 0) return;
      var q = [s]; col[s] = 0;
      for (var h = 0; h < q.length; h++) nb[q[h]].forEach(function (w) {
        if (col[w] < 0) { col[w] = 1 - col[q[h]]; q.push(w); } else if (col[w] === col[q[h]]) bip = false;
      });
    });
    return { N: N, M: act.length, E: E / 2, act: act, nb: nb, A: A, col: bip ? col : null };
  }
  function cloneSub(s) { return { N: s.N, M: s.M, E: s.E, act: s.act.slice(), nb: s.nb.map(function (l) { return l.slice(); }), A: s.A.slice(), col: s.col }; }
  function dropEdge(s, u, v) {
    var i = s.nb[u].indexOf(v); if (i < 0) return;
    s.nb[u].splice(i, 1); s.nb[v].splice(s.nb[v].indexOf(u), 1); s.A[u * s.N + v] = 0; s.A[v * s.N + u] = 0; s.E--;
  }
  function dropVertex(s, v) {
    s.nb[v].slice().forEach(function (w) { dropEdge(s, v, w); });
    var i = s.act.indexOf(v); if (i >= 0) { s.act.splice(i, 1); s.M--; }
  }
  function colourCounts(s) { var c = [0, 0]; s.act.forEach(function (v) { c[s.col[v]]++; }); return c; }
  function distFrom(s, t) {
    var d = new Int32Array(s.N).fill(-1), q = [t]; d[t] = 0;
    for (var h = 0; h < q.length; h++) { var l = s.nb[q[h]]; for (var i = 0; i < l.length; i++) if (d[l[i]] < 0) { d[l[i]] = d[q[h]] + 1; q.push(l[i]); } }
    return d;
  }
  function shuffle(a, rnd) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

  /* ------------------------------------------------------------------ independent checks */
  function checkPath(g, p, bv, be) {
    var seen = new Uint8Array(g.N);
    for (var i = 0; i < p.length; i++) {
      var u = p[i];
      if (!(u >= 0 && u < g.N) || seen[u] || (bv && bv[u])) return false;
      seen[u] = 1;
      if (i) { var e = g.edgeId(p[i - 1], u); if (e < 0 || (be && be[e])) return false; }
    }
    return true;
  }
  function checkCycle(g, c, bv, be) {
    if (c.length < 3 || !checkPath(g, c, bv, be)) return false;
    var e = g.edgeId(c[c.length - 1], c[0]);
    return e >= 0 && !(be && be[e]);
  }

  /* ------------------------------------------------------------------ a path with a given number of vertices */
  /* Exhaustive depth-first search with sound pruning only, so that finishing without a path is a proof. */
  function dfsPath(sub, s, t, len, budget, rnd, deadline) {
    var N = sub.N, nb = sub.nb, A = sub.A, vis = new Uint8Array(N), path = [s], nodes = 0, aborted = false;
    var dist = new Int32Array(N), q = new Int32Array(N), deg = new Int32Array(N), gone = new Uint8Array(N), stack = new Int32Array(N), key = new Float64Array(N);
    var unused = sub.M - 2, every = N <= 160 ? 1 : 4; /* unvisited active vertices other than t */
    vis[s] = 1;
    function candidates(head, need) {
      var slack = unused - need, i, j, l, x, w;
      if (slack < 0) return null;
      var full = slack <= 6 || need <= 24 || path.length % every === 0, cand = [];
      if (full) {
        dist.fill(-1); gone.fill(0); dist[t] = 0; q[0] = t; var qt = 1;
        for (var h = 0; h < qt; h++) {
          x = q[h]; l = nb[x];
          for (i = 0; i < l.length; i++) { w = l[i]; if (dist[w] < 0 && !vis[w]) { dist[w] = dist[x] + 1; q[qt++] = w; } }
        }
        if (qt - 1 < need) return null;
        if (slack <= 6 || len === sub.M) {
          /* an inner vertex of the rest of the path needs two usable neighbours */
          var lost = unused - (qt - 1), top = 0;
          for (i = 1; i < qt; i++) {
            x = q[i]; l = nb[x]; var d = 0;
            for (j = 0; j < l.length; j++) { w = l[j]; if (w === head || w === t || (!vis[w] && dist[w] >= 0)) d++; }
            deg[x] = d; if (d < 2) { gone[x] = 1; stack[top++] = x; }
          }
          while (top) {
            x = stack[--top]; lost++; l = nb[x];
            for (j = 0; j < l.length; j++) { w = l[j]; if (w !== t && !vis[w] && dist[w] >= 0 && !gone[w] && --deg[w] < 2) { gone[w] = 1; stack[top++] = w; } }
          }
          if (lost > slack) return null;
        }
      }
      var forced = -1;
      l = nb[head];
      for (i = 0; i < l.length; i++) {
        w = l[i];
        if (vis[w] || w === t) continue;
        if (full) {
          if (dist[w] < 1 || dist[w] > need || gone[w]) continue;
          if (slack === 0 && len === sub.M && deg[w] === 2) { if (forced >= 0) return null; forced = w; }
        }
        cand.push(w);
      }
      if (forced >= 0) return [forced];
      if (slack <= Math.max(2, len >> 3)) {
        for (i = 0; i < cand.length; i++) {
          l = nb[cand[i]]; var c = 0;
          for (j = 0; j < l.length; j++) if (!vis[l[j]]) c++;
          key[cand[i]] = c + rnd();
        }
        cand.sort(function (a, b) { return key[a] - key[b]; });
      } else shuffle(cand, rnd);
      return cand.length ? cand : null;
    }
    function rec(head) {
      var need = len - path.length - 1;
      if (need === 0) { if (A[head * N + t]) { path.push(t); return true; } return false; }
      var cand = candidates(head, need); if (!cand) return false;
      for (var k = 0; k < cand.length; k++) {
        if (++nodes > budget || ((nodes & 63) === 0 && now() > deadline)) { aborted = true; return false; }
        var c = cand[k];
        vis[c] = 1; path.push(c); unused--;
        if (rec(c)) return true;
        vis[c] = 0; path.pop(); unused++;
        if (aborted) return false;
      }
      return false;
    }
    if (rec(s)) return { status: 'found', path: path };
    return { status: aborted ? 'unknown' : 'none' };
  }

  /* Pósa rotation and extension with the start fixed: fast for long paths, proves nothing when it fails. */
  function rotationPath(sub, s, t, len, budget, rnd, deadline) {
    var N = sub.N, nb = sub.nb, A = sub.A, path = new Int32Array(len), pos = new Int32Array(N).fill(-1), k = 1, target = len - 1;
    path[0] = s; pos[s] = 0;
    for (var it = 0; it < budget; it++) {
      if ((it & 255) === 0 && now() > deadline) return null;
      var head = path[k - 1], l = nb[head], i, j, w;
      if (k === target && A[head * N + t]) { path[k] = t; return Array.prototype.slice.call(path); }
      if (k < target) {
        var best = -1, bs = 1e9;
        for (i = 0; i < l.length; i++) {
          w = l[i]; if (pos[w] >= 0 || w === t) continue;
          var lw = nb[w], c = 0;
          for (j = 0; j < lw.length; j++) if (pos[lw[j]] < 0) c++;
          c += rnd(); if (c < bs) { bs = c; best = w; }
        }
        if (best >= 0) { pos[best] = k; path[k++] = best; continue; }
      } else if (k >= 2 && target < sub.M - 1 && rnd() < 0.5) {
        /* exchange the end vertex for an unused one next to its predecessor */
        var lp = nb[path[k - 2]], pick = -1, seen = 0;
        for (i = 0; i < lp.length; i++) {
          w = lp[i]; if (pos[w] >= 0 || w === t) continue;
          if (A[w * N + t]) { pick = w; break; }
          if (rnd() * ++seen < 1) pick = w;
        }
        if (pick >= 0) { pos[head] = -1; path[k - 1] = pick; pos[pick] = k - 1; continue; }
      }
      var at = -1, n = 0;
      for (i = 0; i < l.length; i++) { w = l[i]; if (pos[w] >= 0 && pos[w] < k - 2 && rnd() * ++n < 1) at = pos[w]; }
      if (at >= 0) {
        for (var a = at + 1, b = k - 1; a < b; a++, b--) { var tmp = path[a]; path[a] = path[b]; path[b] = tmp; pos[path[a]] = a; pos[path[b]] = b; }
      } else if (k > 1) { pos[head] = -1; k--; }
    }
    return null;
  }

  /* A path of exactly len vertices from s to t: { status: 'found', path } | { status: 'none' } (proved) | { status: 'unknown' }. */
  function findPath(sub, s, t, len, o) {
    o = o || {};
    var N = sub.N, rnd = o.rnd || rng(o.seed || 17), deadline = o.deadline || now() + (o.ms || 1500), none = { status: 'none' };
    if (s === t || len < 2 || len > sub.M) return none;
    var d = distFrom(sub, t);
    if (d[s] < 0 || d[s] > len - 1) return none;
    if (sub.col && ((len - 1) & 1) !== (sub.col[s] ^ sub.col[t])) return none;
    if (len === 2) return sub.A[s * N + t] ? { status: 'found', path: [s, t] } : none;
    if (len === sub.M) {
      if (sub.col) {
        var c = colourCounts(sub);
        if (len % 2 === 0 ? c[0] !== c[1] : c[sub.col[s]] !== c[1 - sub.col[s]] + 1) return none;
      }
      for (var i = 0; i < sub.act.length; i++) { var v = sub.act[i]; if (sub.nb[v].length < (v === s || v === t ? 1 : 2)) return none; }
    }
    var nodes = 2 * len + 200, rot = 30 * len + 400;
    for (;;) {
      var r = dfsPath(sub, s, t, len, nodes, rnd, deadline);
      if (r.status !== 'unknown') return r;
      if (now() > deadline) return r;
      if (len > 6) { var p = rotationPath(sub, s, t, len, rot, rnd, deadline); if (p) return { status: 'found', path: p }; }
      if (now() > deadline) return r;
      nodes = Math.ceil(nodes * 1.7); rot = Math.ceil(rot * 1.5);
    }
  }

  /* ------------------------------------------------------------------ cycles of a given length */
  /* a cycle of L vertices through vertex v: try each neighbour; a link proved useless is removed */
  function cycleThrough(sub, v, L, rnd, deadline) {
    var s = cloneSub(sub), slice = 40;
    for (;;) {
      var list = shuffle(s.nb[v].slice(), rnd), open = 0;
      for (var i = 0; i < list.length; i++) {
        if (s.nb[v].length < 2) return { status: 'none' };
        var r = findPath(s, v, list[i], L, { rnd: rnd, deadline: Math.min(deadline, now() + slice) });
        if (r.status === 'found') return { status: 'found', cycle: r.path };
        if (r.status === 'none') dropEdge(s, v, list[i]); else open++;
      }
      if (!open) return { status: 'none' };
      if (now() > deadline) return { status: 'unknown' };
      slice *= 2;
    }
  }
  /* anchor: { edge: [u, v] } or { through: v } or nothing */
  function findCycle(sub, L, o) {
    o = o || {};
    var rnd = o.rnd || rng(o.seed || 23), deadline = o.deadline || now() + (o.ms || 1500), none = { status: 'none' };
    if (L < 3 || L > sub.M || (sub.col && L % 2)) return none;
    if (o.edge) {
      if (!sub.A[o.edge[0] * sub.N + o.edge[1]]) return none;
      var r = findPath(sub, o.edge[0], o.edge[1], L, { rnd: rnd, deadline: deadline });
      return r.status === 'found' ? { status: 'found', cycle: r.path } : r;
    }
    if (o.through != null) return cycleThrough(sub, o.through, L, rnd, deadline);
    if (L === sub.M) {
      var low = sub.act[0];
      sub.act.forEach(function (v) { if (sub.nb[v].length < sub.nb[low].length) low = v; });
      return cycleThrough(sub, low, L, rnd, deadline);
    }
    for (var k = 0; k < 24 && now() < deadline; k++) {
      var s = sub.act[Math.floor(rnd() * sub.M)], l = sub.nb[s];
      if (!l.length) continue;
      var rr = findPath(sub, s, l[Math.floor(rnd() * l.length)], L, { rnd: rnd, deadline: Math.min(deadline, now() + 25) });
      if (rr.status === 'found') return { status: 'found', cycle: rr.path };
    }
    /* exhaustive: cycles through each vertex in turn, in the graph without the vertices already excluded */
    var rest = cloneSub(sub);
    while (rest.M >= L) {
      var v0 = rest.act[0], q = cycleThrough(rest, v0, L, rnd, deadline);
      if (q.status !== 'none') return q;
      dropVertex(rest, v0);
    }
    return none;
  }

  /* every chord of a cycle splits it into two shorter cycles */
  function chordCycles(sub, cyc, want, take) {
    var k = cyc.length, at = new Int32Array(sub.N).fill(-1), i, j, x;
    for (i = 0; i < k; i++) at[cyc[i]] = i;
    for (i = 0; i < k; i++) {
      var l = sub.nb[cyc[i]];
      for (x = 0; x < l.length; x++) {
        j = at[l[x]];
        if (j <= i + 1 || (i === 0 && j === k - 1)) continue;
        var a = j - i + 1, b = k - (j - i) + 1;
        if (want(a)) take(cyc.slice(i, j + 1));
        if (want(b)) take(cyc.slice(j).concat(cyc.slice(0, i + 1)));
      }
    }
  }

  /* A cycle of every length from 3 to the number of fault-free vertices.
     o = { bv, be, ms, through, edge }. rows[i] = { L, status: 'found' | 'none' | 'unknown', cycle, why } */
  function pancyclic(g, o, progress) {
    o = o || {};
    var sub = subGraph(g, o.bv, o.be), M = sub.M, t0 = now(), ms = o.ms || 10000, rnd = rng(o.seed || 29), rows = [], L;
    var through = o.through != null && o.through >= 0 ? o.through : null, edge = o.edge || null;
    for (L = 3; L <= M; L++) rows[L] = { L: L, status: sub.col && L % 2 ? 'none' : null, why: sub.col && L % 2 ? 'the graph is bipartite' : '', cycle: null };
    function anchored(c) {
      if (through != null) return c.indexOf(through) >= 0;
      if (!edge) return true;
      var i = c.indexOf(edge[0]); if (i < 0) return false;
      return c[(i + 1) % c.length] === edge[1] || c[(i + c.length - 1) % c.length] === edge[1];
    }
    var missing = 0, queue = [];
    for (L = 3; L <= M; L++) if (rows[L].status === null) missing++;
    function want(n) { return n >= 3 && n <= M && rows[n].status !== 'found'; }
    function take(c) {
      var r = rows[c.length];
      if (r.status === 'found' || !anchored(c) || !checkCycle(g, c, o.bv, o.be)) return;
      r.status = 'found'; r.cycle = c.slice(); r.why = ''; queue.push(r.cycle); missing--;
    }
    var last = 0;
    function drain() {
      while (queue.length && missing) chordCycles(sub, queue.shift(), want, take);
      queue.length = 0;
      if (progress && now() - last > 200) { last = now(); progress({ missing: missing, total: Math.max(0, M - 2) }); }
    }
    function attempt(n, slice) {
      var r = findCycle(sub, n, { rnd: rnd, deadline: Math.min(t0 + ms, now() + slice), through: through, edge: edge });
      if (r.status === 'found') { take(r.cycle); drain(); }
      else if (r.status === 'none') { rows[n].status = 'none'; rows[n].why = 'exhaustive search'; missing--; }
    }
    var order = [];
    if (M >= 3) order.push(M);
    for (L = M - 1; L >= 3; L -= 1) order.push(L);
    for (var slice = 120; missing > 0 && now() - t0 < ms; slice *= 4)
      for (var i = 0; i < order.length && now() - t0 < ms; i++) if (rows[order[i]].status === null) attempt(order[i], slice);
    var out = [];
    for (L = 3; L <= M; L++) { if (rows[L].status === null) rows[L].status = 'unknown'; out.push(rows[L]); }
    return summarisePan({ M: M, bipartite: !!sub.col, rows: out, ms: now() - t0 });
  }
  function summarisePan(res) {
    var from = null, i, rows = res.rows;
    res.found = rows.filter(function (r) { return r.status === 'found'; }).length;
    res.none = rows.filter(function (r) { return r.status === 'none'; }).map(function (r) { return r.L; });
    res.unknown = rows.filter(function (r) { return r.status === 'unknown'; }).map(function (r) { return r.L; });
    for (i = rows.length - 1; i >= 0 && rows[i].status === 'found'; i--) from = rows[i].L;
    res.from = from;
    res.pancyclic = rows.length > 0 && from === 3;
    var even = rows.filter(function (r) { return r.L % 2 === 0; });
    res.bipancyclic = even.length > 0 && even.every(function (r) { return r.status === 'found'; });
    var ef = null;
    for (i = even.length - 1; i >= 0 && even[i].status === 'found'; i--) ef = even[i].L;
    res.evenFrom = ef;
    return res;
  }

  /* The same question for every vertex (vertex-pancyclicity) or every link (edge-pancyclicity).
     Without faults one representative of each symmetry orbit is enough. rows[i] holds the worst case over the anchors. */
  function pancyclicEvery(g, o, progress) {
    o = o || {};
    var t0 = now(), ms = o.ms || 30000, sub = subGraph(g, o.bv, o.be), M = sub.M, anchors = [], kind = o.kind === 'edge' ? 'edge' : 'vertex';
    var faulty = (o.bv && o.bv.some(Boolean)) || (o.be && o.be.some(Boolean));
    var sym = faulty ? null : symmetry(g, Math.min(3000, ms / 4)), seen = {}, all = 0;
    if (kind === 'vertex') sub.act.forEach(function (v) { all++; var k = sym ? sym.vorbit[v] : v; if (!(k in seen)) { seen[k] = 1; anchors.push(v); } });
    else g.edges.forEach(function (e, id) {
      if (!sub.A[e[0] * g.N + e[1]]) return;
      all++; var k = sym ? sym.eorbit[id] : id; if (!(k in seen)) { seen[k] = 1; anchors.push([e[0], e[1]]); }
    });
    var rows = [], L, done = 0;
    for (L = 3; L <= M; L++) rows.push({ L: L, status: 'found', why: '', cycle: null, anchor: null });
    var bip = !!sub.col, open = 0;
    for (var i = 0; i < anchors.length; i++) {
      var left = ms - (now() - t0);
      if (left <= 0) break;
      var opts = { bv: o.bv, be: o.be, ms: Math.max(60, left / (anchors.length - i)) };
      if (kind === 'vertex') opts.through = anchors[i]; else opts.edge = anchors[i];
      var r = pancyclic(g, opts);
      r.rows.forEach(function (row, j) {
        var out = rows[j];
        if (out.status === 'none') return;
        if (row.status === 'none') { out.status = 'none'; out.anchor = anchors[i]; out.cycle = null; out.why = row.why === 'the graph is bipartite' ? row.why : (kind === 'vertex' ? 'none through vertex ' + g.labels[anchors[i]] : 'none through link ' + g.labels[anchors[i][0]] + ' – ' + g.labels[anchors[i][1]]); }
        else if (row.status === 'unknown') { out.status = 'unknown'; out.cycle = null; }
        else if (out.status === 'found' && !out.cycle) { out.cycle = row.cycle; out.anchor = anchors[i]; }
      });
      done++;
      if (progress) progress({ done: done, total: anchors.length });
    }
    if (done < anchors.length) rows.forEach(function (row) { if (row.status === 'found') { row.status = 'unknown'; row.cycle = null; } });
    var res = summarisePan({ M: M, bipartite: bip, rows: rows, ms: now() - t0 });
    res.every = kind; res.anchors = anchors.length; res.of = all; res.done = done;
    return res;
  }

  /* ------------------------------------------------------------------ Hamiltonian paths */
  function hamPath(g, s, t, o) {
    o = o || {};
    var sub = subGraph(g, o.bv, o.be);
    if ((o.bv && (o.bv[s] || o.bv[t])) || s === t) return { status: 'none' };
    var r = findPath(sub, s, t, sub.M, { ms: o.ms || 8000, seed: o.seed });
    if (r.status === 'found' && !(checkPath(g, r.path, o.bv, o.be) && r.path.length === sub.M)) return { status: 'unknown' };
    return r;
  }

  /* Which pairs must be joined by a Hamiltonian path? All pairs, or in a bipartite graph the pairs parity allows. */
  function hamPairs(sub) {
    var a = sub.act, i, j, out = [], kind = 'connected';
    if (sub.col) {
      var c = colourCounts(sub);
      if (c[0] === c[1]) kind = 'laceable'; else if (Math.abs(c[0] - c[1]) === 1) kind = 'hyper'; else return { kind: 'unbalanced', pairs: [] };
      var big = c[0] > c[1] ? 0 : 1;
    }
    for (i = 0; i < a.length; i++) for (j = i + 1; j < a.length; j++) {
      if (kind === 'laceable' && sub.col[a[i]] === sub.col[a[j]]) continue;
      if (kind === 'hyper' && !(sub.col[a[i]] === big && sub.col[a[j]] === big)) continue;
      out.push([a[i], a[j]]);
    }
    return { kind: kind, pairs: out };
  }
  /* One Hamiltonian path gives many: rotate it about each end, and cut it open if it closes to a cycle. */
  function harvestPaths(sub, path, covered) {
    var N = sub.N, k = path.length;
    function mark(a, b) { covered[a * N + b] = 1; covered[b * N + a] = 1; }
    mark(path[0], path[k - 1]);
    if (sub.A[path[0] * N + path[k - 1]]) for (var i = 0; i + 1 < k; i++) mark(path[i], path[i + 1]);
    [path, path.slice().reverse()].forEach(function (p0) {
      var fixed = p0[0], seen = new Uint8Array(N), queue = [p0], pos = new Int32Array(N);
      seen[p0[k - 1]] = 1;
      for (var h = 0; h < queue.length && h < 400; h++) {
        var p = queue[h], l = sub.nb[p[k - 1]];
        for (var x = 0; x < k; x++) pos[p[x]] = x;
        for (var y = 0; y < l.length; y++) {
          var at = pos[l[y]];
          if (at >= k - 2) continue;
          var end = p[at + 1];
          if (seen[end] || covered[fixed * N + end]) continue;
          seen[end] = 1; mark(fixed, end);
          queue.push(p.slice(0, at + 1).concat(p.slice(at + 1).reverse()));
        }
      }
    });
  }
  /* o = { bv, be, ms, sample }. holds: true (every required pair has a path), false (a pair proved to have none), null (open) */
  function hamConnected(g, o, progress) {
    o = o || {};
    var sub = subGraph(g, o.bv, o.be), t0 = now(), ms = o.ms || 20000, rnd = rng(o.seed || 41);
    var hp = hamPairs(sub), pairs = hp.pairs, total = pairs.length;
    var res = { kind: hp.kind, total: total, checked: 0, joined: 0, sampled: false, holds: null, counter: null, open: [], M: sub.M, ms: 0 };
    if (hp.kind === 'unbalanced' || sub.M < 2) { res.holds = false; res.reason = 'the two colour classes differ by more than one, so there is no Hamiltonian path'; return res; }
    if (o.sample && pairs.length > o.sample) { pairs = shuffle(pairs.slice(), rnd).slice(0, o.sample); res.sampled = true; }
    var covered = new Uint8Array(g.N * g.N), open = pairs, last = 0;
    for (var slice = 150; open.length && now() - t0 < ms; slice *= 5) {
      var next = [];
      for (var i = 0; i < open.length; i++) {
        var u = open[i][0], v = open[i][1];
        if (covered[u * g.N + v]) continue;
        if (now() - t0 >= ms) { next.push(open[i]); continue; }
        var r = findPath(sub, u, v, sub.M, { rnd: rnd, deadline: Math.min(t0 + ms, now() + slice) });
        if (r.status === 'found') {
          if (r.path.length === sub.M && checkPath(g, r.path, o.bv, o.be)) harvestPaths(sub, r.path, covered); else next.push(open[i]);
        } else if (r.status === 'none') { res.holds = false; res.counter = [u, v]; break; }
        else next.push(open[i]);
        if (progress && now() - last > 250) { last = now(); progress({ done: i + 1, total: open.length }); }
      }
      if (res.holds === false) break;
      open = next;
    }
    var joined = 0;
    pairs.forEach(function (p) { if (covered[p[0] * g.N + p[1]]) joined++; });
    res.joined = joined; res.checked = pairs.length;
    res.open = pairs.filter(function (p) { return !covered[p[0] * g.N + p[1]]; }).slice(0, 20);
    if (res.holds !== false && joined === pairs.length) res.holds = true;
    res.ms = now() - t0;
    return res;
  }

  /* ------------------------------------------------------------------ symmetry */
  /* an automorphism taking fixed[i][0] to fixed[i][1], or null (none, or the node limit was reached) */
  function autoMap(g, fixed, sig, limit) {
    var N = g.N, f = new Int32Array(N).fill(-1), used = new Uint8Array(N), i, nodes = 0;
    function fits(x, y) {
      if (used[y] || sig[x] !== sig[y]) return false;
      var a = g.adj[x], b = g.adj[y], m = 0, u = 0, k;
      for (k = 0; k < a.length; k++) if (f[a[k]] >= 0) { m++; if (g.edgeId(y, f[a[k]]) < 0) return false; }
      for (k = 0; k < b.length; k++) if (used[b[k]]) u++;
      return m === u;
    }
    for (i = 0; i < fixed.length; i++) { if (!fits(fixed[i][0], fixed[i][1])) return null; f[fixed[i][0]] = fixed[i][1]; used[fixed[i][1]] = 1; }
    /* most constrained first: always extend by the vertex with the most neighbours already placed */
    var order = [], par = new Int32Array(N).fill(-1), seen = new Uint8Array(N), links = new Int32Array(N), buckets = [[fixed[0][0]]], top = 0;
    while (order.length < N) {
      while (top >= 0 && !(buckets[top] && buckets[top].length)) top--;
      if (top < 0) return null;
      var next = buckets[top].shift();
      if (seen[next] || links[next] !== top) continue;
      seen[next] = 1; order.push(next);
      var nn = g.adj[next];
      for (i = 0; i < nn.length; i++) {
        var w0 = nn[i]; if (seen[w0]) continue;
        if (par[w0] < 0) par[w0] = next;
        var c0 = ++links[w0];
        (buckets[c0] || (buckets[c0] = [])).push(w0); if (c0 > top) top = c0;
      }
    }
    function rec(k) {
      while (k < N && f[order[k]] >= 0) k++;
      if (k === N) return true;
      var x = order[k], cand = g.adj[f[par[x]]];
      for (var c = 0; c < cand.length; c++) {
        var y = cand[c];
        if (!fits(x, y)) continue;
        if (++nodes > limit) return false;
        f[x] = y; used[y] = 1;
        if (rec(k + 1)) return true;
        f[x] = -1; used[y] = 0;
      }
      return false;
    }
    return rec(0) ? f : null;
  }
  /* Vertex and link orbits under the automorphisms that could be found. Finer than the true orbits at worst, never coarser. */
  function symmetry(g, ms) {
    var N = g.N, E = g.E, t0 = now(), i, j;
    var vp = new Int32Array(N), ep = new Int32Array(E);
    for (i = 0; i < N; i++) vp[i] = i;
    for (i = 0; i < E; i++) ep[i] = i;
    function find(p, x) { while (p[x] !== x) { p[x] = p[p[x]]; x = p[x]; } return x; }
    function union(p, a, b) { a = find(p, a); b = find(p, b); if (a !== b) p[Math.max(a, b)] = Math.min(a, b); }
    function apply(f) {
      for (var v = 0; v < N; v++) union(vp, v, f[v]);
      for (var e = 0; e < E; e++) union(ep, e, g.edgeId(f[g.edges[e][0]], f[g.edges[e][1]]));
    }
    var sig = new Array(N);
    for (i = 0; i < N; i++) {
      var d = Net.bfs(g, i).dist, cnt = [];
      for (j = 0; j < N; j++) cnt[d[j] + 1] = (cnt[d[j] + 1] || 0) + 1;
      var paths = 0; g.adj[i].forEach(function (w) { paths += g.adj[w].length; });
      sig[i] = cnt.join(',') + ';' + g.adj[i].length + ';' + paths;
    }
    var reps = [0];
    for (i = 1; i < N && now() - t0 < ms; i++) {
      if (find(vp, i) !== i) continue;
      var done = false, tries = 0;
      for (j = 0; j < reps.length && tries < 64 && !done && now() - t0 < ms; j++) {
        if (sig[reps[j]] !== sig[i] || find(vp, reps[j]) !== reps[j]) continue;
        tries++;
        var f = autoMap(g, [[reps[j], i]], sig, 6 * N);
        if (f) { apply(f); done = true; }
      }
      if (!done) reps.push(i);
    }
    /* merge link orbits: fix a representative vertex and move its neighbours onto each other */
    var roots = {}; for (i = 0; i < N; i++) if (find(vp, i) === i) roots[i] = 1;
    Object.keys(roots).slice(0, 40).forEach(function (key) {
      var r = +key, a = g.adj[r];
      for (var y = 1; y < a.length && now() - t0 < ms; y++) for (var x = 0; x < y; x++) {
        if (find(ep, g.edgeId(r, a[x])) === find(ep, g.edgeId(r, a[y]))) break;
        var f2 = autoMap(g, [[r, r], [a[y], a[x]]], sig, 6 * N);
        if (f2) { apply(f2); break; }
      }
    });
    function compress(p, n) { var id = new Int32Array(n), m = {}, c = 0; for (var v = 0; v < n; v++) { var r = find(p, v); if (!(r in m)) m[r] = c++; id[v] = m[r]; } return { id: id, n: c }; }
    var V = compress(vp, N), L = compress(ep, E);
    return { vorbit: V.id, nv: V.n, eorbit: L.id, ne: L.n };
  }

  /* ------------------------------------------------------------------ fault sets */
  function choose(n, k) { if (k < 0 || k > n) return 0; var r = 1; for (var i = 1; i <= k; i++) r = r * (n - k + i) / i; return Math.round(r); }
  /* failable elements are numbers: vertex v, or link e written as N + e */
  function elementList(g, mode) {
    var a = [], i;
    if (mode !== 'edge') for (i = 0; i < g.N; i++) a.push(i);
    if (mode !== 'vertex') for (i = 0; i < g.E; i++) a.push(g.N + i);
    return a;
  }
  /* Blocks that together contain an image of every f-set under the symmetry group. */
  function faultBlocks(g, mode, f, sym) {
    var all = elementList(g, mode);
    if (f === 0) return [{ head: [], pool: [], k: 0 }];
    if (!sym) return [{ head: [], pool: all, k: f }];
    var orb = function (x) { return x < g.N ? sym.vorbit[x] : sym.nv + sym.eorbit[x - g.N]; };
    var ids = {}, blocks = [];
    all.forEach(function (x) { var o = orb(x); if (!(o in ids)) ids[o] = x; });
    Object.keys(ids).map(Number).sort(function (a, b) { return a - b; }).forEach(function (o) {
      var rep = ids[o], pool = all.filter(function (x) { return x !== rep && orb(x) >= o; });
      if (pool.length >= f - 1) blocks.push({ head: [rep], pool: pool, k: f - 1 });
    });
    return blocks;
  }
  function eachSet(blocks, fn) {
    for (var b = 0; b < blocks.length; b++) {
      var bl = blocks[b], k = bl.k, n = bl.pool.length, ix = [], i;
      if (k > n) continue;
      for (i = 0; i < k; i++) ix.push(i);
      for (;;) {
        var set = bl.head.slice(); for (i = 0; i < k; i++) set.push(bl.pool[ix[i]]);
        if (fn(set) === false) return false;
        for (i = k - 1; i >= 0 && ix[i] === n - k + i; i--) ;
        if (i < 0) break;
        ix[i]++; for (var j = i + 1; j < k; j++) ix[j] = ix[j - 1] + 1;
      }
    }
    return true;
  }

  /* diameter of the fault-free part by bit-parallel breadth-first search from all vertices at once */
  function diameterUnder(g, bv, be) {
    var N = g.N, W = (N + 31) >> 5, cur = new Uint32Array(N * W), nxt = new Uint32Array(N * W), full = new Uint32Array(W), v, w, act = [];
    for (v = 0; v < N; v++) if (!bv[v]) { act.push(v); full[v >> 5] |= 1 << (v & 31); cur[v * W + (v >> 5)] |= 1 << (v & 31); }
    var M = act.length, pending = M > 1 ? act.slice() : [], D = 0, witness = null, missing = 0;
    while (pending.length) {
      var changed = false, still = [];
      nxt.set(cur);
      for (var p = 0; p < pending.length; p++) {
        v = pending[p]; var a = g.adj[v], ie = g.inc[v], ok = true;
        for (var i = 0; i < a.length; i++) {
          if (bv[a[i]] || be[ie[i]]) continue;
          var u = a[i] * W;
          for (w = 0; w < W; w++) nxt[v * W + w] |= cur[u + w];
        }
        for (w = 0; w < W; w++) { if (nxt[v * W + w] !== cur[v * W + w]) changed = true; if ((nxt[v * W + w] >>> 0) !== (full[w] >>> 0)) ok = false; }
        if (!ok) still.push(v);
      }
      if (!changed) return { diameter: Infinity, pair: farPair(still[0]), far: 0 };
      D++;
      if (!still.length) { witness = farPair(pending[0]); missing = countMissing(pending); }
      var t = cur; cur = nxt; nxt = t; pending = still;
    }
    return { diameter: D, pair: witness, far: missing };
    function farPair(x) {
      for (var k = 0; k < act.length; k++) { var y = act[k]; if (!((cur[x * W + (y >> 5)] >>> (y & 31)) & 1)) return [x, y]; }
      return null;
    }
    function countMissing(list) {
      var c = 0;
      list.forEach(function (x) { for (var k = 0; k < W; k++) { var m = (full[k] & ~cur[x * W + k]) >>> 0; while (m) { m &= m - 1; c++; } } });
      return c;
    }
  }

  /* ------------------------------------------------------------------ worst-case fault tolerance */
  /* o = { mode: 'vertex'|'edge'|'mixed', maxF, property: 'diameter'|'connected'|'ham'|'hamconn'|'pan', ms, symmetry, panFrom, limit, seed } */
  function faultTolerance(g, o, progress) {
    o = o || {};
    var N = g.N, E = g.E, mode = o.mode || 'vertex', prop = o.property || 'diameter', t0 = now(), ms = o.ms || 15000, rnd = rng(o.seed || 53);
    var all = elementList(g, mode), maxF = Math.max(0, Math.min(o.maxF == null ? 1 : o.maxF, all.length));
    var sym = o.symmetry === false || maxF === 0 ? null : symmetry(g, Math.min(3000, ms / 4));
    var limit = o.limit || ({ diameter: 400000, connected: 2000000, ham: 200000, hamconn: 3000, pan: 3000 })[prop];
    var bv = new Uint8Array(N), be = new Uint8Array(E), panFrom = o.panFrom || 4, pool = [];
    var res = { mode: mode, property: prop, levels: [], symmetry: sym ? { nv: sym.nv, ne: sym.ne } : null, ms: 0 };

    function load(set, on) { for (var i = 0; i < set.length; i++) { var x = set[i]; if (x < N) bv[x] = on; else be[x - N] = on; } }
    function split(set) { var v = [], e = []; set.forEach(function (x) { if (x < N) v.push(x); else e.push(x - N); }); return { v: v.sort(function (a, b) { return a - b; }), e: e.sort(function (a, b) { return a - b; }) }; }

    /* does the property hold for the faults now loaded?  { ok: true | false | null, why, pair, diameter, far } */
    function test(set, deadline) {
      var i, v;
      if (prop === 'diameter') { var d = diameterUnder(g, bv, be); return { ok: d.diameter !== Infinity, diameter: d.diameter, pair: d.pair, far: d.far, why: 'the network is disconnected' }; }
      if (prop === 'connected') { var all2 = Net.reachCount(g, bv, be) === N - count(bv); return { ok: all2, why: 'the network is disconnected' }; }
      if (prop === 'ham') {
        nextCycle: for (i = 0; i < pool.length; i++) {
          var c = pool[i];
          if (c.len !== N - count(bv)) continue;
          for (var k = 0; k < set.length; k++) { var x = set[k]; if (x < N ? c.on[x] : c.used[x - N]) continue nextCycle; }
          return { ok: true };
        }
        var sub = subGraph(g, bv, be);
        if (sub.M < 3) return { ok: false, why: 'fewer than three vertices remain' };
        for (i = 0; i < sub.act.length; i++) if (sub.nb[sub.act[i]].length < 2) return { ok: false, why: 'a vertex keeps fewer than two links' };
        if (Net.reachCount(g, bv, be) < sub.M) return { ok: false, why: 'the network is disconnected' };
        if (sub.col) { var cc = colourCounts(sub); if (cc[0] !== cc[1]) return { ok: false, why: 'bipartite with unequal sides (' + cc[0] + ' and ' + cc[1] + ')' }; }
        var r = findCycle(sub, sub.M, { rnd: rnd, deadline: deadline });
        if (r.status === 'found') {
          if (!checkCycle(g, r.cycle, bv, be) || r.cycle.length !== sub.M) return { ok: null };
          var on = new Uint8Array(N), used = new Uint8Array(E);
          r.cycle.forEach(function (a, j) { on[a] = 1; used[g.edgeId(a, r.cycle[(j + 1) % r.cycle.length])] = 1; });
          pool.unshift({ on: on, used: used, len: r.cycle.length }); if (pool.length > 60) pool.pop();
          return { ok: true };
        }
        return { ok: r.status === 'none' ? false : null, why: 'no Hamiltonian cycle (exhaustive search)' };
      }
      if (prop === 'hamconn') {
        var h = hamConnected(g, { bv: bv, be: be, ms: Math.max(50, deadline - now()), seed: 41 });
        return { ok: h.holds, pair: h.counter, why: h.counter ? 'no Hamiltonian path between the two marked vertices' : h.reason };
      }
      var p = pancyclic(g, { bv: bv, be: be, ms: Math.max(50, deadline - now()) });
      var bad = null, open = false;
      p.rows.forEach(function (row) {
        if (row.L < panFrom || (p.bipartite && row.L % 2)) return;
        if (row.status === 'none' && bad === null) bad = row.L; else if (row.status === 'unknown') open = true;
      });
      return { ok: bad !== null ? false : open ? null : true, why: 'no cycle of length ' + bad, length: bad };
    }
    function count(a) { var c = 0; for (var i = 0; i < a.length; i++) c += a[i]; return c; }

    /* f elements crowded around one or two vertices: the usual source of worst cases */
    function crowded(f) {
      var set = [], taken = {}, c = Math.floor(rnd() * N), guard = 0;
      var near = [];
      function around(v) {
        g.adj[v].forEach(function (w, i) {
          if (mode !== 'edge') near.push(w);
          if (mode !== 'vertex') near.push(N + g.inc[v][i]);
        });
      }
      around(c);
      if (rnd() < 0.4) around(g.adj[c][Math.floor(rnd() * g.adj[c].length)]);
      shuffle(near, rnd);
      for (var i = 0; i < near.length && set.length < f; i++) if (!taken[near[i]]) { taken[near[i]] = 1; set.push(near[i]); }
      while (set.length < f && guard++ < 1000) { var x = all[Math.floor(rnd() * all.length)]; if (!taken[x]) { taken[x] = 1; set.push(x); } }
      return set;
    }
    function random(f) { var set = [], taken = {}; while (set.length < f) { var x = all[Math.floor(rnd() * all.length)]; if (!taken[x]) { taken[x] = 1; set.push(x); } } return set; }

    var f, failedAt = null;
    for (f = 0; f <= maxF; f++) {
      var blocks = faultBlocks(g, mode, f, sym), total = 0;
      blocks.forEach(function (b) { total += choose(b.pool.length, b.k); });
      var lv = { f: f, total: total, full: choose(all.length, f), tested: 0, exhaustive: false, fails: 0, open: 0, worst: null, witness: null, bad: null };
      var share = Math.max(200, (t0 + ms - now()) / (maxF - f + 1)), end = now() + share, last = 0;
      var yesNo = prop === 'ham' || prop === 'hamconn' || prop === 'pan';
      var score = function (set) {
        load(set, 1);
        var r = test(set, Math.min(end + 200, now() + (yesNo ? Math.min(3000, share) : 100)));
        load(set, 0);
        lv.tested++;
        if (r.ok === false) { lv.fails++; if (!lv.bad) { var s = split(set); lv.bad = { v: s.v, e: s.e, why: r.why, pair: r.pair || null, length: r.length || null }; } }
        else if (r.ok === null) lv.open++;
        if (prop === 'diameter' && r.diameter !== Infinity && (lv.worst === null || r.diameter > lv.worst)) {
          lv.worst = r.diameter; var s2 = split(set); lv.witness = { v: s2.v, e: s2.e, pair: r.pair };
        }
        if (progress && now() - last > 250) { last = now(); progress({ f: f, maxF: maxF, tested: lv.tested, total: total }); }
        return r;
      };
      if (total <= limit) {
        lv.exhaustive = eachSet(blocks, function (set) {
          var r = score(set);
          if (yesNo && r.ok === false) return false;
          return now() < end;
        });
        if (yesNo && lv.fails) lv.exhaustive = false;
      }
      if (!lv.exhaustive && !((yesNo || prop === 'connected') && lv.fails)) {
        if (end - now() < share / 2) end = now() + share / 2;
        var cur = null, curScore = -1, curPair = null, stall = 0;
        while (now() < end) {
          var set;
          if (prop === 'diameter' && cur && f > 0 && stall < 40 && rnd() < 0.7) {
            /* local search: move one fault onto a shortest route between the two farthest vertices */
            set = cur.slice();
            var x = null;
            if (curPair && rnd() < 0.7) {
              load(cur, 1); var path = Net.shortestPath(g, curPair[0], curPair[1], bv, be); load(cur, 0);
              if (path && path.length > 2) {
                var at = 1 + Math.floor(rnd() * (path.length - 2));
                x = mode === 'vertex' ? path[at] : mode === 'edge' ? N + g.edgeId(path[at - 1], path[at]) : (rnd() < 0.5 ? path[at] : N + g.edgeId(path[at - 1], path[at]));
              }
            }
            if (x === null) x = all[Math.floor(rnd() * all.length)];
            if (set.indexOf(x) >= 0) { stall++; continue; }
            set[Math.floor(rnd() * f)] = x;
          } else set = rnd() < 0.65 ? crowded(f) : random(f);
          var r = score(set);
          if (prop === 'diameter') {
            var sc = r.diameter === Infinity ? -1 : r.diameter * 1e7 + r.far;
            if (stall >= 40) { cur = null; curScore = -1; stall = 0; }
            if (sc >= curScore && sc >= 0) { stall = sc > curScore ? 0 : stall + 1; cur = set; curScore = sc; curPair = r.pair; } else stall++;
          }
          if ((yesNo || prop === 'connected') && r.ok === false) break;
          if (f === 0) break;
        }
      }
      res.levels.push(lv);
      if (lv.fails && prop !== 'diameter' && failedAt === null) { failedAt = f; if (yesNo || prop === 'connected') break; }
    }
    res.ms = now() - t0;
    return res;
  }

  /* ------------------------------------------------------------------ wide diameter */
  /* w internally disjoint u-v paths, each with at most len links. Every solution can be shortcut to induced paths,
     listed by first neighbour, so only those are searched: 'none' is a proof. */
  function boundedPaths(sub, u, v, w, len, budget) {
    var N = sub.N, used = new Uint8Array(N), paths = [], nodes = 0, aborted = false;
    used[u] = 1;
    var direct = sub.A[u * N + v] ? 1 : 0;
    if (direct && len >= 1) paths.push([u, v]);
    function dist() {
      var d = new Int32Array(N).fill(-1), q = [v]; d[v] = 0;
      for (var h = 0; h < q.length; h++) { var l = sub.nb[q[h]]; for (var i = 0; i < l.length; i++) { var x = l[i]; if (d[x] < 0 && !used[x]) { d[x] = d[q[h]] + 1; q.push(x); } } }
      return d;
    }
    function rec(minFirst) {
      if (paths.length >= w) return true;
      var d = dist(), first = sub.nb[u], need = w - paths.length, list = [], i;
      for (i = minFirst; i < first.length; i++) { var a = first[i]; if (a !== v && !used[a] && d[a] >= 0 && d[a] <= len - 1) list.push(i); }
      if (list.length < need) return false;
      var freeV = sub.nb[v].filter(function (x) { return x !== u && !used[x]; }).length;
      if (freeV < need) return false;
      for (var k = 0; k + need <= list.length; k++) {
        var a0 = first[list[k]], path = [u, a0];
        used[a0] = 1;
        if (grow(path, d, list[k] + 1)) return true;
        used[a0] = 0;
        if (aborted) return false;
      }
      return false;
    }
    function grow(path, d, nextFirst) {
      var x = path[path.length - 1], steps = path.length - 1, i;
      if (++nodes > budget) { aborted = true; return false; }
      if (sub.A[x * N + v]) {
        paths.push(path.concat([v]));
        if (rec(nextFirst)) return true;
        paths.pop(); return false;
      }
      var cand = sub.nb[x].filter(function (y) {
        if (used[y] || y === v || d[y] < 0 || steps + 1 + d[y] > len) return false;
        for (var z = 0; z < path.length - 1; z++) if (sub.A[y * N + path[z]]) return false;
        return true;
      });
      cand.sort(function (p, q) { return d[p] - d[q]; });
      for (i = 0; i < cand.length; i++) {
        used[cand[i]] = 1; path.push(cand[i]);
        if (grow(path, d, nextFirst)) return true;
        path.pop(); used[cand[i]] = 0;
        if (aborted) return false;
      }
      return false;
    }
    if (rec(0)) return { status: 'found', paths: paths.slice(0, w) };
    return { status: aborted ? 'unknown' : 'none' };
  }
  function wideDiameter(g, o, progress) {
    o = o || {};
    var t0 = now(), ms = o.ms || 20000, N = g.N, sub = subGraph(g, null, null);
    var kappa = Net.connectivity(g, { ms: 4000 }).kappa, w = Math.max(1, o.w || kappa);
    var res = { w: w, kappa: kappa, lo: 0, hi: 0, exact: false, complete: false, pair: null, paths: null, checked: 0, total: 0, ms: 0 };
    if (w > kappa) { res.error = 'The connectivity is ' + kappa + ', so there are not ' + w + ' disjoint paths between every pair.'; return res; }
    var sym = o.symmetry === false ? null : symmetry(g, Math.min(3000, ms / 4));
    var rank = sym ? sym.vorbit : null, sources = [], seen = {}, i;
    for (i = 0; i < N; i++) { var r = sym ? rank[i] : i; if (!(r in seen)) { seen[r] = 1; sources.push(i); } }
    res.orbits = sources.length;
    var pairs = [];
    sources.forEach(function (u) {
      var ru = sym ? rank[u] : u;
      for (var v = 0; v < N; v++) { var rv = sym ? rank[v] : v; if (v !== u && (rv > ru || (rv === ru && (!sym ? false : true)))) pairs.push([u, v]); }
    });
    res.total = pairs.length;
    var lo = 0, hi = 0, last = 0, openPairs = 0;
    for (i = 0; i < pairs.length; i++) {
      if (now() - t0 > ms) break;
      var u = pairs[i][0], v = pairs[i][1];
      var ps = Net.disjointPaths(g, u, v), ub = ps[w - 1].length - 1;
      res.checked++;
      if (ub <= lo) { if (ub > hi) hi = ub; continue; }
      if (lo > 0 && boundedPaths(sub, u, v, w, lo, 20000).status === 'found') continue;
      var value = null, found = null, l;
      for (l = lo + 1; l < ub; l++) {
        var b = boundedPaths(sub, u, v, w, l, 400000);
        if (b.status === 'found') { value = l; found = b.paths; break; }
        if (b.status === 'unknown') break;
        if (l + 1 > lo) { lo = l + 1; res.pair = [u, v]; res.paths = null; }
      }
      if (value === null && l >= ub) { value = ub; found = ps.slice(0, w); }
      if (value === null) { openPairs++; if (ub > hi) hi = ub; if (lo >= 1 && !res.pair) res.pair = [u, v]; continue; }
      if (value >= lo) { lo = value; res.pair = [u, v]; res.paths = found; }
      if (value > hi) hi = value;
      if (progress && now() - last > 250) { last = now(); progress({ done: i + 1, total: pairs.length, lo: lo }); }
    }
    res.lo = lo; res.hi = Math.max(hi, lo);
    res.complete = res.checked === res.total;
    res.exact = res.complete && !openPairs && res.lo === res.hi;
    if (res.pair && !res.paths) { var pp = Net.disjointPaths(g, res.pair[0], res.pair[1]); res.paths = pp.slice(0, w); }
    res.ms = now() - t0;
    return res;
  }

  /* ------------------------------------------------------------------ one row of a comparison table */
  function summary(g, o, progress) {
    o = o || {};
    var m = Net.metrics(g), c = Net.connectivity(g, { ms: 4000 }), want = o.want || {};
    var res = { N: g.N, E: g.E, minDeg: m.minDeg, maxDeg: m.maxDeg, diameter: m.diameter, avg: m.avg, cost: m.maxDeg * m.diameter, girth: m.girth, bipartite: m.bipartite,
      kappa: c.kappa, kappaExact: c.kappaExact, lambda: c.lambda, lambdaExact: c.lambdaExact };
    if (want.bisect !== false) { var b = bisectionBounded(g, { ms: o.bisectMs || 2500 }); res.bisect = b.value; res.bisectExact = b.exact; res.bisectLower = b.lower; }
    if (want.fdiam !== false && c.kappa >= 1 && g.N > 2) {
      var f = o.f != null ? Math.min(o.f, c.kappa - 1) : c.kappa - 1;
      var ft = faultTolerance(g, { mode: 'vertex', maxF: f, property: 'diameter', ms: o.fdiamMs || 6000 });
      var worst = 0, exact = true;
      ft.levels.forEach(function (lv) { if (lv.worst > worst) worst = lv.worst; if (!lv.exhaustive) exact = false; });
      res.fdiam = worst; res.fdiamF = f; res.fdiamExact = exact && ft.levels.length === f + 1;
    }
    return res;
  }

  /* ------------------------------------------------------------------ a proven lower bound for the bisection width */
  /* second smallest eigenvalue of the Laplacian: Householder reduction to tridiagonal form, then Sturm bisection */
  function lambda2(g) {
    var n = g.N, A = [], i, j, k;
    for (i = 0; i < n; i++) { A.push(new Float64Array(n)); A[i][i] = g.adj[i].length; for (j = 0; j < g.adj[i].length; j++) A[i][g.adj[i][j]] = -1; }
    var d = new Float64Array(n), e = new Float64Array(n);
    for (k = 0; k < n - 2; k++) {
      var alpha = 0; for (i = k + 1; i < n; i++) alpha += A[k][i] * A[k][i];
      alpha = Math.sqrt(alpha); if (A[k][k + 1] > 0) alpha = -alpha;
      var r = Math.sqrt(0.5 * (alpha * alpha - A[k][k + 1] * alpha));
      if (!(r > 1e-12)) continue;
      var v = new Float64Array(n), p = new Float64Array(n);
      v[k + 1] = (A[k][k + 1] - alpha) / (2 * r);
      for (i = k + 2; i < n; i++) v[i] = A[k][i] / (2 * r);
      var nz = []; for (i = k + 1; i < n; i++) if (v[i] !== 0) nz.push(i);
      for (i = k; i < n; i++) { var s = 0, Ai = A[i]; for (j = 0; j < nz.length; j++) s += Ai[nz[j]] * v[nz[j]]; p[i] = s; }
      var K = 0; for (j = 0; j < nz.length; j++) K += v[nz[j]] * p[nz[j]];
      for (i = k; i < n; i++) p[i] = 2 * (p[i] - K * v[i]);
      for (i = k; i < n; i++) { var Ai2 = A[i], vi = v[i], pi = p[i]; for (j = k; j < n; j++) Ai2[j] -= vi * p[j] + pi * v[j]; }
    }
    for (i = 0; i < n; i++) { d[i] = A[i][i]; e[i] = i + 1 < n ? A[i][i + 1] : 0; }
    function below(x) { /* number of eigenvalues smaller than x */
      var c = 0, q = 1;
      for (var m = 0; m < n; m++) { q = d[m] - x - (m ? e[m - 1] * e[m - 1] / q : 0); if (q === 0) q = 1e-13; if (q < 0) c++; }
      return c;
    }
    var lo = -1, hi = 0; for (i = 0; i < n; i++) hi = Math.max(hi, 2 * g.adj[i].length + 1);
    for (k = 0; k < 60; k++) { var mid = (lo + hi) / 2; if (below(mid) >= 2) hi = mid; else lo = mid; }
    return lo;
  }
  /* every balanced cut has at least lambda2 * |A| * |B| / N links */
  function bisectionBounded(g, o) {
    var b = Net.bisection(g, o);
    if (b.exact || g.N > 520 || g.N < 2) return b;
    var h = Math.floor(g.N / 2), lower = Math.ceil(lambda2(g) * h * (g.N - h) / g.N - 1e-6);
    b.lower = Math.max(0, lower);
    if (b.value <= lower) { b.exact = true; b.bySpectrum = true; }
    return b;
  }

  var JOBS = {
    bisect: function (g, a) { return bisectionBounded(g, a.opts); },
    pan: function (g, a, p) { return pancyclic(g, a.opts, p); },
    panevery: function (g, a, p) { return pancyclicEvery(g, a.opts, p); },
    hampath: function (g, a) { return hamPath(g, a.s, a.t, a.opts); },
    hamconn: function (g, a, p) { return hamConnected(g, a.opts, p); },
    onecycle: function (g, a) {
      var o = a.opts || {}, sub = subGraph(g, o.bv, o.be), t0 = now();
      var r = findCycle(sub, a.L, { ms: o.ms || 10000, through: o.through, edge: o.edge });
      if (r.status === 'found' && !checkCycle(g, r.cycle, o.bv, o.be)) r = { status: 'unknown' };
      r.ms = now() - t0; return r;
    },
    ftol: function (g, a, p) { return faultTolerance(g, a.opts, p); },
    wide: function (g, a, p) { return wideDiameter(g, a.opts, p); },
    summary: function (g, a, p) { return summary(g, a.opts, p); }
  };
  var baseRunJob = Net.runJob;
  Net.runJob = function (name, args, progress) {
    return JOBS[name] ? JOBS[name](Net.fromSpec(args.spec), args, progress) : baseRunJob(name, args, progress);
  };

  Net.subGraph = subGraph; Net.checkPath = checkPath; Net.checkCycle = checkCycle;
  Net.findPath = findPath; Net.findCycle = findCycle; Net.pancyclic = pancyclic; Net.pancyclicEvery = pancyclicEvery; Net.hamPath = hamPath; Net.hamConnected = hamConnected;
  Net.autoMap = autoMap; Net.symmetry = symmetry; Net.diameterUnder = diameterUnder; Net.faultTolerance = faultTolerance;
  Net.boundedPaths = boundedPaths; Net.lambda2 = lambda2; Net.bisectionBounded = bisectionBounded; Net.wideDiameter = wideDiameter; Net.summary = summary;
  return Net;
});

/* Interconnect Studio — independent spanning trees (sixth part of the engine). No DOM access.
   A tree is a parent array: par[v] is the parent of v, -1 at the root.
   Whatever builds the trees, checkTrees() verifies them separately before anything is reported. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./engine-res.js'));
  else root.Net = factory(root.Net);
})(typeof self !== 'undefined' ? self : this, function (Net) {
  'use strict';
  var now = Net.now, rng = Net.rng;

  /* ------------------------------------------------------------------ a small conflict-driven SAT solver
     Literals are 2v (variable true) and 2v+1 (false). solve() returns true, false (no solution exists) or null (time ran out). */
  function satSolver(nv) {
    var assign = new Int8Array(nv), level = new Int32Array(nv), reason = new Array(nv), trail = new Int32Array(nv), lim = [],
      act = new Float64Array(nv), phase = new Int8Array(nv), heap = new Int32Array(nv), hpos = new Int32Array(nv).fill(-1), seen = new Uint8Array(nv),
      watches = new Array(2 * nv), tn = 0, qh = 0, hn = 0, inc = 1, unsat = false, conflicts = 0, learnts = [], i;
    for (i = 0; i < 2 * nv; i++) watches[i] = [];
    for (i = 0; i < nv; i++) reason[i] = null;
    function val(l) { var a = assign[l >> 1]; return (l & 1) ? -a : a; }
    function up(p) { var v = heap[p]; while (p > 0) { var q = (p - 1) >> 1; if (act[heap[q]] >= act[v]) break; heap[p] = heap[q]; hpos[heap[p]] = p; p = q; } heap[p] = v; hpos[v] = p; }
    function down(p) {
      var v = heap[p];
      for (;;) { var c = 2 * p + 1; if (c >= hn) break; if (c + 1 < hn && act[heap[c + 1]] > act[heap[c]]) c++; if (act[heap[c]] <= act[v]) break; heap[p] = heap[c]; hpos[heap[p]] = p; p = c; }
      heap[p] = v; hpos[v] = p;
    }
    function insert(v) { if (hpos[v] >= 0) return; heap[hn] = v; hpos[v] = hn; up(hn++); }
    function pop() { var v = heap[0]; hpos[v] = -1; if (--hn > 0) { heap[0] = heap[hn]; hpos[heap[0]] = 0; down(0); } return v; }
    function bump(v) { if ((act[v] += inc) > 1e100) { for (var j = 0; j < nv; j++) act[j] *= 1e-100; inc *= 1e-100; } if (hpos[v] >= 0) up(hpos[v]); }
    function enqueue(l, from) { var v = l >> 1; assign[v] = (l & 1) ? -1 : 1; level[v] = lim.length; reason[v] = from; trail[tn++] = l; }
    function propagate() {
      while (qh < tn) {
        var f = trail[qh++] ^ 1, w = watches[f], a = 0, b = 0, n = w.length;
        while (a < n) {
          var c = w[a++]; if (c.del) continue;
          if (c[0] === f) { c[0] = c[1]; c[1] = f; }
          var first = c[0]; if (val(first) === 1) { w[b++] = c; continue; }
          var k = 2; for (; k < c.length; k++) if (val(c[k]) !== -1) break;
          if (k < c.length) { c[1] = c[k]; c[k] = f; watches[c[1]].push(c); continue; }
          w[b++] = c;
          if (val(first) === -1) { while (a < n) w[b++] = w[a++]; w.length = b; qh = tn; return c; }
          enqueue(first, c);
        }
        w.length = b;
      }
      return null;
    }
    function add(lits) { /* only before solve() */
      if (unsat) return;
      var c = [];
      for (var j = 0; j < lits.length; j++) { var l = lits[j], x = val(l); if (x === 1) return; if (x === 0 && c.indexOf(l) < 0) { if (c.indexOf(l ^ 1) >= 0) return; c.push(l); } }
      if (!c.length) { unsat = true; return; }
      if (c.length === 1) { enqueue(c[0], null); if (propagate()) unsat = true; return; }
      watches[c[0]].push(c); watches[c[1]].push(c);
    }
    function analyze(confl) {
      var out = [0], path = 0, p = -1, idx = tn - 1, c = confl, cur = lim.length, j;
      do {
        for (j = (p < 0 ? 0 : 1); j < c.length; j++) {
          var q = c[j], v = q >> 1;
          if (!seen[v] && level[v] > 0) { seen[v] = 1; bump(v); if (level[v] >= cur) path++; else out.push(q); }
        }
        while (!seen[trail[idx--] >> 1]);
        p = trail[idx + 1]; c = reason[p >> 1]; seen[p >> 1] = 0; path--;
      } while (path > 0);
      out[0] = p ^ 1;
      var keep = [out[0]];
      for (j = 1; j < out.length; j++) {
        var r = reason[out[j] >> 1], red = !!r;
        if (r) for (var k = 1; k < r.length; k++) { var u = r[k] >> 1; if (!seen[u] && level[u] > 0) { red = false; break; } }
        if (!red) keep.push(out[j]);
      }
      for (j = 1; j < out.length; j++) seen[out[j] >> 1] = 0;
      var bl = 0, bi = 1;
      for (j = 1; j < keep.length; j++) if (level[keep[j] >> 1] > bl) { bl = level[keep[j] >> 1]; bi = j; }
      if (keep.length > 1) { var t = keep[1]; keep[1] = keep[bi]; keep[bi] = t; }
      return { c: keep, bl: bl };
    }
    function cancel(bl) {
      if (lim.length <= bl) return;
      for (var j = tn - 1; j >= lim[bl]; j--) { var v = trail[j] >> 1; phase[v] = assign[v]; assign[v] = 0; reason[v] = null; insert(v); }
      tn = lim[bl]; qh = tn; lim.length = bl;
    }
    function luby(x) {
      var size = 1, seq = 0;
      while (size < x + 1) { seq++; size = 2 * size + 1; }
      while (size - 1 !== x) { size = (size - 1) >> 1; seq--; x %= size; }
      return Math.pow(2, seq);
    }
    function reduce() {
      learnts.sort(function (a, b) { return a.lbd - b.lbd || a.length - b.length; });
      var keepN = learnts.length >> 1, next = [];
      for (var j = 0; j < learnts.length; j++) { var c = learnts[j]; if (j < keepN || reason[c[0] >> 1] === c || c.lbd <= 2) next.push(c); else c.del = true; }
      learnts = next;
    }
    return {
      add: add,
      prefer: function (v, a) { act[v] = a; },
      value: function (v) { return assign[v] === 1; },
      conflicts: function () { return conflicts; },
      solve: function (o) {
        if (unsat) return false;
        var t0 = now(), ms = o.ms || 10000, r = 0, budget = 100, maxL = 4000, since = 0, v;
        for (v = 0; v < nv; v++) if (!assign[v]) insert(v);
        for (;;) {
          var confl = propagate();
          if (confl) {
            conflicts++; since++;
            if (!lim.length) return false;
            var an = analyze(confl), c = an.c; cancel(an.bl);
            if (c.length === 1) enqueue(c[0], null);
            else {
              var set = new Set(); for (var j = 0; j < c.length; j++) set.add(level[c[j] >> 1]);
              c.lbd = set.size; watches[c[0]].push(c); watches[c[1]].push(c); learnts.push(c); enqueue(c[0], c);
            }
            inc *= 1.052;
            if ((conflicts & 127) === 0) { if (now() - t0 > ms) return null; if (o.progress && (conflicts & 2047) === 0) o.progress(conflicts); }
            continue;
          }
          if (since >= budget) { since = 0; budget = 100 * luby(++r); cancel(0); if (now() - t0 > ms) return null; continue; }
          if (learnts.length >= maxL) { reduce(); maxL = Math.floor(maxL * 1.15); }
          v = -1; while (hn) { var x = pop(); if (!assign[x]) { v = x; break; } }
          if (v < 0) return true;
          lim.push(tn); enqueue(2 * v + (phase[v] === 1 ? 0 : 1), null);
        }
      }
    };
  }

  /* ------------------------------------------------------------------ the dimension rule for cube-like networks
     Write D(v) for the set of dimensions used when v is routed to the root by always correcting the highest differing bit.
     Tree i moves v along dimension i if i is not in D(v), and otherwise along the next member of D(v) after i in a fixed
     cyclic order. The orders below were checked exhaustively from every root for n <= 10. */
  var RULES = {
    hypercube: { order: function (n) { var a = []; for (var d = n - 1; d >= 0; d--) a.push(d); return a; }, text: 'the next set bit of v ⊕ r, going down cyclically' },
    mobius: { order: function (n) { var a = []; for (var d = n - 1; d >= 0; d--) a.push(d); return a; }, text: 'the next member of D(v), going down cyclically' },
    ltq: { order: function (n) { var a = []; for (var d = 0; d < n; d++) a.push(d); return a; }, text: 'the next member of D(v), going up cyclically' },
    crossed: {
      order: function (n) { var a = [], j; if (n & 1) a.push(n - 1); for (j = (n & ~1) - 2; j >= 0; j -= 2) a.push(j, j + 1); return a; },
      text: 'the next member of D(v), dimensions taken pair by pair from the top, the even one first'
    }
  };
  var RULE_CHECKED = 10;
  function dimensionTrees(g, r, family) {
    var rule = RULES[family], n = g.bits, N = g.N;
    if (!rule || !n || !g.val || N !== Math.pow(2, n)) return null;
    var nb = [], v, j, d;
    for (v = 0; v < N; v++) {
      var row = new Int32Array(n).fill(-1);
      for (j = 0; j < g.adj[v].length; j++) { d = g.edges[g.inc[v][j]][2]; if (d < n) row[d] = g.adj[v][j]; }
      for (d = 0; d < n; d++) if (row[d] < 0) return null;
      nb.push(row);
    }
    var D = new Int32Array(N);
    for (v = 0; v < N; v++) {
      var u = v, m = 0, steps = 0;
      while (u !== r) { d = 31 - Math.clz32(g.val[u] ^ g.val[r]); m ^= 1 << d; u = nb[u][d]; if (++steps > n) return null; }
      D[v] = m;
    }
    var order = rule.order(n), at = []; order.forEach(function (x, k) { at[x] = k; });
    var parents = [];
    for (var i = 0; i < n; i++) {
      var p = new Int32Array(N);
      for (v = 0; v < N; v++) {
        if (v === r) { p[v] = -1; continue; }
        d = i;
        if ((D[v] >> i) & 1) for (var s = 1; s <= n; s++) { d = order[(at[i] + s) % n]; if ((D[v] >> d) & 1) break; }
        p[v] = nb[v][d];
      }
      parents.push(p);
    }
    return { parents: parents, text: rule.text };
  }

  /* ------------------------------------------------------------------ an automorphism that rotates the root's links
     When one exists, the trees can be sought as rotations of each other, which makes the search many times smaller. */
  function rotation(g, r, ms) {
    var N = g.N, nbrs = g.adj[r], k = nbrs.length, t0 = now(), best = null, v;
    if (k < 2 || N > 4096) return null;
    var dist = Net.bfs(g, r).dist, sig = new Array(N);
    for (v = 0; v < N; v++) sig[v] = dist[v] * 4096 + g.adj[v].length;
    function consider(f) {
      if (!f) return;
      var seen = {}, cycles = [], d = 0, i;
      for (i = 0; i < k; i++) {
        if (seen[nbrs[i]]) continue;
        var cyc = [], x = nbrs[i];
        while (!seen[x]) { seen[x] = 1; cyc.push(x); x = f[x]; }
        if (x !== nbrs[i] || (d && cyc.length !== d)) return;
        d = cyc.length; cycles.push(cyc);
      }
      if (d < 2 || (best && d <= best.order)) return;
      for (v = 0; v < N; v++) { var y = v; for (i = 0; i < d; i++) y = f[y]; if (y !== v) return; }
      best = { map: f, order: d, cycles: cycles };
    }
    for (var j = 1; j < k && (!best || best.order < k) && now() - t0 < (ms || 1500); j++) {
      consider(Net.autoMap(g, [[r, r], [nbrs[0], nbrs[j]]], sig, 20000));
      for (var l = 0; l < k && (!best || best.order < k) && now() - t0 < (ms || 1500); l++)
        if (l !== j) consider(Net.autoMap(g, [[r, r], [nbrs[0], nbrs[j]], [nbrs[j], nbrs[l]]], sig, 20000));
    }
    return best;
  }

  /* ------------------------------------------------------------------ search for k independent spanning trees
     x[t][v][u]: u is the parent of v in tree t.  a[t][v][w]: w lies strictly between v and the root in tree t.
     a is closed upwards along parents and may never contain v itself (so there are no cycles); no w may be in a[t][v] and a[s][v]. */
  function satTrees(g, r, k, o) {
    var N = g.N, adj = g.adj, t0 = now(), deg = adj[r].length, rot = o.rot && k === deg ? o.rot : null, H = o.height || 0;
    var d = rot ? rot.order : 1, reps = rot ? rot.cycles.length : k, pinned = k === deg, rootChild = [], i, s, t, v, w, j, u, h;
    for (i = 0; i < reps; i++) rootChild.push(rot ? rot.cycles[i][0] : (pinned ? adj[r][i] : -1));
    var trees = [];
    for (i = 0; i < reps; i++) for (s = 0; s < d; s++) trees.push([i, s]);
    /* powers of the rotation and of its inverse */
    var fw = [], bw = [];
    for (s = 0; s < d; s++) {
      var f = new Int32Array(N), b = new Int32Array(N);
      for (v = 0; v < N; v++) f[v] = s ? rot.map[fw[s - 1][v]] : v;
      for (v = 0; v < N; v++) b[f[v]] = v;
      fw.push(f); bw.push(b);
    }
    var E2 = 2 * g.E, size = reps * E2 * N + reps * k * N * N / 2 + (H ? reps * E2 * H : 0);
    if (size > (o.limit || 5e6)) return { status: 'large' };
    if (H) {
      var near = Net.bfs(g, r).dist;
      for (v = 0; v < N; v++) if (near[v] > H) return { status: 'none', conflicts: 0 };
    }
    var xb = [], nv = 0;
    for (i = 0; i < reps; i++) { xb.push(new Int32Array(N)); for (v = 0; v < N; v++) { xb[i][v] = nv; if (v !== r) nv += adj[v].length; } }
    var a0 = nv; nv += reps * N * N;
    var L0 = nv; if (H) nv += reps * N * (H + 1);
    var S = satSolver(nv);
    function P(x) { return 2 * x; }
    function M(x) { return 2 * x + 1; }
    function A(i, v, w) { return a0 + (i * N + v) * N + w; }
    function L(i, v, h) { return L0 + (i * N + v) * (H + 1) + h; }
    var rnd = rng(o.seed || 17);
    for (i = 0; i < reps; i++) {
      for (v = 0; v < N; v++) {
        if (v === r) continue;
        var av = adj[v], base = xb[i][v], some = [];
        for (j = 0; j < av.length; j++) { some.push(P(base + j)); S.prefer(base + j, rnd()); }
        S.add(some);
        for (j = 0; j < av.length; j++) for (var q = j + 1; q < av.length; q++) S.add([M(base + j), M(base + q)]);
        S.add([M(A(i, v, v))]); S.add([M(A(i, v, r))]);
        for (j = 0; j < av.length; j++) {
          u = av[j]; if (u === r) continue;
          if (H === 1) { S.add([M(base + j)]); continue; }
          S.add([M(base + j), P(A(i, v, u))]);
          S.add([M(base + j), M(A(i, u, v))]);
          for (w = 0; w < N; w++) if (w !== r && w !== v && w !== u) S.add([M(base + j), M(A(i, u, w)), P(A(i, v, w))]);
          if (H) {
            S.add([M(base + j), P(L(i, v, 2))]);
            for (h = 2; h < H; h++) S.add([M(base + j), M(L(i, u, h)), P(L(i, v, h + 1))]);
            S.add([M(base + j), M(L(i, u, H))]);
          }
        }
        if (H) for (h = 2; h < H; h++) S.add([M(L(i, v, h + 1)), P(L(i, v, h))]);
      }
      /* with as many trees as links at the root, each tree leaves the root by one link of its own */
      var c = rootChild[i];
      if (c >= 0) {
        S.add([P(xb[i][c] + adj[c].indexOf(r))]);
        for (v = 0; v < N; v++) {
          if (v === r || v === c) continue;
          S.add([P(A(i, v, c))]);
          j = adj[v].indexOf(r); if (j >= 0) S.add([M(xb[i][v] + j)]);
        }
      }
    }
    for (i = 0; i < reps; i++) {
      for (t = 0; t < trees.length; t++) {
        var i2 = trees[t][0], sh = trees[t][1];
        if (i2 < i || (i2 === i && sh === 0)) continue;
        var back = bw[sh];
        for (v = 0; v < N; v++) {
          if (v === r) continue;
          for (w = 0; w < N; w++) if (w !== v && w !== r) S.add([M(A(i, v, w)), M(A(i2, back[v], back[w]))]);
          if (!pinned) { j = adj[v].indexOf(r); if (j >= 0) S.add([M(xb[i][v] + j), M(xb[i2][back[v]] + adj[back[v]].indexOf(r))]); }
        }
      }
    }
    var res = S.solve({ ms: Math.max(200, (o.ms || 20000) - (now() - t0)), progress: o.progress });
    if (res !== true) return { status: res === false ? 'none' : 'unknown', conflicts: S.conflicts() };
    var own = [];
    for (i = 0; i < reps; i++) {
      var p = new Int32Array(N).fill(-1);
      for (v = 0; v < N; v++) if (v !== r) for (j = 0; j < adj[v].length; j++) if (S.value(xb[i][v] + j)) { p[v] = adj[v][j]; break; }
      own.push(p);
    }
    var parents = trees.map(function (tr) {
      var src = own[tr[0]], map = fw[tr[1]], inv = bw[tr[1]], out = new Int32Array(N).fill(-1);
      for (var x = 0; x < N; x++) if (x !== r) out[x] = map[src[inv[x]]];
      return out;
    });
    return { status: 'found', parents: parents, conflicts: S.conflicts(), rotated: rot ? rot.order : 0 };
  }

  /* ------------------------------------------------------------------ independent check */
  function depths(par, r) {
    var N = par.length, d = new Int32Array(N).fill(-1), v;
    d[r] = 0;
    for (v = 0; v < N; v++) {
      if (d[v] >= 0 || par[v] < 0) continue;
      var u = v, chain = [];
      while (u >= 0 && d[u] < 0 && chain.length <= N) { chain.push(u); u = par[u]; }
      if (u < 0 || d[u] < 0) continue; /* a cycle, or a path that ends elsewhere */
      for (var i = chain.length - 1, x = d[u]; i >= 0; i--) d[chain[i]] = ++x;
    }
    return d;
  }
  function checkTrees(g, r, parents, o) {
    o = o || {};
    var N = g.N, k = parents.length, bv = o.bv, be = o.be, bad = [], count = 0, v, t, stats = [], heads = [];
    function report(p) { count++; if (bad.length < 40) bad.push(p); }
    for (t = 0; t < k; t++) {
      var par = parents[t], wrong = false;
      for (v = 0; v < N; v++) {
        if (v === r || (bv && bv[v])) continue;
        var p = par[v];
        if (p < 0) { report({ kind: 'missing', t: t, v: v }); wrong = true; continue; }
        var e = g.edgeId(v, p);
        if (e < 0 || (be && be[e]) || (bv && bv[p])) { report({ kind: 'link', t: t, v: v, w: p }); wrong = true; }
      }
      var d = depths(par, r), h = 0, sum = 0, n = 0, inner = new Uint8Array(N), leaves = 0;
      for (v = 0; v < N; v++) {
        if (v === r || (bv && bv[v])) continue;
        if (d[v] < 0) { if (par[v] >= 0) report({ kind: 'cycle', t: t, v: v }); continue; }
        if (d[v] > h) h = d[v];
        sum += d[v]; n++; inner[par[v]] = 1;
      }
      for (v = 0; v < N; v++) if (v !== r && d[v] > 0 && !inner[v]) leaves++;
      heads.push(d);
      stats.push({ height: h, mean: n ? sum / n : 0, spanned: n, leaves: leaves, ok: !wrong });
    }
    /* for every vertex: the k paths to the root must not meet, and at most one may be the bare link */
    var mark = new Int32Array(N).fill(-1), who = new Int32Array(N), pairs = 0;
    for (v = 0; v < N; v++) {
      if (v === r || (bv && bv[v])) continue;
      var direct = -1;
      for (t = 0; t < k; t++) {
        if (heads[t][v] < 0) continue;
        if (parents[t][v] === r) { if (direct >= 0) report({ kind: 'direct', t: direct, t2: t, v: v }); else direct = t; }
        var u = parents[t][v], steps = 0;
        while (u !== r && u >= 0 && steps++ < N) {
          if (mark[u] === v && who[u] !== t) { report({ kind: 'share', t: who[u], t2: t, v: v, w: u }); break; }
          mark[u] = v; who[u] = t; u = parents[t][u];
        }
      }
      pairs++;
    }
    return { ok: count === 0, k: k, root: r, bad: bad, count: count, trees: stats, vertices: pairs, height: stats.reduce(function (m, s) { return Math.max(m, s.height); }, 0) };
  }
  /* for each vertex, how many of its tree paths to the root survive the faults */
  function treeSurvival(g, r, parents, bv, be) {
    var N = g.N, k = parents.length, alive = new Int32Array(N), min = k, worst = -1, v, t, live = 0;
    for (t = 0; t < k; t++) {
      var par = parents[t], state = new Int8Array(N);
      state[r] = bv && bv[r] ? -1 : 1;
      for (v = 0; v < N; v++) {
        var u = v, chain = [];
        while (u >= 0 && !state[u] && chain.length <= N) { chain.push(u); u = par[u]; }
        var ok = u >= 0 ? state[u] : -1;
        for (var i = chain.length - 1; i >= 0; i--) {
          var x = chain[i], e = par[x] >= 0 ? g.edgeId(x, par[x]) : -1;
          if (ok === 1 && ((bv && bv[x]) || e < 0 || (be && be[e]))) ok = -1;
          state[x] = ok || -1;
        }
        if (state[v] === 1) alive[v]++;
      }
    }
    for (v = 0; v < N; v++) {
      if (v === r || (bv && bv[v])) continue;
      live++; if (alive[v] < min) { min = alive[v]; worst = v; }
    }
    return { min: live ? min : 0, worst: worst, alive: alive };
  }

  /* the largest number of internally disjoint paths that every vertex has to the root */
  function rootedBound(g, r) {
    var best = g.adj[r].length, v;
    for (v = 0; v < g.N; v++) if (v !== r && g.adj[v].length < best) best = g.adj[v].length;
    if (best <= 1) return best;
    for (v = 0; v < g.N && best > 1; v++) {
      if (v === r) continue;
      var n = Net.disjointPaths(g, r, v).length;
      if (n < best) best = n;
    }
    return best;
  }

  /* o: { family, k, method: 'auto'|'rule'|'search', lowest, ms } */
  function buildTrees(g, o, progress) {
    o = o || {};
    var r = o.root || 0, t0 = now(), ms = o.ms || 20000, out = { root: r }, tell = progress || function () {};
    var bound = g.N > 1 ? rootedBound(g, r) : 0, k = o.k || bound;
    out.bound = bound; out.k = k;
    if (k < 1) { out.status = 'none'; out.why = 'the root cannot reach every vertex'; return out; }
    if (k > bound) { out.status = 'none'; out.why = 'some vertex has only ' + bound + ' internally disjoint paths to the root, so at most ' + bound + ' trees can be independent'; return out; }
    function left() { return Math.max(500, ms - (now() - t0)); }
    var found = null;
    if (o.method !== 'search') {
      var rule = dimensionTrees(g, r, o.family);
      if (rule && k <= rule.parents.length) { found = rule.parents.slice(0, k); out.method = 'rule'; out.rule = rule.text; out.proven = g.bits <= RULE_CHECKED; }
      else if (o.method === 'rule') { out.status = 'unavailable'; return out; }
    }
    var rot = null, note = function (c) { tell({ stage: found ? 'lower' : 'search', height: out.height || 0, conflicts: c }); };
    if (!found) {
      tell({ stage: 'search', conflicts: 0 });
      rot = o.symmetry === false || k !== g.adj[r].length ? null : rotation(g, r);
      var res = null;
      if (rot) {
        res = satTrees(g, r, k, { rot: rot, ms: left() * 0.5, progress: note });
        if (res.status === 'found') out.rotated = res.rotated;
      }
      if (!res || res.status !== 'found') res = satTrees(g, r, k, { ms: left(), progress: note });
      if (res.status !== 'found') { out.status = res.status; out.ms = now() - t0; return out; }
      found = res.parents; out.method = 'search';
    }
    var chk = checkTrees(g, r, found);
    out.height = chk.height;
    if (o.lowest && chk.ok) {
      if (!rot && o.symmetry !== false && k === g.adj[r].length) rot = rotation(g, r);
      var floor = Math.max.apply(null, Array.prototype.slice.call(Net.bfs(g, r).dist));
      while (out.height > floor && now() - t0 < ms) {
        tell({ stage: 'lower', height: out.height, conflicts: 0 });
        var want = out.height - 1, low = null;
        if (rot) low = satTrees(g, r, k, { rot: rot, height: want, ms: left() * 0.4, progress: note });
        if (!low || low.status !== 'found') low = satTrees(g, r, k, { height: want, ms: left(), progress: note });
        if (low.status !== 'found') { out.lowest = low.status === 'none' ? 'proved' : 'open'; break; }
        var c2 = checkTrees(g, r, low.parents);
        if (!c2.ok || c2.height > want) break;
        found = low.parents; chk = c2; out.height = c2.height; out.method = 'search'; out.rotated = low.rotated;
      }
      if (out.height <= floor) out.lowest = 'proved';
      else if (!out.lowest) out.lowest = 'open';
    }
    out.status = chk.ok ? 'found' : 'failed';
    out.parents = found; out.check = chk; out.ms = now() - t0;
    return out;
  }

  /* ------------------------------------------------------------------ vertices as values, for user-written code */
  function nodeView(g) {
    var N = g.N, kind, toValue, key = new Map(), i;
    if (g.val && g.bits) { kind = 'bits'; toValue = function (v) { return g.val[v]; }; for (i = 0; i < N; i++) key.set(g.val[i], i); }
    else if (g.perm) { kind = 'perm'; toValue = function (v) { return g.perm[v].slice(); }; for (i = 0; i < N; i++) key.set(g.perm[i].join(','), i); }
    else if (g.coords) { kind = 'coords'; toValue = function (v) { return g.coords[v].slice(); }; for (i = 0; i < N; i++) key.set(g.coords[i].join(','), i); }
    else {
      var plain = g.labels.every(function (l, v) { return String(l) === String(v); });
      kind = plain ? 'index' : 'label';
      toValue = plain ? function (v) { return v; } : function (v) { return String(g.labels[v]); };
      for (i = 0; i < N; i++) key.set(plain ? i : String(g.labels[i]), i);
    }
    function toIndex(x) {
      if (x === undefined || x === null) return -1;
      var j = key.get(Array.isArray(x) ? x.join(',') : x);
      if (j === undefined && typeof x === 'string') j = g.labels.indexOf(x);
      return j === undefined || j < 0 ? -1 : j;
    }
    var net = {
      N: N, n: g.bits || (g.meta && (g.meta.n || g.meta.permN)) || 0, k: (g.meta && g.meta.k) || 0,
      neighbors: function (x) { var v = toIndex(x); return v < 0 ? [] : g.adj[v].map(toValue); },
      /* the neighbour along dimension (edge class) d */
      along: function (x, d) { var v = toIndex(x); if (v < 0) return undefined; for (var j = 0; j < g.adj[v].length; j++) if (g.edges[g.inc[v][j]][2] === d) return toValue(g.adj[v][j]); return undefined; },
      adjacent: function (x, y) { var a = toIndex(x), b = toIndex(y); return a >= 0 && b >= 0 && g.edgeId(a, b) >= 0; },
      label: function (x) { var v = toIndex(x); return v < 0 ? '' : String(g.labels[v]); },
      vertex: function (label) { var v = g.labels.indexOf(String(label)); return v < 0 ? undefined : toValue(v); },
      index: function (x) { return toIndex(x); },
      bit: function (x, i) { return (x >> i) & 1; },
      flip: function (x, i) { return x ^ (1 << i); },
      highest: function (x) { return x ? 31 - Math.clz32(x) : -1; },
      lowest: function (x) { return x ? 31 - Math.clz32(x & -x) : -1; }
    };
    return { kind: kind, toValue: toValue, toIndex: toIndex, net: net };
  }

  /* Trees typed or coded by the user: a table "vertex, parent in T1, parent in T2, ..." or a function parent(v, i, root, net). */
  function parseTrees(g, text, r) {
    var N = g.N, src = String(text || '').trim();
    if (!src) return { error: 'Paste a table of parents or a function first.' };
    var view = nodeView(g), v, t;
    if (/\bfunction\b|=>/.test(src)) {
      var fn, k;
      try {
        /* eslint-disable no-new-func */
        var made = new Function(src + '\n;return { parent: typeof parent === "function" ? parent : null, trees: typeof trees !== "undefined" ? trees : 0 };')();
        fn = made.parent; k = typeof made.trees === 'function' ? made.trees(view.net) : made.trees;
      } catch (e) { return { error: 'The code does not run: ' + e.message }; }
      if (!fn) return { error: 'Define a function parent(v, i, root, net).' };
      k = k || view.net.n || g.adj[r].length;
      if (!(k >= 1 && k <= 64)) return { error: 'Set var trees = a number between 1 and 64.' };
      var parents = [];
      for (t = 0; t < k; t++) {
        var p = new Int32Array(N).fill(-1);
        for (v = 0; v < N; v++) {
          if (v === r) continue;
          try { p[v] = view.toIndex(fn(view.toValue(v), t, view.toValue(r), view.net)); }
          catch (e2) { return { error: 'parent() failed at vertex ' + g.labels[v] + ', tree ' + t + ': ' + e2.message }; }
        }
        parents.push(p);
      }
      return { parents: parents, root: r };
    }
    var rows = src.split(/\r?\n/).map(function (l) { return l.trim(); }).filter(function (l) { return l && l[0] !== '#'; })
      .map(function (l) { return (/[,;\t]/.test(l) ? l.split(/[,;\t]/) : l.split(/\s+/)).map(function (c) { return c.trim().replace(/^"(.*)"$/, '$1'); }); });
    var at = new Map(); g.labels.forEach(function (l, i) { at.set(String(l), i); });
    if (rows.length && !at.has(rows[0][0])) rows.shift();
    if (!rows.length) return { error: 'No rows start with a vertex label of this network.' };
    var K = Math.max.apply(null, rows.map(function (c) { return c.length - 1; }));
    if (K < 1) return { error: 'Each row needs a vertex and at least one parent.' };
    var out = [];
    for (t = 0; t < K; t++) out.push(new Int32Array(N).fill(-1));
    var roots = [];
    for (var q = 0; q < rows.length; q++) {
      var c = rows[q], x = at.get(c[0]);
      if (x === undefined) return { error: '“' + c[0] + '” is not a vertex of this network.' };
      var any = false;
      for (t = 0; t < K; t++) {
        var s = c[t + 1];
        if (s === undefined || s === '' || s === '-' || s === '–') continue;
        var y = at.get(s);
        if (y === undefined) return { error: 'Row ' + c[0] + ': “' + s + '” is not a vertex.' };
        out[t][x] = y; any = true;
      }
      if (!any) roots.push(x);
    }
    var rootV = roots.length === 1 ? roots[0] : r;
    for (t = 0; t < K; t++) out[t][rootV] = -1;
    return { parents: out, root: rootV };
  }

  /* tidy positions for drawing a rooted tree: leaves side by side, parents centred above their children */
  function treeLayout(par, r) {
    var N = par.length, kids = [], x = new Float64Array(N), y = depths(par, r), next = 0, v, height = 0;
    for (v = 0; v < N; v++) kids.push([]);
    for (v = 0; v < N; v++) if (v !== r && par[v] >= 0 && y[v] > 0) kids[par[v]].push(v);
    var size = new Int32Array(N);
    (function count(u) { size[u] = 1; kids[u].forEach(function (c) { count(c); size[u] += size[c]; }); })(r);
    (function place(u) {
      if (y[u] > height) height = y[u];
      if (!kids[u].length) { x[u] = next++; return; }
      kids[u].sort(function (a, b) { return size[b] - size[a] || a - b; });
      kids[u].forEach(place);
      x[u] = (x[kids[u][0]] + x[kids[u][kids[u].length - 1]]) / 2;
    })(r);
    return { x: x, y: y, width: Math.max(1, next), height: height };
  }

  var baseRunJob = Net.runJob;
  Net.runJob = function (name, args, progress) {
    if (name === 'trees') return buildTrees(Net.fromSpec(args.spec), args.opts, progress);
    if (name === 'usertrees') {
      var g = Net.fromSpec(args.spec), p = parseTrees(g, args.text, args.root);
      if (p.error) return p;
      p.check = checkTrees(g, p.root, p.parents);
      return p;
    }
    return baseRunJob(name, args, progress);
  };

  Net.satSolver = satSolver; Net.dimensionTrees = dimensionTrees; Net.rotation = rotation; Net.satTrees = satTrees;
  Net.checkTrees = checkTrees; Net.treeSurvival = treeSurvival; Net.buildTrees = buildTrees; Net.parseTrees = parseTrees;
  Net.treeDepths = depths; Net.treeLayout = treeLayout; Net.nodeView = nodeView;
  return Net;
});

/* Interconnect Studio — routing functions: run them on all pairs, measure them, check for deadlock (seventh part of the engine). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./engine-span.js'));
  else root.Net = factory(root.Net);
})(typeof self !== 'undefined' ? self : this, function (Net) {
  'use strict';
  var now = Net.now, rng = Net.rng;
  var VMAX = 8;

  function compile(code) {
    var made;
    try {
      /* eslint-disable no-new-func */
      made = new Function(String(code) + '\n;return { next: typeof next === "function" ? next : null, route: typeof route === "function" ? route : null };')();
    } catch (e) { return { error: 'The code does not run: ' + e.message }; }
    if (!made.next && !made.route) return { error: 'Define a function next(u, t, net) or route(s, t, net).' };
    return made;
  }

  /* hop distances to every vertex, avoiding faults */
  function distFrom(g, s, bv, be, out, queue) {
    var h = 0, e = 1, j;
    out.fill(-1);
    if (bv && bv[s]) return out;
    out[s] = 0; queue[0] = s;
    while (h < e) {
      var u = queue[h++], a = g.adj[u], ie = g.inc[u];
      for (j = 0; j < a.length; j++) {
        var w = a[j];
        if (out[w] >= 0 || (be && be[ie[j]]) || (bv && bv[w])) continue;
        out[w] = out[u] + 1; queue[e++] = w;
      }
    }
    return out;
  }
  function channel(g, u, v) { var e = g.edgeId(u, v); return e < 0 ? -1 : 2 * e + (g.edges[e][0] === u ? 0 : 1); }
  function channelEnds(g, c) { var e = g.edges[c >> 1]; return (c & 1) ? [e[1], e[0]] : [e[0], e[1]]; }

  /* A routing from the user's code: path(s, t) gives { v: vertex indices, vc: virtual channel per hop, error } */
  function userRouting(g, code, o) {
    o = o || {};
    var made = compile(code);
    if (made.error) return made;
    var view = Net.nodeView(g), net = view.net, bv = o.bv, be = o.be, val = view.toValue, idx = view.toIndex, limit = 2 * g.N + 8;
    net.faulty = function (x) { var v = idx(x); return v >= 0 && !!(bv && bv[v]); };
    net.faultyLink = function (x, y) { var a = idx(x), b = idx(y), e = a < 0 || b < 0 ? -1 : g.edgeId(a, b); return e >= 0 && !!((be && be[e]) || (bv && (bv[a] || bv[b]))); };
    function hop(r) {
      if (r === undefined || r === null) return { error: 'gave no next hop' };
      var to = r, vc = 0;
      if (typeof r === 'object' && !Array.isArray(r)) { to = r.to; vc = r.vc | 0; }
      var v = idx(to);
      if (v < 0) return { error: 'returned something that is not a vertex' };
      if (vc < 0 || vc >= VMAX) return { error: 'used a virtual channel outside 0–' + (VMAX - 1) };
      return { v: v, vc: vc };
    }
    function legal(u, v) {
      var e = g.edgeId(u, v);
      if (e < 0) return 'stepped to a vertex that is not a neighbour';
      if (bv && bv[v]) return 'entered a faulty vertex';
      if (be && be[e]) return 'used a faulty link';
      return null;
    }
    function viaNext(s, t) {
      var path = [s], vcs = [], u = s, prev, vc = 0, seen = new Set();
      while (u !== t) {
        var state = u + ':' + (prev === undefined ? '-' : prev) + ':' + vc;
        if (seen.has(state) || path.length > limit) return { v: path, vc: vcs, error: 'went round in a loop' };
        seen.add(state);
        var r;
        try { r = made.next(val(u), val(t), net, prev === undefined ? undefined : val(prev), vc); }
        catch (e) { return { v: path, vc: vcs, error: 'threw: ' + e.message }; }
        var h = hop(r);
        if (h.error) return { v: path, vc: vcs, error: h.error };
        var why = legal(u, h.v);
        if (why) return { v: path.concat([h.v]), vc: vcs.concat([h.vc]), error: why };
        prev = u; u = h.v; vc = h.vc; path.push(u); vcs.push(vc);
      }
      return { v: path, vc: vcs };
    }
    function viaRoute(s, t) {
      var r;
      try { r = made.route(val(s), val(t), net); } catch (e) { return { v: [s], vc: [], error: 'threw: ' + e.message }; }
      if (!Array.isArray(r) || !r.length) return { v: [s], vc: [], error: 'gave no path' };
      var path = [], vcs = [], i;
      for (i = 0; i < r.length; i++) {
        var h = hop(r[i]);
        if (h.error) return { v: path.length ? path : [s], vc: vcs, error: h.error };
        if (i === 0) { if (h.v !== s) return { v: [s], vc: [], error: 'the path does not start at the source' }; path.push(s); continue; }
        var why = legal(path[path.length - 1], h.v);
        path.push(h.v); vcs.push(h.vc);
        if (why) return { v: path, vc: vcs, error: why };
        if (path.length > 4 * g.N) return { v: path.slice(0, limit), vc: vcs, error: 'went round in a loop' };
      }
      if (path[path.length - 1] !== t) return { v: path, vc: vcs, error: 'stopped before the destination' };
      return { v: path, vc: vcs };
    }
    return { path: made.next ? viaNext : viaRoute, style: made.next ? 'next' : 'route' };
  }

  /* always the first neighbour that is one step nearer, lowest dimension (edge class) first */
  function shortestRouting(g, o) {
    o = o || {};
    var cache = [], q = new Int32Array(g.N);
    function to(t) { return cache[t] || (cache[t] = distFrom(g, t, o.bv, o.be, new Int32Array(g.N), q)); }
    function step(u, d) {
      var a = g.adj[u], ie = g.inc[u], best = -1, key = Infinity, j;
      for (j = 0; j < a.length; j++) {
        if (d[a[j]] !== d[u] - 1 || (o.be && o.be[ie[j]])) continue;
        var k = g.edges[ie[j]][2] * g.N + a[j];
        if (k < key) { key = k; best = a[j]; }
      }
      return best;
    }
    return {
      path: function (s, t) {
        var d = to(t), path = [s], vcs = [], u = s;
        if (d[s] < 0) return { v: path, vc: vcs, error: 'no path exists' };
        while (u !== t) { u = step(u, d); path.push(u); vcs.push(0); }
        return { v: path, vc: vcs };
      },
      style: 'shortest'
    };
  }

  /* ---------------------------------------------------------------- channel-dependency graph */
  function findDependencyCycle(succ) {
    var state = new Map(), found = null;
    var keys = Array.from(succ.keys());
    for (var i = 0; i < keys.length && !found; i++) {
      if (state.get(keys[i])) continue;
      var stack = [[keys[i], null]], trail = [];
      while (stack.length && !found) {
        var top = stack[stack.length - 1], c = top[0];
        if (!top[1]) { state.set(c, 1); trail.push(c); top[1] = succ.has(c) ? succ.get(c).values() : [].values(); }
        var nx = top[1].next();
        if (nx.done) { state.set(c, 2); trail.pop(); stack.pop(); continue; }
        var d = nx.value, sd = state.get(d);
        if (sd === 1) found = trail.slice(trail.indexOf(d));
        else if (!sd) stack.push([d, null]);
      }
    }
    if (!found) return null;
    /* the shortest cycle through any channel of the one found is easier to read */
    var best = found, t0 = now();
    for (var k = 0; k < found.length && best.length > 2 && now() - t0 < 400; k++) {
      var s = found[k], prev = new Map(), queue = [s], h = 0, hit = null;
      while (h < queue.length && !hit) {
        var x = queue[h++], set = succ.get(x);
        if (!set) continue;
        for (var y of set) {
          if (y === s) { hit = x; break; }
          if (!prev.has(y)) { prev.set(y, x); queue.push(y); }
        }
      }
      if (hit !== null) {
        var cyc = [hit];
        while (cyc[0] !== s) cyc.unshift(prev.get(cyc[0]));
        if (cyc.length < best.length) best = cyc;
      }
    }
    return best;
  }
  function addDeps(g, succ, path, vcs, used) {
    var last = -1, i;
    for (i = 0; i + 1 < path.length; i++) {
      var c = channel(g, path[i], path[i + 1]) * VMAX + (vcs[i] || 0);
      used.add(c);
      if (last >= 0) { var s = succ.get(last); if (!s) succ.set(last, s = new Set()); s.add(c); }
      last = c;
    }
  }
  function describeCycle(g, cyc) {
    return cyc.map(function (c) { var e = channelEnds(g, Math.floor(c / VMAX)); return { u: e[0], v: e[1], vc: c % VMAX }; });
  }
  /* every move a minimal adaptive router may make */
  function adaptiveDependencies(g, o) {
    o = o || {};
    var N = g.N, d = new Int32Array(N), q = new Int32Array(N), succ = new Map(), used = new Set(), t, v, i, j;
    for (t = 0; t < N; t++) {
      if (o.bv && o.bv[t]) continue;
      distFrom(g, t, o.bv, o.be, d, q);
      for (v = 0; v < N; v++) {
        if (d[v] <= 0) continue;
        var a = g.adj[v], ie = g.inc[v], outs = [];
        for (j = 0; j < a.length; j++) if (d[a[j]] === d[v] - 1 && !(o.be && o.be[ie[j]])) { var c = channel(g, v, a[j]) * VMAX; outs.push(c); used.add(c); }
        for (i = 0; i < a.length; i++) {
          var u = a[i];
          if (d[u] !== d[v] + 1 || (o.be && o.be[ie[i]])) continue;
          var into = channel(g, u, v) * VMAX, s = succ.get(into);
          if (!s) succ.set(into, s = new Set());
          used.add(into);
          for (j = 0; j < outs.length; j++) s.add(outs[j]);
        }
      }
    }
    var cyc = findDependencyCycle(succ), n = 0;
    succ.forEach(function (s) { n += s.size; });
    return { acyclic: !cyc, cycle: cyc ? describeCycle(g, cyc) : null, channels: used.size, dependencies: n };
  }

  /* ---------------------------------------------------------------- run a routing over all pairs */
  function analyseRouting(g, routing, o, progress) {
    o = o || {};
    var N = g.N, bv = o.bv, be = o.be, t0 = now(), live = [], v, i;
    for (v = 0; v < N; v++) if (!(bv && bv[v])) live.push(v);
    var M = live.length, total = M * (M - 1), budget = o.pairs || 1200000, sampled = total > budget;
    var res = {
      pairs: total, tested: 0, sampled: sampled, delivered: 0, failed: 0, unreachable: 0, reasons: {}, examples: [], optimal: 0, repeats: 0,
      sumLen: 0, sumDist: 0, sumStretch: 0, maxExtra: 0, maxLen: 0, diameter: 0, worst: null, longest: null, matrix: [], vcs: 1, style: routing.style
    };
    var succ = new Map(), used = new Set(), load = new Float64Array(2 * g.E), dist = new Int32Array(N), q = new Int32Array(N), stamp = new Int32Array(N), round = 0;
    var rnd = rng(o.seed || 5), per = sampled ? Math.max(1, Math.floor(budget / M)) : M - 1, last = now();
    for (var si = 0; si < M; si++) {
      var s = live[si];
      distFrom(g, s, bv, be, dist, q);
      for (v = 0; v < N; v++) if (dist[v] > res.diameter) res.diameter = dist[v];
      for (var k = 0; k < per; k++) {
        var t = live[sampled ? Math.floor(rnd() * M) : (k < si ? k : k + 1)];
        if (t === s) continue;
        if (dist[t] < 0) { res.unreachable++; continue; }
        res.tested++;
        var p = routing.path(s, t), path = p.v;
        if (p.error) {
          res.failed++;
          res.reasons[p.error] = (res.reasons[p.error] || 0) + 1;
          if (res.examples.length < 6) res.examples.push({ s: s, t: t, reason: p.error, path: path.slice(0, 60), dist: dist[t] });
          /* a routing that fails everywhere need not be run to the end */
          if (res.failed > 2000 && !res.delivered) { si = M; break; }
          continue;
        }
        var len = path.length - 1, d = dist[t], extra = len - d;
        res.delivered++; res.sumLen += len; res.sumDist += d; res.sumStretch += len / d;
        if (extra === 0) res.optimal++;
        round++;
        var again = false;
        for (i = 0; i < path.length; i++) { if (stamp[path[i]] === round) again = true; stamp[path[i]] = round; }
        if (again) res.repeats++;
        if (extra > res.maxExtra) { res.maxExtra = extra; res.worst = { s: s, t: t, path: path.slice(), dist: d }; }
        if (len > res.maxLen) { res.maxLen = len; res.longest = { s: s, t: t, path: path.slice(), dist: d }; }
        var row = res.matrix[d] || (res.matrix[d] = []);
        row[len] = (row[len] || 0) + 1;
        for (i = 0; i < len; i++) { var c = channel(g, path[i], path[i + 1]); load[c]++; if (p.vc[i] + 1 > res.vcs) res.vcs = p.vc[i] + 1; }
        addDeps(g, succ, path, p.vc, used);
      }
      if (progress && now() - last > 250) { last = now(); progress({ done: si + 1, total: M }); }
    }
    var cyc = findDependencyCycle(succ), deps = 0;
    succ.forEach(function (x) { deps += x.size; });
    res.deadlock = { acyclic: !cyc, cycle: cyc ? describeCycle(g, cyc) : null, channels: used.size, dependencies: deps };
    var links = 0, sum = 0, max = 0, maxc = -1;
    for (i = 0; i < 2 * g.E; i++) {
      var e = g.edges[i >> 1];
      if ((be && be[i >> 1]) || (bv && (bv[e[0]] || bv[e[1]]))) continue;
      links++; sum += load[i];
      if (load[i] > max) { max = load[i]; maxc = i; }
    }
    res.load = { max: max, mean: links ? sum / links : 0, maxLink: maxc >= 0 ? channelEnds(g, maxc) : null, perEdge: new Float64Array(g.E) };
    for (i = 0; i < 2 * g.E; i++) res.load.perEdge[i >> 1] += load[i];
    res.ms = now() - t0;
    return res;
  }

  /* one line per ordered pair */
  function routingCsv(g, routing, o) {
    o = o || {};
    var N = g.N, bv = o.bv, rows = ['source,destination,distance,length,status,path'], dist = new Int32Array(N), q = new Int32Array(N), s, t;
    function cell(x) { x = String(x); return /[",\n]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x; }
    for (s = 0; s < N; s++) {
      if (bv && bv[s]) continue;
      distFrom(g, s, o.bv, o.be, dist, q);
      for (t = 0; t < N; t++) {
        if (t === s || (bv && bv[t]) || dist[t] < 0) continue;
        var p = routing.path(s, t);
        rows.push([cell(g.labels[s]), cell(g.labels[t]), dist[t], p.error ? '' : p.v.length - 1, cell(p.error || 'ok'), cell(p.v.map(function (v) { return g.labels[v]; }).join(' '))].join(','));
      }
    }
    return rows.join('\n') + '\n';
  }

  function routingFor(g, args) {
    return args.code ? userRouting(g, args.code, args.opts) : shortestRouting(g, args.opts);
  }
  var baseRunJob = Net.runJob;
  Net.runJob = function (name, args, progress) {
    if (name === 'route' || name === 'routepath' || name === 'routecsv') {
      var g = Net.fromSpec(args.spec), r = routingFor(g, args);
      if (r.error) return r;
      if (name === 'route') return analyseRouting(g, r, args.opts, progress);
      if (name === 'routecsv') return { csv: routingCsv(g, r, args.opts) };
      return r.path(args.s, args.t);
    }
    return baseRunJob(name, args, progress);
  };

  Net.userRouting = userRouting; Net.shortestRouting = shortestRouting; Net.analyseRouting = analyseRouting; Net.routingCsv = routingCsv;
  Net.adaptiveDependencies = adaptiveDependencies; Net.findDependencyCycle = findDependencyCycle; Net.channelEnds = channelEnds;
  Net.hopsFrom = distFrom; Net.channelOf = channel;
  return Net;
});

/* Interconnect Studio — packet-level simulation and collective operations (eighth part of the engine).
   Model: every directed link carries one flit per cycle; packets of L flits wait in an unbounded queue in front of
   each link (all links of a node can send at once); a router adds `delay` cycles per hop. With virtual cut-through a
   packet moves on as soon as its head has arrived, with store-and-forward only when its tail has. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./engine-route.js'));
  else root.Net = factory(root.Net);
})(typeof self !== 'undefined' ? self : this, function (Net) {
  'use strict';
  var now = Net.now, rng = Net.rng;
  var SIM_MAX = 2048;

  /* ---------------------------------------------------------------- what every run needs about the network */
  function prepare(g, o) {
    var N = g.N, bv = o.bv, be = o.be, live = [], v;
    for (v = 0; v < N; v++) if (!(bv && bv[v])) live.push(v);
    var routing = null;
    if (o.routing === 'user') {
      routing = Net.userRouting(g, o.code, { bv: bv, be: be });
      if (routing.error) return routing;
    } else if (o.routing === 'shortest') routing = Net.shortestRouting(g, { bv: bv, be: be });
    var dist = null, q = new Int32Array(N), tmp = new Int32Array(N);
    if (!routing) {
      dist = new Int16Array(N * N).fill(-1);
      live.forEach(function (t) { Net.hopsFrom(g, t, bv, be, tmp, q); dist.set(tmp, t * N); });
    }
    /* who talks to whom */
    var pattern = o.pattern || 'uniform', dest = null;
    if (pattern !== 'uniform') {
      dest = Net.patternDest(g, pattern, rng(o.seed || 99));
      for (v = 0; v < N; v++) if (dest[v] === v || (dest[v] >= 0 && bv && bv[dest[v]])) dest[v] = -1;
    }
    var reach = new Map();
    function reachable(s, t) {
      if (dist) return dist[t * N + s] >= 0;
      var row = reach.get(s);
      if (!row) { row = Net.hopsFrom(g, s, bv, be, new Int32Array(N), q); reach.set(s, row); }
      return row[t] >= 0;
    }
    return { g: g, N: N, live: live, bv: bv, be: be, routing: routing, dist: dist, dest: dest, pattern: pattern, reachable: reachable };
  }
  /* channels of a fixed routing, computed once per pair */
  function pathCache(ctx) {
    var cache = new Map(), g = ctx.g, errors = { count: 0, first: null };
    return {
      errors: errors,
      get: function (s, t) {
        var key = s * ctx.N + t, p = cache.get(key);
        if (p !== undefined) return p;
        var r = ctx.routing.path(s, t);
        if (r.error) { errors.count++; if (!errors.first) errors.first = { s: s, t: t, reason: r.error }; p = null; }
        else { p = new Int32Array(r.v.length - 1); for (var i = 0; i + 1 < r.v.length; i++) p[i] = Net.channelOf(g, r.v[i], r.v[i + 1]); }
        cache.set(key, p);
        return p;
      }
    };
  }

  /* The largest traffic on any link when every node offers one flit per cycle. For adaptive routing each node's
     traffic is split evenly over its shortest next hops, so the resulting bound is an estimate there. */
  function channelBound(ctx, paths) {
    var g = ctx.g, N = ctx.N, load = new Float64Array(2 * g.E), live = ctx.live, M = live.length, i, j, k;
    if (ctx.routing) {
      var step = ctx.dest ? 1 : Math.max(1, Math.ceil(M * M / 1500000));
      for (i = 0; i < M; i++) {
        var s = live[i];
        if (ctx.dest) {
          var d = ctx.dest[s];
          if (d < 0 || !ctx.reachable(s, d)) continue;
          var p = paths.get(s, d);
          if (p) for (k = 0; k < p.length; k++) load[p[k]] += 1;
        } else {
          var w = step / (M - 1);
          for (j = i % step; j < M; j += step) {
            if (j === i || !ctx.reachable(s, live[j])) continue;
            var pp = paths.get(s, live[j]);
            if (pp) for (k = 0; k < pp.length; k++) load[pp[k]] += w;
          }
        }
      }
    } else {
      var flow = new Float64Array(N), order = new Int32Array(N), count = new Int32Array(N + 1);
      for (var ti = 0; ti < M; ti++) {
        var t = live[ti], base = t * N, far = 0, any = false, v;
        flow.fill(0);
        if (ctx.dest) { for (i = 0; i < M; i++) if (ctx.dest[live[i]] === t && ctx.dist[base + live[i]] > 0) { flow[live[i]] = 1; any = true; } if (!any) continue; }
        else for (i = 0; i < M; i++) if (live[i] !== t && ctx.dist[base + live[i]] > 0) flow[live[i]] = 1 / (M - 1);
        count.fill(0);
        for (v = 0; v < N; v++) { var h = ctx.dist[base + v]; if (h > 0) { count[h]++; if (h > far) far = h; } }
        var at = new Int32Array(far + 2);
        for (h = far; h >= 1; h--) at[h] = at[h + 1] + count[h + 1 > far ? N : h + 1];
        for (v = 0; v < N; v++) { h = ctx.dist[base + v]; if (h > 0) order[at[h]++] = v; }
        var total = 0; for (h = 1; h <= far; h++) total += count[h];
        for (i = 0; i < total; i++) {
          var u = order[i]; if (!flow[u]) continue;
          var a = g.adj[u], ie = g.inc[u], want = ctx.dist[base + u] - 1, outs = [];
          for (j = 0; j < a.length; j++) if (ctx.dist[base + a[j]] === want && !(ctx.be && ctx.be[ie[j]])) outs.push(j);
          var share = flow[u] / outs.length;
          for (j = 0; j < outs.length; j++) { var q = outs[j]; load[2 * ie[q] + (g.edges[ie[q]][0] === u ? 0 : 1)] += share; flow[a[q]] += share; }
        }
      }
    }
    var max = 0; for (i = 0; i < load.length; i++) if (load[i] > max) max = load[i];
    return { max: max, bound: max > 0 ? 1 / max : Infinity };
  }

  function meanDistance(ctx) {
    var g = ctx.g, q = new Int32Array(ctx.N), tmp = new Int32Array(ctx.N), sum = 0, n = 0, step = Math.max(1, Math.floor(ctx.live.length / 256));
    for (var i = 0; i < ctx.live.length; i += step) {
      var s = ctx.live[i];
      Net.hopsFrom(g, s, ctx.bv, ctx.be, tmp, q);
      if (ctx.dest) { var d = ctx.dest[s]; if (d >= 0 && tmp[d] > 0) { sum += tmp[d]; n++; } }
      else for (var v = 0; v < ctx.N; v++) if (tmp[v] > 0) { sum += tmp[v]; n++; }
    }
    return n ? sum / n : 0;
  }

  /* one offered load, in flits per node per cycle */
  function simulateLoad(ctx, paths, load, o) {
    var g = ctx.g, N = ctx.N, L = o.length || 4, tr = o.delay === undefined ? 1 : o.delay, saf = o.switching === 'saf';
    var W = o.warmup || (N > 256 ? 500 : 1000), Mz = o.measure || (N > 256 ? 1500 : 3000), gen = W + Mz, horizon = gen + 3 * (W + Mz), live = ctx.live, M = live.length;
    var rnd = rng((o.seed || 7) + Math.round(load * 100003)), free = new Float64Array(2 * g.E), buckets = [], pool = [], idle = [];
    var head = new Int32Array(2 * g.E); for (var i = 0; i < g.E; i++) { head[2 * i] = g.edges[i][1]; head[2 * i + 1] = g.edges[i][0]; }
    var rate = load / L, whole = Math.floor(rate), frac = rate - whole;
    var made = 0, done = 0, sumLat = 0, sumHop = 0, flits = 0, inflight = 0, maxLat = 0, t = 0, cap = Math.max(20000, M * 400), over = false, t0 = now();
    var senders = ctx.dest ? live.filter(function (s) { return ctx.dest[s] >= 0; }) : live;
    function push(time, p) { (buckets[time] || (buckets[time] = [])).push(p); }
    for (t = 0; t < horizon; t++) {
      if (t < gen) {
        for (var si = 0; si < senders.length; si++) {
          var s = senders[si], k = whole + (rnd() < frac ? 1 : 0);
          while (k--) {
            var d;
            if (ctx.dest) d = ctx.dest[s];
            else { do { d = live[(rnd() * M) | 0]; } while (d === s); }
            if (!ctx.reachable(s, d)) continue;
            var path = null;
            if (ctx.routing) { path = paths.get(s, d); if (!path) continue; }
            var p = idle.length ? idle.pop() : {};
            p.born = t; p.at = s; p.dst = d; p.path = path; p.hop = 0; p.src = true;
            if (t >= W) made++;
            inflight++; push(t, p);
          }
        }
      }
      var list = buckets[t];
      if (list) {
        for (var q = 0; q < list.length; q++) {
          var pk = list[q], u = pk.at;
          if (u === pk.dst) {
            var tail = t + L - 1;
            if (tail >= W && tail < gen) flits += L;
            if (pk.born >= W && pk.born < gen) { var lat = tail - pk.born; sumLat += lat; sumHop += pk.hop; done++; if (lat > maxLat) maxLat = lat; }
            inflight--; idle.push(pk);
            continue;
          }
          var c;
          if (pk.path) c = pk.path[pk.hop];
          else {
            var base = pk.dst * N, want = ctx.dist[base + u] - 1, a = g.adj[u], ie = g.inc[u], best = Infinity, ties = 0;
            c = -1;
            for (var j = 0; j < a.length; j++) {
              if (ctx.dist[base + a[j]] !== want || (ctx.be && ctx.be[ie[j]])) continue;
              var cc = 2 * ie[j] + (g.edges[ie[j]][0] === u ? 0 : 1), f = free[cc];
              if (f <= t) f = t;
              if (f < best) { best = f; c = cc; ties = 1; } else if (f === best && rnd() * ++ties < 1) c = cc;
            }
          }
          var ready = t + tr + (saf && !pk.src ? L - 1 : 0), start = free[c] > ready ? free[c] : ready;
          free[c] = start + L;
          pk.at = head[c]; pk.hop++; pk.src = false;
          push(start + 1, pk);
        }
        buckets[t] = null;
      }
      if (inflight > cap) { over = true; break; }
      if (t >= gen && !inflight) break;
      if ((t & 255) === 0 && o.maxMs && now() - t0 > o.maxMs) { over = true; break; }
    }
    var window = over && t < gen ? Math.max(1, t - W) : Mz;
    var accepted = flits / (M * Math.max(1, window));
    var offered = load * senders.length / M, injected = made * L / (M * Math.max(1, window));
    var lost = made - done;
    return {
      load: load, offered: offered, accepted: accepted, latency: done ? sumLat / done : null, hops: done ? sumHop / done : null, maxLatency: maxLat,
      measured: made, delivered: done, saturated: over || lost > 0.02 * made || accepted < 0.93 * injected, cut: over, ms: now() - t0
    };
  }

  var LOAD_STEPS = [0.05, 0.15, 0.3, 0.45, 0.6, 0.7, 0.8, 0.86, 0.92, 0.98, 1.05, 1.15];
  function simulate(g, o, progress) {
    o = o || {};
    if (g.N > SIM_MAX) return { error: 'The simulator handles up to ' + SIM_MAX + ' vertices.' };
    if (g.N < 2 || !g.E) return { error: 'There is nothing to send on this network.' };
    var t0 = now(), ctx = prepare(g, o);
    if (ctx.error) return ctx;
    if (ctx.live.length < 2) return { error: 'Fewer than two fault-free vertices.' };
    var paths = ctx.routing ? pathCache(ctx) : null, L = o.length || 4, tr = o.delay === undefined ? 1 : o.delay;
    var bound = channelBound(ctx, paths);
    if (!isFinite(bound.bound)) return { error: paths && paths.errors.first ? 'The routing fails: ' + paths.errors.first.reason + ' (from ' + g.labels[paths.errors.first.s] + ' to ' + g.labels[paths.errors.first.t] + ').' : 'No pair of vertices exchanges traffic with this pattern.' };
    var hops = meanDistance(ctx), zero = o.switching === 'saf' ? hops * (tr + L) + tr * 0 : hops * (tr + 1) + L - 1;
    var res = { bound: bound.bound, exact: !!ctx.routing, meanDistance: hops, zeroLoad: zero, length: L, delay: tr, points: [], saturation: 0, pattern: ctx.pattern };
    var loads = o.loads && o.loads.length ? o.loads.slice() : LOAD_STEPS.map(function (f) { return +(f * bound.bound).toPrecision(3); });
    var sat = 0;
    for (var i = 0; i < loads.length; i++) {
      var pt = simulateLoad(ctx, paths, loads[i], o);
      res.points.push(pt);
      if (pt.accepted > res.saturation) res.saturation = pt.accepted;
      if (progress) progress({ done: i + 1, total: loads.length, point: pt, bound: bound.bound });
      if (pt.saturated) sat++;
      if (sat >= 3) break;
    }
    if (paths && paths.errors.count) res.failedPairs = { count: paths.errors.count, first: paths.errors.first };
    res.ms = now() - t0;
    return res;
  }

  /* ================================================================ collective operations */
  /* a step is a list of [from, to, share of the message]; shortest paths, the lowest dimension first */
  function stepCost(g, routing, step) {
    var load = new Map(), hops = 0, i, k, worst = 0;
    for (i = 0; i < step.length; i++) {
      var p = routing.path(step[i][0], step[i][1]);
      if (p.error) return null;
      if (p.v.length - 1 > hops) hops = p.v.length - 1;
      for (k = 0; k + 1 < p.v.length; k++) {
        var c = Net.channelOf(g, p.v[k], p.v[k + 1]), x = (load.get(c) || 0) + step[i][2];
        load.set(c, x); if (x > worst) worst = x;
      }
    }
    return { hops: hops, share: worst };
  }
  /* S steps, H hops in total and C message-shares through the busiest link: time = S a + H t + C m / B */
  function fromSteps(g, routing, steps, repeat) {
    var S = 0, H = 0, C = 0, maxHops = 0, worst = 0, times = repeat || 1;
    for (var i = 0; i < steps.length; i++) {
      var c = stepCost(g, routing, steps[i]);
      if (!c) return null;
      S += times; H += times * c.hops; C += times * c.share;
      if (c.hops > maxHops) maxHops = c.hops;
      var conc = c.share / Math.max.apply(null, steps[i].map(function (m) { return m[2]; }).concat([1e-300]));
      if (conc > worst) worst = conc;
    }
    return { steps: S, H: H, C: C, maxHops: maxHops, contention: worst };
  }

  /* a matching of informed vertices to uninformed neighbours, so that each round informs as many as possible */
  function greedyBroadcast(g, root, bv, be) {
    var N = g.N, have = new Uint8Array(N), informed = [root], steps = [], total = 0, v;
    var reach = Net.hopsFrom(g, root, bv, be, new Int32Array(N), new Int32Array(N));
    for (v = 0; v < N; v++) if (reach[v] >= 0) total++;
    have[root] = 1;
    /* distance still to cover behind each vertex: prefer targets far from the root and with many untouched neighbours */
    while (informed.length < total && steps.length < N) {
      var owner = new Int32Array(N).fill(-1);
      var gain = function (w) { var n = 0, a = g.adj[w]; for (var q = 0; q < a.length; q++) if (!have[a[q]]) n++; return reach[w] * 64 + n; };
      var senders = informed.slice();
      var lists = senders.map(function (u) {
        var out = [], a = g.adj[u], ie = g.inc[u];
        for (var j = 0; j < a.length; j++) if (!have[a[j]] && !(be && be[ie[j]]) && !(bv && bv[a[j]])) out.push(a[j]);
        return out.sort(function (x, y) { return gain(y) - gain(x) || x - y; });
      });
      var seen, augment = function (i) {
        for (var j = 0; j < lists[i].length; j++) {
          var w = lists[i][j];
          if (seen[w]) continue;
          seen[w] = 1;
          if (owner[w] < 0 || augment(owner[w])) { owner[w] = i; return true; }
        }
        return false;
      };
      for (var i = 0; i < senders.length; i++) if (lists[i].length) { seen = new Uint8Array(N); augment(i); }
      var step = [];
      for (v = 0; v < N; v++) if (owner[v] >= 0) step.push([senders[owner[v]], v, 1]);
      if (!step.length) break;
      step.forEach(function (m) { have[m[1]] = 1; informed.push(m[1]); });
      steps.push(step);
    }
    return steps;
  }

  /* pipelined along fixed routes of depth h, with `share` of the message on the busiest link:
     time(p segments) = (h + p - 1)(a + t + share m / (p B)), minimised over p */
  function pipelined(h, share, m, a, B) {
    var work = share * m / B, best = Infinity, p0 = a > 0 ? Math.sqrt(Math.max(0, h - 1) * work / a) : 1e9;
    [1, Math.floor(p0), Math.ceil(p0), Math.floor(m)].forEach(function (p) {
      p = Math.max(1, Math.min(p, Math.max(1, Math.floor(m))));
      var t = (h + p - 1) * (a + work / p);
      if (t < best) best = t;
    });
    return best;
  }

  /* o: { root, bv, be, ms, trees (parents from buildTrees), cycles (vertex arrays) } */
  function collectives(g, o, progress) {
    o = o || {};
    var N = g.N, bv = o.bv, be = o.be, root = o.root || 0, tell = progress || function () {};
    if (N > SIM_MAX) return { error: 'Collectives are estimated for up to ' + SIM_MAX + ' vertices.' };
    var faulty = false, i, k, v;
    if (bv) for (i = 0; i < N; i++) if (bv[i]) faulty = true;
    if (be) for (i = 0; i < g.E; i++) if (be[i]) faulty = true;
    var live = []; for (v = 0; v < N; v++) if (!(bv && bv[v])) live.push(v);
    var M = live.length;
    if (M < 2) return { error: 'Fewer than two fault-free vertices.' };
    if (bv && bv[root]) return { error: 'The root is marked faulty.' };
    var routing = Net.shortestRouting(g, { bv: bv, be: be });
    var reach = Net.hopsFrom(g, root, bv, be, new Int32Array(N), new Int32Array(N)), ecc = 0, seen = 0;
    live.forEach(function (x) { if (reach[x] >= 0) { seen++; if (reach[x] > ecc) ecc = reach[x]; } });
    if (seen < M) return { error: 'The network is disconnected.' };
    var list = [], notes = [];
    function add(id, op, name, cost, extra) {
      if (!cost) return;
      var e = { id: id, op: op, name: name, steps: cost.steps, H: cost.H, C: cost.C, maxHops: cost.maxHops, contention: cost.contention };
      for (var key in extra || {}) e[key] = extra[key];
      list.push(e);
    }
    /* ranks: for binary labels, rank = label xor root, so that rank neighbours are network neighbours on cubes */
    var bits = g.val && g.bits && !faulty && N === Math.pow(2, g.bits), rankOf = [];
    if (bits) { var at = []; for (v = 0; v < N; v++) at[g.val[v]] = v; for (i = 0; i < N; i++) rankOf.push(at[g.val[root] ^ i]); }
    else { var start = live.indexOf(root); for (i = 0; i < M; i++) rankOf.push(live[(start + i) % M]); }
    tell({ stage: 'broadcast' });
    var steps = [], step;
    for (k = 1; k < M; k *= 2) { step = []; for (i = 0; i < k && i + k < M; i++) step.push([rankOf[i], rankOf[i + k], 1]); steps.push(step); }
    add('bc-binomial', 'broadcast', 'Binomial tree on ranks', fromSteps(g, routing, steps), { about: 'what MPI does when it ignores the topology' });
    var greedy = greedyBroadcast(g, root, bv, be);
    add('bc-neighbour', 'broadcast', 'One-port neighbour schedule', fromSteps(g, routing, greedy), { about: 'each step, informed nodes send to new neighbours (greedy, not necessarily optimal)' });
    list.push({ id: 'bc-flood', op: 'broadcast', name: 'All-port flooding, pipelined', pipe: { h: ecc, share: 1 }, depth: ecc, contention: 1, about: 'along a breadth-first tree, in segments' });
    var trees = o.trees;
    if (trees && trees.length > 1) {
      var use = new Map(), h = 0, most = 0;
      trees.forEach(function (par) {
        var d = Net.treeDepths(par, root);
        for (var x = 0; x < N; x++) if (x !== root && par[x] >= 0) {
          if (d[x] > h) h = d[x];
          var c = Net.channelOf(g, par[x], x), n = (use.get(c) || 0) + 1; use.set(c, n); if (n > most) most = n;
        }
      });
      list.push({ id: 'bc-trees', op: 'broadcast', name: trees.length + ' independent spanning trees, pipelined', pipe: { h: h, share: most / trees.length }, depth: h, contention: most, about: 'one share of the message down each tree' });
    } else notes.push('No two independent spanning trees were available for this network, so the tree algorithms are left out.');
    var cycles = (o.cycles || []).filter(function (c) { return c.length === M; });
    if (cycles.length) {
      var rings = 2 * cycles.length;
      list.push({ id: 'bc-rings', op: 'broadcast', name: rings + ' directed Hamiltonian rings, pipelined', pipe: { h: M - 1, share: 1 / rings }, depth: M - 1, contention: 1, about: 'both directions of ' + cycles.length + ' edge-disjoint cycle' + (cycles.length > 1 ? 's' : '') });
    } else notes.push('No Hamiltonian cycle was found, so the ring algorithms along it are left out.');

    tell({ stage: 'all-reduce' });
    /* recursive doubling and halving-doubling use the largest power of two, with a step to fold in the rest */
    var P2 = 1; while (P2 * 2 <= M) P2 *= 2;
    var rest = M - P2, pre = [], post = [], core = [];
    for (i = 0; i < rest; i++) { pre.push([rankOf[P2 + i], rankOf[i], 1]); post.push([rankOf[i], rankOf[P2 + i], 1]); }
    for (i = 0; i < P2; i++) core.push(rankOf[i]);
    function exchange(dist, share) { var s = []; for (var x = 0; x < P2; x++) s.push([core[x], core[x ^ dist], share]); return s; }
    var rd = []; if (rest) rd.push(pre);
    for (k = 1; k < P2; k *= 2) rd.push(exchange(k, 1));
    if (rest) rd.push(post);
    add('ar-doubling', 'all-reduce', 'Recursive doubling', fromSteps(g, routing, rd), { about: 'the whole message in log2 N exchanges' });
    var rab = [], share = 0.5; if (rest) rab.push(pre);
    var halves = [];
    for (k = P2 / 2; k >= 1; k /= 2) { halves.push([k, share]); share /= 2; }
    halves.forEach(function (x) { rab.push(exchange(x[0], x[1])); });
    halves.slice().reverse().forEach(function (x) { rab.push(exchange(x[0], x[1])); });
    if (rest) rab.push(post);
    add('ar-halving', 'all-reduce', 'Halving and doubling (Rabenseifner)', fromSteps(g, routing, rab), { about: 'halves the data at each step, then gathers it back' });
    function ring(order) { var s = []; for (var x = 0; x < order.length; x++) s.push([order[x], order[(x + 1) % order.length], 1 / order.length]); return s; }
    add('ar-ring', 'all-reduce', 'Ring in rank order', fromSteps(g, routing, [ring(rankOf)], 2 * (M - 1)), { about: 'ranks taken in order, whatever the distance between them' });
    if (cycles.length) {
      add('ar-ham', 'all-reduce', 'Ring along a Hamiltonian cycle', { steps: 2 * (M - 1), H: 2 * (M - 1), C: 2 * (M - 1) / M, maxHops: 1, contention: 1 }, { about: 'every transfer is to a neighbour' });
      var r2 = 2 * cycles.length;
      add('ar-rings', 'all-reduce', r2 + ' directed Hamiltonian rings', { steps: 2 * (M - 1), H: 2 * (M - 1), C: 2 * (M - 1) / (M * r2), maxHops: 1, contention: 1 }, { about: 'a share of the message on each ring' });
    }
    if (trees && trees.length > 1) {
      var tl = list.filter(function (e) { return e.id === 'bc-trees'; })[0];
      list.push({ id: 'ar-trees', op: 'all-reduce', name: 'Reduce then broadcast on ' + trees.length + ' trees', pipe: { h: tl.pipe.h, share: tl.pipe.share, twice: true }, depth: tl.depth, contention: tl.contention, about: 'up each tree, then down again' });
    }
    return { list: list, notes: notes, N: M, ecc: ecc, root: root };
  }
  /* time in microseconds; alpha: start-up per message (us), hop: per link (us), beta: link bandwidth (GB/s), m in bytes */
  function collectiveTime(e, m, alpha, hop, beta) {
    var B = beta * 1000; /* bytes per microsecond */
    if (e.pipe) return pipelined(e.pipe.h, e.pipe.share, m, alpha + hop, B) * (e.pipe.twice ? 2 : 1);
    return e.steps * alpha + e.H * hop + e.C * m / B;
  }

  /* independent spanning trees and edge-disjoint Hamiltonian cycles, then the estimates */
  function collectivesFor(g, o, progress) {
    o = o || {};
    var tell = progress || function () {}, clean = true, i;
    if (o.bv) for (i = 0; i < g.N; i++) if (o.bv[i]) clean = false;
    if (o.be) for (i = 0; i < g.E; i++) if (o.be[i]) clean = false;
    var trees = null, cycles = [];
    if (g.N <= SIM_MAX) {
      var ruled = ['hypercube', 'crossed', 'mobius', 'ltq'].indexOf(o.family) >= 0;
      if (clean && (ruled || g.N <= 600)) {
        tell({ stage: 'spanning trees' });
        var t = Net.buildTrees(g, { family: o.family, root: o.root || 0, ms: 8000 });
        if (t.status === 'found') trees = t.parents;
      }
      tell({ stage: 'Hamiltonian cycles' });
      var hd = Net.hamDecompose(g, { bv: o.bv, be: o.be, ms: o.ms || 8000 });
      cycles = hd.cycles || [];
    }
    return collectives(g, { root: o.root || 0, bv: o.bv, be: o.be, trees: trees, cycles: cycles }, progress);
  }

  var baseRunJob = Net.runJob;
  Net.runJob = function (name, args, progress) {
    if (name === 'simulate') return simulate(Net.fromSpec(args.spec), args.opts, progress);
    if (name === 'collectives') return collectivesFor(Net.fromSpec(args.spec), args.opts, progress);
    if (name === 'adaptivecdg') return Net.adaptiveDependencies(Net.fromSpec(args.spec), args.opts);
    return baseRunJob(name, args, progress);
  };
  Net.simulate = simulate; Net.collectives = collectives; Net.collectivesFor = collectivesFor; Net.collectiveTime = collectiveTime;
  Net.channelBound = function (g, o) { var ctx = prepare(g, o || {}); return ctx.error ? ctx : channelBound(ctx, ctx.routing ? pathCache(ctx) : null); };
  return Net;
});

/* Interconnect Studio — reading and writing other graph formats (eighth part of the engine). No DOM access.
   Reads DOT, GraphML, Matrix Market and plain edge lists; writes GraphML (Gephi, yEd, NetworkX), Matrix Market and a Sage script. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./engine-sim.js'));
  else root.Net = factory(root.Net);
})(typeof self !== 'undefined' ? self : this, function (Net) {
  'use strict';
  var HYPH = '‑';

  /* ---------------------------------------------------------------- result container */
  function result(name) { return { name: name || 'G', names: [], index: Object.create(null), edges: [], seen: Object.create(null), pos: null, directed: false, warnings: [], loops: 0, dups: 0 }; }
  function vtx(r, nm) { nm = String(nm); if (!(nm in r.index)) { r.index[nm] = r.names.length; r.names.push(nm); } return r.index[nm]; }
  function link(r, a, b) {
    if (a === b) { r.loops++; return; }
    var u = Math.min(a, b), v = Math.max(a, b), k = u + ',' + v;
    if (r.seen[k]) { r.dups++; return; }
    r.seen[k] = 1; r.edges.push([u, v]);
  }
  function finish(r) {
    if (r.directed) r.warnings.push('Directed edges were read as undirected ones.');
    if (r.loops) r.warnings.push(r.loops + ' self-loop' + (r.loops > 1 ? 's were' : ' was') + ' ignored.');
    if (r.dups) r.warnings.push(r.dups + ' repeated edge' + (r.dups > 1 ? 's were' : ' was') + ' merged.');
    delete r.seen; return r;
  }

  /* ---------------------------------------------------------------- DOT */
  function dotTokens(src) {
    var t = [], i = 0, n = src.length, c, m;
    src = src.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|\n)[ \t]*#[^\n]*/g, '$1').replace(/\/\/[^\n]*/g, ' ');
    n = src.length;
    while (i < n) {
      c = src.charAt(i);
      if (/\s/.test(c)) { i++; continue; }
      if (c === '"') {
        var s = '', j = i + 1;
        while (j < n && src.charAt(j) !== '"') { if (src.charAt(j) === '\\' && j + 1 < n) { var d = src.charAt(j + 1); if (d === '\n') { j += 2; continue; } if (d === '"') { s += '"'; j += 2; continue; } s += '\\' + d; j += 2; continue; } s += src.charAt(j++); }
        if (j >= n) throw new Error('A quoted name is not closed.');
        t.push({ k: 'id', v: s.replace(/\\n/g, ' ').replace(/\\\\/g, '\\'), q: true }); i = j + 1; continue;
      }
      if (c === '<') { var dep = 1, j2 = i + 1; while (j2 < n && dep) { if (src.charAt(j2) === '<') dep++; else if (src.charAt(j2) === '>') dep--; j2++; } t.push({ k: 'id', v: src.slice(i + 1, j2 - 1).replace(/<[^>]*>/g, '').trim(), q: true }); i = j2; continue; }
      if (c === '-' && (src.charAt(i + 1) === '-' || src.charAt(i + 1) === '>')) { t.push({ k: 'op', v: src.substr(i, 2) }); i += 2; continue; }
      m = /^-?(?:\.\d+|\d+(?:\.\d*)?)/.exec(src.slice(i, i + 40));
      if (m && !/[A-Za-z_\u0080-￿]/.test(src.charAt(i + m[0].length))) { t.push({ k: 'id', v: m[0] }); i += m[0].length; continue; }
      m = /^[A-Za-z_\u0080-￿][\w\u0080-￿]*/.exec(src.slice(i, i + 200));
      if (m) { t.push({ k: 'id', v: m[0] }); i += m[0].length; continue; }
      if ('{}[];,=:+'.indexOf(c) >= 0) { t.push({ k: 'op', v: c }); i++; continue; }
      throw new Error('Unexpected character “' + c + '”.');
    }
    return t;
  }
  function parseDOT(text) {
    var tk = dotTokens(String(text || '')), p = 0, r = result('G');
    function peek() { return tk[p]; }
    function isOp(v) { return tk[p] && tk[p].k === 'op' && tk[p].v === v; }
    function isKw(v) { return tk[p] && tk[p].k === 'id' && !tk[p].q && tk[p].v.toLowerCase() === v; }
    function need(v) { if (!isOp(v)) throw new Error('Expected “' + v + '”' + (tk[p] ? ' but found “' + tk[p].v + '”.' : ' at the end of the file.')); p++; }
    function idv() { var s = tk[p].v; p++; while (isOp('+') && tk[p + 1] && tk[p + 1].k === 'id') { s += tk[p + 1].v; p += 2; } return s; }
    if (isKw('strict')) p++;
    if (isKw('digraph')) { r.directed = true; p++; } else if (isKw('graph')) p++; else throw new Error('A DOT file starts with “graph” or “digraph”.');
    if (tk[p] && tk[p].k === 'id') r.name = idv();
    need('{');
    function attrList() {
      var a = {};
      while (isOp('[')) {
        p++;
        while (tk[p] && !isOp(']')) {
          if (tk[p].k !== 'id') { p++; continue; }
          var key = idv(); if (isOp('=')) { p++; a[key] = tk[p] && tk[p].k === 'id' ? idv() : ''; } else a[key] = 'true';
          if (isOp(';') || isOp(',')) p++;
        }
        if (!isOp(']')) throw new Error('A “[” is not closed.');
        p++;
      }
      return a;
    }
    function setPos(nm, a) {
      if (a && a.pos) { var m = /^\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)/.exec(a.pos); if (m) { if (!r.pos) r.pos = Object.create(null); r.pos[nm] = [+m[1], -m[2]]; } }
    }
    function nodeRef() { var nm = idv(); if (isOp(':')) { p++; if (tk[p] && tk[p].k === 'id') p++; if (isOp(':')) { p++; if (tk[p] && tk[p].k === 'id') p++; } } return nm; }
    function endpoint() {
      if (isKw('subgraph') || isOp('{')) {
        if (isKw('subgraph')) { p++; if (tk[p] && tk[p].k === 'id') p++; }
        if (!isOp('{')) return [];
        var before = r.names.length; need('{'); stmts(); need('}');
        var out = []; // every node first seen inside plus those named inside
        for (var q = lastSub.from; q < lastSub.names.length; q++) out.push(lastSub.names[q]);
        return out;
      }
      var nm = nodeRef(); vtx(r, nm); return [nm];
    }
    var lastSub = { from: 0, names: [] };
    function stmts() {
      var startNames = [];
      var mark = r.names.length;
      while (tk[p] && !isOp('}')) {
        if (isOp(';')) { p++; continue; }
        if (isKw('node') || isKw('edge') || (isKw('graph') && tk[p + 1] && tk[p + 1].v === '[')) { p++; attrList(); continue; }
        if (tk[p].k === 'id' && tk[p + 1] && tk[p + 1].k === 'op' && tk[p + 1].v === '=') { p += 2; if (tk[p]) idv(); continue; }
        var first = endpoint(), chain = [first];
        while (tk[p] && tk[p].k === 'op' && (tk[p].v === '--' || tk[p].v === '->')) {
          if (tk[p].v === '->') r.directed = true;
          p++; chain.push(endpoint());
        }
        var a = attrList();
        if (chain.length === 1 && first.length === 1) setPos(first[0], a);
        for (var c = 0; c + 1 < chain.length; c++) chain[c].forEach(function (x) { chain[c + 1].forEach(function (y) { link(r, r.index[x], r.index[y]); }); });
        chain.forEach(function (g) { g.forEach(function (x) { if (startNames.indexOf(x) < 0) startNames.push(x); }); });
      }
      lastSub = { from: 0, names: startNames };
    }
    stmts(); need('}');
    if (!r.names.length) throw new Error('The DOT file has no vertices.');
    return finish(r);
  }

  /* ---------------------------------------------------------------- GraphML (small XML reader, no DOM needed) */
  function xmlEvents(src) {
    var ev = [], re = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[([\s\S]*?)\]\]>|<!DOCTYPE[^>]*>|<(\/?)([A-Za-z_][\w:.\-]*)((?:\s+[\w:.\-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g, m;
    function unesc(s) { return s.replace(/&(#x[0-9a-fA-F]+|#\d+|lt|gt|amp|quot|apos);/g, function (x, e) { if (e.charAt(0) === '#') return String.fromCodePoint(e.charAt(1) === 'x' ? parseInt(e.slice(2), 16) : +e.slice(1)); return { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" }[e]; }); }
    while ((m = re.exec(src))) {
      if (m[1] !== undefined) ev.push({ t: 'text', v: m[1] });
      else if (m[3]) {
        var at = {}, am, are = /([\w:.\-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
        while ((am = are.exec(m[4]))) at[am[1]] = unesc(am[2] !== undefined ? am[2] : am[3]);
        if (m[2]) ev.push({ t: 'close', n: m[3] }); else { ev.push({ t: 'open', n: m[3], a: at }); if (m[5]) ev.push({ t: 'close', n: m[3] }); }
      } else if (m[6] !== undefined && m[6].trim()) ev.push({ t: 'text', v: unesc(m[6]) });
    }
    return ev;
  }
  function parseGraphML(text) {
    var ev = xmlEvents(String(text || '')), r = result('G'), keys = {}, graphs = 0, cur = null, curKey = null, stack = [], edgeDefault = 'undirected', buf = '';
    var nodes = [], edgesRaw = [];
    ev.forEach(function (e) {
      if (e.t === 'open') {
        var n = e.n.replace(/^.*:/, '');
        stack.push(n);
        if (n === 'key') keys[e.a.id] = { name: (e.a['attr.name'] || e.a['yfiles.type'] || e.a.id), for: e.a.for || 'all' };
        else if (n === 'graph') { graphs++; if (graphs === 1) { edgeDefault = e.a.edgedefault || 'undirected'; if (e.a.id) r.name = e.a.id; } }
        else if (n === 'node') { cur = { id: e.a.id, d: {} }; nodes.push(cur); }
        else if (n === 'edge') { cur = { s: e.a.source, t: e.a.target, dir: e.a.directed, d: {} }; edgesRaw.push(cur); }
        else if (n === 'data') { curKey = e.a.key; buf = ''; }
        else if ((n === 'Geometry' || n === 'position') && cur && cur.id != null && e.a.x != null && e.a.y != null) { cur.d.x = e.a.x; cur.d.y = e.a.y; }
      } else if (e.t === 'text') { if (stack[stack.length - 1] === 'data') buf += e.v; }
      else if (e.t === 'close') {
        var n2 = e.n.replace(/^.*:/, '');
        if (n2 === 'data' && cur && curKey != null) { var kd = keys[curKey], nm = (kd ? kd.name : curKey).toLowerCase(); cur.d[nm] = buf.trim(); curKey = null; }
        if (n2 === 'node' || n2 === 'edge') cur = null;
        stack.pop();
      }
    });
    if (!nodes.length && !edgesRaw.length) throw new Error('No <node> or <edge> elements were found. Is this a GraphML file?');
    if (graphs > 1) r.warnings.push('The file has ' + graphs + ' graphs; nested graphs were merged into one.');
    // names: labels when unique and present, else ids
    var labs = nodes.map(function (n) { return n.d.label != null && n.d.label !== '' ? n.d.label : (n.d.name != null && n.d.name !== '' ? n.d.name : n.id); });
    var uniq = new Set(labs).size === labs.length, byId = Object.create(null);
    nodes.forEach(function (n, i) { var nm = uniq ? labs[i] : n.id; byId[n.id] = nm; vtx(r, nm); });
    nodes.forEach(function (n, i) { var x = parseFloat(n.d.x), y = parseFloat(n.d.y); if (isFinite(x) && isFinite(y)) { if (!r.pos) r.pos = Object.create(null); r.pos[byId[n.id]] = [x, -y]; } });
    edgesRaw.forEach(function (e) {
      if (!(e.s in byId) || !(e.t in byId)) { r.warnings.push('An edge refers to a vertex that is not declared (' + e.s + ', ' + e.t + ').'); if (!(e.s in byId)) { byId[e.s] = e.s; vtx(r, e.s); } if (!(e.t in byId)) { byId[e.t] = e.t; vtx(r, e.t); } }
      if (edgeDefault === 'directed' || e.dir === 'true') r.directed = true;
      link(r, r.index[byId[e.s]], r.index[byId[e.t]]);
    });
    if (r.pos && Object.keys(r.pos).length < r.names.length) { r.warnings.push('Only some vertices have positions, so the positions were not used.'); r.pos = null; }
    return finish(r);
  }

  /* ---------------------------------------------------------------- Matrix Market */
  function parseMTX(text) {
    var lines = String(text || '').split(/\r?\n/), r = result('G'), i = 0;
    var h = /^%%MatrixMarket\s+matrix\s+(\w+)\s+(\w+)\s+(\w+)/i.exec(lines[0] || '');
    if (!h) throw new Error('A Matrix Market file starts with “%%MatrixMarket matrix …”.');
    var fmt = h[1].toLowerCase(), field = h[2].toLowerCase(), sym = h[3].toLowerCase();
    if (/^%\s*name:/i.test(lines[1] || '')) r.name = lines[1].replace(/^%\s*name:\s*/i, '').trim() || 'G';
    i = 1; while (i < lines.length && (/^\s*%/.test(lines[i]) || !lines[i].trim())) i++;
    var dim = (lines[i++] || '').trim().split(/\s+/).map(Number);
    if (fmt === 'coordinate' ? dim.length < 3 : dim.length < 2) throw new Error('The size line of the matrix is missing.');
    if (dim[0] !== dim[1]) throw new Error('The matrix is ' + dim[0] + ' by ' + dim[1] + '. A graph needs a square adjacency matrix.');
    var n = dim[0], asym = false, set = Object.create(null), cnt = 0;
    if (n > 200000) throw new Error('The matrix has ' + n + ' rows; that is more than this tool reads.');
    for (var v = 1; v <= n; v++) vtx(r, String(v));
    function nz(tok) { if (field === 'pattern' || tok === undefined) return true; return parseFloat(tok) !== 0; }
    function put(a, b, ok) { if (!ok || a === b) { if (a === b && ok) r.loops++; return; } var k = a + ',' + b; set[k] = 1; cnt++; }
    if (fmt === 'coordinate') {
      var nnz = dim[2];
      for (var e = 0; e < nnz && i < lines.length; i++) {
        var ln = lines[i].trim(); if (!ln || ln.charAt(0) === '%') continue;
        var tk = ln.split(/\s+/), a = parseInt(tk[0], 10), b = parseInt(tk[1], 10); e++;
        if (!(a >= 1 && a <= n && b >= 1 && b <= n)) throw new Error('Entry ' + e + ' is outside the matrix (' + tk[0] + ', ' + tk[1] + ').');
        put(a, b, nz(tk[2]));
        if (sym !== 'general' && a !== b && nz(tk[2])) put(b, a, true);
      }
      if (cnt === 0 && nnz > 0) r.warnings.push('Every stored entry was zero or on the diagonal, so the graph has no edges.');
    } else if (fmt === 'array') {
      var vals = []; for (; i < lines.length; i++) { var t2 = lines[i].trim(); if (t2 && t2.charAt(0) !== '%') t2.split(/\s+/).forEach(function (x) { vals.push(x); }); }
      var q = 0;
      if (sym === 'general') { for (var c = 1; c <= n; c++) for (var rr = 1; rr <= n; rr++) put(rr, c, parseFloat(vals[q++]) !== 0); }
      else { for (var c2 = 1; c2 <= n; c2++) for (var r2 = c2; r2 <= n; r2++) { var okv = parseFloat(vals[q++]) !== 0; put(r2, c2, okv); if (r2 !== c2) put(c2, r2, okv); } }
    } else throw new Error('Matrix Market format “' + fmt + '” is not supported.');
    Object.keys(set).forEach(function (k) {
      var s = k.split(','), a2 = +s[0], b2 = +s[1];
      if (!set[b2 + ',' + a2]) asym = true;
      if (a2 < b2 || !set[b2 + ',' + a2]) link(r, a2 - 1, b2 - 1);
    });
    if (asym) r.warnings.push('The matrix is not symmetric; an edge was drawn wherever either entry is non-zero.');
    return finish(r);
  }

  /* ---------------------------------------------------------------- automatic choice */
  function sniff(text, filename) {
    var f = String(filename || '').toLowerCase(), t = String(text || '').slice(0, 4000);
    if (/^%%MatrixMarket/i.test(t.trim()) || /\.(mtx|mm)$/.test(f)) return 'mtx';
    if (/<graphml[\s>]/i.test(t) || /\.graphml$/.test(f)) return 'graphml';
    if (/(^|\n)\s*(strict\s+)?(di)?graph\b[^{]*\{/i.test(t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '')) || /\.(dot|gv)$/.test(f)) return 'dot';
    return 'list';
  }
  function parseList(text) {
    // a CSV or TSV edge list may start with a header such as “source,target”
    var lines = String(text || '').split(/\r?\n/), first = lines.findIndex(function (l) { return l.trim() && !/^\s*(#|%|\/\/)/.test(l); });
    if (first >= 0 && /^\s*"?(source|from|src|u|vertex1|node1)"?\s*[,;\t ]\s*"?(target|to|dst|v|vertex2|node2)"?/i.test(lines[first])) lines.splice(first, 1);
    return lines.join('\n').replace(/"/g, '');
  }
  /* returns { fmt, names, edges, pos, directed, warnings, name } or throws */
  function parseAuto(text, filename) {
    var fmt = sniff(text, filename), r;
    if (fmt === 'dot') r = parseDOT(text); else if (fmt === 'graphml') r = parseGraphML(text); else if (fmt === 'mtx') r = parseMTX(text);
    else {
      var pr = Net.parseEdgeList(parseList(text), 'G'); if (pr.error) throw new Error(pr.error);
      r = result('G'); pr.g.labels.forEach(function (l) { vtx(r, l); }); pr.g.edges.forEach(function (e) { link(r, e[0], e[1]); }); r.warnings = pr.warnings.slice();
    }
    r.fmt = fmt; return r;
  }
  /* an edge list in the text form of the custom-network editor; names that the editor would misread are made safe */
  function safeNames(names) {
    var used = Object.create(null), out = names.map(function (s) {
      var t = String(s).replace(/[\s,;:#%\/\\"<>=]+/g, '_').replace(/-/g, HYPH).replace(/^[_]+$/, 'v');
      return t || 'v';
    });
    return out.map(function (t, i) { var u = t, k = 2; while (used[u]) u = t + '_' + k++; used[u] = 1; return u; });
  }
  function listText(res) {
    var nm = safeNames(res.names), lines = ['# imported from ' + (res.fmt || 'a file') + ': ' + res.names.length + ' vertices, ' + res.edges.length + ' edges'], deg = new Uint8Array(res.names.length);
    res.edges.forEach(function (e) { deg[e[0]] = 1; deg[e[1]] = 1; lines.push(nm[e[0]] + ' ' + nm[e[1]]); });
    res.names.forEach(function (x, i) { if (!deg[i]) lines.push(nm[i]); });
    var pos = null;
    if (res.pos) { pos = {}; res.names.forEach(function (x, i) { if (res.pos[x]) pos[nm[i]] = res.pos[x]; }); }
    return { text: lines.join('\n') + '\n', pos: pos, names: nm };
  }

  /* ---------------------------------------------------------------- writers */
  function xe(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  /* o: { name, pos: [[x, y]] with y down (screen), bv, be } */
  function toGraphML(g, o) {
    o = o || {}; var out = [], pos = o.pos, anyV = o.bv && o.bv.some(function (x) { return x; }), anyE = o.be && o.be.some(function (x) { return x; });
    out.push('<?xml version="1.0" encoding="UTF-8"?>', '<graphml xmlns="http://graphml.graphdrawing.org/xmlns" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="http://graphml.graphdrawing.org/xmlns http://graphml.graphdrawing.org/xmlns/1.0/graphml.xsd">');
    out.push('  <key id="label" for="node" attr.name="label" attr.type="string"/>');
    if (pos) out.push('  <key id="x" for="node" attr.name="x" attr.type="double"/>', '  <key id="y" for="node" attr.name="y" attr.type="double"/>');
    if (anyV) out.push('  <key id="faulty" for="node" attr.name="faulty" attr.type="boolean"><default>false</default></key>');
    out.push('  <key id="kind" for="edge" attr.name="kind" attr.type="string"/>');
    if (anyE) out.push('  <key id="faulty_e" for="edge" attr.name="faulty" attr.type="boolean"><default>false</default></key>');
    out.push('  <graph id="' + xe(o.name || 'G') + '" edgedefault="undirected">');
    for (var i = 0; i < g.N; i++) {
      var d = ['<data key="label">' + xe(g.labels[i]) + '</data>'];
      if (pos) d.push('<data key="x">' + (+pos[i][0].toFixed(3)) + '</data>', '<data key="y">' + (+(-pos[i][1]).toFixed(3)) + '</data>');
      if (anyV && o.bv[i]) d.push('<data key="faulty">true</data>');
      out.push('    <node id="n' + i + '">' + d.join('') + '</node>');
    }
    g.edges.forEach(function (e, k) {
      var d = ['<data key="kind">' + xe(g.kinds[e[2]] ? g.kinds[e[2]].name : 'edge') + '</data>'];
      if (anyE && o.be[k]) d.push('<data key="faulty_e">true</data>');
      out.push('    <edge id="e' + k + '" source="n' + e[0] + '" target="n' + e[1] + '">' + d.join('') + '</edge>');
    });
    out.push('  </graph>', '</graphml>', '');
    return out.join('\n');
  }
  function toMTX(g, o) {
    o = o || {}; var out = ['%%MatrixMarket matrix coordinate pattern symmetric', '% name: ' + (o.name || 'G') + ' (written by Interconnect Studio; vertex k of the file is vertex k-1 of the figure)', g.N + ' ' + g.N + ' ' + g.E];
    g.edges.map(function (e) { return [e[1] + 1, e[0] + 1]; }).sort(function (a, b) { return a[1] - b[1] || a[0] - b[0]; }).forEach(function (e) { out.push(e[0] + ' ' + e[1]); });
    return out.join('\n') + '\n';
  }
  function pyStr(s) { return JSON.stringify(String(s)); }
  function toSage(g, o) {
    o = o || {}; var out = [], pos = o.pos;
    out.push('# Sage script written by Interconnect Studio: ' + (o.title || o.name || 'G') + ', ' + g.N + ' vertices, ' + g.E + ' edges.', '# Vertices are 0 to ' + (g.N - 1) + '; labels[v] is the label used in the figure.', '');
    out.push('labels = [' + g.labels.map(pyStr).join(', ') + ']');
    out.push('edges = [' + g.edges.map(function (e) { return '(' + e[0] + ', ' + e[1] + ')'; }).join(', ') + ']');
    out.push('G = Graph(sparse=True)', 'G.add_vertices(range(' + g.N + '))', 'G.add_edges(edges)');
    if (pos) { out.push('pos = {' + pos.map(function (p, i) { return i + ': (' + (+p[0].toFixed(2)) + ', ' + (+(-p[1]).toFixed(2)) + ')'; }).join(', ') + '}', 'G.set_pos(pos)'); }
    out.push('', 'print("order", G.order(), "size", G.size(), "regular", G.is_regular(), "connected", G.is_connected())',
      'print("diameter", G.diameter(), "girth", G.girth(), "bipartite", G.is_bipartite())',
      'print("vertex connectivity", G.vertex_connectivity(), "edge connectivity", G.edge_connectivity())',
      'print("automorphism group order", G.automorphism_group().order())',
      'if G.order() <= 24:', '    print("Hamiltonian", G.is_hamiltonian())',
      '', '# G.relabel(dict(enumerate(labels)))   # use the figure labels as vertex names',
      '# G.plot(vertex_size=300, vertex_labels=True).save("figure.png")', '');
    return out.join('\n');
  }

  Net.Interop = { parseDOT: parseDOT, parseGraphML: parseGraphML, parseMTX: parseMTX, parseAuto: parseAuto, sniff: sniff, listText: listText, safeNames: safeNames, toGraphML: toGraphML, toMTX: toMTX, toSage: toSage };
  return Net;
});

/* Interconnect Studio — mapping an application's processes onto the network (ninth part of the engine). No DOM access.
   Minimises hop-bytes (traffic times distance) with a greedy start and simulated annealing, then writes rankfiles and host files. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./engine-interop.js'));
  else root.Net = factory(root.Net);
})(typeof self !== 'undefined' ? self : this, function (Net) {
  'use strict';
  var now = Net.now, rng = Net.rng;

  /* ---------------------------------------------------------------- application graphs */
  /* text: "a b [traffic]" per line, ranks are 0, 1, 2, ... or any names. Returns { R, edges: [[a, b, w]], names, warnings } or { error } */
  function parseApp(text) {
    var names = [], idx = Object.create(null), seen = Object.create(null), edges = [], warnings = [], loops = 0, dup = 0, lines = String(text || '').split(/\r?\n/), i;
    function id(x) { if (!(x in idx)) { idx[x] = names.length; names.push(x); } return idx[x]; }
    for (i = 0; i < lines.length; i++) {
      var ln = lines[i].replace(/(#|%|\/\/).*$/, '').trim(); if (!ln) continue;
      var tk = ln.split(/[\s,;]+/).filter(Boolean);
      if (tk.length === 1) { id(tk[0]); continue; }
      var w = 1; if (tk.length > 2) { w = parseFloat(tk[2]); if (!(w > 0) || !isFinite(w)) return { error: 'Line ' + (i + 1) + ': the traffic “' + tk[2] + '” is not a positive number.' }; }
      var a = id(tk[0]), b = id(tk[1]);
      if (a === b) { loops++; continue; }
      var k = Math.min(a, b) + ',' + Math.max(a, b);
      if (k in seen) { edges[seen[k]][2] += w; dup++; continue; }
      seen[k] = edges.length; edges.push([Math.min(a, b), Math.max(a, b), w]);
    }
    if (!names.length) return { error: 'No ranks found. Give one pair per line, for example “0 1 250”, where the third number is the traffic.' };
    if (names.every(function (x) { return /^\d+$/.test(x); })) {
      var order = names.map(function (x, k) { return k; }).sort(function (p, q) { return +names[p] - +names[q]; }), inv = new Array(names.length);
      order.forEach(function (o, k) { inv[o] = k; });
      edges = edges.map(function (e) { var u = inv[e[0]], v = inv[e[1]]; return [Math.min(u, v), Math.max(u, v), e[2]]; });
      names = order.map(function (o) { return names[o]; });
      var dense = names.every(function (x, k) { return +x === k; });
      if (!dense) warnings.push('The rank numbers are not 0, 1, 2, … without gaps, so the ranks were renumbered in increasing order.');
    }
    if (loops) warnings.push(loops + ' pair' + (loops > 1 ? 's' : '') + ' of a rank with itself ' + (loops > 1 ? 'were' : 'was') + ' ignored.');
    if (dup) warnings.push(dup + ' repeated pair' + (dup > 1 ? 's were' : ' was') + ' added up.');
    return { R: names.length, edges: edges, names: names, warnings: warnings };
  }
  /* the guests of the embedding tab (cycle, mesh, torus, tree, hypercube, …) as application graphs with unit traffic */
  function appFromGuest(kind, p) {
    var g = Net.guestGraph(kind, p);
    return { R: g.N, edges: g.edges.map(function (e) { return [Math.min(e[0], e[1]), Math.max(e[0], e[1]), 1]; }), names: g.labels.slice(), warnings: [], guest: kind };
  }
  function csr(app) {
    var R = app.R, deg = new Int32Array(R + 1), i, e;
    for (i = 0; i < app.edges.length; i++) { deg[app.edges[i][0] + 1]++; deg[app.edges[i][1] + 1]++; }
    for (i = 0; i < R; i++) deg[i + 1] += deg[i];
    var nb = new Int32Array(deg[R]), wt = new Float64Array(deg[R]), pos = deg.slice(0, R);
    for (i = 0; i < app.edges.length; i++) { e = app.edges[i]; nb[pos[e[0]]] = e[1]; wt[pos[e[0]]++] = e[2]; nb[pos[e[1]]] = e[0]; wt[pos[e[1]]++] = e[2]; }
    return { off: deg, nb: nb, wt: wt };
  }

  /* ---------------------------------------------------------------- cost and statistics */
  function costOf(D, N, A, node) {
    var c = 0; for (var i = 0; i < A.edges.length; i++) { var e = A.edges[i], d = D[node[e[0]] * N + node[e[1]]]; c += e[2] * (d < 0 ? 1000 : d); } return c;
  }
  /* host links used when every pair of ranks sends along one shortest path, heavy pairs first, steering around busy links */
  function linkLoads(host, D, A, node) {
    var N = host.N, load = new Float64Array(host.E), order = A.edges.map(function (e, k) { return k; }).sort(function (a, b) { return A.edges[b][2] - A.edges[a][2]; });
    var cost = new Float64Array(N), par = new Int32Array(N), parE = new Int32Array(N), stamp = new Int32Array(N), tick = 0;
    order.forEach(function (k) {
      var e = A.edges[k], s = node[e[0]], t = node[e[1]]; if (s === t) return;
      var dst = D[s * N + t]; if (dst < 0) return;
      var cur = [s]; tick++; stamp[s] = tick; cost[s] = 0;
      for (var layer = 0; layer < dst; layer++) {
        var nxt = [];
        for (var z = 0; z < cur.length; z++) {
          var u = cur[z], a = host.adj[u], ie = host.inc[u];
          for (var j = 0; j < a.length; j++) {
            var w = a[j];
            if (D[s * N + w] !== layer + 1 || D[w * N + t] !== dst - layer - 1) continue;
            var nc = cost[u] + 2 * load[ie[j]] / (e[2] || 1) + 1;
            if (stamp[w] !== tick) { stamp[w] = tick; cost[w] = nc; par[w] = u; parE[w] = ie[j]; nxt.push(w); }
            else if (nc < cost[w]) { cost[w] = nc; par[w] = u; parE[w] = ie[j]; }
          }
        }
        cur = nxt;
      }
      for (var x = t; x !== s; x = par[x]) load[parE[x]] += e[2];
    });
    return load;
  }
  function statsOf(host, A, node) {
    var N = host.N, D = Net.distMatrix(host), W = 0, cost = 0, maxD = 0, intra = 0, hist = [], i;
    A.edges.forEach(function (e) {
      var d = D[node[e[0]] * N + node[e[1]]]; if (d < 0) d = 1000;
      W += e[2]; cost += e[2] * d; if (d > maxD) maxD = d; if (d === 0) intra += e[2];
      hist[d] = (hist[d] || 0) + e[2];
    });
    for (i = 0; i < hist.length; i++) if (hist[i] == null) hist[i] = 0;
    var load = linkLoads(host, D, A, node), mx = 0, sm = 0; for (i = 0; i < load.length; i++) { if (load[i] > mx) mx = load[i]; sm += load[i]; }
    return { traffic: W, hopBytes: cost, avgHops: W ? cost / W : 0, maxHops: maxD, intraNode: W ? intra / W : 0, hist: hist, load: load, maxLoad: mx, meanLoad: host.E ? sm / host.E : 0 };
  }

  /* ---------------------------------------------------------------- the search */
  function greedyStart(host, D, A, C, s, centre) {
    var N = host.N, R = A.R, node = new Int32Array(R).fill(-1), cnt = new Int32Array(N), conn = new Float64Array(R), placed = 0, r, i;
    var wdeg = new Float64Array(R); for (r = 0; r < R; r++) for (i = C.off[r]; i < C.off[r + 1]; i++) wdeg[r] += C.wt[i];
    for (var step = 0; step < R; step++) {
      var pick = -1, best = -1;
      for (r = 0; r < R; r++) if (node[r] < 0) { var sc = step === 0 ? wdeg[r] : conn[r] * 1e6 + wdeg[r]; if (sc > best) { best = sc; pick = r; } }
      var bv = -1, bc = Infinity, bt = Infinity;
      for (var v = 0; v < N; v++) {
        if (cnt[v] >= s) continue;
        var c = 0;
        for (i = C.off[pick]; i < C.off[pick + 1]; i++) { var x = C.nb[i]; if (node[x] >= 0) c += C.wt[i] * D[v * N + node[x]]; }
        var tt = D[centre * N + v];
        if (c < bc - 1e-9 || (Math.abs(c - bc) <= 1e-9 && tt < bt)) { bc = c; bt = tt; bv = v; }
      }
      node[pick] = bv; cnt[bv]++; placed++;
      for (i = C.off[pick]; i < C.off[pick + 1]; i++) conn[C.nb[i]] += C.wt[i];
    }
    return node;
  }
  function anneal(host, D, A, C, s, start, o) {
    var N = host.N, R = A.R, S = N * s, rand = rng(o.seed || 1), t0 = now(), budget = o.ms || 4000;
    var slotOf = new Int32Array(R), who = new Int32Array(S).fill(-1), used = new Int32Array(N), r;
    for (r = 0; r < R; r++) { var v = start[r]; slotOf[r] = v * s + used[v]++; who[slotOf[r]] = r; }
    var nodeOf = function (r) { return (slotOf[r] / s) | 0; };
    var cost = 0; for (var q = 0; q < A.edges.length; q++) cost += A.edges[q][2] * D[nodeOf(A.edges[q][0]) * N + nodeOf(A.edges[q][1])];
    function partial(a, v, skip) { var c = 0; for (var i = C.off[a]; i < C.off[a + 1]; i++) { var x = C.nb[i]; if (x === skip) continue; c += C.wt[i] * D[v * N + nodeOf(x)]; } return c; }
    function delta(a, sig) {
      var b = who[sig], u = nodeOf(a), v = (sig / s) | 0;
      if (u === v) return 0;
      if (b < 0) return partial(a, v, -1) - partial(a, u, -1);
      return partial(a, v, b) - partial(a, u, b) + partial(b, u, a) - partial(b, v, a);
    }
    function propose() {
      var a = (rand() * R) | 0, sig;
      if (C.off[a + 1] > C.off[a] && rand() < 0.6) {
        var x = C.nb[C.off[a] + ((rand() * (C.off[a + 1] - C.off[a])) | 0)], nx = nodeOf(x), nbh = host.adj[nx];
        var nd = rand() < 0.25 || !nbh.length ? nx : nbh[(rand() * nbh.length) | 0];
        sig = nd * s + ((rand() * s) | 0);
      } else sig = (rand() * S) | 0;
      return [a, sig];
    }
    var probe = 0, cnt = 0, mv;
    for (var k = 0; k < 300; k++) { mv = propose(); var dl = delta(mv[0], mv[1]); if (dl !== 0) { probe += Math.abs(dl); cnt++; } }
    var best = cost, bestSlots = slotOf.slice(), iters = o.iters || Math.max(200000, Math.min(4e6, Math.round(300 * R * Math.log2(R + 2)))), done = 0;
    if (cnt) {
      var wmin = Infinity; for (var z = 0; z < A.edges.length; z++) if (A.edges[z][2] < wmin) wmin = A.edges[z][2];
      var T0 = (o.t0f || 0.5) * probe / cnt, T1 = Math.min(T0 / 20, (o.t1f || 0.12) * wmin), ratio = Math.pow(T1 / T0, 1 / iters), T = T0;
      for (var it = 0; it < iters; it++, T *= ratio) {
        mv = propose(); var a = mv[0], sig = mv[1], dd = delta(a, sig);
        if (dd <= 0 || rand() < Math.exp(-dd / T)) {
          var b = who[sig], old = slotOf[a]; who[old] = b; if (b >= 0) slotOf[b] = old; who[sig] = a; slotOf[a] = sig; cost += dd;
          if (cost < best - 1e-9) { best = cost; bestSlots.set(slotOf); }
        }
        done = it;
        if ((it & 8191) === 8191 && now() - t0 > budget) break;
      }
    }
    var node = new Int32Array(R); for (r = 0; r < R; r++) node[r] = (bestSlots[r] / s) | 0;
    return { node: node, iters: done + 1 };
  }
  /* several independent runs with different temperature settings; the best one wins */
  var SCHEDULES = [[0.1, 0.2], [0.05, 0.3], [0.2, 0.12], [0.1, 0.2]];
  function multiAnneal(host, D, A, C, s, start, o) {
    var N = host.N, runs = o.runs || SCHEDULES.length, t0 = now(), budget = o.ms || 4000, best = null, bc = Infinity, total = 0,
        iters = o.iters || Math.max(1000000, Math.min(6e6, Math.round(1500 * A.R * Math.log2(A.R + 2))));
    for (var k = 0; k < runs; k++) {
      var left = budget - (now() - t0); if (k > 0 && left < budget / (runs * 3)) break;
      var sc = SCHEDULES[k % SCHEDULES.length];
      var r = anneal(host, D, A, C, s, start, { seed: (o.seed || 1) * 131 + k, ms: left / (runs - k), iters: Math.round(iters / runs), t0f: sc[0], t1f: sc[1] });
      total += r.iters; var c = costOf(D, N, A, r.node); if (c < bc) { bc = c; best = r.node; }
    }
    return { node: best, iters: total };
  }
  /* o: { slots (ranks per node), seed, ms, iters }  Returns { node[rank], slot[rank], identity, greedy, final, random, stats } or { error } */
  function mapProcesses(host, app, o) {
    o = o || {}; var s = Math.max(1, o.slots | 0 || 1), N = host.N, R = app.R, t0 = now();
    if (R > N * s) return { error: 'The application has ' + R + ' ranks but the network offers only ' + (N * s) + ' places (' + N + ' vertices, ' + s + ' per vertex).' };
    if (N > 4200) return { error: 'The mapping search is limited to 4200 vertices.' };
    var D = Net.distMatrix(host), C = csr(app), r, i;
    for (i = 0; i < D.length; i++) if (D[i] < 0) return { error: 'The network is not connected, so distances are not defined.' };
    var identity = new Int32Array(R); for (r = 0; r < R; r++) identity[r] = (r / s) | 0;
    var centre = 0, bestSum = Infinity; for (var u = 0; u < N; u++) { var sm = 0; for (var v = 0; v < N; v++) sm += D[u * N + v]; if (sm < bestSum) { bestSum = sm; centre = u; } }
    var greedy = greedyStart(host, D, app, C, s, centre), cI = costOf(D, N, app, identity), cG = costOf(D, N, app, greedy);
    var rnd = rng((o.seed || 1) * 7919 + 13), rsum = 0, trials = 20, perm = new Int32Array(N * s);
    for (var tr = 0; tr < trials; tr++) {
      for (i = 0; i < N * s; i++) perm[i] = i;
      for (i = N * s - 1; i > 0; i--) { var j = (rnd() * (i + 1)) | 0, tt = perm[i]; perm[i] = perm[j]; perm[j] = tt; }
      var nd = new Int32Array(R); for (r = 0; r < R; r++) nd[r] = (perm[r] / s) | 0;
      rsum += costOf(D, N, app, nd);
    }
    var startFrom = cG <= cI ? greedy : identity, res = multiAnneal(host, D, app, C, s, startFrom, o), cF = costOf(D, N, app, res.node), node = res.node;
    if (cF > Math.min(cI, cG) + 1e-9) { node = cG <= cI ? greedy : identity; cF = Math.min(cI, cG); }
    var used = new Int32Array(N), slot = new Int32Array(R); for (r = 0; r < R; r++) slot[r] = used[node[r]]++;
    return { node: node, slot: slot, slots: s, identity: cI, greedy: cG, final: cF, random: rsum / trials, iters: res.iters, ms: now() - t0,
      stats: statsOf(host, app, node), baseStats: statsOf(host, app, identity) };
  }

  /* ---------------------------------------------------------------- files for the launcher */
  function hostName(pattern, i, label) { return String(pattern || 'node{i}').replace(/\{i\}/g, String(i)).replace(/\{l\}/g, String(label)); }
  /* m: result of mapProcesses; o: { pattern, labels } */
  function mapFiles(host, m, o) {
    o = o || {}; var R = m.node.length, hn = function (v) { return hostName(o.pattern, v, host.labels[v]); }, out = {}, r, v;
    var head = '# Written by Interconnect Studio. Rank r runs on the network vertex shown, chosen to keep heavily communicating ranks close.';
    var rf = [head, '# Open MPI:  mpirun -np ' + R + ' --hostfile hostfile --rankfile rankfile ./app'];
    for (r = 0; r < R; r++) rf.push('rank ' + r + '=' + hn(m.node[r]) + ' slot=' + m.slot[r]);
    out.rankfile = rf.join('\n') + '\n';
    var cnt = new Int32Array(host.N); for (r = 0; r < R; r++) cnt[m.node[r]]++;
    var hf = ['# Open MPI hostfile: slots is the number of ranks placed on each host'];
    for (v = 0; v < host.N; v++) if (cnt[v]) hf.push(hn(v) + ' slots=' + cnt[v]);
    out.hostfile = hf.join('\n') + '\n';
    var mf = []; for (r = 0; r < R; r++) mf.push(hn(m.node[r]) + ':1');
    out.machinefile = mf.join('\n') + '\n';
    var sl = []; for (r = 0; r < R; r++) sl.push(hn(m.node[r]));
    out.slurmHostfile = sl.join('\n') + '\n';
    var csv = ['rank,vertex,label,host,slot']; for (r = 0; r < R; r++) csv.push(r + ',' + m.node[r] + ',"' + host.labels[m.node[r]] + '",' + hn(m.node[r]) + ',' + m.slot[r]);
    out.csv = csv.join('\n') + '\n';
    return out;
  }


  /* ---------------------------------------------------------------- mpi4py script */
  function pyStr(x) { return JSON.stringify(String(x)).replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029'); }
  function pyList(items, per, indent) { var out = []; for (var i = 0; i < items.length; i += per) out.push(indent + items.slice(i, i + per).join(', ')); return out.join(',\n'); }
  /* host: graph. o: { name, file, app, map (result of mapProcesses), pattern }
     Without app/map: rank = vertex, communicator = the network. With them: rank = application rank, communicator = the weighted application graph. */
  function mpi4pyScript(host, o) {
    o = o || {}; var N = host.N, L = [], i, app = o.app, m = o.map, file = o.file || (app ? 'mapped_app.py' : 'topology.py');
    var nb = host.adj.map(function (a) { return a.slice().sort(function (x, y) { return x - y; }); });
    var degs = nb.map(function (a) { return a.length; }), dmin = Math.min.apply(null, degs), dmax = Math.max.apply(null, degs);
    var title = o.name || 'network', np = app ? app.R : N;
    L.push('#!/usr/bin/env python3');
    L.push('# ' + title + (app ? ': application ranks placed on the network, as an MPI process topology (mpi4py).' : ' as an MPI process topology (mpi4py).'));
    L.push('# Written by Interconnect Studio. Network: ' + N + ' vertices, ' + host.E + ' links, degree ' + (dmin === dmax ? dmin : dmin + ' to ' + dmax) + '.');
    L.push('#');
    if (!app) {
      L.push('# Each MPI rank plays one vertex. The communicator built below has the links of the network as its neighbour relation, so the');
      L.push('# neighbourhood collectives (neighbor_allgather, neighbor_alltoall, ...) only ever talk along links.');
    } else {
      L.push('# Rank r of the application runs on network vertex VERTEX_OF_RANK[r]. The communicator built below has the weighted communication');
      L.push('# graph of the application as its neighbour relation; the weights are the traffic. Where each rank really runs is decided by the');
      L.push('# launcher: use the rankfile written next to this script' + (o.pattern ? ', and the script reports any rank that is not where the plan puts it.' : '.'));
    }
    L.push('#');
    L.push('#   mpirun -np ' + np + ' python3 ' + file);
    L.push('');
    L.push('import sys');
    L.push('from collections import deque');
    L.push('from mpi4py import MPI');
    L.push('');
    L.push('NAME = ' + pyStr(title));
    L.push('LABELS = [');
    L.push(pyList(host.labels.map(pyStr), 8, '    '));
    L.push(']');
    L.push('# NEIGHBOURS[v] lists the vertices joined to vertex v by a link.');
    L.push('NEIGHBOURS = [');
    L.push(nb.map(function (a) { return '    [' + a.join(', ') + ']'; }).join(',\n'));
    L.push(']');
    L.push('');
    if (app) {
      var wmin = Infinity, integral = true; app.edges.forEach(function (e) { if (e[2] < wmin) wmin = e[2]; if (Math.abs(e[2] - Math.round(e[2])) > 1e-9) integral = false; });
      var wscale = integral ? 1 : wmin;
      var an = []; for (i = 0; i < app.R; i++) an.push([]);
      app.edges.forEach(function (e) { var w = Math.max(1, Math.round(e[2] / wscale)); an[e[0]].push([e[1], w]); an[e[1]].push([e[0], w]); });
      an.forEach(function (a) { a.sort(function (x, y) { return x[0] - y[0]; }); });
      L.push('# APP[r] lists (neighbour rank, traffic) for application rank r.' + (integral ? '' : ' The traffic was divided by ' + wscale + ' and rounded, because MPI weights are integers.'));
      L.push('APP = [');
      L.push(an.map(function (a) { return '    [' + a.map(function (x) { return '(' + x[0] + ', ' + x[1] + ')'; }).join(', ') + ']'; }).join(',\n'));
      L.push(']');
      L.push('# The network vertex that rank r plays.');
      L.push('VERTEX_OF_RANK = [');
      L.push(pyList(Array.prototype.slice.call(m.node).map(String), 16, '    '));
      L.push(']');
      if (o.pattern) {
        L.push('HOST_OF_RANK = [');
        L.push(pyList(Array.prototype.slice.call(m.node).map(function (v) { return pyStr(hostName(o.pattern, v, host.labels[v])); }), 6, '    '));
        L.push(']');
      }
      L.push('');
    }
    L.push('');
    L.push('def distances_from(source):');
    L.push('    """Number of links on a shortest path from source to every vertex of the network (-1 if there is none)."""');
    L.push('    dist = [-1] * len(NEIGHBOURS)');
    L.push('    dist[source] = 0');
    L.push('    queue = deque([source])');
    L.push('    while queue:');
    L.push('        u = queue.popleft()');
    L.push('        for w in NEIGHBOURS[u]:');
    L.push('            if dist[w] < 0:');
    L.push('                dist[w] = dist[u] + 1');
    L.push('                queue.append(w)');
    L.push('    return dist');
    L.push('');
    L.push('');
    L.push('def main():');
    L.push('    comm = MPI.COMM_WORLD');
    L.push('    rank, size = comm.Get_rank(), comm.Get_size()');
    L.push('    expected = ' + (app ? 'len(APP)' : 'len(NEIGHBOURS)'));
    L.push('    if size != expected:');
    L.push('        if rank == 0:');
    L.push('            sys.stderr.write("%s needs %d MPI ranks, but %d were started. Run:  mpirun -np %d python3 %s\\n" % (NAME, expected, size, expected, sys.argv[0]))');
    L.push('        sys.exit(2)');
    L.push('');
    if (!app) {
      L.push('    # The ranks of the new communicator are the ranks of COMM_WORLD (reorder=False), so rank r is vertex r.');
      L.push('    mine = NEIGHBOURS[rank]');
      L.push('    graph = comm.Create_dist_graph_adjacent(sources=mine, destinations=mine, sourceweights=None, destweights=None,');
      L.push('                                            info=MPI.INFO_NULL, reorder=False)');
      L.push('');
      L.push('    # 1. MPI sees the neighbours we gave it, and a neighbourhood collective delivers exactly those.');
      L.push('    sources, destinations, _ = graph.Get_dist_neighbors()');
      L.push('    heard = graph.neighbor_allgather(rank)');
      L.push('    ok = list(sources) == mine and list(destinations) == mine and heard == mine');
      L.push('');
      L.push('    # 2. A message started at vertex 0 and passed on along links reaches every vertex after exactly as many rounds as the');
      L.push('    #    farthest vertex is from vertex 0 (the eccentricity of vertex 0).');
      L.push('    reached = 1 if rank == 0 else 0');
      L.push('    rounds = 0');
      L.push('    while rounds <= size and comm.allreduce(reached, op=MPI.MIN) == 0:');
      L.push('        if any(graph.neighbor_allgather(reached)):');
      L.push('            reached = 1');
      L.push('        rounds += 1');
      L.push('    farthest = max(distances_from(0))');
      L.push('    ok = comm.allreduce(ok, op=MPI.LAND) and rounds == farthest');
      L.push('');
      L.push('    if rank == 0:');
      L.push('        print("%s: %d ranks, %s. Flooding from vertex 0 took %d rounds (expected %d). %s" % (');
      L.push('            NAME, size, "degree %d" % len(mine) if all(len(a) == len(mine) for a in NEIGHBOURS) else "irregular",');
      L.push('            rounds, farthest, "OK" if ok else "MISMATCH"))');
      L.push('    # From here on, use  graph.neighbor_allgather / neighbor_alltoall / ineighbor_*  for communication along links.');
      L.push('    sys.exit(0 if ok else 1)');
    } else {
      L.push('    mine = [q for q, _ in APP[rank]]');
      L.push('    weights = [w for _, w in APP[rank]]');
      L.push('    graph = comm.Create_dist_graph_adjacent(sources=mine, destinations=mine, sourceweights=weights, destweights=weights,');
      L.push('                                            info=MPI.INFO_NULL, reorder=False)');
      L.push('');
      L.push('    # 1. MPI sees the neighbours and traffic we gave it, and a neighbourhood collective delivers exactly those ranks.');
      L.push('    sources, destinations, (sw, dw) = graph.Get_dist_neighbors()');
      L.push('    heard = graph.neighbor_allgather(rank)');
      L.push('    ok = list(sources) == mine and list(destinations) == mine and list(sw) == weights and heard == mine');
      L.push('    ok = comm.allreduce(ok, op=MPI.LAND)');
      L.push('');
      L.push('    # 2. Traffic times network distance over the whole application: the quantity the placement was chosen to keep small.');
      L.push('    dist = distances_from(VERTEX_OF_RANK[rank])');
      L.push('    cost = sum(w * dist[VERTEX_OF_RANK[q]] for q, w in APP[rank] if q > rank)');
      L.push('    traffic = comm.allreduce(sum(w for q, w in APP[rank] if q > rank))');
      L.push('    total = comm.allreduce(cost)');
      if (o.pattern) {
        L.push('');
        L.push('    # 3. Is every rank on the host the plan puts it on?');
        L.push('    name = MPI.Get_processor_name()');
        L.push('    moved = comm.allreduce(0 if name.split(".")[0] == HOST_OF_RANK[rank].split(".")[0] else 1)');
      }
      L.push('');
      L.push('    if rank == 0:');
      L.push('        print("%s: %d ranks on %d vertices. Traffic x distance = %d, average %.3f links per unit of traffic. %s" % (');
      L.push('            NAME, size, len(NEIGHBOURS), total, total / traffic if traffic else 0.0, "OK" if ok else "MISMATCH"))');
      if (o.pattern) {
        L.push('        if moved:');
        L.push('            print("Warning: %d rank(s) run on a different host than planned. Launch with the rankfile, not just -np." % moved)');
      }
      L.push('    # From here on, use  graph.neighbor_allgather / neighbor_alltoall  to exchange data with the neighbours listed in APP.');
      L.push('    sys.exit(0 if ok else 1)');
    }
    L.push('');
    L.push('');
    L.push('if __name__ == "__main__":');
    L.push('    main()');
    return L.join('\n') + '\n';
  }

  var baseRunJob = Net.runJob;
  Net.runJob = function (name, args, progress) {
    if (name === 'map') return mapProcesses(Net.fromSpec(args.spec), args.app, args.opts);
    return baseRunJob(name, args, progress);
  };
  Net.mpi4pyScript = mpi4pyScript;

  Net.parseApp = parseApp; Net.appFromGuest = appFromGuest; Net.mapProcesses = mapProcesses; Net.mapStats = statsOf; Net.mapCost = function (host, app, node) { return costOf(Net.distMatrix(host), host.N, app, node); }; Net.mapFiles = mapFiles;
  return Net;
});

/* Interconnect Studio — three-dimensional drawings (tenth part of the engine). No DOM access.
   Gives every vertex a point in space and projects it onto the page for a chosen turn and tilt. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./engine-map.js'));
  else root.Net = factory(root.Net);
})(typeof self !== 'undefined' ? self : this, function (Net) {
  'use strict';
  var rng = Net.rng, GOLD = Math.PI * (3 - Math.sqrt(5));

  /* directions for the dimensions beyond the three axes: spread over the sphere, none along an axis */
  function extraDirs(m) {
    var out = [];
    for (var i = 0; i < m; i++) { var yy = 1 - 2 * (i + 0.5) / m, r = Math.sqrt(Math.max(0, 1 - yy * yy)), th = GOLD * i + 0.7; out.push([Math.cos(th) * r, yy, Math.sin(th) * r]); }
    return out;
  }
  function minSep2(xyz) {
    var best = Infinity, n = xyz.length;
    if (n > 2500) { /* grid cells keep large sets fast */
      var cs = 0.004, cell = {}, i, j;
      for (i = 0; i < n; i++) { var key = Math.floor(xyz[i][0] / cs) + ',' + Math.floor(xyz[i][1] / cs) + ',' + Math.floor(xyz[i][2] / cs); (cell[key] || (cell[key] = [])).push(i); }
      for (i = 0; i < n; i++) {
        var cx = Math.floor(xyz[i][0] / cs), cy = Math.floor(xyz[i][1] / cs), cz = Math.floor(xyz[i][2] / cs);
        for (var a = -1; a <= 1; a++) for (var b = -1; b <= 1; b++) for (var c = -1; c <= 1; c++) {
          var l = cell[(cx + a) + ',' + (cy + b) + ',' + (cz + c)]; if (!l) continue;
          for (var q = 0; q < l.length; q++) { j = l[q]; if (j <= i) continue; var dx = xyz[i][0] - xyz[j][0], dy = xyz[i][1] - xyz[j][1], dz = xyz[i][2] - xyz[j][2], d2 = dx * dx + dy * dy + dz * dz; if (d2 < best) best = d2; }
        }
      }
      return best === Infinity ? 1 : best;
    }
    for (var u = 0; u < n; u++) for (var v = u + 1; v < n; v++) { var ex = xyz[u][0] - xyz[v][0], ey = xyz[u][1] - xyz[v][1], ez = xyz[u][2] - xyz[v][2], e2 = ex * ex + ey * ey + ez * ez; if (e2 < best) best = e2; }
    return best === Infinity ? 1 : best;
  }
  function normalise(xyz) {
    var n = xyz.length, cx = 0, cy = 0, cz = 0, i, mx = 0;
    for (i = 0; i < n; i++) { cx += xyz[i][0]; cy += xyz[i][1]; cz += xyz[i][2]; }
    cx /= n; cy /= n; cz /= n;
    for (i = 0; i < n; i++) { xyz[i][0] -= cx; xyz[i][1] -= cy; xyz[i][2] -= cz; mx = Math.max(mx, Math.hypot(xyz[i][0], xyz[i][1], xyz[i][2])); }
    if (mx < 1e-12) mx = 1;
    for (i = 0; i < n; i++) { xyz[i][0] /= mx; xyz[i][1] /= mx; xyz[i][2] /= mx; }
    return xyz;
  }
  /* a point for every vertex from the bits of its label: the first three bits are the three axes, further bits are shorter slanted steps */
  function fromBits(g) {
    var n = g.bits, N = g.N, best = null, bestSep = -1;
    var dirs = extraDirs(Math.max(0, n - 3));
    for (var attempt = 0; attempt < (n >= 6 ? 6 : 1); attempt++) {
      var shrink = 0.55 + 0.04 * attempt, wob = 1 + 0.037 * attempt;
      var vecs = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
      for (var k = 0; k < dirs.length; k++) { var len = Math.pow(shrink, k + 1) * (k % 2 ? wob : 1); vecs.push([dirs[k][0] * len, dirs[k][1] * len, dirs[k][2] * len]); }
      var xyz = new Array(N);
      for (var i = 0; i < N; i++) {
        var v = g.val[i], x = 0, y = 0, z = 0;
        for (var b = 0; b < n; b++) if ((v >> b) & 1) { x += vecs[b][0]; y += vecs[b][1]; z += vecs[b][2]; }
        xyz[i] = [x, y, z];
      }
      var sep = n >= 6 ? minSep2(xyz) / (1 + 0 * attempt) : 1;
      if (sep > bestSep) { bestSep = sep; best = xyz; }
      if (n < 6 || sep > 0.004) break;
    }
    return normalise(best);
  }
  function fold(i, k) { return i < k / 2 ? 2 * i : 2 * (k - 1 - i) + 1; }
  /* grid networks: meshes as they are, tori with the wrap-around folded so every link is short; the 2-D torus as a doughnut */
  function fromGrid(g) {
    var m = g.meta || {}, k = m.k || m.q || 2, n = (g.coords[0] || []).length, wrap = !!m.wrap, N = g.N, xyz = new Array(N), i, d;
    var extra = extraDirs(Math.max(0, n - 3)), step = (k + 1) * 0.5;
    for (i = 0; i < N; i++) {
      var c = g.coords[i], x = 0, y = 0, z = 0;
      if (wrap && n === 2) {
        var th = 2 * Math.PI * c[0] / k, ph = 2 * Math.PI * c[1] / k, R = 1, r = 0.42, w = R + r * Math.cos(ph);
        x = w * Math.cos(th); z = w * Math.sin(th); y = r * Math.sin(ph);
      } else if (wrap && n === 1) {
        var t1 = 2 * Math.PI * c[0] / k; x = Math.cos(t1); z = Math.sin(t1);
      } else {
        var pos = c.map(function (v) { return wrap ? fold(v, k) : v; });
        x = pos[0]; y = n >= 2 ? pos[1] : 0; z = n >= 3 ? pos[2] : 0;
        for (d = 3; d < n; d++) { var e = extra[d - 3], len = step * Math.pow(0.8, d - 3); x += pos[d] * e[0] * len; y += pos[d] * e[1] * len; z += pos[d] * e[2] * len; }
      }
      xyz[i] = [x, y, z];
    }
    return normalise(xyz);
  }
  /* any other network: springs in space (Fruchterman and Reingold), from a fixed start so the picture is repeatable */
  function fromForce(g) {
    var N = g.N, r = rng(7), i, j, it, p = new Array(N), ex = g.edges;
    for (i = 0; i < N; i++) p[i] = [r() - 0.5, r() - 0.5, r() - 0.5];
    var kk = Math.cbrt(1 / Math.max(N, 1)), iters = N > 400 ? 120 : 220, t = 0.12, dx = new Float64Array(N), dy = new Float64Array(N), dz = new Float64Array(N);
    for (it = 0; it < iters; it++) {
      dx.fill(0); dy.fill(0); dz.fill(0);
      for (i = 0; i < N; i++) for (j = i + 1; j < N; j++) {
        var ax = p[i][0] - p[j][0], ay = p[i][1] - p[j][1], az = p[i][2] - p[j][2], d2 = ax * ax + ay * ay + az * az + 1e-9, f = kk * kk / d2;
        dx[i] += ax * f; dy[i] += ay * f; dz[i] += az * f; dx[j] -= ax * f; dy[j] -= ay * f; dz[j] -= az * f;
      }
      for (var q = 0; q < ex.length; q++) {
        var a = ex[q][0], b = ex[q][1], bx = p[a][0] - p[b][0], by = p[a][1] - p[b][1], bz = p[a][2] - p[b][2], dd = Math.sqrt(bx * bx + by * by + bz * bz) + 1e-9, ff = dd / kk;
        dx[a] -= bx * ff / dd * dd / kk * kk; dy[a] -= by * ff / dd * dd / kk * kk; dz[a] -= bz * ff / dd * dd / kk * kk;
        dx[b] += bx * ff / dd * dd / kk * kk; dy[b] += by * ff / dd * dd / kk * kk; dz[b] += bz * ff / dd * dd / kk * kk;
      }
      for (i = 0; i < N; i++) {
        var L = Math.sqrt(dx[i] * dx[i] + dy[i] * dy[i] + dz[i] * dz[i]) + 1e-12, s = Math.min(L, t) / L;
        p[i][0] += dx[i] * s; p[i][1] += dy[i] * s; p[i][2] += dz[i] * s;
      }
      t *= 0.975;
    }
    return normalise(p);
  }
  var FORCE_MAX = 600;
  function has3d(g) { return !!(g.bits || (g.coords && g.coords.length && g.meta && (g.meta.k || g.meta.q)) || g.N <= FORCE_MAX); }
  /* { xyz: points inside the unit ball, how: how they were found } or null */
  function coords3(g) {
    if (g._xyz3 !== undefined) return g._xyz3;
    var r = null;
    if (g.bits && g.val) r = { xyz: fromBits(g), how: 'bits' };
    else if (g.coords && g.coords.length && g.meta && (g.meta.k || g.meta.q)) r = { xyz: fromGrid(g), how: 'grid' };
    else if (g.N <= FORCE_MAX) r = { xyz: fromForce(g), how: 'force' };
    g._xyz3 = r; return r;
  }
  /* turn by yaw about the vertical axis, tilt by pitch about the horizontal one (degrees), then project.
     persp 0 is a parallel projection; larger values bring the nearest part closer to the eye.
     depth is 1 for the nearest vertex and 0 for the farthest. */
  function project3(xyz, yaw, pitch, persp) {
    var a = (yaw || 0) * Math.PI / 180, b = (pitch || 0) * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), n = xyz.length;
    var D = persp > 0 ? 1 / (0.6 * persp) + 1 : 0, pos = new Array(n), depth = new Array(n), i;
    for (i = 0; i < n; i++) {
      var x = xyz[i][0], y = xyz[i][1], z = xyz[i][2];
      var x1 = ca * x + sa * z, z1 = -sa * x + ca * z;
      var y2 = cb * y - sb * z1, z2 = sb * y + cb * z1;
      var f = D ? D / (D - z2) : 1;
      pos[i] = [x1 * f, -y2 * f]; depth[i] = (z2 + 1) / 2;
    }
    return { pos: pos, depth: depth };
  }
  var DEFAULT_VIEW = { yaw: 32, pitch: 24, persp: 0.25 };
  Net.LAYOUTS['3d'] = {
    name: '3-D view',
    fn: function (g, o) {
      var c = coords3(g); if (!c) throw new Error('This network has no 3-D drawing.');
      var pr = project3(c.xyz, o.yaw != null ? o.yaw : DEFAULT_VIEW.yaw, o.pitch != null ? o.pitch : DEFAULT_VIEW.pitch, o.persp != null ? o.persp : DEFAULT_VIEW.persp);
      return { pos: pr.pos, depth: pr.depth, xyz: c.xyz, how: c.how, radial: false, labelDir: 'out' };
    }
  };
  Net.has3d = has3d; Net.coords3 = coords3; Net.project3 = project3; Net.VIEW3 = DEFAULT_VIEW; Net.minSep3 = function (xyz) { return Math.sqrt(minSep2(xyz)); };
  return Net;
});

/* eulerian:begin */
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
/* eulerian:end */

/* Interconnect Studio — plug-in networks (eleventh part of the engine). No DOM access.
   A plug-in is a plain JavaScript file that calls Net.registerNetwork({...}) to add a network family. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./engine-3d.js'));
  else root.Net = factory(root.Net);
})(typeof self !== 'undefined' ? self : this, function (Net) {
  'use strict';
  var PLUGIN_GROUP = 'Plug-ins';
  function fail(id, msg) { throw new Error('Network “' + id + '”: ' + msg); }
  function isInt(x) { return typeof x === 'number' && isFinite(x) && Math.floor(x) === x; }
  /* Turn whatever gen(p) returned into a graph. Accepts { N, edges: [[u, v], …] or [[u, v, kind], …], labels?, kinds?, bits?, val?, coords?, meta? }. */
  function toGraph(id, r) {
    if (r && r.adj && r.edges && r.inc) return r;
    if (!r || typeof r !== 'object') fail(id, 'gen(p) must return an object { N, edges }.');
    var N = r.N, i, e;
    if (!isInt(N) || N < 1) fail(id, 'gen(p) returned N = ' + N + '; N must be a whole number of at least 1.');
    if (N > Net.MAXN) fail(id, 'gen(p) returned ' + N + ' vertices; the limit is ' + Net.MAXN + '.');
    if (!Array.isArray(r.edges)) fail(id, 'gen(p) must return edges as an array of [u, v] pairs.');
    var edges = [], nk = 0;
    for (i = 0; i < r.edges.length; i++) {
      e = r.edges[i];
      if (!Array.isArray(e) || !isInt(e[0]) || !isInt(e[1]) || e[0] < 0 || e[1] < 0 || e[0] >= N || e[1] >= N) fail(id, 'edge ' + i + ' is ' + JSON.stringify(e) + ', but both ends must be whole numbers from 0 to ' + (N - 1) + '.');
      var k = e[2] == null ? 0 : e[2]; if (!isInt(k) || k < 0) fail(id, 'edge ' + i + ' has the kind ' + JSON.stringify(e[2]) + '; kinds are 0, 1, 2, …');
      if (k + 1 > nk) nk = k + 1; edges.push([e[0], e[1], k]);
    }
    var val = r.val || null, bits = r.bits || 0;
    if (bits) {
      if (!isInt(bits) || bits < 1 || bits > 30) fail(id, 'bits must be a whole number from 1 to 30.');
      if (!val) { val = []; for (i = 0; i < N; i++) val.push(i); }
      if (val.length !== N) fail(id, 'val must hold one number per vertex.');
    }
    var labels = r.labels;
    if (labels == null) { labels = []; for (i = 0; i < N; i++) labels.push(bits ? Net.bin(val[i], bits) : String(i)); }
    else if (!Array.isArray(labels) || labels.length !== N) fail(id, 'labels must be an array with one text per vertex (' + N + ' expected).');
    labels = labels.map(String);
    var kinds = r.kinds && r.kinds.length ? r.kinds.map(function (x) { return typeof x === 'string' ? { name: x } : x; }) : null;
    if (!kinds) { kinds = []; for (i = 0; i < Math.max(1, nk); i++) kinds.push({ name: nk > 1 ? 'kind ' + i : 'edge' }); }
    if (r.coords && r.coords.length !== N) fail(id, 'coords must hold one array of digits per vertex.');
    return Net.makeGraph({ N: N, edges: edges, labels: labels, kinds: kinds, bits: bits, val: val, coords: r.coords || null, meta: r.meta || {} });
  }
  /* def: { id, name, params?, gen, size?, group?, ref?, desc?, title?, layouts?, formula? } */
  function registerNetwork(def) {
    if (!def || typeof def !== 'object') throw new Error('registerNetwork needs an object describing the network.');
    var id = def.id;
    if (typeof id !== 'string' || !/^[A-Za-z][A-Za-z0-9_-]{0,31}$/.test(id)) throw new Error('A network id must start with a letter and use only letters, digits, “-” and “_” (at most 32 characters); got ' + JSON.stringify(id) + '.');
    if (Net.REG[id] && !Net.REG[id].plugin) fail(id, 'this id belongs to a built-in network; choose another one.');
    if (typeof def.gen !== 'function') fail(id, 'gen(p) is missing. It receives the parameters and returns { N, edges }.');
    var name = typeof def.name === 'string' && def.name.trim() ? def.name.trim() : id;
    var params = (def.params || []).map(function (q, i) {
      if (!q || typeof q.k !== 'string' || !/^[A-Za-z][A-Za-z0-9_]*$/.test(q.k)) fail(id, 'parameter ' + i + ' needs a name k made of letters and digits.');
      var min = q.min != null ? +q.min : 1, max = q.max != null ? +q.max : 10, def0 = q.def != null ? +q.def : min, step = q.step != null ? +q.step : 1;
      if (!(min <= max) || !(step > 0) || !isFinite(min + max + step + def0)) fail(id, 'parameter “' + q.k + '” needs min ≤ max and a positive step.');
      return { k: q.k, label: q.label || q.k, min: min, max: max, def: Math.max(min, Math.min(max, def0)), step: step };
    });
    var cache = {};
    var size = typeof def.size === 'function' ? def.size : function (p) {
      var key = JSON.stringify(p); if (!(key in cache)) { if (Object.keys(cache).length > 200) cache = {}; cache[key] = toGraph(id, def.gen(p)).N; } return cache[key];
    };
    var group = typeof def.group === 'string' && def.group ? def.group : PLUGIN_GROUP;
    if (Net.GROUPS.indexOf(group) < 0) { var ci = Net.GROUPS.indexOf('Custom'); Net.GROUPS.splice(ci < 0 ? Net.GROUPS.length : ci, 0, group); }
    var layouts = Array.isArray(def.layouts) && def.layouts.length ? def.layouts.filter(function (l) { return Net.LAYOUTS[l] && l !== 'std'; }) : [];
    if (!layouts.length) layouts = ['circular', 'concentric', 'force'];
    var d = {
      id: id, plugin: true, group: group, name: name, ref: def.ref || name, desc: def.desc || '', formula: def.formula || { N: '', deg: '', diam: '' },
      params: params, size: size, layouts: layouts,
      title: typeof def.title === 'function' ? def.title : function (p) { var sub = params.map(function (q) { return p && p[q.k] != null ? p[q.k] : q.def; }).join(','); return { base: def.ref || name, sub: params.length ? sub : '' }; },
      gen: function (p) { return toGraph(id, def.gen(p)); }
    };
    if (Net.REG[id]) { Net.REG[id] = d; } else { Net.REG[id] = d; Net.ORDER.push(id); }
    /* try it once with the default parameters, so mistakes show up now and not later */
    try { var g = Net.build(id, {}); if (g.N < 1) fail(id, 'the default parameters give an empty network.'); }
    catch (e) { delete Net.REG[id]; var ix = Net.ORDER.indexOf(id); if (ix >= 0) Net.ORDER.splice(ix, 1); throw e; }
    return id;
  }
  function unregisterNetwork(id) {
    if (!Net.REG[id] || !Net.REG[id].plugin) return false;
    delete Net.REG[id]; var ix = Net.ORDER.indexOf(id); if (ix >= 0) Net.ORDER.splice(ix, 1); return true;
  }
  Net.registerNetwork = registerNetwork; Net.unregisterNetwork = unregisterNetwork; Net.PLUGIN_GROUP = PLUGIN_GROUP;
  return Net;
});

