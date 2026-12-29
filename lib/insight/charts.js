/* Interconnect Studio Insight, part 3: chart drawing.
   Turns a chart description (spec) into SVG text, a table and CSV. Plain strings in, plain strings out: no DOM.
   Only shapes the page's PDF writer knows are used (rect, circle, line, path, text), so every chart can also be exported as PDF.
   The three themes follow the figure styles of the studio: print (black on white), colour, slide (dark).
   Colour order and marks: the categorical colours were checked with a colour-vision validator (adjacent pairs); every series also
   has its own marker shape and, in print, its own dash, so colour never carries the identity alone. */
(function (root) {
  'use strict';
  function install(Net, I) {
    var MARKS = ['circle', 'square', 'triangle', 'diamond', 'down', 'cross'];
    var THEMES = {
      print: { name: 'print', bg: '#ffffff', ink: '#111111', mute: '#555555', grid: '#e3e3e3', axis: '#8a8a8a', pal: ['#111111', '#5a5a5a', '#8c8c8c', '#b5b5b5'], dash: [null, '7 4', '2 3', '9 3 2 3'], seq: ['#ececec', '#222222'],
        crit: '#111111', warn: '#555555', good: '#555555', band: 0.14, gray: true },
      color: { name: 'color', bg: '#ffffff', ink: '#141a26', mute: '#566174', grid: '#e7e9ee', axis: '#a2a9b6', pal: ['#0072B2', '#D55E00', '#009E73', '#E69F00', '#CC79A7', '#56B4E9'], dash: [null], seq: ['#e3eefa', '#0b4f8a'],
        crit: '#dc3c3d', warn: '#e69f00', good: '#0aac23', band: 0.12, gray: false },
      slide: { name: 'slide', bg: '#0f1a2b', ink: '#e8eef7', mute: '#9fb0c8', grid: '#223149', axis: '#4f6079', pal: ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23'], dash: [null], seq: ['#17304f', '#7fc4f5'],
        crit: '#ff6b6b', warn: '#fbb315', good: '#0aac23', band: 0.18, gray: false }
    };
    function theme(name, o) {
      var t = {}, b = THEMES[name] || THEMES.print, k; for (k in b) t[k] = b[k];
      o = o || {}; t.font = o.font || "'STIX Two Text','Times New Roman',Times,serif"; t.sans = /arial|helvet|sans/i.test(t.font) && !/serif,?\s*$/i.test(t.font.split(',')[0]);
      return t;
    }
    function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
    function f2(v) { return Math.round(v * 100) / 100; }
    function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
    function mix(a, b, t) {
      function h(x) { x = x.replace('#', ''); return [parseInt(x.substr(0, 2), 16), parseInt(x.substr(2, 2), 16), parseInt(x.substr(4, 2), 16)]; }
      var x = h(a), y = h(b), r = [0, 1, 2].map(function (i) { return ('0' + Math.round(x[i] + (y[i] - x[i]) * t).toString(16)).slice(-2); });
      return '#' + r.join('');
    }
    function tw(s, fs, th) { return String(s).length * fs * (th.sans ? 0.56 : 0.49); }
    function fmt(v) {
      if (v == null || v !== v) return '–'; if (v === Infinity) return '∞'; if (v === -Infinity) return '−∞';
      var a = Math.abs(v); if (a === 0) return '0';
      if (a >= 1e6) return (v / 1e6).toFixed(a >= 1e7 ? 0 : 1).replace(/\.0$/, '') + 'M';
      if (a >= 1e4) return (v / 1e3).toFixed(a >= 1e5 ? 0 : 1).replace(/\.0$/, '') + 'K';
      if (Math.abs(v - Math.round(v)) < 1e-9) return String(Math.round(v));
      if (a >= 100) return v.toFixed(0); if (a >= 10) return v.toFixed(1); if (a >= 1) return v.toFixed(2); if (a >= 0.01) return v.toFixed(3); return v.toExponential(1);
    }
    /* axis numbers: no trailing zeros, thousands as K */
    function tick(v) {
      if (v == null || v !== v) return '–'; var a = Math.abs(v);
      if (a >= 1e6) return +(v / 1e6).toPrecision(3) + 'M'; if (a >= 1e4) return +(v / 1e3).toPrecision(3) + 'K';
      if (Math.abs(v - Math.round(v)) < 1e-9) return String(Math.round(v));
      return String(+v.toPrecision(3));
    }
    function pctTick(v) { return v == null ? '–' : +(v * 100).toFixed(1) + '%'; }
    function pct(v) { return v == null ? '–' : (Math.abs(v) < 0.1 ? (v * 100).toFixed(1) : (v * 100).toFixed(0)) + '%'; }
    function niceTicks(lo, hi, n) {
      var span = (hi - lo) || 1, step = Math.pow(10, Math.floor(Math.log(span / n) / Math.LN10)), err = span / n / step;
      if (err >= 7.5) step *= 10; else if (err >= 3.5) step *= 5; else if (err >= 1.5) step *= 2;
      var t = [], v = Math.ceil(lo / step - 1e-9) * step;
      for (; v <= hi + 1e-9; v += step) t.push(+v.toFixed(10));
      return t;
    }
    function marker(k, x, y, c, th, r) {
      var m = MARKS[k % MARKS.length], ring = ' stroke="' + th.bg + '" stroke-width="1.6"', s = '';
      r = r || 4;
      function poly(pts) { return '<path d="M' + pts.map(function (q) { return f2(x + q[0] * r) + ' ' + f2(y + q[1] * r); }).join('L') + 'Z" fill="' + c + '"' + ring + '/>'; }
      if (m === 'circle') s = '<circle cx="' + f2(x) + '" cy="' + f2(y) + '" r="' + r + '" fill="' + c + '"' + ring + '/>';
      else if (m === 'square') s = poly([[-0.9, -0.9], [0.9, -0.9], [0.9, 0.9], [-0.9, 0.9]]);
      else if (m === 'triangle') s = poly([[0, -1.25], [1.15, 0.8], [-1.15, 0.8]]);
      else if (m === 'diamond') s = poly([[0, -1.3], [1.1, 0], [0, 1.3], [-1.1, 0]]);
      else if (m === 'down') s = poly([[0, 1.25], [1.15, -0.8], [-1.15, -0.8]]);
      else s = '<path d="M' + f2(x - r) + ' ' + f2(y - r) + 'L' + f2(x + r) + ' ' + f2(y + r) + 'M' + f2(x - r) + ' ' + f2(y + r) + 'L' + f2(x + r) + ' ' + f2(y - r) + '" fill="none" stroke="' + c + '" stroke-width="2"/>';
      return s;
    }
    function seriesColor(th, s, k) { return s.color != null ? (typeof s.color === 'number' ? th.pal[s.color % th.pal.length] : s.color) : th.pal[k % th.pal.length]; }
    function dashOf(th, s, k) { return s.dash !== undefined ? s.dash : (th.gray ? th.dash[k % th.dash.length] : null); }

    /* ---------------------------------------------------------- pieces shared by all charts */
    function textEl(x, y, str, fs, th, o) {
      o = o || {};
      var anchor = o.anchor ? ' text-anchor="' + o.anchor + '"' : '', fill = o.fill || th.ink, w = o.bold ? ' font-weight="bold"' : '', st = o.italic ? ' font-style="italic"' : '';
      var el = '<text x="' + (o.rot ? '0' : f2(x)) + '" y="' + (o.rot ? '0' : f2(y)) + '"' + anchor + ' font-family="' + esc(th.font) + '" font-size="' + f2(fs) + '" fill="' + fill + '"' + w + st + '>' + esc(str) + '</text>';
      /* rotation sits on a group, as the page's own figures do: the PDF writer reads transforms from groups */
      return o.rot ? '<g transform="translate(' + f2(x) + ' ' + f2(y) + ') rotate(' + o.rot + ')">' + el + '</g>' : el;
    }
    /* the legend: one row of line key / swatch, marker and name, wrapped; returns the markup and its height */
    function legend(items, th, fs, x0, y0, maxW) {
      var out = '', x = x0, y = y0, rowH = fs * 1.55, sc = fs / 12;
      items.forEach(function (it, k) {
        var w = (it.swatch ? 16 : 32) * sc + tw(it.name, fs, th) + 16 * sc;
        if (x + w > x0 + maxW && x > x0) { x = x0; y += rowH; }
        var cy = y - fs * 0.32;
        if (it.swatch) out += '<rect x="' + f2(x) + '" y="' + f2(cy - 5 * sc) + '" width="' + f2(11 * sc) + '" height="' + f2(10 * sc) + '" rx="2" fill="' + it.color + '"/>';
        else {
          out += '<path d="M' + f2(x) + ' ' + f2(cy) + 'L' + f2(x + 26 * sc) + ' ' + f2(cy) + '" fill="none" stroke="' + it.color + '" stroke-width="2" stroke-linecap="round"' + (it.dash ? ' stroke-dasharray="' + it.dash + '"' : '') + '/>';
          if (it.marker !== false) out += marker(it.index, x + 13 * sc, cy, it.color, th, 3.6 * sc);
        }
        out += textEl(x + (it.swatch ? 16 : 32) * sc, y, it.name, fs, th);
        x += w;
      });
      return { svg: out, h: items.length ? y - y0 + rowH : 0 };
    }
    function frame(spec, th, o, yTicks, fmtY) {
      var fs = o.fs || 12, sc = fs / 12, W = o.w || 560, lw = 0, i;
      yTicks.forEach(function (v) { lw = Math.max(lw, tw(fmtY(v), fs, th)); });
      var ml = Math.max(36 * sc, lw + 12 * sc + (spec.ylabel ? fs * 1.5 : 0)), mr = 16 * sc, top = 8 * sc;
      var out = { fs: fs, sc: sc, W: W, ml: ml, mr: mr, pw: W - ml - mr, top: top };
      return out;
    }

    /* the chart title inside the figure, when asked for */
    function head(spec, th, o, fs, W) {
      var s = '', y = 0;
      if (o.title && spec.title) { y += fs * 1.35; s += textEl(10, y, spec.title, fs * 1.12, th, { bold: true }); }
      if (o.title && spec.subtitle) { y += fs * 1.25; s += textEl(10, y, spec.subtitle, fs * 0.92, th, { fill: th.mute }); }
      return { svg: s, h: y ? y + fs * 0.6 : 0 };
    }

    function wrapSVG(body, W, H, th, o, spec) {
      var w = o.width ? ' width="' + o.width + '"' : '', h = o.height ? ' height="' + (o.height === 'auto' ? '' : o.height) + '"' : '';
      if (o.height === 'auto') h = '';
      var label = esc((spec.title || 'Chart') + (spec.summary ? '. ' + spec.summary : ''));
      return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + f2(W) + ' ' + f2(H) + '"' + w + h + ' role="img" aria-label="' + label + '"><title>' + esc(spec.title || 'Chart') + '</title><rect x="0" y="0" width="' + f2(W) + '" height="' + f2(H) + '" fill="' + th.bg + '"/>' + body + '</svg>';
    }

    /* a small triangle (critical) or diamond (warning) drawn as a path, so it survives PDF export and needs no glyph */
    function tagShape(level, cx, cy, fs, c) {
      var r = fs * 0.34;
      if (level === 'critical') return '<path d="M' + f2(cx) + ' ' + f2(cy - r) + 'L' + f2(cx + r) + ' ' + f2(cy + r * 0.8) + 'L' + f2(cx - r) + ' ' + f2(cy + r * 0.8) + 'Z" fill="' + c + '"/>';
      if (level === 'warning') return '<path d="M' + f2(cx) + ' ' + f2(cy - r) + 'L' + f2(cx + r) + ' ' + f2(cy) + 'L' + f2(cx) + ' ' + f2(cy + r) + 'L' + f2(cx - r) + ' ' + f2(cy) + 'Z" fill="' + c + '"/>';
      return '';
    }
    function refLine(ref, horizontal, X, Y, th, fs, box) {
      var level = ref.level || 'ref', c = level === 'critical' ? th.crit : level === 'warning' ? th.warn : th.mute, s = '', dash = level === 'ref' ? '6 4' : '6 4';
      var text = ref.label || '', tag = level === 'critical' || level === 'warning', gap = tag ? fs * 0.95 : 0;
      if (th.gray) c = level === 'ref' ? th.mute : th.ink;
      if (horizontal) {
        var y = Y(ref.y); if (!(y >= box.y0 - 0.5 && y <= box.y1 + 0.5)) return '';
        s += '<path d="M' + f2(box.x0) + ' ' + f2(y) + 'L' + f2(box.x1) + ' ' + f2(y) + '" fill="none" stroke="' + c + '" stroke-width="1.5" stroke-dasharray="' + dash + '"/>';
        if (text) {
          var w = tw(text, fs * 0.92, th) + 8 + gap;
          s += '<rect x="' + f2(box.x1 - w) + '" y="' + f2(y - fs * 1.35) + '" width="' + f2(w) + '" height="' + f2(fs * 1.25) + '" fill="' + th.bg + '" fill-opacity="0.85"/>' + textEl(box.x1 - 4, y - fs * 0.38, text, fs * 0.92, th, { anchor: 'end', fill: th.ink }) + (tag ? tagShape(level, box.x1 - 4 - tw(text, fs * 0.92, th) - fs * 0.55, y - fs * 0.68, fs, c) : '');
        }
      } else {
        var x = X(ref.x); if (!(x >= box.x0 - 0.5 && x <= box.x1 + 0.5)) return '';
        s += '<path d="M' + f2(x) + ' ' + f2(box.y0) + 'L' + f2(x) + ' ' + f2(box.y1) + '" fill="none" stroke="' + c + '" stroke-width="1.5" stroke-dasharray="' + dash + '"/>';
        if (text) {
          var lab2 = text, w2 = tw(lab2, fs * 0.92, th) + 8 + gap, right = x + 4 + w2 > box.x1, tx = right ? x - 4 : x + 4, row = ref.row || 0, ty = box.y0 + row * fs * 1.3 + fs * 0.98;
          s += '<rect x="' + f2(right ? tx - w2 + 4 : tx - 4) + '" y="' + f2(box.y0 + row * fs * 1.3 + 1) + '" width="' + f2(w2) + '" height="' + f2(fs * 1.25) + '" fill="' + th.bg + '" fill-opacity="0.85"/>' + textEl(right ? tx : tx + gap, ty, lab2, fs * 0.92, th, { anchor: right ? 'end' : 'start', fill: th.ink }) + (tag ? tagShape(level, right ? tx - tw(lab2, fs * 0.92, th) - fs * 0.55 : tx + fs * 0.4, ty - fs * 0.3, fs, c) : '');
        }
      }
      return s;
    }

    /* ---------------------------------------------------------- bar chart (columns, grouped) */
    function bars(spec, th, o) {
      var fs = o.fs || 12, sc = fs / 12, W = o.w || 560, series = spec.series, cats = spec.cats, n = cats.length, hs = head(spec, th, o, fs, W), body = hs.svg, i, k;
      var maxV = 0; series.forEach(function (s) { s.values.forEach(function (v) { if (v != null && v > maxV) maxV = v; }); });
      (spec.refs || []).forEach(function (r) { if (r.y != null && r.y > maxV) maxV = r.y; });
      var top = spec.ymax != null ? spec.ymax : (maxV || 1) * 1.08, ticks = niceTicks(0, top, 5), yfmt = spec.yfmt || tick;
      var step = ticks.length > 1 ? ticks[1] - ticks[0] : 1; while (ticks[ticks.length - 1] < top - 1e-9) ticks.push(+(ticks[ticks.length - 1] + step).toFixed(10));
      var ymax = ticks[ticks.length - 1] || 1, fr = frame(spec, th, o, ticks, yfmt), ml = fr.ml, pw = fr.pw;
      var lg = series.length > 1 ? legend(series.map(function (s, k) { return { name: s.name, color: seriesColor(th, s, k), swatch: true, index: k }; }), th, fs, ml, hs.h + fs * 1.3, pw) : { svg: '', h: 0 };
      var mt = hs.h + (lg.h ? lg.h + fs * 0.5 : 6 * sc) + 4 * sc, ph = o.h ? o.h : (spec.height || 210 * sc), slot = pw / Math.max(1, n);
      /* long category names: thin them out rather than overlap */
      var maxLab = 0; cats.forEach(function (c) { maxLab = Math.max(maxLab, tw(c, fs, th)); });
      var every = Math.max(1, Math.ceil((maxLab + 6 * sc) / slot)), mb = fs * 1.2 + 14 * sc + (spec.xlabel ? fs * 1.6 : 0), H = mt + ph + mb;
      var Y = function (v) { return mt + ph - (v / ymax) * ph; }, x0 = ml, x1 = ml + pw;
      ticks.forEach(function (v) {
        body += '<path d="M' + f2(x0) + ' ' + f2(Y(v)) + 'L' + f2(x1) + ' ' + f2(Y(v)) + '" fill="none" stroke="' + (v === 0 ? th.axis : th.grid) + '" stroke-width="1"/>' + textEl(x0 - 7 * sc, Y(v) + fs * 0.35, yfmt(v), fs, th, { anchor: 'end', fill: th.mute });
      });
      var gs = series.length, cap = 28 * sc, bw = Math.min(cap, (slot * 0.78 - (gs - 1) * 2) / gs), gw = gs * bw + (gs - 1) * 2, hits = '';
      var tipW = 0;
      cats.forEach(function (c, i) {
        var cx = x0 + slot * (i + 0.5), gx = cx - gw / 2;
        series.forEach(function (s, k) {
          var v = s.values[i]; if (v == null || !(v > 0)) return;
          var h = Math.max(1, (v / ymax) * ph), x = gx + k * (bw + 2), y = mt + ph - h, r = Math.min(4, bw / 2, h), col = seriesColor(th, s, k);
          body += '<path d="M' + f2(x) + ' ' + f2(y + h) + 'L' + f2(x) + ' ' + f2(y + r) + 'Q' + f2(x) + ' ' + f2(y) + ' ' + f2(x + r) + ' ' + f2(y) + 'L' + f2(x + bw - r) + ' ' + f2(y) + 'Q' + f2(x + bw) + ' ' + f2(y) + ' ' + f2(x + bw) + ' ' + f2(y + r) + 'L' + f2(x + bw) + ' ' + f2(y + h) + 'Z" fill="' + col + '"/>';
          if (gs === 1 && n <= 16 && slot > tw(yfmt(v), fs * 0.9, th) + 4) body += textEl(x + bw / 2, y - 4 * sc, (spec.valueFmt || yfmt)(v), fs * 0.9, th, { anchor: 'middle', fill: th.mute });
        });
        var tip = c + ': ' + series.map(function (s) { return (gs > 1 ? s.name + ' ' : '') + (spec.valueFmt || yfmt)(s.values[i] == null ? 0 : s.values[i]); }).join(', ');
        hits += '<rect x="' + f2(x0 + slot * i) + '" y="' + f2(mt) + '" width="' + f2(slot) + '" height="' + f2(ph) + '" fill="' + th.bg + '" fill-opacity="0"><title>' + esc(tip) + '</title></rect>';
        if (i % every === 0) body += textEl(cx, mt + ph + fs + 5 * sc, c, fs, th, { anchor: 'middle', fill: th.mute });
      });
      body += '<path d="M' + f2(x0) + ' ' + f2(mt + ph) + 'L' + f2(x1) + ' ' + f2(mt + ph) + '" fill="none" stroke="' + th.axis + '" stroke-width="1"/>';
      var box = { x0: x0, x1: x1, y0: mt, y1: mt + ph };
      (spec.refs || []).forEach(function (r) { if (r.y != null) body += refLine(r, true, null, Y, th, fs, box); });
      if (spec.note) body += textEl(x1 - 4, mt + fs * 1.1, spec.note, fs * 0.92, th, { anchor: 'end', fill: th.mute });
      if (spec.xlabel) body += textEl(x0 + pw / 2, H - 6 * sc, spec.xlabel, fs, th, { anchor: 'middle' });
      if (spec.ylabel) body += textEl(fs * 0.95, mt + ph / 2, spec.ylabel, fs, th, { anchor: 'middle', rot: -90 });
      body += lg.svg + hits;
      var table = { head: [spec.catLabel || spec.xlabel || 'category'].concat(series.map(function (s) { return s.name; })), rows: cats.map(function (c, i) { return [c].concat(series.map(function (s) { return s.values[i] == null ? '' : s.values[i]; })); }) };
      return { svg: wrapSVG(body, W, H, th, o, spec), w: W, h: H, table: table, meta: null };
    }

    /* ---------------------------------------------------------- horizontal ranked bars */
    function hbars(spec, th, o) {
      var fs = o.fs || 12, sc = fs / 12, W = o.w || 560, rows = spec.rows, n = rows.length, hs = head(spec, th, o, fs, W), body = hs.svg, maxV = 0, i;
      rows.forEach(function (r) { if (r.value > maxV) maxV = r.value; });
      var vfmt = spec.valueFmt || fmt, labW = 0; rows.forEach(function (r) { labW = Math.max(labW, tw(r.label, fs, th)); });
      var ml = Math.min(W * 0.4, labW + 14 * sc), valW = tw(vfmt(maxV), fs, th) + 10 * sc, mr = 12 * sc + (spec.second ? tw(spec.second.fmt ? spec.second.fmt(maxV) : '00.0%', fs, th) + 10 * sc : 0);
      var pw = W - ml - mr - valW, rowH = 24 * sc, mt = hs.h + 8 * sc + (spec.second ? fs * 1.5 : 0), ph = n * rowH, H = mt + ph + 14 * sc + (spec.xlabel ? fs * 1.6 : 0);
      if (spec.second) body += textEl(W - 12 * sc, mt - 6 * sc, spec.second.head, fs * 0.92, th, { anchor: 'end', fill: th.mute }) + textEl(ml, mt - 6 * sc, spec.head || '', fs * 0.92, th, { fill: th.mute });
      var col = th.pal[0], hits = '';
      rows.forEach(function (r, i) {
        var y = mt + i * rowH, bh = Math.min(16 * sc, rowH - 6 * sc), by = y + (rowH - bh) / 2, w = maxV > 0 ? Math.max(r.value > 0 ? 1.5 : 0, r.value / maxV * pw) : 0, rr = Math.min(4, bh / 2, w);
        body += textEl(ml - 8 * sc, y + rowH / 2 + fs * 0.35, r.label, fs, th, { anchor: 'end' });
        if (w > 0) body += '<path d="M' + f2(ml) + ' ' + f2(by) + 'L' + f2(ml + w - rr) + ' ' + f2(by) + 'Q' + f2(ml + w) + ' ' + f2(by) + ' ' + f2(ml + w) + ' ' + f2(by + rr) + 'L' + f2(ml + w) + ' ' + f2(by + bh - rr) + 'Q' + f2(ml + w) + ' ' + f2(by + bh) + ' ' + f2(ml + w - rr) + ' ' + f2(by + bh) + 'L' + f2(ml) + ' ' + f2(by + bh) + 'Z" fill="' + (r.color || col) + '"/>';
        body += textEl(ml + w + 6 * sc, y + rowH / 2 + fs * 0.35, vfmt(r.value), fs, th, { fill: th.mute });
        if (spec.second) body += textEl(W - 12 * sc, y + rowH / 2 + fs * 0.35, spec.second.fmt ? spec.second.fmt(r.second) : String(r.second), fs, th, { anchor: 'end' });
        hits += '<rect x="0" y="' + f2(y) + '" width="' + f2(W) + '" height="' + f2(rowH) + '" fill="' + th.bg + '" fill-opacity="0"><title>' + esc(r.label + ': ' + vfmt(r.value) + (spec.second ? ', ' + spec.second.head + ' ' + (spec.second.fmt ? spec.second.fmt(r.second) : r.second) : '')) + '</title></rect>';
      });
      body += '<path d="M' + f2(ml) + ' ' + f2(mt) + 'L' + f2(ml) + ' ' + f2(mt + ph) + '" fill="none" stroke="' + th.axis + '" stroke-width="1"/>';
      if (spec.note) body += textEl(W - 12 * sc, H - 6 * sc, spec.note, fs * 0.92, th, { anchor: 'end', fill: th.mute });
      if (spec.xlabel) body += textEl(ml, H - 6 * sc, spec.xlabel, fs, th, { fill: th.mute });
      body += hits;
      var head2 = [spec.rowLabel || 'item', spec.valueLabel || 'value'].concat(spec.second ? [spec.second.head] : []);
      return { svg: wrapSVG(body, W, H, th, o, spec), w: W, h: H, table: { head: head2, rows: rows.map(function (r) { return [r.label, r.value].concat(spec.second ? [r.second] : []); }) }, meta: null };
    }

    /* ---------------------------------------------------------- line chart: series, bands, thresholds, events */
    function lines(spec, th, o) {
      var fs = o.fs || 12, sc = fs / 12, W = o.w || 560, series = spec.series, hs = head(spec, th, o, fs, W), body = hs.svg, i, k;
      var xs = [], ys = [], logy = !!spec.logy, logx = !!spec.logx;
      series.forEach(function (s) {
        s.pts.forEach(function (p) { if (p[1] != null && isFinite(p[1]) && (!logy || p[1] > 0)) { xs.push(p[0]); ys.push(p[1]); } });
        (s.band || []).forEach(function (b) { if (b[1] != null && (!logy || b[1] > 0)) ys.push(b[1]); if (b[2] != null) ys.push(b[2]); });
      });
      (spec.refs || []).forEach(function (r) { if (r.y != null && isFinite(r.y)) ys.push(r.y); if (r.x != null && isFinite(r.x)) xs.push(r.x); });
      if (!xs.length) { var H0 = 80 * sc; return { svg: wrapSVG(textEl(12, 30 * sc, spec.empty || 'Nothing to show yet.', fs, th, { fill: th.mute }), W, H0, th, o, spec), w: W, h: H0, table: { head: ['x'], rows: [] }, meta: null }; }
      var x0 = spec.xmin != null ? spec.xmin : Math.min.apply(null, xs), x1 = spec.xmax != null ? spec.xmax : Math.max.apply(null, xs);
      if (x1 === x0) { x1 = x0 + 1; }
      var yLo, yHi, yt = [], yfmt = spec.yfmt || tick;
      if (logy) {
        yLo = Math.floor(Math.log10(Math.min.apply(null, ys))); yHi = Math.ceil(Math.log10(Math.max.apply(null, ys))); if (yHi === yLo) yHi++;
        for (var e = yLo; e <= yHi; e += Math.max(1, Math.ceil((yHi - yLo) / 6))) yt.push(Math.pow(10, e));
        yLo = Math.log10(yt[0]); yHi = Math.log10(yt[yt.length - 1]); if (yHi === yLo) yHi = yLo + 1;
      } else {
        var lo = spec.ymin != null ? spec.ymin : Math.min(0, Math.min.apply(null, ys)), hi = spec.ymax != null ? spec.ymax : Math.max.apply(null, ys) * 1.06 || 1;
        if (hi === lo) hi = lo + 1; yt = niceTicks(lo, hi, 5); var st = yt.length > 1 ? yt[1] - yt[0] : 1;
        if (spec.ymax == null) while (yt[yt.length - 1] < hi - 1e-9) yt.push(+(yt[yt.length - 1] + st).toFixed(10));
        yLo = yt[0]; yHi = yt[yt.length - 1]; if (spec.ymin != null && yLo > spec.ymin) yLo = spec.ymin;
      }
      var xt = spec.xticks ? spec.xticks.filter(function (v) { return v >= x0 - 1e-9 && v <= x1 + 1e-9; }) : niceTicks(x0, x1, 6), xfmt = spec.xfmt || tick;
      var fr = frame(spec, th, o, yt, yfmt), ml = fr.ml, pw = fr.pw;
      var items = series.map(function (s, k) { return { name: s.name, color: seriesColor(th, s, k), dash: dashOf(th, s, k), index: k, marker: s.marker !== false }; });
      var lg = series.length > 1 ? legend(items, th, fs, ml, hs.h + fs * 1.3, pw) : { svg: '', h: 0 };
      var mt = hs.h + (lg.h ? lg.h + fs * 0.4 : 6 * sc) + 4 * sc + ((spec.refs || []).filter(function (r) { return r.x != null && r.label; }).length ? 0 : 0), ph = spec.height || o.h || 220 * sc, mb = fs * 1.2 + 14 * sc + (spec.xlabel ? fs * 1.6 : 0), H = mt + ph + mb;
      var X = function (v) { var a = logx ? Math.log(v) : v, a0 = logx ? Math.log(x0) : x0, a1 = logx ? Math.log(x1) : x1; return ml + (a - a0) / (a1 - a0 || 1) * pw; };
      var Y = function (v) { var a = logy ? Math.log10(v) : v; return mt + ph - (a - yLo) / (yHi - yLo || 1) * ph; };
      var xa = ml, xb = ml + pw, ya = mt, yb = mt + ph;
      yt.forEach(function (v) {
        var y = Y(v); body += '<path d="M' + f2(xa) + ' ' + f2(y) + 'L' + f2(xb) + ' ' + f2(y) + '" fill="none" stroke="' + th.grid + '" stroke-width="1"/>' + textEl(xa - 7 * sc, y + fs * 0.35, yfmt(v), fs, th, { anchor: 'end', fill: th.mute });
      });
      var every = 1, maxx = 0; xt.forEach(function (v) { maxx = Math.max(maxx, tw(xfmt(v), fs, th)); });
      if (xt.length > 1) every = Math.max(1, Math.ceil((maxx + 8 * sc) / Math.abs(X(xt[1]) - X(xt[0]))));
      xt.forEach(function (v, i) {
        body += '<path d="M' + f2(X(v)) + ' ' + f2(yb) + 'l0 4" fill="none" stroke="' + th.axis + '" stroke-width="1"/>';
        if (i % every === 0) body += textEl(X(v), yb + fs + 6 * sc, xfmt(v), fs, th, { anchor: 'middle', fill: th.mute });
      });
      body += '<path d="M' + f2(xa) + ' ' + f2(yb) + 'L' + f2(xb) + ' ' + f2(yb) + '" fill="none" stroke="' + th.axis + '" stroke-width="1"/>';
      var box = { x0: xa, x1: xb, y0: ya, y1: yb }, meta = { x0: xa, x1: xb, y0: ya, y1: yb, xs: [] }, hoverX = {};
      /* bands first (under the lines), then lines, then markers */
      series.forEach(function (s, k) {
        if (!s.band || !s.band.length) return;
        var col = seriesColor(th, s, k), up = [], dn = [];
        s.band.forEach(function (b) { if (b[1] == null || b[2] == null) return; up.push(f2(X(b[0])) + ' ' + f2(Y(clamp(b[2], logy ? 1e-12 : -1e18, 1e18)))); dn.push(f2(X(b[0])) + ' ' + f2(Y(logy ? Math.max(b[1], 1e-12) : b[1]))); });
        if (up.length > 1) body += '<path d="M' + up.join('L') + 'L' + dn.reverse().join('L') + 'Z" fill="' + col + '" fill-opacity="' + th.band + '"/>';
      });
      series.forEach(function (s, k) {
        var col = seriesColor(th, s, k), dash = dashOf(th, s, k), d = '', pen = false, last = null, prev = null;
        s.pts.forEach(function (p) {
          if (p[1] == null || !isFinite(p[1]) || (logy && !(p[1] > 0))) { pen = false; prev = null; return; }
          var px = X(p[0]), py = Y(clamp(p[1], logy ? 1e-12 : -1e18, 1e18));
          if (s.step && prev) d += 'L' + f2(px) + ' ' + f2(prev[1]);
          d += (pen ? 'L' : 'M') + f2(px) + ' ' + f2(py); pen = true; prev = [px, py];
        });
        if (s.area && !logy) { var pts = s.pts.filter(function (p) { return p[1] != null; }); if (pts.length > 1) body += '<path d="M' + f2(X(pts[0][0])) + ' ' + f2(Y(Math.max(yLo, 0))) + pts.map(function (p) { return 'L' + f2(X(p[0])) + ' ' + f2(Y(p[1])); }).join('') + 'L' + f2(X(pts[pts.length - 1][0])) + ' ' + f2(Y(Math.max(yLo, 0))) + 'Z" fill="' + col + '" fill-opacity="0.1"/>'; }
        if (d) body += '<path d="' + d + '" fill="none" stroke="' + col + '" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"' + (dash ? ' stroke-dasharray="' + dash + '"' : '') + '/>';
      });
      (spec.refs || []).forEach(function (r) { body += refLine(r, r.y != null, X, Y, th, fs, box); });
      series.forEach(function (s, k) {
        var col = seriesColor(th, s, k), vis = s.pts.filter(function (p) { return p[1] != null && isFinite(p[1]) && (!logy || p[1] > 0); });
        var mk = s.marker !== false && (spec.markers === true || (spec.markers !== false && vis.length <= 30));
        vis.forEach(function (p, j) {
          var px = X(p[0]), py = Y(p[1]);
          if (mk) body += marker(k, px, py, col, th, vis.length > 16 ? 3.2 : 4);
          var key = f2(px); (hoverX[key] = hoverX[key] || { px: px, x: p[0], rows: [] }).rows.push({ name: s.name, color: col, dash: dashOf(th, s, k), k: k, value: p[1], py: py });
        });
        if (s.last !== false && vis.length && series.length <= 4 && !mk) { var lp = vis[vis.length - 1]; body += marker(k, X(lp[0]), Y(lp[1]), col, th, 4); }
      });
      Object.keys(hoverX).map(function (k2) { return hoverX[k2]; }).sort(function (a, b) { return a.px - b.px; }).forEach(function (h) { meta.xs.push(h); });
      if (spec.note) body += textEl(xb - 4, yb - 6 * sc, spec.note, fs * 0.92, th, { anchor: 'end', fill: th.mute });
      if (spec.xlabel) body += textEl(xa + pw / 2, H - 6 * sc, spec.xlabel, fs, th, { anchor: 'middle' });
      if (spec.ylabel) body += textEl(fs * 0.95, mt + ph / 2, spec.ylabel, fs, th, { anchor: 'middle', rot: -90 });
      body += lg.svg;
      meta.xfmt = xfmt; meta.yfmt = yfmt; meta.xname = spec.xlabel || 'x';
      var table = linesTable(spec);
      return { svg: wrapSVG(body, W, H, th, o, spec), w: W, h: H, table: table, meta: meta };
    }
    function linesTable(spec) {
      var series = spec.series, same = true, i, j;
      for (i = 1; i < series.length; i++) { if (series[i].pts.length !== series[0].pts.length) { same = false; break; } for (j = 0; j < series[i].pts.length; j++) if (series[i].pts[j][0] !== series[0].pts[j][0]) { same = false; break; } if (!same) break; }
      if (same && series.length) {
        var head = [spec.xlabel || 'x'], rows = series[0].pts.map(function (p) { return [p[0]]; });
        series.forEach(function (s) { head.push(s.name); s.pts.forEach(function (p, j2) { rows[j2].push(p[1] == null ? '' : p[1]); }); });
        return { head: head, rows: rows };
      }
      var long = []; series.forEach(function (s) { s.pts.forEach(function (p) { long.push([s.name, p[0], p[1] == null ? '' : p[1]]); }); });
      return { head: ['series', spec.xlabel || 'x', spec.ylabel || 'y'], rows: long };
    }

    /* ---------------------------------------------------------- heat map of a matrix */
    function heat(spec, th, o) {
      var fs = o.fs || 12, sc = fs / 12, W = o.w || 560, hs = head(spec, th, o, fs, W), body = hs.svg, R = spec.values.length, C = R ? spec.values[0].length : 0, i, j;
      var lo = Infinity, hi = -Infinity; spec.values.forEach(function (r) { r.forEach(function (v) { if (v != null) { if (v < lo) lo = v; if (v > hi) hi = v; } }); });
      if (!(hi > lo)) { hi = lo + 1; }
      var ml = 44 * sc, mr = 70 * sc, side = Math.min((W - ml - mr) / C, (spec.cell || 14 * sc)), pw = side * C, ph = side * R, mt = hs.h + 8 * sc, H = mt + ph + fs * 2.6;
      for (i = 0; i < R; i++) for (j = 0; j < C; j++) {
        var v = spec.values[i][j]; if (v == null) continue;
        var t = (v - lo) / (hi - lo), col = mix(th.seq[0], th.seq[1], t);
        body += '<rect x="' + f2(ml + j * side) + '" y="' + f2(mt + i * side) + '" width="' + f2(side + 0.4) + '" height="' + f2(side + 0.4) + '" fill="' + col + '"><title>' + esc((spec.rowName || 'row') + ' ' + (spec.rowLabels ? spec.rowLabels[i] : i) + ', ' + (spec.colName || 'column') + ' ' + (spec.colLabels ? spec.colLabels[j] : j) + ': ' + (spec.valueFmt || fmt)(v)) + '</title></rect>';
      }
      var every = Math.max(1, Math.ceil(fs * 1.6 / side));
      for (i = 0; i < R; i += every) body += textEl(ml - 5 * sc, mt + (i + 0.5) * side + fs * 0.35, spec.rowLabels ? spec.rowLabels[i] : String(i), fs * 0.85, th, { anchor: 'end', fill: th.mute });
      for (j = 0; j < C; j += every) body += textEl(ml + (j + 0.5) * side, mt + ph + fs * 1.1, spec.colLabels ? spec.colLabels[j] : String(j), fs * 0.85, th, { anchor: 'middle', fill: th.mute });
      var lx = ml + pw + 16 * sc, steps = 24, lh = Math.min(ph, 120 * sc);
      for (i = 0; i < steps; i++) body += '<rect x="' + f2(lx) + '" y="' + f2(mt + lh - (i + 1) * lh / steps) + '" width="' + f2(10 * sc) + '" height="' + f2(lh / steps + 0.4) + '" fill="' + mix(th.seq[0], th.seq[1], i / (steps - 1)) + '"/>';
      body += textEl(lx + 14 * sc, mt + fs * 0.8, (spec.valueFmt || fmt)(hi), fs * 0.9, th, { fill: th.mute }) + textEl(lx + 14 * sc, mt + lh, (spec.valueFmt || fmt)(lo), fs * 0.9, th, { fill: th.mute });
      if (spec.legendLabel) body += textEl(lx, mt + lh + fs * 1.3, spec.legendLabel, fs * 0.85, th, { fill: th.mute });
      if (spec.xlabel) body += textEl(ml + pw / 2, H - 4 * sc, spec.xlabel, fs, th, { anchor: 'middle' });
      var head2 = [spec.rowName || 'row'].concat(spec.colLabels ? spec.colLabels.map(String) : spec.values[0].map(function (_, j2) { return String(j2); }));
      return { svg: wrapSVG(body, W, H, th, o, spec), w: W, h: H, table: { head: head2, rows: spec.values.map(function (r, i2) { return [spec.rowLabels ? spec.rowLabels[i2] : i2].concat(r.map(function (v) { return v == null ? '' : v; })); }) }, meta: null };
    }

    function render(spec, th, o) {
      o = o || {}; if (typeof th === 'string') th = theme(th, o);
      var r = spec.type === 'bars' ? bars(spec, th, o) : spec.type === 'hbars' ? hbars(spec, th, o) : spec.type === 'heat' ? heat(spec, th, o) : lines(spec, th, o);
      r.csv = csv(r.table); r.spec = spec; return r;
    }
    function csv(t) {
      function q(v) { v = v == null ? '' : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
      return [t.head.map(q).join(',')].concat(t.rows.map(function (r) { return r.map(function (v) { return typeof v === 'number' ? (isFinite(v) ? +v.toPrecision(10) : (v > 0 ? 'inf' : '-inf')) : q(v); }).join(','); })).join('\n') + '\n';
    }

    I.charts = { render: render, theme: theme, THEMES: THEMES, fmt: fmt, pct: pct, tick: tick, pctTick: pctTick, csv: csv, niceTicks: niceTicks, esc: esc, mix: mix };
  }
  if (typeof module === 'object' && module.exports) module.exports = install;
  else install(root.Net, root.Insight);
})(typeof self !== 'undefined' ? self : this);
