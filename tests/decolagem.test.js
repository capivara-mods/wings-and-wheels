import { test } from "node:test";
import assert from "node:assert/strict";
import { passoVoo, DECOLAGEM } from "../Aviaobe/scripts/lib/decolagem.js";

const base = { temPiloto: true, w: false, olhandoAcima: true, decola: true, decolando: false, noChao: true, naAgua: false };

function rodar(entradas) {
  let est;
  const log = [];
  for (const e of entradas) {
    const r = passoVoo(est, { ...base, ...e });
    est = r.est;
    log.push(r);
  }
  return log;
}

test("parado no chão: nada acontece", () => {
  const r = rodar(Array(30).fill({}));
  assert.ok(r.every((x) => x.est.fase === "chao" && !x.levitar && !x.empuxo && !x.voando));
});

test("W segurado 1 s com decolagem liberada e olhando reto/para cima: sobe (levitação) e entra em pose de voo", () => {
  const r = rodar(Array(DECOLAGEM.TAXI + 1).fill({ w: true }));
  const ultimo = r[r.length - 1];
  assert.equal(ultimo.est.fase, "subindo");
  assert.equal(ultimo.levitar, true);
  assert.equal(ultimo.voando, true);
  assert.equal(r.filter((x) => x.levitar).length, 1, "levitação só na entrada");
});

test("sem decola (trem/combustível), olhando para baixo ou soltando o W: não decola", () => {
  for (const e of [{ w: true, decola: false }, { w: true, olhandoAcima: false }]) {
    assert.ok(rodar(Array(40).fill(e)).every((x) => x.est.fase === "chao"), JSON.stringify(e));
  }
  const solta = rodar([...Array(10).fill({ w: true }), {}, ...Array(15).fill({ w: true })]);
  assert.ok(solta.every((x) => x.est.fase !== "subindo"), "soltar o W recomeça a contagem");
});

test("subindo: saiu do chão vira voo; se não sair em 2 s, volta ao chão", () => {
  const sobe = rodar([...Array(DECOLAGEM.TAXI + 1).fill({ w: true }), { noChao: false }]);
  assert.equal(sobe[sobe.length - 1].est.fase, "voo");
  const preso = rodar([...Array(DECOLAGEM.TAXI + 1).fill({ w: true }), ...Array(DECOLAGEM.ESPERA).fill({})]);
  assert.equal(preso[preso.length - 1].est.fase, "chao");
  assert.equal(preso[preso.length - 1].voando, false);
});

test("voando: empuxo a cada 2 ticks; pousar, cair na água ou ficar sem piloto encerra o voo", () => {
  const voo = rodar([...Array(DECOLAGEM.TAXI + 1).fill({ w: true }), ...Array(10).fill({ noChao: false })]);
  const empuxos = voo.slice(DECOLAGEM.TAXI + 1).filter((x) => x.empuxo).length;
  assert.equal(empuxos, 5);
  for (const fim of [{ noChao: true }, { noChao: false, naAgua: true }, { noChao: false, temPiloto: false }]) {
    const r = rodar([...Array(DECOLAGEM.TAXI + 1).fill({ w: true }), { noChao: false }, fim]);
    assert.equal(r[r.length - 1].est.fase, "chao", JSON.stringify(fim));
  }
});

test("decolando da água (hidroavião) vai direto para a subida", () => {
  const r = rodar([{ decolando: true, naAgua: true }]);
  assert.equal(r[0].est.fase, "subindo");
  assert.equal(r[0].levitar, true);
});
