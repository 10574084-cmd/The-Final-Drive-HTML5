# The Final Drive HTML5

A browser-based preservation and rebuild project for **Gorillaz: Final Drive**.

## Two planned editions

### 1. Remastered HD
A modern reconstruction targeting:
- Fullscreen presentation and responsive layouts
- Higher-resolution 3D assets and improved lighting
- Updated vehicle handling, camera and controls
- Browser-native audio integration

### 2. Classic HTML5
A separate browser reconstruction targeting:
- The original low-poly visual style and camera framing
- The original course and vehicle behaviour as closely as the recovered data allows
- HTML5/WebGL instead of the legacy Director projector and Shockwave plug-in

## Current status

The repository currently contains the **version selector and development landing screen**. Neither edition is playable yet. The game engines, driving scene, assets, physics and soundtrack have not been integrated.

The supplied ZIP was inspected as an archive; it contains a Windows projector executable. The executable is not included in this repository, and this website does not run it. A browser port requires extracting and understanding the Director movie and rebuilding its runtime behaviour for modern web technology.

## Development plan

1. Inspect and document the Director projector's movie, cast, 3D assets, scripts and Xtras.
2. Reconstruct the Classic HTML5 edition with an old-school low-poly presentation.
3. Build the Remastered HD edition on the same gameplay specification with improved visuals.
4. Add controls, fullscreen flow, audio and responsive performance.
5. Verify both builds in current desktop and mobile browsers.

## Run locally

Open `index.html` in a browser, or serve the repository with any static web server.

## GitHub Pages

The workflow in `.github/workflows/pages.yml` deploys the root of the repository to GitHub Pages whenever changes are pushed to `main`. In repository Settings → Pages, select **GitHub Actions** as the deployment source if it is not already selected.

## Rights and attribution

This is an unofficial fan preservation/rebuild project and is not affiliated with or endorsed by Gorillaz or its rights holders. Game executables, artwork, models, music and other original assets are not bundled in this repository. Original copyrighted assets and soundtrack should only be redistributed when the project has the necessary permission or licence.