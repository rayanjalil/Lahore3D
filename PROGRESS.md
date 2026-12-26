# Lahore — The Open World: progress

Last updated: 26 December 2026, late evening

**Where it stands:** you can play it, on this computer or online at [lahore3d.vercel.app](https://lahore3d.vercel.app). Walk through Lahore, talk to people who answer out loud, shop, eat, dress up, ride the Orange Line, call friends, take somebody to a café, go to a party in DHA, earn money with a stall, a rickshaw or food deliveries, buy your own car, and find your way with a searchable city map. It starts from a main menu, a new game opens with a flight over the city, and games can be saved and loaded. On this MacBook Pro it runs at a steady 60 frames per second with the High setting.

Contents: [What's done](#whats-done) · [What's left](#whats-left) · [Key design decisions](#key-design-decisions) · [How to run the game](#how-to-run-the-game) · [Known bugs](#known-bugs)

## What's done

| Part | State | Notes |
|---|---|---|
| Real map data | Done | 685,084 building footprints, 62,658 roads, ground elevation, satellite colour and tree cover, 29,934 searchable places and 491 neighbourhoods. Packed into 53 MB in [public/data](public/data). |
| World streaming | Working | Loads detail around you and simpler city further out, built on background threads. |
| Roads and ground | Working | Lanes, kerbs, medians, bridges, underpasses and paved forecourts in the markets. Raised junctions, where flyovers meet, have a proper deck and pillars. |
| Street furniture | Working | 64 props: lamp posts, electric poles with wires, working signal posts, air conditioners, benches, crates, tea stalls, fruit and clothes carts with their vendors, and kiosks. |
| Night | Working | Street lamps, lamps on electric poles, lit windows, shop fronts, headlights and signals light the streets, and the far city glitters. Shops close late in the evening. |
| Shop shelves | Working | 16 kinds of shop, each showing its own modelled goods with real depth as you walk past. |
| Buildings | Working | 1,395,725 buildings in 13 styles, from walled-city houses to plazas and villas, with shop fronts, signs, balconies and rooftop clutter. |
| Sky, sun and shadows | Working | Real sun position, haze, clouds and shadows. |
| Picture quality | Working | Light shafts through haze, soft background while you talk to someone, wet streets that mirror lights, smoother edges on every level, warmer daylight and brighter nights. Still 60 frames a second on High. |
| Trees and grass | Working | Five scanned tree types with wind, plus grass on lawns. 1,227,397 trees placed from the satellite's vegetation layer. |
| Birds and kites | Working | Flocks circle over the roofs by day, and paper kites fly over the old city in the afternoon. |
| People and clothes | Working | 7 body types, 40 everyday looks (shalwar kameez, waistcoats, topis, dupattas, abayas, shirts and jeans, hoodies, leather and varsity jackets, sunglasses) with changeable colours and prints, and 72 movements from walking to dancing. |
| Player | Working | Walk, sprint for as long as you like, jump, crouch, wade, collisions with walls, people and vehicles, and a third-person camera that stays out of walls. Sitting works. `V` switches to first person, where you see your own arms and body. `Space` in front of a wall climbs it, up to about 2.3 m. |
| Crowds | Working | Up to about 330 people around you: street walkers, pairs, shopkeepers, customers and diners. Busier in bazaars and at busy hours. You can stop and talk to them about the area, directions, food and life, swap numbers, or ask somebody out. |
| Voices | Working | People speak when you talk to them: passers-by, shopkeepers, baristas, friends on the phone and station announcements, 333 recorded lines in Urdu and English. The voices are computer-made with a free speech model, so some words sound a little foreign. |
| Friends, dates and parties | Working | `F` opens your phone. Four friends are in it from the start; add your own friends by name and call them. They join you for a walk or a café, lend a car, or drop you somewhere. You can ask somebody you meet for a date. They may say no, and then that is that. There is a house party in DHA every evening: get on the guest list or pay at the door, talk, dance, eat, and find a date. Drinks are soft drinks. |
| Cafés | Working | A row of three cafés in DHA, in the style of Pine Avenue, with baristas, sofas, neon, and a menu of Spanish lattes, cold coffee, cheesecake and club sandwiches. The names are invented. Pine Avenue itself lies south of the edge of the map. |
| Shops | Working | Walk in, talk to the shopkeeper, browse 120 goods and 32 garments with prices, try clothes on, buy, and carry it all in your bag. You can also haggle, eat at the counter and buy packs for resale. |
| Your own business | Working | Eight trades (tea, fruit, burgers, phones, toys, books, clothes, shoes). Buy stock, choose a legal spot, set prices, haggle with real passers-by and read your profit chart. Hire a helper to sell while you are away, move up to a bigger stall, and sell stock to dealers. Rent and wages are taken each night. |
| Jobs | Working | Drive a rickshaw and people on the footpath wave you down: take them where they want to go for a fare and a tip. Or ask in a restaurant whether they need a delivery rider: they lend you a motorbike and you take the food to a door. |
| Story | Working | "Dada Jaan's Chai", seven short chapters. Your grandfather's lost chai recipe was torn into four pieces, and an old cook, a kite maker, a bookseller and a rickshaw driver each want something for theirs. It ends with a choice, chai for everybody by the Minar, and a free tea cart. `J` opens the quest page. |
| Side quests | Working | Seven around the city, marked on both maps: street cricket, two timed races, a phone thief, a hungry wrestler, a lost boy and a photographer with a broken camera. Cricket and the races can be repeated for a better result. |
| Golden kites and fame | Working | A golden kite hides near each of the 34 famous places. Quests, kites and new places earn fame, and the city's name for you grows from "Just Off the Train" to "Lahore Ka Beta". |
| Ammi | Working | She rings now and then because the milk is finished. Bring it in six minutes, or meet her slipper, which never misses. |
| City map | Working | `M` opens it. Search 29,934 real places, zoom, drag, satellite view, pins, favourites, and routes by car or on foot. Click any spot and press **Go there now** to be there at once, or take a rickshaw for a fare. The small map, turn instructions and arrows on the road guide you. |
| Vehicles | Working | 27 models: rickshaws, Qingqis, Mehrans, Carry vans, Corollas, motorbikes, buses, painted trucks, a tonga and more, with riders, dust and working lights. Buy a used one on your phone, from a CD 70 for Rs 15,700 upwards. It is yours for good, and you can have it brought to you. |
| Traffic | Working | Up to 280 vehicles that keep left, obey signals, wait at level crossings, give way, overtake and squeeze past each other. Parked vehicles line the streets. You can hire one for the day and drive it, from outside or from the driver’s seat with working dials. |
| Landmarks | Working | 30 hand-modelled places on their real plots: Minar-e-Pakistan with stairs, lift and viewing gallery, Badshahi Mosque, Lahore Fort (Alamgiri Gate, Sheesh Mahal, Naulakha, walls), Hazuri Bagh, Data Darbar, Wazir Khan Mosque, Delhi Gate, the Mall Road buildings, the Railway Station with platforms and trains, Emporium and Packages malls with three- and four-storey halls, Pace, Arfa Tower, Liberty Plaza and Fort Road Food Street. Floodlit at night, with visitors. The Minar's steps, lift and viewing gallery work. In both malls you can walk up the escalators to every floor. They are fixed steps and do not move. |
| Railway and Orange Line | Working | Orange Line trains run in both directions every minute and a half, stopping at the 24 stations above ground. Buy a Rs 40 ticket at the window, go through the gate, ride and look out of the window. Pakistan Railways trains run on the real main line through the Railway Station, hooting at level crossings. 56 real metro, bus and rail stations stand in place. The two underground Orange Line stops have no building. |
| Main menu | Working | New game, Continue, Load, Settings and Exit over live views of Lahore. Pause, a page about your character with places, money and photos, and full credits. |
| Opening flight | Working | About 40 seconds in one take: over the Walled City, past Badshahi Mosque, round Minar-e-Pakistan and down to your character, then you are in control. `Space` skips it. |
| Your character | Working | Name, man or woman, 8 faces for men and 7 for women, skin, clothes, 15 named hairstyles for men and 14 for women (curtains, mullet, wolf cut, space buns and more) and 13 hair colours, chosen on the live character. The new faces and hair are a separate pack, style.bin, built by tools/people/style.sh. |
| Saving | Working | Six slots plus an autosave every few minutes and when you leave. Saves live in the browser. |
| Weather | Working | Clear, cloudy, rain with splashes and puddles, fog and dust. It changes by itself, or you can fix it in Settings. |
| Sound | Working | Public-domain street recordings from Lahore, Karachi, Delhi and Puducherry for traffic, markets, vendors, horns and the call to prayer. Engines, footsteps, rain, wind and thunder are made by the game, and so is the music. I can measure the sound but not hear it, so please judge the balance. |
| Parks | Working | Lamps, benches with people on them, and a lake you can wade into. |
| Workshop page | Working | Shows the running game on the left and a live build log on the right. |
| Online version | Working | Live at [lahore3d.vercel.app](https://lahore3d.vercel.app), with everything packed to about 98 MB. A first visit downloads about 55 MB. Downloads that hang or break off are made again: the game still started with 33 requests sabotaged on purpose. |
| GitHub | Working | [rayanjalil/Lahore3D](https://github.com/rayanjalil/Lahore3D), one commit per improvement. |
| Phones | Working on a virtual Android phone | Touch controls, pages arranged for small screens, and a light graphics level that the game picks by itself. Tested on a virtual Pixel 8: a new game, walking, shopping, the map, hiring and driving a car. **Not tested on an iPhone**, because this Mac has no way to imitate one. Older phones with little memory may still struggle. |
| Slower laptops | Working | The game guesses a level from the graphics chip and steps down by itself when it runs slowly. Tested by slowing this Mac's processor 8 times: it went from 10 to about 52 frames a second in half a minute. |
| Other browsers | Working | Chrome, Firefox and Safari's engine all start the game, show the crowd and run smoothly. Only Chrome has been played through at length. |
| Promo reels | Done | Two funny vertical films shot inside the game with its own streets, people, light and menus: "Ammi sent you to get milk" (30 seconds) and "Abba said get a job" (40 seconds: food delivery, chai stall, clothes, café, Orange Line, Minar, lake and map). The videos are kept outside this repository because of their size. |

## What's left

All the systems you asked for are in the game and work together. These are the real limits:

- **It is not a photo-exact copy of Lahore.** Streets, parks, water and landmarks are in their true places. Ordinary buildings are generated in Lahore's styles, and about half of them stand where the satellite shows a building but no outline exists.
- **You cannot enter every building.** You can go into the ground-floor shops and halls, the malls, the stations and the open parts of the landmarks, but not into homes or offices.
- **People say recorded lines.** They answer aloud, but from a fixed set of sentences. You cannot say anything you like to them.
- **Escalators stand still.** You walk up them.
- **The café row is not Pine Avenue itself.** That road lies about 4 km beyond the southern edge of the map, so the row stands in DHA with invented names. I used photos of DHA only to look at, because they belong to the people who took them.
- **Not tested on a real iPhone.** Safari's engine runs the game on this Mac.

Good next steps: a wider map that reaches Pine Avenue, homes you can own, and your own ears on the voices and the sound balance, which I can measure but not hear.

## Key design decisions

- **It runs in the browser, not Unreal or Unity.** You asked for web-based and light on disk. It uses three.js (WebGL 2), TypeScript and Vite. The project is about 410 MB: 128 MB of game files, 151 MB of `node_modules` and 129 MB of Git history.
- **Open map data, not Google's 3D city.** Google's needs a paid-account key, and I could not confirm it covers Lahore. The city comes from OpenStreetMap, Overture Maps, satellite building heights and Sentinel-2 imagery instead.
- **Roughly half the buildings are generated.** Open data has no outlines for many buildings that the satellite heights show, mostly in the old city and informal areas. For those I generate 746,134 buildings along the real lanes, where the satellite shows something built. Their position and height are guided by real data, but their outlines are invented.
- **Landmarks are modelled individually.** Generic buildings are removed from those plots, so nothing generic stands in for a real landmark. Overall shapes, footprints and main dimensions follow real data where I found it; fine ornament is my own interpretation, not a scan.
- **One coordinate system for everything.** Metres from 31.5250° N, 74.3450° E, with +X east and +Z south. The world and the map screen share it, so directions and routes match reality. It covers about 24 × 21 km.
- **Shop signs and adverts are fictional.** Real names are used only for landmarks, malls, roads and map places.
- **A push to GitHub publishes the game.** The Vercel project is connected to the repository, so it builds and publishes every push to `main` by itself in about a minute. Vercel's free plan includes [100 GB of traffic a month](https://vercel.com/docs/plans/hobby), which is roughly 1,800 first visits, and can pause the site for about 30 days if it goes over. To publish a new version, see [How to run the game](#how-to-run-the-game).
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

To publish a new version online, push to `main` on GitHub. You can also publish straight from this computer with Vercel's command-line tool. Its upload limit on the free plan is 100 MB, and the build is about 98 MB:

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
| `F` | Phone: friends, dates, buying a car |
| `J` | Quests, story and golden kites |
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

Fixed and checked on screen on 26 December: cars floating where flyovers meet (the deck had no underside), steps and walls across the road at raised junctions, no shopkeepers in malls and landmark shops, buttons covering the small map on upright phones, messages covering the turn panel, two copies of the same person after a date, kite strings crossing the menu picture.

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
