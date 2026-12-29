/* ================================================================ features: Insights (describe, explain, critical, live)
   Charts that follow the network on screen, its faults and the figure style. The analysis runs in a worker (job ins.analyse);
   the two live monitors run on the page in short time slices and shade the figure while they run. */
var Insight = window.Insight;
var INS = {
  view: 'describe', show: 'charts', res: {}, seq: 0, runSig: '', busy: false, timer: 0, element: 'vertex', detail: 0, trials: 24, shade: 'none', shadeData: null,
  charts: [], zoomFrom: null,
  live: { mon: 'traffic',
    tr: { sim: null, watch: null, run: false, raf: 0, last: 0, lastT: 0, pts: [], log: [], util: null, sig: '', state: 'ok', drawAt: 0, heatAt: 0, maxLoad: 1, bound: 1, cps: 16000 },
    fl: { A: null, run: false, timer: 0, pts: [], log: [], f0: null, sig: '', done: false, drawAt: 0 } }
};
var INS_VIEWS = { describe: 'What the network is like.', explain: 'Why the numbers are what they are, against the best any network could do.', critical: 'Where the network is fragile: single points of failure, the busiest elements and how it degrades.', live: 'Two live monitors: traffic load against the saturation point, and failures as they happen.' };
var INS_TITLES = { describe: 'Describe', explain: 'Explain', critical: 'Critical', live: 'Live' };
var INS_W = 460, INS_FS = 12;
var INS_ICON = { ok: '✓', warn: '▲', crit: '✖', info: '•' };
var INS_TONE_WORD = { ok: 'Good: ', warn: 'Warning: ', crit: 'Critical: ', info: '' };

function insSig() {
  var h = 0, i, e; for (i = 0; i < G.E; i++) { e = G.edges[i]; h = (h * 31 + e[0] * 7 + e[1] * 3 + 1) | 0; }
  return G.N + ':' + G.E + ':' + h + '|' + faultSig();
}
function insVL(v) { return G && G.labels && G.labels[v] != null ? G.labels[v] : String(v); }
function insTheme() { return S.style; }
function insFont() { return FIGFONT; }
function insHasWorkerNet() { var d = Net.REG[S.topo]; return !!d && S.topo !== 'custom' && d.group !== Net.PLUGIN_GROUP; }
function insFixed(v, n) { return v == null || v !== v ? '–' : (+v).toFixed(n); }

/* ---------------------------------------------------------------- tab and layout */
function insTab(t) {
  var st = document.querySelector('.stage'), on = t === 'insights', live = on && INS.view === 'live', charts = on && !live && INS.show === 'charts';
  st.classList.toggle('ins', on); st.classList.toggle('ins-live', live);
  $('#insHead').hidden = !on;
  $('#insStage').hidden = !(live || charts);
  if (on) { $('#sheet').hidden = charts; $('#info').hidden = charts || live; document.querySelector('.stage .bar').hidden = charts; }
  if (!on) { insPause(); insClearLiveHeat(); return; }
  insSync(); insEnsure();
}
function insClearLiveHeat() { if (S.heat && S.heat.kind === 'ins-live') { S.heat = null; refresh(); } }
function insSync() {
  $$('#segIns button').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-v') === INS.view ? 'true' : 'false'); });
  $$('#segInsShow button').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-v') === INS.show ? 'true' : 'false'); });
  $$('#segInsMon button').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-v') === INS.live.mon ? 'true' : 'false'); });
  $$('#pane-insights [data-v]').forEach(function (el) {
    if (el.parentNode && el.parentNode.id === 'segIns' || el.parentNode.id === 'segInsMon' || el.parentNode.id === 'segInsShow') return;
    var vs = el.getAttribute('data-v').split(' '), on = vs.indexOf(INS.view) >= 0, m = el.getAttribute('data-m');
    if (m) on = on && m === INS.live.mon;
    el.hidden = !on;
  });
  $('#insIntro').textContent = INS_VIEWS[INS.view];
  $('#insTitle').textContent = INS_TITLES[INS.view];
  $('#segInsShow').hidden = INS.view === 'live';
  $('#insMonNote').textContent = INS.live.mon === 'traffic' ? 'Packets are injected at the chosen load while you watch latency, throughput and queues; an alert fires when the network saturates.' : 'An adversary removes vertices or links one at a time while you watch the network fall apart; alerts fire at each threshold.';
  var live = INS.view === 'live', charts = !live && INS.show === 'charts';
  $('#insStatic').hidden = live; $('#insLive').hidden = !live;
  if (S.tab === 'insights') {
    $('#insStage').hidden = !(live || charts);
    $('#sheet').hidden = charts; $('#info').hidden = charts || live; document.querySelector('.stage .bar').hidden = charts;
    var st = document.querySelector('.stage'); st.classList.toggle('ins-live', live);
  }
  $('#insStat').textContent = '';
}
function insSetView(v) {
  if (v === INS.view) return;
  insPause(); insClearLiveHeat(); INS.view = v; insSync(); insEnsure(); if (v === 'live') insLiveDraw(true);
}
function insEnsure() {
  if (!G) return;
  if (INS.view === 'live') { insLiveDraw(true); return; }
  var r = INS.res[INS.view];
  if (r && r.sig === insSig() && r.element === INS.element && r.detail === INS.detail && r.trials === INS.trials) { if (!INS.busy) insDraw(); return; }
  insRun();
}

/* ---------------------------------------------------------------- analysis (worker) */
function insRun() {
  if (!G || INS.view === 'live') return;
  var view = INS.view, sig = insSig(), seq = ++INS.seq, fo = faultOpts(), el = INS.element, det = INS.detail, trials = INS.trials;
  cancelJobs('ins'); INS.busy = true; INS.runSig = sig; insBusyUI(true, 'Working…');
  var opts = { bv: fo.bv, be: fo.be, id: insHasWorkerNet() ? S.topo : null, params: S.params, views: [view], element: el, sources: det || 0, trials: trials, noScaling: !insHasWorkerNet() };
  runJob('ins', 'ins.analyse', { spec: Net.toSpec(G), opts: opts }, function (p) {
    if (seq === INS.seq && p && p.total) insBusyUI(true, 'Failing ' + (p.strategy || '') + ' … ' + Math.round(100 * p.done / p.total) + '%');
  }).then(function (ctx) {
    if (seq !== INS.seq) return;
    INS.busy = false; insBusyUI(false);
    if (insSig() !== sig) { insEnsure(); return; }
    INS.res[view] = { sig: sig, ctx: ctx, element: el, detail: det, trials: trials };
    if (S.tab === 'insights' && INS.view === view) insDraw();
  }, function (err) {
    if (isCancel(err)) return;
    if (seq !== INS.seq) return;
    INS.busy = false; insBusyUI(false); setNote('#insMsg', 'The analysis could not finish: ' + ((err && err.message) || err), 'err');
  });
}
function insBusyUI(on, text) {
  $('#insBusy').hidden = !on; if (text) $('#insBusyText').textContent = text;
  $('#btnInsStop').hidden = !on; $('#btnInsRun').disabled = !!on;
  if (on) { $('#insTiles').innerHTML = ''; $('#insNotes').innerHTML = ''; $('#insGrid').innerHTML = ''; $('#insReading').innerHTML = ''; }
}

/* ---------------------------------------------------------------- drawing the static views */
function insTilesHTML(tiles) {
  return tiles.map(function (t) {
    var tone = t.tone || 'none', ic = INS_ICON[tone] || '';
    return '<div class="tile ' + (t.tone ? 'tone-' + t.tone : '') + '"><div class="tl">' + esc(t.label) + '</div><div class="tv">' + (ic ? '<span class="ti" aria-hidden="true">' + ic + '</span>' : '') + '<span>' + esc(t.value) + '</span>' + (t.tone ? '<span class="sr"> (' + esc(INS_TONE_WORD[t.tone].replace(': ', '')) + ')</span>' : '') + '</div><div class="ts" title="' + esc(t.sub || '') + '">' + esc(t.sub || '') + '</div></div>';
  }).join('');
}
function insReadHTML(lines) {
  return lines.map(function (l) { return '<li class="tone-' + esc(l.tone) + '"><span class="ti" aria-hidden="true">' + (INS_ICON[l.tone] || '•') + '</span><span><span class="sr">' + esc(INS_TONE_WORD[l.tone] || '') + '</span>' + esc(l.text) + '</span></li>'; }).join('');
}
function insTableHTML(t) {
  if (!t || !t.rows) return '';
  var cell = function (v) { return typeof v === 'number' ? (Math.abs(v - Math.round(v)) < 1e-9 ? String(Math.round(v)) : String(+v.toPrecision(4))) : esc(v == null ? '' : v); };
  return '<table><thead><tr>' + t.head.map(function (h) { return '<th scope="col">' + esc(h) + '</th>'; }).join('') + '</tr></thead><tbody>' + t.rows.slice(0, 400).map(function (r) { return '<tr>' + r.map(function (v, i) { return (i ? '<td>' : '<th scope="row">') + cell(v) + (i ? '</td>' : '</th>'); }).join('') + '</tr>'; }).join('') + '</tbody></table>';
}
function insCardHTML(ch, i, o) {
  o = o || {};
  if (ch.message) return '<figure class="inschart msg" data-i="' + i + '"><div class="insch-h"><h3>' + esc(ch.title) + '</h3></div><p class="note">' + esc(ch.message) + '</p></figure>';
  return '<figure class="inschart" data-i="' + i + '"><div class="insch-h"><h3>' + esc(ch.title) + '</h3><div class="insch-btns">' +
    (o.live ? '' : '<button type="button" data-act="zoom" title="Enlarge" aria-label="Enlarge ' + esc(ch.title) + '">Enlarge</button>') +
    '<button type="button" data-act="svg" aria-label="Save ' + esc(ch.title) + ' as SVG">SVG</button><button type="button" data-act="png" aria-label="Save ' + esc(ch.title) + ' as PNG">PNG</button><button type="button" data-act="pdf" aria-label="Save ' + esc(ch.title) + ' as PDF">PDF</button><button type="button" data-act="csv" aria-label="Save the numbers of ' + esc(ch.title) + ' as CSV">CSV</button></div></div>' +
    '<div class="insch-svg" data-svg="' + i + '">' + ch.svg + '</div>' + (ch.caption ? '<figcaption>' + esc(ch.caption) + '</figcaption>' : '') +
    (o.live ? '' : '<details><summary>Table of the numbers</summary><div class="scroll">' + insTableHTML(ch.table) + '</div></details>') + '</figure>';
}
function insDraw() {
  var r = INS.res[INS.view]; if (!r || r.sig !== insSig()) return;
  var D = Insight.dashboard, view = INS.view, ctx = r.ctx, charts;
  try { charts = D.build(D.VIEWS[view], ctx, insTheme(), { font: insFont(), w: INS_W, fs: INS_FS }); }
  catch (e) { setNote('#insMsg', 'The charts could not be drawn: ' + e.message, 'err'); return; }
  INS.charts = charts; INS.styleKey = S.style + '|' + S.font;
  var tiles = D.kpis(ctx, view) || [], read = D.narrate(ctx, { label: insVL }).filter(function (l) { return l.view === view; });
  $('#insTiles').innerHTML = insTilesHTML(tiles);
  $('#insReading').innerHTML = insReadHTML(read); $('#insReading').hidden = !read.length;
  $('#insNotes').innerHTML = charts.map(function (c, i) { return c.message ? insCardHTML(c, i) : ''; }).join('');
  $('#insGrid').innerHTML = charts.map(function (c, i) { return c.message ? '' : insCardHTML(c, i); }).join('');
  var d = ctx.desc, parts = ['computed in ' + secs(ctx.ms || 0)];
  if (d.sampled) parts.push('distances from ' + d.sources + ' sampled sources');
  if (ctx.faults && (ctx.faults.v || ctx.faults.e)) parts.push(ctx.faults.v + ' faulty vertices, ' + ctx.faults.e + ' faulty links included');
  $('#insStat').textContent = parts.join(' · ');
  setNote('#insMsg', d.sampled ? 'Large network: distances and loads are estimated from a sample of sources, so the numbers are close but not exact.' : 'Exact: every pair of vertices was used.');
}

/* ---------------------------------------------------------------- hover (crosshair and values) on line charts */
function insHover(e) {
  var host = e.target.closest && e.target.closest('.insch-svg'); insUnhover();
  if (!host) return;
  var i = +host.getAttribute('data-svg'), arr = host.getAttribute('data-live') ? INS.liveCharts : INS.charts, ch = arr && arr[i], svg = host.querySelector('svg');
  if (!ch || !ch.meta || !ch.meta.xs || !ch.meta.xs.length || !svg || !svg.getScreenCTM) return;
  var m = ch.meta, pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
  var u = pt.matrixTransform(svg.getScreenCTM().inverse());
  if (u.x < m.x0 - 6 || u.x > m.x1 + 6 || u.y < m.y0 - 6 || u.y > m.y1 + 6) return;
  var best = m.xs[0], bd = Infinity; m.xs.forEach(function (h) { var d = Math.abs(h.px - u.x); if (d < bd) { bd = d; best = h; } });
  var ns = 'http://www.w3.org/2000/svg', g = document.createElementNS(ns, 'g'); g.setAttribute('class', 'xh'); g.setAttribute('pointer-events', 'none');
  var ln = document.createElementNS(ns, 'line'); ln.setAttribute('x1', best.px); ln.setAttribute('x2', best.px); ln.setAttribute('y1', m.y0); ln.setAttribute('y2', m.y1);
  ln.setAttribute('stroke', '#888'); ln.setAttribute('stroke-width', '1'); ln.setAttribute('stroke-dasharray', '3 3'); g.appendChild(ln);
  best.rows.forEach(function (r) { var c = document.createElementNS(ns, 'circle'); c.setAttribute('cx', best.px); c.setAttribute('cy', r.py); c.setAttribute('r', 4.5); c.setAttribute('fill', r.color); c.setAttribute('stroke', '#fff'); c.setAttribute('stroke-width', '2'); g.appendChild(c); });
  svg.appendChild(g);
  var tip = document.createElement('div'); tip.className = 'instip'; tip.setAttribute('role', 'tooltip');
  var xf = m.xfmt || String, yf = m.yfmt || String;
  tip.innerHTML = '<b>' + esc(m.xname) + ' ' + esc(xf(best.x)) + '</b>' + best.rows.map(function (r) { return '<br><i style="border-color:' + r.color + ';' + (r.dash ? 'border-top-style:dashed;' : '') + '"></i>' + esc(r.name) + ': ' + esc(yf(r.value)); }).join('');
  host.appendChild(tip);
  var hb = host.getBoundingClientRect(), tx = e.clientX - hb.left + 12, ty = e.clientY - hb.top + 10;
  tip.style.left = Math.max(0, Math.min(tx, hb.width - tip.offsetWidth - 4)) + 'px'; tip.style.top = Math.max(0, Math.min(ty, hb.height - tip.offsetHeight - 4)) + 'px';
}
function insUnhover() { $$('.xh').forEach(function (n) { n.remove(); }); $$('.instip').forEach(function (n) { n.remove(); }); }

/* ---------------------------------------------------------------- exports of one chart or of all */
function insChartFile(ch, ext) { return baseName() + '-' + (ch.id || 'chart') + '.' + ext; }
function insSVGText(ch) { return '<?xml version="1.0" encoding="UTF-8"?>\n' + ch.svg; }
function insPNGBlob(ch, scale) {
  return new Promise(function (res, rej) {
    var w = Math.round(ch.w * (scale || 3)), h = Math.round(ch.h * (scale || 3));
    var txt = ch.svg.replace('<svg ', '<svg width="' + w + '" height="' + h + '" '), url = URL.createObjectURL(new Blob([txt], { type: 'image/svg+xml;charset=utf-8' })), img = new Image();
    img.onload = function () {
      var cv = document.createElement('canvas'); cv.width = w; cv.height = h; var cx = cv.getContext('2d');
      cx.drawImage(img, 0, 0, w, h); URL.revokeObjectURL(url);
      cv.toBlob(function (b) { if (b) res(b); else rej(new Error('PNG export failed.')); }, 'image/png');
    };
    img.onerror = function () { URL.revokeObjectURL(url); rej(new Error('PNG export failed.')); };
    img.src = url;
  });
}
/* the chart at print size (the cards on the page are drawn smaller) */
function insExportVersion(ch) {
  if (!ch || ch.message) return ch;
  try {
    if (ch.spec) { var r = Insight.charts.render(ch.spec, Insight.charts.theme(insTheme(), { font: insFont() }), {}); return { id: ch.id, title: ch.title, caption: ch.caption, svg: r.svg, csv: r.csv, table: r.table, meta: r.meta, w: r.w, h: r.h }; }
    var rs = INS.res[INS.view]; if (rs) { var b = Insight.dashboard.build([ch.id], rs.ctx, insTheme(), { font: insFont() })[0]; if (b && !b.message) return b; }
  } catch (e) {}
  return ch;
}
function insExport(arr, i, act) {
  var ch = insExportVersion(arr && arr[i]); if (!ch || ch.message) return;
  if (act === 'svg') save(insChartFile(ch, 'svg'), insSVGText(ch));
  else if (act === 'csv') save(insChartFile(ch, 'csv'), ch.csv);
  else if (act === 'png') insPNGBlob(ch, 3).then(function (b) { save(insChartFile(ch, 'png'), b); }, function (e) { toast(e.message); });
  else if (act === 'pdf') buildPDF(insSVGText(ch), ch.title).then(function (b) { save(insChartFile(ch, 'pdf'), b); }, function (e) { toast('PDF export failed: ' + ((e && e.message) || e)); });
}
function insZip(withPdf) {
  var charts = INS.charts.filter(function (c) { return !c.message; }).map(insExportVersion);
  if (!charts.length) { toast('Nothing to export yet.'); return; }
  var files = [], chain = Promise.resolve();
  charts.forEach(function (c) {
    files.push({ name: insChartFile(c, 'svg'), data: utf8(insSVGText(c)) }, { name: insChartFile(c, 'csv'), data: utf8(c.csv) });
    if (withPdf) chain = chain.then(function () { return buildPDF(insSVGText(c), c.title).then(blobBytes).then(function (u8) { files.push({ name: insChartFile(c, 'pdf'), data: u8 }); }); });
  });
  chain.then(function () {
    var r = INS.res[INS.view], txt = 'Interconnect Studio, ' + INS_TITLES[INS.view] + ' charts\n' + new Date().toISOString().slice(0, 10) + '\nNetwork: ' + baseName() + '\nStyle: ' + S.style + '\n\n' + charts.map(function (c) { return c.id + ': ' + c.title; }).join('\n') + '\n';
    files.push({ name: 'README.txt', data: utf8(txt) });
    save(baseName() + '-' + INS.view + '-charts.zip', zipStore(files));
  }, function (e) { toast('Export failed: ' + ((e && e.message) || e)); });
}
function insZoomOpen(i) {
  var ch = INS.charts[i]; if (!ch || ch.message) return;
  var rs = INS.res[INS.view]; try { if (rs) { var big = Insight.dashboard.build([ch.id], rs.ctx, insTheme(), { font: insFont(), w: 760, fs: 12 })[0]; if (big && !big.message) ch = big; } } catch (e) {}
  INS.zoomFrom = document.activeElement; $('#insZoomT').textContent = ch.title;
  $('#insZoomB').innerHTML = ch.svg + (ch.caption ? '<p class="note">' + esc(ch.caption) + '</p>' : '') + '<details><summary>Table of the numbers</summary><div class="scroll" style="overflow:auto;max-height:240px">' + insTableHTML(ch.table) + '</div></details>';
  $('#insZoom').hidden = false; $('#btnInsZoomX').focus();
}
function insZoomClose() { $('#insZoom').hidden = true; $('#insZoomB').innerHTML = ''; if (INS.zoomFrom && INS.zoomFrom.focus) { try { INS.zoomFrom.focus(); } catch (e) {} } INS.zoomFrom = null; }

/* ---------------------------------------------------------------- shading the figure */
function insMaxOf(a) { var m = 0, i; for (i = 0; i < a.length; i++) if (a[i] > m) m = a[i]; return m; }
function insShadeApply() {
  var kind = INS.shade, fo = faultOpts();
  if (S.heat && S.heat.kind === 'ins') S.heat = null; S.vheat = null;
  var note = $('#insShadeNote');
  if (kind === 'none') { note.textContent = 'Uniform traffic over shortest paths, as in the charts. Switch to Figure above the charts to see it.'; refresh(); return; }
  var work = function () {
    try {
      if (kind === 'vload' || kind === 'lload') {
        var key = insSig(), dd = INS.shadeData && INS.shadeData.sig === key ? INS.shadeData.d : null;
        if (!dd) { dd = Insight.describe(G, { bv: fo.bv, be: fo.be }); INS.shadeData = { sig: key, d: dd }; }
        if (kind === 'vload') {
          var mv = insMaxOf(dd.vertex), v2 = Array.prototype.slice.call(dd.vertex); v2.max = mv;
          S.vheat = { vals: v2, max: mv, title: 'share of shortest paths through the vertex' };
          note.textContent = dd.vertexLoad.uniform ? 'Every vertex carries the same traffic, so all are shaded alike.' : 'Darker vertices carry more of the shortest paths. Largest share: ' + (mv * 100).toFixed(1) + '%.';
        } else {
          var ml = insMaxOf(dd.edge);
          S.heat = { vals: dd.edge, max: ml, title: 'flits per link under uniform traffic (one flit per vertex)', kind: 'ins' };
          note.textContent = dd.linkLoad.uniform ? 'Every link carries the same traffic, so all are shaded alike.' : 'Darker, thicker links carry more traffic. Busiest link: ' + fmtHeat(ml) + ' (' + dd.linkLoad.ratio.toFixed(2) + ' times the mean).';
        }
      } else if (kind === 'cut') {
        var art = Insight.articulation(G, fo.bv, fo.be), vv = new Array(G.N).fill(0), ee = new Array(G.E).fill(0);
        art.cutVertices.forEach(function (v) { vv[v] = 1; }); art.bridges.forEach(function (b) { ee[typeof b === 'number' ? b : b.e] = 1; });
        vv.max = 1; S.vheat = art.cutVertices.length ? { vals: vv, max: 1, title: 'cut vertex (its removal disconnects the network)' } : null;
        S.heat = art.bridges.length ? { vals: ee, max: 1, title: 'bridge (its removal disconnects the network)', kind: 'ins' } : null;
        note.textContent = (art.cutVertices.length || art.bridges.length) ? plural(art.cutVertices.length, 'cut vertex', 'cut vertices') + ' and ' + plural(art.bridges.length, 'bridge') + ' are shaded.' : 'There is no cut vertex and no bridge: nothing to shade.';
      }
    } catch (e) { note.textContent = 'Could not shade the figure: ' + e.message; }
    refresh();
  };
  work();
}

/* ---------------------------------------------------------------- live: shared bits */
function insPauseTr() { var T = INS.live.tr; if (T.run) { T.run = false; cancelAnimationFrame(T.raf); $('#btnTrGo').textContent = 'Resume'; } }
function insPauseFl() { var F = INS.live.fl; if (F.run) { F.run = false; clearTimeout(F.timer); $('#btnFlGo').textContent = 'Resume'; } }
function insPause() { insPauseTr(); insPauseFl(); }
function insPill(tone, text) {
  var p = $('#insPill'); p.className = 'pill tone-' + tone; $('#insPillIcon').textContent = INS_ICON[tone] || '●'; $('#insPillText').textContent = text;
}
function insLogHTML(log) {
  if (!log.length) return '<li class="empty">No alerts yet.</li>';
  return log.map(function (l) {
    var tone = l.level === 'critical' ? 'crit' : l.level === 'warning' ? 'warn' : 'info';
    return '<li class="tone-' + tone + '"><span class="ti" aria-hidden="true">' + INS_ICON[tone] + '</span><span class="when">' + esc(l.when) + '</span><span><b>' + (tone === 'crit' ? 'Critical. ' : tone === 'warn' ? 'Warning. ' : '') + '</b>' + esc(l.text) + '</span></li>';
  }).join('');
}
function insLineCharts(specs) {
  var th = Insight.charts.theme(insTheme(), { font: insFont() }), out = [];
  specs.forEach(function (s) { var r = Insight.charts.render(s, th, { w: INS_W, fs: INS_FS }); out.push({ id: s.id, spec: s, title: s.title, caption: s.caption, svg: r.svg, csv: r.csv, table: r.table, meta: r.meta, w: r.w, h: r.h }); });
  return out;
}
function insLiveGridHTML(charts) {
  INS.liveCharts = charts;
  return charts.map(function (c, i) { return insCardHTML(c, i, { live: true }).replace('data-svg="' + i + '"', 'data-svg="' + i + '" data-live="1"'); }).join('');
}
function insLiveDraw(force) {
  if (INS.view !== 'live') return;
  if (INS.live.mon === 'traffic') trDraw(force); else flDraw(force);
}

/* ---------------------------------------------------------------- live traffic */
var TR_WIN = 400, TR_KEEP = 160;
function trInit() {
  var T = INS.live.tr, fo = faultOpts(), pat = $('#selInsPat').value || 'uniform', len = Math.max(1, Math.min(64, +$('#inInsLen').value || 4));
  if (G.N > Insight.LIVE_MAX) { setNote('#insTrMsg', 'The live simulator handles up to ' + Insight.LIVE_MAX + ' vertices; this network has ' + G.N + '.', 'err'); return false; }
  var maxLoad;
  try { T.sim = Insight.liveSim(G, { bv: fo.bv, be: fo.be, load: 0, length: len, pattern: pat, seed: 7 }); }
  catch (e) { T.sim = null; setNote('#insTrMsg', e.message, 'err'); return false; }
  var bound = isFinite(T.sim.bound) && T.sim.bound > 0 ? T.sim.bound : 1;
  T.bound = bound; T.maxLoad = Math.max(0.2, Math.ceil(bound * 1.5 * 100) / 100);
  var rg = $('#rgInsLoad'); if (!T.loadSet) { rg.value = String(Math.round(100 * bound * 0.5 / T.maxLoad)); T.loadSet = true; }
  T.sim.setLoad(+rg.value / 100 * T.maxLoad); $('#ouInsLoad').textContent = (+rg.value / 100 * T.maxLoad).toFixed(2);
  T.watch = Insight.watchTraffic(T.sim); T.pts = []; T.log = []; T.util = null; T.lastT = 0; T.state = 'ok'; T.sig = insSig(); T.drawAt = 0; T.heatAt = 0;
  T.pattern = pat;
  return true;
}
function trLoadFromSlider() { var T = INS.live.tr, v = +$('#rgInsLoad').value / 100 * T.maxLoad; $('#ouInsLoad').textContent = v.toFixed(2); if (T.sim) T.sim.setLoad(v); }
function trSample() {
  var T = INS.live.tr, s = T.sim.sample(), ev = T.watch(s);
  T.util = s.util; T.pts.push({ t: s.t, offered: s.offered, accepted: s.accepted, latency: s.latency, inflight: s.inflight, queueMax: s.queueMax, utilMax: s.utilMax, utilMean: s.utilMean, hot: s.hotLink });
  if (T.pts.length > TR_KEEP) T.pts.shift();
  ev.forEach(function (e) {
    T.log.unshift({ level: e.level, when: 'cycle ' + e.t, text: e.text });
    if (e.code === 'saturated') T.state = 'crit'; else if (e.code === 'recovered') T.state = 'ok'; else if (e.code === 'latency' && T.state === 'ok') T.state = 'warn';
    if (e.level === 'critical') toast('Critical load reached.');
  });
  T.last = s; return s;
}
function trFrame(ts) {
  var T = INS.live.tr; if (!T.run) return;
  var dt = Math.min(60, T.stamp ? ts - T.stamp : 16); T.stamp = ts;
  var budget = Math.max(1, Math.round(T.cps * dt / 1000)); T.sim.run(11, budget);
  if (T.sim.t - T.lastT >= TR_WIN) { T.lastT = T.sim.t; trSample(); trDraw(false); }
  T.raf = requestAnimationFrame(trFrame);
}
function trGo() {
  var T = INS.live.tr;
  if (T.run) { insPauseTr(); trDraw(true); return; }
  if (!T.sim || T.sig !== insSig()) { if (!trInit()) return; }
  T.cps = +$('#selInsSpeed').value || 16000; T.run = true; T.stamp = 0; $('#btnTrGo').textContent = 'Pause'; setNote('#insTrMsg', 'Running. Move the load slider to change the traffic while it runs.');
  T.raf = requestAnimationFrame(trFrame);
}
function trStep() {
  var T = INS.live.tr; insPauseTr();
  if (!T.sim || T.sig !== insSig()) { if (!trInit()) return; }
  T.sim.step(TR_WIN); T.lastT = T.sim.t; trSample(); trDraw(true);
}
function trReset() { var T = INS.live.tr; insPauseTr(); T.sim = null; T.pts = []; T.log = []; T.util = null; T.last = null; T.state = 'ok'; $('#btnTrGo').textContent = 'Start'; if (S.heat && S.heat.kind === 'ins-live') { S.heat = null; refresh(); } setNote('#insTrMsg', 'Change the load while it runs. The line on the throughput chart is the limit set by the busiest link; past it the network saturates.'); trDraw(true); }
function trInvalidate(why) { var T = INS.live.tr; if (!T.sim) return; insPauseTr(); T.sim = null; $('#btnTrGo').textContent = 'Start'; setNote('#insTrMsg', why + ' Press Start to simulate the network as it is now.'); }
function trDraw(force) {
  var T = INS.live.tr, now = Date.now(); if (!force && now - T.drawAt < 220) return; T.drawAt = now;
  var pts = T.pts, sim = T.sim, bound = T.bound || 1, idle = sim ? sim.zeroLoad : 0;
  var line = function (key, f) { return pts.map(function (p) { return [p.t, f ? f(p[key]) : p[key]]; }).filter(function (q) { return q[1] != null; }); };
  var xs = { xlabel: 'cycle', xfmt: Insight.charts.tick };
  var specs = [
    { id: 'live-throughput', type: 'lines', title: 'Accepted against offered load', caption: 'Flits per vertex per cycle. When the accepted line falls under the offered line the network is saturated.', xlabel: xs.xlabel, ylabel: 'flits / vertex / cycle', xfmt: xs.xfmt, ymin: 0, ymax: Math.max(T.maxLoad, bound) * 1.1, empty: 'Press Start to begin.',
      series: [{ name: 'Accepted', pts: line('accepted') }, { name: 'Offered', pts: line('offered') }], refs: isFinite(bound) ? [{ y: bound, label: 'link bound ' + bound.toFixed(2), level: 'critical' }] : [] },
    { id: 'live-latency', type: 'lines', title: 'Packet latency', caption: 'Cycles from creation to delivery, over the last window.', xlabel: xs.xlabel, ylabel: 'cycles', xfmt: xs.xfmt, ymin: 0, empty: 'Press Start to begin.',
      series: [{ name: 'Mean latency', pts: line('latency') }], refs: idle ? [{ y: idle, label: 'idle ' + idle.toFixed(1), level: 'ref' }, { y: idle * 3, label: '3× idle', level: 'warning' }] : [] },
    { id: 'live-backlog', type: 'lines', title: 'Packets in flight', caption: 'Packets created but not yet delivered. A steady climb means queues keep growing.', xlabel: xs.xlabel, ylabel: 'packets', xfmt: xs.xfmt, ymin: 0, empty: 'Press Start to begin.',
      series: [{ name: 'In flight', pts: line('inflight'), area: true }], refs: [] },
    { id: 'live-util', type: 'lines', title: 'Link utilisation', caption: 'Share of the time links are busy; at 100% a link is the bottleneck.', xlabel: xs.xlabel, ylabel: 'busy share', xfmt: xs.xfmt, yfmt: Insight.charts.pctTick, ymin: 0, ymax: 1.05, empty: 'Press Start to begin.',
      series: [{ name: 'Busiest link', pts: line('utilMax') }, { name: 'Mean of links', pts: line('utilMean') }], refs: [{ y: 1, label: 'full', level: 'critical' }] }
  ];
  var charts; try { charts = insLineCharts(specs); } catch (e) { return; }
  $('#insLiveGrid').innerHTML = insLiveGridHTML(charts);
  var s = T.last, tiles = [];
  if (s) {
    var accOk = s.accepted >= 0.88 * s.offered || s.offered < 0.02;
    tiles.push({ label: 'Offered', value: s.offered.toFixed(3), sub: 'flits / vertex / cycle' });
    tiles.push({ label: 'Accepted', value: s.accepted.toFixed(3), sub: accOk ? 'follows the offer' : 'below the offer', tone: accOk ? 'ok' : 'crit' });
    tiles.push({ label: 'Latency', value: s.latency == null ? '–' : s.latency.toFixed(1), sub: idle ? 'idle ' + idle.toFixed(1) + ' cycles' : 'cycles', tone: s.latency != null && idle && s.latency > 3 * idle ? 'warn' : null });
    tiles.push({ label: 'In flight', value: String(s.inflight), sub: 'packets' });
    tiles.push({ label: 'Busiest link', value: Math.round(s.utilMax * 100) + '%', sub: 'link ' + (s.hotLink >= 0 ? insVL(G.edges[s.hotLink][0]) + '–' + insVL(G.edges[s.hotLink][1]) : '–'), tone: s.utilMax > 0.97 ? 'crit' : s.utilMax > 0.8 ? 'warn' : null });
    tiles.push({ label: 'Load / bound', value: Math.round(100 * s.offered / bound) + '%', sub: 'of the link bound ' + bound.toFixed(2), tone: s.offered > bound ? 'crit' : s.offered > 0.85 * bound ? 'warn' : 'ok' });
  }
  $('#insLiveTiles').innerHTML = insTilesHTML(tiles);
  $('#insLog').innerHTML = insLogHTML(T.log);
  var word = T.state === 'crit' ? 'Saturated' : T.state === 'warn' ? 'Close to the limit' : (T.sim ? 'Stable' : 'Ready');
  insPill(T.sim ? T.state : 'ok', word);
  $('#insLiveNote').textContent = T.sim ? 'cycle ' + T.sim.t + ' · ' + (PATLAB[T.pattern] || T.pattern) : '';
  if (T.util && now - T.heatAt > (isLarge() ? 900 : 300)) {
    T.heatAt = now; S.heat = { vals: T.util, max: 1, title: 'link utilisation (share of the time busy)', kind: 'ins-live' }; refresh();
  }
}

/* ---------------------------------------------------------------- live failures */
function flInit() {
  var F = INS.live.fl, el = $('#selInsFlEl').value, strat = $('#selInsFlSt').value, kap = null;
  if (G.N < 4) { setNote('#insFlMsg', 'The network is too small.', 'err'); return false; }
  var c = S.exact && S.exact.conn; if (c) kap = el === 'link' ? (c.lambdaExact ? c.lambda : null) : (c.kappaExact ? c.kappa : null);
  F.f0 = { bv: S.bv.slice(), be: S.be.slice() };
  try { F.A = Insight.liveAttack(G, { element: el, strategy: strat, bv: S.bv, be: S.be, kappa: kap, seed: 17 }); } catch (e) { F.A = null; setNote('#insFlMsg', e.message, 'err'); return false; }
  F.pts = [{ k: 0, st: F.A.base }]; F.log = []; F.done = false; F.sig = insSig(); F.element = el; F.strategy = strat; F.drawAt = 0;
  return true;
}
function flStep() {
  var F = INS.live.fl; if (!F.A) return false;
  var r = F.A.step();
  if (!r) { F.done = true; insPauseFl(); $('#btnFlGo').textContent = 'Start'; setNote('#insFlMsg', 'Finished: no further failures can be applied.'); flDraw(true); return false; }
  S.bv = F.A.bv.slice(); S.be = F.A.be.slice(); F.sig = insSig();
  F.pts.push({ k: r.k, st: r.stats });
  r.events.forEach(function (e) { F.log.unshift({ level: e.level, when: r.k + ' ' + (F.element === 'link' ? 'links' : 'vertices'), text: e.text }); if (e.level === 'critical') toast(e.text); });
  refresh(); flDraw(true);
  if (!r.stats.connected && F.strategy !== 'random' && r.stats.share < 0.2) { F.done = true; insPauseFl(); $('#btnFlGo').textContent = 'Start'; setNote('#insFlMsg', 'Stopped: the main part holds under a fifth of the vertices.'); }
  return !F.done;
}
function flTick() { var F = INS.live.fl; if (!F.run) return; if (flStep()) F.timer = setTimeout(flTick, +$('#selInsFlSp').value || 450); }
function flGo() {
  var F = INS.live.fl;
  if (F.run) { insPauseFl(); return; }
  if (!F.A || F.done || F.sig !== insSig() || F.element !== $('#selInsFlEl').value || F.strategy !== $('#selInsFlSt').value) { if (!flInit()) return; pushUndo(); }
  F.run = true; $('#btnFlGo').textContent = 'Pause'; setNote('#insFlMsg', 'Running. Faults appear on the figure as they happen.');
  F.timer = setTimeout(flTick, 60);
}
function flStepClick() {
  var F = INS.live.fl; insPauseFl();
  if (!F.A || F.done || F.sig !== insSig() || F.element !== $('#selInsFlEl').value || F.strategy !== $('#selInsFlSt').value) { if (!flInit()) return; pushUndo(); }
  flStep();
}
function flReset() {
  var F = INS.live.fl; insPauseFl();
  if (F.f0 && F.f0.bv.length === G.N && F.f0.be.length === G.E) { S.bv = F.f0.bv.slice(); S.be = F.f0.be.slice(); }
  F.A = null; F.pts = []; F.log = []; F.done = false; $('#btnFlGo').textContent = 'Start';
  setNote('#insFlMsg', 'Faults appear on the figure as they happen. Reset puts back the faults you had marked.');
  refresh(); flDraw(true);
}
function flInvalidate(why) { var F = INS.live.fl; if (!F.A) return; insPauseFl(); F.A = null; $('#btnFlGo').textContent = 'Start'; setNote('#insFlMsg', why + ' Press Start to run the failures from the network as it is now.'); }
function flDraw(force) {
  var F = INS.live.fl, now = Date.now(); if (!force && now - F.drawAt < 150) return; F.drawAt = now;
  var pts = F.pts, el = F.A ? F.A.element : $('#selInsFlEl').value, total = el === 'link' ? G.E : G.N, base = pts.length ? pts[0].st : null;
  var line = function (f) { return pts.map(function (p) { return [p.k, f(p.st)]; }).filter(function (q) { return q[1] != null && isFinite(q[1]); }); };
  var xl = (el === 'link' ? 'links' : 'vertices') + ' failed';
  var kRef = F.A && F.A.kappa != null ? [{ x: F.A.kappa, label: (el === 'link' ? 'λ' : 'κ') + ' = ' + F.A.kappa, level: 'warning' }] : [];
  var specs = [
    { id: 'live-share', type: 'lines', title: 'Vertices still in the main part', caption: 'Share of the surviving vertices that can still reach each other.', xlabel: xl, ylabel: 'share', xfmt: Insight.charts.tick, yfmt: Insight.charts.pctTick, ymin: 0, ymax: 1.05, empty: 'Press Start to begin.', series: [{ name: 'In the main part', pts: line(function (s) { return s.share; }), step: true }], refs: [{ y: 0.5, label: 'half', level: 'critical' }].concat(kRef) },
    { id: 'live-reach', type: 'lines', title: 'Pairs that can still talk', caption: 'Share of pairs of surviving vertices joined by a path.', xlabel: xl, ylabel: 'share of pairs', xfmt: Insight.charts.tick, yfmt: Insight.charts.pctTick, ymin: 0, ymax: 1.05, empty: 'Press Start to begin.', series: [{ name: 'Connected pairs', pts: line(function (s) { return s.reach; }), step: true }], refs: kRef },
    { id: 'live-mean', type: 'lines', title: 'Mean distance', caption: 'Hops between two surviving vertices that are still connected.', xlabel: xl, ylabel: 'hops', xfmt: Insight.charts.tick, ymin: 0, empty: 'Press Start to begin.', series: [{ name: 'Mean distance', pts: line(function (s) { return s.mean; }) }], refs: base && base.mean ? [{ y: base.mean * 1.25, label: '+25%', level: 'warning' }] : [] },
    { id: 'live-diam', type: 'lines', title: 'Diameter', caption: 'Longest shortest path among the surviving vertices (estimated from samples on large networks).', xlabel: xl, ylabel: 'hops', xfmt: Insight.charts.tick, ymin: 0, empty: 'Press Start to begin.', series: [{ name: 'Diameter', pts: line(function (s) { return s.diameter; }), step: true }], refs: base && base.diameter ? [{ y: base.diameter, label: 'fault-free ' + base.diameter, level: 'ref' }] : [] }
  ];
  var charts; try { charts = insLineCharts(specs); } catch (e) { return; }
  $('#insLiveGrid').innerHTML = insLiveGridHTML(charts);
  var last = pts.length ? pts[pts.length - 1] : null, tiles = [];
  if (last) {
    var st = last.st;
    tiles.push({ label: 'Failed', value: String(last.k), sub: (el === 'link' ? 'links' : 'vertices') + ' of ' + total });
    tiles.push({ label: 'Connected', value: st.connected ? 'yes' : 'no', sub: st.connected ? 'one part' : st.comps + ' parts', tone: st.connected ? 'ok' : 'crit' });
    tiles.push({ label: 'Main part', value: Math.round(st.share * 100) + '%', sub: 'of the survivors', tone: st.share < 0.5 ? 'crit' : st.share < 0.95 ? 'warn' : 'ok' });
    tiles.push({ label: 'Mean distance', value: st.mean == null ? '–' : st.mean.toFixed(2), sub: base && base.mean ? 'was ' + base.mean.toFixed(2) : 'hops', tone: st.mean != null && base && base.mean && st.mean > 1.25 * base.mean ? 'warn' : null });
    tiles.push({ label: 'Diameter', value: st.diameter == null ? '–' : String(st.diameter), sub: base && base.diameter ? 'was ' + base.diameter : 'hops', tone: st.diameter != null && base && base.diameter && st.diameter >= base.diameter + 2 ? 'warn' : null });
  }
  $('#insLiveTiles').innerHTML = insTilesHTML(tiles);
  $('#insLog').innerHTML = insLogHTML(F.log);
  var crit = F.log.some(function (l) { return l.level === 'critical'; }), warn = F.log.some(function (l) { return l.level === 'warning'; });
  insPill(!F.A ? 'ok' : crit ? 'crit' : warn ? 'warn' : 'ok', !F.A ? 'Ready' : crit ? 'Network split' : warn ? 'Degrading' : 'Holding up');
  $('#insLiveNote').textContent = F.A ? (({ random: 'random', hubs: 'best-connected first', isolate: 'cut-off adversary' })[F.strategy] || '') + ' · ' + (el === 'link' ? 'links' : 'vertices') : '';
}

/* ---------------------------------------------------------------- wiring */
$('#segIns').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) insSetView(b.getAttribute('data-v')); });
$('#segInsShow').addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; INS.show = b.getAttribute('data-v'); insTab('insights'); });
$('#segInsMon').addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; if (b.getAttribute('data-v') === INS.live.mon) return; insPause(); insClearLiveHeat(); INS.live.mon = b.getAttribute('data-v'); insSync(); insLiveDraw(true); });
$('#selInsDetail').addEventListener('change', function (e) { INS.detail = +e.target.value; insEnsure(); });
$('#selInsEl').addEventListener('change', function (e) { INS.element = e.target.value; if (INS.view === 'critical') insEnsure(); });
$('#selInsTr').addEventListener('change', function (e) { INS.trials = +e.target.value; if (INS.view === 'critical') insEnsure(); });
$('#btnInsRun').addEventListener('click', function () { INS.res = {}; insRun(); });
$('#btnInsStop').addEventListener('click', function () { cancelJobs('ins'); INS.seq++; INS.busy = false; insBusyUI(false); setNote('#insMsg', 'Stopped.'); });
$('#selInsShade').addEventListener('change', function (e) { INS.shade = e.target.value; insShadeApply(); if (INS.shade !== 'none' && INS.show === 'charts' && INS.view !== 'live') { INS.show = 'figure'; insTab('insights'); } });
$('#btnInsZip').addEventListener('click', function () { insZip(false); });
$('#btnInsZipPdf').addEventListener('click', function () { insZip(true); });
$('#insGrid').addEventListener('click', function (e) {
  var b = e.target.closest('button[data-act]'); if (!b) return; var fig = b.closest('.inschart'), i = +fig.getAttribute('data-i'), act = b.getAttribute('data-act');
  if (act === 'zoom') insZoomOpen(i); else insExport(INS.charts, i, act);
});
$('#insLiveGrid').addEventListener('click', function (e) { var b = e.target.closest('button[data-act]'); if (b) insExport(INS.liveCharts, +b.closest('.inschart').getAttribute('data-i'), b.getAttribute('data-act')); });
$('#insGrid').addEventListener('pointermove', insHover); $('#insGrid').addEventListener('pointerleave', insUnhover);
$('#insLiveGrid').addEventListener('pointermove', insHover); $('#insLiveGrid').addEventListener('pointerleave', insUnhover);
$('#btnInsZoomX').addEventListener('click', insZoomClose);
$('#insZoom').addEventListener('click', function (e) { if (e.target === $('#insZoom')) insZoomClose(); });
document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !$('#insZoom').hidden) insZoomClose(); });
$('#btnTrGo').addEventListener('click', trGo); $('#btnTrStep').addEventListener('click', trStep); $('#btnTrReset').addEventListener('click', trReset);
$('#rgInsLoad').addEventListener('input', trLoadFromSlider);
$('#selInsSpeed').addEventListener('change', function (e) { INS.live.tr.cps = +e.target.value; });
$('#selInsPat').addEventListener('change', function () { if (INS.live.tr.sim) trInvalidate('The traffic pattern changed.'); });
$('#inInsLen').addEventListener('change', function () { if (INS.live.tr.sim) trInvalidate('The packet length changed.'); });
$('#btnFlGo').addEventListener('click', flGo); $('#btnFlStep').addEventListener('click', flStepClick); $('#btnFlReset').addEventListener('click', flReset);
$('#selInsFlEl').addEventListener('change', function () { if (INS.live.fl.A) flInvalidate('The kind of failure changed.'); });
$('#selInsFlSt').addEventListener('change', function () { if (INS.live.fl.A) flInvalidate('The adversary changed.'); });

function insPatterns() {
  var cur = $('#selInsPat').value, list = Net.PATTERNS.filter(function (p) { return Net.patternAvailable(G, p); });
  $('#selInsPat').innerHTML = list.map(function (p) { return '<option value="' + p + '">' + esc(PATLAB[p] || p) + '</option>'; }).join('');
  if (list.indexOf(cur) >= 0) $('#selInsPat').value = cur;
}
hooks.reset.push(function () {
  insPause(); cancelJobs('ins'); INS.seq++; INS.busy = false; INS.res = {}; INS.charts = []; INS.shade = 'none'; INS.shadeData = null; INS.live.tr.sim = null; INS.live.tr.loadSet = false; INS.live.tr.pts = []; INS.live.tr.log = []; INS.live.tr.last = null; INS.live.tr.util = null;
  INS.live.fl.A = null; INS.live.fl.pts = []; INS.live.fl.log = []; INS.live.fl.f0 = null; INS.live.fl.done = false;
  $('#selInsShade').value = 'none'; $('#btnTrGo').textContent = 'Start'; $('#btnFlGo').textContent = 'Start'; insBusyUI(false);
});
hooks.graph.push(function () {
  insPatterns(); var sel = $('#selInsShade'); sel.disabled = false;
  if (S.tab === 'insights') insEnsure();
});
hooks.render.push(function () {
  if (S.tab !== 'insights' || !G) return;
  var sig = insSig();
  if (INS.view === 'live') {
    var T = INS.live.tr, F = INS.live.fl;
    if (T.sim && T.sig !== sig) trInvalidate('The network or its faults changed.');
    if (F.A && F.sig !== sig) flInvalidate('The faults changed.');
    if (INS.liveKey !== S.style + '|' + S.font) { INS.liveKey = S.style + '|' + S.font; insLiveDraw(true); }
    return;
  }
  var r = INS.res[INS.view];
  if (r && r.sig === sig && INS.styleKey && INS.styleKey !== S.style + '|' + S.font && !INS.busy) { insDraw(); return; }
  if (!(r && r.sig === sig) && !(INS.busy && INS.runSig === sig)) { clearTimeout(INS.timer); INS.timer = setTimeout(function () { if (S.tab === 'insights' && INS.view !== 'live') insEnsure(); }, 350); }
  if (INS.shade !== 'none' && INS.shadeData && INS.shadeData.sig !== sig) { clearTimeout(INS.shTimer); INS.shTimer = setTimeout(insShadeApply, 300); }
});

/* ---------------------------------------------------------------- paper description: "charts" items
   { "name": "q6-critical", "network": "hypercube", "params": { "n": 6 }, "view": "critical", "formats": ["svg", "pdf", "csv"] }
   view: describe, explain, critical or all (default); only: a list of chart names; element: vertex or link (failures); faults, style: as for figures. */
var API_CHART_FORMATS = ['svg', 'pdf', 'png', 'csv', 'txt'];
function apiCharts(stem, fm, o) {
  var D = Insight.dashboard, all = D.ids, ids, view = o.view == null ? 'all' : String(o.view), el = o.element == null ? 'vertex' : String(o.element);
  if (el !== 'vertex' && el !== 'link') apiErr('“element” is vertex or link.');
  if (o.only != null) {
    if (!Array.isArray(o.only) || !o.only.length) apiErr('“only” is a list of chart names, such as ["rank-v", "attack-share"].');
    o.only.forEach(function (id) { if (all.indexOf(id) < 0) apiErr('Unknown chart “' + id + '”. Known: ' + all.join(', ') + '.'); });
    ids = o.only.slice();
  } else if (view === 'all') ids = all.slice();
  else if (D.VIEWS[view]) ids = D.VIEWS[view].slice();
  else apiErr('“view” is describe, explain, critical or all.');
  fm.forEach(function (f) { if (API_CHART_FORMATS.indexOf(String(f).toLowerCase()) < 0) apiErr('Unknown format “' + f + '” for charts (' + API_CHART_FORMATS.join(', ') + ').'); });
  var views = ['describe', 'explain', 'critical'].filter(function (v) { return ids.some(function (id) { return D.VIEWS[v].indexOf(id) >= 0; }); });
  var fo = faultOpts(), ctx = D.analyse(G, { bv: fo.bv, be: fo.be, id: insHasWorkerNet() ? S.topo : null, params: S.params, views: views, element: el, sources: o.sources || 0, trials: o.trials, noScaling: !insHasWorkerNet() });
  var charts = D.build(ids, ctx, insTheme(), { font: insFont() }), chain = Promise.resolve(), out = [], skipped = [];
  charts.forEach(function (c) {
    if (c.message) { skipped.push(c.id); return; }
    fm.forEach(function (f) {
      f = String(f).toLowerCase(); if (f === 'txt') return;
      chain = chain.then(function () {
        if (f === 'svg') return apiFile(stem + '-' + c.id + '.svg', insSVGText(c));
        if (f === 'csv') return apiFile(stem + '-' + c.id + '.csv', c.csv);
        if (f === 'pdf') return buildPDF(insSVGText(c), c.title).then(function (b) { return apiFile(stem + '-' + c.id + '.pdf', b); });
        return insPNGBlob(c, 4).then(function (b) { return apiFile(stem + '-' + c.id + '.png', b); });
      }).then(function (file) { out.push(file); });
    });
  });
  if (fm.some(function (f) { return String(f).toLowerCase() === 'txt'; })) {
    chain = chain.then(function () {
      var read = D.narrate(ctx, { label: insVL }), txt = stem + '\n' + new Array(stem.length + 1).join('=') + '\n';
      views.forEach(function (v) {
        txt += '\n' + INS_TITLES[v] + '\n'; D.kpis(ctx, v).forEach(function (t) { txt += '  ' + t.label + ': ' + t.value + (t.sub ? ' (' + t.sub + ')' : '') + '\n'; });
        read.filter(function (l) { return l.view === v; }).forEach(function (l) { txt += '  - ' + l.text + '\n'; });
      });
      return apiFile(stem + '-reading.txt', txt).then(function (file) { out.push(file); });
    });
  }
  return chain.then(function () { return { files: out, skipped: skipped, count: charts.length - skipped.length }; });
}
