# Architecture

How the game is put together, for anyone who wants to read or change the code.

## One coordinate system

Everything is in metres from 31.5250° N, 74.3450° E. `+X` is east, `+Z` is south, `Y` is up. The 3D world, the map screen, the router and the save files all use these numbers, so a place on the map is always the same place in the street. The world covers about 24 × 21 km.

There is no floating origin. Meshes are built in the local space of their tile or landmark, and instances are stored relative to a nearby whole-metre anchor, which keeps them steady far from the centre.

## From open data to a city

The Python scripts in [`tools/geodata`](../tools/geodata) run once and write [`public/data`](../public/data):

| Step | Result |
|---|---|
| `fetch_osm.py`, `fetch_overture.py`, `fetch_heights.py`, `fetch_raster.py` | Raw roads, places, footprints, building heights, elevation and satellite colour |
| `build_roads.py` | `graph.bin`: 153,672 directed road pieces with class, width, lanes, names and bridges |
| `infill.py`, `build_buildings.py` | Buildings with heights, including the ones open data is missing |
| `build_chunks.py` | 528 tiles of 1,024 m with buildings, trees and ground cover |
| `build_stations.py`, `build_map.py` | Metro and railway stations, and the shapes for the map screen |

The game never needs the raw downloads.

## Threads

| Thread | Job |
|---|---|
| Main | Input, simulation, animation of the player, drawing |
| World workers ([`world.worker.ts`](../src/workers/world.worker.ts)) | Turn a tile into road, building, water and ground meshes, and place street furniture |
| Sound worker ([`synth.worker.ts`](../src/workers/synth.worker.ts)) | Renders engines, footsteps, rain and thunder at start-up |

## Streaming and detail

[`world.ts`](../src/world/world.ts) keeps three rings around the player: full street detail, simplified blocks, and a far city that fades into the haze. Buildings, trees, people and vehicles each have their own detail levels. Only what the camera can see is drawn, and repeated things are drawn as instances.

Triangles cost more than pixels here, so a city block is prepared in a way that lets most of it be skipped. [`split.ts`](../src/world/split.ts) sorts each block's triangles into cells of 64 or 128 m, and inside a cell by the thickness of the part they belong to. The camera and every shadow layer then draw only the cells they can see, and leave out railings, ledges and wires that would be thinner than about half a pixel at that distance. Trees are sorted by distance in the same spirit, and far buildings are boxes with only the three sides that face the camera.

Simulation also gets cheaper with distance. People beyond about 45 m stop steering around each other, and beyond the crowd radius they do not exist until you come closer.

## Drawing

The renderer is three.js on WebGL 2. Its standard material is extended through `patch()` in [`globals.ts`](../src/render/globals.ts), so every surface shares the same sunlight, three shadow cascades, cloud shadows, street lamps, wet ground and haze. An unpatched material will look wrong.

[`post.ts`](../src/render/post.ts) adds ambient occlusion, bloom, light shafts, a soft background during conversations, exposure and film grading. The two lightest levels smooth edges with FXAA instead of multisampling.

## Even frames

A game that streams a city stutters if one frame has too much to do. Three things keep it even:

- **Shaders are compiled behind the loading screen.** `warm()` in [`game.ts`](../src/game/game.ts) draws one of everything once, after the sky and lamps are set, because each shader depends on them. The compiled programs are then held for good.
- **New blocks arrive in small steps.** Meshes come ready-made from the workers, and the map paints building outlines in sixteen pieces per square kilometre.
- **The drawing resolution adapts.** `pace()` in [`settings.ts`](../src/game/settings.ts) lowers it in steps when frames run late, and raises it again when there is room. If two steps bring nothing, the processor is the limit, so it goes back to the sharper picture.

`tools/profile.mjs` shows which functions fill the slowest frames.

## Phones and slower laptops

[`device.ts`](../src/core/device.ts) looks at the graphics chip and the kind of pointer, and suggests one of five levels: Phone, Low, Medium, High or Ultra. They are listed in `QUALITY` in [`engine.ts`](../src/render/engine.ts). If the game still runs too slowly, `ease()` in [`settings.ts`](../src/game/settings.ts) moves to the next lighter level and says so on screen. It never overrules a level the player has picked.

On the two lightest levels, textures are half size and houses are built from fewer pieces. On phones, the long street recordings are also kept in one channel at half the rate.

[`touch.ts`](../src/ui/touch.ts) turns thumbs into the same input the keyboard gives, so the rest of the game does not know the difference. [`small.css`](../src/ui/small.css) rearranges the pages for small screens, upright or sideways.

A phone may take the graphics away when another app needs the memory. The game then saves, reloads the page and carries on from the same spot (`lost()` in [`shell.ts`](../src/game/shell.ts)).

## People

Bodies come from MakeHuman and share a 31-bone skeleton. The crowd reads its poses from one baked texture. The player and up to 95 nearby people have a live pose in the same texture, which allows blending, looking around and reaching for a steering wheel ([`puppet.ts`](../src/actors/puppet.ts)).

[`crowd.ts`](../src/actors/crowd.ts) decides who exists and what they do: walkers on real streets, shopkeepers and customers in open shops, diners, worshippers, families in parks and people on benches. Numbers follow the place, the hour and the rain.

[`talk.ts`](../src/game/talk.ts) runs conversations. [`voices.ts`](../src/audio/voices.ts) says the lines: 279 short recordings, made beforehand with the open Kokoro-82M speech model, in five kinds of voice. Lines on the phone are filtered to sound like a phone.

[`social.ts`](../src/game/social.ts) holds friends, dates and parties, and [`friends.ts`](../src/game/friends.ts) what the game remembers about each of them. The party house and the café row are ordinary landmarks in [`src/world/marks`](../src/world/marks), so streaming treats them like any other building.

## Jobs and vehicles

[`work.ts`](../src/game/work.ts) covers rickshaw fares, food deliveries and used vehicles. A passenger waves only when a rickshaw comes past slowly. A vehicle you own is part of the save file and is put at the nearest free kerb when you ask for it.

## Trains

[`metro.ts`](../src/world/metro.ts) runs the Orange Line: a timetable gives the place of every train at any moment, so trains far away cost nothing. Doors, tickets and the ride itself only exist near the player. [`train.ts`](../src/world/train.ts) does the same for the main line. It strings the pieces of track from the map together, and closes level crossings to traffic while a train passes.

## Traffic

[`traffic.ts`](../src/traffic/traffic.ts) drives up to 280 vehicles along the road graph. Each follows the one in front with the intelligent driver model, keeps left, obeys the signals in [`signals.ts`](../src/traffic/signals.ts), gives way, and stops for people crossing.

Each vehicle has four detail levels. The nearest is the real model. Simplifying that model further would tear its paintwork, so the distant levels are something else: a closed shell wrapped around the model, painted with pictures of it taken from the left, right, top, front and back. [`shell.html`](../tools/vehicles/shell.html) makes them, and the picture's alpha channel tells the shader what takes the paint colour and what is a lamp. A car costs about 1,200, 450 and 170 triangles that way.

## Birds and kites

[`flock.ts`](../src/world/flock.ts) moves both entirely on the graphics chip. Each bird or kite is one instance with a random number, and the vertex shader works out where it is.

## Money and trade

[`src/economy`](../src/economy) holds goods, prices, shops and stalls. A passer-by at your stall has a budget, a taste and a mood. They look, ask, haggle, buy or leave. Rent and wages go out at midnight, and a helper keeps selling while you are elsewhere.

## Finding the way

[`router.ts`](../src/nav/router.ts) searches the same road graph the traffic uses, with one-way streets and turn costs. [`guide.ts`](../src/nav/guide.ts) turns the route into written directions, arrows on the road and the line on the small map.

## Sound

[`sound.ts`](../src/audio/sound.ts) mixes three kinds of sound: recordings (traffic, markets, vendors, horns, the call to prayer), generated effects from [`synth.ts`](../src/audio/synth.ts), and music from [`music.ts`](../src/audio/music.ts) that picks a raga for the hour. Streets, halls and rooms each have their own echo.

## Saves

Six slots and an autosave live in the browser's local storage ([`save.ts`](../src/game/save.ts)). Nothing is sent anywhere.

## Online

`npm run build:web` builds the site, then [`squeeze.mjs`](../tools/squeeze.mjs) packs every `.bin` file in the result with Brotli, from 89 MB down to 51 MB. The files keep their names, so the server has to send them with `Content-Encoding: br`; [`vercel.json`](../vercel.json) does that. The browser unpacks them, and the game code does not notice.

Surface textures are WebP, with a half-size set for every preset below Ultra.

Each data folder gets a fingerprint at build time ([`vite.config.ts`](../vite.config.ts)), which the game adds to its addresses. Returning players download only the folders that changed.

Animation tables are folded so that no picture is taller than 4096 pixels. Some browsers and older graphics chips refuse anything over 8192.

Every download goes through [src/core/net.ts](../src/core/net.ts). A request that fails or is cut off is made again, up to six times. If nothing at all has arrived for 12 seconds, the open requests are started over. Files that are needed a little later, such as the trees, start downloading together with the first batch, and a map square that could not be fetched is asked for again the next time you come near it.

## Testing

The tools drive the real game in Chrome:

| Tool | Use |
|---|---|
| `tools/play.mjs` | Presses keys, runs checks and takes pictures |
| `tools/tour.mjs` | Photographs a list of places and times of day |
| `tools/listen.mjs` | Records and measures the sound |
| `tools/clip.mjs` | Films a few seconds of play |
| `tools/profile.mjs` | Explains slow frames |
| `tools/simtraffic.mjs` | Counts vehicles that overlap at busy junctions |
| `tools/vehicles/lab.html` | Shows every vehicle side by side at a chosen detail level |
| `tools/clicks.mjs` | Starts a new game with the mouse captured and clicks through a shop, the map, the bag and the pause page |
| `tools/capture.mjs` | Checks that the mouse is let go and taken back at the right moments |
