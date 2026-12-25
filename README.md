# Multi Flight

Skarvind is an open world flying game for phones that runs in the browser. This version adds other people: a small server hosts the page and passes everyone's position around, so you see your friends in the same sky.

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

1. Tap Fly together and type a name.
2. Join the open world, where everybody meets, or make a private room.
3. Open the menu (top left) and tap Invite. Your friends scan the code with their phone camera and land in the same room.

In the menu you can also fly straight to a friend or start a race. Everyone in the room gets 15 seconds to join a race, then there is a countdown. Missing a gate costs 5 seconds and a crash puts you back at the last gate with 3 seconds added.

The Say button sends short messages that appear above your plane. Time of day is shared, so if one person makes it night, it is night for the whole room.

## Controls

Turn the phone sideways. In Settings you can pick how the plane flies:

- Realistic (the default): your thumbs move the real controls. The plane stays banked when you let go, the nose needs trimming, ailerons alone make it slip, the propeller pulls to the left on take-off, and it can stall and spin.
- Assisted: it levels itself when you let go and refuses to stall.

| | Touch | Keyboard |
|---|---|---|
| Stick | Left thumb, pull down to climb | Arrows or WASD |
| Rudder pedals (Realistic) | Slide left or right on the pedals | Q / E |
| Throttle | Lever on the right | Shift / Ctrl |
| Flaps | Lever with four notches, or the Flaps button in Assisted | F1 |
| Trim (Realistic) | Roll the wheel, or tap it to trim for how you are flying now | Page Up / Page Down |
| Brake | Hold the button | B |
| Gear (jet only) | Round button | G |
| View, autopilot | Round buttons | V, T |
| Look around | Drag anywhere else, pinch to zoom | Mouse |
| Menu | Top left | Esc |

Gamepads work too.

The small tube above the pedals shows whether you are flying sideways. If the ball is off to the right, press the right pedal until it is back in the middle.

Taking off in the Lerke: full power, keep it straight with the pedals, and pull gently at about 110 km/h. Landing: come in at about 140 km/h with full flaps, aim for the first quarter of the runway, cut the power just above it, ease the nose up, then hold Brake.

## Settings

Put these in a file called `.env` next to `compose.yaml`. All of them are optional.

| Name | Default | What it does |
|---|---|---|
| `GAME_PORT` | 8480 | Port on the server |
| `MAX_PLAYERS` | 120 | Players online at once |
| `MAX_PER_ROOM` | 24 | Players in one room. A full open world opens a second one |
| `MAX_PER_IP` | 12 | Players from one address |

## Putting it on the internet

The game has no accounts, so anyone who has the address can join. Put it behind something that does HTTPS (a tunnel or a reverse proxy), point that at port 8080 of the container, and let WebSocket connections through on `/ws`. The page switches to a secure connection by itself.

## How it works

Every browser flies its own plane and sends its position 15 times a second in a 37 byte message. The server checks the message, then sends each player one packet with the others in it. Pilots more than 6 km away are sent less often. Your browser shows the others about 0.15 seconds late, which is what makes them move smoothly on Wi-Fi.

The server keeps nothing on disk. Money, best times and settings are saved in each player's own browser.

| What | Where |
|---|---|
| Server: files, rooms, races, limits | `server/index.js` |
| Message format and smooth playback | `src/proto.js` |
| Connection, clock, reconnecting | `src/net.js` |
| Drawing the other planes | `src/remote.js` |
| Menus and game rules | `src/main.js` |
| On-screen stick, pedals, levers and trim wheel | `src/controls.js`, `src/input.js` |
| Aircraft performance and prices | `AIRCRAFT` in `src/physics.js` |
| Aircraft shapes and paint | `src/plane.js` |
| Races, deliveries, landing challenges | `src/jobs.js` |
| Towns, bridge, lighthouses, balloons | `src/town.js` |
| Ground, water, sky and clouds | `src/terrain.js`, `src/sky.js` |
| Graphics presets | `QUALITY` in `src/world.js` |

`npm run build` writes the hosted version to `dist/public`. It also writes `dist/skarvind.html`, a single file for playing alone without a server.

If you change the message format, raise `VERSION` in `src/proto.js`. Players with an old page open are then asked to reload.

## Tests

`npm test` checks:

- the server: joining, leaving, private and full rooms, a whole race, junk messages, floods, other websites trying to connect, and the player limits
- that other planes move smoothly when messages arrive late or unevenly
- the flight model, for all three aircraft in both modes: trim, stalls, spins, slipping, take-off and landing
- the terrain, runways, sky colours and aircraft shapes
- the invite code

The Docker build runs the same tests and stops if one fails.

`npm run test:browser` plays a whole session with two simulated phones in a real browser. It needs Playwright, see the top of `tests/browser/together.mjs`.

## Rebuilding the map

The map is generated offline. `tools/erode.cpp` simulates rivers cutting through rising land, `tools/world1.py` shapes valleys and coast, and `tools/world2.py` places the runways, towns, roads and forests. They need g++, numpy, scipy, OpenCV and Pillow.

```
mkdir -p build/world
g++ -O3 -march=native -ffast-math -o build/erode tools/erode.cpp
build/erode build/world 7
python3 tools/world1.py
python3 tools/world2.py
```

The 7 is the seed. Town, race and landmark positions belong to the current map, so a new seed means moving those by hand. `tools/textures.py` turns the images in `art/` into the files in `assets/`.

## Known limits

- Players can fly through each other. Terrain, water, buildings, balloons and the bridge are solid; trees, lighthouses and wind turbines are not.
- The server believes the positions it gets, as long as they are possible. Someone who edits the game could cheat in a race.
- Over plain `http://` a browser won't let the page copy to the clipboard or open the share menu by itself, which is why Invite shows a code to scan.
- It has been tested with simulated phones. Frame rate on real phones will vary, so there is a graphics setting, and the game lowers its own resolution when it can't keep up.

## Credits

Ground, tree, cloud, cockpit, facade and loading images were made with Gemini (Nano Banana 3). 3D by [three.js](https://threejs.org) (MIT), decompression by [fflate](https://github.com/101arrowz/fflate) (MIT), networking by [ws](https://github.com/websockets/ws) (MIT), QR codes by [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) (MIT), typeface B612 (SIL Open Font License). The licence texts are served at `/licences.txt`.
