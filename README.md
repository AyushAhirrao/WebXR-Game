# WebXR Game – Orb Puncher XR

A single-file WebXR game built with three.js. Punch the orbs with your hands or controllers: cyan = 1 point, gold = 5 points, red bombs = -5. You get 60 seconds.

## Play on Meta Quest

WebXR needs HTTPS, so opening `index.html` as a file won't work on the headset.

1. In the repo's **Settings → Pages**, set the source to the `main` branch and the `/ (root)` folder.
2. Open `https://ayushahirrao.github.io/WebXR-Game/` in the Meta Quest Browser.
3. Tap **Enter VR** or **Enter Passthrough (MR)**.

## Run locally

```sh
python3 -m http.server 8000
```

Open `http://localhost:8000` on desktop. To test on the Quest over USB, run `adb reverse tcp:8000 tcp:8000`, then open `http://localhost:8000` in the Quest Browser. `localhost` counts as a secure context.
