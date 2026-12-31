import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { BP, RP, json } from "./helpers.js";

const ent = (n) => json(path.join(BP, "entities", `${n}.json`));
const lang = (f) => fs.readFileSync(path.join(RP, "texts", f), "utf8");

for (const [nome, lugares] of [["girocoptero", 4], ["buggy", 2], ["lancha", 2], ["balao", 6]]) {
  test(`${nome}: entidade de veículo com ${lugares} lugares, piloto no assento 0`, () => {
    const d = ent(nome);
    assert.equal(d.format_version, "1.26.0");
    const e = d["minecraft:entity"];
    assert.equal(e.description.identifier, `aviao:${nome}`);
    assert.equal(e.description.is_spawnable, false, "sem ovo: coloca-se pelo item");
    const c = e.components;
    assert.ok(c["minecraft:type_family"].family.includes("aviao_veiculo"));
    const r = c["minecraft:rideable"];
    assert.equal(r.seat_count, lugares);
    assert.equal(r.controlling_seat, 0);
    assert.equal(r.seats.length, lugares);
    assert.deepEqual([r.seats[0].min_rider_count, r.seats[0].max_rider_count], [0, lugares], "o 1º a montar pilota");
    assert.equal(c["minecraft:inventory"].inventory_size, 27);
    assert.ok(c["minecraft:buoyant"], "boia");
    assert.equal(e.description.properties["aviao:bau"].client_sync, true);
    const quebra = c["minecraft:damage_sensor"].triggers.find((t) => t.on_damage?.event === "aviao:quebrar");
    assert.ok(quebra, "bater sem ninguém montado quebra (o script solta o item)");
    assert.ok(e.events["aviao:quebrar"]);
    assert.equal(e.component_groups["aviao:quebrar"]["minecraft:transformation"].drop_inventory, true);
  });

  test(`${nome}: item com barra de combustível, receita com unlock e nome nos dois idiomas`, () => {
    const it = json(path.join(BP, "items", `${nome}.json`))["minecraft:item"];
    assert.equal(it.description.identifier, `aviao:${nome}`);
    assert.equal(it.components["minecraft:durability"].max_durability, 1201);
    assert.deepEqual(it.components["aviao:colocar"], {});
    assert.ok(json(path.join(RP, "textures/item_texture.json")).texture_data[it.components["minecraft:icon"]]);
    const rec = json(path.join(BP, "recipes", `${nome}.json`))["minecraft:recipe_shaped"];
    assert.equal(rec.result.item, `aviao:${nome}`);
    assert.ok(rec.unlock?.length);
    for (const l of ["pt_BR.lang", "en_US.lang"]) assert.match(lang(l), new RegExp(`^aviao\\.item\\.${nome}=.+$`, "m"), l);
  });
}

test("receitas do quadro 8: girocóptero e buggy com as peças", () => {
  const g = json(path.join(BP, "recipes/girocoptero.json"))["minecraft:recipe_shaped"];
  assert.deepEqual(g.pattern, ["HOH", "VPV", "BMB"]);
  assert.deepEqual(Object.fromEntries(Object.entries(g.key).map(([k, v]) => [k, v.item])),
    { H: "aviao:chapa", O: "aviao:rotor", V: "aviao:vidro_reforcado", P: "aviao:painel", B: "aviao:banco", M: "aviao:motor" });
  const b = json(path.join(BP, "recipes/buggy.json"))["minecraft:recipe_shaped"];
  assert.deepEqual(b.pattern, ["RGR", "BCA", "RMR"]);
  assert.equal(b.key.C.item, "aviao:chassi");
});

test("girocóptero: o script move tudo; espaço não desmonta; 4 bancos em 2 fileiras", () => {
  const e = ent("girocoptero")["minecraft:entity"];
  // espaço desmontava: precisa ser montaria com pulo próprio (força 0), como o avião
  for (const k of ["minecraft:input_ground_controlled", "minecraft:can_power_jump", "minecraft:is_tamed", "minecraft:behavior.player_ride_tamed"]) {
    assert.ok(e.components[k], k);
  }
  assert.deepEqual(e.components["minecraft:horse.jump_strength"], { value: { range_min: 0, range_max: 0 } });
  assert.equal(e.components["minecraft:movement"].value, 0, "o jogo não anda com ele: quem move é o script");
  assert.equal(e.components["minecraft:knockback_resistance"], undefined, "o script move com applyKnockback (como o avião)");
  assert.equal(e.components["minecraft:underwater_movement"]?.value, 0);
  for (const p of ["aviao:trem", "aviao:agua"]) assert.ok(e.description.properties[p], p);
  const zs = new Set(e.components["minecraft:rideable"].seats.map((s) => s.position[2]));
  assert.equal(zs.size, 2, "duas fileiras");
});

test("buggy: anda como o rover, velocidade fixa, sobe 1 bloco", () => {
  const c = ent("buggy")["minecraft:entity"].components;
  assert.ok(c["minecraft:input_ground_controlled"]);
  assert.ok(c["minecraft:movement.basic"]);
  assert.equal(c["minecraft:movement"].value, 0.29, "um pouco mais devagar (pedido do usuário, 2026-11-30)");
  assert.ok(c["minecraft:variable_max_auto_step"].controlled_value >= 1);
  const a = json(path.join(RP, "animations/veiculos.animation.json")).animations["animation.aviao.buggy.rodas"];
  for (const r of ["roda_fe", "roda_fd", "roda_te", "roda_td"]) assert.match(String(a.bones[r].rotation[0]), /modified_distance_moved/);
});

test("só golpe de jogador quebra (queda, lava ou mob não): o girocóptero vazio caindo quebrava", () => {
  for (const n of ["girocoptero", "buggy"]) {
    const t = ent(n)["minecraft:entity"].components["minecraft:damage_sensor"].triggers
      .find((x) => x.on_damage?.event === "aviao:quebrar");
    const f = JSON.stringify(t.on_damage.filters);
    assert.ok(f.includes('"rider_count"'), n);
    assert.ok(f.includes('"is_family"') && f.includes('"subject":"other"') && f.includes('"player"'), n);
  }
});

const geoV = (n) => json(path.join(RP, `models/entity/${n}.json`))["minecraft:geometry"][0];
const extensao = (cubos, eixo) => Math.max(...cubos.map((c) => c.origin[eixo] + c.size[eixo])) - Math.min(...cubos.map((c) => c.origin[eixo]));

test("girocóptero do tamanho de um helicóptero: rotor ≥ 8 blocos, corpo ≥ 5 de comprido e cabine fechada", () => {
  const o = Object.fromEntries(geoV("girocoptero").bones.map((b) => [b.name, b]));
  // pás giradas: do eixo até a ponta mais longe
  const pa = Math.max(...o.rotor.cubes.map((c) => Math.hypot(...[0, 2].map((i) => Math.max(Math.abs(c.origin[i]), Math.abs(c.origin[i] + c.size[i]))))));
  assert.ok(pa >= 64, `rotor ≥ 8 blocos (raio ${pa} px)`);
  assert.ok(extensao(geoV("girocoptero").bones.flatMap((b) => b.cubes ?? []), 2) >= 80, "corpo + cauda ≥ 5 blocos");
  assert.ok(extensao(o.bone.cubes, 0) >= 24, "cabine com 1,5 bloco de largura");
  const c = ent("girocoptero")["minecraft:entity"].components["minecraft:collision_box"];
  assert.ok(c.width >= 2 && c.height >= 1.8, JSON.stringify(c));
});

test("buggy caprichado: rodas de trás maiores, motor à mostra e santo-antônio", () => {
  const o = Object.fromEntries(geoV("buggy").bones.map((b) => [b.name, b]));
  assert.ok(o.bone.cubes.length >= 40, `só ${o.bone.cubes.length} cubos`);
  const alt = (n) => extensao(o[n].cubes, 1);
  assert.ok(alt("roda_te") > alt("roda_fe"), "traseira maior");
  assert.ok(Math.max(...o.bone.cubes.map((c) => c.origin[1] + c.size[1])) >= 28, "santo-antônio alto (topo ≥ 28 px)");
});

test("buggy v2: maior (≥ 3,4 blocos) e mais elaborado (≥ 70 cubos), rodas de trás ≥ 12 px", () => {
  const o = Object.fromEntries(geoV("buggy").bones.map((b) => [b.name, b]));
  const tudo = geoV("buggy").bones.flatMap((b) => b.cubes ?? []);
  assert.ok(extensao(tudo, 2) >= 54, `comprimento ${extensao(tudo, 2)} px`);
  assert.ok(extensao(tudo, 0) >= 28, `largura ${extensao(tudo, 0)} px`);
  assert.ok(o.bone.cubes.length >= 70, `só ${o.bone.cubes.length} cubos`);
  assert.ok(extensao(o.roda_te.cubes, 1) >= 12);
  const c = ent("buggy")["minecraft:entity"].components["minecraft:collision_box"];
  assert.ok(c.width >= 1.6, JSON.stringify(c));
});

test("Motor Turbo: item, receita com netherita e propriedade aviao:turbo nos aviões", () => {
  const rec = json(path.join(BP, "recipes/motor_turbo.json"))["minecraft:recipe_shaped"];
  assert.equal(rec.result.item, "aviao:motor_turbo");
  assert.ok(Object.values(rec.key).some((k) => k.item === "minecraft:netherite_ingot"));
  assert.ok(rec.unlock?.length);
  const p = json(path.join(BP, "entities/plane_oak.json"))["minecraft:entity"].description.properties;
  assert.deepEqual(p["aviao:turbo"], { type: "bool", default: false });
});

test("lancha: movida pelo script, com turbo, pose (planeio e curva) e receita com qualquer barco", () => {
  const e = ent("lancha")["minecraft:entity"];
  const c = e.components;
  for (const k of ["minecraft:input_ground_controlled", "minecraft:can_power_jump", "minecraft:is_tamed"]) assert.ok(c[k], k);
  assert.equal(c["minecraft:movement"].value, 0);
  assert.equal(c["minecraft:knockback_resistance"], undefined);
  const p = e.description.properties;
  assert.deepEqual(p["aviao:turbo"], { type: "bool", default: false });
  for (const k of ["aviao:agua", "aviao:planeio", "aviao:curva"]) assert.equal(p[k]?.client_sync, true, k);
  const rec = json(path.join(BP, "recipes/lancha.json"))["minecraft:recipe_shaped"];
  assert.deepEqual(rec.pattern, [" V ", "PQB", "EME"]);
  assert.deepEqual(rec.key.Q, { tag: "minecraft:boat" });
  const anims = json(path.join(RP, "entity/lancha.json"))["minecraft:client_entity"].description.animations;
  assert.ok(anims.helice && anims.pose);
});

test("lancha: o item mira na água (liquid_clipped), como o barco do jogo; os outros veículos não", () => {
  assert.equal(json(path.join(BP, "items/lancha.json"))["minecraft:item"].components["minecraft:liquid_clipped"], true);
  for (const n of ["buggy", "girocoptero", "balao"]) {
    assert.equal(json(path.join(BP, `items/${n}.json`))["minecraft:item"].components["minecraft:liquid_clipped"], undefined, n);
  }
});
