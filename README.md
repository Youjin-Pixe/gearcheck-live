# GearCheck Live

A spur-gear pair checker that independently re-runs its calculation inside an isolated **Luxor Agent Cloud sandbox** VM.

Built for Merry Shipmas (Luxor Power-Up). Deployed on Render.

## What it does

Enter module, pinion/gear teeth, input speed, torque and face width. GearCheck Live returns:

- gear ratio, pitch diameters and center distance
- output speed and torque
- tangential force and pitch-line velocity
- Lewis bending-stress estimate with PASS / CHECK verdict and warnings (undercut risk, high stress, high velocity)

## Luxor Power-Up integration

`POST /api/luxor-verify` uses the official `@luxorai/sandbox` SDK (`LuxorSandbox.createAndWait`) to create a short-lived sandbox session named `gearcheck-live`, runs the same gear math in Python inside the VM via `session.exec`, compares the sandbox result with the server result, and terminates the session. The API key is supplied only through the `LUXOR_API_KEY` environment variable — it is never committed to this repository or sent to the browser.

## Run locally

```bash
npm install
LUXOR_API_KEY=your_key_here npm start
# open http://localhost:3000
```

## Deploy (Render)

- Build command: `npm install`
- Start command: `npm start`
- Environment variable: `LUXOR_API_KEY`

## API

- `GET /health` — `{ ok, app, luxorConfigured }`
- `POST /api/check` — gear calculation JSON
- `POST /api/luxor-verify` — calculation plus Luxor sandbox verification result

## Live demo

**https://gearcheck-live.onrender.com/** — open in a new tab (Render free tier may take ~30s to wake), run Check, then Verify in Luxor Sandbox.
