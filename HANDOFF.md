# Tired Metal: handoff

You run an airline and design the planes it flies. Metal gets tired: every storm and every year wears a plane out, and a design that's too close to its limit cracks across the whole fleet.

**Play the test:** https://claude.ai/artifact/A6sVFXFpJZVRGmYW51GbYT (private to Kelbo)
**Code:** `tired-metal-code.zip`, about 40 KB. The repo starts empty, so this is the starting point.

## What Kelbo asked for (25 Dec 2026)

- "what if we did like an airline manager?"
- "where you have to manage routes and you can design the aircraft"
- "quality vs quantity"
- "yeah this way you can size and build planes for routes but they'll need overhauls as more tech and better stuff becomes available"
- "like a tech tree as well works great"
- "maybe 80s - 2020's?" (a maybe, not settled)
- "Tired Metal goes hard" (the name)

Everything below is a suggestion from Claude, or a choice made to get the test playable. Any of it can change.

## First: judge the small test

**The question it asks: after a bad stretch, do you want to go back and redesign the plane?** Build the bigger game only if the answer is yes.

1. It opens on a plane that can't clear the trees. One tap and it crashes. Then you fix it.
2. Six choices: body, wings, engines, fuel, frame, tires. Each one changes the plane you see.
3. The test flight uses the real runway length. Then you hold a button to pull harder, until you trust the wings or they snap.
4. You start with $10M: one strong plane, or up to three cheap ones.
5. Three routes, 1988 to 1994. Gravel Lake is short, soft and has no fuel. Rivertown is busy. North Point is far, with few people and the worst storms.
6. Cracks show up when the metal wears out: fix, keep flying, or scrap.
7. A better engine arrives in 1991: overhaul, replace, or leave it.

### What the simulated runs showed

Computer players tried random designs, then the best were compared by what the airline was worth in 1994. They're a guide, not proof that people will find it fair.

| Start | Best result | Middle result | Best move in 1991 |
|---|---|---|---|
| One good plane | about $31M | about $14M | Overhaul it |
| Three cheap ones | about $30M | about $10M | Replace them |

So both can win, and a strong frame does pay off later. A middling cheap fleet does worse than a middling good plane, so quantity is a little less forgiving.

### Not checked yet

- Never run on a real iPhone. Speed, heat and sound need a look there.
- Nobody but Claude has played it, so the pace and fun are unknown.
- It loads three.js 0.170 from jsDelivr. A real game should carry its own copy.
- Prices and performance are made to feel right, not taken from real aircraft.

## How the test's rules work

All of these are in `sim.js`.

- **Runway needed** goes down with bigger wings and more power, and up with weight.
- **Strength** is how many g the wings take. A stronger frame raises it. Longer wings and more weight lower it.
- **Storms** hit big, light, fast planes harder. Past the limit, a wing tears.
- **Wear** climbs steeply near the limit. At half the limit, metal lasts decades. At 90%, about two years.
- **Overhauls** depend on the frame: room to grow (1.2 or more) takes the full engine in ten weeks, a solid frame (0.9 or more) needs bracing, and a light one gets a turned-down engine and most of a year in the shop.
- **Nobody dies.** Test pilots parachute out, and damaged planes get down safely.

## Then: the full game (suggestions)

Build in this order, and stop to play after each step.

1. **Fix what the test gets wrong**, from Kelbo's notes.
2. **More routes and airfields**, each asking for a different plane: ice strips, mountains, islands, a noisy city that bans loud engines.
3. **The tech tree.** Engines, wings, materials and cockpits. Make each branch change how you design, not just add a percentage. Composites, for example, could save weight but hide their cracks.
4. **Fatigue you can see and hunt for.** Look over an old plane, find the crack, choose the repair. This is what the name promises, so give it real play.
5. **The full 1980s to 2020s**, if Kelbo keeps that span: small props, then regional jets, then bigger jets, with fuel spikes and slumps along the way.
6. **Rivals**, and selling your designs to them.

Things to protect:

- Building, testing and breaking are the fun. Keep the numbers short and out of tables.
- No real-time waiting. Reviewers of existing airline games complain about waiting, repetition and too little challenge.
- Playing within seconds, with one thumb, on an iPhone.

## Questions for Kelbo

- Should it start in the North? The test does, but that was Claude's idea.
- Is 1980s to 2020s the span?
- Do planes only look worn, or should you do the inspecting yourself?

## The code

Plain HTML and JavaScript, with no build step. Serve the folder with any small web server and open `index.html`.

| File | What it does |
|---|---|
| `sim.js` | The rules: design, routes, money, wear, overhauls. No drawing. |
| `plane.js` | Builds the 3D plane from a design, including bending wings and rust. |
| `world.js` | The airstrip and the route map. |
| `game.js` | Play: design screen, test flight, storms, airline, cards. |
| `sound.js` | Sound made in code, no files. |
| `tools/balance.mjs` | Simulated airlines. `node tools/balance.mjs ONE` (or `TWO`, `THREE`). |
| `tools/play.mjs` | Plays it at phone size and saves pictures. Needs Playwright. Saves downloads in `/tmp/w`, so make that folder first. |

`game.js` is written tightly because it's a test. Reuse `sim.js`, `plane.js` and `world.js`, and expect to split `game.js` up early.
