import { test } from "node:test";
import assert from "node:assert/strict";
import { CORANTES, corDe, ehCorante } from "../Aviaobe/scripts/lib/cores.js";
import { TITULOS } from "../Aviaobe/scripts/lib/titulos.js";

test("16 corantes, na ordem de aviao:cor (1 a 16)", () => {
  assert.equal(new Set(CORANTES).size, 16);
  assert.equal(corDe("minecraft:white_dye", "aviao:buggy"), 1);
  assert.equal(corDe("minecraft:light_blue_dye", "aviao:lancha"), 4);
  assert.equal(corDe("minecraft:black_dye", "aviao:plane_spruce"), 16, "o corante vence a fábrica");
  assert.equal(ehCorante("minecraft:ink_sac"), false);
});

test("sem corante, cada veículo fica na sua cor de fábrica", () => {
  const fabrica = { plane_oak: 0, plane_spruce: 14, plane_birch: 12, plane_cherry: 7, plane_dark_oak: 13,
    plane_jungle: 5, plane_acacia: 10, plane: 15, balao: 0, buggy: 0, lancha: 0, girocoptero: 0 };
  for (const id of Object.keys(TITULOS)) assert.equal(corDe(undefined, id), fabrica[id.split(":")[1]], id);
  assert.equal(corDe("aviao:medidor_vazio", "aviao:plane"), 15);
});
