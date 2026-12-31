import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { BP, RP, ROOT, json, PLANES } from "./helpers.js";

const load = (f) => json(path.join(BP, "entities", f));
const normalizado = (f) => { // a cor de fábrica é a única diferença entre eles
  const d = load(f);
  delete d["minecraft:entity"].description.properties["aviao:cor"].default;
  return JSON.stringify(d).replaceAll(`aviao:${PLANES[f]}`, "aviao:{{id}}");
};

test("as 8 entidades do avião são iguais fora o id e a cor de fábrica, todas com o prefixo do addon", () => {
  const files = Object.keys(PLANES);
  const base = normalizado(files[0]);
  for (const f of files) {
    assert.equal(normalizado(f), base, f);
    assert.equal(load(f)["minecraft:entity"].description.identifier, `aviao:${PLANES[f]}`);
  }
  assert.equal(fs.readdirSync(path.join(BP, "entities")).filter((f) => f.startsWith("plane")).length, 8);
});

test("propriedades: baú, trem, decolagem, água, turbo e voando (pose do cliente)", () => {
  for (const f of Object.keys(PLANES)) {
    const p = load(f)["minecraft:entity"].description.properties;
    assert.deepEqual(p["aviao:bau"], { type: "bool", default: false, client_sync: true });
    assert.deepEqual(p["aviao:trem"], { type: "enum", values: ["rodas", "flutuadores"], default: "rodas", client_sync: true });
    assert.deepEqual(p["aviao:voando"], { type: "bool", default: false, client_sync: true });
    assert.deepEqual(p["aviao:agua"], { type: "bool", default: false, client_sync: true });
    for (const k of ["aviao:decola", "aviao:decolando", "aviao:turbo"]) assert.deepEqual(p[k], { type: "bool", default: false }, k);
  }
});

test("montaria: piloto no assento 0, carona atrás, 27 de baú, tela abre agachado", () => {
  for (const f of Object.keys(PLANES)) {
    const c = load(f)["minecraft:entity"].components;
    const r = load(f)["minecraft:entity"].component_groups["aviao:montar"]["minecraft:rideable"];
    assert.equal(r.controlling_seat, 0);
    const [piloto, carona] = r.seats;
    assert.deepEqual([piloto.min_rider_count, piloto.max_rider_count], [0, 2]);
    assert.deepEqual([carona.min_rider_count, carona.max_rider_count], [1, 2]);
    assert.equal(c["minecraft:inventory"].inventory_size, 27);
    for (const k of ["minecraft:movement.basic", "minecraft:jump.static", "minecraft:input_ground_controlled",
      "minecraft:is_tamed", "minecraft:behavior.player_ride_tamed", "minecraft:can_power_jump"]) assert.ok(c[k], `${f} ${k}`);
    assert.equal(c["minecraft:knockback_resistance"], undefined, "o empuxo é por knockback");
    assert.ok(c["minecraft:type_family"].family.includes("plane") && c["minecraft:type_family"].family.includes("aviao_veiculo"));
  }
});

test("montaria sempre existe: dois grupos que se revezam (só jogador / puxa mob), nunca um rideable solto que suma", () => {
  for (const f of Object.keys(PLANES)) {
    const e = load(f)["minecraft:entity"];
    // tirar um grupo tira os componentes dele, mesmo que a base tenha o mesmo: por isso nada de rideable na base
    assert.equal(e.components["minecraft:rideable"], undefined, f);
    const montar = e.component_groups["aviao:montar"]["minecraft:rideable"];
    const puxar = e.component_groups["aviao:puxar"]["minecraft:rideable"];
    assert.deepEqual(montar.family_types, ["player"]);
    assert.equal(montar.pull_in_entities, false);
    assert.deepEqual(puxar.family_types, ["player", "mob"]);
    assert.equal(puxar.pull_in_entities, true);
    for (const r of [montar, puxar]) assert.equal(r.controlling_seat, 0);
    assert.deepEqual(e.events["minecraft:entity_spawned"], { add: { component_groups: ["aviao:montar"] } });
    assert.deepEqual(e.events["aviao:puxar_liga"],
      { sequence: [{ remove: { component_groups: ["aviao:montar"] } }, { add: { component_groups: ["aviao:puxar"] } }] });
    assert.deepEqual(e.events["aviao:puxar_desliga"],
      { sequence: [{ remove: { component_groups: ["aviao:puxar"] } }, { add: { component_groups: ["aviao:montar"] } }] });
  }
});

test("boia na água e só o soco de um jogador quebra (soltando o baú pelo script)", () => {
  for (const f of Object.keys(PLANES)) {
    const e = load(f)["minecraft:entity"];
    const c = e.components;
    assert.equal(c["minecraft:buoyant"].movement_type, "none");
    assert.equal(c["minecraft:underwater_movement"].value, 0);
    const t = c["minecraft:damage_sensor"].triggers;
    assert.equal(t.find((x) => x.on_damage?.event)?.on_damage.event, "aviao:quebrar");
    assert.deepEqual(t[t.length - 1], { cause: "all", deals_damage: "no" });
    assert.equal(e.component_groups["aviao:quebrar"]["minecraft:transformation"].drop_inventory, true);
  }
});

test("cliente: pose de chão e de voo pela propriedade aviao:voando, um modelo só", () => {
  for (const f of Object.keys(PLANES)) {
    const d = json(path.join(RP, "entity", f))["minecraft:client_entity"].description;
    assert.deepEqual(d.scripts.animate.slice(0, 2), [{ chao: "!q.property('aviao:voando')" }, { voo: "q.property('aviao:voando')" }]);
  }
});

test("agachar e clicar abre a tela: sem minecraft:interact, que engolia o clique (visto no jogo)", () => {
  const pasta = path.join(BP, "entities");
  for (const f of fs.readdirSync(pasta).filter((f) => f !== "bagagem.json")) {
    const e = JSON.parse(fs.readFileSync(path.join(pasta, f), "utf8"))["minecraft:entity"];
    const montarias = [e.components, ...Object.values(e.component_groups)].map((g) => g["minecraft:rideable"]).filter(Boolean);
    assert.ok(montarias.length > 0, f);
    for (const r of montarias) assert.equal(r.crouching_skip_interact, true, f);
    assert.equal(e.components["minecraft:interact"], undefined, f);
  }
});
