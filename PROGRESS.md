# Lahore — The Open World: progress

Last updated: 24 December 2026, 23:43

**Where it stands:** you can play it, on this computer or online at [lahore3d.vercel.app](https://lahore3d.vercel.app). Walk through Lahore, talk to people, browse and haggle in shops, buy and wear clothes, eat, hire a motorbike, run your own roadside stall, and find your way with a searchable city map and turn-by-turn directions. It starts from a proper main menu, a new game opens with a flight over the city, and games can be saved and loaded. The streets have sound: traffic, horns, market voices, footsteps, rain and the call to prayer. On this MacBook Pro it runs at a steady 60 frames per second with the High setting.

Contents: [What's done](#whats-done) · [What's left](#whats-left) · [Key design decisions](#key-design-decisions) · [How to run the game](#how-to-run-the-game) · [Known bugs](#known-bugs)

## What's done

| Part | State | Notes |
|---|---|---|
| Real map data | Done | 685,084 building footprints, 62,658 roads, ground elevation, satellite colour and tree cover, 29,934 searchable places and 491 neighbourhoods. Packed into 53 MB in [public/data](public/data). |
| World streaming | Working | Loads detail around you and simpler city further out, built on background threads. |
| Roads and ground | Working | Lanes, kerbs, medians, bridges, underpasses and paved forecourts in the markets. |
| Street furniture | Working | 64 props: lamp posts, electric poles with wires, working signal posts, air conditioners, benches, crates, tea stalls, fruit and clothes carts with their vendors, and kiosks. |
| Night | Working | Street lamps, lamps on electric poles, lit windows, shop fronts, headlights and signals light the streets, and the far city glitters. Shops close late in the evening. |
| Shop shelves | Working | 16 kinds of shop, each showing its own modelled goods with real depth as you walk past. |
| Buildings | Working | 1,395,725 buildings in 13 styles, from walled-city houses to plazas and villas, with shop fronts, signs, balconies and rooftop clutter. |
| Sky, sun and shadows | Working | Real sun position, haze, clouds and shadows. |
| Trees and grass | Working | Five scanned tree types with wind, plus grass on lawns. 1,227,397 trees placed from the satellite's vegetation layer. |
| People and clothes | Working | 7 body types, 27 everyday looks (shalwar kameez, waistcoats, topis, dupattas, abayas, shirts and jeans) with changeable colours and prints, and 71 movements from walking to riding a bike. |
| Player | Working | Walk, sprint, jump, crouch, wade, collisions with walls, people and vehicles, and a third-person camera that stays out of walls. Sitting works. `V` switches to first person, where you see your own arms and body. `Space` in front of a wall climbs it, up to about 2.3 m. |
| Crowds | Working | Up to about 330 people around you: street walkers, pairs, shopkeepers, customers and diners. Busier in bazaars and at busy hours. You can stop and talk to them about the area, directions, food and life. |
| Shops | Working | Walk in, talk to the shopkeeper, browse 113 goods and 20 garments with prices, try clothes on, buy, and carry it all in your bag. You can also haggle, eat at the counter and buy packs for resale. |
| Your own business | Working | Eight trades (tea, fruit, burgers, phones, toys, books, clothes, shoes). Buy stock, choose a legal spot, set prices, haggle with real passers-by and read your profit chart. Hire a helper to sell while you are away, move up to a bigger stall, and sell stock to dealers. Rent and wages are taken each night. |
| City map | Working | `M` opens it. Search 29,934 real places, zoom, drag, satellite view, pins, favourites, routes by car or on foot, and a rickshaw ride across town for a fare. The small map, turn instructions and arrows on the road guide you there. |
| Vehicles | Working | 27 models: rickshaws, Qingqis, Mehrans, Carry vans, Corollas, motorbikes, buses, painted trucks, a tonga and more, with riders, dust and working lights. |
| Traffic | Working | Up to 280 vehicles that keep left, obey signals, give way, overtake and squeeze past each other. Parked vehicles line the streets. You can hire a parked vehicle for the day and drive it, from outside or from the driver's seat with working dials. |
| Landmarks | Working | 30 hand-modelled places on their real plots: Minar-e-Pakistan with stairs, lift and viewing gallery, Badshahi Mosque, Lahore Fort (Alamgiri Gate, Sheesh Mahal, Naulakha, walls), Hazuri Bagh, Data Darbar, Wazir Khan Mosque, Delhi Gate, the Mall Road buildings, the Railway Station with platforms and trains, Emporium and Packages malls with three- and four-storey halls, Pace, Arfa Tower, Liberty Plaza and Fort Road Food Street. Floodlit at night, with visitors. The Minar's steps, lift and viewing gallery work. In both malls you can walk up the escalators to every floor. They are fixed steps and do not move. |
| Railway and Orange Line | Working | Real track routes with sleepers and rails, the raised Orange Line on its piers, and 56 real metro, bus and rail stations. The raised stations can be climbed. Trains stand still for now. |
| Main menu | Working | New game, Continue, Load, Settings and Exit over live views of Lahore. Pause, a page about your character with places, money and photos, and full credits. |
| Opening flight | Working | About 40 seconds in one take: over the Walled City, past Badshahi Mosque, round Minar-e-Pakistan and down to your character, then you are in control. `Space` skips it. |
| Your character | Working | Name, man or woman, face, skin, hair and clothes, chosen on the live character. |
| Saving | Working | Six slots plus an autosave every few minutes and when you leave. Saves live in the browser. |
| Weather | Working | Clear, cloudy, rain with splashes and puddles, fog and dust. It changes by itself, or you can fix it in Settings. |
| Sound | Working | Public-domain street recordings from Lahore, Karachi, Delhi and Puducherry for traffic, markets, vendors, horns and the call to prayer. Engines, footsteps, rain, wind and thunder are made by the game, and so is the music. I can measure the sound but not hear it, so please judge the balance. |
| Parks | Working | Lamps, benches with people on them, and a lake you can wade into. |
| Workshop page | Working | Shows the running game on the left and a live build log on the right. |
| Online version | Working | Live at [lahore3d.vercel.app](https://lahore3d.vercel.app), with the data packed to about 97 MB. A first visit downloads about 55 MB. Downloads that hang or break off are made again: the game still started with 33 requests sabotaged on purpose. |
| GitHub | Working | [rayanjalil/Lahore3D](https://github.com/rayanjalil/Lahore3D), one commit per improvement. |
| Phones | Working on a virtual Android phone | Touch controls, pages arranged for small screens, and a light graphics level that the game picks by itself. Tested on a virtual Pixel 8: a new game, walking, shopping, the map, hiring and driving a car. **Not tested on an iPhone**, because this Mac has no way to imitate one. Older phones with little memory may still struggle. |
| Slower laptops | Working | The game guesses a level from the graphics chip and steps down by itself when it runs slowly. Tested by slowing this Mac's processor 8 times: it went from 10 to about 52 frames a second in half a minute. |
| Other browsers | Working | Chrome, Firefox and Safari's engine all start the game, show the crowd and run smoothly. Only Chrome has been played through at length. |


## What's left

All the systems you asked for are in the game and work together. These are the real limits:

- **It is not a photo-exact copy of Lahore.** Streets, parks, water and landmarks are in their true places. Ordinary buildings are generated in Lahore's styles, and about half of them stand where the satellite shows a building but no outline exists.
- **You cannot enter every building.** You can go into the ground-floor shops and halls, the malls, the stations and the open parts of the landmarks, but not into homes or offices.
- **Conversations are text.** There is no free Urdu voice that fits, so people do not speak aloud beyond the recorded street sounds.
- **Trains and escalators stand still.**
- **Vehicles are hired by the day.** You cannot buy one yet.

Good next steps: trains that move, spoken Urdu, buying a vehicle, birds in the sky, and your own ears on the sound balance, which I can measure but not hear.

## Key design decisions

- **It runs in the browser, not Unreal or Unity.** You asked for web-based and light on disk. It uses three.js (WebGL 2), TypeScript and Vite. The project is about 410 MB: 128 MB of game files, 151 MB of `node_modules` and 129 MB of Git history.
- **Open map data, not Google's 3D city.** Google's needs a paid-account key, and I could not confirm it covers Lahore. The city comes from OpenStreetMap, Overture Maps, satellite building heights and Sentinel-2 imagery instead.
- **Roughly half the buildings are generated.** Open data has no outlines for many buildings that the satellite heights show, mostly in the old city and informal areas. For those I generate 746,134 buildings along the real lanes, where the satellite shows something built. Their position and height are guided by real data, but their outlines are invented.
- **Landmarks are modelled individually.** Generic buildings are removed from those plots, so nothing generic stands in for a real landmark. Overall shapes, footprints and main dimensions follow real data where I found it; fine ornament is my own interpretation, not a scan.
- **One coordinate system for everything.** Metres from 31.5250° N, 74.3450° E, with +X east and +Z south. The world and the map screen share it, so directions and routes match reality. It covers about 24 × 21 km.
- **Shop signs and adverts are fictional.** Real names are used only for landmarks, malls, roads and map places.
- **The online version is uploaded from this computer.** A push to GitHub does not change the live site. Vercel's free plan includes [100 GB of traffic a month](https://vercel.com/docs/plans/hobby), which is roughly 1,800 first visits, and can pause the site for about 30 days if it goes over. To publish a new version, see [How to run the game](#how-to-run-the-game).
- **Assets are free to use, but some need credit.** Textures, trees, bodies and movements are public domain (CC0). The vehicles and some of the clothes are CC-BY, so their authors must be listed in the credits.

## How to run the game

```bash
cd ~/Documents/vscode/newgame   # or wherever you cloned it
npm install     # first time only
npm run dev
```

Then open:

- The game: http://localhost:5173
- Side-by-side workshop page: http://localhost:5173/studio.html

To publish a new version online, use Vercel's command-line tool from the project folder. The upload limit on the free plan is 100 MB, and the build is about 97 MB:

```bash
npx vercel build --prod
npx vercel deploy --prebuilt --prod
```

If `npm run dev` says port 5173 is in use, the game is already running, so just open the links.

Click the picture once so the mouse can look around. Every key can be changed in Settings:

| Key | What it does |
|---|---|
| `W` `A` `S` `D`, mouse | Move and look |
| `Shift`, `Space`, `C` | Sprint, jump or climb, crouch |
| `E` | Talk, enter, buy, sit, get in or out |
| `M` | City map |
| `I` | Bag and clothes |
| `B` | Set up or manage your stall |
| `H` | Horn while driving, call out to customers at your stall |
| `L` | Headlights |
| `P`, `V` | Take a photo, change camera |
| `1` `2` `3` | Answer a customer who is haggling |
| `Tab` | Your page: places, money, photos, resting |
| `Esc` | Pause, or close a page |

Two shortcuts for testing. To skip the menu and start in the street, use `?play&at=x,z,direction&t=hour`, for example http://localhost:5173/?play&at=-3290,-5050,90&t=17 for Anarkali Bazaar. To fly a free camera, use `?cam=x,height,z,direction,tilt&t=hour`, then `W` `A` `S` `D` to move, `E` and `Q` for up and down, and drag to look:

- Greater Iqbal Park: http://localhost:5173/?cam=-3360,1.7,-7400,150,-2&t=16.2
- Above the park: http://localhost:5173/?cam=-3100,70,-7200,45,-15&t=16.8

You can also add `&w=` with `sunny`, `cloudy`, `rain`, `fog` or `dusty`, and `&q=` with `low`, `medium`, `high` or `ultra`.

## Known bugs

| Bug | Status |
|---|---|
| A few vehicles brush through each other at busy junctions (about 1 to 4 pairs out of 280 at any moment). | Open, minor. |

Fixed and checked on screen on 24 December: returning visitors seeing old cars for a day after an update, crumpled cars and vans in the distance, motorbikes missing under far-away riders, sellers missing on light graphics levels, opening lines left on screen after skipping the flight, dark band across the ground, blue smear on the horizon, pale leaves, missing road surface at junctions, half-empty Walled City, newly built data files loading as a web page, bare orange soil in the markets, shop shelves showing plain coloured blocks, people, vehicles and tree crowns vanishing in busy places, giant kiosks, ordinary buildings standing inside landmark grounds, empty mall halls, missing shopkeepers, unlit roads too dark to ride at night, invisible direction arrows, banded palm trunks, small black specks, a greenish haze, puddles that looked like snow, falling forever through the park lake, a creased canal, a pitch-dark park, drivers whose legs poked through the car, dotted glass, black windscreens in first person, a pedestrian fault that could stop the sound, paving that changed between starts, mall floors nobody could reach, streets without people in Firefox, short freezes when new streets loaded, overlapping speech bubbles, passers-by blocking the camera at shop counters, a menu view filmed from under the mosque floor, a 16-second black screen before the opening flight, passers-by walking through the camera, a loading screen that could wait for ever on a bad connection, shop lists that did not react to the mouse when opened from a conversation, a camera that stopped following the mouse after Esc or after the full opening flight, and a diagonal pattern on the park lake.

Frame rate on this MacBook Pro (M5) at full screen, 3024 × 1890, measured on 24 December. The game itself stops at your screen's refresh rate; these are the rates without that limit:

| Preset | Anarkali Bazaar, 5 pm | Mall Road crossing | Minar-e-Pakistan |
|---|---|---|---|
| Ultra | 41 | 50 | 39 |
| High (standard) | 68 | 84 | 60 |
| Medium | 96 | 115 | 89 |
| Low | 181 | 222 | 181 |

With the limit on, High ran at a steady 60 with no frame longer than 19 ms, including in rain at the Railway Station.

The raw downloads (1.8 GB) were deleted on 24 December to free space. The game does not need them. To rebuild the map, scripts in [tools](tools) fetch the map data, textures and trees again. The vehicles, bodies, movements and sounds were downloaded by hand, so changing how those are converted would mean downloading them again from the sources in [CREDITS.md](CREDITS.md).
