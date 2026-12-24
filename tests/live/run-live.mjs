/**
 * Smoke test of [Grainserver] Token Speed on a private Foundry instance managed by FoundryKeeper's fk-live tool
 * (Adam-PC: ~/Documents/FoundryKeeper/live-test for v13, live-test-v14 for v14). Needs no LegendKeeper access.
 *
 *   node tests/live/run-live.mjs [instance=ts1]
 *
 * Creates the instance on first use, links this checkout in as grain-token-speed, holds the instance's test lock,
 * times real token moves in a headless Chrome as GM user claude2, then stops the server again.
 *
 * Env: FK_LIVE_HOME (default live-test), FOUNDRY_USER (default claude2), HEADED=1,
 *      KEEP_UP=1 (leave the server running), SHOTS (screenshot folder, default <FK_LIVE_HOME>/token-speed-shots).
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync, lstatSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const MODULE_DIR = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const HOME = resolve(process.env.FK_LIVE_HOME ?? join(homedir(), "Documents/FoundryKeeper/live-test"));
const FK = join(HOME, "repo/tools/live/fk-live.mjs");
const NAME = process.argv[2] ?? "ts1";
const INST = join(HOME, "instances", NAME);
const SHOTS = resolve(process.env.SHOTS ?? join(HOME, "token-speed-shots"));
const USER = process.env.FOUNDRY_USER ?? "claude2";
const MOD = "grain-token-speed";
const SCENE = "Token Speed Test";

const fk = (...args) => {
  const r = spawnSync(process.execPath, [FK, ...args], { stdio: "inherit", env: { ...process.env, FK_LIVE_HOME: HOME } });
  if ( r.status !== 0 ) throw new Error(`fk-live ${args.join(" ")} failed (${r.status})`);
};
const unlink = at => { try { if ( lstatSync(at) ) rmSync(at, { recursive: false, force: true }); } catch {} };

// 1. Instance: create once, swap FoundryKeeper out for this module.
if ( !existsSync(join(INST, "instance.json")) ) fk("init", NAME);
unlink(join(INST, "Data/modules/foundrykeeper"));
unlink(join(INST, "Data/modules", MOD));
symlinkSync(MODULE_DIR, join(INST, "Data/modules", MOD), process.platform === "win32" ? "junction" : "dir");
const { port } = JSON.parse(readFileSync(join(INST, "instance.json"), "utf8"));

// 2. Lock (same format as fk-live, so `fk-live down` and the idle timer respect it).
const lockFile = join(INST, "test.lock");
const lockText = `token speed smoke test pid ${process.pid} ${new Date().toISOString()}\n`;
try { writeFileSync(lockFile, lockText, { flag: "wx" }); }
catch (e) {
  if ( e.code !== "EEXIST" ) throw e;
  const pid = Number(/pid (\d+)/.exec(readFileSync(lockFile, "utf8"))?.[1]);
  let alive = false; try { process.kill(pid, 0); alive = true; } catch {}
  if ( alive ) { console.error(`instance ${NAME} is in use: ${readFileSync(lockFile, "utf8")}`); process.exit(1); }
  writeFileSync(lockFile, lockText);
}
process.on("exit", () => {
  rmSync(lockFile, { force: true });
  if ( process.env.KEEP_UP ) return console.log(`KEEP_UP set: server left running (stop with fk-live stop ${NAME})`);
  try { fk("stop", NAME); } catch (e) { console.error(e.message); }
});
process.on("SIGINT", () => process.exit(130));

// 3. Run.
const results = [];
const check = (name, ok, detail = "") => {
  results.push(!!ok);
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  ${detail}` : ""}`);
};

let browser;
try {
  fk("start", NAME);
  mkdirSync(SHOTS, { recursive: true });
  const { chromium } = await import(pathToFileURL(join(HOME, "node_modules/playwright-core/index.mjs")).href);
  browser = await chromium.launch({ channel: "chrome", headless: !process.env.HEADED, args: ["--enable-gpu", "--ignore-gpu-blocklist"] });
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  const errors = [];
  page.on("pageerror", e => errors.push(e.stack ?? String(e)));
  page.on("console", m => { if ( ["error", "warning"].includes(m.type()) && m.text().includes(MOD) ) errors.push(m.text()); });

  const login = async () => {
    await page.goto(`http://127.0.0.1:${port}/join`);
    await page.selectOption('select[name="userid"], select[name="userId"]', { label: USER });
    await page.click('button[name="join"]');
    await page.waitForFunction(() => window.game?.ready && !canvas.loading, null, { timeout: 120000 });
  };
  const setModule = async on => {
    await page.evaluate(({ MOD, on }) => game.settings.set("core", "moduleConfiguration",
      { ...game.settings.get("core", "moduleConfiguration"), [MOD]: on, foundrykeeper: false }), { MOD, on });
    await login();
  };
  const setSpeed = value => page.evaluate(({ MOD, value }) => game.settings.set(MOD, "speed", value), { MOD, value });
  const configSpeed = () => page.evaluate(() => CONFIG.Token.movement.defaultSpeed);
  /** Move the token 24 squares and return how fast it crossed the map on screen, in squares per second. */
  const measure = () => page.evaluate(async () => {
    const doc = canvas.scene.tokens.contents[0];
    const from = doc.object.position.x;
    const to = from ? 0 : 2400;
    await doc.update({ x: to });
    const frame = () => new Promise(r => requestAnimationFrame(r));
    let start;
    for ( const limit = performance.now() + 15000; performance.now() < limit; await frame() ) {
      const x = doc.object.position.x;
      if ( start === undefined && x !== from ) start = { x, t: performance.now() };
      if ( x === to ) return Math.abs(to - start.x) / 100 / ((performance.now() - start.t) / 1000);
    }
    return null;
  });
  const runsAt = async (name, want) => {
    const got = await measure();
    check(name, got > want * 0.8 && got < want * 1.25, `measured ${got?.toFixed(1)} squares a second`);
  };

  await login();
  await setModule(false);
  const removeFixtures = () => page.evaluate(async SCENE => { for ( const s of game.scenes.filter(s => s.name === SCENE) ) await s.delete(); }, SCENE);
  await removeFixtures();
  await page.evaluate(async SCENE => {
    const scene = await Scene.create({ name: SCENE, width: 3000, height: 1000, padding: 0, tokenVision: false, grid: { type: 1, size: 100 } });
    await scene.createEmbeddedDocuments("Token", [{ name: "Runner", x: 0, y: 400, texture: { src: "icons/svg/mystery-man.svg" } }]);
  }, SCENE);
  const view = async () => {
    await page.evaluate(SCENE => game.scenes.getName(SCENE).view(), SCENE);
    await page.waitForFunction(S => canvas.scene?.name === S && !canvas.loading && canvas.scene.tokens.contents[0]?.object, SCENE, { timeout: 60000 });
    await page.waitForTimeout(1000);
  };

  check("Foundry's own speed is still 6", await configSpeed() === 6, String(await configSpeed()));
  await view();
  await runsAt("without the module, a token moves at 6", 6);

  await setModule(true);
  const info = await page.evaluate(MOD => {
    const gl = document.createElement("canvas").getContext("webgl2");
    const ext = gl?.getExtension("WEBGL_debug_renderer_info");
    const mod = game.modules.get(MOD);
    return { foundry: game.version, system: `${game.system.id} ${game.system.version}`, active: mod?.active, title: mod?.title,
      renderer: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : "unknown" };
  }, MOD);
  console.log("versions", JSON.stringify(info));
  check("module active, with the [Grainserver] title", info.active && info.title === "[Grainserver] Token Speed", info.title);

  await view();
  await setSpeed(24);
  await runsAt("at the default setting, a token moves at 24", 24);
  await setSpeed(6);
  await runsAt("a new speed applies straight away", 6);
  await setSpeed(12);
  await login();
  await view();
  check("the saved speed is used after a reload", await configSpeed() === 12, String(await configSpeed()));
  await runsAt("and a token moves at it", 12);

  const form = await page.evaluate(async MOD => {
    const app = game.settings.sheet;
    await app.render({ force: true });
    await new Promise(r => setTimeout(r, 500));
    app.changeTab?.(MOD, "categories");
    const field = app.element.querySelector(`[name="${MOD}.speed"]`);
    return { label: field?.closest(".form-group")?.querySelector("label")?.textContent.trim(), value: Number(field?.value) };
  }, MOD);
  await page.waitForTimeout(300);
  await page.screenshot({ path: join(SHOTS, "settings.png") });
  check("the setting is in Configure Settings", form.label === "Token movement speed" && form.value === 12, JSON.stringify(form));

  await setSpeed(24);
  await removeFixtures();
  check("no page errors", !errors.length, errors.join("\n"));
  await page.evaluate(() => game.logOut?.());
} catch (e) {
  check("run finished", false, e.stack);
} finally {
  await browser?.close().catch(() => {});
}
const passed = results.filter(Boolean).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exitCode = passed === results.length ? 0 : 1;
