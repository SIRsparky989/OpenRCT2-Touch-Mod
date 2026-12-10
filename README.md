# OpenRCT2 Touch Mod

Touch-friendly controls for OpenRCT2, designed primarily for Android phones and tablets. Preview and position supported rides before committing to construction, without the need for a mouse.

**Current release: 1.0.31 — Stability & Fine-Tuning Update.**

Download the versioned ZIP from [GitHub Releases](https://github.com/SIRsparky989/OpenRCT2-Touch-Mod/releases) for the latest packaged build.

## Features

- **Touch Scroll:** drag to move the camera; native pinch-to-zoom retains priority.
- **Touch Ride Tap:** temporarily releases the camera tool so a second tap can open an existing ride, guest or staff member.
- **Ride placement confirmation:** preview supported flat rides and stalls, adjust height and rotation, lock the position and press Place. Entrance and exit placement uses the same confirmation flow where applicable.
- **Station Preview:** preview the first station for supported track rides, then Lock and Place.
- **Track Confirm:** select a prebuilt track position, lock the preview and explicitly confirm construction. Optional scenery placement failures do not necessarily abort the entire ride. A post-build pass attempts to reconnect newly placed paths.
- **Prebuilt Preview:** tap a visible design row once to arm it, then tap it again to proceed through the native game interface.
- **Unified settings:** all features in one plugin menu entry, with diagnostics hidden by default. Enable debug mode from the settings window if needed.

## What's new in v1.0.31

- Improved Build Preview activation when selecting flat rides, shops and stalls, reducing reliance on activation timing.
- Fixed preview reactivation after removing a previously placed flat ride, shop or stall, allowing placement to be attempted again.
- Fixed preview reactivation when the final track piece of a custom-built ride is removed.
- Preserved the existing preview, Lock/Unlock and Place workflows.

The updated behaviour was successfully tested on Android by the maintainer. See [CHANGELOG.md](CHANGELOG.md) for release history.

## Installation

1. Download the latest versioned ZIP from [GitHub Releases](https://github.com/SIRsparky989/OpenRCT2-Touch-Mod/releases) and extract `OpenRCT2-Touch-Mod.js`. The standalone source file on `main` may not yet match the packaged release.
2. Close OpenRCT2. If upgrading from a development version, remove the old `OpenRCT2-Touch-Mod.js` and separate `OpenRCT2-Touch-Prebuilt-Test.js` (including any renamed copies). Do not run these alongside the combined plugin or the original Place rides plugin.
3. Copy the new `.js` file into your OpenRCT2 user data `plugin` directory. On Android this is typically `openrct2-user/plugin` in your device storage. The exact location may depend on the Android build and storage configuration.
4. Restart OpenRCT2 and open a park. Select **Touch Mod** from the plugin menu to configure the features.

## Using the plugin

For supported rides, choose a ride through the normal construction menu. Tap the map to position the preview, adjust height or rotation if necessary, choose **Lock**, then press **Place**. Use **Unlock** to reposition a locked preview. Prebuilt designs use the game's own design list and a separate confirmation panel for track placement.

The functional options are enabled by default on a fresh installation. Debug mode is off by default. You can turn individual features off in the settings window.

## Compatibility and limitations

- Designed for Android touch input; the combined version and the v1.0.31 fixes have been tested in-game on Android. Wider device and desktop compatibility has not been verified.
- The plugin declares target scripting API version 124. Use an OpenRCT2 build with compatible scripting support. The exact minimum game version has not been established.
- Construction confirmation is intended for single-player parks. Multiplayer is not supported by the ride takeover and track confirmation features.
- Not every ride type or track design is supported. Mazes and some special starts may need the native construction tools. If a design or input overlay is incompatible, disable that feature in the settings window.
- The plugin uses native UI and game-action hooks rather than a replacement game engine. Native UI changes in future OpenRCT2 releases may affect the preview features.
- Back up important parks before experimenting with new plugins or large designs. Review the completed ride and its path connections before opening it.

## Reporting issues

Please use GitHub Issues. Include your OpenRCT2 version, device/platform, plugin version, affected feature or ride type, and steps to reproduce. If applicable, enable debug mode and include the relevant diagnostic output. Remove personal information from screenshots or logs before sharing.

## Credits and license

Maintained and extended by **SIRsparky989** and OpenRCT2 Touch Mod contributors.

The original ride-placement implementation is derived from [Place rides (`colocar-atracciones.js`) in openrct2-touch-plugins](https://github.com/ezeac/openrct2-touch-plugins) by **Ezequiel Crosa (ezeac)**. The upstream project is MIT-licensed. This modified extension is distributed independently and is not an official upstream release.

### Contributions and attribution

Further development, forks and improvements are welcome. If you build upon or redistribute this modified Touch Mod, please credit **SIRsparky989** (OpenRCT2 Touch Mod) and link back to [this repository](https://github.com/SIRsparky989/OpenRCT2-Touch-Mod), while retaining the original upstream attribution to **Ezequiel Crosa (ezeac)**. This helps acknowledge the work of everyone who contributed and makes it easier for users to find the original projects.

Please retain the applicable copyright and permission notices as required by the MIT license. The request for project credit is an attribution courtesy, not an additional restriction on the MIT license.

MIT license — see [LICENSE](LICENSE). The original copyright and permission notice is also included in the JavaScript file.

Not affiliated with the OpenRCT2 project.
