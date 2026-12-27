# WebXR Apps

A launcher (`index.html`) plus separate WebXR apps built with three.js, each in its own folder under `apps/`.

| App | Folder | What it does |
|---|---|---|
| STL Viewer XR | `apps/stl-viewer/` | Float a CAD `.stl` model in your room (VR or passthrough). |
| Cockpit Flight Sim XR | `apps/flight-sim/` | Cessna-class flight sim: grab the stick, throttle and flaps with the controllers (haptics), runway 36 + ILS/PAPI, radar, gauges. |
| Orb Puncher XR | `apps/orb-puncher/` | Punch orbs with hands or controllers. |

To add an app: create `apps/<name>/index.html` and add an entry to the `APPS` list in the root `index.html`.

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

## Flight Sim controls

Open `apps/flight-sim/` for the full control list. In VR: **grip** grabs the nearest control (stick / throttle / flap lever; your hand snaps onto it), left thumbstick = rudder, right thumbstick = trim, triggers = toe brakes, **A** parking brake, **B** view, **X** landing light, **Y** re-centre, poke the panel buttons with the controller tip. Desktop: arrows, W/S, A/D, F/V, R/T (see the start screen). The aircraft is modelled procedurally (no external model files).
