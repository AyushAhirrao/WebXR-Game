# WebXR Apps

A launcher (`index.html`) plus separate WebXR apps built with three.js, each in its own folder under `apps/`.

| App | Folder | What it does |
|---|---|---|
| STL Viewer XR | `apps/stl-viewer/` | Float a CAD `.stl` model in your room (VR or passthrough). |
| SkyForge XR Flight Sim | `apps/flight-sim/` (git submodule) | Realistic cockpit flight sim with a two-handed yoke and haptics. Own repo: [FlightXR-SIM](https://github.com/AyushAhirrao/FlightXR-SIM), deployed at its own Pages URL. |
| Orb Puncher XR | `apps/orb-puncher/` | Punch orbs with hands or controllers. |

To add an app: create `apps/<name>/index.html` and add an entry to the `APPS` list in the root `index.html`.

## Web links

| Page | URL |
|---|---|
| All apps (index) | https://ayushahirrao.github.io/WebXR-Game/ |
| SkyForge XR Flight Sim | https://ayushahirrao.github.io/FlightXR-SIM/ |
| STL Viewer XR | https://ayushahirrao.github.io/WebXR-Game/apps/stl-viewer/ |
| Orb Puncher XR | https://ayushahirrao.github.io/WebXR-Game/apps/orb-puncher/ |

## Play on Meta Quest

WebXR needs HTTPS, so opening files directly won't work on the headset.

1. Repo **Settings → Pages**: source `main` branch, `/ (root)`.
2. Open `https://ayushahirrao.github.io/WebXR-Game/` in the Quest Browser and pick an app.

## STL Viewer controls

Load a file with **Open STL** (the Quest Browser file picker works) *before* tapping Enter VR / Enter Passthrough. Or put files in `apps/stl-viewer/models/` and list them in `models/models.json` (`["part.stl"]`), or open `apps/stl-viewer/?model=URL`.

- **Grab** (grip or trigger, or pinch with hand tracking): the model follows your hand, including rotation.
- **Grab with both hands**: move, rotate and scale (spread/close hands).
- **Right stick**: rotate. **Left stick up/down**: scale.
- **A** auto-spin, **B** wireframe, **X** recenter in front of you, **Y** real size (1 STL unit = 1 mm).
- **Stick click**: next / previous loaded model.

On desktop: orbit with the mouse, drag-and-drop STL files.

## Run locally

```sh
python3 -m http.server 8000
```

Open `http://localhost:8000`. For the Quest over USB: `adb reverse tcp:8000 tcp:8000`, then open `http://localhost:8000` in the Quest Browser (`localhost` counts as a secure context).

## Flight sim submodule

The flight sim lives in its own repo and is mounted at `apps/flight-sim/`. Clone with `git clone --recurse-submodules`, or run `git submodule update --init` afterwards. Update it with `git submodule update --remote apps/flight-sim`.
