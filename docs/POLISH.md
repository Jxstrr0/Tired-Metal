# The polish pass

Kelbo, 25 December 2026: "i want a big pass, bring this up to professional quality. full starting page, app icon, settings menu, blender
pass for the planes, textures, background, UI mock ups, smoothness and performance, etc". Several threads are doing it at once. This page
keeps the pieces looking like one game. It goes away when the pass is done.

## Where work goes

`main` is the live game, so half a new look must never land there. The new look is put together on a shared branch first:
**`claude/project-thread-y5j4n8`**.

- **Changes how the game looks:** start your branch from the shared branch, and open your pull request **into the shared branch**. Merge it
  yourself once Check is green. Nobody pushes to the shared branch directly except the thread "Build the full Tired Metal game".
- **A bug fix, or a speed-up nobody can see:** into `main` as usual, with a raised version. It gets copied to the shared branch.
- **Leave `src/version.js` alone** in a pull request into the shared branch. It's raised once, at the release.
- Look at the "into" branch right before you merge. After a release GitHub can quietly switch open pull requests over to `main`.
- Merge early and in pieces that work. Every merge must leave the game playable from the start to 2025.

## Releases

The build thread merges the shared branch into `main` when what's in it looks finished on every screen, in this order:

1. **The 3D:** planes, places, map and hangar, with the start page, in the white look.
2. **The new interface**, Cheatline, on every screen, once Kelbo has seen pictures of it from the real game.

Before each release: every place a player can reach has its new look, the whole game played at 360 x 640 and 390 x 760, every picture looked
at, the rules tests, `tools/phone.mjs`, and a look at speed by the speed thread.

## Who decides what

| Thing | Thread |
|---|---|
| Colours, type, spacing, buttons, icons on every screen; the names of the CSS variables | Design a professional game UI |
| Start page, app icon, link picture, Settings, Help, Saves, loading | Build the start page, icon and settings |
| The shape, paint and materials of planes, near and far | Remodel the planes in Blender |
| Ground, sky, places, map, hangar, and **the light**: sun, sky light, exposure, tone mapping, reflections, fog | Make the world and backgrounds look real |
| Limits on cost and download size, the draw loop, picture sizes | Keep Tired Metal smooth and saved |
| The order things merge in, whole-game checks, releases | Build the full Tired Metal game |

Need something changed in a part that isn't yours? Ask its thread, so it's only done once.

## One look

- **What Kelbo has said yes to (25 December 2026):** Gravel Lake, "it looks pretty good tbh". The first Blender plane, "the plane looks good
  too". Every other place and plane should match those two.
- **The interface will be Cheatline** (Kelbo's pick, 25 December, over Flight deck and three others): the stripes painted on the
  planes run through every screen and become the buttons, sliders and charts. Until its one pull request is in, the shared branch
  wears the white look that's live now. That pull request merges after the first release, unless both are ready together. Flight
  deck is kept in the history: commit 1668f57, pull request 30.
- **Until then**, anything new on the page uses the colours and buttons that are already in `css/style.css`.
- **A bright world.** Outside it's daylight in the North. Kelbo asked for the hangar behind the start page and on loading screens.
- **One light for all of it.** `play/stage.js` holds the tone mapping and exposure, and the light in `view/strip.js`, `view/map.js` and
  `view/hangar.js` comes from one shared place. Planes and ground never carry their own lamps or fake glow. This lands first, because
  every colour and texture is judged under it.
- **The same level of detail everywhere.** A detailed plane on flat green ground looks wrong, and so does the other way round. Detail goes
  where the player looks: the plane first, then the strip under it, then the distance.
- **Real materials, clean shapes.** Bare metal, worn paint, gravel, snow and water should each be easy to tell apart on a phone. Not gritty
  or grey, and not toy plastic.
- **What the player needs to see wins.** Cracks, wing bend, the end of the runway and the labels on the map must read at least as well as
  they did before.

## What must keep working

- A plane is drawn from the player's design. Every slider, wing tip, engine and era still changes the model, and it still bends, breaks
  apart, cracks and gets patched.
- The first takeoff starts quickly on a phone. Big pictures and models load after it can be played, and it looks fine until they arrive.
- Everything ships from this repo: no outside files. Models and textures are our own, or free for any use (CC0) with a line in a credits
  file. Keep the Blender script or source that made a file in `tools/`, so it can be made again.
- The page policy in `index.html` stays as strict as it is. A model loader that wants more should be changed, not the policy.
- Anything that costs money needs Kelbo's yes first.

## Limits

Set by the speed thread. They come from counting on a desktop, not from an iPhone. `tools/play.mjs` fails when one is passed.

| Shadows included | Most in one view | Of that, the plane | Of that, the place |
|---|---|---|---|
| Draw calls | 250 | 40 | 25 |
| Triangles | 400,000 | 120,000 | 120,000 |

- **Download:** 1.5 MB before the first plane, with pictures left out of that because they come in later, and 12 MB for the whole game.
- **Pictures on the graphics chip:** 90 MB at once: about 60 for the place and 16 for the planes. Leave a place, give its pictures back.
- **Files go through `src/load.js`.** Everything has to look fine before its pictures arrive.
- **Pixels are likely what an iPhone runs out of first:** one light with shadows, no after-effects, few see-through layers.
- **Building a plane or a place freezes the picture for that long.** On a desktop slowed down 4 times: 30 ms for a plane, 55 for a place.
