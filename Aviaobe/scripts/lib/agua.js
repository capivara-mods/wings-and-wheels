// O avião na água como um barco: o script move, o jogo só segura na superfície
// (minecraft:buoyant). Velocidades em blocos por tick. Sem @minecraft/server.

export const AGUA = {
  VMAX_FLUT: 0.6, // ~12 blocos/s com flutuador
  VMAX_RODAS: 0.12, // rodas na água: só taxia até a margem
  VMAX_SEM: 0.08, // sem combustível: empurrando devagar
  ACCEL: 0.012, // por tick com W: ~1,8 s até a velocidade de decolar
  FREIO: 0.03, // por tick com S
  ARRASTO: 0.97, // solto: perde 3% por tick
  RE_MAX: -0.08,
  V_DECOLA: 0.42, // ~8,4 blocos/s
  PITCH_DECOLA: 0.12, // olhar um pouco para cima (~7°)
  GIRO: 6, // graus por tick que o avião vira atrás da câmera
  CALADO: 0.4, // quanto fica abaixo do topo da água (medido boiando parado)
  VY_MAX: 0.1, // correção de altura por tick, sem tranco
};

export function vMax(trem, temCombustivel) {
  if (!temCombustivel) return AGUA.VMAX_SEM;
  return trem === "flutuadores" ? AGUA.VMAX_FLUT : AGUA.VMAX_RODAS;
}

/** Um tick de acelerador. f = entrada para frente do piloto (-1..1). */
export function passoAgua({ v, f, trem, temCombustivel }) {
  const max = vMax(trem, temCombustivel);
  let n;
  if (v > max) n = v * AGUA.ARRASTO; // embalo acima do teto só diminui
  else if (f > 0.1) n = Math.min(max, v + AGUA.ACCEL * f);
  else if (f < -0.1) n = Math.max(AGUA.RE_MAX, v - AGUA.FREIO);
  else n = v * AGUA.ARRASTO;
  return Math.abs(n) < 0.001 ? 0 : n;
}

/** Vira de `atual` para `alvo` (graus), no máximo `max` por tick, pelo lado mais curto. */
export function girar(atual, alvo, max) {
  let d = ((alvo - atual) % 360 + 540) % 360 - 180;
  d = Math.max(-max, Math.min(max, d));
  let r = atual + d;
  if (r > 180) r -= 360;
  if (r <= -180) r += 360;
  return r;
}

/** Vetor horizontal do yaw do Minecraft (0 = sul/+z, 90 = oeste/-x). */
export function direcao(yaw) {
  const r = (yaw * Math.PI) / 180;
  return { x: -Math.sin(r), z: Math.cos(r) };
}

export function querDecolar({ v, pitch, trem, temCombustivel }) {
  return trem === "flutuadores" && temCombustivel && v >= AGUA.V_DECOLA && pitch >= AGUA.PITCH_DECOLA;
}

/** Velocidade vertical para ficar no calado: corrige 30% da diferença por tick. */
export function vySuperficie(y, topoAgua) {
  const alvo = topoAgua - AGUA.CALADO;
  return Math.max(-AGUA.VY_MAX, Math.min(AGUA.VY_MAX, (alvo - y) * 0.3));
}
