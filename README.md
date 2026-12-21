# Siren Isles

Hear the siren, learn what is coming, and be standing when it stops. A survival world for [Project MMO](https://brickwall.dev/mmo/), for 1 to 16 players.

![Saltmarket, drawn by the preview tool](town.png)

![The map from above](preview.png)

Everyone waits on the Lookout in the middle of the sea. Each round takes them to one of three isles, names a disaster, and gives them eight seconds before 75 seconds of it. The fallen watch from the Lookout until the next round. From round four, up to half the rounds bring two at once, though the tide always comes alone. Streaks and rounds survived are saved.

| Isle | Character |
| --- | --- |
| Saltmarket | A harbour town: a warehouse with a roof and loft, a clock tower with a winding ramp, a long fish hall, an open square |
| Kestrel Terraces | A stepped stone hill in a meadow, with crossing tunnels underneath |
| Breaker Yard | Steel decks on stilts, a container stack to hop up, a workshop, open ground |

| Disaster | How to live |
| --- | --- |
| King Tide | Climb above 8.5 m before the water does |
| Starfall | Stay out of the red rings. Roofs do not help |
| Sky Forge | Stay low. Lightning hunts anyone above 2.5 m |
| Wildfire | Each patch smokes, burns once, then is safe ash |
| Tremor | Leave the buildings for open ground, and dodge the fissures |
| The Reaping Wind | Keep away from the funnel. A roof weakens its pull |
| Green Rain | Get under a roof, and move when it leaks |

## Changing it

- `scripts/server/rounds.luau` holds the rounds and the disasters. Each disaster is one entry in `disasters`, with a `step` and a `touch` function. Timings are at the top.
- `scripts/client/screen.luau` draws the markers, effects and screen.
- `tools/kit.mjs` holds the generators: houses, trees, rocks, paving, windows, stonework, machines. Each takes a seed.
- `tools/build.mjs` lays out the isles, dresses every wall, edge and ramp by rule, and writes the map, models, sounds and `world.json`. Run `node tools/build.mjs` after editing it.
- `node tools/preview.mjs` redraws the map. `node tools/preview.mjs town.png 34,17,-60,-4,2,-100` draws a view from one point toward another. It shows shape, colour and shadow, not the game's surface patterns or lamps.
- `node --test` runs the checks: every disaster with 1 and 16 simulated players on the real map. They use a mock of the engine, so playtest after changes too.
