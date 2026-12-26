# Multi Flight

An open world flying game for phones and computers that runs in the browser. A small server hosts the page and passes everyone's position around, so you see your friends in the same sky.

![The Lyn over Miskolc, the seaplane Terne, the fighter Hauk, the biplane Bjørn and the glider Måke](docs/planes.jpg)

There are two maps, each 41 by 41 km:

- Skarvind, an invented country of fjords and snowy mountains with eight runways.
- Miskolc, the real city in Hungary with the Bükk mountains next to it, built from OpenStreetMap, Copernicus elevation data and satellite photos. It has the real roads and well over 100,000 buildings.

<img src="docs/miskolc-map.jpg" width="560" alt="The Miskolc map as the game shows it: the city in the middle, the Bükk to the west, the lakes of Nyékládháza in the south">

White bars are runways, yellow marks are places to find.

## Starting it

You need Docker.

```
git clone https://github.com/CzidorImre/Multi_Flight.git multi-flight
cd multi-flight
docker compose up -d --build
```

Open `http://<address of the server>:8480` on any phone or computer that can reach the server. If the server has a firewall, port 8480 (TCP) has to be open for your network.

To update later:

```
git pull
docker compose up -d --build
```

Without Docker it needs Node 22 or newer. `npm ci`, `npm run build`, then `npm start` puts it on port 8080.

## Playing together

1. Pick the map at the top of the menu.
2. Tap Fly together and type a name.
3. Join the open world, where everybody on that map meets, or make a private room.
4. Open the menu (top left) and tap Invite. Your friends scan the code with their phone camera and land in the same room, on the same map.

In the menu you can also fly straight to a friend or start a race. Everyone in the room gets 15 seconds to join a race, then there is a countdown. Missing a gate costs 5 seconds and a crash puts you back at the last gate with 3 seconds added. A dogfight starts the same way, see below.

The Say button sends short messages that appear above your plane. Time of day is shared, so if one person makes it night, it is night for the whole room.

## Dogfights

![A Gripen firing at another one over Miskolc, with the aiming circle in the sight](docs/dogfight.jpg)

Alone: Missions, Dogfights. You can fight a rookie, two veterans at once, or the ace. With friends: open the menu in a room and tap Dogfight. The others get 15 seconds to join, and latecomers can still get in. Everybody flies the plane of the one who started it.

Bullets take time to arrive, so you aim ahead of the other plane. The circle shows where. Bring the cross onto the circle, and both turn red when you are lined up. Ten hits bring a plane down, and a damaged one trails smoke. Three kills win, or the best score after five minutes when you play with friends. After you are shot down you come back in the air a few seconds later.

On a phone the guns fire by themselves while you are lined up. The Fire button is there too, and Settings, Guns turns the automatic part off. On a computer you fire with X, Enter or Space, with the left mouse button when you steer with the mouse, or with A on a gamepad. Long bursts overheat the guns.

Assisted flying is easier to fight with: the plane turns as hard as it can towards where you push the stick, and helps you stay on a target once you are close to it. In Realistic you do all of that yourself. Jets turn badly at full speed, so throttle back in the turns.

## The Android app

The game also comes as an Android app for Android 8 and newer, about 11 MB. Both maps are inside, so flying alone needs no internet, and Tilt works in it.

Copy the `.apk` file to the phone and open it. Android asks whether the app you opened it from may install apps, and you allow that once. For flying together the phone has to be on the same Wi-Fi as the server. The app looks for the server by itself, and under Fly together you can type its address if it doesn't find it.

To build the app with Docker:

```
GAME_SERVER=http://192.168.1.20:8480/ android/docker.sh
```

`GAME_SERVER` is the address the app tries first. You can leave it out. The file ends up in the `app` folder. If you then run `docker compose up -d --build`, the server offers it too: Android phones get a download link in the menu of the web page, and an older app says that there is a new version.

The first run makes a signing key in `~/.config/multi-flight`. Keep a copy of that folder, because phones refuse an update that was signed with another key. Raise the version in `package.json` before you build an update.

## Planes

All nine are free to use. Top speed is for level flight near the ground at full power. Runway is how much the plane needs to get off the ground without wind.

| Plane | What it is | Top speed | Runway |
|---|---|---|---|
| Lerke 200 | Touring single, the one to learn on | 290 km/h | 370 m |
| Falk X3 | Aerobatic | 360 km/h | 160 m |
| Orkan J2 | Light jet | 850 km/h | 380 m |
| Bjørn 9 | Radial biplane. With the stick all the way back it sinks gently and never drops a wing | 230 km/h | 180 m |
| Terne S | Seaplane with wheels in the floats | 270 km/h | 290 m, or a lake |
| Hauk 9 | Wartime fighter | 520 km/h | 280 m |
| Måke 18 | Glider, 38 metres forward for every metre down | 270 km/h in a dive | Winch |
| Lyn 39 | Fighter jet that breaks the sound barrier with its afterburner on | 1,200 km/h | 400 m |
| dev_plane | JAS 39 Gripen in the grey of the Hungarian Air Force, modelled in Blender | 1,200 km/h | 410 m |

The seaplane can start on water: tap Take off in the menu, then tap a lake or the sea. Raise the wheels before you land on water and lower them for a runway. The game warns you when they are wrong.

The glider starts on a winch. Pull back and climb until the cable drops off. It has no engine, so its lever works the air brakes. To stay up, circle under the bigger clouds during the day. The beeping gets faster the better you climb.

The afterburner of the two fighter jets lights when the lever is above 90. Its flame is computed as a volume of burning gas with shock diamonds that flicker, and on the Gripen the nozzle opens with it.

## Controls

Turn the phone sideways. In Settings you pick how the plane flies:

- Realistic (the default): your thumbs move the real controls. The plane stays banked when you let go, the nose needs trimming, ailerons alone make it slip, the propeller pulls to the left on take-off, and it can stall and spin.
- Assisted: it levels itself when you let go and refuses to stall.

Under Settings, Controls you pick what you steer with:

| | How it works |
|---|---|
| Stick | One thumb on a stick, the rest around it |
| Point | Hold a finger where you want to go. On a computer the plane follows the mouse |
| Two sticks | Throttle and rudder on the left, pitch and roll on the right, or the other way round |
| Wheel | Both thumbs on a wide wheel. Turn to bank, pull down to climb |
| Tilt | Turn the phone itself. Works in the Android app, while browsers only allow it on an `https://` address |

The same page has sliders for sensitivity, dead zone and size. You can also swap the sides for left-handed use, or push up to climb if you prefer that.

| | Touch | Keyboard |
|---|---|---|
| Stick | Thumb, pull down to climb | Arrows or WASD |
| Rudder pedals (Realistic) | Slide left or right on the pedals | Q / E |
| Throttle | Lever on the right | Shift / Ctrl, or R / F |
| Flaps | Lever with four notches, or the Flaps button in Assisted | F1 |
| Trim (Realistic) | Roll the wheel, or tap it to trim for how you are flying now | Page Up / Page Down |
| Brake | Hold the button | B or Space |
| Landing gear | Round button | G |
| Guns (in a dogfight) | By themselves, or the Fire button | X, Enter or Space |
| View, autopilot | Round buttons | V, T |
| Look around | Drag anywhere else, pinch to zoom | Mouse |
| Menu | Top left | Esc or P |

Every key can be changed in Settings. Gamepads work too: the left stick flies and the triggers are the throttle.

The small tube above the pedals shows whether you are flying sideways. If the ball is off to the right, press the right pedal until it is back in the middle. Point, Wheel and Tilt work the pedals for you.

Taking off in the Lerke: full power, keep it straight with the pedals, and pull gently at about 110 km/h. Landing: come in at about 120 km/h with full flaps, aim for the first quarter of the runway, cut the power just above it, ease the nose up, then hold Brake.

## Settings for the server

Put these in a file called `.env` next to `compose.yaml`. All of them are optional.

| Name | Default | What it does |
|---|---|---|
| `GAME_PORT` | 8480 | Port on the server |
| `MAX_PLAYERS` | 120 | Players online at once |
| `MAX_PER_ROOM` | 24 | Players in one room. A full open world opens a second one |
| `MAX_PER_IP` | 12 | Players from one address |

## Putting it on the internet

The game has no accounts, so anyone who has the address can join. Put it behind something that does HTTPS (a tunnel or a reverse proxy), point that at port 8080 of the container, and let WebSocket connections through on `/ws`. The page switches to a secure connection by itself, and with HTTPS you can also steer by tilting the phone.

## How it works

Every browser flies its own plane and sends its position 15 times a second in a 37 byte message. The server checks the message, then sends each player one packet with the others in it. Pilots more than 6 km away are sent less often. Your browser shows the others about 0.15 seconds late, which is what makes them move smoothly on Wi-Fi.

The server keeps nothing on disk. Money, best times and settings are saved in each player's own browser.

| What | Where |
|---|---|
| Server: files, rooms, races, dogfights, limits | `server/index.js` |
| Message format and smooth playback | `src/proto.js` |
| Connection, clock, reconnecting | `src/net.js` |
| Android app: window, full screen, finding the server | `android/src`, and `src/app.js` on the side of the page |
| Drawing the other planes | `src/remote.js` |
| Menus and game rules | `src/main.js` |
| What differs between the maps | `src/maps.js` |
| Touch, keys, gamepad and tilt | `src/input.js`, positions on the screen in `src/layout.js` |
| Pointing, automatic pedals, dogfight steering, wheel and tilt maths | `src/aim.js` |
| On-screen stick, pedals, levers and trim wheel | `src/controls.js` |
| Flight model, aircraft performance and prices | `src/physics.js` (`AIRCRAFT`) |
| Aircraft shapes and paint | `src/plane.js` (`SHAPES`) |
| The Gripen that comes from Blender | `src/model.js`, made in `tools/dev_plane` |
| Afterburner | `src/flame.js` |
| Autopilot | `src/auto.js` |
| Rising air | `src/soar.js` |
| Races, deliveries, landing challenges | `src/jobs.js` |
| Dogfights: rules on your side, score, respawning | `src/duel.js` |
| Bullets, aiming ahead, gun heat | `src/guns.js`, numbers in `src/proto.js` (`GUN`) |
| Computer pilots | `src/bots.js` (`LEVELS`) |
| Towns, bridge, lighthouses and balloons of Skarvind | `src/town.js` |
| Buildings and landmarks of Miskolc | `src/city.js` |
| Roads, pitches and car parks painted on the ground | `src/lines.js`, `src/decal.js` |
| Shadows of buildings | `src/shade.js` |
| Ground, water, sky and clouds | `src/terrain.js`, `src/sky.js` |
| Graphics presets | `src/world.js` (`QUALITY`) |

`npm run build` writes the hosted version to `dist/public`. It also writes `dist/skarvind.html`, a single file with the Skarvind map for playing alone without a server.

If you change the message format or the list of planes, raise `VERSION` in `src/proto.js`. Players with an old page open are then asked to reload.

## Tests

`npm test` takes about 15 seconds and checks:

- the server: joining, leaving, private and full rooms, rooms on different maps, a whole race, junk messages, floods, other websites trying to connect, and the player limits
- that other planes move smoothly when messages arrive late or unevenly
- how all nine planes fly in both modes: trim, stalls, spins, slipping, take-off and landing, plus the winch, the floats and the sound barrier
- every way of steering, including that a plane told to fly somewhere gets there
- the autopilot, which takes every plane around both maps and has to stay clear of the ground
- that the 3D models have the length, wingspan and wheels the physics uses
- the terrain, runways, roads and buildings of both maps, and the sky colours
- dogfights: aiming, hits at any frame rate, computer pilots that stay out of the ground, and a server that ignores hits that can't be true
- the invite code
- what the server does for the Android app

The Docker build runs the same tests and stops if one fails.

Five more run in a real browser and need Playwright, see the top of `tests/browser/together.mjs`:

- `npm run test:browser` plays a whole session with two simulated phones. Add `-- miskolc` for the other map.
- `npm run test:dogfight` fights a computer pilot, then lets two phones fight each other through the server.
- `npm run test:controls` tries every way of steering by touch.
- `npm run test:flights` flies the winch launch, a thermal, a take-off from water and two landings on it.
- `npm run test:app` runs the files of the Android app under the same address and rules as on a phone, with a stand-in for the phone itself: finding the server, joining, inviting, the back gesture, and starting without a network.

`android/build.sh` first checks the search for the server and the file handling of the app, then packs it.

`node tools/pictures.mjs` takes the pictures on this page again after you change something.

## Rebuilding the maps

Skarvind is generated offline. `tools/erode.cpp` simulates rivers cutting through rising land, `tools/world1.py` shapes valleys and coast, and `tools/world2.py` places the runways, towns, roads and forests. They need g++, numpy, scipy, OpenCV and Pillow.

```
mkdir -p build/world
g++ -O3 -march=native -ffast-math -o build/erode tools/erode.cpp
build/erode build/world 7
python3 tools/world1.py
python3 tools/world2.py
```

The 7 is the seed. Town, race and landmark positions belong to the current map, so a new seed means moving those by hand. `tools/textures.py` turns the images in `art/` into the files in `assets/`.

Miskolc is built from public map data. The first step downloads about 250 MB. The others need numpy, scipy, OpenCV, pyproj and numba.

```
export MISKOLC_RAW=$HOME/miskolc-raw
cd tools/miskolc
./step0_fetch.sh
python3 step1_ground.py
python3 step2_vectors.py
python3 step3_pack.py
```

OpenStreetMap changes every day, so a rebuilt city will differ a little from the one in `assets/miskolc`.

## Changing the Gripen

`dev_plane` is built by scripts in `tools/dev_plane`, from measurements of a three-view drawing:

- `shape.py` holds the geometry, `paint.py` paints it (name, number, insignia, panel lines, dirt).
- `python3 paint.py ../../art/dev_plane` and then `python3 export.py ../../art/dev_plane ../../assets` write the files the game loads. They need Pillow, numpy and the `bpy` module from pip.
- To see it in Blender, put the scripts and the three pictures from `art/dev_plane` into one folder and run `build()` or `evening()` from `run_in_blender.py`.

## Known limits

- Players can fly through each other. Terrain, water, buildings, balloons and the bridge are solid; trees, lighthouses, power lines and wind turbines are not.
- On the Miskolc map only Miskolc Airport is a real airfield. The other six runways are invented and lie on fields that are flat enough.
- The outlines of the buildings in Miskolc come from the map data. Heights do too where somebody entered them, and the rest are estimated. Windows, wall colours and most roofs are guesses, and the landmarks are simplified.
- Beyond the edge of the Miskolc map the land carries on as a mirror image.
- The server believes the positions it gets, as long as they are possible. Someone who edits the game could cheat in a race. In a dogfight the shooter's phone decides what it hit, and the server checks distance, rate of fire and whether the target can be hit at all.
- Over plain `http://` a browser won't let the page read the motion sensor, copy to the clipboard or open the share menu. That is why Tilt is switched off there and Invite shows a code to scan. The Android app has none of these limits.
- It has been tested with simulated phones, and the Android app without a real one. Frame rate on real phones will vary, so there is a graphics setting, and the game lowers its own resolution when it can't keep up.

## Credits

Roads, buildings and place names on the Miskolc map: © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under the Open Database License. Its terrain comes from the Copernicus DEM and its ground colours from Copernicus Sentinel-2 images. The exact terms are in `assets/miskolc/SOURCES.md`.

The Gripen was measured from the [three-view drawing on Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Saab_JAS_39_Gripen_3-view.svg). Its shape and paint are this project's own work, and Saab has nothing to do with it.

Ground, tree, cloud, cockpit, facade and loading images were made with Gemini (Nano Banana 3). 3D by [three.js](https://threejs.org) (MIT), decompression by [fflate](https://github.com/101arrowz/fflate) (MIT), networking by [ws](https://github.com/websockets/ws) (MIT), QR codes by [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) (MIT), typeface B612 (SIL Open Font License). The licence texts are served at `/licences.txt`.
