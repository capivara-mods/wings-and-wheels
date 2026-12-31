import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { BP, RP, json, PLANES as PLANES_ID } from "./helpers.js";

const lang = (f) => Object.fromEntries(fs.readFileSync(path.join(RP, "texts", f), "utf8")
  .split("\n").filter((l) => l.includes("=")).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]));
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true })
  .flatMap((e) => e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]);

const CORES = ["vermelho", "laranja", "amarelo", "verde", "vazio"];
const ITENS = {
  ...Object.fromEntries(CORES.map((c) => [`aviao:medidor_${c}`, `medidor_${c}`])),
  "aviao:barreira": "barreira", "aviao:flutuadores": "flutuadores", "aviao:sem_pouso": "sem_pouso", "aviao:motor_turbo": "motor_turbo",
};
const TELA = [...CORES.map((c) => `aviao:medidor_${c}`), "aviao:barreira"];

test("todo JSON dos packs é válido", () => {
  for (const f of [...walk(BP), ...walk(RP)].filter((f) => f.endsWith(".json"))) {
    assert.doesNotThrow(() => json(f), f);
  }
});

test("itens do avião: pilha de 1, ícone existente e nome nos dois idiomas", () => {
  const tex = json(path.join(RP, "textures/item_texture.json")).texture_data;
  const pt = lang("pt_BR.lang"), en = lang("en_US.lang");
  for (const [id, file] of Object.entries(ITENS)) {
    const it = json(path.join(BP, "items", `${file}.json`))["minecraft:item"];
    assert.equal(it.description.identifier, id);
    assert.equal(it.components["minecraft:max_stack_size"], 1, id);
    const icon = it.components["minecraft:icon"];
    assert.ok(tex[icon], `${id}: ícone ${icon} fora do item_texture.json`);
    assert.ok(fs.existsSync(path.join(RP, `${tex[icon].textures}.png`)), `${id}: png`);
    const chave = it.components["minecraft:display_name"]?.value;
    assert.equal(chave, `aviao.item.${file}`, `${id}: display_name com chave do .lang (como mochila e elevador)`);
    assert.ok(pt[chave] && en[chave], `${id}: nome nos dois idiomas`);
  }
});

test("itens de tela não aparecem no criativo", () => {
  for (const id of TELA) {
    const it = json(path.join(BP, "items", `${ITENS[id]}.json`))["minecraft:item"];
    assert.equal(it.description.menu_category.category, "none", id);
  }
});

test("receita dos Flutuadores: B B / HHH, com as chapas que sobram (quadro 8)", () => {
  const r = json(path.join(BP, "recipes/flutuadores.json"))["minecraft:recipe_shaped"];
  assert.deepEqual(r.pattern, ["B B", "HHH"]);
  assert.deepEqual(r.key.B, { tag: "minecraft:boat" });
  assert.deepEqual(r.key.H, { item: "aviao:chapa" });
  assert.deepEqual(r.result, { item: "aviao:flutuadores", count: 1 });
  assert.deepEqual(r.tags, ["hangar_montagem"]);
  assert.ok(Array.isArray(r.unlock) && r.unlock.length > 0, "receita 1.20+ precisa de unlock");
});

import { TITULOS } from "../Aviaobe/scripts/lib/titulos.js";

const UI = () => json(path.join(RP, "ui/chest_screen.json"));

test("chest_screen: uma regra por título, escondendo mochila e foguete", () => {
  const ui = UI();
  assert.equal(ui.namespace, "chest");
  const reqs = ui.small_chest_screen.modifications.flatMap((m) => m.value);
  const titulos = Object.values(TITULOS);
  assert.equal(reqs.length, Object.keys(TITULOS).length);
  for (const t of titulos) {
    const r = reqs.find((x) => x.requires === `($aviao_title = '${t}')`);
    assert.ok(r, t);
    assert.match(r.$aviao_root_panel, /^chest\.aviao_painel_root_(aviao|giro|buggy|lancha|balao)$/);
    assert.equal(r.$moch_root_panel, "chest.aviao_vazio");
    assert.equal(r.$sols_root_panel, "chest.aviao_vazio");
  }
  for (const [id, t] of Object.entries(TITULOS)) {
    assert.equal(reqs.find((x) => x.requires === `($aviao_title = '${t}')`).$aviao_nome, `entity.${id}.name`, id);
  }
  for (const tipo of ["aviao", "giro", "buggy", "lancha", "balao"]) {
    const titulo = ui[`aviao_topo_${tipo}`].controls.find((c) => c.titulo).titulo;
    assert.equal(titulo.text, "$aviao_nome", "o título mostra o nome traduzido, não o código");
  }
  assert.equal(ui.small_chest_screen.$aviao_title, "$container_title");
  assert.equal(ui.small_chest_panel["$aviao_root_panel|default"], "chest.aviao_vazio");
  assert.equal(ui["small_chest_panel/root_panel"], undefined, "não mexe na raiz do baú comum");
});

test("chest_screen: todo collection_index mora num stack_panel/grid com collection_name", () => {
  const ui = UI();
  const achados = [];
  const visita = (node, pai) => {
    if (Array.isArray(node)) return node.forEach((n) => visita(n, pai));
    if (!node || typeof node !== "object") return;
    if ("collection_index" in node) {
      achados.push(node.collection_index);
      assert.ok(pai && ["stack_panel", "grid"].includes(pai.type) && pai.collection_name, `índice ${node.collection_index}`);
    }
    for (const [k, v] of Object.entries(node)) {
      if (k === "controls") v.forEach((c) => Object.values(c).forEach((filho) => visita(filho, node)));
      else if (typeof v === "object") visita(v, pai);
    }
  };
  for (const [k, v] of Object.entries(ui)) if (k !== "namespace") visita(v, null);
  // 6–8 não aparecem: ficam travados com o item de tela vazio (o mostrador é só o 4)
  const ocultos = [6, 7, 8];
  assert.deepEqual([...new Set(achados)].sort((a, b) => a - b), Array.from({ length: 27 }, (_, i) => i).filter((i) => !ocultos.includes(i)));
});

test("toda chave de texto usada no script existe nos dois idiomas", () => {
  const pt = lang("pt_BR.lang"), en = lang("en_US.lang");
  const src = walk(path.join(BP, "scripts")).filter((f) => f.endsWith(".js")).map((f) => fs.readFileSync(f, "utf8")).join("\n");
  const chaves = [...new Set(src.match(/aviao\.(aviso|barra|tela)\.[a-z_]+/g))];
  assert.ok(chaves.length >= 5, chaves.join(","));
  for (const k of chaves) assert.ok(pt[k] && en[k], k);
  for (const k of Object.keys(pt)) assert.ok(en[k], `en_US sem ${k}`);
  for (const k of Object.keys(en)) assert.ok(pt[k], `pt_BR sem ${k}`);
});

test("texto de tela do avião em pt-BR", () => {
  const pt = lang("pt_BR.lang");
  assert.equal(pt["aviao.tela.trem"], "Pouso");
  assert.equal(pt["aviao.item.barreira"], "Coloque um baú no 1º espaço para liberar a bagagem");
  assert.equal(pt["aviao.item.flutuadores"], "Flutuadores");
});

const pngSize = (p) => { const b = fs.readFileSync(p); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };

test("ícone dos Flutuadores em voxel 32x32, como os do avião", () => {
  assert.deepEqual(pngSize(path.join(RP, "textures/items/aviao_flutuadores.png")), [32, 32]);
});

const TOPOS = { aviao: [0, 1, 3, 5], giro: [0, 1, 5], buggy: [0, 5], lancha: [0, 3, 5], balao: [0, 5] };

for (const [tipo, espacos] of Object.entries(TOPOS)) {
  test(`tela do ${tipo}: espaços ${espacos.join(", ")} afastados na fileira de cima, sem o Combustível`, () => {
    const topo = UI()[`aviao_topo_${tipo}`].controls.map((c) => Object.entries(c)[0]);
    const filas = topo.filter(([n]) => n.startsWith("f_") && !n.startsWith("f_bag"));
    assert.deepEqual(filas.map(([, v]) => v.controls.map((c) => Object.values(c)[0].collection_index)).flat(), espacos, "só os espaços que o veículo usa");
    const xs = filas.map(([, v]) => v.offset[0]);
    for (let i = 1; i < xs.length; i++) assert.ok(xs[i] - xs[i - 1] >= 30, "pelo menos 30 px entre os espaços");
    assert.ok(xs.at(-1) + 18 <= 169, "cabe na janela");
    assert.ok(topo.find(([n]) => n === "f_bag1")[1].offset[1] <= 51);
  });
}

test("combustível: painel colado à direita da janela, com o mostrador grande e o espaço embaixo (pedido do usuário, 2026-12-29)", () => {
  const ui = UI(), lado = ui.aviao_combustivel;
  assert.equal(lado.offset[0], 178);
  const dentro = Object.assign({}, ...lado.controls.find((c) => c.dentro).dentro.controls);
  assert.deepEqual(dentro.f_medidor.controls.map((c) => Object.values(c)[0].collection_index), [4]);
  assert.deepEqual(dentro.f_2.controls.map((c) => Object.values(c)[0].collection_index), [2]);
  for (const f of [dentro.f_medidor, dentro.f_2]) assert.ok(f.offset[0] + f.size[0] <= lado.size[0] && f.offset[1] + f.size[1] <= lado.size[1], "cabe no painel");
  assert.ok(dentro.f_2.offset[1] >= dentro.f_medidor.offset[1] + dentro.f_medidor.size[1], "embaixo do tanque");
  // o item é um quadrado maior que o painel: se ele recebesse o clique, cobriria a bagagem
  const med = ui["aviao_medidor@common.container_item"];
  assert.deepEqual(med.size, dentro.f_medidor.size, "só o tubo recebe o clique");
  assert.deepEqual(med.$item_renderer_size, [128, 128], "1 px da textura = 1 px da tela");
  // o flip_book anda para a direita: quadro fora da textura deixava o tanque sem lava (visto no jogo)
  const { frame_count: quadros, frame_step: passo } = ui.aviao_lava_anim;
  assert.deepEqual(dentro.lava.uv_size, dentro.lava.size);
  assert.equal(passo, dentro.lava.size[0]);
  assert.deepEqual(pngSize(path.join(RP, `${dentro.lava.texture}.png`)), [quadros * passo, dentro.lava.size[1]], "todo quadro dentro da textura");
  for (const n of ["vidro", "gota"]) assert.deepEqual(pngSize(path.join(RP, `${dentro[n].texture}.png`)), dentro[n].size, n);
  for (const tipo of Object.keys(TOPOS)) {
    const raiz = Object.entries(ui).find(([k]) => k.startsWith(`aviao_painel_root_${tipo}@`))[1];
    assert.equal(raiz.size[0], lado.offset[0] + lado.size[0], "a raiz cobre a janela e o painel");
    assert.ok(raiz.controls.some((c) => c["combustivel@chest.aviao_combustivel"]), tipo);
  }
});

test("cada título abre a tela do seu tipo", () => {
  const reqs = UI().small_chest_screen.modifications.flatMap((m) => m.value);
  const painel = (t) => reqs.find((x) => x.requires === `($aviao_title = '${t}')`).$aviao_root_panel;
  assert.equal(painel(TITULOS["aviao:plane_oak"]), "chest.aviao_painel_root_aviao");
  assert.equal(painel(TITULOS["aviao:girocoptero"]), "chest.aviao_painel_root_giro");
  assert.equal(painel(TITULOS["aviao:buggy"]), "chest.aviao_painel_root_buggy");
  assert.equal(painel(TITULOS["aviao:lancha"]), "chest.aviao_painel_root_lancha");
  assert.equal(painel(TITULOS["aviao:balao"]), "chest.aviao_painel_root_balao");
});


test("o avião é um item com barra de combustível que se coloca no chão", () => {
  const tex = json(path.join(RP, "textures/item_texture.json")).texture_data;
  const pt = lang("pt_BR.lang"), en = lang("en_US.lang");
  for (const nome of Object.values(PLANES_ID)) {
    const it = json(path.join(BP, "items", `${nome}.json`))["minecraft:item"];
    const c = it.components;
    assert.equal(it.description.identifier, `aviao:${nome}`);
    assert.equal(c["minecraft:max_stack_size"], 1, nome);
    assert.equal(c["minecraft:durability"]?.max_durability, 1201, nome);
    assert.deepEqual(c["aviao:colocar"], {}, `${nome}: componente do script que coloca o avião`);
    assert.ok(tex[c["minecraft:icon"]], `${nome}: ícone`);
    assert.equal(c["minecraft:display_name"]?.value, `aviao.item.${nome}`);
    assert.ok(pt[`aviao.item.${nome}`] && en[`aviao.item.${nome}`], `${nome}: nome nos dois idiomas`);
  }
});

test("as receitas do avião dão o item novo, não o ovo", () => {
  const dados = fs.readdirSync(path.join(BP, "recipes")).filter((f) => f.startsWith("aviao"))
    .map((f) => json(path.join(BP, "recipes", f))["minecraft:recipe_shaped"].result.item);
  assert.deepEqual(dados.sort(), ["aviao:plane_oak"]);
});

test("o script não segura o avião na água à força (teleporte zerava a velocidade a cada tick)", () => {
  const main = fs.readFileSync(path.join(BP, "scripts/main.js"), "utf8");
  assert.ok(!main.includes(".teleport("), "a flutuação é do minecraft:buoyant");
  assert.ok(!/applyKnockback\(\{\s*x:\s*0,\s*z:\s*0\s*\}/.test(main), "nada de zerar a velocidade horizontal");
});

test("13 mostradores: itens de tela 128x128, um por nível do tanque", () => {
  const tex = json(path.join(RP, "textures/item_texture.json")).texture_data;
  for (let i = 0; i < 13; i++) {
    const it = json(path.join(BP, "items", `mostrador_${i}.json`))["minecraft:item"];
    assert.equal(it.description.identifier, `aviao:mostrador_${i}`);
    assert.equal(it.description.menu_category.category, "none");
    assert.equal(it.components["minecraft:max_stack_size"], 1);
    const icon = it.components["minecraft:icon"];
    assert.deepEqual(pngSize(path.join(RP, `${tex[icon].textures}.png`)), [128, 128], icon);
  }
});
