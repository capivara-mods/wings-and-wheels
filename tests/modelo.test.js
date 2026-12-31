import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { BP, RP, json, PLANES } from "./helpers.js";
import { COR_DE_FABRICA, CORANTES } from "../Aviaobe/scripts/lib/cores.js";

const VEICULOS = ["aviao", "girocoptero", "buggy", "lancha", "balao"];
const geo = (n) => json(path.join(RP, `models/entity/${n}.json`))["minecraft:geometry"][0];
const ossos = (n) => Object.fromEntries(geo(n).bones.map((b) => [b.name, b]));
const cliente = (id) => json(path.join(RP, `entity/${id}.json`))["minecraft:client_entity"].description;
const controlador = (n) => json(path.join(RP, `render_controllers/${n}.json`)).render_controllers;
const pngSize = (p) => { const b = fs.readFileSync(p); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
const ANIMS = json(path.join(RP, "animations/veiculos.animation.json")).animations;
const IDS = { ...Object.fromEntries(Object.values(PLANES).map((id) => [id, "aviao"])), girocoptero: "girocoptero", buggy: "buggy", lancha: "lancha", balao: "balao" };

for (const n of VEICULOS) {
  test(`${n}: 17 pinturas do tamanho declarado, UV dentro da textura e ossos com pai`, () => {
    const g = geo(n), o = ossos(n), { texture_width: w, texture_height: h } = g.description;
    assert.equal(g.description.identifier, `geometry.aviao_${n}`);
    const pasta = path.join(RP, "textures/entity", n), pngs = fs.readdirSync(pasta);
    assert.equal(pngs.length, 17);
    for (const f of pngs) assert.deepEqual(pngSize(path.join(pasta, f)), [w, h], f);
    assert.equal(new Set(g.bones.map((b) => b.name)).size, g.bones.length, "nome de osso repetido");
    for (const b of g.bones) {
      if (b.parent) assert.ok(o[b.parent], `${b.name}: pai ${b.parent}`);
      for (const c of b.cubes ?? []) for (const { uv, uv_size } of Object.values(c.uv)) {
        for (const [ini, tam, max] of [[uv[0], uv_size[0], w], [uv[1], uv_size[1], h]]) assert.ok(Math.min(ini, ini + tam) >= 0 && Math.max(ini, ini + tam) <= max, b.name);
      }
    }
  });
}

for (const [id, n] of Object.entries(IDS)) {
  test(`${id}: a cor escolhe a textura, e tudo que o cliente cita existe`, () => {
    const d = cliente(id), rcs = controlador(n), o = ossos(n);
    assert.equal(d.identifier, `aviao:${id}`);
    assert.equal(d.geometry.default, `geometry.aviao_${n}`);
    for (const t of Object.values(d.textures)) assert.ok(fs.existsSync(path.join(RP, `${t}.png`)), t);
    for (const rc of Object.values(rcs)) {
      assert.deepEqual(rc.textures, ["Array.cores[q.property('aviao:cor')]"]);
      const nomes = rc.arrays.textures["Array.cores"].map((t) => t.replace("Texture.", ""));
      assert.equal(nomes[0], "padrao");
      // mesma ordem do script: um corante novo no meio trocaria todas as cores
      assert.deepEqual(nomes.slice(1).map((c) => `minecraft:${c === "silver" ? "light_gray" : c}_dye`), CORANTES);
      for (const c of nomes) assert.ok(d.textures[c], c);
      for (const m of rc.materials) for (const [osso, mat] of Object.entries(m)) {
        assert.ok(osso === "*" || o[osso], osso);
        assert.ok(d.materials[mat.replace("Material.", "")], mat);
      }
      for (const p of rc.part_visibility) for (const osso of Object.keys(p)) assert.ok(osso === "*" || o[osso], osso);
    }
    for (const r of d.render_controllers) assert.ok(rcs[typeof r === "string" ? r : Object.keys(r)[0]], JSON.stringify(r));
    const locais = new Set(geo(n).bones.flatMap((b) => Object.keys(b.locators ?? {})));
    for (const [apelido, a] of Object.entries(d.animations)) {
      assert.ok(ANIMS[a], a);
      assert.ok(d.scripts.animate.some((x) => x === apelido || x[apelido]), `${apelido} não toca`);
      for (const osso of Object.keys(ANIMS[a].bones)) assert.ok(o[osso], `${a}: ${osso}`);
      for (const e of Object.values(ANIMS[a].particle_effects ?? {}).flat()) {
        assert.ok(locais.has(e.locator), e.locator);
        const ef = d.particle_effects[e.effect];
        const arq = json(path.join(RP, "particles", `${ef.replace("aviao:", "")}.json`)).particle_effect.description;
        assert.equal(arq.identifier, ef);
        assert.ok(fs.existsSync(path.join(RP, `${arq.basic_render_parameters.texture}.png`)), ef);
      }
    }
    const cor = json(path.join(BP, `entities/${id}.json`))["minecraft:entity"].description.properties["aviao:cor"];
    assert.deepEqual(cor, { type: "int", range: [0, 16], default: COR_DE_FABRICA[`aviao:${id}`] ?? 0, client_sync: true });
  });
}

test("partes: baú, trem, chama e discos aparecem pelas propriedades, com tudo que está preso neles", () => {
  const vis = (n) => Object.assign({}, ...controlador(n)[`controller.render.aviao_${n}`].part_visibility);
  for (const n of VEICULOS) assert.equal(vis(n).bau, "q.property('aviao:bau')", n);
  for (const n of ["aviao", "girocoptero"]) {
    assert.equal(vis(n).rodas, "q.property('aviao:trem') == 'rodas'");
    assert.equal(vis(n).flutuadores, "q.property('aviao:trem') == 'flutuadores'");
  }
  for (const r of ["roda_e", "roda_d"]) assert.equal(vis("aviao")[r], vis("aviao").rodas, "esconder o pai não esconde o filho");
  assert.equal(vis("balao").chama, "q.property('aviao:queimando')");
});

// a parte do cubo onde o ponto cai, desfazendo o giro como o jogo faz (x e z com sinal trocado)
const dentro = (c, p) => {
  let q = p;
  if (c.rotation) {
    const [a, b, g] = [-c.rotation[0], c.rotation[1], -c.rotation[2]].map((v) => (-v * Math.PI) / 180);
    let [x, y, z] = p.map((v, i) => v - c.pivot[i]);
    [x, y] = [x * Math.cos(g) - y * Math.sin(g), x * Math.sin(g) + y * Math.cos(g)];
    [x, z] = [x * Math.cos(b) + z * Math.sin(b), -x * Math.sin(b) + z * Math.cos(b)];
    [y, z] = [y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)];
    q = [x, y, z].map((v, i) => v + c.pivot[i]);
  }
  return q.every((v, i) => v >= c.origin[i] && v <= c.origin[i] + c.size[i]);
};

// esconder peças pela câmera (q.distance_from_camera) não funcionou no jogo: a visão fica livre pela forma do avião
test("nada do avião fica na frente dos olhos do piloto, fora a hélice girando", () => {
  const olho = [0, 31.7, 4];   // medido numa foto do jogo (2026-12-29)
  assert.deepEqual(ossos("aviao").root.pivot, olho, "inclina em volta dos olhos: a cabine não vem para a frente da câmera");
  const cubos = geo("aviao").bones.filter((b) => !["helice", "bau", "flutuadores"].includes(b.name)).flatMap((b) => (b.cubes ?? []).map((c) => [b.name, c]));
  for (let lado = -25; lado <= 25; lado += 5) for (let cima = -5; cima <= 25; cima += 5) for (let d = 2; d < 70; d += 0.5) {
    const [l, a] = [lado, cima].map((g) => (g * Math.PI) / 180);
    const p = [olho[0] + d * Math.sin(l) * Math.cos(a), olho[1] + d * Math.sin(a), olho[2] - d * Math.cos(l) * Math.cos(a)];
    for (const [n, c] of cubos) assert.ok(!dentro(c, p), `${n} tapa a visão a ${lado} graus para o lado e ${cima} para cima`);
  }
  const vis = JSON.stringify(controlador("aviao"));
  assert.ok(!vis.includes("distance_from_camera"));
});

test("espuma da lancha é recortada, branca ou nada: translúcida, apagava a água atrás dela", () => {
  const usa = controlador("lancha")["controller.render.aviao_lancha"].materials;
  assert.ok(!usa.some((m) => "espuma" in m), "usa o material normal");
});

test("as luzes só piscam à noite: animação parada e lâmpada acesa escondida de dia", () => {
  const noite = "(q.time_of_day < 0.25 || q.time_of_day > 0.75)";
  for (const [id, n] of Object.entries(IDS)) {
    const animate = json(path.join(RP, `entity/${id}.json`))["minecraft:client_entity"].description.scripts.animate;
    const luzes = animate.filter((a) => typeof a === "object" ? Object.keys(a)[0].startsWith("pisca_") : a.startsWith("pisca_"));
    assert.ok(luzes.length > 0 && luzes.every((a) => Object.values(a)[0] === noite), id);
    const vis = Object.assign({}, ...controlador(n)[`controller.render.aviao_${n}`].part_visibility);
    for (const b of Object.keys(ossos(n)).filter((b) => b.startsWith("acesa_"))) assert.ok(vis[b]?.startsWith(noite), `${n} ${b}`);
  }
});

test("balão: o tecido é desenhado uma vez só, apagado ou aceso pela chama", () => {
  const [normal, aceso] = Object.values(controlador("balao"));
  assert.ok(normal.part_visibility.some((p) => p.envelope === "!q.property('aviao:queimando')"));
  assert.deepEqual(aceso.part_visibility, [{ "*": false }, { envelope: true }]);
  assert.equal(aceso.ignore_lighting, true);
});

test("toda luz que pisca tem lâmpada apagada, lâmpada acesa e clarão no mesmo instante", () => {
  for (const n of VEICULOS) {
    const luzes = Object.keys(ossos(n)).filter((b) => b.startsWith("pisca_"));
    assert.ok(luzes.length >= 2, n);
    for (const l of luzes) {
      const a = Object.entries(ANIMS).find(([k, v]) => k.startsWith(`animation.aviao.${n}.pisca`) && v.bones[`acesa_${l}`])?.[1];
      assert.ok(a, `${n} ${l}`);
      const acende = Object.entries(a.bones[`acesa_${l}`].scale).filter(([, k]) => k.post?.[0] === 1).map(([t]) => t);
      const clarao = Object.entries(a.particle_effects).filter(([, e]) => e.some((x) => x.locator === l)).map(([t]) => t);
      assert.deepEqual(clarao, acende, `${n} ${l}`);
    }
  }
});

test("rodas giram no próprio eixo e na distância andada; a hélice do avião também, no chão", () => {
  for (const [n, rodas] of [["aviao", ["roda_e", "roda_d"]], ["buggy", ["roda_fe", "roda_fd", "roda_te", "roda_td"]]]) {
    const a = Object.entries(ANIMS).filter(([k]) => k.startsWith(`animation.aviao.${n}.`)).map(([, v]) => v);
    for (const r of rodas) assert.ok(a.some((v) => /modified_distance_moved/.test(String(v.bones[r]?.rotation?.[0]))), `${n} ${r}`);
  }
  assert.match(String(ANIMS["animation.aviao.aviao.chao"].bones.helice.rotation[2]), /modified_distance_moved/);
});

test("ícones 64x64 dos cinco veículos, feitos do próprio modelo", () => {
  for (const n of VEICULOS) assert.deepEqual(pngSize(path.join(RP, `textures/items/${n}.png`)), [64, 64], n);
});

test("Wings & Wheels 1.0.0: pack próprio (IDs novos), BP ligado ao RP, direitos reservados", () => {
  const bp = json(path.join(BP, "manifest.json")), rp = json(path.join(RP, "manifest.json"));
  const antigos = ["578c0908-c1ce-4ec9-b03f-600304a7c812", "31af4fd6-33bc-4a0e-b2e7-dab05fbf4909",
    "1e6d2da4-d6ae-4fe0-b41f-3a5b86ebc9aa", "3cb76507-5cef-47d9-adc4-62f9ca1d3e1d", "1bae67fd-b00b-4f4b-978a-b2aa619ac000"];
  for (const j of [bp, rp]) {
    assert.deepEqual(j.header.version, [1, 2, 1]);
    for (const m of j.modules) assert.deepEqual(m.version, [1, 2, 1]);
    for (const u of [j.header.uuid, ...j.modules.map((m) => m.uuid)]) assert.ok(!antigos.includes(u), u);
    assert.equal(j.header.name, "pack.name");
    assert.equal(j.metadata.license, "All Rights Reserved");
  }
  assert.ok(bp.dependencies.some((d) => d.uuid === rp.header.uuid), "BP puxa o RP junto");
  for (const l of ["pt_BR", "en_US"]) {
    for (const p of [BP, RP]) assert.match(fs.readFileSync(path.join(p, `texts/${l}.lang`), "utf8"), /^pack\.name=Wings & Wheels$/m);
  }
});
