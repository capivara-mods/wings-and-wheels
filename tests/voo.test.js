import { test } from "node:test";
import assert from "node:assert/strict";
import { presetFor, knockbackFor, SPEED_PRESETS, SPEED_PRESETS_TURBO, BASE_SPEED } from "../Aviaobe/scripts/lib/voo.js";

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);

test("preset da hotbar, com 1.0 no meio e de fallback", () => {
  assert.deepEqual(SPEED_PRESETS, [0.5, 0.6, 0.7, 0.8, 1.0, 1.05, 1.15, 1.25, 1.35]);
  assert.equal(presetFor(4), 1.0);
  assert.equal(presetFor(8), 1.35, "sem turbo o máximo é 1,35x (o turbo leva a 2,0x)");
  assert.equal(presetFor(99), 1.0);
  assert.equal(presetFor(undefined), 1.0);
  assert.equal(BASE_SPEED, 1.8);
});

test("empuxo na API 2.x: horizontal = view·S, vertical = S·view.y", () => {
  const k = knockbackFor({ x: 0.6, y: 0, z: 0.8 }, 1.8);
  near(k.horizontal.x, 1.08); near(k.horizontal.z, 1.44); near(k.vertical, 0);
  const up = knockbackFor({ x: 0, y: 1, z: 0 }, 1.8);
  near(up.horizontal.x, 0); near(up.horizontal.z, 0); near(up.vertical, 1.8);
});

test("motor turbo: só os slots acima do meio ficam mais rápidos, até 2,0x", () => {
  assert.deepEqual(SPEED_PRESETS_TURBO, [0.5, 0.6, 0.7, 0.8, 1.0, 1.25, 1.5, 1.75, 2.0]);
  assert.equal(presetFor(8, true), 2.0);
  assert.equal(presetFor(4, true), 1.0, "o meio continua 1,0x");
  assert.equal(presetFor(0, true), 0.5);
  assert.equal(Math.max(...SPEED_PRESETS_TURBO), 2.0, "nunca passa de 2,0x");
  for (let i = 0; i < 9; i++) assert.ok(presetFor(i, true) >= presetFor(i), `slot ${i}`);
});

test("avião sem piloto no ar cai devagar (pulou dele); no chão, na água ou pilotado, não", async () => {
  const { quedaSemPiloto } = await import("../Aviaobe/scripts/lib/voo.js");
  assert.equal(quedaSemPiloto({ temPiloto: false, noChao: false, naAgua: false }), true);
  assert.equal(quedaSemPiloto({ temPiloto: true, noChao: false, naAgua: false }), false);
  assert.equal(quedaSemPiloto({ temPiloto: false, noChao: true, naAgua: false }), false);
  assert.equal(quedaSemPiloto({ temPiloto: false, noChao: false, naAgua: true }), false);
});

test("queda sem piloto: no máximo 3 blocos/s para baixo; subindo ou mais devagar, não mexe", async () => {
  const { vyQueda, QUEDA_MAX } = await import("../Aviaobe/scripts/lib/voo.js");
  assert.equal(QUEDA_MAX, 0.15);
  assert.equal(vyQueda(-1.2), -0.15);
  assert.equal(vyQueda(-0.15), null);
  assert.equal(vyQueda(-0.05), null);
  assert.equal(vyQueda(0.3), null);
});
