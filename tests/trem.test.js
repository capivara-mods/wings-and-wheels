import { test } from "node:test";
import assert from "node:assert/strict";
import { MAX_MULT_FLUTUADORES, multEfetivo, podeDecolar, motorCortado, travadoNoChao } from "../Aviaobe/scripts/lib/trem.js";

test("flutuadores limitam a velocidade em 1,75x", () => {
  assert.equal(MAX_MULT_FLUTUADORES, 1.75);
  assert.equal(multEfetivo(2.0, "flutuadores"), 1.75);
  assert.equal(multEfetivo(2.0, "rodas"), 2.0);
  assert.equal(multEfetivo(0.5, "flutuadores"), 0.5);
});

test("decolar: rodas só da terra, flutuadores (anfíbios) da terra e da água", () => {
  const p = (temCombustivel, trem, naAgua) => podeDecolar({ temCombustivel, trem, naAgua });
  assert.equal(p(true, "rodas", false), true);
  assert.equal(p(true, "rodas", true), false);
  assert.equal(p(true, "flutuadores", true), true);
  assert.equal(p(true, "flutuadores", false), true, "flutuador anfíbio decola da terra (decisão do usuário)");
  for (const trem of ["rodas", "flutuadores"]) for (const agua of [true, false]) assert.equal(p(false, trem, agua), false);
});

test("motor só corta sem combustível (água é pista: quem para o empuxo é o controlador)", () => {
  assert.equal(motorCortado({ temCombustivel: false }), true);
  assert.equal(motorCortado({ temCombustivel: true }), false);
});

test("sem combustível o avião não anda no chão, mas plana no ar e se arrasta na água", () => {
  assert.equal(travadoNoChao({ temCombustivel: false, noChao: true, naAgua: false }), true);
  assert.equal(travadoNoChao({ temCombustivel: true, noChao: true, naAgua: false }), false);
  assert.equal(travadoNoChao({ temCombustivel: false, noChao: false, naAgua: false }), false);
  assert.equal(travadoNoChao({ temCombustivel: false, noChao: true, naAgua: true }), false);
});
