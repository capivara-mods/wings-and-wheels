import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { BP, RP, json } from "./helpers.js";

const PECAS = ["chapa", "motor", "helice", "rotor", "roda", "banco", "painel", "vidro_reforcado", "chassi", "bagageiro",
  "lona", "queimador", "cesto"];
const VEICULOS = ["aviao", "balao", "buggy", "lancha", "girocoptero"];
const receita = (n) => {
  const r = json(path.join(BP, "recipes", `${n}.json`));
  return r["minecraft:recipe_shaped"] ?? r["minecraft:recipe_shapeless"];
};
const lang = (f) => fs.readFileSync(path.join(RP, "texts", f), "utf8");
const itensDoAddon = () => new Set(fs.readdirSync(path.join(BP, "items"))
  .map((f) => json(path.join(BP, "items", f))["minecraft:item"].description.identifier));

test("13 peças: item com ícone, nome nos dois idiomas e receita", () => {
  const tex = json(path.join(RP, "textures/item_texture.json")).texture_data;
  for (const p of PECAS) {
    const it = json(path.join(BP, "items", `${p}.json`))["minecraft:item"];
    assert.equal(it.description.identifier, `aviao:${p}`);
    const icone = it.components["minecraft:icon"];
    assert.ok(tex[icone], p);
    assert.ok(fs.existsSync(path.join(RP, `${tex[icone].textures}.png`)), `${p}: png`);
    for (const l of ["pt_BR.lang", "en_US.lang"]) assert.match(lang(l), new RegExp(`^aviao\\.item\\.${p}=.+$`, "m"), `${p} ${l}`);
    assert.equal(receita(p).result.item, `aviao:${p}`);
  }
});

test("Chapa de Metal: 1 bloco de ferro no cortador de pedra rende 8", () => {
  const r = receita("chapa");
  assert.deepEqual(r.tags, ["stonecutter"]);
  assert.deepEqual(r.ingredients, [{ item: "minecraft:iron_block" }]);
  assert.equal(r.result.count, 8);
});

test("tudo de veículo só no Hangar de Montagem; fora dele só a Chapa (cortador) e o próprio Hangar (pedido do usuário)", () => {
  for (const p of PECAS.filter((p) => p !== "chapa")) assert.deepEqual(receita(p).tags, ["hangar_montagem"], p);
  for (const v of VEICULOS) assert.deepEqual(receita(v).tags, ["hangar_montagem"], v);
  for (const a of ["flutuadores", "motor_turbo"]) assert.deepEqual(receita(a).tags, ["hangar_montagem"], a);
  assert.deepEqual(receita("hangar").tags, ["crafting_table"]);
  assert.deepEqual(receita("chapa").tags, ["stonecutter"]);
});

test("uma receita de avião só, com qualquer tábua", () => {
  assert.deepEqual(fs.readdirSync(path.join(BP, "recipes")).filter((f) => f.startsWith("aviao")), ["aviao.json"]);
  assert.deepEqual(receita("aviao").key.T, { tag: "minecraft:planks" });
  assert.equal(receita("aviao").result.item, "aviao:plane_oak");
});

test("todo ingrediente é do jogo ou um item que o addon define (nenhuma receita aponta para o nada)", () => {
  const nossos = itensDoAddon();
  for (const f of fs.readdirSync(path.join(BP, "recipes"))) {
    const r = receita(f.replace(".json", ""));
    const ings = r.key ? Object.values(r.key) : r.ingredients;
    for (const i of ings) {
      if (i.tag) continue;
      assert.ok(i.item.startsWith("minecraft:") || nossos.has(i.item), `${f}: ${i.item}`);
    }
    assert.ok(r.result.item === "aviao:hangar" || nossos.has(r.result.item), `${f}: resultado ${r.result.item}`);
    assert.ok(r.unlock?.length, `${f}: unlock`);
  }
});

test("Hangar: C C C / P B P / C M C na mesa comum", () => {
  const r = receita("hangar");
  assert.deepEqual(r.pattern, ["CCC", "PBP", "CMC"]);
  assert.deepEqual(Object.fromEntries(Object.entries(r.key).map(([k, v]) => [k, v.item])),
    { C: "aviao:chapa", P: "minecraft:piston", B: "minecraft:anvil", M: "minecraft:crafting_table" });
  assert.equal(r.result.item, "aviao:hangar");
});
