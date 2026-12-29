'use strict';
/* node test/insight.js : checks the descriptive, explanatory, critical and live analysis (no browser) */
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process'), assert = require('assert');
const lib = require('../lib/index.js');
const { Net, Insight: I } = lib;
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; }, near = (a, b, tol, m) => ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), m + ' (' + a + ' vs ' + b + ')');

/* --- the load model agrees with the engine's own */
const q4 = lib.build('hypercube', { n: 4 }), d4 = I.describe(q4);
ok(d4.N === 16 && d4.E === 32 && d4.degree.regular && d4.distance.diameter === 4, 'Q4 basics');
const el = Net.edgeLoad(q4, 'uniform'), cb = Net.channelBound(q4, { routing: 'shortest', pattern: 'uniform' });
near(Math.max.apply(null, Array.from(d4.edge)) * (q4.N - 1), el.max, 1e-9, 'busiest link load equals the engine edgeLoad');
near(d4.linkLoad.bound, cb.bound, 1e-9, 'throughput bound equals the engine channelBound');
ok(d4.linkLoad.uniform && d4.vertexLoad.uniform, 'a hypercube is balanced');
near(I.moore.max(4, 2), 1 + 4 + 12, 0, 'Moore bound');

/* --- single points of failure */
const tr = lib.build('bintree', { h: 4 }), ct = I.critical(tr, I.describe(tr));
ok(ct.cutVertices.length === 15 && ct.bridges.length === 30, 'binary tree h=4: 15 cut vertices, 30 bridges (got ' + ct.cutVertices.length + ', ' + ct.bridges.length + ')');
const mesh = lib.build('mesh', {}), cm = I.articulation(mesh);
ok(cm.cutVertices.length === 0 && cm.bridges.length === 0, 'a mesh has no cut vertex and no bridge');

/* --- faults: the analysis sees them, the attack starts from them */
const bv = new Uint8Array(q4.N); bv[0] = 1; bv[3] = 1;
const df = I.describe(q4, { bv });
ok(df.degree.min === 2, 'two faulty vertices leave a vertex of degree 2 (the common neighbours)');
const af = I.attack(q4, { element: 'vertex', strategies: ['isolate'], trials: 1, bv });
ok(af.pre.v === 2 && af.total === 14 && af.strategies.isolate.split.value === 2, 'the cut-off adversary needs 2 more failures once 2 are marked');

/* --- the live traffic simulator against the engine's simulator (Q6, uniform traffic) */
const q6 = lib.build('hypercube', { n: 6 }), ref = Net.simulate(q6, { routing: 'adaptive', loads: [0.3], measure: 1500, warmup: 500 }).points[0];
const sim = I.liveSim(q6, { load: 0.3, length: 4, seed: 7 }); sim.step(1500); sim.sample(); sim.step(3000); const s = sim.sample();
near(s.latency, ref.latency, 0.08, 'latency at load 0.3'); near(s.accepted, ref.accepted, 0.05, 'accepted load at load 0.3');
ok(sim.bound > 1.5 && sim.bound < 2.5, 'Q6 throughput bound is near 2 (' + sim.bound.toFixed(2) + ')');
const hot = I.liveSim(q6, { load: 1.6 * sim.bound, length: 4, seed: 7 }), watch = I.watchTraffic(hot); let codes = [];
for (let i = 0; i < 40; i++) { hot.step(400); codes = codes.concat(watch(hot.sample()).map(e => e.code)); }
ok(codes.indexOf('saturated') >= 0, 'saturation is detected past the bound');
const cool = I.liveSim(q6, { load: 0.4 * sim.bound, length: 4, seed: 7 }), w2 = I.watchTraffic(cool); let c2 = [];
for (let i = 0; i < 30; i++) { cool.step(400); c2 = c2.concat(w2(cool.sample()).map(e => e.code)); }
ok(c2.indexOf('saturated') < 0, 'no saturation alert at 40% of the bound');

/* --- the live failure monitor finds connectivity, as theory says */
const att = I.liveAttack(q6, { element: 'vertex', strategy: 'isolate', kappa: 6 }); let r, seen = {}, k = 0;
while ((r = att.step()) && k++ < 8) r.events.forEach(e => { seen[e.code] = r.k; });
ok(seen.kappa === 6 && seen.split === 6 && seen.isolated === 6, 'cut-off adversary splits Q6 at 6 failures: ' + JSON.stringify(seen));

/* --- every chart builds, in every theme, with a table twin */
for (const [id, p] of [['hypercube', { n: 5 }], ['dragonfly', { a: 4, h: 2 }], ['bintree', { h: 4 }], ['fattree', {}]]) {
  const g = lib.build(id, p);
  for (const theme of ['print', 'color', 'slide']) {
    const res = I.dashboard.run(g, { charts: I.dashboard.ids, theme, id, params: g.params });
    ok(res.charts.length === I.dashboard.ids.length, id + ': one entry per chart');
    for (const c of res.charts) {
      if (c.message) continue;
      ok(/^<svg[^>]+viewBox=/.test(c.svg) && !/NaN|undefined|Infinity/.test(c.svg), id + '/' + theme + '/' + c.id + ': clean SVG');
      ok(c.csv.split('\n').length >= 2 && !/NaN|undefined/.test(c.csv), id + '/' + c.id + ': CSV has rows');
    }
    ok(res.reading.length > 0 && Object.keys(res.tiles).length === 3, id + ': a reading and tiles');
  }
}

/* --- command line, and the page carries the same code as the sources --- */
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'isfig-charts-')), cli = path.join(__dirname, '../bin/isfig.js');
const run = (args) => cp.spawnSync(process.execPath, [cli].concat(args), { encoding: 'utf8' });
let rr = run(['charts', 'hypercube', 'n=5', '--view', 'critical', '-o', out, '--quiet']);
ok(rr.status === 0 && fs.readdirSync(out).some(f => /attack-share\.svg$/.test(f)) && fs.readdirSync(out).some(f => /attack-share\.csv$/.test(f)), 'isfig charts writes SVG and CSV: ' + rr.stderr);
rr = run(['charts', 'hypercube', 'n=5', '--only', 'nope']); ok(rr.status !== 0 && /unknown chart/.test(rr.stderr), 'isfig charts rejects an unknown chart');
rr = run(['charts', 'bintree', 'h=4', '--json', '--only', 'rank-v']); ok(rr.status === 0 && JSON.parse(rr.stdout).charts[0].id === 'rank-v', 'isfig charts --json');
const paper = path.join(out, 'paper.json'); fs.writeFileSync(paper, JSON.stringify({ charts: [{ name: 'q5', network: 'hypercube', params: { n: 5 }, view: 'critical', formats: ['svg', 'pdf', 'csv', 'txt'] }] }));
rr = run(['build', paper, '--dry-run']); ok(rr.status === 0 && /1 chart sets/.test(rr.stdout), 'a paper description may hold charts: ' + rr.stderr);
fs.writeFileSync(paper, JSON.stringify({ charts: [{ name: 'q5', network: 'hypercube', params: { n: 5 }, only: ['zzz'], formats: ['gif'] }] }));
rr = run(['build', paper, '--dry-run']); ok(rr.status === 2 && /unknown chart "zzz"/.test(rr.stderr) && /unknown format "gif"/.test(rr.stderr), 'bad chart entries are reported');
const page = fs.readFileSync(path.join(__dirname, '../lib/studio.html'), 'utf8'), src = f => fs.readFileSync(path.join(__dirname, '../lib/insight', f), 'utf8');
ok(['analytics.js', 'live.js', 'charts.js', 'dashboard.js'].every(f => page.indexOf(src(f).replace(/^'use strict';\n?/, '')) >= 0) && page.indexOf(src('ui.js')) >= 0, 'lib/studio.html is up to date: run `node tools/embed-insight.js`');
fs.rmSync(out, { recursive: true, force: true });
console.log('insight test passed (' + n + ' checks)');
