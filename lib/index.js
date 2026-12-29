'use strict';
/* Interconnect Studio as a library.
 *
 *   const { Net, Insight, InterconnectStudio, loadPlugin } = require('interconnect-studio');
 *   const g = Net.build('hypercube', { n: 5 });
 *   const m = Net.runJob('summary', { spec: Net.toSpec(g), opts: { want: { bisect: true, fdiam: true } } });
 *   const r = Insight.dashboard.run(g, { view: 'critical', theme: 'print' });   // charts as SVG and CSV, tiles, a plain-language reading
 *
 * Net is the same engine that runs in the page (no browser needed). Figures, tables and PDF/EPS/TIFF files come from the
 * page code, so those are produced by `isfig build` with a browser (see README.md).
 */
const fs = require('fs'), path = require('path');
const version = require('../package.json').version;

function loadNet() {
  const code = fs.readFileSync(path.join(__dirname, 'engine.bundle.js'), 'utf8');
  const self = {};
  new Function('self', code)(self);
  if (!self.Net) throw new Error('The engine did not load.');
  return self.Net;
}
const Net = loadNet();
/* Descriptive, explanatory and critical analysis and the live monitors: see docs/API.md ("Insight"). */
const Insight = require('./insight/index.js')(Net);

/* The part of the page object that makes sense without a page: enough for plug-in files to register a network. */
const InterconnectStudio = {
  version, Net,
  networks() {
    return Net.ORDER.filter(id => id !== 'custom').map(id => {
      const d = Net.REG[id], def = Net.defaults(id);
      return { id, name: d.name, group: d.group, plugin: !!d.plugin, layouts: d.layouts.slice(), params: d.params.map(q => ({ k: q.k, label: q.label, min: q.min, max: q.max, step: q.step, def: def[q.k] })) };
    });
  },
  registerNetwork(def) { return Net.registerNetwork(def); },
  unregisterNetwork(id) { return Net.unregisterNetwork(id); }
};

/* Run a plug-in file (a program: only load files you trust). Returns the ids it added. */
function loadPlugin(fileOrText, isText) {
  const text = isText ? fileOrText : fs.readFileSync(fileOrText, 'utf8');
  const before = Net.ORDER.slice();
  new Function('InterconnectStudio', '"use strict";\n' + text)(InterconnectStudio);
  return Net.ORDER.filter(id => before.indexOf(id) < 0);
}

/* A network from "name" and a {param: value} object; throws a readable error for unknown names and out-of-range values. */
function build(id, params) {
  const d = Net.REG[id];
  if (!d || id === 'custom') throw new Error('Unknown network "' + id + '". Run `isfig list` to see them.');
  params = params || {};
  const known = d.params.map(q => q.k);
  for (const k of Object.keys(params)) if (known.indexOf(k) < 0) throw new Error(d.name + ' has no parameter "' + k + '"' + (known.length ? ' (it has ' + known.join(', ') + ')' : '') + '.');
  const norm = Net.normalize(id, params);
  for (const k of Object.keys(params)) if (norm[k] !== +params[k]) {
    const q = d.params.find(x => x.k === k);
    throw new Error('Parameter ' + k + ' = ' + params[k] + ' is not allowed for ' + d.name + ' (valid: ' + q.min + ' to ' + q.max + (q.step > 1 ? ', steps of ' + q.step : '') + ').');
  }
  return Net.build(id, norm);
}

module.exports = { Net, Insight, InterconnectStudio, loadPlugin, build, version };
