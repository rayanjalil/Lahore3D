<div align="center">

# لاہور · LAHORE — The Open World

**The real city of Lahore, open to walk, drive and trade in, running in a web browser.**

### [Play it now: lahore3d.vercel.app](https://lahore3d.vercel.app)

[![Play in the browser](https://img.shields.io/badge/play%20in%20the%20browser-lahore3d.vercel.app-f3a91c?logo=vercel&logoColor=white)](https://lahore3d.vercel.app)
![three.js](https://img.shields.io/badge/three.js-0.188-000000?logo=threedotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-7-3178c6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8-646cff?logo=vite&logoColor=white)
![WebGL 2](https://img.shields.io/badge/WebGL-2-990000?logo=webgl&logoColor=white)
![Map data](https://img.shields.io/badge/map%20data-OpenStreetMap-7ebc6f?logo=openstreetmap&logoColor=white)

<img src="docs/media/flight.webp" width="100%" alt="The opening flight, coming in over Greater Iqbal Park towards Minar-e-Pakistan">

| 1,395,725 | 10,478 km | 1,227,397 | 29,934 | 30 |
|:---:|:---:|:---:|:---:|:---:|
| buildings | of roads | trees | searchable places | hand-modelled landmarks |

</div>

There is no fictional map here. The streets, the canal, the parks and the landmarks stand where they stand in Lahore, on one coordinate system that the 3D world and the in-game map share. Walk out of Anarkali, climb Minar-e-Pakistan, and Badshahi Mosque is exactly where it should be.

## In motion

| Driving a Mehran down Cooper Road | Evening on Fort Road Food Street |
|:---:|:---:|
| <img src="docs/media/drive.webp" alt="First-person driving with working dials"> | <img src="docs/media/walk.webp" alt="Walking down Fort Road Food Street under string lights"> |

## Play it

**In the browser:** open **[lahore3d.vercel.app](https://lahore3d.vercel.app)** on a computer or a phone. Chrome is the most tested browser; it also runs in Firefox and in Safari's engine. The first visit downloads about 55 MB, so give the loading screen a moment.

The game picks a graphics level that suits your device, and steps down by itself if it runs slowly. You can choose your own under Settings. An M5 MacBook Pro holds 60 frames a second at full screen on High.

**On a phone:** open the same link and hold the phone sideways. Phone play has been tested on a virtual Android phone, not yet on an iPhone. An older phone with little memory may struggle.

**On your own computer:** you need [Node.js](https://nodejs.org) 22 or newer and a recent version of Chrome.

```bash
git clone https://github.com/rayanjalil/Lahore3D.git
cd Lahore3D
npm install
npm run dev
```

Open **http://localhost:5173**. Either way, choose **New game**, make your character, and the camera flies you in.

There is also a [workshop page](https://lahore3d.vercel.app/studio.html) that shows the running game next to the story of how each part was built.

To host your own copy, run `npm run build:web`. It makes a `dist` folder with the game data already compressed; [`vercel.json`](vercel.json) holds the headers a server needs to send with it.

## What you can do

- **Explore on foot.** Walk, sprint, jump, crouch, wade through the canal, sit on a park bench, or switch to first person.
- **Meet people.** Up to about 330 people around you walk, shop, eat, pray, work and take photos. Stop anyone and ask about the area, the food or the way.
- **Shop.** Sixteen kinds of shops with 113 goods and 20 garments in many colours. Browse, haggle, wear what you buy, eat what you order.
- **Run a roadside business.** Buy stock wholesale, pick a legal spot, set your prices, haggle with real passers-by, hire a helper, pay rent and wages, and grow from a cart to a kiosk.
- **Drive.** Rickshaws, Qingqis, motorbikes, Mehrans, vans, buses and painted trucks, in traffic that keeps left, obeys signals and squeezes past.
- **Find your way.** Press `M` for the city map: search, zoom, drop pins, save favourites, and follow turn-by-turn directions along the real road network.
- **Watch the day pass.** Sunrise, winter haze, sunset, lit streets at night, rain with puddles, fog and dust.
- **Listen.** Street recordings, bargaining, horns, footsteps and the call to prayer.

## Places to see

| | |
|:---:|:---:|
| <img src="docs/media/minar.jpg" alt="Minar-e-Pakistan"><br>**Minar-e-Pakistan** · climb the steps, take the lift, look over the city | <img src="docs/media/badshahi.jpg" alt="Badshahi Mosque at sunset"><br>**Badshahi Mosque** · across its great courtyard |
| <img src="docs/media/assembly.jpg" alt="Punjab Assembly"><br>**Punjab Assembly** · one of the Mall Road buildings | <img src="docs/media/canal.jpg" alt="Lahore Canal"><br>**The Canal** · straight through the middle of the city |
| <img src="docs/media/street.jpg" alt="A bazaar street"><br>**The bazaars** · every shop front has its own goods | <img src="docs/media/map.jpg" alt="The city map"><br>**The city map** · 29,934 places you can search |
| <img src="docs/media/gallery.jpg" alt="The view from the gallery of Minar-e-Pakistan"><br>**From the Minar's gallery** · the park lake, the old city and Badshahi Mosque | <img src="docs/media/mall.jpg" alt="Inside Emporium Mall"><br>**Emporium Mall** · walk up floor by floor |

Also modelled: Lahore Fort, Hazuri Bagh, Data Darbar, Wazir Khan Mosque, Delhi Gate, Lahore Railway Station, the Museum, the GPO, Tollinton Market, the Town Hall, WAPDA House, Governor House, the cathedrals, Fort Road Food Street, Liberty, Pace, Packages Mall, Arfa Tower, and the raised Orange Line with its stations.

## Controls

| Key | What it does |
|---|---|
| `W` `A` `S` `D` and mouse | Move and look |
| `Shift` `Space` `C` | Sprint, jump or climb, crouch |
| `E` | Talk, enter, buy, sit, get in or out |
| `V` | First person or third person |
| `M` | City map |
| `I` | Bag and clothes |
| `B` | Set up or manage your stall |
| `H` `L` | Horn (or call customers), headlights |
| `P` | Take a photo |
| `Tab` | Your page: places, money, photos |
| `Esc` | Pause |

Every key can be changed in Settings.

On a phone, the left thumb walks (pull the stick far out to run) and the right thumb looks around. Tap the marigold card to talk, buy or get in. Buttons cover the map, bag, stall, camera, jump and crouch, and while driving: gas, brake, horn and lights. Pinch to zoom the map.

## How it works

```mermaid
flowchart LR
  subgraph Data["City data, built once"]
    OSM[OpenStreetMap roads and places] --> PIPE[Python pipeline]
    OV[Overture buildings] --> PIPE
    SAT[Satellite heights and colour] --> PIPE
    PIPE --> CH[528 map tiles]
  end
  subgraph Threads["Background threads"]
    CH --> W[World workers: roads, buildings, water]
    SY[Sound worker: engines, rain, footsteps]
  end
  subgraph Game["Main thread"]
    W --> R[Renderer]
    AI[Crowd and traffic] --> R
    PL[Player and vehicles] --> R
    ECO[Shops, stalls, money] --> AI
    NAV[Map, search, routes] --> PL
    SY --> AU[Audio mix]
  end
  R --> S((Screen))
  AU --> SP((Speakers))
```

The code is split by job, and each folder can be read on its own:

| Folder | What is inside |
|---|---|
| [`src/world`](src/world) | Streaming, roads, buildings, landmarks, railway |
| [`src/render`](src/render) | Sky, sunlight, shadows, weather, materials, trees |
| [`src/actors`](src/actors) | Crowd behaviour, bodies, clothes, animation |
| [`src/traffic`](src/traffic) | Vehicles, driving rules, signals, the driver's cabin |
| [`src/economy`](src/economy) | Goods, prices, shops, stalls and their customers |
| [`src/nav`](src/nav) | Place search, routing, turn-by-turn guidance |
| [`src/game`](src/game) | Player, camera, physics, conversations, saves |
| [`src/audio`](src/audio) | City sound, generated effects, music |
| [`src/ui`](src/ui) | Menus, map, bag, shop and stall screens |
| [`tools`](tools) | The data, model, clothing and sound pipelines, and the test tools |

More detail: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Progress, open bugs and what comes next: [PROGRESS.md](PROGRESS.md).

## What is real and what is not

- **Real:** the road network, place names, water, parks, ground elevation, and 685,084 building outlines with satellite-measured heights.
- **Filled in:** open data has no outline for many buildings, mostly in the old city. For those, 746,134 buildings are generated along the real lanes, where satellites show something built.
- **Modelled by hand:** the landmarks. Footprints and main dimensions follow published data where it exists. Fine ornament is interpretation, not a scan.
- **Invented:** shop names, adverts and the people.

## Credits

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under the Open Database Licence. Every model, texture, recording and data source is listed in [CREDITS.md](CREDITS.md), and inside the game under **Credits and sources**.

Game © 2026 Muhammad Rayan Jalil.
