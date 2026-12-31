import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ITEM_DO_AVIAO, AVIAO_DO_ITEM, DUR_MAX, danoDoTanque, tanqueDoDano, loreDoTanque, LORE_MARCA,
  pecasDoVeiculo, lerPecas, loreDeDentro, iguais, lugarLivre,
} from "../Aviaobe/scripts/lib/item_aviao.js";
import { SLOT, BAU, FLUTUADORES, MOTOR_TURBO, pecasEm } from "../Aviaobe/scripts/lib/tela.js";
import { TANQUE_MAX } from "../Aviaobe/scripts/lib/combustivel.js";
import { TITULOS } from "../Aviaobe/scripts/lib/titulos.js";

test("um item por avião, nos dois sentidos", () => {
  assert.deepEqual(Object.keys(ITEM_DO_AVIAO).sort(), Object.keys(TITULOS).sort());
  assert.equal(ITEM_DO_AVIAO["aviao:plane"], "aviao:plane");
  assert.equal(ITEM_DO_AVIAO["aviao:plane_dark_oak"], "aviao:plane_dark_oak");
  for (const [a, i] of Object.entries(ITEM_DO_AVIAO)) assert.equal(AVIAO_DO_ITEM[i], a);
});

test("a barra de durabilidade é o tanque: cheio aparece cheio, vazio aparece vazio", () => {
  assert.equal(DUR_MAX, TANQUE_MAX + 1);
  assert.equal(danoDoTanque(TANQUE_MAX), 1, "cheio ainda mostra a barra (dano 0 esconde)");
  assert.equal(danoDoTanque(0), DUR_MAX);
  assert.equal(danoDoTanque(600.4), DUR_MAX - 600);
  assert.equal(danoDoTanque(-5), DUR_MAX);
  assert.equal(danoDoTanque(5000), 1);
});

test("do dano de volta ao tanque", () => {
  assert.equal(tanqueDoDano(1), TANQUE_MAX);
  assert.equal(tanqueDoDano(DUR_MAX), 0);
  assert.equal(tanqueDoDano(DUR_MAX - 600), 600);
  assert.equal(tanqueDoDano(0), TANQUE_MAX, "dano 0 nunca sai de avião quebrado; limite em cheio");
  for (const t of [0, 1, 80, 599, 1200]) assert.equal(tanqueDoDano(danoDoTanque(t)), t);
});

test("descrição do item diz o combustível e marca o item como já conferido", () => {
  // traduzido pelo idioma de cada jogador; o 1º trecho marca o item como conferido
  assert.deepEqual(loreDoTanque(0), [{ rawtext: [{ text: LORE_MARCA }, { translate: "aviao.lore.vazio" }] }]);
  assert.deepEqual(loreDoTanque(750),
    [{ rawtext: [{ text: LORE_MARCA }, { translate: "aviao.lore.combustivel", with: ["12 min 30 s"] }] }]);
  assert.ok(LORE_MARCA.startsWith("§"));
});

test("lancha nasce mirando direto na água: na superfície da coluna de água que o olhar acerta", async () => {
  const { nasceNaAgua, superficie } = await import("../Aviaobe/scripts/lib/item_aviao.js");
  assert.equal(nasceNaAgua("aviao:lancha"), true);
  for (const id of ["aviao:plane_oak", "aviao:buggy", "aviao:girocoptero", "aviao:balao"]) assert.equal(nasceNaAgua(id), false, id);
  const agua = new Set([60, 61, 62]); // água de y 60 a 62, ar em 63
  assert.equal(superficie(61, (y) => agua.has(y)), 63, "o olhar acertou no meio: sobe até o topo");
  assert.equal(superficie(62, (y) => agua.has(y)), 63);
  assert.equal(superficie(60, () => true), undefined, "coluna sem fim (mais de 16): desiste");
});

// ---- o item leva o baú, os flutuadores, o turbo e o corante ----
const inventario = (itens) => ({ getItem: (i) => itens[i] });
const um = (typeId, mais = {}) => ({ typeId, amount: 1, ...mais });

test("quebrar e colocar de novo: as quatro peças voltam no mesmo espaço; carvão e bagagem não vão", () => {
  const c = inventario({
    [SLOT.BAU]: um(BAU), [SLOT.TREM]: um(FLUTUADORES), [SLOT.TURBO]: um(MOTOR_TURBO), [SLOT.TINTA]: um("minecraft:red_dye"),
    [SLOT.COMB]: um("minecraft:coal"), 26: um("minecraft:diamond"),
  });
  const pecas = pecasDoVeiculo(c);
  assert.deepEqual(pecas, [[0, BAU], [1, FLUTUADORES], [3, MOTOR_TURBO], [5, "minecraft:red_dye"]]);
  const volta = lerPecas(JSON.stringify(pecas));
  assert.deepEqual(volta, pecas);
  const novo = inventario(Object.fromEntries(volta.map(([i, id]) => [i, um(id)])));
  assert.deepEqual(pecasEm(novo), { bau: true, trem: "flutuadores", turbo: true, tinta: "minecraft:red_dye" });
});

test("o que a anotação não guardaria inteiro fica no veículo e cai no chão", () => {
  assert.deepEqual(pecasDoVeiculo(inventario({ [SLOT.BAU]: um(BAU, { nameTag: "Baú do Vini" }) })), [], "nome próprio");
  assert.deepEqual(pecasDoVeiculo(inventario({ [SLOT.TINTA]: { typeId: "minecraft:red_dye", amount: 3 } })), [], "pilha");
  assert.deepEqual(pecasDoVeiculo(inventario({ [SLOT.BAU]: um("minecraft:diamond") })), [], "não é peça");
});

test("item sem anotação ou com anotação estranha: nenhuma peça, sem erro", () => {
  for (const t of [undefined, "", "{}", "xx", '[[0,"minecraft:diamond_block"],[9,"minecraft:chest"]]']) assert.deepEqual(lerPecas(t), [], String(t));
});

test("descrição diz quantas peças e quantos itens vão dentro; o que não tem não aparece", () => {
  const linha = (translate, n) => ({ rawtext: [{ text: LORE_MARCA }, { translate, with: [n] }] });
  assert.deepEqual(loreDeDentro(0, 0), []);
  assert.deepEqual(loreDeDentro(3, 0), [linha("aviao.lore.pecas", "3")]);
  assert.deepEqual(loreDeDentro(1, 70), [linha("aviao.lore.pecas", "1"), linha("aviao.lore.bagagem", "70")]);
});

test("bagagem que não voltou igual é percebida, para o veículo não esvaziar", () => {
  const a = inventario({ 9: um("minecraft:coal", { amount: 5 }) });
  assert.equal(iguais(a, inventario({ 9: um("minecraft:coal", { amount: 5 }) }), [9]), true);
  assert.equal(iguais(a, inventario({ 9: um("minecraft:coal", { amount: 4 }) }), [9]), false);
  assert.equal(iguais(a, inventario({}), [9]), false);
});

test("a caixa de bagagem nasce no chunk do veículo e longe de outra entidade, para não copiar ninguém junto", () => {
  const l = { x: -3.2, y: 64, z: 20 };
  assert.deepEqual(lugarLivre(l, 318, [{ typeId: "aviao:buggy", ...l }]), { x: -8, y: 318, z: 24 }, "veículo no chão não atrapalha");
  const girocoptero = { typeId: "aviao:girocoptero", x: -7.5, y: 315, z: 24.5 };
  const longe = lugarLivre(l, 318, [girocoptero]);
  assert.ok(longe && (Math.abs(longe.x + 8) >= 4 || Math.abs(longe.z - 24) >= 4), JSON.stringify(longe));
  assert.equal(Math.floor(longe.x / 16), -1); assert.equal(Math.floor(longe.z / 16), 1);
  const mochila = lugarLivre(l, 126, [{ typeId: "moch:bau_couro", x: -7.5, y: 40, z: 24.5 }]);
  assert.ok(mochila.x !== -8 || mochila.z !== 24, "a caixa da Mochila ocupa a coluna toda");
  const cheio = []; for (let x = -16; x < 0; x += 3) for (let z = 16; z < 32; z += 3) cheio.push({ typeId: "minecraft:bat", x, y: 318, z });
  assert.equal(lugarLivre(l, 318, cheio), undefined);
});
