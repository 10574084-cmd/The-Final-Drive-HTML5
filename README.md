# The Final Drive HTML5

An unofficial browser driving-game reconstruction with two selectable visual editions.

## Play

Open `index.html` from a static web host (such as GitHub Pages). Choose an edition, then press **Play selected version**. The play click requests browser fullscreen; the browser may refuse fullscreen when its policy does not allow it, in which case use the in-game Fullscreen button.

## Editions

- **Remastered HD** — high-DPI, smooth rendering and a modern widescreen presentation.
- **Classic HTML5** — reduced internal resolution and pixelated low-poly presentation inspired by the early-2000s look.

Both editions use a small, self-contained WebGL driving prototype. Controls: W/Up accelerates, S/Down brakes or reverses, A/Left and D/Right steer, Space jumps, P pauses. Touch buttons are provided on smaller screens.

## Important status and source notes

This is a playable browser reconstruction/prototype, not a byte-for-byte port of the original Director game. The supplied ZIP contains only `gorillaz_final_drive.exe`; the original Director movie, cast assets and soundtrack have not been cleanly extracted into redistributable web assets. The current scene therefore uses newly generated low-poly geometry, a procedural road, scenery, ramps and a Jeep-like vehicle. The original game music is not included.

A faithful classic conversion still requires correctly extracting and inspecting the Director movie/cast, identifying its Shockwave 3D models and scripts, and rebuilding the relevant gameplay and physics in HTML5/WebGL. The original EXE is not executed by this page.

## Deployment

GitHub Actions in `.github/workflows/pages.yml` publishes the repository root to GitHub Pages when `main` changes. In Settings → Pages, use **GitHub Actions** as the source.

## Rights

Unofficial fan-made project; not affiliated with or endorsed by Gorillaz or its rights holders. No original game executables, artwork, models or soundtrack are included. Use original protected assets only with permission or an applicable licence.