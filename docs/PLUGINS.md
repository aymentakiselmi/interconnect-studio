# Plug-ins: adding your own network

A plug-in is one JavaScript file that calls `InterconnectStudio.registerNetwork({...})`. After that the network is in the library like a built-in one: all layouts, metrics, fault experiments, cycle search, comparison tables, exports and `isfig` work with it.

**A plug-in is a program.** In the page it runs with the same access as the page itself; from the command line it runs as you. Load only files you wrote or trust. The page shows the program text and asks before it runs it.

## Example

`examples/mobius-ladder.plugin.js`:

```js
InterconnectStudio.registerNetwork({
  id: 'mobladder',
  name: 'Möbius ladder',
  group: 'My networks',
  params: [{ k: 'n', label: 'Half length n', min: 3, max: 64, def: 8, step: 1 }],
  size: function (p) { return 2 * p.n; },
  title: function (p) { return { name: 'Möbius ladder', base: 'M', sub: String(p.n) }; },
  layouts: ['circular'],
  gen: function (p) {
    var N = 2 * p.n, edges = [], i;
    for (i = 0; i < N; i++) edges.push([i, (i + 1) % N, 0]);      // rim, kind 0
    for (i = 0; i < p.n; i++) edges.push([i, i + p.n, 1]);        // rungs, kind 1
    return { N: N, edges: edges, kinds: [{ name: 'rim' }, { name: 'rung' }] };
  }
});
```

Use it:

* page: Network card, **Load plug-in…**, choose the file, read the text, press **Run it**;
* command line: `isfig build paper.json --plugin mobius-ladder.plugin.js` (also `list`, `info`, `export`);
* Node: `require('interconnect-studio').loadPlugin('mobius-ladder.plugin.js')`;
* a saved session that uses a plug-in network says "load the plug-in first" until you do.

## The definition

| Field | Needed | Meaning |
|---|---|---|
| `id` | yes | letters, digits, `-` and `_`, starting with a letter, at most 32 characters; must not be the id of a built-in network (registering the same plug-in id again replaces it) |
| `gen(p)` | yes | builds the network for the parameter values `p` (an object); returns the graph, below |
| `name` | | the name in the library (default: the id) |
| `params` | | list of `{ k, label, min, max, def, step }`; `k` is the key in `p`. Without `params` the network has no parameter |
| `size(p)` | | number of vertices for `p`, used for the size line and for choosing a layout. Default: the engine builds the network once and counts |
| `group` | | library section (default "Plug-ins") |
| `title(p)` | | the symbol in captions: `{ name, base, sub, sup }` or `{ base, text }`; the figure caption reads "name base_sub" |
| `ref`, `desc`, `formula` | | short reference text, description, and `{ N, deg, diam }` closed forms shown in the properties panel |
| `layouts` | | list of layout ids (`circular`, `concentric`, `force`, `cube`, `levels`, `grid`, `groups`, `hier`, `tree`, …). Default: `circular`, `concentric`, `force`. Use `cube` only when the vertices carry bit labels (see `bits`) |

`gen(p)` returns:

```js
{ N: 16,                       // number of vertices, 1 to 5040
  edges: [[0, 1], [1, 2, 1]],  // links as [u, v] or [u, v, kind]; vertices are 0 .. N-1; kind is 0, 1, 2, … (default 0)
  kinds: [{ name: 'rim' }, { name: 'rung' }],  // names of the kinds (optional; used by "By dimension / type" edges)
  labels: ['a', 'b', …],       // one text per vertex (optional; default the numbers, or binary words when bits is given)
  bits: 4,                     // optional: vertices are 4-bit words; enables the cube layout and binary labels
  val: [ … ],                  // optional: the word of each vertex (default: the vertex number)
  coords: [ … ],               // optional: one array of digits per vertex (grid and layered layouts)
  meta: { }                    // optional
}
```

Repeated links and loops are removed by the engine.

## What is checked

When you register, the engine builds the network once with the default parameters. If anything is wrong the registration fails with a message that names the network and the problem (a link end outside 0…N-1, labels of the wrong count, too many vertices, a bad id), and nothing is left half registered. Errors thrown from `gen(p)` later (for example for a parameter combination you did not allow) reach the figure or table that asked for it.

Keep `gen` a pure function of `p`: the page runs analyses in background workers that receive the built graph, not your code.

## Tips

* Bit-labelled networks (`bits`) get the cube layout, 3-D view and prefix colouring for free.
* Give `min` and `max` that you have tried. Very large parameters make slow figures.
* A plug-in file may register several networks, and may call `InterconnectStudio.unregisterNetwork(id)`.
* In the page the object `InterconnectStudio` also offers `set`, `export`, `table`, `panels` and `run` (see `API.md`).
