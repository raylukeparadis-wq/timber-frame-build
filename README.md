# timber-frame-build

A static web page that plays the one-person raising of a timber frame in 3D: for each bent, the
slide base on the side sills, the lift (tripod for end bents, a tackle off a standing neighbour for
interior bents), struts and sleds to plumb, the foot rigs cranking it down onto its tenons, and,
where a bent lies too close to a standing one, its queens and collar framed on the slab and swung up
on the foot rigs clamped to its tie. It plans the raise itself from the design and shows the loads.

The timber frame designer sends the design in the link: `https://<site>/#d=<payload>`.

## Files

| Path | What it does |
| --- | --- |
| `index.html` | Page, layout and styles; loads three.js 0.160 from jsDelivr |
| `js/app.js` | Loads the design (link, file or sample), wires the controls, draws each frame |
| `js/payload.js` | Decodes and encodes `#d=` links, checks a payload |
| `js/model.js` | Bents and members from a payload: weights, centres of mass, key heights |
| `js/planner.js` | Raise order, lie side, lift, what waits, slide-rig layout, loads |
| `js/timeline.js` | The build as timed steps; state at any moment |
| `js/scene3d.js` | three.js scene, foundation, bent objects and their poses |
| `js/rigs3d.js` | Cants, sleds, struts, foot rigs, tripod, spreaders, ropes, queen-unit rigs |
| `designer/show-build.js` | The barn designer's "Show the build" and "Copy build link" buttons (a copy; it lives in the designer's repo) |
| `data/barn-24x24.json` | Sample design (24 x 24 barn, 2 bays, TFX1 cut sheet) |
| `tests/plan_check.mjs` | `node tests/plan_check.mjs [file]` prints the plan for a payload |

No build step: put the folder on Cloudflare Pages (connect the GitHub repo, framework "None",
output directory `/`).

## Payload (tf-build v1)

```json
{
  "format": "tf-build", "version": 1, "name": "24 x 24 barn, 2 bays", "units": "in",
  "building": { "width": 288, "length": 288, "bays": 2, "sill": 34, "sillSection": [10, 8],
                "wall": { "thick": 10, "footing": 32 },
                "walls": { "left": true, "right": true, "back": true, "front": [[-139, -106], [106, 139]] } },
  "species": { "ewp": { "name": "eastern white pine", "pcf": 36 }, "oak": { "name": "white oak", "pcf": 62 } },
  "bents": [ { "name": "front", "y": 0, "members": [ ... ] } ]
}
```

- Building: `x` across (posts at ±width/2), `y` along the building (front bent line 0), `z` up from
  the slab. `sill` is the sill top above the slab. `walls.front` lists front wall stubs as x ranges.
- Bent: `y` is its line. Member coordinates: `x` across, `u` up from the sill top, `v` through the
  bent. Any number of bents, any spacing.
- Box member: `{ "id", "kind", "x0","x1","u0","u1","v0","v1", "sp" }`, plus `tenonUp` / `tenonDown`.
- Brace: `{ "id", "kind": "brace" | "qbrace", "a": [x, u], "b": [x, u], "t", "d", "v0", "v1", "sp" }`.
- Kinds: `post` (`role`: `corner` for the two wall posts, anything else for interior or door posts;
  `foot`: `sill` | `slab`), `tie` (one or more pieces), `queen`, `collar`, `brace`, `qbrace`,
  `header`, `girt`.
- The payload is the design only. The viewer decides the raising.

The barn designer builds the payload in `show-build.js` (`makeBuildPayload()`) from its own member
list `M` and foundation (`foundLevels()`, `foundGaps()`): every member in each bent's plane that goes
up with the bent - wall, interior, end wall and door posts, tie sections, headers, queen posts,
collars, girts and knee braces. Roof members go on after the bents and are left out.
`export_build_payload.py` in the Python project writes the sample from `frame_design.py`.

Not handled yet: doubled (back-to-back) bents, lofts and floor beams, gambrel upper queens,
the breezeway.

## Planning rules

- Order: back bent, front bent, then interior bents from the front toward the back.
- End bents lie inward and are lifted from a tripod bolted to a pad in the bay they lie over.
- Interior bents lie toward the front and are lifted off the standing bent there, from a spreader
  across its queen tops.
- A bent whose flat reach is closer than 4" to a standing bent goes up without its queens, collar
  and queen braces; they go up afterwards as one unit on the foot rigs clamped to its tie, once
  both neighbours have queens up.
- Slab posts of a bent lifted off a neighbour are walked in at plumb, before it is cranked down.
- Struts and sleds are laid out by search: bracket height and sled start that reach plumb with the
  sled stop at least 30" from the hinge, on cants that fit (16 ft at most), with the least pull.

Loads use green timber weights only. Have an engineer confirm them.
