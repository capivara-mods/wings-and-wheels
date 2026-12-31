import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { BP, RP, json } from "./helpers.js";
import { DIRECOES, outraMetade, ladoAberto } from "../Aviaobe/scripts/lib/hangar.js";

const bloco = () => json(path.join(BP, "blocks/hangar.json"))["minecraft:block"];
const geo = (m) => json(path.join(RP, `models/blocks/hangar_${m}.json`))["minecraft:geometry"][0];

test("bloco: mesa de trabalho própria (etiqueta hangar_montagem), metade e direção", () => {
  const b = bloco();
  assert.equal(b.description.identifier, "aviao:hangar");
  assert.deepEqual(b.description.states["aviao:metade"], [0, 1]);
  const t = b.description.traits["minecraft:placement_direction"];
  assert.deepEqual(t.enabled_states, ["minecraft:cardinal_direction"]);
  assert.equal(t.y_rotation_offset, 180, "a frente vira para quem coloca");
  const c = b.components;
  assert.deepEqual(c["minecraft:crafting_table"].crafting_tags, ["hangar_montagem"]);
  assert.ok(c["minecraft:crafting_table"].table_name);
  assert.deepEqual(c["minecraft:collision_box"], { origin: [-8, 0, -8], size: [16, 15, 16] });
  assert.deepEqual(c["minecraft:selection_box"], { origin: [-8, 0, -8], size: [16, 15, 16] });
  assert.equal(c["minecraft:movable"].movement_type, "immovable", "pistão não separa as metades");
  assert.equal(c["minecraft:loot"], "loot_tables/vazio.json", "quem devolve o item é o script (1 por Hangar)");
  assert.deepEqual(json(path.join(BP, "loot_tables/vazio.json")), { pools: [] });
});

test("bloco: cada metade com o seu modelo, girado nas 4 direções", () => {
  const p = bloco().permutations;
  const geoDe = (m) => p.find((x) => x.condition === `q.block_state('aviao:metade') == ${m}`)?.components["minecraft:geometry"];
  assert.equal(geoDe(0), "geometry.aviao_hangar_a");
  assert.equal(geoDe(1), "geometry.aviao_hangar_b");
  for (const d of DIRECOES) {
    const r = p.find((x) => x.condition === `q.block_state('minecraft:cardinal_direction') == '${d}'`);
    assert.ok(r?.components["minecraft:transformation"]?.rotation, d);
  }
});

test("modelo: cada metade cabe no limite do Bedrock (30 px) e usa as texturas declaradas", () => {
  const mi = bloco().components["minecraft:material_instances"];
  const terreno = json(path.join(RP, "textures/terrain_texture.json")).texture_data;
  assert.ok(terreno[mi["*"].texture], "atlas do Hangar no terrain_texture");
  assert.ok(fs.existsSync(path.join(RP, `${terreno[mi["*"].texture].textures}.png`)));
  for (const m of ["a", "b"]) {
    const g = geo(m);
    assert.equal(g.description.identifier, `geometry.aviao_hangar_${m}`);
    let n = 0;
    for (const osso of g.bones) for (const c of osso.cubes ?? []) {
      n++;
      const [x, y, z] = c.origin, [w, h, d] = c.size;
      assert.ok(x >= -15 && x + w <= 15 && z >= -15 && z + d <= 15 && y >= 0 && y + h <= 30, `${m}: ${JSON.stringify(c)}`);
      if (c.rotation) assert.ok(c.rotation.every((a) => a % 22.5 === 0), "bloco só gira de 22,5 em 22,5");
      for (const f of Object.values(c.uv)) if (f.material_instance) assert.ok(mi[f.material_instance], f.material_instance);
    }
    assert.ok(n > 10, `${m}: ${n} cubos`);
  }
});

test("item: coloca o bloco, com ícone próprio e nome nos dois idiomas", () => {
  const it = json(path.join(BP, "items/hangar.json"))["minecraft:item"];
  assert.equal(it.description.identifier, "aviao:hangar");
  assert.deepEqual(it.components["minecraft:block_placer"], { block: "aviao:hangar", replace_block_item: true });
  assert.ok(json(path.join(RP, "textures/item_texture.json")).texture_data[it.components["minecraft:icon"]]);
  for (const l of ["pt_BR.lang", "en_US.lang"]) {
    const t = fs.readFileSync(path.join(RP, "texts", l), "utf8");
    assert.match(t, /^tile\.aviao:hangar\.name=.+$/m, l);
    assert.match(t, /^aviao\.item\.hangar=.+$/m, l);
  }
});

test("a metade aberta fica à esquerda de quem coloca (a mesa à direita), nas 4 direções", () => {
  const p = { x: 10, y: 64, z: -5 };
  // virado para o norte, quem coloca olha para o sul: a esquerda dele é o leste (+x)
  assert.deepEqual(ladoAberto("north"), { x: 1, z: 0 });
  assert.deepEqual(ladoAberto("south"), { x: -1, z: 0 });
  assert.deepEqual(ladoAberto("west"), { x: 0, z: -1 });
  assert.deepEqual(ladoAberto("east"), { x: 0, z: 1 });
  for (const d of DIRECOES) {
    const b = outraMetade(p, 0, d);
    assert.deepEqual(outraMetade(b, 1, d), p, `${d}: ida e volta`);
  }
});

test("explosão não destrói o hangar (sem loot, o item só volta quebrando com a mão)", () => {
  assert.equal(bloco().components["minecraft:destructible_by_explosion"], false);
});
