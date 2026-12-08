# The Final Drive HTML5

An unofficial browser-preservation project for **Gorillaz: Final Drive**.

## What the page does now

The site accepts the original user-supplied `gorillaz_final_drive.zip` or `gorillaz_final_drive.exe`. It extracts the embedded Director movie locally in the browser and loads that movie into the DirPlayer Shockwave/Director WebAssembly emulator.

**The original source file is processed in the user's browser tab.** It is not uploaded by this page to GitHub, a server, or a third-party conversion site.

The project has two presentation choices that use the same original Director movie:

- **Classic HTML5:** keeps the original 4:3 presentation and unfiltered look.
- **Remastered HD presentation:** uses a fullscreen, high-DPI browser presentation and smoother scaling. It does not add new textures or models; those would require a separate asset conversion and rights review.

The Play button requests browser fullscreen directly from the user's click. The in-game fullscreen button remains available if the browser declines the first request.

## Original source inspection

The supplied ZIP contains one Windows projector executable, `gorillaz_final_drive.exe` (12,039,297 bytes). Static inspection identified:

- Macromedia Director Projector **8.5.1r102**
- Embedded movie name: `geepgamefull.dir`
- Xtra dependencies including `Havok.x32`, `Shockwave 3D Asset.x32`, `DirectSound.x32`, and `Sound Control.x32`
- Internal member/string references including `GeepSimFinal`, `9Havok Physics Scene`, `WorldB`, `DefaultView`, `ChangeRes`, and `IntroMusic`

The browser loader reconstructs the Director movie container from this specific Windows projector format. It does not copy the EXE or its extracted movie into this repository.

## Runtime and compatibility

The browser runtime is **DirPlayer**, an independent Shockwave/Director emulator written in Rust and WebAssembly. It supports Director movie files such as DXR and includes ongoing Shockwave 3D and physics work. This is a better fit for preserving the original scripts and movie data than replacing the game with newly invented scenery.

However, not every Xtra or game is guaranteed to work in an emulator. The Final Drive movie still needs in-browser compatibility testing. In particular, correct gameplay, Havok behaviour, sound, and the original music must be verified in the actual player before calling the port complete.

The Pages workflow downloads the official DirPlayer polyfill and Xtra registry into the deployment artifact. The bundle is not committed to this repository. See the upstream project and its GPL-3.0 licence:
- https://github.com/igorlira/dirplayer-rs
- https://github.com/igorlira/dirplayer-rs/releases

## Local usage

Open the published page, choose the ZIP or EXE from your device, select a presentation, then click **Launch original game**. You can also choose an already extracted `.dxr`, `.dir`, or `.dcr` file.

## Remaining verification

1. Confirm that DirPlayer successfully loads this exact movie.
2. Verify the intro, Geep controls, track/level, camera, collisions and Havok physics.
3. Verify the original audio and `IntroMusic` playback.
4. Compare Classic output with the original Windows projector.
5. Improve the remastered presentation only after the original runtime works.

## Rights

This is an unofficial fan project and is not affiliated with or endorsed by Gorillaz or its rights holders. The repository does not redistribute the original executable, movie, artwork, models, or soundtrack. The user supplies their own copy for local browser playback.