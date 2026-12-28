# timber-frame-build

A static web page that plays the one-person raising of a timber frame in 3D: one rig (quadrants or
the axle rig) raises every bent, front first, then the back and the inner bents from the back forward.
Bents with room go up whole; a bent with no room to lie flat in its bay is framed tilted at 21½°
against brackets on the bent beside it and wound up from there; queens, collars and king posts that
can't go up with their bent go on by post hinge (H). It plans the raise itself from the design,
checks every bent's fit from the rig pivot over the whole wind-up, and shows the loads.

The timber frame designer sends the design in the link: `https://<site>/#d=<payload>`.

## Files

| Path | What it does |
| --- | --- |
| `index.html` | Page, layout and styles; loads three.js 0.160 from jsDelivr |
| `js/app.js` | Loads the design (link, file or sample), wires the controls, draws each frame |
| `js/payload.js` | Decodes and encodes `#d=` links, checks a payload |
| `js/model.js` | Bents and members from a payload: weights, centres of mass, key heights |
| `js/planner.js` | Raise order, how each bent goes up (full, Q1 flat, Q1 tilted), fit checks, loads |
| `js/tiltgeom.js` | Frame tilt (21½°), the brackets, the exact fit check from the rig pivot, the post hinge fit |
| `js/tiltsteps.js` | Steps 1–11 for a bent framed tilted |
| `js/posthinge.js` | Post hinge steps: queens, collar and braces hung and swung up (12–21), the king post (22–26) |
| `js/tiltrig3d.js` | Brackets, straps, tie splice plates and bolts, post hinges (strut channels, trolleys, uprights) |
| `js/timeline.js` | The build as timed steps; state at any moment |
| `js/methods.js` | Raising methods for the end bents: pivot, turning moment, quadrant line, winch, drums |
| `js/methodsteps.js` | Timeline steps for the quadrant, axle and counterweight methods |
| `js/methodrigs.js` | Quadrants, cables, equalizing bar, anchor post and pad, winch, axle and saddles, drums |
| `js/joints.js` | Joints found from the design (tenon owner, mortise receiver, direction); no three.js |
| `js/supports.js` | Carts, outrigger saddles, foot rigs and axle brackets as places a flat bent rests on |
| `js/assembly.js` | Framing order, which way each piece slides onto its tenons, support check and cart loads |
| `js/carts.js` | Draws the carts, outrigger arms, saddles and runway under a flat bent |
| `js/views.js` | View types: exploded joints (tenons, mortises) and the section cut with filled cut faces |
| `js/scene3d.js` | three.js scene, foundation, bent objects and their poses |
| `js/rigs3d.js` | Foot rigs, ropes, slings and guys |
| `designer/show-build.js` | The barn designer's "Show the build" and "Copy build link" buttons (a copy; it lives in the designer's repo) |
| `data/barn-24x36.json` | Starting design for the viewer and the puzzle (24 x 36 frame, 3 bays) |
| `data/barn-24x36.url` | A saved link that opens the viewer on it |
| `tests/plan_check.mjs` | `node tests/plan_check.mjs [file]` prints the plan for a payload |

No build step: put the folder on Cloudflare Pages (connect the GitHub repo, framework "None",
output directory `/`).

## Payload (tf-build v1)

```json
{
  "format": "tf-build", "version": 1, "name": "24 x 36 frame, 3 bays", "units": "in",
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
- `building.sidegirts` (P13): side wall girts between the bents, `{ wall, bay, x, y0, y1, h, t, d, method: "hung" | "plain", tenon }` (`h`: the girt centre, up from the sill top). `building.lowgear` (P15): `rig` or `rack`. `building.collars` (P16): permanent post collars (else the rack rig uses a bolt-on clamp collar).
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

## Raising methods

The Raising method card picks, for each end bent, how it goes up. Interior bents are always lifted
off a standing bent. The choice rides in the payload as `"methods": { "back": "quadrant", ... }`, so
**Copy link** keeps it. The quadrant, axle and counterweight rigs follow the raising project's
design ("IPB for timber frame"): cables leave the bottom of the quadrants and run inboard along the
slab to anchors in it, so nothing needs concrete outside.

| Method | How it turns | Pull |
| --- | --- | --- |
| Tripod and struts | On the foot-rig pins; tripod tackle to 25°, struts and sleds to plumb | Planner's own sums |
| Slide track | On the foot-rig pins; two 12 ft struts from saddle brackets on the tie to carriages in two C6 tracks bolted to the slab, crossbar between them | 5:1 tackle to a winch bolted to the slab at the bent's feet; stop blocks at plumb; raised with queens and collar on |
| Quadrants and equalizer | On the foot-rig pins; 36" quadrants | Cables inboard along the slab to one equalizing bar, 5:1 to the slab winch |
| Axle rig | Three axles 54" above the slab, 18" inboard: 4" centre axle in one capped saddle between the centre post's cheek plates, 5" side axles in saddles 22" inside the outer door posts; feet hang 6" up at plumb | 44" quadrants on the outer brackets, cables 10" above the slab, 4:1; post-foot collars lower the last 6" |
| Axle rig with counterweight | As the axle rig, plus a 6x10 arm, 8 ft, on the centre post's outer face, a 48" platform 84" out and four 55-gal drums (1,840 lb of water) | Drained as it rises to hold about 130 lb on the winch line; the arm lands empty on a pad in a pit outside the door, the pins come out, the winch takes it on to plumb |

Pulls come from the bent's turning moment about its pivot at each angle, divided by the quadrant
radius. With the axle 18" off the bent, it passes its balance point before plumb (about 75° on the
sample); tail lines take it from there, and the plan shows that load. Every method lands each bent
in the same place as the tripod method. The counterweight needs a door opening at the centre of
its end wall; the plan says so when there isn't one.

## View types

- **Build:** the raise as planned.
- **Exploded joints:** each member pulled apart in its bent's plane (slider). Joints come from the
  design: wherever a member's end runs into another there is a tenon (blue, 1-1/2" thick) on the one
  and a mortise (yellow) in the other; seated joints turn green. Post-top and foot tenons with no
  receiving member in the bent show blue. The payload has no pegs, so none are drawn.
- **Section cut:** a cutting plane across the building at any bent line or along it at a wall line
  or the centre, moved with a slider; cut faces are filled solid. **Look at the cut** turns the
  camera to face the cut.

## Step codes

Every step has a code that doesn't change when steps are added elsewhere: bent letter (F front,
B back, 2, 3 ... interior from the front), method letter (T tripod, Q quadrants, A axle rig,
C counterweight, S slide track, N off a standing bent, U queens and collar swung up), a dash,
the stage letter (R rig set up, K assembly, W waiting, L lift, D lower onto the tenons, X standing)
and its count: `FC-L2` is the front bent's second lift step on the counterweight rig. The view's
bottom-right corner shows each bent's method (`B:Q  F:C  2:N`). **Copy issue reference** copies the
code, the time and a link with `&t=` that opens at that moment.

## Assembly on the carts

Every bent is framed flat on the three tie carts: a 36" centre cart under the splice and a 24"
end cart under each queen (72" out when there are none), with outrigger saddles 35" and 70" out
on 84" arms for the queens and collar, on a 6-3/4" sleeper runway. The axle rigs also hold the
posts in their brackets; the other methods hold the corner post feet in the foot rigs. The order
is searched so the fewest pieces drop in from above or hang unsupported; each piece slides home
along its tenons (blue, mortises yellow, green when seated). After every step the load on each
cart is shown (end carts rated 4,000 lb; the centre cart's rating is not set), a piece with
nothing under it flashes red, and the front bent's corner posts, put on by two people while the
door posts are held, show amber (up to 300 lb each).

## Floor mounts

Everything that bears on the floor is bolted to the slab: tripod feet, saddles, slab track,
winch eye plates, and the neighbour-lift winch (in the bay, with the line through a lead block).
What can't be — the guys that hold a standing bent back against an inboard pull, and the
counterweight's landing pad in its pit — flashes red and is listed in the Raising plan.

## Inside bents and phase 2

Inside bents (neither front nor back) are lifted off a standing bent next to them, from a steel
spreader clamped on its queen tops, never from a tripod. Each is raised with every piece that fits
lying flat in its bay. What doesn't fit - pieces reaching too close to the standing bent (often the
queens and collar), its slab posts, and braces into any of those - is phase 2, the second part of
the build, not worked out yet: after the bent stands, a phase 2 step lists those pieces and shows
them in outline where they go. The plan's Waits column counts them. If the corner posts or the tie
don't fit lying flat, the build stops at that bent. (The earlier queen-and-collar swing animation is
no longer used; its code stays in timeline.js for when phase 2 is worked out.)

## Timber blocks under the outer door posts

On a front bent with outer door posts (tripod, quadrant and slide methods), a timber block cut to
height goes under each outer door post near its foot before the end carts straighten and roll home
under the tie. The step gives the cut height (slab to the bent's underside) and the readout shows the
load on the blocks. With the axle or counterweight rig the axle brackets already hold the door posts.

## Assembly Q (front bent door frame)

A bent with a door frame is framed in this order: the centre post, the two door headers and the
two outer door posts go together first as one sub-assembly, "assembly Q", held back from the tie
by the length of the door posts' top tenons plus clearance. Then the two tie halves are brought
together on the carts and the splice plates bolted, and assembly Q is pushed into the tie, every
door post tenon into its tie mortise at once. The rest of the bent is ordered from there.

## Inside bents set back

When an inside bent's corner posts or tie are longer than the clear space to the standing bent it
lies toward, it is framed with its feet set back from its line, into the bay behind it, by as much
as it is short (up to 36"). It is raised off the standing bent as usual, then, plumb and guyed both
ways with the struts unpinned, it is winched along the sills on its foot rigs to its line before the
feet are cranked down. Only a bent that is short by more than that still stops the build.

## Version tag on the scripts

Every script link carries a version tag (`app.js?v=20261218q`, and the same tag on each `import`
between the modules), so a browser or the Cloudflare cache can't keep serving an older copy of one
module next to newer ones. Each release changes the tag.

## Bent assembly puzzle (assemble.html)

`assemble.html` is a drag-and-drop page for working out the order a bent is framed lying flat.
Every timber of the chosen bent starts in a tray under the frame; tap one and then tap its dotted outline
on the frame (it turns green), or drag it there: dropped within 18" of its place it snaps in, sliding the way its tenons let it go home. Joints
turn green when they close, red when the piece can't get in that way (the step says which joints
pull which way), grey while waiting for their other piece. Carts, timber blocks and foot rigs can
be added (they wait in a row at the bottom of the tray, holding nothing, until dragged onto the
frame), dragged and turned, and each bent can keep its own default layout ("Make this the bent's
default"; `js/asm-suptools.js`); each placed piece shows red if nothing holds it (the corner posts always lie on the side sills, the
outer door posts are put in by two people, and braces never need holding), amber if two people
hold it. Pieces that can no longer go in from what is placed are hatched red. An order is saved with the
bent's fingerprint (`bentSig`): after a design change renumbers the bent's pieces, the old order
is set aside and the bent starts fresh, so pieces never get mixed up. "Save progress" keeps a
snapshot of the bent's order under the step code it was saved at (FP12…), in a list to open again
or delete; `js/asm-saves.js`. Once every piece is on the
frame or a bench the tray is put away and the benches move up right under the frame; it comes
back as soon as a piece goes back to it. Two benches, below the pieces tray, each hold one sub-assembly (Q1, Q2… or any name typed
in its box) framed piece by piece, each joint checked against the pieces already on that bench, so
for example the door frame (Q1) and the queens, collar and queen braces (Q2) can be framed at the
same time. A sub-assembly goes into the frame as one, checked against the frame: drag its blue ✥ handle up
onto its outline on the frame (it goes in when close), or tap "Set … into the frame".
"View frame" and "View bench 1/2" zoom to each area. The order is saved
in the browser, listed step by step (tap a step to look back at it), and copied out as text or as
a `tf-order` JSON for the build viewer to take later. It opens the design in its `#d=` link, the
last design opened from a link or file, or `data/barn-24x36.json` (the 24 x 36 barn, 3 bays, with door
post ties). Modules, beside the viewer's in `js/`: `asm-app.js` (page), `asm-check.js` (joint and support
checks), `asm-draw.js` (the SVG plan), `asm-steps.js` (the order replayed), `asm-design.js` (door
post ties, remembered design).
## Building a bent in your puzzle order

The viewer builds a bent in the order worked out for it in the bent assembly puzzle when there is
one (the "Assembly order" card, "Build bents in my puzzle order"). On this site it reads the
puzzle's saved orders straight from the browser; from another device, paste what the puzzle's
"Copy for the viewer (JSON)" copied and tap "Use pasted order". Each piece then slides home the way
the puzzle worked out; a sub-assembly (Q1, Q2…) is framed on a bench just past the bent's tie end
(bench 2 stands 48" higher) and then goes into the frame as one; the carts, blocks and foot rigs
stand where they were put, and the support check is the puzzle's. Pieces the order leaves out are
listed in a step of their own and not put on before the raise. Modules: `js/order.js` (reading
and saving orders), `js/ordersteps.js` (the steps), `js/ordersup3d.js` (the supports in 3D).
Bents with no puzzle order are built in the viewer's own order as before.

## Setups and orders that live in the design

A design from the designer can carry each bent's default supports and its order (`payload.assembly`)
and the design itself (`payload.source`). The puzzle starts a bent from this browser's own default
and order when there is one, else from the design's; the viewer likewise builds in this browser's
puzzle order, else the design's. "Back to the design" in the puzzle's Order card hands them back:
"Copy for the designer" (paste into the designer's File management) or "Download design file" (the
whole design with them in it). `js/asm-designlink.js`.

## Raising apparatus from the design, and its preview
The designer's "Transfer to the build" has a step to choose the raising apparatus: one rig for
the front and back bents (the inner bents are always lifted off the bents already standing).
An accepted choice is kept in the design and sent in the payload as `raise` (the method key) and
`methods: { front, back }`, so the build animation raises those bents with it, and the puzzle
shows it in its status card and keeps it in the design file it downloads. The viewer's raising
method menu starts from it; a change there only lasts while the page is open.

The designer's preview opens this viewer with `&pv=1` after the design in the link
(`js/preview.js`): just the 3D stage and step caption, playing only the raising of the front
and back bents (rig set-up, lift, setting down, standing), over and over. Framing on the carts
and phase 2 are skipped; each bent appears already framed.

## File names, bent codes and order files
Files are named `<size>_<what>_<rig+bent>_<YYMMDD_HHMM>.json` in Eastern time (`js/asm-names.js`):
size as a capital for the width (A = 12 … O = 40 ft) and a lower-case letter for the length
(a = 12 … y = 60 ft), so 24 × 36 is `Gm`; `D` design, `O` order, `P` package; rig `T` tripod and
struts, `Q` quadrants, `S` slide track, `A` axle rig, `W` counterweight. Bents are coded by the rig
letter and the bent number from the front, capitals for the end bents (raised by the rig) and lower
case for the inner bents (lifted off the standing bents): `A1 a2 a3 A4`. The puzzle's bent menu
shows these codes.

"Save this bent's order file" (`js/asm-orderfile.js`) saves one bent's order as
`Gm_O_A1_YYMMDD_HHMM.json`: a tf-order with its steps (support moves included), its support layout,
its code, the rig and its pieces' fingerprint. It's only allowed once a rig has been accepted in
the designer. "Open an order file" puts one back on its bent (same design, same pieces), and the
build viewer takes it in its paste box. "Download design file" is named `Gm_D_A_YYMMDD_HHMM.json`.

## Assembly and raising plan (December 22 punch list)
- **King posts are bent parts.** The designer sends each bent's king post (kind `kingpost`,
  standing on the collar's top face, 4" tenon down into it). The puzzle shows it in the tray and
  puts a "king post block" under its head in the default supports; the viewer counts its weight and
  frames it last on the carts, on a block under its head (`kingBlock` in `js/supports.js`).
- **Inner bents** (`layOut` in `js/planner.js`) are framed lying whichever way raises clear of the
  bents already standing: the fewest pieces left out, then the least setback. Their centre (slab)
  post is stood first and braced; the bent rides 7½" up on its foot rigs (3½" over that post's
  tenon at plumb) and is lowered onto it, corner stubs and centre tenon together; the centre braces
  go in after. Their king post went on by hinge once the bent stood (since replaced by the post hinge, `js/posthinge.js`): pivot
  shoe pin 5" above the collar, swung 180° over it, cranked down 5" onto its tenon, pegged.
- **The queen-and-collar unit raise is back on** for a bent whose queens and collar couldn't go up
  with it; its king post follows by hinge.
- **Slide track, two stages** (`js/methods.js`): struts on the tie brackets to 51°, a 12 ft
  holding strut on each corner post (116" up, to a slab eye plate), struts re-pinned on brackets
  low on the corner posts (as low as keeps stage 2 within 2,000 lb a strut), on to plumb, an
  outside guy as the stop. The tracks are as long as the carriages actually travel, about 14′ 9″,
  and are moved to the other end bent, then lifted out, before the inner bents.
- **Puzzle benches** take supports: one set down in a bench's area holds that bench's pieces, which
  get the support check and loads (`js/asm-bench.js`).

## The raising apparatus is the design's
The viewer lists the rig accepted in the designer and offers no choice. Two rigs: quadrants (Q) and
the axle rig (A); the tripod, slide track and counterweight rig are gone. A design with no rig (or a
removed one) says so and the build stops at its first bent. The puzzle saves the rig with each bent's
order, and the viewer flags an order made under a different rig. The starting design
`data/barn-24x36.json` and `data/barn-24x36.url` carry the quadrants, with three equal 12′ bays
(24 x 36 overall).

## Raising plan (2026-12-24)
- **One rig raises every bent.** Order: the front bent first, lying inward; then the back bent and
  the inner bents from the back forward, each lying toward the front bent. No setbacks; nothing is
  lifted off a standing bent (`js/planner.js`).
- **Each bent goes up with every piece that fits lying flat**, its centre post included: the foot
  swings down onto the slab as it rises and is lowered with the other feet. Pieces that don't fit go
  on after it stands, with a standing bent each side: Q2 by unit raise (U, spreaders on the bents each
  side), the king post by hinge (H, a hand tackle from each neighbour's king post top: the near one
  lifts until its line runs through the hinge, the far one finishes).
- **Fit check per bent**, shown in the Raising method card: floor (✓, ⚠ tight with under 4″ spare, ✗),
  the compact floor gear (equalizer 30″ out for quadrants, 18″ for the axle rig; eye plate 111″) on
  the slab and clear of standing bents, loads against the standard ratings (2,000 lb winch; 1/2″ rope
  for quadrants, 7/16″ for the axle rig; 5-ton blocks and eye plate; 3,000 lb holding-back line), and
  room for the centre post's foot to swing. A ✗ stops the build at that bent and lists the rigs that
  raise every bent.
- **Step codes** are all capitals: rig letter and bent number (front = 1), then the stage and count:
  `Q1-K3`, `Q2-U4`, `Q2-H2`, `ALL-X1`. The puzzle's steps read `Q2-P6`.
- **Puzzle "After raising" field**: drag a piece onto it, or tap a piece and then the field, and choose
  H, U, P or D (only the methods that suit the piece). Pieces the plan says won't fit lying flat flash
  red on the frame with their numbers. The order file carries `{ after, how }` steps
  (`js/asm-after.js`); a bent reaching past the slab shows the post height from grade.
- **Preview** (`&pv=1`) plays the raising of every bent and tags the fit: `Q1 ✓  Q4 ✓  Q3 ✓  Q2 ⚠`.

## Frame tilt and post hinges (2026-12-26)
- **Order and how each bent goes up** (`js/planner.js`): front, back, then the inner bents from the back
  forward (front, back, bent 3, bent 2 in three bays). Each bent goes up **full** (framed whole on the
  slab) when every piece fits; else **flat** (its Q1 framed flat, the queens, collar, their braces and the
  king post on by post hinge once every bent stands); else, when it lies toward the bent right beside
  it, **tilt**: its Q1 framed tilted at 21½° against brackets on that bent, then post hinges.
- **No staging.** A tilted bent is held only by the rig at its feet and the brackets on the bent it leans
  on (`brackets()` in `js/tiltgeom.js`): two corner beds 10″ inboard of that bent's corner posts, sloped
  at 21½° with a threaded-rod pusher, each on an arm and knee strut, an upper clamp for the arm and a
  lower clamp for the strut foot on each corner post; an eyelet arm on its centre post with a tension
  rod above it; ratchet straps. The eyelet arm and tension rod come off before the wind-up.
- **Bent 2's sequence** (`js/tiltsteps.js`, `js/posthinge.js`), 26 steps: 1 tie halves spliced on the
  slab (permanent ⅜″ × 7″ × 36″ plates both faces, eight ¾″ bolts drawn purple); 2 hoisted on two lines
  to the corner beds, ridden up 12″ to the rest place, strapped; 3 centre post and braces raised through
  the eyelet; 4 tie let down 12″ onto them; 5–6 corner posts swung up to 21½°, 14″ outboard; 7 knee
  braces into the tie, strapped; 8 corner posts pushed 14″ inboard; 9 plates off, pegs, plates on;
  10 eyelet arm and tension rod off, lines and straps off, wound up to plumb, let down 5½″; 11 corner
  beds and clamps off; 12 post hinges on, the right one rolled 5″ out; 13 left queen hung foot-up behind
  the tie; 14 right queen; 15 braces into the collar on the slab; 16 collar up on two tackles; 17 collar into the left
  queen; 18 right hinge rolled in and locked; 19 pegged while hanging; 20 swung up 180° and dropped
  4½″; 21 post hinges off; 22 post hinge on the collar; 23 king post hung foot-up; 24 swung 180°;
  25 dropped 4½″ and pegged; 26 off. Pieces turn in the bent's (u, v) plane (`rot` in the state).
- **Post hinge (H)** everywhere, replacing the two-tackle hinge and the unit raise (U is gone): a carriage
  on four roller trolleys in two 1⅝″ strut channels under the tie (5″ of travel, lock pin at home and
  at 5″), J-slot uprights, L side plates on the post foot, a D pin 4½″ above the tie top that drops
  4½″ at plumb. The post hangs on the side away from the bent's lie and swings over that side.
- **Fit checks** per bent: the exact fit check from the rig pivot (`sweepCheck`): side profiles (a brace
  in six pieces) turned about the pivot from where the bent lies to plumb and let down, measured at
  every degree against every standing bent and bracket sharing its width across the building; under
  4″ is ⚠, touching ✗. A tilted bent also shows its gap where it lies. Post hinge fit (`hingeFit`): a
  post's length from the pin plus 6″ must be less than the clear bay it swings through.
- **Gear list** in the Raising method card: the post hinges and the frame-tilt brackets when needed.
- **Puzzle**: H is the only method for the queens, collar, their braces and the king post (built
  hanging); a tilted bent says its Q1 follows the fixed sequence.

## Snatch block floor gear and king posts by post hinge (2026-12-26, P1 and P2)
- **P1** (`gearLayout()` in `js/planner.js`, `js/methodrigs.js`): where the winch 12″ beyond the eye plate would be off
  the slab or within 6″ of a standing bent, a 2-ton snatch block on the eye plate turns the line back and the winch is
  bolted to the slab between the plate and the rig, 18″ off the centre line, 5″ to 25″ from the plate. The equalizer
  passes beside it. The eye plate's load check adds the winch line. On the 24 x 36 this applies to bent 2 on both rigs.
- **P2** (`layOut()`): a full bent under 4″ from the bent ahead is tried again without its king post; if that clears
  4″ it goes up whole less the king post ("fullk"), and the king post goes on by post hinge once every bent stands.
  On the 24 x 36 this applies to bent 3 on the axle rig (1.25″ whole).

## Side girts hung during the raises, and the rack-and-pinion lowering (2026-12-27, P13 and P15)

`js/girthang.js`. The bents go up back to front, so the side girts of each bay from bay 2 back are
hung on the bent behind once it stands (step code stage G): back tenons into its posts, front ends
on adjustable shores set as high as the bent ahead still has to drop (5½″ quadrants, 6″ axles). The
bent ahead comes up plumb over the tenons, and letting it down onto its sills carries the girt ends
down to level (the drawing follows the bent's drop). Then "side girts seated; shores out; pegged".
Bay 1 goes in after every bent stands: each girt's back tenon into bent 2 tipped 18°, swung down,
then a 1″ × 4½″ × 15″ loose tenon driven through each front corner post. Girts the designer sends
as `plain` go in at the end. The gear list adds the girt shores. With `building.lowgear` `rack`,
the lowering steps and the gear list name the rack-and-pinion rig instead of the rig's own gear.

## Bent 2 one tie half at a time, and issues in red and yellow (2026-12-27, P16 and P17)

- **Frame tilt** (`tiltsteps.js`): each tie half goes up on its own upper line from the bent it leans
  toward and rests on its corner bed; the lines stay on through the framing; step 4 lets both halves down
  onto the centre post, pegs it and bolts the splice plates; step 9 pegs the rest; the upper lines are
  slacked as the wind-up starts and come off at about 35°. A bent whose `tiejoin` is `butt` can't be framed
  this way: step 1 is then an issue.
- **Splice plates** are drawn, and named in the assembly steps, only for bents whose tie is spliced.
- **Issues** (`issues.js`): a piece that can't go in, nothing under a piece, a bent the rig can't raise, an
  unjoined tie, or a joint the designer's check fails. Playback pauses there, the pieces flash red and the
  step is red in the list; Play carries on to the next. Joints at their limit flash yellow from the step
  they go in, without pausing, and that step is marked yellow.
