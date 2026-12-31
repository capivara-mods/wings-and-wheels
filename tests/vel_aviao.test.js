import { test } from "node:test";
import assert from "node:assert/strict";
import { VEL_AVIAO, VEL_REF, velAviao, multAviao } from "../Aviaobe/scripts/lib/voo.js";
import { GIRO } from "../Aviaobe/scripts/lib/giro.js";

const GIRO_BPS = GIRO.VMAX * 20;

test("slots 1 a 6 vêm de fábrica; o 5 é um pouco mais rápido que o girocóptero e o 6 mais um pouco", () => {
  assert.equal(VEL_AVIAO.base.length, 6);
  assert.ok(velAviao(4, false) > GIRO_BPS, "slot 5 passa o girocóptero");
  assert.ok(velAviao(4, false) < GIRO_BPS * 1.5, "mas só um pouco");
  assert.ok(velAviao(5, false) > velAviao(4, false), "slot 6 um pouquinho mais");
  for (let i = 1; i < 6; i++) assert.ok(velAviao(i, false) > velAviao(i - 1, false), `slot ${i + 1} sobe`);
});

test("sem turbo, os slots 7 a 9 ficam na velocidade do 6", () => {
  for (const s of [6, 7, 8]) assert.equal(velAviao(s, false), velAviao(5, false));
});

test("com o Motor Turbo, os slots 7 a 9 liberam velocidades maiores", () => {
  assert.equal(VEL_AVIAO.turbo.length, 3);
  assert.ok(velAviao(6, true) > velAviao(5, true));
  assert.ok(velAviao(7, true) > velAviao(6, true));
  assert.ok(velAviao(8, true) > velAviao(7, true));
  for (let i = 0; i < 6; i++) assert.equal(velAviao(i, true), velAviao(i, false), `turbo não mexe no slot ${i + 1}`);
});

test("slot inválido voa no slot 5", () => {
  assert.equal(velAviao(undefined, false), velAviao(4, false));
  assert.equal(velAviao(99, true), velAviao(4, false));
});

test("multiplicador: o slot 5 é 1,0x (gasto e autonomia contam a partir dele)", () => {
  assert.equal(VEL_REF, VEL_AVIAO.base[4]);
  assert.equal(multAviao(4, false), 1);
  assert.ok(Math.abs(multAviao(8, true) - VEL_AVIAO.turbo[2] / VEL_REF) < 1e-9);
});

test("a tabela pode vir de fora (ajuste com o servidor ligado)", () => {
  const t = { base: [4, 6, 8, 10, 12, 14], turbo: [18, 22, 30] };
  assert.equal(velAviao(4, false, t), 12);
  assert.equal(velAviao(8, true, t), 30);
  assert.equal(velAviao(8, false, t), 14);
});

