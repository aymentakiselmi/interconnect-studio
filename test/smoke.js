'use strict';
/* node test/smoke.js : checks the engine and the plug-in mechanism without a browser */
const path = require('path'), assert = require('assert');
const lib = require('../lib/index.js');
const { Net } = lib;
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const g = lib.build('hypercube', { n: 4 });
ok(g.N === 16 && g.E === 32, 'Q4 has 16 vertices and 32 links');
const r = Net.runJob('summary', { spec: Net.toSpec(g), opts: { want: { bisect: true, fdiam: true } } });
ok(r.diameter === 4 && r.kappa === 4 && r.bisect === 8 && r.fdiam === 5, 'Q4 metrics');
assert.throws(() => lib.build('hypercube', { n: 99 }), /not allowed/); n++;
assert.throws(() => lib.build('nope'), /Unknown network/); n++;
const ids = lib.loadPlugin(path.join(__dirname, '../examples/mobius-ladder.plugin.js'));
ok(ids.length === 1 && ids[0] === 'mobladder', 'plug-in registers one network');
const m = lib.build('mobladder', { n: 8 });
ok(m.N === 16 && m.E === 24, 'plug-in network builds');
const rm = Net.runJob('summary', { spec: Net.toSpec(m), opts: {} });
ok(rm.diameter === 4 && rm.girth === 4 && rm.maxDeg === 3, 'plug-in metrics');
console.log('smoke test passed (' + n + ' checks)');
