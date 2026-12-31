import { test } from "node:test";
import assert from "node:assert/strict";
import { SLOT, UI_IDS, conferir, pecasEm, limparItensDeTela, esvaziarTela } from "../Aviaobe/scripts/lib/tela.js";

class Item {
  constructor(typeId, amount = 1, tanque = undefined) { this.typeId = typeId; this.amount = amount; this.tanque = tanque; }
  clone() { return new Item(this.typeId, this.amount, this.tanque); }
  getDynamicProperty(id) { return id === "aviao:tanque" ? this.tanque : undefined; }
}
class Caixa {
  constructor(items = {}) {
    this.size = 27; this.slots = new Array(27).fill(undefined); this.writes = 0;
    for (const [i, it] of Object.entries(items)) this.slots[Number(i)] = it;
  }
  getItem(i) { return this.slots[i]; }
  setItem(i, it) { this.writes++; this.slots[i] = it; }
  ids(from, to) { return this.slots.slice(from, to + 1).map((it) => it?.typeId); }
}
const COMB = new Set(["minecraft:coal", "minecraft:oak_planks", "minecraft:lava_bucket"]);
function mkctx(over = {}) {
  const r = { devolvidos: [], avisos: [], recuperados: [] };
  const ctx = {
    bauAntes: false, tremAntes: "rodas", noAr: false,
    ehCombustivel: (it) => COMB.has(it.typeId) || it.typeId === "minecraft:bucket",
    devolver: (it) => r.devolvidos.push(it),
    recuperarBau: () => { r.recuperados.push("bau"); return true; },
    recuperarFlutuadores: () => { r.recuperados.push("flutuadores"); return true; },
    avisar: (m) => r.avisos.push(m),
    item: (typeId, amount = 1, tanque) => new Item(typeId, amount, tanque),
    medidor: { pos: 0, tanque: 0 },
    ...over,
  };
  return { ctx, r };
}
const BAU = "minecraft:chest", FLUT = "aviao:flutuadores", BARR = "aviao:barreira";
const BAG = (c) => c.ids(9, 26);

test("espaços da tela", () => {
  assert.deepEqual(SLOT, { BAU: 0, TREM: 1, COMB: 2, TURBO: 3, TINTA: 5, MEDIDOR: [4, 6, 7, 8], BAGAGEM: Array.from({ length: 18 }, (_, i) => 9 + i) });
  for (let i = 0; i < 13; i++) assert.ok(UI_IDS.has(`aviao:mostrador_${i}`), `mostrador_${i}`);
  for (const id of ["aviao:barreira", "aviao:medidor_vazio", "aviao:sem_pouso"]) assert.ok(UI_IDS.has(id), id);
});

test("item que não é baú no espaço 0 volta para o jogador", () => {
  const c = new Caixa({ 0: new Item("minecraft:dirt", 5) });
  const { ctx, r } = mkctx();
  assert.equal(conferir(c, ctx).bau, false);
  assert.equal(c.getItem(0), undefined);
  assert.deepEqual(r.devolvidos.map((i) => [i.typeId, i.amount]), [["minecraft:dirt", 5]]);
});

test("3 baús: fica 1 e 2 voltam", () => {
  const c = new Caixa({ 0: new Item(BAU, 3) });
  const { ctx, r } = mkctx();
  assert.equal(conferir(c, ctx).bau, true);
  assert.equal(c.getItem(0).amount, 1);
  assert.deepEqual(r.devolvidos.map((i) => [i.typeId, i.amount]), [[BAU, 2]]);
});

test("com baú, a bagagem abre e o que estava nela fica", () => {
  const slots = { 0: new Item(BAU), 12: new Item("minecraft:bread", 12) };
  for (const i of [9, 10, 11]) slots[i] = new Item(BARR);
  const c = new Caixa(slots);
  const { ctx } = mkctx();
  assert.equal(conferir(c, ctx).bau, true);
  assert.ok(BAG(c).every((id, k) => k === 3 ? id === "minecraft:bread" : id === undefined));
});

test("sem baú, as 18 vagas ganham barreira e item comum volta", () => {
  const c = new Caixa({ 15: new Item("minecraft:stone", 3) });
  const { ctx, r } = mkctx();
  conferir(c, ctx);
  assert.ok(BAG(c).every((id) => id === BARR));
  assert.deepEqual(r.devolvidos.map((i) => i.typeId), ["minecraft:stone"]);
});

const contar = (c, id) => c.slots.reduce((n, it) => n + (it?.typeId === id ? it.amount : 0), 0);

test("tirar o baú com bagagem: o baú do jogador volta e avisa", () => {
  const c = new Caixa({ 12: new Item("minecraft:bread", 12) });
  const { ctx, r } = mkctx({ bauAntes: true });
  assert.equal(conferir(c, ctx).bau, true);
  assert.equal(c.getItem(0)?.typeId, BAU);
  assert.deepEqual(r.recuperados, ["bau"]);
  assert.deepEqual(r.avisos, ["aviao.aviso.bau"]);
  assert.equal(c.getItem(12).typeId, "minecraft:bread");
});

test("baú arrastado para a bagagem ou para o combustível volta ao espaço 0 sem criar outro", () => {
  for (const onde of [12, 2]) {
    const c = new Caixa({ [onde]: new Item(BAU), 20: new Item("minecraft:bread", 3) });
    const { ctx, r } = mkctx({ bauAntes: true });
    assert.equal(conferir(c, ctx).bau, true, `onde=${onde}`);
    assert.equal(c.getItem(0)?.typeId, BAU);
    assert.equal(contar(c, BAU), 1, "nenhum baú novo");
    assert.deepEqual(r.recuperados, [], "não tira do jogador");
    assert.equal(c.getItem(20).typeId, "minecraft:bread");
  }
});

test("baú sumido (jogado no chão, fora da janela): não cria baú, devolve a bagagem", () => {
  const c = new Caixa({ 12: new Item("minecraft:bread", 12) });
  const { ctx, r } = mkctx({ bauAntes: true, recuperarBau: () => { r.recuperados.push("bau"); return false; } });
  assert.equal(conferir(c, ctx).bau, false);
  assert.equal(contar(c, BAU), 0);
  assert.deepEqual(r.devolvidos.map((i) => i.typeId), ["minecraft:bread"]);
  assert.ok(BAG(c).every((id) => id === BARR));
});

test("tirar o baú vazio: fecha a bagagem", () => {
  const c = new Caixa();
  const { ctx, r } = mkctx({ bauAntes: true });
  assert.equal(conferir(c, ctx).bau, false);
  assert.ok(BAG(c).every((id) => id === BARR));
  assert.deepEqual(r.recuperados, []);
});

test("flutuadores trocam o trem com o avião pousado (mesmo montado)", () => {
  const c = new Caixa({ 1: new Item(FLUT) });
  const { ctx } = mkctx();
  assert.equal(conferir(c, ctx).trem, "flutuadores");
  assert.equal(conferir(new Caixa(), mkctx({ tremAntes: "flutuadores" }).ctx).trem, "rodas");
});

test("no ar, o trem não troca", () => {
  const pôr = new Caixa({ 1: new Item(FLUT) });
  const a = mkctx({ noAr: true });
  assert.equal(conferir(pôr, a.ctx).trem, "rodas");
  assert.equal(pôr.getItem(1), undefined);
  assert.deepEqual(a.r.devolvidos.map((i) => i.typeId), [FLUT]);
  assert.deepEqual(a.r.avisos, ["aviao.aviso.trem"]);

  const tirar = new Caixa();
  const b = mkctx({ noAr: true, tremAntes: "flutuadores" });
  assert.equal(conferir(tirar, b.ctx).trem, "flutuadores");
  assert.equal(tirar.getItem(1)?.typeId, FLUT);
  assert.deepEqual(b.r.recuperados, ["flutuadores"]);
  assert.deepEqual(b.r.avisos, ["aviao.aviso.trem"]);
});

test("flutuadores sumidos no ar: não cria outros", () => {
  const c = new Caixa();
  const { ctx, r } = mkctx({ noAr: true, tremAntes: "flutuadores", recuperarFlutuadores: () => { r.recuperados.push("flutuadores"); return false; } });
  assert.equal(conferir(c, ctx).trem, "rodas");
  assert.equal(c.getItem(1), undefined);
});

test("flutuadores arrastados para a bagagem voltam ao espaço 1 no ar", () => {
  const c = new Caixa({ 0: new Item(BAU), 15: new Item(FLUT) });
  const { ctx, r } = mkctx({ noAr: true, tremAntes: "flutuadores", bauAntes: true });
  assert.equal(conferir(c, ctx).trem, "flutuadores");
  assert.equal(contar(c, FLUT), 1);
  assert.equal(c.getItem(1)?.typeId, FLUT);
  assert.deepEqual(r.recuperados, []);
});

test("item comum posto sobre o medidor volta para o jogador", () => {
  const c = new Caixa({ 3: new Item("minecraft:diamond", 5), 7: new Item("minecraft:dirt") });
  const { ctx, r } = mkctx({ medidor: { pos: 9, tanque: 900 } });
  conferir(c, ctx);
  assert.deepEqual(r.devolvidos.map((i) => [i.typeId, i.amount]).sort(), [["minecraft:diamond", 5], ["minecraft:dirt", 1]]);
  assert.deepEqual(c.ids(4, 8), ["aviao:mostrador_9", undefined, ...Array(3).fill("aviao:medidor_vazio")]);
});

test("outro item no espaço do trem volta", () => {
  const c = new Caixa({ 1: new Item("minecraft:oak_boat") });
  const { ctx, r } = mkctx();
  assert.equal(conferir(c, ctx).trem, "rodas");
  assert.deepEqual(r.devolvidos.map((i) => i.typeId), ["minecraft:oak_boat"]);
});

test("espaço do combustível: só combustível e balde vazio", () => {
  for (const [id, fica] of [["minecraft:dirt", false], ["minecraft:coal", true], ["minecraft:bucket", true]]) {
    const c = new Caixa({ 2: new Item(id, 3) });
    const { ctx, r } = mkctx();
    conferir(c, ctx);
    assert.equal(c.getItem(2)?.typeId, fica ? id : undefined, id);
    assert.equal(r.devolvidos.length, fica ? 0 : 1, id);
  }
});

test("mostrador: ponteiro na posição do tanque no espaço 4, com o tanque marcado no item; 6–8 ficam travados", () => {
  const c = new Caixa({});
  const { ctx } = mkctx({ medidor: { pos: 4, tanque: 400 } });
  conferir(c, ctx);
  assert.deepEqual(c.ids(4, 8), ["aviao:mostrador_4", undefined, ...Array(3).fill("aviao:medidor_vazio")]);
  assert.equal(c.getItem(4).tanque, 400);
  c.setItem(4, undefined); // alguém pegou o mostrador
  conferir(c, ctx);
  assert.equal(c.getItem(4)?.typeId, "aviao:mostrador_4");
  const { ctx: ctx2 } = mkctx({ medidor: { pos: 5, tanque: 500 } });
  conferir(c, ctx2);
  assert.equal(c.getItem(4)?.typeId, "aviao:mostrador_5", "o ponteiro anda quando o tanque muda");
  conferir(c, mkctx({ medidor: { pos: 5, tanque: 499 } }).ctx);
  assert.equal(c.getItem(4).tanque, 499, "mesmo ponteiro, tempo novo na descrição");
  c.setItem(4, new Item("aviao:mostrador_5")); // mostrador de versão antiga, com o nome em português
  conferir(c, mkctx({ medidor: { pos: 5, tanque: 499 } }).ctx);
  assert.equal(c.getItem(4).tanque, 499, "o antigo é trocado");
});

test("segunda conferência sem mudança não escreve nada", () => {
  const c = new Caixa({ 0: new Item(BAU), 2: new Item("minecraft:coal", 4), 10: new Item("minecraft:bread") });
  const { ctx } = mkctx({ bauAntes: true, medidor: { pos: 7, tanque: 700 } });
  conferir(c, ctx);
  c.writes = 0;
  conferir(c, ctx);
  assert.equal(c.writes, 0);
});

test("limparItensDeTela apaga só itens de tela", () => {
  const c = new Caixa({ 0: new Item(BARR), 5: new Item("aviao:medidor_verde"), 7: new Item("minecraft:stone") });
  assert.equal(limparItensDeTela(c), 2);
  assert.deepEqual([c.getItem(0), c.getItem(5), c.getItem(7)?.typeId], [undefined, undefined, "minecraft:stone"]);
});

test("limparItensDeTela entra no saco (bundle)", () => {
  const dentro = new Caixa({ 0: new Item(BARR), 1: new Item("minecraft:stone") });
  const saco = new Item("minecraft:bundle");
  saco.getComponent = (id) => (id === "minecraft:inventory" ? { container: dentro } : undefined);
  const c = new Caixa({ 4: saco });
  assert.equal(limparItensDeTela(c), 1);
  assert.equal(dentro.getItem(0), undefined);
  assert.equal(dentro.getItem(1).typeId, "minecraft:stone");
  assert.equal(c.getItem(4), saco, "o saco é regravado no espaço");
});

test("esvaziarTela deixa só o que deve cair ao quebrar", () => {
  const slots = { 0: new Item(BAU), 1: new Item(FLUT), 2: new Item("minecraft:coal", 9), 3: new Item("aviao:medidor_verde"), 4: new Item("aviao:medidor_vazio"), 9: new Item(BARR), 20: new Item("minecraft:bread") };
  const c = new Caixa(slots);
  esvaziarTela(c);
  assert.deepEqual(c.slots.map((it, i) => it && [i, it.typeId]).filter(Boolean),
    [[0, BAU], [1, FLUT], [2, "minecraft:coal"], [20, "minecraft:bread"]]);
});

test("buggy (semTrem): sem espaço de Pouso; o que cair nele volta ao jogador e a trava antiga some", () => {
  const c = new Caixa({ 1: new Item(FLUT) });
  const { ctx, r } = mkctx({ semTrem: true });
  assert.equal(conferir(c, ctx).trem, "rodas");
  assert.equal(c.getItem(1), undefined);
  assert.deepEqual(r.devolvidos.map((i) => i.typeId), [FLUT]);
  const velha = new Caixa({ 1: new Item("aviao:sem_pouso") });
  const v = mkctx({ semTrem: true });
  conferir(velha, v.ctx);
  assert.equal(velha.getItem(1), undefined);
  assert.deepEqual(v.r.devolvidos, [], "item de tela não volta para ninguém");
});

const TURBO = "aviao:motor_turbo";

test("avião (comTurbo): o Motor Turbo fica no espaço 3; 2 turbos: fica 1 e volta 1", () => {
  const c = new Caixa({ 3: new Item(TURBO, 2) });
  const { ctx, r } = mkctx({ comTurbo: true });
  assert.equal(conferir(c, ctx).turbo, true);
  assert.equal(c.getItem(3).amount, 1);
  assert.deepEqual(r.devolvidos.map((i) => [i.typeId, i.amount]), [[TURBO, 1]]);
});

test("avião: outro item no espaço do turbo volta; vazio = sem turbo", () => {
  const c = new Caixa({ 3: new Item("minecraft:dirt") });
  const { ctx, r } = mkctx({ comTurbo: true });
  assert.equal(conferir(c, ctx).turbo, false);
  assert.deepEqual(r.devolvidos.map((i) => i.typeId), ["minecraft:dirt"]);
});

test("girocóptero e buggy: sem turbo; Motor Turbo posto no espaço 3 volta", () => {
  const c = new Caixa({ 3: new Item(TURBO) });
  const { ctx, r } = mkctx();
  assert.equal(conferir(c, ctx).turbo, false);
  assert.equal(c.getItem(3), undefined);
  assert.deepEqual(r.devolvidos.map((i) => i.typeId), [TURBO]);
});

test("revisão do turbo: Flutuadores arrastados no ar para o espaço do Turbo voltam ao Pouso", () => {
  const c = new Caixa({ 3: new Item(FLUT) });
  const { ctx, r } = mkctx({ comTurbo: true, noAr: true, tremAntes: "flutuadores", recuperarFlutuadores: () => false });
  assert.equal(conferir(c, ctx).trem, "flutuadores");
  assert.equal(c.getItem(1)?.typeId, FLUT);
  assert.equal(c.getItem(3), undefined);
  assert.deepEqual(r.devolvidos, []);
});

test("revisão do turbo: baú arrastado para o espaço do Turbo volta e a bagagem fica", () => {
  const c = new Caixa({ 3: new Item(BAU), 12: new Item("minecraft:diamond", 5) });
  const { ctx, r } = mkctx({ comTurbo: true, bauAntes: true, recuperarBau: () => false });
  assert.equal(conferir(c, ctx).bau, true);
  assert.equal(c.getItem(0)?.typeId, BAU);
  assert.equal(c.getItem(12)?.amount, 5);
  assert.deepEqual(r.devolvidos, []);
});

test("pedaço antigo da barra (6 pedaços) no espaço 3 some sem voltar para ninguém", () => {
  for (const comTurbo of [true, false]) {
    const c = new Caixa({ 3: new Item("aviao:medidor_verde") });
    const { ctx, r } = mkctx({ comTurbo });
    conferir(c, ctx);
    assert.equal(c.getItem(3), undefined);
    assert.deepEqual(r.devolvidos, []);
  }
});

const AZUL = "minecraft:blue_dye";

test("tinta: aceita o corante (1 unidade, o resto volta), também no ar, e não gasta", () => {
  const c = new Caixa({ 5: new Item(AZUL, 3) });
  const { ctx, r } = mkctx({ noAr: true });
  assert.equal(conferir(c, ctx).tinta, AZUL);
  assert.equal(conferir(c, ctx).tinta, AZUL);
  assert.equal(c.getItem(5).amount, 1);
  assert.deepEqual(r.devolvidos.map((i) => [i.typeId, i.amount]), [[AZUL, 2]]);
});

test("tinta: o que não é corante volta para o jogador", () => {
  const c = new Caixa({ 5: new Item("minecraft:dirt", 4) });
  const { ctx, r } = mkctx();
  assert.equal(conferir(c, ctx).tinta, undefined);
  assert.equal(c.getItem(5), undefined);
  assert.deepEqual(r.devolvidos.map((i) => [i.typeId, i.amount]), [["minecraft:dirt", 4]]);
});

test("tinta: o preenchimento antigo do espaço 5 some sem ir para ninguém", () => {
  const c = new Caixa({ 5: new Item("aviao:medidor_vazio") });
  const { ctx, r } = mkctx();
  assert.equal(pecasEm(c).tinta, undefined);
  assert.equal(conferir(c, ctx).tinta, undefined);
  assert.equal(c.getItem(5), undefined);
  assert.deepEqual(r.devolvidos, []);
});

test("baú arrastado para o espaço da tinta volta ao espaço 0", () => {
  const c = new Caixa({ 5: new Item(BAU), 12: new Item("minecraft:bread") });
  const { ctx, r } = mkctx({ bauAntes: true, recuperarBau: () => false });
  assert.equal(conferir(c, ctx).bau, true);
  assert.equal(c.getItem(5), undefined);
  assert.deepEqual(r.devolvidos, []);
});
