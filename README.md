# [Grainserver] Token Speed

A tiny Foundry VTT module that sets how fast tokens animate when they move.

- Foundry VTT v13 and v14, from the same release (tested on 13.351 and 14.371). Works with any game system.

## Use

**Configure Settings → Token Speed → Token movement speed**: grid spaces per second, 1 to 60. The default is
24; Foundry's own default is 6. It's a world setting, so the GM sets it for everyone. Swim, climb and crawl
move at half this speed (Foundry's own rule). The change applies straight away.

Under the hood it sets `CONFIG.Token.movement.defaultSpeed`.

## Install

In Foundry's **Add-on Modules → Install Module**, paste this manifest URL:

```
https://github.com/graindotpy/foundry-token-speed/releases/latest/download/module.json
```

If the module is already installed by hand (as `grain-token-speed`), installing from the manifest replaces it
and keeps your world's speed setting, because the module id is the same.

## Releases

Every merge to `main` publishes a GitHub release (`.github/workflows/release.yml`), so Foundry's
**Check for updates** picks it up. The version is MAJOR.MINOR from `module.json` plus the workflow run
number, so it always goes up. Bump MAJOR.MINOR in `module.json` by hand when you want to.

## Develop

```
npm test
```

`node tests/live/run-live.mjs [instance]` is a smoke test that times real token moves in a private Foundry
instance (FoundryKeeper's `fk-live` tool). It uses v13 unless `FK_LIVE_HOME` points at the v14 test folder.
