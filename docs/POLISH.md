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

The build thread merges the shared branch into `main` when a whole piece looks finished on every screen, in about this order:

1. **The 3D:** planes, places, map and hangar together, once they share the same light.
2. **The page:** the new interface on every screen, with the start page, icon and settings.

If one is done long before the other, it goes out on its own. Before each one: the whole game played at 360 x 640 and 390 x 760, every
picture looked at, the rules tests, `tools/phone.mjs`, and a look at speed.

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

- **Kelbo picks the direction of the interface** from the mock-ups. Until then, build what works with any of them. The start page and the
  icon follow the same pick.
- **Daylight.** It's a bright game about the North, with the hangar at night as the one dark place. Longlight's other games already have the
  dark consoles, blueprints and glass panels (section 9 of `LONGLIGHT-STUDIO.md`).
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

## Starting limits

The speed thread can change these once it has measured. `BUDGET` in `tools/play.mjs` is the one the check enforces.

- 700 draw calls and 400,000 triangles in any view, shadows included.
- About 3 MB to download before the first takeoff, and 12 MB for the whole game.
- No picture wider than 2048 pixels, and 1024 where it isn't seen up close.
