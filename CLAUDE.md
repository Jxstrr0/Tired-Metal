# Notes for Claude

Tired Metal: run an airline, design the planes it flies, and look after the metal as it wears out.
Kelbo's game (Longlight Interactive). Kelbo's own ideas are the quoted lines at the top of `HANDOFF.md`.

## Rules

- **Every merge goes live.** GitHub Pages serves `main` as it is at https://tiredmetal.longlight.games/. It's in development, and
  on longlight.games for everyone since 26 December 2026 (Kelbo), so search engines may list it.
- **Raise the version in `src/version.js` in every pull request that changes the game**: `Major.Minor.Patch.Build`, so usually
  the last number. That makes the release, and tells people with the game open that there's a new one. Docs and tools don't need it.
- **Merge on green.** Work on a branch, open a pull request, and merge once **Check** passes. Never push to `main`.
- **The polish pass is on.** Anything that changes how the game looks goes into a shared branch, not `main`. Read `docs/POLISH.md`.
- **Static only.** Plain HTML, CSS and JavaScript modules. No framework, build step or packages. No outside files at
  runtime: three.js is in `vendor/`, fonts in `fonts/`. The page may only talk to the addresses in the policy at the top of
  `index.html`, which are Longlight's own services. The check fails if it asks for anything else.
- Made for one thumb on an upright iPhone (it must fit 360 px wide). Playing within seconds. No waiting in real time.
- Keep numbers short and out of tables. Canadian spelling. Nobody dies: pilots parachute, damaged planes get down.
- Use the name Kelbo only, and no secrets or personal details: the repo is public.
- **Before naming anything new**, look in section 8 of `docs/LONGLIGHT-STUDIO.md`, so two Longlight games don't share a name. That
  file is a copy: Kelbo.Website's `.github/` has the real one.
- Kelbo is a beginner+ coder who reads on a phone. Clear names, short functions, a comment where it isn't obvious.

## Where things live

`src/sim/` is the rules. **Nothing in there draws or touches the page**, so it can be tested and simulated.

| File | What it does | Who changes it |
|---|---|---|
| `sim/places.js` | the places and what each asks for | routes and airfields |
| `sim/fit.js` | can this design fly there? One rule per reason | plane engineering; places add rules |
| `sim/design.js` | a design's fields, the ways to build a frame, and `stats()` | plane engineering |
| `sim/project.js` | drawn versus real: families of planes, what you know so far, engineering cost | plane engineering |
| `sim/lessons.js`, `screens/lesson.js` | why a check failed, and the smallest changes that fix it | plane engineering |
| `sim/trim.js` | a big plane with more than it needs: fewer or smaller engines, a lighter frame | plane engineering |
| `sim/engine-out.js` | engines that quit in service | plane engineering |
| `sim/parts.js` | every engine, wing, tip, skin and cockpit, and its numbers | tech tree and eras |
| `sim/tech.js` | the tech tree, `limits()`, `choices()`, refits | tech tree and eras |
| `sim/works.js` | inventions as projects: starting one, paying for it in parts, holding it, finishing it | tech tree and eras |
| `sim/moments.js` | what comes along in each year for everybody, to see whether the big moments are spread out | tech tree and eras |
| `sim/current.js` | which engines are new, current or out of date, and what the rivals fly | tech tree and eras |
| `sim/eras.js` | the span of years, fuel, crowds, fares, loans, news: `market(game, year)` | tech tree and eras |
| `sim/economy.js` | one plane's year on one route, resale, worth | tech tree and eras |
| `sim/manage.js` | who flies where, how hard, standby planes, hangars, the year's forecast | airline management |
| `sim/books.js`, `sim/spent.js` | what each plane and the whole airline earn and cost in a year; what you spent on top of flying, this year and last | airline management |
| `screens/fleet.js`, `screens/bank.js` | every plane on one list, lined up by route, earnings, costs or wear; where the money goes | airline management |
| `sim/change.js`, `screens/why.js` | why a route makes more or less than last year: the sums, and the words | airline management |
| `sim/names.js` | what planes are called | airline management |
| `sim/cheapest.js` | the cheapest plane you could still build. No planes and less than that, bank credit included, is going broke: `broke()` in `sim/bank.js` (Kelbo, 26 December 2026). A new way to pay with no planes goes through `payFor()` (`screens/end.js`), which asks first when it would end the airline | airline management |
| `sim/licences.js` | what other airlines pay to use your inventions | airline management |
| `sim/bank.js`, `sim/contracts.js` | the loan; jobs people pay for, each one a design brief | airline management |
| `sim/overhaul.js`, `screens/overhaul.js` | one visit to the hangar for a plane you own: new metal, new parts, or both | airline management |
| `sim/shelf.js`, `screens/factory.js` | every design you've built; the factory, one design's page, and the switch between the two sides | plane engineering |
| `sim/rivals.js`, `screens/rival.js` | the other airlines: who comes where, and the share of the crowd each takes | rivals |
| `sim/companies.js`, `screens/ranks.js` | how big every airline is and who's the biggest: the score, the rivals as companies, the ranking, the size graph | the ending |
| `sim/sales.js`, `screens/order.js` | rivals asking for planes, selling them your designs, and what happens if those crack | rivals |
| `sim/goals.js`, `screens/goals.js` | what to aim for next, what's been reached | the build thread; any subject can add a goal |
| `sim/step.js`, `sim/aim.js`, `sim/sketch.js` | the next step for an airline with up to five planes, what it's saving for, and what it takes to start at a place; a rough plane for any place, its cost and what it earns | airline management |
| `sim/upgrade.js` | what an invention would do for the planes you own, what fitting it costs, and what the bank would lend for it | airline management |
| `sim/desk.js`, `screens/upkeep.js` | the three things that most need the player this year; every plane that needs work, in one place | airline management; any subject can add a line |
| `sim/wear.js`, `sim/fatigue.js` | storms; the six joints that crack, why, and how fast | metal fatigue |
| `sim/finding.js`, `sim/repairs.js` | who knows about which crack; drill, patch, rebuild | metal fatigue |
| `screens/inspect.js`, `screens/cracks.js` | looking a plane over by hand; what to do about a crack | metal fatigue |
| `sim/year.js`, `sim/calendar.js` | flies half a year, in named steps; which flight comes next | shared: add a step, keep it short |
| `screens/season.js` | busy and quiet halves of the year, in words | routes and airfields |
| `sim/matters.js`, `screens/run.js` | Skip ahead: what's worth stopping for, and the strip and screen you see while seasons go by | airline management; any subject can add a reason |
| `sim/career.js`, `screens/end.js` | what every year and design did, and the look back at the end | the build thread |
| `sim/airline.js` | the saved airline, buying, the dice | shared: add a field with a default |
| `sim/parts.js` `STORES`, `models/later.bin.gz`, `tools/planes/later.py` | the years after oil: batteries, hydrogen, and the plane parts for them | tech tree and eras |
| `tools/planes/`, `models/`, `textures/plane-*` | the scripts that make plane parts in Blender and paint the wear, and the files they make | planes for every era |
| `view/plane.js`, `view/plane/` | the 3D plane, one file per kind of part; `paint.js` draws livery, windows, rivets, dirt | planes for every era |
| `sound.js`, `sound/engines.js` | every sound effect, made in code; one voice per engine id | planes for every era |
| `music.js`, `music/`, `tools/music/` | which piece plays where, the three pieces, and the script that makes them repeat | the build thread |
| `view/strip.js` | dresses one scene for each airfield, and its weather | the world thread |
| `view/world/` | what airfields are made of: `places.js` how each one looks, `plan.js` where everything stands, `land.js` hills and ground, `buildings.js`, `trees.js`, `runway.js`, `water.js`, `sky.js` | the world thread |
| `tools/world/`, `textures/world/` | the scripts that make the ground, shadows, skies, trees and walls in Blender, and the pictures they make | the world thread |
| `view/world/grass.js` | tufts of grass that follow the camera; `wash` blows them flat behind a propeller | the visual pass |
| `play/smoke.js`, `play/wash.js`, `view/billows.js` | every puff of smoke, dust and cloud (one draw call for the lot); what a plane does to the air and ground: dust, tire smoke, vapour, spray, lights | the visual pass |
| `view/trail.js`, `view/glints.js`, `view/world/airliner.js` | thin white trails, points of light, parked airliners at the big airports | the visual pass |
| `view/map.js`, `view/world/country.js`, `view/kit.js` | the route map, the country on it with a town for each place, shared 3D pieces | the world thread |
| `view/world/town.js` | downtowns, rows of homes, bridges, terminals, for places and for the map | the world thread |
| `view/world/towers.js`, `castle.js`, `suburb.js`, `crofts.js`, `birds.js` | office towers and hotels; Far Shore's castle; streets that bend and their homes; small island farms; gulls | the world thread |
| `view/light.js` | the light everywhere: sun, sky light, fog, tone mapping, reflections. Nothing else makes its own | the world thread |
| `view/hangar.js` | the hangar, for looking planes over and behind the start page | the world thread |
| `view/cracks.js`, `play/hangar.js` | cracks and patches on the plane, and walking around it in the hangar | metal fatigue |
| `play/` | the stage, camera, effects, flights, how a place can end one (`endings.js`), the fleet on the map | flights: plane engineering; endings: routes and airfields |
| `play/flight.js`, `landing.js`, `storm.js`, `chase.js` | what a flight does from moment to moment, coming in to land, the storm ride, and the camera that follows | flight physics |
| `play/physics/` | how things move: `craft.js` how a design handles, `air.js` flying and wings that bend, `legs.js` the landing gear, `body.js` a solid thing that falls and lands, `shapes.js` what each piece weighs and where it touches | flight physics |
| `play/wreck.js`, `view/plane/break.js` | taking a plane apart, and what the pieces do next | flight physics |
| `screens/` | one file per screen | whoever owns the subject |
| `css/style.css`, `css/airline.css`, `ui/icons.js`, `ui/stripes.js`, `play/portrait.js` | the look: colours, type, buttons, icons, stripes and bars, side-on pictures of planes | the interface thread |
| `ui/sheet.js`, `state.js`, `main.js` | the page, what's going on now, the start | the build thread |
| `screens/trail.js` | where Back goes, from any screen | the build thread |
| `screens/map.js` | the Map button's screen: every route on the map, from the airline or the design screen, before you pick one | airline management |
| `screens/menu.js`, `screens/saves.js`, `css/menu.css` | the start page, Settings, Help, and the Saves screen | start page and settings |
| `play/start.js` | the start page's view: your newest plane parked in the hangar, with its own camera. Call `leaveStart()` before going anywhere else | start page and settings |
| `prefs.js` | what the player picked in Settings, handed to the part of the game each choice changes | start page and settings |
| `site/` | everything that ties it to longlight.games (below) | the launch thread |
| `version.js`, `boot.js`, `sw.js`, `manifest.webmanifest`, `icons/` | the version, what to say if it won't start, playing offline | the launch thread |
| `save.js`, `cloud.js`, `audio.js`, `phone.js`, `play/stage.js`, `play/camera.js`, `play/wake.js`, `play/pace.js`, `play/ready.js`, `play/cut.js`, `play/thumb.js`, `load.js` | saves, starting and stopping sound, speed | saves, speed and sound |

## The shared shapes

- **A design** (`sim/design.js`, `DEFAULTS`): plain data. A new field needs a default there that means "like before".
- **The airline** (`sim/airline.js`): a new field needs a default in `newGame()`. A plane has `id`, `d`, `mk`, `built`,
  `route` (a place's id, or null when parked), `out`. Old saves must load, and there's a test for it.
- **Metal.** `metal(p)` (`sim/fatigue.js`) holds each joint of a plane: how worn, how long its crack is, whether anyone
  has found it. Read it through that function, which fills it in for old saves. Show the player only what's been found:
  `worry(game, p)` and `hasKnownCrack(p)` are safe. `p.tired` is just the worst of it, for the paint and the wear bar.
- **Blender's parts** (`view/plane/models.js`): `part('cowl_t80')` hands you points, triangles, what each point is made of and
  how open it is to the sky, or nothing until the file has loaded, so always keep a simple shape to fall back on. The game puts parts
  together and stretches them to the design. Wings, tail and the tube of the body are made in code, with small Blender parts set into
  their skin by `hang()` (`view/plane/bits.js`), so they bend with the wing and cost no extra draw call. To change a part, edit its
  script in `tools/planes/` and run `python tools/planes/make.py` (`wear.py` for the dirt, chips and dents). Never edit the files they make. Jets are in a
  file of their own (`loadJets()`), because nobody can build one in the first years.
  The parts for the years after oil are in a third one (`loadLater()`), and `usesLater(d)` (`view/plane/shape.js`) says if a design needs them.
- **Engines have to fit** (`placeEngines()` and `thirdEngine()`, `view/plane/shape.js`): three or four are each drawn smaller than one of two, and
  they shrink before they touch the body or each other. The third jet stands on the roof in a longer cover, with the fin on top of it. `tests/engines.test.mjs` checks it.
- **The plane model** (`buildPlane(d, mk, tired, opts)`): `bend`, `stress`, `flaps`, `gearUp`, `spin`, `steer` (the controls) and `roll` (the wheels) move it; `breakWing(i)` and
  `breakBody()` hand you loose pieces to throw; `spots` are the places metal cracks. The map uses
  `buildLittlePlane` (`view/plane/little.js`), one shape per design. Everything built needs a `dispose()`.
- **Ids are for ever.** Saves point at places, engines and tech by id.
- **A design is a drawing, a plane is real.** `d.off` is how the real one differs, and `stats()` uses it. Before a test the
  player doesn't know it, so screens about a new design show `guess()` or `likely()` (`sim/project.js`), never `stats()`.
  Call `trueTo(game, d)` after changing the engine on a real plane. Planes with the same `d.fam` are versions of one plane.
- **Two flights a year** (`sim/calendar.js`): spring and fall, with a stop at the airline screen before each. Prices, forecasts and every
  "a year" on a screen are still for a whole year. `forecast(game, year, places, FLIGHT)` gives just the next flight. `game.spring` holds what
  the first one brought, and is null before it. `p.out` is in years, so ask `awayFor(p)` how much of a flight a plane misses. News, offers,
  rivals, goals and the report come once a year, after the fall flight. The stop in summer has no report and no news card.
- Random things in the rules use `roll(game)`, never `Math.random()`, so a reload doesn't change your luck.

## Skip ahead

Kelbo (1 Jan 2027): the balance is fine but "the pacing just feels weird". Skip ahead flies one season after another until something matters.

- **The reasons to stop** are `STOPS` (`sim/matters.js`). Each hands back `{ key, title, words }`. A run stops only for a key it hasn't seen, so what you
  already knew about never stops it. `small: true` waits for a better reason, and `few: true` takes three together (new inventions you can afford).
- **A new thing the player might act on needs a reason there**, or a run flies past it. Anything in `desk()` is already looked at (`needs`). News nobody
  can act on goes in `passing()`: it's told when the run stops, and never stops it.
- Before adding one, count: `SKIP=on STYLE=lab UNTIL=2050 node tools/newcomer.mjs` prints how many seasons a run lasts and why it stops. A small airline gets
  about 3, or about 2 when it puts everything into inventions (half its stops are one that's ready), and one with 4 to 8 planes about 2. With 40
  planes it stops nearly every season, mostly for cracks. Under 1.75 for a small airline is too few.
- A finished invention stops a run by itself only when it's an engine, or when nothing else is being worked on.
- Looking for a reason never changes anything: no `roll()`, and cracks are read with `wouldHear()`, which leaves the complaint for the airline screen.

## The seasons

Kelbo (1 Jan 2027) said yes to spring and fall that ask for different things. It's kept light: nothing has to be done twice a year.

- **The spring flight is winter and spring, the fall one summer and fall.** `swing` on a place (`sim/places.js`) is how much busier its busy half is: above 0 in
  summer, below 0 in winter. Read it through `crowdIn()`, `fareIn()`, `busyIn()` and `flyingIn()`, with `isFall(game)`.
- `forecast(game)` is the mean of both halves, and `forecast(game, year, places, FLIGHT)` is the next flight, in its own half. For the other half, pass
  `{ ...game, spring: {} }` (fall) or `spring: null`.
- **Dearer tickets in the busy half** (a quarter of the swing) make up for the people a full plane leaves behind. At half the swing, skilled airlines were a third richer by 2005.
- **Icebound** has all its open time in the spring flight, and all its wear. In the fall flight its planes stand by for the others (`cover`), so that's when to work on them.
- **Ease off when it's quiet** (`EASE`, pace `'ease'`) is a set-once pace: steady in the busy half, easy in the quiet one. Words about the seasons are in `screens/season.js`.

## The ending: who's the biggest

Kelbo (27 Dec 2026): "like stellaris where it's just the size of your company at the end", in 2050.

- **Size** is points for five things, in `SIZE_PARTS` (`sim/companies.js`): worth, planes flying, places, people last year, planes sold to others. Worth is
  about half. Keep it that short: the player should be able to say what makes it up. There's no part for safety, because a bad name already costs people.
- `yourRank(game)` is where you stand now, `game.sizes` is everyone's size at the end of each year, and `finalRank(game)` is how 2050 came out.
- **Rivals as companies** are a layer of their own. All that's saved is what each is worth (`game.firms`), and the rest follows from it. They grow with
  the crowds in `market()`, with luck from `dice()`. They never use `roll()` and never take money from the player: only `rivals.js` does that.
  A rival that gives up on one of your places shrinks. Tune them in `FIRMS`, against `rankIn()` for airlines `tools/balance.mjs` played.
- `END_YEAR` is the last year that counts. "Keep playing" sets `game.on`, and then it goes to `LAST_YEAR`. Ask `lastYear(game)` for the last flight.
- An older save gets its rivals worked out from 1980 (`catchUp()`), and its own past sizes are a guess, drawn as dots.

## The years after oil

2026 to 2050 (Kelbo, 27 Dec 2026: "that's 70 years of tech") is its own era, with new things to design and new ways to crack, not more of the same.

- **What a plane carries** is its engine's `store`: `cell` (batteries), `cold` (hydrogen) or nothing for kerosene. `storeOf(d)` has the words and the price to
  read from `market()`. `d.fuel` is always kg of whatever it carries, so go through `swapFuel()` when a drawing changes engine. A plane that's built never changes store.
- **Batteries and hydrogen tire the metal their own way.** The `tank` joint becomes the battery bay or the cold tank: ask `jointOf(d, id)` and `complaintOf(d, id)`,
  never `JOINTS` or `COMPLAINTS`. `strain` on a part works one joint harder.
- **At most three complaints a flight** get a card (`nextComplaint()`), the most urgent first. By 2045 a good airline has 40 planes, and nine cards in a row is a chore. The rest are on the "need a look" line.
- **Healing skin** (`heal`) closes a small crack nobody has found, twice in each joint. **Printed joints** cost 40% less. With **one seat** up front (`deaf()`) complaints come later.
- **Folding tips** count as 0.8 of the span at the gate (`gate` in `TIPS`, `FOLD` in `view/plane/wing.js`: keep them the same). `plane.fold(1)` stands them up, and starting the engines brings them down.
- **Money:** kerosene climbs from 2036. Landing fees and fares stop drifting in 2026 (`CROWDED`). What each plane adds to the office is `perPlane(game)`, never `PER_PLANE`.
  An airline that buys nothing after 2010 should end well behind one that keeps up: check with `stop` against `wise` in `tools/balance.mjs`, 16 airlines each.
  In the middle by 2050 (0.22, 6 airlines each): $2.1B for `wise`, $1.6B for `both`, $1.1B for `stop`, $670M for `casual`. After 2050 prices level off, and play goes on to 2100.
- `TURNS` (`sim/eras.js`) are the years with news about the era itself.

## New, current, out of date

Kelbo (27 Dec 2026) asked for a clear "this tech is now available" and "this tech is now current and your competitors will use it".

- **Only engines go out of date**, because only they cost you fares (`fashion()`). `until` on an engine is its last good year, and `next` is what the
  others fly from that year on. A new engine that makes an old one look dated goes in that one's `next`. Everything else reads those two, in `sim/current.js`.
- The January card (`showNews()`) says **Now available** the year an engine comes out, and **Now current** in the `until` year, so there's always a whole
  year between the warning and the first cheaper seat. It says who's behind, what it costs, and if an overhaul can fix it. One card a year, never two.
- Anything else that's new gets one quiet line on the airline screen (`freshLine()`), gone once you've been in the Shop. It never gets a card: there
  are about 40 of them.
- `rivalEngine()` is what a rival flies: Hotfoot buys an engine the year it's out, the others when it's current. It's for the words only: how well a rival does still
  comes from its speed, flights and trust. Never say on a screen that rivals fly something they don't.

## Inventions are projects

Kelbo (1 Jan 2027) said the balance was fine but "the pacing just feels weird", and picked this as one of four fixes: something is always on the way.

- **Nothing in the Shop is yours the day you pay.** `startWork(game, id)` (`sim/works.js`) puts it in `game.works`. It takes 2, 3 or 4 flights by its price
  (`flightsFor()`), paid in equal parts, one before each flight, at the price of the day you started. At most two at once (`AT_ONCE`). One on hold doesn't count.
- **You can start before its year**, early enough to have it the day it comes out (`startsAt()`). So "new in the Shop" means you can start now. An invention's `year` is
  still when the first one flies: licences, engines going out of date and the January card all go by that.
- **Money running short never costs you anything.** Work only takes money that's there and leaves $1.5M. If it can't, it waits (`stalled()`) and goes on by itself. With no
  planes it stops, because the last money is for a plane.
- It isn't in `yearAhead()`: like a new plane, it's on top of the year. The Money screen says what it takes, and the cash on screen is after paying for the next flight.
- `fly()` returns `made`, the ones finished on that flight. `game.made` keeps them until the player has seen the card (`showMade()`). That one isn't for sale: it's already yours.
- Advice counts ones in the works: `stillCosts()` is what's left to pay and `yearsToGet()` how long it takes, whether you've started or not.
- Small airlines pay 42% of the full price, not half, to make up for the wait. In simulations R&D airlines then end about where they did, and the skilled ones 10 to 15% richer.

## The big moments are spread out

Kelbo (1 Jan 2027) picked this as another fix for the pacing. Before, 18 years of 70 brought nothing new, most of them after 2002, and 1991 brought four things.

- **See what comes when before adding or moving anything with a year**: `moments(year)` (`sim/moments.js`, with a line to print them all). `tests/moments.test.mjs` holds it
  to three in one year, and never two empty years in a row before 2047.
- Engines stay where they are: `until` and `next` tie them together. Other inventions and places can move. The tests check that what something `needs` comes first.
- **Moving one later needs `was`**, its old year, next to `opens` or `year`. An airline saved before the move has `game.early`, the last year it flew by the old dates, and
  keeps whatever was out by then. Ask `opensIn(game, r)` and `outIn(game, t)`, never `r.opens` or `t.year`, when it's about what an airline may do.
- **Places carry the money.** With Far Shore in 2010 and Copper Mesa in 2004, skilled airlines hardly grew in the 2000s. The other way round they do, a bit slower than before, and end up the same.
- Rivals like to announce a new route in a year with no other news (`DARES`, `sim/rivals.js`). How many there can be is unchanged, and Hotfoot starts in 1996.

## Adding things without getting in each other's way

- A reason a plane can't fly somewhere: a rule in `RULES` (`sim/fit.js`).
- How a check reads on the design screen: a line in `GAUGES` (`screens/bench.js`). Chips under a part's slider: `CHOICES`.
- What the test flight says when a place turns a plane away: a line in `TURNED_AWAY` (`screens/test-flight.js`), and the
  reason in `why()` (`sim/lessons.js`).
- How a new skin or way of building ages: `tire`, `grow`, `tear`, `fix`, `hide` and `look` on its row. Read them through
  `ageing(game, d)` (`sim/fatigue.js`), never one by one. How long one joint lasts is `jointLasts(d, r, id)`.
- "Here's how to fix it" on any screen: `findFixes`, `fixButtons` and `bindFixes` (`screens/lesson.js`).
- A part or a tech item: a row in `sim/parts.js`, unlocked by a row in `TECH` (`sim/tech.js`). Give it a catch. If the part of
  the game it needs isn't built yet, list its id in `WAITING` so nobody can buy a dud.
- Something that depends on the year: read `market(game, year)`, never the year itself.
- A card at the start of a year: a function in `CARDS` (`screens/cards.js`).
- Another airline: a row in `RIVALS` (`sim/rivals.js`). At most one flies to any place. What it wants in a plane (`wants`) is a
  way of scoring a design in `SCORE` (`sim/contracts.js`), with words in `ASK_WORDS` (`sim/sales.js`) and `ASKS` (`screens/bench.js`).
- Something that happens on every flight: a step in `fly()` (`sim/year.js`). Something that happens once a year: a line in `endYear()`.
- Something to aim for: a row in `GOALS` (`sim/goals.js`), in the order they usually come. The airline screen shows the closest of the next few and
  the year's report makes a fuss of one that's reached. Goals are only for pride: they never change the money or the rules.
- Something the player should deal with this year: a line in `desk()` (`sim/desk.js`), with a rank and a screen to open. It shows the top three.
- A job someone pays for: a row in `KINDS` (`sim/contracts.js`). Seats and trips a day are asked of every plane there together, so ask `crewFor()` how many
  planes it takes, never just `suits()`. Fines go in `game.fines`, and the ending names them when they're what sank the airline. With `big: true` it's a big job: only from 2000, only for an airline that makes
  $8M a year, paying about 15% of that. It asks for two things in one plane (`key` and `also`), more than any plane the airline owns can do.
- Two or more planes that need work share one line in `desk()`, so upkeep never hides rivals and jobs. New metal for worn planes costs far more
  than patching cracks as they come (in simulations it halves what an airline ends up worth), so it's never the red button.
- **You never trade a plane in to overhaul it** (Kelbo, 26 Dec 2026). Every plane has one Overhaul button that's always there: when there's
  nothing to do, it says why. Metal is upkeep and parts are extras, so they have a heading each. `overhaulBill()` is the price and time for what's picked,
  and `overhaul()` does just that. A new reason metal can't be done goes in `whyNoMetal()`.
- Trading in is only for planes the player picked, one by one, for one order (`picked` in `screens/build.js`). It's never saved.
- Planned work on a plane: `sendToShop()` (`sim/manage.js`) takes the money and the time, and knows if the hangar is full.
- A setting: a default in `prefs` and what it does in `APPLY` (`src/prefs.js`), then a `setting()` row in `showSettings()` (`screens/menu.js`).
- The app icon: change `icons/icon.svg`, then run `node tools/icons.mjs`. Keep the picture inside `<g id="art">`.
- A new kind of moment in the air: a step in `STEPS` (`play/flight.js`), and a place for the camera in `SHOTS` (`play/chase.js`).

## Saves

- Kept in the browser (`save.js`) and in the player's Claude account (`cloud.js`), because iPhones clear page storage. The account
  copy needs the private page published with the `db` and `user` capabilities. Anywhere else it does nothing.
- Call `save()` when a screen has settled, never in the middle of a flight. Anything new to remember goes in `game` or a
  design, with a default, and it's saved by itself.
- `startOver()` and `restore()` put the airline they replace aside under `tired-metal-1-replaced`, and Saves can bring it back.
- The Saves screen makes a backup code (`site/backup.js`, starts `TM1:`) and keeps an online backup if the player turns it on
  (`site/online.js`). Two devices can share a cloud code, so it looks before each send and knows its own copies by their check letters
  (`online.ours`). Another device's copy is never replaced without asking: it sets `online.other`, and Saves asks which to keep. Reading a code checks its shape strictly: anyone can write one, so nothing in it is ever run or shown raw.
  The service only answers 30 looks in ten minutes, so timed sends are 25 s apart or more; a tap or leaving the page sends at once.
- Every key this game stores starts with `tired-metal-`. Never clear anything outside that.
- Never rename the save key, and never delete a default: old airlines need them.

## The site side

`src/site/index.js` only wakes up at the live address, so tests and the private play page never touch the real services.

- `analytics.js`: anonymous play counts, with a switch in Settings. `track('name', { ... })` takes plain words and short numbers.
  Never a save, a code, a name or anything typed.
- **How smoothly it ran** (`play/smooth.js`, 0.26.1.1): `year_flown` and `$pageleave` carry `fps`, one word (smooth, okay or slow), and `tier`, the
  Graphics choice. `run()` (`play/pace.js`) calls `counted()` for each frame it draws anyway, and a second of play is judged against the pace the game
  asked for then (60, or 30 on Battery saver and while the scenery drifts), so a pace it chose is never slow. The start page, a resting view and fewer
  than five seconds say nothing. Never add a number of frames or anything about the phone. `?fps=1` in the address shows the last second at the top left, under the bar
  (`#fps` in `css/style.css`): it never wakes the view, and says "resting" when it sleeps.
- `supporter.js`: asks longlight.games "is this a Supporter?" and gets yes or no. There's a thank-you line and no perk yet.
  A perk needs Kelbo's yes, looks only.
- `passport.js`: writes the headline numbers for the Longlight Passport stamp. `passport-stamp.html` hands them to the site.
  `passport-kit.js` is the studio's own file: copy it again, don't edit it.
- `update.js`: the "new version" notice. `sw.js` always tries the network first, so an old copy only shows when you're offline.
- Kelbo's private play page is the same files without two lines of `index.html`: the page policy and the visit counter at the end.

## Two sides: Airline and Factory

Kelbo (26 Dec 2026) wanted building planes and owning an airline to be easier to tell apart, and picked this.

- **Airline** (over the map) is planes, routes, money and looking after metal. **Factory** (in the hangar, lamps on) is designing, testing, the Shop,
  the shelf of designs and selling them.
- **Always one tap from home** (Kelbo, 28 Dec 2026: "less confusing between airline and factory", and it felt like "you have to hit a specific order to get back
  to the main playing screen"). The switch is at the top of every screen you can stop at, always in the same spot, with the side you're on lit. Airline is the main
  screen, with the Fly button. Put a new screen in `AIR` or `FACTORY` (`SIDE` in `ui/sheet.js`) and it gets the switch. A card that wants an answer sets `app.asking`
  and has none. `oneTapHome()` in `tools/play.mjs` checks this: add the way to a new screen there.
- **Back goes to the screen you came from**, as far down as you left it, whichever side that's on. A screen calls `stopAt('name', () => showIt(...))` before `show()`, and its
  Back button is `onTap('#back', goBack)` (`screens/trail.js`). It says Back, never where it goes, and sits in a `row way`, so it stays in sight on a long screen.
- What needs the player on the airline side goes in `desk()`. Other airlines' plane orders are factory work: `orderLines()` (`sim/desk.js`). The tag
  on the switch (New or Order) says when something is waiting over there.
- **The shelf** (`shelf(game)`) has every design, with or without planes. `showBuild({ again })` orders more of one: no engineering bill, no new `mk`, and the
  fleet isn't touched. A new design goes on it with `shelve()`. `redesign(msg, brief, at, from)` starts a new version from any design.
- A drawing that isn't built waits on the board while you're elsewhere: the factory's red button carries on with it.
- `goToMap()` and `showBench()` leave the hangar by themselves.

## Planes, routes and costs

The player should be able to answer these at a glance: what planes do I have, where does each one fly, what does each earn and cost, and where does the
money go? Planes and Money, one tap from the airline screen, answer them. Keep it that way.

- **One sum for every figure.** `yearAhead(game)` (`sim/books.js`) is the whole airline, and what's `left` is the number on the Fly button. `planeBooks(game)`
  is each plane, and adds up to the routes. Never work out earnings again on a screen. "What if this plane went there?" is `moveGain()`, which works
  out the whole airline before and after. `placeValue()` is only a quick guide for sending planes out by themselves: it misses who covers for whom.
- A route's number on the airline screen, its paces and `desk()` counts its contracts: `jobsAt()`, on top of `t.profit`. A plane's number is only its
  tickets, so say so when a contract rides on it.
- The Build button and the page it opens both add up `firstBill()` (`screens/build.js`): the plane, engineering it, and opening the place.
- A new running cost: a line in `costs` in `yearAhead()`, and the same money in `pay()` (`sim/year.js`). If it has a why, add a line to `NOTES` (`screens/bank.js`).
- **Taking money for anything else** goes through `spend(game, what, amount)` (`sim/spent.js`), so the Money screen can say where it went. Never `game.cash -=`.
- **Any style has to work, without following the advice** (Kelbo, 30 Dec 2026: "I want to be able to succeed playing how I want, which is kinda fluidly changing but
  generally R&D heavy with fewer planes later into the run", "I also don't want the game to feel on rails and have to be played a certain way", "a bit easier still in general").
  Until 0.22 only skilled airlines lasted: fares slid, fees and fuel climbed, and 42 of 48 simulated careless airlines were broke by 2050. Now 9 are, and 3 of 48 in Kelbo's
  style. `STYLE=lab UNTIL=2050 node tools/newcomer.mjs` plays that style, and `tests/easier.test.mjs` holds it. Judge a money change by those two first, then by `tools/balance.mjs`.
- **Licences** (`sim/licences.js`): other airlines pay 5% of an invention's first price a year for each one you own, less each year until it's 15 years old. That's what makes R&D
  with one or two planes a living. It's `fees` in `yearAhead()`. Over its life an invention brings in less than a small airline paid for it, so it never becomes a money machine.
- **To make it easier, help small airlines and not everybody.** Fares or fuel changed enough to save a careless airline made skilled ones five times as rich. The grant and licences don't.
- **The small airline grant** (`grant()`, `sim/manage.js`): half of the first $3M a year in tickets, three quarters by 2005 because fares fall and fees don't. It fades from $6M
  and is gone at $18M, and those amounts grow 5% a year from 1995. So a second plane never costs you any of it. It's what makes the first years quick
  and lets a struggling airline climb back, without making good airlines richer later. To speed up the start, change that and not fares or starting cash.
- **A small airline pays half for inventions and drawings** (Kelbo, 28 Dec 2026: old planes to modernize, new tech and new designs, all needed at once). `smallShare(game)`
  (`sim/manage.js`) is half up to 6 planes and the full price from 12 (for inventions a bit less than half, `smallPrice()`). Always pass the game: `techCost(t, year, game)`, `newSheet(price, game)`.
  New metal takes 40% of a plane's age off its upkeep (`newMetal()`), so an overhaul lowers the yearly bills too.
  Drawing small planes is cheap for the same reason (`engineering()`), and crashed test planes are free while you own no planes (`testCost()`).
- When one plane is just out of reach, the Build screen offers to borrow the rest, if the bank would lend it.
- **A tiny airline always has a next step** (Kelbo, 26 Dec 2026, stuck in 1990 with one plane; and 28 Dec, in 2000 with one plane and $15.9M). With up to five planes,
  `nextStep()` (`sim/step.js`) stands in the goal's place: move a plane, buy another, replace an old one, fit an engine, design one, or get an engine, hall or swept wing and then design one, with the price, the gain, how soon it pays for itself and how long
  to save. It picks what does most in ten years (`tenYears()`), within two years' saving if anything is. It stays out of `desk()`, because buying isn't upkeep.
- **Putting it all into R&D has to work** (Kelbo, 28 Dec 2026: "I tend to spend all in R&D and I keep getting sucked into this hole with planes depreciating and falling into making no
  money over time and being stuck"). Never scold or block it. In simulations, airlines like that all went broke by 2035, and almost none do now if they follow the next step half the time. What does it:
  - `renew()` (`sim/step.js`): an old plane that's had its day gets a "Replace Mk 3A" next step, with the plane, the place and the gain. Airlines with more than five planes get that one too.
  - A new engine for a plane you own is a next step as well, and an item in the shop says what it would do **for you** (`useOf()`), what fitting it costs and what you'd have left.
  - The bank lends toward new parts (`creditForParts()`), because they add to what the plane sells for (`p.fitted`). `without(game, planes)` is the airline with planes traded in.
  - Advice never uses the last dollar: `spare(cost)` is what has to be left to fly on. Without it, one crack while the new plane was still at the factory ended the airline.
- **The next step keeps its word** (playtest, 29 Dec 2026):
  - What it says to save for is kept in `game.aim`, and `stay()` holds on to it until it's bought, unless something is far better. `nextStep()` itself changes
    nothing: the airline screen calls `keepAim()`. A new kind of step needs a line in `aimOf()` and `planned()`.
  - `howFar()` only mentions the bank when the bank would really put money in, and never for an invention, which it doesn't lend for.
  - A plane the airline would be better off without gets "Sell Mk 3A" (`burden()`), from `sellGain()`, the number on the plane's own Sell button. Selling
    costs nothing, so it comes before anything to save for. Never the last plane, one in the hangar, or in a slump the airline can sit out.
- **Sketches** (`sim/sketch.js`): `sketch(game, r)` is a rough plane for one place from the engines, wings and tips you own, sized to what pays best there, with its whole cost and what
  it would earn. Every "needs a new plane, near $12M" comes from it, and "Start from a sketch" on a place's screen puts it on the drawing board. It's plain
  on purpose, so the player's own design beats it. It assumes the real plane comes out badly, so it surely gets there. It remembers the planes it found by place, size and
  parts. `rough()` looks quickly at every size, also with inventions you don't own yet, and `bestOf()` works out the airline's whole year for the few that look best.
- **A new place is a chance, not a tease** (Kelbo, 26 Dec). Each empty place says which plane of yours can go, or what a new one costs in all and earns (`startAt()`).
  A small airline sees the three that would pay it best (`prospects()`), not the three biggest, which it can't afford.
  Building a plane for a place that isn't open yet opens it on the same bill. After adding a place, check that a sketch can get there, if one should.
- **Large jets have to be within reach** (Kelbo, 28 Dec 2026: "the costs of later game large jets scales way faster than i can keep up"). In simulations of a small airline
  that saves up, the first jet with 80 seats or more comes around 1994, from 2002 before. Tests in `tests/step.test.mjs` hold the price down.
- **A big plane shouldn't cost double by accident** (Kelbo, 28 Dec 2026: "still a bit stretch to get $60M+ for a carbon body 200 person jet even by 2016"). That one had three
  engines of 16,000 hp and couldn't reach Capital City. Two of about 10,000 and a lighter frame do it for little more than half. `trim()` (`sim/trim.js`) finds that, and the
  design screen offers it when it saves $2M and an eighth of the price. It never touches the body, the wings or a part the player picked. `tests/trim.test.mjs` holds the price down.
- **Advice is the slow part of the airline screen.** Anything worked out for every size of plane (`rough()`) mustn't add up the whole fleet each time:
  put it in `footing()`, like `lends`. And `goToMap()` makes the new little planes before it throws the old ones away, so they can share shapes.
- `creditFor(game, d)` (`sim/bank.js`) is what the bank lends toward one more plane. Up to six planes and no loan, it counts the new plane too. In simulations that keeps
  small airlines from going broke. What keeps the biggest ones from running away is the
  office: from the 13th plane on, each costs it 80% more (`MORE`, `sim/manage.js`). Raising `PER_PLANE` instead sinks middle-sized ones.
- **Every plane has a name of its own** (Kelbo, 27 Dec 2026: "still some confusion over what plane is on what route"). `designName()` is "Mk 3", a design.
  `planeName(p)` is "Mk 3B", one plane, and its letter (`p.tail`) never changes. The map, each route, and the year's bars all say which planes fly where.
- **A change always comes with its reason** (same day: "why some randomly make money then lose money the next years"). `game.flew` keeps the last two years, place by
  place. `changes(game)` compares them for the report and `ahead(game, routes)` compares the year to come with the last one. Something new that moves a
  route's profit needs a number in `facts()`, a reason in `compare()`, and words in `screens/why.js`, with what helps.
- The report always lists the biggest changes in dollars. Planes get the credit by how much of each year they flew (`here`, `built` and `away` in `facts()`), and
  a new plane still at the factory (`p.making`, `beingBuilt(p)`) isn't "in the hangar". In fall, `ahead()` is what spring brought and a forecast of the rest.
- Measured (`tools/newcomer.mjs`): planes in the hangar cause most bad years, then fuel, then old engines. So nothing drops all at once without news: fuel wobbles
  4% a year at most on top of its real history, old engines lose 3% of their fares a year, and planes on one route share its people evenly (`forecast()`).
- One plane on a list is `planeRow(b)` (`screens/fleet.js`), and `mkNames(planes)` (`sim/names.js`) names several. Always say where a plane flies beside its name.

## Files, loading and first times

- **After adding, moving or removing a file in `src/`, run `node tools/preload.mjs`.** It lists every file in `index.html`, so a phone
  fetches them all at once. The page test fails if the list is stale. In a merge conflict there, just run it again.
- Models and pictures from files go through `src/load.js`: `parts(path)` for a model's bytes (gzip the file yourself, it's unpacked
  for you), `picture(path, { color })` for a texture that's a plain colour until its file arrives, `drop(texture)` when you leave,
  `ahead(paths)` for what might be next. Everything must look fine with only the plain colour.
  A big picture asked for with `soft: true` has a tiny blurry copy that shows first. `python tools/world/soft.py` makes those, after any bake.
- `play/ready.js` builds the map and warms up the paint for smoke and wreckage while nobody touches the phone. Something slow the first time
  it's shown? Add a job there. `firstPicture()` holds up the loading screen, so only what's on the first screen goes in it. After the jobs it lays out the places your planes may go next, a step at a time (`strip.ahead`).
- `tools/play.mjs` fails over 250 draw calls or 400,000 triangles in a view, 1.5 MB before the first plane (pictures aside), 12 MB for the
  whole game, or 90 MB of pictures on the graphics chip. A 1024 picture is about 5.6 MB there, whatever its file weighs.
- A slider calls `setPlaneSoon()`, not `setPlane()`, so building planes never holds up the thumb.

## How it moves

- **From one view to another:** `draw(scene)` (`play/cut.js`) fades between the strip, the map and the hangar by itself. Call `cut()` first
  if you're about to move or swap the plane, or throw a scene away, and it fades from what was there.
- `show()` slides a taller panel up and fades its words in, only when the screen really changes. `room(dt)` (`play/camera.js`) is the
  part of the screen the panel covers, eased. Aim cameras with it, so the view slides when a panel changes size.
- On the design screen `showPart(part)` (`play/camera.js`) glides to the best view of the part you picked. A thumb stops it.
- Thumbs are in `play/thumb.js`: drag, flick, and pinch on the design screen (`lens.zoom`). With less motion on, nothing slides or glides.

## How planes fly and break

- **The rules decide, the physics shows it.** `sim/` says how much runway it needs, when the wings go and how hard a gust hits. `play/physics/`
  only decides how it looks on the way there, so it can use `Math.random()` and never changes a result. `tests/flight.test.mjs` holds
  a take-off to exactly the runway the rules say.
- `handling()` (`physics/craft.js`) turns a design into how it moves: heavy planes answer slowly, weak ones climb flat, long thin wings
  bend more. A new part that should feel different goes there.
- In every flight `app.flight` has `pos` (at wheel height), `vel` (metres a second), `g`, `bank` and `head`, and `touch` and `touchAt` once it lands.
- **Loose pieces** are `Body`s. `drop(part, shape, v, w)` (`play/wreck.js`) lets go of one, and `effectsTick` moves it until it lies still.
  Pieces only ever hit the ground, never each other. Scraps come from `chips()` and cost one draw call however many there are.
- `f.stick` is where the pilot holds the controls. `fly()` sets it in the air and `hold()` on the ground, and `steer()` shows it on the wings and tail.
- `slowly(0.25, 0.8)` (`play/flight.js`) is slow motion. Save it for something breaking.
- The button at the top during a flight (`#hurry`, or a tap on the view) runs it three times as fast (`app.fast`, `FAST` in `screens/year.js`).
- A take-off runs in quick time, 4 to 8 seconds however long the strip is.
- `node tools/film.mjs films.json /tmp/films` films any design taking off, landing, snapping, losing an engine or in a storm, with the
  numbers for each picture. The film list is explained at the top of the file. Judge motion from these, not from stills.

## Touch

`ui/gestures.js` and the `touch-action` lines in `css/style.css` stop Safari zooming, highlighting, or opening its magnifier and
menus. Something new that scrolls needs its own `touch-action` (`pan-y` or `pan-x`). A new button that's held down goes in `PLAY`, and text
people should be able to copy goes in `TEXT` and needs `user-select: text`.

## Music

- Three pieces (`music.js`): `hangar` for the start page, the hangar and the design screen, `map` for the airline and its map, and `late` in
  `map`'s place from 2000 on. A flight keeps what's on and turns it down under the engines. A new screen has to stay 3 seconds before the music follows.
- It goes through `out` like every sound, so Sound off, the volume, the silent switch and leaving the page need nothing extra. After a call
  `audio.js` may start over, and `listen()` notices and carries on from the same spot.
- Nothing is fetched before a tap, before the pictures are in, or with Music off. One piece is kept unpacked at a time, about 25 MB.
- To change a piece: put the master in a folder, run `python tools/music/loop.py <folder>`, and copy the seconds it prints into `TRACKS`. The
  masters are with Kelbo, not in the repo. Making new ones costs money, so ask first.

## Keeping the phone cool

- Settings change five things live: Text size (`--big` in `css/style.css`), `setMusic(true | false)` (`music.js`), `setQuality('auto' | 'sharp' | 'saver')` (`play/pace.js`), `setVolume(0 to 1)` (`audio.js`) and
  `setCalm(true | false | null)` (`util.js`). `calm` can change while you play, so read it when you need it and don't keep a copy.

- **The 3D view sleeps** on the design screen and the map about 3 seconds after the last touch. If something there moves or
  loads by itself, call `wakeView()` (`play/wake.js`). A camera still on its way says `cameraMoves(true)` each frame. A new mode is drawn all the time unless `standingStill()` knows it.
- So detail on a plane you're looking at is cheap. What costs is many separate pieces on screen at once: share geometry and
  materials, use `InstancedMesh`, merge what never moves. `tools/play.mjs` prints the cost and fails past its `BUDGET`.
- Free what you replace: `dispose()` geometry, materials, pictures and `InstancedMesh`es, and set a canvas's width to 0.
- `sound.js` must make its lasting sounds inside `onStart()`, because iOS can take the sound away and it starts over.

## The look of the page

Kelbo picked "Cheatline" (25 Dec 2026): the page is painted like the airline's own planes. A cheatline is the band of stripes along an
airliner's side. The same three stripes, amber, red and maroon, are the edge of every panel, the big buttons, the bars and the charts.

- **Stripes start at the left edge of the screen and end round.** They do a job: a button, a bar, or a plane's way along a line. Never
  just decoration. A list, a card or a box with a border isn't part of this look.
- Use the variables at the top of `css/style.css`, never a new colour. `--title` (Righteous) is for titles, money, big numbers and the main
  button. `--text` (Outfit) is for everything else.
- One red stripe (`go`) on a screen: the thing you most likely want next. A choice with a line under it is a pale stripe (`opt`). Any other
  button is an outline with round ends and needs no class. The one that's picked (`on`) is solid maroon.
- Words are dark maroon on white. Red words (`bad`) are bad news and amber ones (`maybe`) mean not sure. The stripes on the airline screen
  (`need`) are only for things that need the player this year, and only the first shows its small line. One you can turn down (`offer`) is pale.
- **Buying is never mixed with upkeep** (Kelbo, 26 Dec 2026). What you can do without is in the Shop, or under a heading "In the shop, if you like",
  and wears its price as a tag (`priceTag`, `ui/stripes.js`). Repairs and bills never do. Nothing for sale pops up by itself: the January card only
  names what's new, and the Factory switch and its Shop button say New until you've been in (`newInShop`). A plane being fixed is "in the hangar", never "in the shop".
- Bars are in `ui/stripes.js`: `checkBar` (how close to a limit), `trail` (a plane trailing its own three colours along a line), `wearBar`,
  `pullBar` (in the air) and `slider`, where the plane is the handle: call `follow(input)` as it moves. Always put the number or words beside one.
- `side(p)` is a side-on picture of a plane. `play/portrait.js` takes it with the game's own renderer when nobody is touching the phone,
  so it appears a moment later. Leave room for it.
- `show()` puts the three stripes along the top of the panel: up to the right over a plane, up to the left over the map. A screen that fills
  the page goes in `PAGES` (`ui/sheet.js`). `covers()` is how much of the view the panel takes, stripes included.
- `turnTo(id, words)` (`ui/sheet.js`) rolls the year and the money. Never set their text yourself.
- The start page draws its own three stripes (`.band` in `css/menu.css`), which widen into its buttons. The loading screen uses the same ones,
  lying low, and `rise()` (`screens/menu.js`) lifts them into place. The crack in the title is cut to fit Righteous's letters.
- On a wide screen, or a phone on its side, the panel is a column beside the view. Ask `beside()` (`util.js`), never the width of the window,
  and `coversSide()` (`ui/sheet.js`) for how much of the view it takes. Check a new screen at 844 by 390 too.
- The page reaches under an iPhone's home bar (`viewport-fit=cover`), so what touches the bottom edge adds `var(--under)`.
- **Small words** (2 Jan 2027): nothing is under 13 px, and every size up to 18 px is written `calc(14px * var(--big))`, so Text size in Settings makes it
  larger. Leave the bar at the top of the screen as it is: it has no room. Look at a new screen with Large on too, at 360 px wide.
- Check new words at 360 px wide. A new icon is one path in `ui/icons.js`, and always has words beside it or an `aria-label`.

## Adding a place

1. A line in `PLACES` (`sim/places.js`) with one or two demands. The list of demands is at the top of that file.
   `opens` is its first year, and `setup` is what it costs to start there. Paid ones join `game.open`.
2. A look in `LOOKS` (`view/world/places.js`), and a small town in `TOWNS` (`view/world/country.js`). `build(b)` puts up the buildings with a
   `Builder` (`view/world/buildings.js`), so they stay one mesh. Everything within about 230 m of the strip stands on flat ground. Whole
   towns, bridges, ships, lighthouses and castles are ready-made in `town.js` and `places.js`. The fields of a look are explained at the top.
   `field` gives its hangar and tower their own shape and colours, or `hangar: false` leaves them out.
   Land of its own (an island, a ridge, tables of rock) is `land.shape`; `land.frozen` is flat ice. A place may cost 25 draw calls and
   120,000 triangles. A wall is one `quad` however tall it is: the building material repeats a row of `sheet.webp` for each storey (`ROWS` in
   `buildings.js`), so put detail in shapes. `b.prism` and `b.drum` make a tower on any floor plan, and `b.tree` plants one tree.
   By the sea, the water reads its depth from the see-through channel of `<id>-colour`, so waves and foam follow the shore after a bake.
3. Bake its ground and shadows (below).
4. No plane that's best at one place should be best at another.

The Map screen (`openMap(from)`) shows every place whose year has come and leads back to where you came from. Everywhere else the map names
only the places you fly to and three more. `map.seek(id)` keeps a place on screen until a thumb moves the map.

Screens list `openPlaces(game)`, never all of `PLACES`. On the map, `show(ids, served)` frames places, `pick(x, y, ...)`
turns a tap into a place's id, and `drag` moves the view. On a phone held sideways only
places you fly to are named, plus one you tapped (Kelbo, 26 December 2026). A screen about another place calls `nameToo(id)` (`play/fleet.js`).

**Storms** (`view/world/storm.js`) are rain, snow or dust, by the look's `storm`. **Trees** are photographs on flat cards, one sheet of them a
place: `north`, `leafy`, `palm` or `desert`. All but the firs are grown by `tools/world/trees.py`. **A shader that shows a picture** should
multiply by `HERE` (`load.js`), which is 0 until the picture has really come, or the wrong colour shows after the phone drops its graphics.

## Baking a place

Each place has two pictures of its own, `<id>-colour` (the ground from above) and `<id>-light` (sun and sky, with every shadow in it).
**After moving a building, a tree, a road or a hill, or changing a strip's length, bake it again**, or the shadows stay behind:

- `python3 -m venv /tmp/bl && /tmp/bl/bin/pip install bpy numpy pillow scipy` once.
- `node tools/world/plan.mjs /tmp/plan gravel && /tmp/bl/bin/python tools/world/ground.py /tmp/plan gravel`, about 20 seconds.

`tests/world.test.mjs` fails when a place has changed since its bake. The rest (`pack.py`, `sheet.py`, `trees.py`) say how to run them at the top.
The sun is always in the same place, `SUN_FROM` in `view/light.js`, because the shadows are baked for it. Anything taken from outside
the studio needs a line in `CREDITS.md`, and has to be free for any use.

## What shiny things mirror

`light.around` (`view/light.js`) is a small picture of the place all round the plane: its sky photo, the tree line, the ground and the strip.
`strip.js` fills it in with `set()` when a place is dressed, and paint, metal and glass mirror it. Fresh paint is glossier than worn paint: `SHINE` in
`view/plane/paint.js`. A cut-out edge (grass, trees) is smoothed by the graphics chip, which only works because the canvas is black behind (`css/style.css`).

## The route map

Everything on it is in `country.js`: `inland` and `height` make the shape, `RIVERS`, `farms` and `woods` cover it, and `TOWNS` puts a
small town at each place, in metres, with the pieces the real airfields use. The land's colours, light and shadows are one picture. After
changing any of it: `node tools/world/map.mjs /tmp/plan && /tmp/bl/bin/python tools/world/map.py /tmp/plan map`, about a minute.

## The hangar

**Never lay two surfaces at the same height** in here or anywhere else. A computer may draw it fine, and an iPhone shows flickering
bars. Keep a real gap, cut the hidden one away, or give one of them `layer(n)` (`view/kit.js`). `yard` in `view/hangar.js` is an example.

`tools/world/hangar.py` builds it, lights it and bakes that light into `textures/world/hangar*.webp` (about 3 minutes, or 1 with `quick`).
Nothing in it is lit while you play except by the torch, so after moving something, run it again, then `node tools/world/still.mjs` for the
picture on the loading screen (`#still`, which also stands in front of the start page's 3D until the hall's pictures are in). That picture and the start page share one camera, `homeView()`, so the 3D takes over without a jump.
Call `show(camera)` before drawing it: it hides the walls you're looking through.

## Checking

- `node --test tests/*.test.mjs` for the rules.
- `node tools/balance.mjs` plays whole airlines in six styles, and `node tools/balance.mjs planes 1994` shows the best plane
  for each place that year and what each tech item is worth.
- `node tools/newcomer.mjs` plays the first 15 years the way a new player might, mistakes and all, and says how long they wait for each new thing. Run it
  after changing prices or money: the third plane should come by about 1982 and the fifth by about 1987. `UNTIL=2026` plays to the end.
- `node tools/places.mjs` finds the best plane for each place and tries it everywhere else, with every invention switched on.
  Run it after changing a place, a design rule or the money (about 20 seconds).
- `node tools/studio.mjs shots.json /tmp/pictures` photographs any design from any angle: bent, worn, broken or `far`.
  The shot list is explained at the top of the file.
- `node tools/play.mjs /tmp/pictures` plays the real page at iPhone size to the end, then the last years of an
  airline `tools/balance.mjs` played, and fails on any error. Look at the
  pictures. It taps the first choice on any card it doesn't know, so new screens need a button that moves on.
- `node tools/phone.mjs` checks saves, the sleeping view and sound coming back. All of this is Chrome on a computer: real
  speed, heat and sound can only be known from Kelbo's iPhone.
