[README.md](https://github.com/user-attachments/files/36983105/README.md)
# Interconnect Studio: library, command line and plug-ins

This folder holds four things that belong to the Interconnect Studio page (`lib/studio.html`):

* **`isfig`**, a command that builds every figure, multi-panel figure and table of a paper from one description file.
* **The engine as a Node library** (`require('interconnect-studio')`): build networks, compute diameter, connectivity, bisection width, fault diameter and the rest, with no browser.
* **Insights**: charts that describe a network, explain why its numbers are what they are, and show where it is fragile, plus two live monitors (traffic load and failures). They are the *Insights* tab of the page, the `isfig charts` command and the `Insight` object of the library.
* **Plug-ins**: a plain `.js` file that registers a new network. The same file works in the page, in `isfig` and in Node.

## Install

```
npm install          # fetches playwright-core, used only to drive Chrome
node bin/isfig.js --help
```

Node 16 or newer. `isfig build` also needs Chrome, Chromium or Edge on the machine (it does not download one). `isfig list`, `info`, `export` and `charts` need only Node. To put `isfig` on your path: `npm link`.

Chrome is found automatically in the usual places. Otherwise give it explicitly: `--chrome "/path/to/chrome"` or `ISFIG_CHROME=/path/to/chrome`.

## One command for a whole paper

```
isfig build examples/paper.json -o figures/
```

The description (`examples/paper.json`, explained in `docs/PAPER.md`) lists every figure, panel figure and table, with the formats wanted for each. The command writes the files into `figures/` and a `build-log.txt`. It exits with status 1 if any item failed, so it can sit in a Makefile or CI job:

```
figures: paper.json
	isfig build paper.json -o figures/
```

Every figure is built from a fresh state, so the output does not depend on the order of the list. A typo in the description (an unknown setting, a parameter out of range, a vertex name that does not exist) is an error that names the figure, never a silently different picture. `isfig build paper.json --dry-run` checks the description without starting Chrome.

The same description can be pasted into the page: Export tab, "Paper description". The page returns a ZIP.

## Other commands

```
isfig list                                  every network, its parameters and their ranges
isfig info hypercube n=6 --full             vertices, links, degree, diameter, girth, connectivity, Eulerian, bisection width, fault diameter
isfig export crossed n=5 --format graphml   graphml, mtx, sage, edgelist, dot, json or mpi4py (to standard output, or -o FILE)
```

`--full` adds the bisection width and the fault diameter; for networks of a few thousand vertices that takes longer.

## Eulerian circuits and trails

In the page, the **Cycles** tab says whether the network on screen (with its faults) has an Eulerian circuit, and draws one, or the fewest trails that together use every link once. The links can be numbered in walking order, and for networks with a Hamiltonian decomposition the circuit can be built lap by lap. In a paper description use `"highlight": { "eulerian": true }` (see docs/PAPER.md); in code use `Net.eulerian(g)`.

## Insights: describe, explain, critical, live

In the page, the **Insights** tab (after Analyze) draws charts for the network on screen. They follow the network, its faults (mark some in the Faults tool) and the figure style (Print, Colour, Slide, and the lettering), and update when any of them changes.

| View | What it shows |
|---|---|
| **Describe** | degree, distance and eccentricity distributions, how traffic spreads over vertices and links, link types, clustering, and a distance map |
| **Explain** | why the numbers are what they are: diameter and mean distance against the Moore bound, how the neighbourhood grows hop by hop, how diameter, mean distance and cost scale as the network grows, and traffic by link type; a short plain-language reading goes with it |
| **Critical** | cut vertices and bridges, the vertices and links whose loss hurts most, the link-load curve, how the network degrades under random failures, best-connected-first attacks and a cut-off adversary (who isolates the weakest vertex), and the probability of staying connected |
| **Live** | a *traffic* monitor (a packet simulator whose load you change while it runs; alerts fire when the network saturates) and a *failures* monitor (an adversary removes vertices or links one by one; alerts fire when connectivity, the main part or the distances give way). Both draw on the figure as they run: link heat for traffic, faulty vertices and links for failures |

Every chart has SVG, PNG, PDF and CSV buttons and a table of its numbers; "All as ZIP" saves a whole view. "Shade the figure" colours vertices or links by traffic, or marks cut vertices and bridges. On big networks the distances and loads are estimated from a sample of sources and the page says so.

```
isfig charts hypercube n=6 --view critical -o charts/          SVG and CSV for each chart, a reading on screen
isfig charts dragonfly a=4 h=2 --theme color --formats svg,csv,txt
isfig charts hypercube n=6 --random-v 2 --only attack-share    start from two random faulty vertices
```

Charts can also be an entry of the paper description (`"charts"`, see `docs/PAPER.md`), which adds PDF and PNG files.

## Plug-ins

```
isfig build examples/paper-with-plugin.json --plugin examples/mobius-ladder.plugin.js
```

In the page: Network card, "Load plug-in…". See `docs/PLUGINS.md`. **A plug-in is a program.** It runs with the same access as the page (or, from the command line, as you). Load only files you wrote or trust.

## As a library

```js
const { Net, Insight, build, loadPlugin } = require('interconnect-studio');
const g = build('hypercube', { n: 5 });
const m = Net.runJob('summary', { spec: Net.toSpec(g), opts: { want: { bisect: true, fdiam: true } } });
console.log(m.diameter, m.kappa, m.bisect, m.fdiam);
const r = Insight.dashboard.run(g, { view: 'critical', theme: 'print' });   // r.charts[i].svg / .csv, r.tiles, r.reading
```

`docs/API.md` lists the engine functions and the object `window.InterconnectStudio` that the page offers to scripts.

## Folder

```
bin/isfig.js          the command
lib/index.js          the library
lib/engine.bundle.js  the engine, as shipped in the page
lib/euler.js          Eulerian circuits and trails (copied into the engine and the page)
lib/insight/          the Insights code: analytics, live monitors, charts, dashboard and the page's tab
lib/studio.html       the page (one self-contained file; also usable on its own)
tools/embed-insight.js  copies lib/insight/ into lib/studio.html (run it after changing the sources)
tools/embed-euler.js    copies lib/euler.js into lib/engine.bundle.js and lib/studio.html
docs/                 PAPER.md, API.md, PLUGINS.md
examples/             paper.json, paper-with-plugin.json, mobius-ladder.plugin.js, prism.edges
test/smoke.js         npm test: checks the engine and the plug-in mechanism
test/euler.js         npm test: checks the Eulerian circuits and trails against exhaustive search and all networks
test/insight.js       npm test: checks the analysis, the live monitors, the charts and `isfig charts`
```

## Limits worth knowing

* The page computes everything, so a figure from `isfig` is the figure you would get by hand in the page, with the same defaults.
* Hamiltonian-cycle searches (`highlight.cycle`) have a time limit (20 s by default, `highlight.ms` to change it). If the limit passes without an answer the item fails and says so; that does not prove the cycle does not exist.
* Bisection width and fault diameter are exact for small networks and marked as bounds (≤ or ≥ in the table) when the search had to stop early.
* Networks are limited to 5,040 vertices. The live traffic monitor handles up to 1,536 vertices; the live failure monitor and the other charts handle the full range.
* For networks of more than a few hundred vertices, distances, loads and failure curves come from a sample of sources (the page and the command say so). Cut vertices, bridges and degrees are always exact.
* The failure charts and the live monitors treat the faults marked in the page as already failed, and count new failures on top of them. "Probability of staying connected" is drawn only for a network without faults.

## Development and tests

Run the complete automated test suite from the project root:

```bash
npm test
```

The suite covers the core engine and plug-in mechanism, Insights and chart generation, and Eulerian circuits and trails. To regenerate the embedded browser assets after changing the relevant source modules, run:

```bash
npm run embed
```

Review the generated changes before committing them.

## License and reuse

This version declares `"license": "UNLICENSED"` in `package.json` and does not include an open-source license. Publishing the repository on GitHub does not itself grant permission to reuse, modify, or redistribute the code. A license should be added only after the copyright holder has selected and approved its terms.
