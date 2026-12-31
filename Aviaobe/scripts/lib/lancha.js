// Lancha: barco a motor todo por script (a entidade não anda sozinha).
// Velocidades em blocos por tick (20 ticks/s). Sem @minecraft/server: roda no Node.
// A marcha (`mult`) entra pronta: é o presetFor(slot, turbo) de lib/voo.js
// (1,0x no meio; até 1,35x sem Motor Turbo e 2,0x com ele).

import { girar, direcao } from "./agua.js";

export const LANCHA = {
  V_BASE: 0.6, // 1,0x = 12 blocos/s. 1,35x = 16,2 (o dobro do barco comum). 2,0x (turbo) = 24
  VMAX_SEM: 0.06, // sem combustível: no remo, 1,2 bloco/s
  MULT_MAX: 2.0, // marcha mais alta que existe (turbo): a curva abre até este topo
  ACCEL: 0.02, // por tick com W: 1,5 s até 12 b/s, 2 s até 16, 3 s até 24
  FREIO: 0.05, // por tick com S: de 16 b/s a zero em 0,8 s
  RE_MAX: -0.12, // ré: 2,4 blocos/s
  ARRASTO: 0.975, // solto na água: perde 2,5% por tick (metade em ~1,4 s)
  ARRASTO_ACIMA: 0.95, // acima do teto (baixou a marcha): desce rápido até o teto
  ARRASTO_TERRA: 0.75, // encalhou: para em ~2,4 blocos vindo a 16 b/s (3,6 a 24)
  ARRASTO_AR: 0.99, // caindo de cachoeira: mantém o embalo
  V_TERRA: 0.03, // arrastando no seco com W/S: 0,6 bloco/s
  GIRO_PARADO: 2, // graus por tick atrás da câmera, parado
  GIRO_LENTO: 6, // andando devagar
  GIRO_RAPIDO: 3.5, // a 24 b/s (raio ~20 blocos); a 16 b/s dá 4,3°/tick (raio ~11)
  GIRO_TERRA: 2,
  V_PARADO: 0.02,
  FOLGA_REAL: 0.1, // quanto o acelerador pode passar da velocidade medida (parede)
  GASTO: 0.5, // segundos de tanque por segundo a 1,0x (× mult²)
  GASTO_RE: 0.125, // ré e manobra
  CALADO: 0.4, // o mesmo do avião: a faixa vermelha fica na linha d'água
  VY_MAX: 0.1,
  DEGRAU_MAX: 1.2, // acima disso (coluna de cachoeira) o script não puxa para cima
  V_RASTRO: 0.15, // a partir daqui solta esteira
  V_PLANEIO: 0.45, // a partir daqui levanta a proa
  V_PLANEIO_ALTO: 0.75, // proa no máximo
};

/** Onde a lancha está: "agua", "terra" (encalhada) ou "ar" (caindo). */
export function meioDe({ naAgua, noChao }) {
  if (naAgua) return "agua";
  return noChao ? "terra" : "ar";
}

/** Teto de velocidade na água para a marcha escolhida. */
export function vTeto({ mult, temCombustivel }) {
  return temCombustivel ? LANCHA.V_BASE * mult : LANCHA.VMAX_SEM;
}

/**
 * Um tick do acelerador. f = entrada para frente do piloto (-1..1).
 * vReal (opcional) = velocidade horizontal medida no último tick: se a lancha
 * está presa numa parede, o acelerador não acumula embalo.
 */
export function passoLancha({ v, f, mult, temCombustivel, meio, vReal }) {
  let n;
  if (meio === "ar") {
    n = v * LANCHA.ARRASTO_AR;
  } else if (meio === "terra") {
    if (Math.abs(v) > LANCHA.V_TERRA) n = v * LANCHA.ARRASTO_TERRA; // embalo raspando no chão
    else if (f > 0.1) n = LANCHA.V_TERRA;
    else if (f < -0.1) n = -LANCHA.V_TERRA;
    else n = 0;
  } else {
    const max = vTeto({ mult, temCombustivel });
    const re = temCombustivel ? LANCHA.RE_MAX : -LANCHA.VMAX_SEM;
    if (v > max) {
      n = v * LANCHA.ARRASTO_ACIMA;
      if (f > 0.1) n = Math.max(n, max); // segurando W, assenta no teto novo
    } else if (f > 0.1) n = Math.min(max, v + LANCHA.ACCEL * f);
    else if (f < -0.1) n = Math.max(re, v - LANCHA.FREIO);
    else n = v * LANCHA.ARRASTO;
  }
  if (vReal !== undefined && meio !== "ar" && Math.abs(n) > vReal + LANCHA.FOLGA_REAL) {
    n = Math.sign(n) * (vReal + LANCHA.FOLGA_REAL);
  }
  return Math.abs(n) < 0.001 ? 0 : n;
}

/** Graus por tick que a proa vira atrás da câmera: quanto mais rápido, mais aberta a curva. */
export function giroMax(v, meio) {
  if (meio === "ar") return 0;
  if (meio === "terra") return LANCHA.GIRO_TERRA;
  const a = Math.abs(v);
  if (a < LANCHA.V_PARADO) return LANCHA.GIRO_PARADO;
  const t = Math.min(1, a / (LANCHA.V_BASE * LANCHA.MULT_MAX));
  return LANCHA.GIRO_LENTO + (LANCHA.GIRO_RAPIDO - LANCHA.GIRO_LENTO) * t;
}

// O giro limitado e a direção do yaw são os mesmos do barco do avião.
export { girar, direcao };

export function passoRumo({ yaw, alvo, v, meio }) {
  const novo = girar(yaw, alvo, giroMax(v, meio));
  const virou = ((novo - yaw) % 360 + 540) % 360 - 180;
  return { yaw: novo, virou };
}

/**
 * Velocidade vertical do tick. Na água segura no calado; fora dela, ou no pé de
 * uma coluna d'água (cachoeira), devolve a do jogo (gravidade/boia) sem mexer.
 */
export function vyLancha({ y, topoAgua, vyAtual }) {
  if (topoAgua === undefined) return vyAtual;
  const falta = topoAgua - LANCHA.CALADO - y;
  if (falta > LANCHA.DEGRAU_MAX) return vyAtual;
  return Math.max(-LANCHA.VY_MAX, Math.min(LANCHA.VY_MAX, falta * 0.3));
}

/** Segundos de tanque gastos por segundo de motor. Só gasta acelerando na água. */
export function gastoPorSegundo({ f, mult, meio, temCombustivel }) {
  if (meio !== "agua" || !temCombustivel) return 0;
  if (f > 0.1) return LANCHA.GASTO * mult * mult;
  if (f < -0.1) return LANCHA.GASTO_RE;
  return 0;
}

/**
 * Pose visual, em degraus para a propriedade não mudar todo tick:
 * planeio 0..3 (proa levantada) e curva -2..2 (inclina para dentro da curva).
 */
export function pose({ v, virou, meio }) {
  if (meio !== "agua") return { planeio: 0, curva: 0 };
  const planeio = v < LANCHA.V_RASTRO ? 0 : v < LANCHA.V_PLANEIO ? 1 : v < LANCHA.V_PLANEIO_ALTO ? 2 : 3;
  const forca = Math.abs(virou) * Math.abs(v); // curva só inclina com velocidade
  const curva = forca < 0.4 ? 0 : (forca < 2 ? 1 : 2) * Math.sign(virou);
  return { planeio, curva };
}

/** Força da esteira: 0 nada, 1 marola, 2 espuma alta (com respingo na proa). */
export function rastro({ v, meio }) {
  if (meio !== "agua" || Math.abs(v) < LANCHA.V_RASTRO) return 0;
  return v >= LANCHA.V_PLANEIO ? 2 : 1;
}
