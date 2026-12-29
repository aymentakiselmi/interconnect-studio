#!/usr/bin/env node
'use strict';
/* Builds the Insights features into lib/studio.html.
   The page is one self-contained file, so the sources in lib/insight/ are copied into it:
     analytics.js, live.js, charts.js, dashboard.js  ->  <script id="insight-js"> after the engine
     ui.css, ui.html, ui.js                          ->  styles, the tab, the pane and the page script
   Run it again after changing any of them: earlier copies are replaced, nothing is added twice.
       node tools/embed-insight.js [path/to/studio.html]                                                          */
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const target = path.resolve(process.argv[2] || path.join(root, 'lib', 'studio.html'));
const src = d => fs.readFileSync(path.join(root, 'lib', 'insight', d), 'utf8');
let html = fs.readFileSync(target, 'utf8');

function parts(text) { const out = {}; let name = null; text.split('\n').forEach(l => { const m = /^<!--@(\w+)-->$/.exec(l); if (m) { name = m[1]; out[name] = []; } else if (name) out[name].push(l); }); Object.keys(out).forEach(k => out[k] = out[k].join('\n').replace(/\s+$/, '') + '\n'); return out; }
function strip(re) { html = html.replace(re, ''); }
function once(find, what) { const i = html.indexOf(find); if (i < 0) throw new Error('anchor not found: ' + what); if (html.indexOf(find, i + 1) >= 0) throw new Error('anchor not unique: ' + what); return i; }
function block(name, kind, body) { return kind === 'html' ? '<!-- insight:' + name + ' -->\n' + body + '<!-- /insight:' + name + ' -->\n' : '/* insight:' + name + ' */\n' + body + '\n/* /insight:' + name + ' */\n'; }
function remove(name) {
  strip(new RegExp('[ \\t]*<!-- insight:' + name + ' -->[\\s\\S]*?<!-- /insight:' + name + ' -->\\n?', 'g'));
  strip(new RegExp('/\\* insight:' + name + ' \\*/[\\s\\S]*?/\\* /insight:' + name + ' \\*/\\n?', 'g'));
}
function insertBefore(anchor, name, kind, body, what) { remove(name); const i = once(anchor, what || name); html = html.slice(0, i) + block(name, kind, body) + html.slice(i); }
function insertAfter(anchor, name, kind, body, what) { remove(name); const i = once(anchor, what || name) + anchor.length; html = html.slice(0, i) + block(name, kind, body) + html.slice(i); }
function patch(tag, find, replace) { if (html.indexOf('/*ins:' + tag + '*/') >= 0) return; once(find, tag); html = html.replace(find, () => replace); }

const ui = parts(src('ui.html'));
const code = ['analytics.js', 'live.js', 'charts.js', 'dashboard.js'].map(f => '/* ---- ' + f + ' ---- */\n' + src(f).replace(/^'use strict';\n?/, '')).join('\n');
if (/<\/script/i.test(code) || /<\/script/i.test(src('ui.js'))) throw new Error('a source contains </script>');

/* styles */
insertBefore('</style>', 'css', 'css', src('ui.css'), 'end of the style block');
/* tab button, after Analyze */
{ const a = '<button type="button" role="tab" id="tab-analyze" data-tab="analyze" aria-selected="true" aria-controls="pane-analyze">Analyze</button>\n'; insertAfter(a, 'tab', 'html', ui.tab, 'Analyze tab'); }
/* header of the stage, and the stage itself */
insertBefore('    <div class="bar">\n      <div class="grp">\n        <div class="seg" id="segTool"', 'head', 'html', ui.head, 'stage bar');
insertBefore('    <div class="info" id="info"', 'stage', 'html', ui.stage, 'info panel');
insertBefore('    <div class="pane" id="pane-cycles"', 'pane', 'html', ui.pane, 'Cycles pane');
/* the analysis code, after the engine, and in every worker */
{
  strip(/<script id="insight-js">[\s\S]*?<\/script>\n/);
  const marker = 'return Net;\n});\n\n</script>\n';
  const i = once(marker, 'end of the engine script') + marker.length;
  html = html.slice(0, i) + '<script id="insight-js">\n/* insight:code */\nself.Insight = self.Insight || {};\n' + code + '\n/* /insight:code */\n</script>\n' + html.slice(i);
}
patch('worker', "var src = el.textContent + '\\n;self.postMessage({ready:1});", "var src = el.textContent + '\\n;' + (document.getElementById('insight-js') ? document.getElementById('insight-js').textContent : '') + '\\n;self.postMessage({ready:1});/*ins:worker*/");
/* the page script, inside the main function, before the start */
insertBefore('/* ---------------------------------------------------------------- start */\nbuildLibrary();', 'ui', 'js', src('ui.js'), 'page start');
/* hooks into the page core */
patch('tab', "  if (on) { cmpTable(); if (cmp.items.length) cmpDraw(); }\n}", "  if (on) { cmpTable(); if (cmp.items.length) cmpDraw(); }\n  insTab(t); /*ins:tab*/\n}");
patch('colors', "function computeColors() {\n  colorVals = null; colorKind = '';", "function computeColors() {\n  colorVals = null; colorKind = '';\n  if (S.vheat && S.vheat.vals && S.vheat.vals.length === G.N) { colorVals = S.vheat.vals; colorKind = 'vheat'; return; } /*ins:colors*/");
patch('fill', "    if (v < 0) return st.nodeFill;\n    if (st.gray) return st.fills[v % st.fills.length];", "    if (colorKind === 'vheat') { var qh = S.vheat.max > 0 ? v / S.vheat.max : 0; return v > 0 ? mix(st.seq[0], st.seq[1], 0.12 + 0.88 * qh) : st.nodeFill; } /*ins:fill*/\n    if (v < 0) return st.nodeFill;\n    if (st.gray) return st.fills[v % st.fills.length];");
patch('legend', "  if (S.heat) h += heatLegend();\n", "  if (colorKind === 'vheat') h += '<div>' + legendDot(st.seq[0], st) + legendDot(st.seq[1], st) + esc(S.vheat.title) + ', low to high</div>'; /*ins:legend*/\n  if (S.heat) h += heatLegend();\n");
patch('rebuild', "  S.lab = null; S.heat = null; S.walk = null;", "  S.lab = null; S.heat = null; S.vheat = null; S.walk = null; /*ins:rebuild*/");


/* paper description: "charts" items */
patch('papercharts1', "if (['name', 'defaults', 'figures', 'tables', 'panels'].indexOf(k) < 0) apiErr('Unknown entry “' + k + '” in the paper description. Known: name, defaults, figures, tables, panels.');",
  "if (['name', 'defaults', 'figures', 'tables', 'panels', 'charts'].indexOf(k) < 0) apiErr('Unknown entry “' + k + '” in the paper description. Known: name, defaults, figures, tables, panels, charts.'); /*ins:papercharts1*/");
patch('papercharts2', "  (paper.tables || []).forEach(function (f, i) { jobs.push({ kind: 'table', spec: f, label: f.name || 'table ' + (i + 1) }); });\n",
  "  (paper.tables || []).forEach(function (f, i) { jobs.push({ kind: 'table', spec: f, label: f.name || 'table ' + (i + 1) }); });\n  (paper.charts || []).forEach(function (f, i) { jobs.push({ kind: 'charts', spec: f, label: f.name || 'charts ' + (i + 1) }); }); /*ins:papercharts2*/\n");
patch('papercharts3', "fm = sp.formats || (job.kind === 'table' ? ['tex', 'csv'] : ['pdf']);", "fm = sp.formats || (job.kind === 'table' ? ['tex', 'csv'] : job.kind === 'charts' ? ['svg', 'csv'] : ['pdf']); /*ins:papercharts3*/");
patch('papercharts4', "      if (job.kind === 'figure') {\n        var spec = apiMerge(dflt, sp);",
  "      if (job.kind === 'charts') { /*ins:papercharts4*/\n        var cs = apiMerge(dflt, sp), co = {}; ['view', 'only', 'element', 'trials', 'sources'].forEach(function (key) { if (cs[key] != null) co[key] = cs[key]; delete cs[key]; }); delete cs.name; delete cs.formats; delete cs.title;\n        return apiSet(cs).then(function (sum) { return apiCharts(stem, fm, co).then(function (r) { r.files.forEach(add); say(job.label + ': ' + (sum.network === 'custom' ? 'own graph' : sum.name + ' ' + JSON.stringify(sum.params)) + ', ' + r.count + ' charts -> ' + r.files.length + ' files' + (r.skipped.length ? ' (not applicable here: ' + r.skipped.join(', ') + ')' : '')); }); });\n      }\n      if (job.kind === 'figure') {\n        var spec = apiMerge(dflt, sp);");

patch('apiversion', "var API_VERSION = '1.0';", "var API_VERSION = '1.1'; /*ins:apiversion*/");

fs.writeFileSync(target, html);
console.log('Insights embedded in ' + path.relative(process.cwd(), target) + ' (' + Math.round(html.length / 1024) + ' KB)');
