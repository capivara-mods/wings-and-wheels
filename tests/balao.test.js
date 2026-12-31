import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { BP, RP, json } from "./helpers.js";
import { BALAO, passoBalao, vyBalao, gastoBalao } from "../Aviaobe/scripts/lib/balao.js";
import { GIRO } from "../Aviaobe/scripts/lib/giro.js";

const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} != ${b}`);
const andar = (n, args) => { let v = 0; for (let i = 0; i < n; i++) v = passoBalao({ v, ...args }); return v; };

test("mais rápido que andar (4,3 b/s), mais lento que o girocóptero", () => {
  assert.ok(BALAO.VMAX * 20 > 4.3 * 1.3);
  assert.ok(BALAO.VMAX < GIRO.VMAX);
  near(BALAO.VMAX * 20, 7);
});

test("W pega o vento aos poucos (uns 4 s) e soltar desliza; S freia, sem ré", () => {
  near(andar(400, { f: 1, noAr: true, naAgua: false, temCombustivel: true }), BALAO.VMAX, 1e-3);
  assert.ok(andar(40, { f: 1, noAr: true, naAgua: false, temCombustivel: true }) < BALAO.VMAX * 0.6, "não chega de uma vez");
  const solto = passoBalao({ v: BALAO.VMAX, f: 0, noAr: true, naAgua: false, temCombustivel: true });
  assert.ok(solto < BALAO.VMAX && solto > BALAO.VMAX * 0.95, "desliza");
  assert.ok(passoBalao({ v: 0.3, f: -1, noAr: true, naAgua: false, temCombustivel: true }) < solto);
  assert.equal(andar(200, { f: -1, noAr: true, naAgua: false, temCombustivel: true }), 0, "sem ré");
});

test("no chão não anda; na água arrasta devagar; sem combustível, meia força", () => {
  assert.equal(andar(200, { f: 1, noAr: false, naAgua: false, temCombustivel: true }), 0);
  near(andar(400, { f: 1, noAr: false, naAgua: true, temCombustivel: true }), BALAO.VMAX_AGUA, 1e-3);
  near(andar(400, { f: 1, noAr: true, naAgua: false, temCombustivel: false }), BALAO.VMAX / 2, 1e-3);
});

test("altura igual ao girocóptero: espaço sobe, solto desce devagar", () => {
  assert.equal(vyBalao({ espaco: true, noAr: true, temCombustivel: true }), BALAO.SOBE);
  assert.equal(vyBalao({ espaco: true, noAr: false, temCombustivel: true }), BALAO.SOBE, "decola do chão e da água");
  assert.equal(vyBalao({ espaco: false, noAr: true, temCombustivel: true }), -BALAO.DESCE);
  assert.equal(vyBalao({ espaco: true, noAr: true, temCombustivel: false }), -BALAO.DESCE, "sem combustível não sobe");
  assert.equal(vyBalao({ espaco: false, noAr: false, temCombustivel: true }), null, "pousado: física normal");
  near(BALAO.SOBE * 20, 2);
});

test("combustível: gasta subindo, pouco no ar, nada pousado", () => {
  assert.equal(gastoBalao({ espaco: true, noAr: true }), 1);
  assert.equal(gastoBalao({ espaco: true, noAr: false }), 1);
  assert.equal(gastoBalao({ espaco: false, noAr: true }), 0.25);
  assert.equal(gastoBalao({ espaco: false, noAr: false }), 0);
});

test("entidade: 6 lugares dentro da caixa do cesto, queimador sincronizado com o cliente", () => {
  const e = json(path.join(BP, "entities/balao.json"))["minecraft:entity"];
  const c = e.components;
  const meia = c["minecraft:collision_box"].width / 2;
  for (const s of c["minecraft:rideable"].seats) {
    assert.ok(Math.abs(s.position[0]) < meia && Math.abs(s.position[2]) < meia, JSON.stringify(s.position));
  }
  assert.equal(c["minecraft:movement"].value, 0, "quem move é o script");
  assert.ok(c["minecraft:can_power_jump"], "espaço não desmonta");
  assert.equal(e.description.properties["aviao:queimando"].client_sync, true);
  const rc = json(path.join(RP, "render_controllers/balao.json")).render_controllers["controller.render.aviao_balao"];
  assert.ok(JSON.stringify(rc.part_visibility).includes("q.property('aviao:queimando')"), "chama só com o queimador ligado");
  const geo = json(path.join(RP, "models/entity/balao.json"))["minecraft:geometry"][0];
  assert.ok(geo.description.visible_bounds_height >= 15, "não some da tela olhando para o envelope");
  assert.ok(geo.bones.some((b) => b.cubes?.some((q) => q.rotation)), "placas giradas do envelope");
});
