# The Final Drive HTML5

An unofficial preservation and browser-port project for Gorillaz: Final Drive.

## Important status

**There is no playable faithful HTML5 port in this repository yet.** A previous WebGL driving mock-up used newly generated scenery and a generic vehicle. It was not the original game and has been removed so it cannot be mistaken for the port.

## Source inspection

The user-provided ZIP contained one Windows projector executable, `gorillaz_final_drive.exe` (12,039,297 bytes). Static inspection identified:

- Macromedia Director Projector **8.5.1r102**
- Embedded Director movie name: `geepgamefull.dir`
- Xtra dependencies including `Havok.x32`, `Shockwave 3D Asset.x32`, `DirectSound.x32`, and `Sound Control.x32`
- Internal member/string references including `GeepSimFinal`, `9Havok Physics Scene`, `WorldB`, `DefaultView`, `ChangeRes`, `engine`, and `IntroMusic`

These are source-file findings, not extracted, playable assets. In particular, the presence of the `IntroMusic` identifier does not prove that the audio stream has been recovered.

## Port plan

1. Decompile the embedded Director movie and recover cast members and Lingo scripts.
2. Identify and convert the original Shockwave 3D models, textures, sounds, scene layout and collision data.
3. Rebuild the original gameplay and vehicle physics in browser-native WebGL/JavaScript.
4. Validate the Classic HTML5 build against the original game.
5. Add the Remastered HD renderer, with fullscreen requested from the Play button gesture and an in-game fullscreen control.

ProjectorRays can help turn Director/Shockwave movie files into editable Director files and reconstruct Lingo source, but it does not automatically convert a complete game to HTML5. See https://github.com/ProjectorRays/ProjectorRays.

## Editions planned

- **Classic HTML5:** preserve the original low-poly look, framing, game logic and vehicle behaviour.
- **Remastered HD:** same recovered game logic and course with higher-resolution rendering and modern fullscreen presentation.

Neither edition should be labelled playable until its game engine uses recovered original game data.

## Rights

This is an unofficial fan project and is not affiliated with or endorsed by Gorillaz or its rights holders. Original game artwork, models, sound recordings and other protected assets should only be redistributed with the necessary permission or licence.