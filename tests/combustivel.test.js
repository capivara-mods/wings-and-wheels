import { test } from "node:test";
import assert from "node:assert/strict";
import {
  burnSeconds, gastoPorEmpuxo, TANQUE_MAX, abastecer, gastar, formatTempo, formatMult, posicaoMostrador, POSICOES_MOSTRADOR,
} from "../Aviaobe/scripts/lib/combustivel.js";

const it = (typeId, amount = 1, tags = []) => ({ typeId, amount, hasTag: (t) => tags.includes(t) });
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);

test("tabela da fornalha", () => {
  const casos = {
    lava_bucket: 1000, coal_block: 800, dried_kelp_block: 200, blaze_rod: 120, coal: 80, charcoal: 80, oak_boat: 60,
    oak_planks: 15, oak_log: 15, stripped_spruce_log: 15, oak_stairs: 15, oak_fence: 15, trapdoor: 15,
    chest: 15, crafting_table: 15, ladder: 15,
    wooden_door: 10, oak_sign: 10, wooden_pickaxe: 10,
    stick: 5, oak_sapling: 5, wooden_button: 5, white_wool: 5, bowl: 5,
    bamboo: 2.5, scaffolding: 2.5,
    dirt: 0, crimson_planks: 0, bucket: 0,
  };
  for (const [id, s] of Object.entries(casos)) assert.equal(burnSeconds(it(`minecraft:${id}`)), s, id);
  assert.equal(burnSeconds(it("addon:tabua_estranha", 1, ["minecraft:planks"])), 15);
  assert.equal(burnSeconds(undefined), 0);
});

test("tanque de 20 min a 1,0x", () => {
  assert.equal(TANQUE_MAX, 1200);
});

test("abastecer: o carvão vai para o tanque na hora, quanto couber", () => {
  const r = abastecer(0, it("minecraft:coal", 64));
  assert.equal(r.tanque, 1200, "15 carvões enchem");
  assert.equal(r.slot.amount, 49, "sobram 49 no espaço");
  assert.equal(r.devolver, undefined);
  const quase = abastecer(1150, it("minecraft:coal", 3));
  assert.equal(quase.tanque, 1150, "não cabe nem 1: espera esvaziar");
  assert.equal(quase.slot.amount, 3);
  const tudo = abastecer(0, it("minecraft:coal", 2));
  assert.equal(tudo.tanque, 160);
  assert.equal(tudo.slot, undefined);
});

test("abastecer: lava enche 1000 e devolve o balde", () => {
  const r = abastecer(100, it("minecraft:lava_bucket"));
  assert.equal(r.tanque, 1100);
  assert.equal(r.slot, undefined);
  assert.deepEqual([r.devolver.typeId, r.devolver.amount], ["minecraft:bucket", 1]);
  const balde = abastecer(0, it("minecraft:bucket"));
  assert.equal(balde.slot, undefined);
  assert.equal(balde.devolver.typeId, "minecraft:bucket");
});

test("abastecer não mexe em item que não é combustível nem nas entradas", () => {
  const terra = it("minecraft:dirt", 5);
  const r = abastecer(0, terra);
  assert.equal(r.tanque, 0);
  assert.equal(r.slot, terra);
  const carvao = it("minecraft:coal", 2);
  abastecer(0, carvao);
  assert.equal(carvao.amount, 2);
});

test("gasto: 1 carvão dura 80 s a 1,0x, 20 s a 2,0x e 320 s a 0,5x (10 empuxos por segundo)", () => {
  for (const [mult, seg] of [[1, 80], [2, 20], [0.5, 320]]) {
    let t = 80, n = 0;
    while (t > 0) { t = gastar(t, gastoPorEmpuxo(mult)); n++; }
    near(n / 10, seg);
  }
  assert.equal(gastar(0.05, 0.1), 0);
});

test("formatação do tempo e da velocidade", () => {
  assert.equal(formatTempo(320), "5 min 20 s");
  assert.equal(formatTempo(125), "2 min 05 s");
  assert.equal(formatTempo(36), "36 s");
  assert.equal(formatMult(1.25, "pt_BR"), "1,25x");
  assert.equal(formatMult(1.25, "en_US"), "1.25x");
  assert.equal(formatMult(1.25, "es_ES"), "1.25x", "sem tradução própria o jogo mostra o inglês");
});

test("mostrador: ponteiro de 0 (vazio) a 12 (cheio); com qualquer combustível sai do zero", () => {
  assert.equal(posicaoMostrador(0), 0);
  assert.equal(posicaoMostrador(1), 1, "um restinho ainda mexe o ponteiro");
  assert.equal(posicaoMostrador(80), 1);
  assert.equal(posicaoMostrador(600), 6);
  assert.equal(posicaoMostrador(1199), 12);
  assert.equal(posicaoMostrador(1200), 12);
  assert.equal(POSICOES_MOSTRADOR, 13);
});
