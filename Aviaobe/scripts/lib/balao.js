// Voo do balão (decisões de 2026-11-30): tudo por script.
// Velocidades em blocos por tick. Sem @minecraft/server.
// Altura igual ao girocóptero: espaço liga o queimador e sobe, solto desce devagar.

export const BALAO = {
  VMAX: 0.35, // 7 b/s: mais que correr (5,6), menos que o girocóptero (11)
  VMAX_AGUA: 0.05, // o cesto boiando só arrasta
  ACCEL: 0.004, // ~4 s até o vento cheio
  FREIO: 0.008, // S: fecha a vela, sem ré
  ARRASTO: 0.985, // solto: desliza uns 25 blocos
  GIRO: 2, // graus por tick atrás da câmera (meia-volta em ~4,5 s)
  SOBE: 0.1, // 2 b/s com o queimador (levitação amp 1)
  DESCE: 0.08, // solto: desce devagar (queda lenta)
  AMP_LEVITACAO: 1, // levitação sobe 0,05 × (amp + 1) por tick = 0,1 (o SOBE)
  GASTO_SUBINDO: 1, // segundos de tanque por segundo com o queimador ligado
  GASTO_NO_AR: 0.25, // parado no ar ou andando: o vento é de graça
};

/** Um tick do vento. No chão não anda; sem combustível o W tem meia força. */
export function passoBalao({ v, f, noAr, naAgua, temCombustivel }) {
  if (!noAr && !naAgua) return 0;
  const max = naAgua ? BALAO.VMAX_AGUA : temCombustivel ? BALAO.VMAX : BALAO.VMAX / 2;
  let n;
  if (v > max) n = v * BALAO.ARRASTO;
  else if (f > 0.1) n = Math.min(max, v + BALAO.ACCEL * f);
  else if (f < -0.1) n = Math.max(0, v - BALAO.FREIO);
  else n = v * BALAO.ARRASTO;
  return n < 0.001 ? 0 : n;
}

/** Velocidade vertical do tick, ou null pousado (gravidade/boia normais). */
export function vyBalao({ espaco, noAr, temCombustivel }) {
  if (espaco && temCombustivel) return BALAO.SOBE;
  if (noAr) return -BALAO.DESCE;
  return null;
}

/** Segundos de tanque por segundo. */
export function gastoBalao({ espaco, noAr }) {
  if (espaco) return BALAO.GASTO_SUBINDO;
  return noAr ? BALAO.GASTO_NO_AR : 0;
}
