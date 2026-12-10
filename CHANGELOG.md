# Changelog

## 1.0.33 — 2026-12-10

Entrance & Exit Preview Update.

### Improvements

- Extended preview and confirmation for supported manual entrance and exit placement on flat rides and track rides.
- Reactivated preview when replacing removed entrances or exits.
- Extended Lock, Unlock and Place to manual entrance and exit positioning.
- Improved protection against accidental placement and unintended position changes.

### Bug fixes

- Fixed interference with custom track construction introduced in the v1.0.32 development build.
- Restored direct access to Build custom design.
- Improved separation of the native construction tools and entrance/exit preview handling, including preview state cleanup.

### Compatibility and testing

- Retains the v1.0.31 improvements and existing touch controls; debug diagnostics remain disabled by default.
- Successfully tested in-game on Android by the maintainer.
- Version 1.0.32 was an intermediate test build and was not published as a public release.

## 1.0.31 — 2026-12-10

Stability and fine-tuning update for the existing touch controls.

### Improvements

- Improved Build Preview activation when selecting flat rides, shops and stalls, reducing reliance on activation timing.
- Preserved existing touch preview, Lock/Unlock and Place workflows.

### Bug fixes

- Fixed Build Preview not reactivating after removing a previously placed flat ride, shop or stall.
- Fixed Build Preview not reactivating after removing the final track piece of a custom-built ride.

The maintainer successfully tested the updated build on Android. The versioned release ZIP contains the updated plugin.

## 1.0.27 — 2026-12-08

First public release candidate promoted for publication following an initial Android in-game smoke test.

- Unified the Touch Mod and Prebuilt Preview into one plugin and one JavaScript file.
- Consolidated configuration into a single menu entry and settings window.
- Included touch camera control, ride/guest/staff interaction, flat ride placement, first-station previews, track confirmation and prebuilt design input handling.
- Preserved explicit Lock/Unlock and Place workflows.
- Made debug diagnostics opt-in and hidden by default.
- Retained normal error reporting and original attribution.

Publication packaging adds documentation and the original MIT copyright/license notice; no functional code changes relative to the tested 1.0.27 build.
