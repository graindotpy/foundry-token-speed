import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

const manifest = JSON.parse(readFileSync(new URL("../module.json", import.meta.url)));

test("module.json keeps the installed id and the Grainserver title", () => {
  // The id must stay grain-token-speed: worlds store the setting under it.
  assert.equal(manifest.id, "grain-token-speed");
  assert.match(manifest.title, /^\[Grainserver\] /);
  assert.match(manifest.version, /^\d+\.\d+\.\d+$/);
  for (const f of manifest.esmodules) assert.ok(existsSync(new URL(`../${f}`, import.meta.url)), f);
  assert.match(manifest.manifest, /releases\/latest\/download\/module\.json$/);
});

test("registers the speed setting and applies it at setup and on change", async () => {
  const hooks = {};
  const settings = {};
  globalThis.Hooks = { once: (name, fn) => { hooks[name] = fn; } };
  globalThis.CONFIG = { Token: { movement: { defaultSpeed: 6 } } };
  globalThis.game = {
    settings: {
      register: (ns, key, data) => { settings[`${ns}.${key}`] = { ...data, value: data.default }; },
      get: (ns, key) => settings[`${ns}.${key}`].value
    }
  };
  await import("../scripts/main.mjs");

  hooks.init();
  const s = settings["grain-token-speed.speed"];
  assert.ok(s, "setting registered");
  assert.equal(s.scope, "world");
  assert.equal(s.default, 24);
  assert.deepEqual(s.range, { min: 1, max: 60, step: 1 });

  hooks.setup();
  assert.equal(CONFIG.Token.movement.defaultSpeed, 24);

  s.onChange(10);
  assert.equal(CONFIG.Token.movement.defaultSpeed, 10);
});
