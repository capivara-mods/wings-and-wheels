import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { RP, json } from "./helpers.js";
import { TIPO } from "../Aviaobe/scripts/lib/veiculos.js";
import {
  SOM, PERFIL, CABINE, MAX_FORA, VOL_CABINE, CANSA, volumeCabine, somDoVeiculo, afinar, passoSom, ouvintes, medir, lerVolume,
} from "../Aviaobe/scripts/lib/sons.js";

const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} != ${b}`);
const motor = { vel: 0, subindo: false, planeio: 0, queimando: false, noAr: false, temCombustivel: true };
const TIPOS = ["aviao", "giro", "buggy", "lancha", "balao"];

// ---- cada veículo com a sua voz ----

test("todo tipo de veículo do pack tem perfil de som, e nenhum repete o som do outro", () => {
  for (const tipo of new Set(Object.values(TIPO))) assert.ok(PERFIL[tipo], tipo);
  const lacos = TIPOS.map((t) => PERFIL[t].laco);
  assert.equal(new Set(lacos).size, TIPOS.length, "um laço por veículo");
  const arquivos = Object.values(SOM).map((s) => s.arquivo);
  assert.equal(new Set(arquivos).size, arquivos.length, "nenhum arquivo serve a dois sons");
  for (const t of TIPOS) for (const id of [PERFIL[t].laco, PERFIL[t].entrada?.id].filter(Boolean)) assert.ok(SOM[id], id);
});

test("motor sem combustível fica mudo", () => {
  for (const t of ["aviao", "giro", "buggy", "lancha"]) {
    assert.equal(somDoVeiculo(t, { ...motor, temCombustivel: false }), null, t);
    assert.equal(somDoVeiculo(t, motor).id, PERFIL[t].laco, t);
  }
});

test("motor constante: o mesmo tom e volume parado, devagar, rápido, subindo ou planando (pedido do usuário)", () => {
  for (const t of ["aviao", "giro", "buggy", "lancha"]) {
    const base = somDoVeiculo(t, motor);
    for (const vel of [0, 5, 13, 32, 500]) for (const planeio of [0, 3]) for (const subindo of [false, true]) for (const noAr of [false, true]) {
      const s = somDoVeiculo(t, { ...motor, vel, planeio, subindo, noAr });
      assert.equal(s.pitch, base.pitch, `${t} tom`);
      assert.equal(s.volume, base.volume, `${t} volume`);
    }
  }
});

test("motor no giro de marcha lenta (não acelerado): o tom é o mesmo em que a partida termina", () => {
  const lenta = { aviao: 0.8, giro: 0.85, buggy: 0.8, lancha: 0.75 }; // LENTA em tools/gerar_sons.py
  for (const [t, p] of Object.entries(lenta)) assert.equal(somDoVeiculo(t, motor).pitch, p, t);
});

test("balão: queimador só com aviao:queimando; no ar, vento baixinho só para quem está no cesto; pousado, silêncio", () => {
  const q = somDoVeiculo("balao", { ...motor, queimando: true, noAr: true });
  assert.equal(q.id, "aviao.balao.queimador");
  assert.ok(!q.soCabine, "o queimador se ouve de fora");
  const v = somDoVeiculo("balao", { ...motor, noAr: true });
  assert.equal(v.id, "aviao.balao.vento");
  assert.equal(v.soCabine, true);
  assert.ok(v.volume <= 0.35, "quase silêncio");
  assert.equal(somDoVeiculo("balao", motor), null);
  // sem combustível o queimador não liga (o script nem marca queimando), mas o vento continua
  assert.equal(somDoVeiculo("balao", { ...motor, noAr: true, temCombustivel: false }).id, "aviao.balao.vento");
});

test("volume sempre entre 0 e 1 (acima de 1 o Bedrock só aumenta o alcance)", () => {
  for (const t of TIPOS) for (const vel of [0, 5, 50]) for (const planeio of [0, 3]) for (const subindo of [false, true]) for (const queimando of [false, true]) {
    const s = somDoVeiculo(t, { ...motor, vel, planeio, subindo, queimando, noAr: true });
    if (s) assert.ok(s.volume > 0 && s.volume <= 1 && s.pitch >= 0.7 && s.pitch <= 1.6, `${t} ${JSON.stringify(s)}`);
  }
});

// ---- emenda do laço ----

test("afinar: o tom é ajustado para a emenda cair num tick inteiro (o trecho seguinte entra em fase)", () => {
  const id = PERFIL.aviao.laco;
  const { periodo } = SOM[id];
  for (const pitch of [0.8, 0.93, 1, 1.07, 1.31, 1.5]) {
    const a = afinar(id, pitch);
    assert.ok(Number.isInteger(a.ticks));
    near(a.pitch * a.ticks, periodo);
    assert.ok(Math.abs(a.pitch - pitch) / pitch < 0.04, `${pitch} -> ${a.pitch}`);
  }
  assert.deepEqual(afinar(id, 1), { pitch: 1, ticks: periodo });
});

test("todo laço tem sobra para a emenda (o fim de um trecho cobre o começo do outro)", () => {
  for (const t of TIPOS) {
    const s = SOM[PERFIL[t].laco];
    assert.ok(s.cruz >= 4, `${t}: pelo menos 0,2 s de emenda`);
    assert.ok(s.periodo >= 16 && s.periodo + s.cruz <= 60, `${t}: trecho de 1 a 3 s`);
  }
});

// ---- máquina do laço ----

function rodar(tipo, estados, ticks) {
  let est; const tocados = [];
  for (let agora = 0; agora < ticks; agora++) {
    const estado = typeof estados === "function" ? estados(agora) : estados;
    const r = passoSom(est, { tipo, estado, agora });
    est = r.est;
    for (const s of r.tocar) tocados.push({ agora, ...s });
  }
  return tocados;
}

test("ao montar o piloto toca a partida uma vez e o laço entra emendado no fim dela", () => {
  const t = rodar("aviao", motor, 200);
  assert.equal(t[0].id, "aviao.teco.partida");
  assert.equal(t[0].agora, 0);
  assert.equal(t.filter((s) => s.id === "aviao.teco.partida").length, 1);
  assert.equal(t[1].id, "aviao.teco.motor");
  assert.equal(t[1].agora, SOM["aviao.teco.partida"].periodo);
});

test("o laço nunca empilha nem deixa buraco: um trecho novo a cada período afinado, em qualquer tom", () => {
  for (const tipo of ["aviao", "giro", "buggy", "lancha"]) {
    for (const vel of [0, 6, 13, 32]) {
      const t = rodar(tipo, { ...motor, vel, noAr: true }, 400).filter((s) => s.id === PERFIL[tipo].laco);
      assert.ok(t.length > 5);
      const s = SOM[PERFIL[tipo].laco];
      for (let i = 1; i < t.length; i++) {
        const passo = t[i].agora - t[i - 1].agora;
        near(passo * t[i - 1].pitch, s.periodo);
        // o trecho anterior dura (periodo + cruz) / pitch: acaba depois de o novo começar, antes de vir o terceiro
        const dur = (s.periodo + s.cruz) / t[i - 1].pitch;
        assert.ok(dur > passo, "sem buraco");
        assert.ok(dur < 2 * passo, "no máximo dois trechos soando");
      }
    }
  }
});

test("acabou o combustível: para de tocar; reabasteceu: dá a partida de novo", () => {
  const t = rodar("buggy", (a) => ({ ...motor, temCombustivel: a < 100 || a >= 200 }), 300);
  assert.equal(t.filter((s) => s.agora >= 100 && s.agora < 200).length, 0);
  assert.deepEqual(t.filter((s) => s.id === "aviao.buggy.partida").map((s) => s.agora), [0, 200]);
});

test("balão: ligar o queimador toca o acende e o sopro na hora; desligar volta ao vento sem esperar", () => {
  const t = rodar("balao", (a) => ({ ...motor, noAr: true, queimando: a >= 50 && a < 90 }), 200);
  assert.equal(t[0].id, "aviao.balao.vento");
  const liga = t.filter((s) => s.agora === 50).map((s) => s.id).sort();
  assert.deepEqual(liga, ["aviao.balao.acende", "aviao.balao.queimador"]);
  assert.equal(t.filter((s) => s.id === "aviao.balao.acende").length, 1);
  assert.equal(t.find((s) => s.agora >= 90).agora, 90);
  assert.equal(t.find((s) => s.agora >= 90).id, "aviao.balao.vento");
  assert.equal(t.filter((s) => s.id === "aviao.balao.queimador" && s.agora >= 90).length, 0);
});

// ---- quem ouve ----

const P = (x, z = 0) => ({ x, y: 64, z, dim: "overworld" });

test("quem está no veículo ouve a versão de cabine; quem está perto ouve de fora; longe, nada", () => {
  const veiculo = { id: "v1", pos: P(0), alcance: 30 };
  const r = ouvintes({
    veiculo, ativos: [veiculo],
    jogadores: [
      { id: "piloto", pos: P(0), veiculoId: "v1" },
      { id: "carona", pos: P(0), veiculoId: "v1" },
      { id: "perto", pos: P(10) },
      { id: "longe", pos: P(31) },
      { id: "nether", pos: { ...P(1), dim: "nether" } },
    ],
  });
  assert.deepEqual(r, [{ id: "piloto", cabine: true }, { id: "carona", cabine: true }, { id: "perto", cabine: false }]);
});

test("som só de cabine não vai para quem está fora", () => {
  const veiculo = { id: "v1", pos: P(0), alcance: 30 };
  const r = ouvintes({ veiculo, ativos: [veiculo], soCabine: true, jogadores: [{ id: "a", pos: P(0), veiculoId: "v1" }, { id: "b", pos: P(3) }] });
  assert.deepEqual(r, [{ id: "a", cabine: true }]);
});

test("cinco lanchas na base: quem está de fora só ouve as duas mais próximas", () => {
  assert.equal(MAX_FORA, 2);
  const ativos = [1, 2, 3, 4, 5].map((n) => ({ id: `l${n}`, pos: P(n * 3), alcance: 28 }));
  const jogadores = [{ id: "base", pos: P(0) }, ...ativos.map((a) => ({ id: `p${a.id}`, pos: a.pos, veiculoId: a.id }))];
  const ouve = (j) => ativos.filter((veiculo) => ouvintes({ veiculo, ativos, jogadores }).some((o) => o.id === j && !o.cabine)).map((a) => a.id);
  assert.deepEqual(ouve("base"), ["l1", "l2"]);
  // o piloto da l3 ouve a própria (cabine) e, de fora, só as duas vizinhas
  assert.equal(ouve("pl3").length, 2);
  assert.ok(!ouve("pl3").includes("l3"));
  assert.ok(ouvintes({ veiculo: ativos[2], ativos, jogadores }).some((o) => o.id === "pl3" && o.cabine));
});

test("na cabine o motor é mais baixo que do lado de fora", () => {
  assert.ok(VOL_CABINE < 1 && VOL_CABINE >= 0.4);
  assert.equal(CABINE, ".cabine");
});

test("viagem longa: o motor fica normal no começo e baixa aos poucos até 10% aos 30 s para quem está montado", () => {
  const fim = CANSA.cheio + CANSA.baixando;
  assert.equal(fim, 30 * 20);
  for (const t of ["aviao", "giro", "buggy", "lancha"]) {
    assert.equal(volumeCabine(t, 0), VOL_CABINE);
    assert.equal(volumeCabine(t, CANSA.cheio), VOL_CABINE);
    near(volumeCabine(t, fim), VOL_CABINE * 0.1);
    near(volumeCabine(t, fim * 50), VOL_CABINE * 0.1);
    for (let k = 30; k <= fim; k += 30) {
      const queda = volumeCabine(t, k - 30) - volumeCabine(t, k);
      assert.ok(queda >= 0 && queda < 0.1, "sem degrau entre um trecho e o seguinte");
    }
  }
  assert.equal(volumeCabine("balao", fim * 50), VOL_CABINE, "o queimador do balão não é contínuo");
});

// ---- pack ----

const DEFS = path.join(RP, "sounds/sound_definitions.json");

/** Duração, canais e taxa de um .ogg Vorbis, lendo os cabeçalhos. */
function infoOgg(arquivo) {
  const b = fs.readFileSync(arquivo);
  const v = b.indexOf(Buffer.from("\x01vorbis", "latin1"));
  assert.ok(v > 0, `${arquivo} não é Ogg Vorbis`);
  const canais = b.readUInt8(v + 11), taxa = b.readUInt32LE(v + 12);
  const ultima = b.lastIndexOf(Buffer.from("OggS"));
  const amostras = Number(b.readBigUInt64LE(ultima + 6));
  return { canais, taxa, segundos: amostras / taxa };
}

test("sound_definitions 1.14.0: cada som tem a versão de fora (3D, com distância) e a de cabine (sem posição)", () => {
  const d = json(DEFS);
  assert.equal(d.format_version, "1.14.0");
  for (const [id, s] of Object.entries(SOM)) {
    const fora = d.sound_definitions[id], dentro = d.sound_definitions[id + CABINE];
    assert.ok(fora && dentro, id);
    for (const def of [fora, dentro]) {
      assert.equal(def.category, "neutral");
      assert.equal(def.sounds.length, 1);
      assert.equal(def.sounds[0].name, `sounds/aviao/${s.arquivo}`);
    }
    assert.ok(fora.min_distance >= 2 && fora.min_distance <= 8, id);
    assert.ok(fora.max_distance >= 12 && fora.max_distance <= 48, id);
    assert.notEqual(fora.sounds[0].is3D, false);
    assert.equal(dentro.sounds[0].is3D, false);
  }
  assert.equal(Object.keys(d.sound_definitions).length, 2 * Object.keys(SOM).length, "nada sobrando");
});

test("o alcance de quem ouve de fora é o max_distance do laço", () => {
  const d = json(DEFS).sound_definitions;
  for (const t of TIPOS) assert.equal(d[PERFIL[t].laco].max_distance, PERFIL[t].alcance, t);
});

test("cada som aponta para um .ogg que existe, mono 44,1 kHz, com a duração que o script espera", () => {
  const pasta = path.join(RP, "sounds/aviao");
  for (const [id, s] of Object.entries(SOM)) {
    const info = infoOgg(path.join(pasta, `${s.arquivo}.ogg`));
    assert.equal(info.canais, 1, id);
    assert.equal(info.taxa, 44100, id);
    near(info.segundos, (s.periodo + s.cruz) / 20, 0.01);
  }
  const sobras = fs.readdirSync(pasta).filter((f) => !Object.values(SOM).some((s) => `${s.arquivo}.ogg` === f));
  assert.deepEqual(sobras, [], "arquivo sem som cadastrado");
});

test("os sons são nossos: nenhum caminho de som do jogo no sound_definitions", () => {
  for (const def of Object.values(json(DEFS).sound_definitions)) {
    for (const s of def.sounds) assert.match(s.name, /^sounds\/aviao\/[a-z_]+$/);
  }
});

test("o gerador dos sons está versionado e o script do jogo está ligado", () => {
  const raiz = path.join(RP, "..");
  assert.ok(fs.existsSync(path.join(raiz, "tools/gerar_sons.py")));
  const main = fs.readFileSync(path.join(raiz, "Aviaobe/scripts/main.js"), "utf8");
  assert.match(main, /instalarSons\(\)/);
});

// ---- velocidade medida e volume geral ----

test("medir: velocidade em blocos/s pela posição, suavizada; subida separada", () => {
  let m;
  for (let i = 0; i <= 40; i++) m = medir(m, { x: i * 0.65, y: 64, z: 0 }, i); // 13 b/s (slot 5 do avião)
  near(m.vel, 13, 0.1);
  near(m.vy, 0, 1e-9);
  for (let i = 41; i <= 80; i++) m = medir(m, { x: 26, y: 64 + (i - 40) * 0.25, z: 0 }, i); // girocóptero subindo
  near(m.vy, 5, 0.1);
  near(m.vel, 5, 0.1);
  assert.equal(medir(undefined, { x: 0, y: 0, z: 0 }, 5).vel, 0, "primeira amostra: parado");
  assert.equal(medir(m, { x: 0, y: 0, z: 0 }, 80), m, "mesmo tick: não mede de novo");
});

test("volume geral (scriptevent aviao:som): 0 a 1, aceita vírgula; o resto é recusado", () => {
  assert.equal(lerVolume("0,5"), 0.5);
  assert.equal(lerVolume(" 1 "), 1);
  assert.equal(lerVolume("0"), 0);
  for (const ruim of ["", "2", "-1", "alto", undefined]) assert.equal(lerVolume(ruim), undefined, String(ruim));
});
