import { test } from "node:test";
import assert from "node:assert/strict";
import { AGUA, vMax, passoAgua, girar, direcao, querDecolar, vySuperficie } from "../Aviaobe/scripts/lib/agua.js";

const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} != ${b}`);

test("teto de velocidade na água: flutuador rápido, rodas e sem combustível devagar", () => {
  assert.equal(vMax("flutuadores", true), AGUA.VMAX_FLUT);
  assert.equal(vMax("rodas", true), AGUA.VMAX_RODAS);
  assert.equal(vMax("flutuadores", false), AGUA.VMAX_SEM);
  assert.ok(AGUA.VMAX_FLUT > AGUA.V_DECOLA, "dá para chegar na velocidade de decolar");
  assert.ok(AGUA.VMAX_RODAS < AGUA.V_DECOLA);
});

test("acelerador: W sobe aos poucos até o teto, como um barco", () => {
  let v = 0;
  const passos = [];
  for (let i = 0; i < 200; i++) { v = passoAgua({ v, f: 1, trem: "flutuadores", temCombustivel: true }); passos.push(v); }
  near(passos[0], AGUA.ACCEL);
  assert.ok(passos[20] < AGUA.VMAX_FLUT, "não chega ao máximo na hora");
  near(passos.at(-1), AGUA.VMAX_FLUT);
  const tAteDecolar = passos.findIndex((x) => x >= AGUA.V_DECOLA);
  assert.ok(tAteDecolar > 20 && tAteDecolar < 80, `leva ${tAteDecolar} ticks (1 a 4 s) para pegar velocidade`);
});

test("solto: perde embalo devagar; S freia e dá ré curta", () => {
  const solto = passoAgua({ v: 0.5, f: 0, trem: "flutuadores", temCombustivel: true });
  near(solto, 0.5 * AGUA.ARRASTO);
  const freio = passoAgua({ v: 0.5, f: -1, trem: "flutuadores", temCombustivel: true });
  near(freio, 0.5 - AGUA.FREIO);
  let v = 0;
  for (let i = 0; i < 100; i++) v = passoAgua({ v, f: -1, trem: "flutuadores", temCombustivel: true });
  near(v, AGUA.RE_MAX);
  assert.equal(passoAgua({ v: 0.0005, f: 0, trem: "rodas", temCombustivel: true }), 0, "para de vez");
});

test("acima do teto (pousou rápido ou trocou de trem) só perde embalo", () => {
  const v = passoAgua({ v: 1.2, f: 1, trem: "rodas", temCombustivel: true });
  near(v, 1.2 * AGUA.ARRASTO);
});

test("giro limitado por tick, pelo lado mais curto", () => {
  assert.equal(girar(0, 10, 4), 4);
  assert.equal(girar(0, -10, 4), -4);
  assert.equal(girar(0, 3, 4), 3);
  assert.equal(girar(170, -170, 4), 174, "passa pelo 180, não volta 340 graus");
  assert.equal(girar(-170, 170, 4), -174);
});

test("direção do yaw do Minecraft: 0 = sul (+z), 90 = oeste (-x)", () => {
  const s = direcao(0);
  near(s.x, 0); near(s.z, 1);
  const o = direcao(90);
  near(o.x, -1); near(o.z, 0, 1e-9);
});

test("decola com flutuador, combustível, velocidade e olhando um pouco para cima", () => {
  const base = { v: AGUA.V_DECOLA, pitch: AGUA.PITCH_DECOLA, trem: "flutuadores", temCombustivel: true };
  assert.equal(querDecolar(base), true);
  assert.equal(querDecolar({ ...base, v: AGUA.V_DECOLA - 0.01 }), false, "devagar não");
  assert.equal(querDecolar({ ...base, pitch: 0 }), false, "olhando reto só taxia");
  assert.equal(querDecolar({ ...base, trem: "rodas" }), false);
  assert.equal(querDecolar({ ...base, temCombustivel: false }), false);
});

test("altura: o barco fica no calado, sem afundar nem quicar", () => {
  const sup = -60; // topo da água
  const alvo = sup - AGUA.CALADO;
  near(vySuperficie(alvo, sup), 0);
  assert.ok(vySuperficie(alvo - 0.7, sup) > 0, "afundou: sobe");
  assert.ok(vySuperficie(alvo + 0.5, sup) < 0, "alto demais: desce");
  assert.ok(Math.abs(vySuperficie(alvo - 5, sup)) <= AGUA.VY_MAX, "sem tranco");
  let y = alvo - 0.7;
  for (let i = 0; i < 40; i++) y += vySuperficie(y, sup);
  near(y, alvo, 0.01);
});
