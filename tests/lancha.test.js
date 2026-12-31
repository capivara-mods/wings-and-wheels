import { test } from "node:test";
import assert from "node:assert/strict";
import {
  LANCHA, meioDe, vTeto, passoLancha, giroMax, girar, direcao, passoRumo,
  vyLancha, gastoPorSegundo, pose, rastro,
} from "../Aviaobe/scripts/lib/lancha.js";

const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} != ${b}`);
const BARCO_COMUM = 8; // blocos/s
// As marchas vêm de lib/voo.js (presetFor): meio, topo sem turbo e topo com o Motor Turbo.
const MEIO = 1.0, TOPO = 1.35, TURBO = 2.0;
const agua = (o) => passoLancha({ mult: MEIO, temCombustivel: true, meio: "agua", ...o });
const rodar = (ticks, o, v = 0) => { const vs = []; for (let i = 0; i < ticks; i++) { v = agua({ ...o, v }); vs.push(v); } return vs; };
const ticksAte = (vs, alvo) => vs.findIndex((x) => x >= alvo - 1e-9) + 1;

test("teto = base × marcha: 12 b/s a 1,0x, o dobro do barco a 1,35x, 24 b/s no turbo", () => {
  near(vTeto({ mult: MEIO, temCombustivel: true }) * 20, 12);
  near(vTeto({ mult: TOPO, temCombustivel: true }) * 20, 16.2);
  assert.ok(vTeto({ mult: TOPO, temCombustivel: true }) * 20 >= 2 * BARCO_COMUM, "sem turbo já é o dobro do barco comum");
  near(vTeto({ mult: TURBO, temCombustivel: true }) * 20, 24);
  near(vTeto({ mult: 0.5, temCombustivel: true }) * 20, 6);
  assert.equal(vTeto({ mult: TURBO, temCombustivel: false }), LANCHA.VMAX_SEM);
});

test("meio: água ganha de chão; fora dos dois está no ar", () => {
  assert.equal(meioDe({ naAgua: true, noChao: true }), "agua");
  assert.equal(meioDe({ naAgua: false, noChao: true }), "terra");
  assert.equal(meioDe({ naAgua: false, noChao: false }), "ar");
});

test("W acelera aos poucos até o teto de cada marcha (1,0x, 1,35x e 2,0x)", () => {
  const a = rodar(200, { f: 1, mult: MEIO });
  near(a[0], LANCHA.ACCEL);
  near(a.at(-1), 0.6);
  assert.equal(ticksAte(a, 0.6), 30, "1,5 s até 12 b/s");
  const b = rodar(200, { f: 1, mult: TOPO });
  near(b.at(-1), 0.81);
  assert.equal(ticksAte(b, 0.81), 41, "2 s até 16 b/s");
  const c = rodar(200, { f: 1, mult: TURBO });
  near(c.at(-1), 1.2);
  assert.equal(ticksAte(c, 1.2), 60, "3 s até 24 b/s");
  assert.ok(a.every((x) => x <= 0.6 + 1e-9) && b.every((x) => x <= 0.81 + 1e-9) && c.every((x) => x <= 1.2 + 1e-9));
});

test("solto perde embalo devagar e para de vez; S freia e dá ré curta", () => {
  near(agua({ v: 0.8, f: 0, mult: TOPO }), 0.8 * LANCHA.ARRASTO);
  const solto = rodar(400, { f: 0, mult: TOPO }, 0.8);
  assert.ok(solto[27] > 0.35 && solto[27] < 0.45, "metade em ~1,4 s");
  assert.equal(solto.at(-1), 0);
  near(agua({ v: 0.5, f: -1, mult: TOPO }), 0.5 - LANCHA.FREIO);
  near(rodar(100, { f: -1 }).at(-1), LANCHA.RE_MAX);
  assert.equal(rodar(40, { f: -1, mult: TOPO }, 0.81).findIndex((x) => x <= 0) + 1, 17, "de 16 b/s a zero em menos de 1 s");
  assert.equal(rodar(40, { f: -1, mult: TURBO }, 1.2).findIndex((x) => x <= 0) + 1, 24, "de 24 b/s a zero em 1,2 s");
});

test("baixar a marcha (ou tirar o turbo) em movimento: desce até o teto novo e fica nele", () => {
  const vs = rodar(60, { f: 1, mult: MEIO }, 1.2);
  near(vs[0], 1.2 * LANCHA.ARRASTO_ACIMA);
  near(vs.at(-1), 0.6);
  assert.ok(vs.every((x) => x >= 0.6 - 1e-9), "não cai abaixo do teto segurando W");
  near(agua({ v: 1.2, f: 0, mult: MEIO }), 1.2 * LANCHA.ARRASTO_ACIMA);
});

test("sem combustível: só rema devagar, para frente e para trás", () => {
  near(rodar(100, { f: 1, mult: TURBO, temCombustivel: false }).at(-1), LANCHA.VMAX_SEM);
  near(rodar(100, { f: -1, temCombustivel: false }).at(-1), -LANCHA.VMAX_SEM);
});

test("encalhada: o embalo morre em poucos blocos e W/S só arrastam de volta para a água", () => {
  const desliza = (v) => { let d = 0, t = 0; while (Math.abs(v) > LANCHA.V_TERRA) { v = passoLancha({ v, f: 1, mult: TURBO, temCombustivel: true, meio: "terra" }); d += v; t++; } return { d, t }; };
  const sem = desliza(0.81), com = desliza(1.2);
  assert.ok(sem.d > 1.8 && sem.d < 2.8, `a 16 b/s desliza ${sem.d.toFixed(2)} blocos`);
  assert.ok(com.d > 3 && com.d < 4, `a 24 b/s desliza ${com.d.toFixed(2)} blocos`);
  assert.ok(com.t < 15);
  const p = (f, v0 = 0, comb = true) => passoLancha({ v: v0, f, mult: TURBO, temCombustivel: comb, meio: "terra" });
  assert.equal(p(1), LANCHA.V_TERRA);
  assert.equal(p(1, LANCHA.V_TERRA), LANCHA.V_TERRA, "não acelera no seco");
  assert.equal(p(-1), -LANCHA.V_TERRA);
  assert.equal(p(0, LANCHA.V_TERRA), 0);
  assert.equal(p(1, 0, false), LANCHA.V_TERRA, "empurrar não depende de combustível");
});

test("no ar (cachoeira): o piloto não manda, o embalo quase não cai", () => {
  near(passoLancha({ v: 0.6, f: -1, mult: TURBO, temCombustivel: true, meio: "ar" }), 0.6 * LANCHA.ARRASTO_AR);
  near(passoLancha({ v: 0.6, f: 1, mult: TURBO, temCombustivel: true, meio: "ar", vReal: 0 }), 0.6 * LANCHA.ARRASTO_AR);
});

test("parede: o acelerador não acumula embalo além do que a lancha anda de verdade", () => {
  near(agua({ v: 0.7, f: 1, mult: TURBO, vReal: 0 }), LANCHA.FOLGA_REAL);
  near(agua({ v: 0.3, f: 1, mult: TURBO, vReal: 0.3 }), 0.3 + LANCHA.ACCEL);
  near(agua({ v: -0.12, f: -1, vReal: 0 }), -LANCHA.FOLGA_REAL);
});

test("curva: fecha devagar, abre com a velocidade, gira pouco parada", () => {
  assert.equal(giroMax(0, "agua"), LANCHA.GIRO_PARADO);
  assert.ok(giroMax(0.1, "agua") > giroMax(0.6, "agua"));
  near(giroMax(0.6, "agua"), 4.75);
  near(giroMax(1.2, "agua"), LANCHA.GIRO_RAPIDO);
  near(giroMax(2, "agua"), LANCHA.GIRO_RAPIDO);
  assert.equal(giroMax(0.5, "terra"), LANCHA.GIRO_TERRA);
  assert.equal(giroMax(0.5, "ar"), 0);
  const raio = (v) => v / ((giroMax(v, "agua") * Math.PI) / 180);
  assert.ok(raio(0.81) > 8 && raio(0.81) < 13, `raio a 16 b/s: ${raio(0.81).toFixed(1)} blocos`);
  assert.ok(raio(1.2) > 17 && raio(1.2) < 22, `raio a 24 b/s: ${raio(1.2).toFixed(1)} blocos`);
});

test("rumo segue a câmera pelo lado mais curto, com limite por tick", () => {
  assert.deepEqual(passoRumo({ yaw: 0, alvo: 90, v: 1.2, meio: "agua" }), { yaw: 3.5, virou: 3.5 });
  assert.deepEqual(passoRumo({ yaw: 170, alvo: -170, v: 1.2, meio: "agua" }), { yaw: 173.5, virou: 3.5 });
  assert.deepEqual(passoRumo({ yaw: -179, alvo: 179, v: 1.2, meio: "agua" }), { yaw: 179, virou: -2 });
  assert.deepEqual(passoRumo({ yaw: 10, alvo: 11, v: 1.2, meio: "agua" }), { yaw: 11, virou: 1 });
  assert.equal(passoRumo({ yaw: 10, alvo: 90, v: 0.5, meio: "ar" }).yaw, 10);
  assert.equal(girar(0, 90, 6), 6);
  near(direcao(0).z, 1); near(direcao(90).x, -1);
});

test("altura: segura no calado; fora da água ou no pé da cachoeira não mexe", () => {
  near(vyLancha({ y: 62.6, topoAgua: 63, vyAtual: -0.3 }), 0);
  near(vyLancha({ y: 62.5, topoAgua: 63, vyAtual: 0 }), 0.03);
  assert.equal(vyLancha({ y: 61.7, topoAgua: 63, vyAtual: 0 }), LANCHA.VY_MAX);
  assert.equal(vyLancha({ y: 63.5, topoAgua: 63, vyAtual: 0 }), -LANCHA.VY_MAX);
  assert.equal(vyLancha({ y: 62.6, topoAgua: undefined, vyAtual: -0.4 }), -0.4);
  assert.equal(vyLancha({ y: 62.6, topoAgua: 68, vyAtual: 0.02 }), 0.02, "não escala coluna d'água");
});

test("combustível: gasta só acelerando na água, com o quadrado da marcha", () => {
  const g = (o) => gastoPorSegundo({ f: 1, mult: MEIO, meio: "agua", temCombustivel: true, ...o });
  assert.equal(g({}), 0.5);
  near(g({ mult: TOPO }), 0.91125);
  assert.equal(g({ mult: TURBO }), 2);
  assert.equal(g({ mult: 0.5 }), 0.125);
  assert.equal(g({ f: -1, mult: TURBO }), LANCHA.GASTO_RE);
  assert.equal(g({ f: 0 }), 0);
  assert.equal(g({ meio: "terra" }), 0);
  assert.equal(g({ meio: "ar" }), 0);
  assert.equal(g({ temCombustivel: false }), 0);
});

test("pose e esteira: proa sobe com a velocidade, inclina na curva rápida", () => {
  assert.deepEqual(pose({ v: 0, virou: 2, meio: "agua" }), { planeio: 0, curva: 0 });
  assert.equal(pose({ v: 0.3, virou: 0, meio: "agua" }).planeio, 1);
  assert.equal(pose({ v: 0.6, virou: 0, meio: "agua" }).planeio, 2);
  assert.equal(pose({ v: 0.81, virou: 0, meio: "agua" }).planeio, 3);
  assert.equal(pose({ v: 1.2, virou: 0, meio: "agua" }).planeio, 3);
  assert.equal(pose({ v: 1.2, virou: 3.5, meio: "agua" }).curva, 2);
  assert.equal(pose({ v: 0.81, virou: -giroMax(0.81, "agua"), meio: "agua" }).curva, -2);
  assert.equal(pose({ v: 0.6, virou: 2, meio: "agua" }).curva, 1);
  assert.equal(pose({ v: 0.6, virou: 0.5, meio: "agua" }).curva, 0);
  assert.deepEqual(pose({ v: 0.8, virou: 3.5, meio: "terra" }), { planeio: 0, curva: 0 });
  assert.equal(rastro({ v: 0.1, meio: "agua" }), 0);
  assert.equal(rastro({ v: 0.3, meio: "agua" }), 1);
  assert.equal(rastro({ v: 0.8, meio: "agua" }), 2);
  assert.equal(rastro({ v: -0.12, meio: "agua" }), 0);
  assert.equal(rastro({ v: 0.8, meio: "ar" }), 0);
});
