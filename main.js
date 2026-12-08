// Sets CONFIG.Token.movement.defaultSpeed (grid spaces per second, core default 6).
// Swim, climb and crawl animate at half of this in core.
const ID = "grain-token-speed";

Hooks.once("init", () => {
  game.settings.register(ID, "speed", {
    name: "Token movement speed",
    hint: "Grid spaces per second when a token moves (Foundry default is 6). Swim, climb and crawl move at half this.",
    scope: "world",
    config: true,
    type: Number,
    range: { min: 1, max: 60, step: 1 },
    default: 24,
    onChange: value => { CONFIG.Token.movement.defaultSpeed = value; }
  });
});

Hooks.once("setup", () => {
  CONFIG.Token.movement.defaultSpeed = game.settings.get(ID, "speed");
});
