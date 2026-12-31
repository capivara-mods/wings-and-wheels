import { test } from "node:test";
import assert from "node:assert/strict";
import { TIPO, tipoDe, temTrem, temTurbo } from "../Aviaobe/scripts/lib/veiculos.js";
import { TITULOS } from "../Aviaobe/scripts/lib/titulos.js";

test("todo veículo com título tem tipo", () => {
  for (const id of Object.keys(TITULOS)) assert.ok(TIPO[id], id);
  assert.equal(tipoDe("aviao:plane_oak"), "aviao");
  assert.equal(tipoDe("aviao:girocoptero"), "giro");
  assert.equal(tipoDe("aviao:buggy"), "buggy");
  assert.equal(tipoDe("minecraft:pig"), undefined);
});

test("só o buggy não tem trem de pouso", () => {
  assert.equal(temTrem("aviao:plane"), true);
  assert.equal(temTrem("aviao:girocoptero"), true);
  assert.equal(temTrem("aviao:buggy"), false);
});

test("lancha: sem Pouso e com Motor Turbo, como o avião", () => {
  assert.equal(tipoDe("aviao:lancha"), "lancha");
  assert.equal(temTrem("aviao:lancha"), false);
  assert.equal(temTurbo("aviao:lancha"), true);
  assert.equal(temTurbo("aviao:plane"), true);
  assert.equal(temTurbo("aviao:buggy"), false);
  assert.equal(temTurbo("aviao:girocoptero"), false);
});

test("balão: sem Pouso (o cesto boia) e sem Turbo", () => {
  assert.equal(tipoDe("aviao:balao"), "balao");
  assert.equal(temTrem("aviao:balao"), false);
  assert.equal(temTurbo("aviao:balao"), false);
});

test("buggy na água não anda (só se arrasta para sair); sem combustível, parado", async () => {
  const { lentidaoBuggy } = await import("../Aviaobe/scripts/lib/veiculos.js");
  assert.equal(lentidaoBuggy({ naAgua: false, temCombustivel: true }), null);
  assert.equal(lentidaoBuggy({ naAgua: true, temCombustivel: true }), 5);
  assert.equal(lentidaoBuggy({ naAgua: false, temCombustivel: false }), 255);
  assert.equal(lentidaoBuggy({ naAgua: true, temCombustivel: false }), 255);
});

test("veículo solto (piloto saiu) roda até ficar 1 s quieto no chão ou na água; no ar ou mexendo, a conta zera", async () => {
  const { QUIETO_TICKS, proximoQuieto, soltoTerminou } = await import("../Aviaobe/scripts/lib/veiculos.js");
  assert.equal(QUIETO_TICKS, 20);
  let q = 0;
  for (let i = 0; i < 19; i++) q = proximoQuieto(q, true);
  assert.equal(soltoTerminou(q), false);
  assert.equal(proximoQuieto(q, false), 0, "voltou a cair: começa de novo");
  q = proximoQuieto(q, true);
  assert.equal(soltoTerminou(q), true);
});

test("no chão, buggy e avião gastam só no segundo em que andaram", async () => {
  const { gastoNoChao, GASTO_NO_CHAO } = await import("../Aviaobe/scripts/lib/veiculos.js");
  assert.equal(gastoNoChao(undefined, { x: 5, z: 5 }), 0, "acabou de montar");
  assert.equal(gastoNoChao({ x: 5, z: 5 }, { x: 5.3, z: 5 }), 0, "parado");
  assert.equal(gastoNoChao({ x: 5, z: 5 }, { x: 5, z: 9 }), GASTO_NO_CHAO);
});
