# The paper description

A JSON file with up to six entries:

```json
{
  "name": "my-paper",
  "defaults": { ... },     // settings applied to every figure and every panel view
  "figures":  [ ... ],     // one picture each
  "panels":   [ ... ],     // several pictures in one figure, with panel letters (a), (b), …
  "tables":   [ ... ],     // comparison tables, with an optional plot
  "charts":   [ ... ]      // descriptive, explanatory and critical charts of a network
}
```

Unknown entries are errors. Each item has a `name` (the output file name without extension; letters, digits, space, `. _ -`) and `formats`, the list of files to write. Names must be different from one another.

## Figures

A figure is built from a **fresh state**: anything not given has its default. Settings in `defaults` are applied first and the figure's own settings win.

| Setting | Meaning | Values |
|---|---|---|
| `network` | which network | an id from `isfig list` |
| `params` | its parameters | for example `{ "n": 4 }`; values outside the range are errors |
| `graph` | a graph of your own instead of `network` | `{ "file": "g.graphml" }` (DOT, GraphML, Matrix Market or edge list; path relative to the description) or, in the page, `{ "text": "…", "filename": "g.dot" }` |
| `layout` | drawing | `circular`, `cube`, `levels`, `concentric`, `force`, `grid`, `tree`, `groups`, `hier`, `3d`, … (which ones exist depends on the network; the error message lists them) |
| `layoutOptions` | `{ "order": "natural" or "gray", "curve": 0 to 1, "root": vertex number, "gbits": 1 and up }` | |
| `style` | look | `print` (black on white), `color`, `slide` (dark) |
| `labels` | vertex labels | `auto`, `inside`, `outside`, `none` |
| `edgeMode` | how links are drawn | `mono` (one style), `kind` (by dimension or type), `twist` (emphasise the links that are not ordinary cube links) |
| `nodeScale`, `edgeScale` | size of vertices and thickness of links | 0.4 to 2.2 and 0.3 to 3 (aliases `nodeSize`, `edgeWidth`) |
| `color` | colour vertices by | `none`, `prefix` (subnetwork), `layer`, `dist` (distance from `source`), `degree` |
| `prefix` | digits used for `prefix` colouring | 1 to 64 |
| `frames` | draw frames around subnetworks | true / false |
| `fade` | fade links outside the shown cycles and paths | true / false |
| `caption` | `false` for none, `true` for the automatic one, or a text | |
| `width` | figure width in mm | 30 to 400 (IEEE one column 88.9, two columns 181.9) |
| `dpi` | resolution for PNG and TIFF | 150, 300, 500, 600, 1000, 1200 |
| `standalone` | TikZ output as a complete `standalone` document | true / false |
| `font` | lettering | `serif` (Times-style), `sans` (Arial-style) |
| `journal` | journal preset used by the `check` format | `ieee`, `elsevier`, `springer`, `nature` |
| `view3d` | for the 3-D layout | `{ "yaw": -180 to 180, "pitch": -90 to 90, "persp": 0 to 100, "fade": true }` |
| `source`, `target` | route ends (vertex names such as `"0101"`) | |
| `show` | draw the route between them | `none`, `short`, `disjoint` |
| `faults` | faulty parts | `{ "vertices": ["0101"], "edges": [["0000","0001"]], "randomVertices": 2, "randomEdges": 1, "seed": 7 }`; random picks are repeatable (same seed, same faults) and avoid `source` and `target` |
| `highlight` | a path, cycle or Eulerian walk to draw | see below |
| `annotations` | text, arrows, braces, shaded regions | the same objects a saved session keeps under `ann`; vertex numbers may be given as names |
| `session` | start from a saved session file | the object from "Save session" |

### highlight

* `{ "path": ["000","001","011"] }` – a path you give (each step must be a link); add `"closed": true` for a cycle.
* `{ "cycle": 12 }` – search for a cycle of that length; `{ "cycle": "hamiltonian" }` for one through every fault-free vertex. Options: `"through": "0101"` (a vertex that must be on it), `"edge": ["0000","0001"]`, `"ms": 60000` (time limit).
* `{ "hamiltonianPath": ["000","111"] }` – a Hamiltonian path between two vertices.
* `{ "eulerian": true }` – walk every link exactly once: an Eulerian circuit, or else the fewest possible trails, one colour each, with the links numbered in order (numbers are left out above 200 links). Options: `{ "eulerian": { "laps": true, "from": "0000", "numbers": false } }`. `laps` builds the circuit from Hamiltonian cycles and fails if no decomposition is found in time.

The cycle is searched with the faults in place. If none exists (proved) or none was found in time, the figure fails with that message.

### formats for a figure

`svg`, `pdf`, `eps`, `tiff` (alias `tif`), `png`, `tikz` (alias `tex`), `dot`, `csv` (link list), `json`, `graphml`, `mtx`, `sage`, `mpi4py`, `networkx`, `c`, `matrix`, `session`, and `check`: a text report of the figure against the chosen journal preset (width, smallest text, line weights, fonts, TIFF resolution).

## Panel figures

```json
{ "name": "fig4", "columns": 3, "letters": true, "width": 181.9, "standalone": false,
  "defaults": { "caption": false },
  "views": [ { "network": "hypercube", "params": {"n": 3}, "title": "Q3" }, ... ],
  "formats": ["pdf", "tikz", "tikz-sub"] }
```

Each view takes the figure settings above plus `title` (printed under the panel). `columns` is 1 to 4; at most 12 panels. Formats: `svg`, `pdf`, `eps`, `tiff`, `png`, `tikz`, `tikz-sub` (a `subfigure` version for LaTeX with `subcaption`), `check`. `width`, `journal`, `dpi` and `standalone` apply to the whole figure.

## Tables

```json
{ "name": "table1", "caption": "…", "label": "tab:cmp",
  "networks": [ { "network": "hypercube", "params": { "n": 5 } } ],
  "series":   [ { "network": "crossed", "from": 3, "to": 8 } ],
  "columns": ["N", "E", "deg", "diameter", "cost", "kappa", "bisect", "fdiam"],
  "plot": { "y": "diameter", "x": "n" },
  "formats": ["tex", "csv", "json", "pdf"] }
```

* `networks` lists single networks; `series` runs the parameter `n` from `from` to `to` for a network (other parameters in `params`).
* `columns`: `N` vertices, `E` links, `deg` degree, `avg` mean distance, `diameter`, `cost` (degree × diameter), `kappa` connectivity, `bisect` bisection width, `fdiam` fault diameter, `girth`. Default: all but `avg` and `girth`.
* A bound is marked in the LaTeX table (`$\leq$` for a heuristic upper bound, `$\geq$` for the largest value found by search) and in the CSV (`<=`, `>=`); the JSON has a field such as `fdiamBound` (`"upper"` or `"lower"`) next to the value.
* `plot` draws one value against `n`, `N` (vertices) or `net` (each network separately); its files are written as `NAME-plot.pdf` and so on (formats `svg`, `pdf`, `png`, `eps`, `tiff`).
* The LaTeX needs `\usepackage{booktabs}`.

## Charts

```json
{ "name": "q6-critical", "network": "hypercube", "params": { "n": 6 },
  "view": "critical", "element": "vertex", "style": "print",
  "faults": { "randomVertices": 2, "seed": 3 },
  "formats": ["svg", "pdf", "png", "csv", "txt"] }
```

* The network, `params`, `faults`, `style`, `font` and `graph` work as for a figure (and `defaults` apply).
* `view`: `describe`, `explain`, `critical` or `all` (default). `only` is a list of chart names instead: `degree`, `distance`, `ecc`, `vload`, `lload`, `kinds`, `clustering`, `distmap`, `moore`, `reach`, `scale-d`, `scale-avg`, `scale-cost`, `kindload`, `rank-v`, `rank-e`, `loadcurve`, `attack-share`, `attack-reach`, `attack-mean`, `pconn`.
* `element`: what fails in the failure charts, `vertex` (default) or `link`. `trials`: random runs per curve (default 24 on the command line and in the page). `sources`: how many source vertices large networks are sampled from (default: automatic).
* Formats: `svg`, `pdf`, `png`, `csv` (the numbers of each chart) and `txt` (the plain-language reading with the key figures). Default: `svg` and `csv`.
* A chart that does not apply to the network (the busiest-vertex ranking of a network where all vertices are alike, for instance) is left out, and the log says which.
* Charts use the figure style: `print` (black on white), `color` or `slide` (light on dark). Faults marked count as already failed, and the failure charts count new failures on top of them.

## Output names

`NAME.pdf`, `NAME.eps`, `NAME.tif`, `NAME.tex` (TikZ), `NAME-check.txt`, `NAME-subfig.tex`, `NAME-adjacency.csv` (format `matrix`), `NAME-mpi4py.py`, `NAME-networkx.py`, `NAME-mpi.c`, `NAME-session.json`, and for a table `NAME.tex`, `NAME.csv`, `NAME.json`, `NAME-plot.pdf`; for charts `NAME-CHART.svg` (also `.pdf`, `.png`, `.csv`) such as `q6-critical-attack-share.svg`, and `NAME-reading.txt`.
