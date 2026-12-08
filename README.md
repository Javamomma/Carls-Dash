# Carl's Doorway Dash: Dungeon Run

**Version 2.2 is a compact one-thumb arcade roguelite with authored set-pieces, sharp full-screen rendering on any phone shape, and an installable offline app.** Swing from vines, grind rails, bounce to high routes, hijack minecarts, clear visible room objectives, work with Donut, and fight your way down an increasingly unreasonable dungeon.

Play the published build at **https://javamomma.github.io/Carls-Dash/**.

![Version 2 title screen](docs/title-v2.png)

## Install it on your phone

Open the link above in Chrome (Android) or Safari (iPhone), then choose **Install app** / **Add to Home screen** from the browser menu, or tap **INSTALL APP** on the title screen when it appears. The game then opens full-screen from its own icon and works offline. Your best score stays on the device.

## Version 2.2 highlights

- **Fits the screen it is on** — the playfield widens on wide screens and adds sky and floor on tall ones instead of letterboxing. Tuned for the Galaxy Z Fold8: 10:16 cover screen, 4:3 main screen, portrait or landscape; folding or unfolding mid-run pauses the game.
- **Sharp, smooth rendering** — drawn at the display's own resolution with lighting, glows and shadows, and scrolling that stays smooth at 120 Hz.
- **Instant controls** — Carl jumps the moment you touch, swipes register mid-gesture, a tap just before landing still counts, and there are on-screen SLIDE and DASH buttons (switch them off in Options).
- **Options** — sound, vibration and the on-screen buttons, saved with your scores.

## Version 2.1 highlights

- **Real route choices** — choose between supply tunnels, mob dens, stunt routes, sponsor vaults, mystery doors, and crawler rescues.
- **Achievements and loot boxes** — fourteen discoverable achievements award Bronze, Silver, or Gold boxes.
- **Safe rooms and run builds** — open boxes, choose strange equipment, heal at a cost, and manage a three-slot inventory.
- **Carl and Donut teamwork** — Donut can Zap, Charm, or Scout. Tap her button to act; hold it to switch abilities.
- **Improvised interactions** — grease an enemy into another hazard, deploy traps, reverse obstacles, light dark rooms, or bomb a boss.
- **Authored traversal rooms** — fifteen named set-pieces replace random obstacle repetition with swing vines, grind rails, spore pads, minecarts, high routes, signal motes, and mob runs.
- **Visible objectives and ratings tiers** — every room reports exact progress, every third completed objective awards a Silver Box, and each measurable audience milestone awards a stated Bronze, Silver, or Gold Box.
- **Five distinct boss rules** — ram and stall the Goblin Dozer, cool the Furnace Foreman, reveal the Tunnel Queen, switch the Ticket Tyrant's tracks, and punish the Celebrity Hunter's reload.
- **Stairwell deadlines** — descend safely or steal one last box and pay for the delay with health.
- **Crawler classes** — Floor 3 offers Brawler, Junk Engineer, and Crowd Problem builds.
- **Readable sponsor contracts** — exactly one offer arrives per floor, with guaranteed immediate effects, room duration, benefit, and penalty pinned in the HUD.
- **Daily Dungeon** — deterministic daily routes use a separate random stream from visual effects.
- **Classic presentation** — low-resolution canvas art, hard pixels, limited floor palettes, synthesized sound, and no external runtime dependencies.

## Controls

| Input | Action |
|---|---|
| Tap / Space | Jump on touch-down; tap again for an air jump |
| SLIDE button / Swipe down / Down Arrow | Slide on the ground or dive-stomp in the air |
| DASH button / Swipe up / Up Arrow | Clutch dash |
| Esc / P | Pause |
| Donut button / D | Use Donut's ability; hold the button to switch ability |
| Item buttons / 1–3 | Use an equipped item |
| Door buttons / Left–Right Arrows | Choose the next room |
| Swing vine | Jump into its handle; tap again to launch early |
| Grind rail | Land on it; jump to pop off |
| Spore pad | Run onto it for an automatic high bounce |
| Minecart | Collect it, jump normally, and smash light hazards |

## Development

The editable source is split into a template, stylesheet, and game script. A dependency-free Node build combines them into the single `index.html` used by GitHub Pages.

```bash
npm run build
npm test
python3 -m http.server 8000
```

Project layout:

```text
src/index.template.html  Page structure and UI
src/styles.css           Pixel cabinet and responsive interface
src/game.js              Data-driven game systems and rendering
scripts/build.mjs        Single-file release builder
scripts/icons.mjs        Draws the app icons in icons/
manifest.webmanifest     Install details (name, icons, full-screen)
sw.js                    Offline copy for the installed app
test/                    Static and headless state-flow checks
index.html               Generated GitHub Pages build
```

Working notes:

- Start from `main`. `parity/pitfall` (tag `v1-expedition-2026-09-03`) is the archived July line, not the base.
- Edit `src/`, never `index.html` by hand; CI fails if the committed build is stale.
- Run `npm test` before committing. Node 26, pinned in `.nvmrc` and used by CI.
- Browser smoke check: `python3.14 test/browser_smoke.py`. On a new machine run `pip install -r requirements.txt` and `python -m playwright install chromium` first.

`index.html` is committed intentionally so GitHub Pages can serve the game without a build service.

## Version history

- `v1.0.0` preserves the original endless-runner release.
- `v2.0.0` preserves the first room-based arcade roguelite release.
- `version-2.1` contains the authored-room and unique-boss overhaul.

## Fan-project notice

This is an unofficial, non-commercial fan project. *Dungeon Crawler Carl* and its characters belong to their respective creator and rights holders. The MIT license applies to this repository's original code; it does not grant rights to third-party names, characters, or settings.

## License

Original code is released under the [MIT License](LICENSE).
