// Sons dos veículos: que som toca, em que tom e volume, quando emenda e quem ouve.
// Sem @minecraft/server: roda no Node. Quem toca de verdade é o sons_jogo.js.
//
// Cada laço é um trecho curto (.ogg gerado por tools/gerar_sons.py) que o servidor
// manda tocar de novo a cada `periodo` ticks; o trecho dura `periodo + cruz` ticks e
// tem as pontas em fade, então o fim de um cobre o começo do seguinte (emenda).
// O tom (pitch) do playSound acelera o trecho: o período encolhe junto.

/** Tempos em ticks (20 por segundo) com pitch 1. `arquivo` fica em Aviaore/sounds/aviao/. */
export const SOM = {
  "aviao.teco.motor": { arquivo: "teco_motor", periodo: 24, cruz: 6 },
  "aviao.teco.partida": { arquivo: "teco_partida", periodo: 26, cruz: 6 },
  "aviao.giro.motor": { arquivo: "giro_motor", periodo: 24, cruz: 6 },
  "aviao.giro.partida": { arquivo: "giro_partida", periodo: 34, cruz: 6 },
  "aviao.buggy.motor": { arquivo: "buggy_motor", periodo: 24, cruz: 6 },
  "aviao.buggy.partida": { arquivo: "buggy_partida", periodo: 16, cruz: 6 },
  "aviao.lancha.motor": { arquivo: "lancha_motor", periodo: 24, cruz: 6 },
  "aviao.lancha.partida": { arquivo: "lancha_partida", periodo: 22, cruz: 6 },
  "aviao.balao.queimador": { arquivo: "balao_queimador", periodo: 16, cruz: 4 },
  "aviao.balao.acende": { arquivo: "balao_acende", periodo: 8, cruz: 4 },
  "aviao.balao.vento": { arquivo: "balao_vento", periodo: 48, cruz: 12 },
};

/** Sufixo da definição sem posição (is3D false), tocada para quem está montado. */
export const CABINE = ".cabine";
/** Quem está montado ouve o próprio veículo mais baixo do que quem está colado do lado de fora. */
export const VOL_CABINE = 0.6;
/** Motor contínuo cansa: normal por `cheio` ticks montado, depois baixa em `baixando` ticks até `minimo` (aos 30 s). */
export const CANSA = { cheio: 200, baixando: 400, minimo: 0.1 };
/** De fora, cada jogador ouve no máximo este tanto de veículos (os mais próximos). */
export const MAX_FORA = 2;

/**
 * Perfil por tipo (lib/veiculos.js). `alcance` é o max_distance do laço no
 * sound_definitions. `entrada` toca uma vez quando o laço começa; com `esperar`,
 * o laço só entra no fim dela (partida do motor).
 * pitch/volume: fixos, na marcha lenta (o usuário pediu barulho constante, sem crescer
 * com a velocidade). O pitch é o mesmo em que a partida termina (LENTA no gerar_sons.py).
 */
export const PERFIL = {
  aviao: {
    laco: "aviao.teco.motor", alcance: 40, pitch: 0.8, volume: 0.8,
    entrada: { id: "aviao.teco.partida", esperar: true, volume: 0.7 },
  },
  giro: {
    laco: "aviao.giro.motor", alcance: 40, pitch: 0.85, volume: 0.8,
    entrada: { id: "aviao.giro.partida", esperar: true, volume: 0.7 },
  },
  buggy: {
    laco: "aviao.buggy.motor", alcance: 20, pitch: 0.8, volume: 0.65,
    entrada: { id: "aviao.buggy.partida", esperar: true, volume: 0.6 },
  },
  lancha: {
    laco: "aviao.lancha.motor", alcance: 28, pitch: 0.75, volume: 0.7,
    entrada: { id: "aviao.lancha.partida", esperar: true, volume: 0.6 },
  },
  balao: {
    laco: "aviao.balao.queimador", alcance: 24, pitch: 1, volume: 0.9,
    entrada: { id: "aviao.balao.acende", esperar: false, volume: 0.8 },
    ambiente: { id: "aviao.balao.vento", volume: 0.25 },
  },
};

/**
 * O som contínuo do veículo agora, ou null (silêncio).
 * estado: { queimando, noAr, temCombustivel } (o resto não muda mais o som).
 */
export function somDoVeiculo(tipo, estado) {
  const p = PERFIL[tipo];
  if (!p) return null;
  if (tipo === "balao") {
    if (estado.queimando) return { id: p.laco, pitch: p.pitch, volume: p.volume };
    if (estado.noAr) return { id: p.ambiente.id, pitch: 1, volume: p.ambiente.volume, soCabine: true };
    return null;
  }
  if (!estado.temCombustivel) return null;
  return { id: p.laco, pitch: p.pitch, volume: p.volume };
}

/**
 * Acerta o tom para o trecho seguinte começar num tick inteiro, em fase com o
 * que está tocando (senão o "tum-tum" do rotor tropeça a cada emenda).
 */
export function afinar(id, pitch) {
  const { periodo } = SOM[id];
  const ticks = Math.max(1, Math.round(periodo / pitch));
  return { pitch: periodo / ticks, ticks };
}

/**
 * Um tick da máquina de som de um veículo pilotado. `est` começa undefined
 * (piloto acabou de montar). Devolve o estado novo e o que mandar tocar agora.
 */
export function passoSom(est, { tipo, estado, agora }) {
  const som = somDoVeiculo(tipo, estado);
  if (!som) return { est: { id: null, proximo: 0 }, tocar: [] };
  const p = PERFIL[tipo];
  const mudou = (est?.id ?? null) !== som.id;
  const tocar = [];
  if (mudou && som.id === p.laco && p.entrada) {
    tocar.push({ id: p.entrada.id, pitch: 1, volume: p.entrada.volume });
    if (p.entrada.esperar) return { est: { id: som.id, proximo: agora + SOM[p.entrada.id].periodo }, tocar };
  }
  if (!mudou && agora < est.proximo) return { est, tocar };
  const a = afinar(som.id, som.pitch);
  tocar.push({ id: som.id, pitch: a.pitch, volume: som.volume, ...(som.soCabine ? { soCabine: true } : {}) });
  return { est: { id: som.id, proximo: agora + a.ticks }, tocar };
}

/** Volume para quem está montado há `ticks`. O balão fica de fora: o queimador só toca subindo. */
export function volumeCabine(tipo, ticks) {
  if (tipo === "balao") return VOL_CABINE;
  const f = Math.min(1, Math.max(0, (ticks - CANSA.cheio) / CANSA.baixando));
  return VOL_CABINE * (1 - f * (1 - CANSA.minimo));
}

const dist = (a, b) => (a.dim !== b.dim ? Infinity : Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z));

/**
 * Quem ouve um trecho do `veiculo` ({ id, pos, alcance }). Quem está montado nele
 * ouve a versão de cabine. De fora, só quem está no alcance e tem este veículo
 * entre os MAX_FORA mais próximos (5 lanchas na base não viram 5 motores).
 * jogadores: [{ id, pos, veiculoId? }]; ativos: todos os veículos pilotados.
 * pos: { x, y, z, dim }.
 */
export function ouvintes({ veiculo, ativos, jogadores, soCabine = false }) {
  const lista = [];
  for (const j of jogadores) {
    if (j.veiculoId === veiculo.id) { lista.push({ id: j.id, cabine: true }); continue; }
    if (soCabine) continue;
    const d = dist(j.pos, veiculo.pos);
    if (d > veiculo.alcance) continue;
    const maisPerto = ativos.filter((a) => a.id !== veiculo.id && a.id !== j.veiculoId && dist(j.pos, a.pos) < d).length;
    if (maisPerto < MAX_FORA) lista.push({ id: j.id, cabine: false });
  }
  return lista;
}

const SUAVE = 0.2; // peso da amostra nova: assenta em ~0,5 s

/**
 * Velocidade real do veículo pela posição (blocos/s) e a parte vertical (vy, + sobe).
 * m = medida anterior (undefined na primeira vez); tick = system.currentTick.
 */
export function medir(m, pos, tick) {
  if (!m) return { pos, tick, vel: 0, vy: 0 };
  const dt = tick - m.tick;
  if (dt <= 0) return m;
  const k = 20 / dt;
  const vel = Math.hypot(pos.x - m.pos.x, pos.y - m.pos.y, pos.z - m.pos.z) * k;
  const vy = (pos.y - m.pos.y) * k;
  return { pos, tick, vel: m.vel + (vel - m.vel) * SUAVE, vy: m.vy + (vy - m.vy) * SUAVE };
}

/** Volume geral digitado no scriptevent aviao:som (0 = mudo, 1 = normal). */
export function lerVolume(txt) {
  if (typeof txt !== "string" || !txt.trim()) return undefined;
  const n = Number(txt.trim().replace(",", "."));
  return Number.isFinite(n) && n >= 0 && n <= 1 ? n : undefined;
}
