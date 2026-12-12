# CubeSolvingBot

I built CubeSolvingBot as my senior project at Eastern Oregon University. The
robot uses two cameras to read a scrambled Rubik's Cube and six stepper motors
to turn its faces. This repository contains the original Python scripts, CAD
files, sample captures, and facelet mapping chart.

- [Original robot demo video][demo]
- [Build notes in progress][build-notes]

## How the robot works

The robot uses a Raspberry Pi 4, three Adafruit Motor HATs, six stepper motors,
two USB cameras, and custom 3D-printed parts. The Python scripts follow this
workflow.

1. `calibrate.py` captures two fixed views of a solved cube for calibration.
   `solve.py` captures the same two views of the scrambled cube. Both use
   OpenCV through `camera.py`.
2. `getRubiksColor.py` uses Pillow to sample pixels at fixed coordinates,
   matches the stickers against the calibrated RGB palette, and assembles the
   54 facelets in `URFDLB` order.
3. `solve.py` sends the facelets to `twophase.solver` from the external
   `RubikTwoPhase` package.
   [Herbert Kociemba's two-phase solver][solver]
4. `StringMove.py` translates the returned turns into stepper motor commands
   through Adafruit MotorKit.

The original scripts still need an end-to-end run on the Pi. The camera device
assignments, wiring and power details, and Raspberry Pi OS and package versions
need confirmation before the hardware setup instructions are complete.

## Browser demo

### Browser simulator

The static demo uses React, TypeScript, Vite, and Three.js. Drag to orbit the
cube, scroll or pinch to zoom, and use the face-turn buttons to make moves.
**Edit stickers** opens a flat cube net with a color palette. Use **Face to edit** to
edit one 3×3 face at a time, or paste a 54-character facelet string in
`URFDLB` order. **Scramble** creates a
new scramble and **Reset** returns the cube to its solved state.

**Solve cube** checks sticker counts, cubie uniqueness, edge and corner
orientation, and permutation parity. Valid states go through the `cubejs`
two-phase solver in a Web Worker. The **Simulation** panel shows the move
sequence, progress, and execution log. Play the solution, pause after the
current turn, or step through one move at a time. The demo runs entirely in the
browser.

### CAD gallery

**Full assembly** shows the recovered display mesh from the original Inventor
assembly, with the saved part positions. Orbit the bot, try the filament colors,
or download the preview as a GLB. The opposing motor mount faces are 222.5 mm
apart in the saved model. The GLB is a visual mesh, and physical fit and claw
clearance still need verification.

The gallery shows the 12 original OBJ files from `3dModels/` as individual
parts. Each viewer supports orbit, zoom, and reset, and includes an OBJ download.
Use **Filament color** to preview the part in nine colors. The selection stays
active as you switch parts, and downloads contain the original OBJ geometry.
The gallery uses a plastic preview material because the OBJ files reference
missing material definitions. The Inventor `.ipt` sources are available in the
repository.

### Local development and GitHub Pages

With Node.js 24, run these commands from the repository root.

```sh
npm ci
npm run dev
```

Open the URL Vite prints, including the `/CubeSolvingBot/` path. For a
production check, run `npm run build` and then `npm run preview`. The static
output is written to `dist/`. Run `npm test` to check turn orientation,
solutions, and invalid cube states.

In the repository's **Settings → Pages**, select **GitHub Actions** as the
source. The Pages workflow runs tests and builds for pull requests targeting
`master` and deploys the static output from `master`. The build uses
`/CubeSolvingBot/` as its base path, including for the solver worker and OBJ
assets.

## AI-assisted implementation plan

The first revision covers the browser simulator, the gallery, and the Pages
build. Keep cube state, validation, and playback logic independent from the
viewers so a live controller can share the same move and review workflow. Verify
known scrambles, valid edited states, impossible states, and every OBJ under
the production base path when changing that workflow.

## Raspberry Pi 4 harness

The harness serves the built site and motor API from the Pi. To try the
workflow without hardware, build the site and start the dry-run server with
Python 3.10 or newer.

```sh
npm ci
npm run build
python3 pi_harness.py
```

Open `http://127.0.0.1:8765/CubeSolvingBot/#harness` on the computer running
the server. The server binds to loopback. To use it from another computer on
the local network, forward the port with SSH, replacing the username and
hostname with the ones for your Pi. Then open the same URL on your computer.

```sh
ssh -N -L 127.0.0.1:8765:127.0.0.1:8765 pi@raspberrypi.local
```

For hardware operation, enable I²C on the Pi and install
`adafruit-circuitpython-motorkit` for the Python environment used to run the
server. Confirm the HAT addresses, face-to-motor mapping, directions, and steps
per turn for your build. The harness starts from the original project's mapping
and uses 51 double steps per quarter turn. Start it with
`python3 pi_harness.py --hardware` to enable physical output.

In **Harness**, match the editor to the attached cube and confirm the state.
Queue a single face turn, type a move sequence, generate a scramble, or
calculate a solution from the edited state. Review the HAT address, motor
channel, direction, and step count, then choose **Run on attached bot** to
execute the sequence. **Stop motors** requests a stop between stepper pulses.
The server releases the coils after turns and checks for a browser heartbeat
during a run. If a move is interrupted, inspect the cube and reconfirm its state
before continuing.

### Camera input

The next hardware revision will capture both camera views and let you review
and correct detected stickers before queuing a solve.

Use the saved captures as a starting point for improved recognition. Collect
labeled images across lighting and camera conditions, compare both sticker
accuracy and whole-cube accuracy against the original RGB detector, and flag
uncertain stickers for review before solving.

Expand the build notes to cover the bill of materials, assembly, wiring,
software setup, calibration, operation, and troubleshooting. Record hardware
details as they are confirmed. [Build notes][build-notes]

## Original project baseline

The original senior project is preserved at
`senior-project-baseline-2026-12-11`
(`1459524770340f62a7c7c99e292d28c6007d63ca`).

Questions about the build can go to bryantchayden@gmail.com.

[demo]: https://github.com/user-attachments/assets/9bcec84c-aa8d-4b4f-8178-a393e17350c7
[build-notes]: https://docs.google.com/document/d/1D3mya7ItZ1CHyqp_yFcZFT5Acl942zrb3e5_vnm9wu8/edit?usp=sharing
[solver]: https://github.com/hkociemba/RubiksCube-TwophaseSolver


### Arm assembly fit preview

The CAD gallery's **Assembly with arms** is a proposed placement study built on
**Assembly with legs**. It aligns all six housings square to the cube faces while retaining the recovered
axial placement, and adds six square-cap
collars, arm cylinders, and center claws using the repository's OBJ geometry.
The original recovered assembly remains available separately.

The caps face the housing mouths with their long edges aligned. The claw stems
pass through the collars and into the cylinders. Claw contact faces are placed
28.5 mm from the center, assuming a **57 mm cube**. This is a static mesh preview,
not a constrained Inventor assembly or a verified manufacturing design. Confirm
cube size, shaft engagement, piston travel, fasteners, and interference before
using these placements for hardware. No motor commands are generated by this preview.


The arm preview has six independent rotation groups containing the housing,
collar, cylinder, claw, and motor shaft. The frame and motor bodies remain fixed.
Select an arm and use −90°, +90°, or 180° to animate a turn. **Align all arms**
returns every group to its square starting pose, including during a turn.
Positive angles mean clockwise viewed from outside that face. This animation
runs entirely in the browser and sends no commands to the Pi. It demonstrates
rigid rotation only, without simulating contact, collisions, or plunger travel.


### Combined harness preview

Harness opens in **Simulation**, which requires no Pi connection and sends no
motor commands. The recovered robot surrounds a 57 mm cube. **Show cube** hides
or reveals it without changing its state. Queue face turns, a scramble, or a
solution, then select **Run simulation**. Each cube layer and its entire arm
assembly share the same turn direction, easing, and duration. Stop simulation
returns to the last completed move. The standard simulator and harness share
the same cube geometry and facelet renderer.

Choose **Attached bot** to connect to the existing same-origin Pi harness API.
The existing confirmation, command preview, and stop controls still apply.
Animation replays only the completed moves reported by the server, including
when several completions arrive together. It is an expected-state replay, not
live motor telemetry or camera verification. Disconnects, failed requests, and
stopped/faulted jobs cancel playback and require checking the physical state.
The model does not simulate mechanical interference or plunger motion.
