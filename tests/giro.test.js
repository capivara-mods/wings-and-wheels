import { test } from "node:test";
import assert from "node:assert/strict";
import { GIRO, passoGiro, vyGiro, motorTrabalhando, efeitosGiro } from "../Aviaobe/scripts/lib/giro.js";

const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} != ${b}`);

test("mais lento que o avião, e sobe mais rápido do que desce", () => {
  assert.ok(GIRO.VMAX <= 0.55);
  assert.ok(GIRO.SOBE > GIRO.DESCE);
  assert.ok(GIRO.VMAX_CHAO < GIRO.VMAX);
});

test("W acelera aos poucos até o teto do ar; no chão só taxia", () => {
  let v = 0;
  for (let i = 0; i < 200; i++) v = passoGiro({ v, f: 1, noAr: true, temCombustivel: true });
  near(v, GIRO.VMAX);
  near(passoGiro({ v: 0, f: 1, noAr: true, temCombustivel: true }), GIRO.ACCEL);
  let c = 0;
  for (let i = 0; i < 200; i++) c = passoGiro({ v: c, f: 1, noAr: false, temCombustivel: true });
  near(c, GIRO.VMAX_CHAO);
});

test("solto perde embalo; no chão o S freia e dá ré curta; sem combustível não acelera", () => {
  near(passoGiro({ v: 0.4, f: 0, noAr: true, temCombustivel: true }), 0.4 * GIRO.ARRASTO);
  near(passoGiro({ v: 0.1, f: -1, noAr: false, temCombustivel: true }), 0.1 - GIRO.FREIO);
  let r = 0;
  for (let i = 0; i < 100; i++) r = passoGiro({ v: r, f: -1, noAr: false, temCombustivel: true });
  near(r, GIRO.RE_MAX);
  near(passoGiro({ v: 0.4, f: 1, noAr: true, temCombustivel: false }), 0.4 * GIRO.ARRASTO);
  assert.equal(passoGiro({ v: 0.0005, f: 0, noAr: true, temCombustivel: true }), 0);
});

test("espaço sobe; solto no ar desce devagar; no chão e na água o script não mexe na altura", () => {
  const b = { espaco: false, noAr: true, temCombustivel: true, naAgua: false, trem: "rodas" };
  assert.equal(vyGiro({ ...b, espaco: true }), GIRO.SOBE);
  assert.equal(vyGiro(b), -GIRO.DESCE, "autorrotação");
  assert.equal(vyGiro({ ...b, espaco: true, temCombustivel: false }), -GIRO.DESCE, "sem combustível não sobe");
  assert.equal(vyGiro({ ...b, noAr: false }), null);
  assert.equal(vyGiro({ ...b, noAr: false, naAgua: true }), null);
  assert.equal(vyGiro({ ...b, espaco: true, noAr: false, naAgua: true }), null, "sem flutuador não decola da água");
  assert.equal(vyGiro({ ...b, espaco: true, noAr: false, naAgua: true, trem: "flutuadores" }), GIRO.SOBE);
  assert.equal(vyGiro({ ...b, espaco: true, noAr: false }), GIRO.SOBE, "decola do chão na vertical");
});

test("o motor gasta no ar, subindo ou andando; parado no chão, não", () => {
  assert.equal(motorTrabalhando({ espaco: false, f: 0, noAr: false }), false);
  assert.equal(motorTrabalhando({ espaco: false, f: 0, noAr: true }), true);
  assert.equal(motorTrabalhando({ espaco: true, f: 0, noAr: false }), true);
  assert.equal(motorTrabalhando({ espaco: false, f: 1, noAr: false }), true);
});

test("vertical por efeitos, que o jogo de quem pilota simula (impulso do servidor era ignorado montado)", () => {
  assert.deepEqual(efeitosGiro({ vy: GIRO.SOBE, noAr: false }), { levitacao: true, knockback: false });
  // pilotado descendo: knockback para baixo (como o empuxo do avião), não queda lenta
  assert.deepEqual(efeitosGiro({ vy: -GIRO.DESCE, noAr: true }), { levitacao: false, knockback: true });
  assert.deepEqual(efeitosGiro({ vy: 0, noAr: false }), { levitacao: false, knockback: false });
  assert.equal(GIRO.AMP_LEVITACAO, 4, "0,05 × (amp + 1) = 0,25 bloco/tick, igual ao SOBE");
});

test("sem piloto no ar o girocóptero cai rápido (~10 b/s), sem queda lenta; com piloto segue a autorrotação", () => {
  const ar = { espaco: false, noAr: true, temCombustivel: true, naAgua: false, trem: "rodas" };
  assert.equal(GIRO.QUEDA_SEM_PILOTO, 0.5);
  assert.equal(vyGiro({ ...ar, semPiloto: true }), -0.5);
  assert.equal(vyGiro(ar), -GIRO.DESCE);
  assert.equal(vyGiro({ ...ar, semPiloto: true, noAr: false }), null, "no chão: física normal");
  assert.equal(vyGiro({ ...ar, semPiloto: true, naAgua: true }), null, "na água: boia");
  assert.deepEqual(efeitosGiro({ vy: -0.5, noAr: true, semPiloto: true }), { levitacao: false, knockback: false });
});

test("pilotado, solto no ar, desce a ~3 b/s (0,1 por tick + gravidade), pedido do usuário", () => {
  assert.equal(GIRO.DESCE, 0.1);
});

test("S no ar desce rápido (~10 b/s) e não dá ré; no chão o S continua sendo ré", () => {
  const ar = { espaco: false, noAr: true, temCombustivel: true, naAgua: false, trem: "rodas" };
  assert.equal(GIRO.DESCE_RAPIDO, 0.45);
  assert.equal(vyGiro({ ...ar, f: -1 }), -GIRO.DESCE_RAPIDO);
  assert.equal(vyGiro({ ...ar, f: 0 }), -GIRO.DESCE, "solto: descida normal");
  assert.equal(vyGiro({ ...ar, f: -1, espaco: true }), GIRO.SOBE, "espaço manda: sobe");
  assert.equal(vyGiro({ ...ar, f: -1, noAr: false }), null, "no chão: ré normal");
  assert.equal(passoGiro({ v: 0.3, f: -1, noAr: true, temCombustivel: true }), 0.3 * GIRO.ARRASTO, "no ar o S não freia nem dá ré: só embala");
  assert.ok(passoGiro({ v: 0, f: -1, noAr: false, temCombustivel: true }) < 0, "no chão dá ré");
});
