// Cor do veículo pelo corante da tela (propriedade aviao:cor). Sem @minecraft/server: roda no Node.

// a posição + 1 é o valor de aviao:cor (0 = pintura de fábrica)
export const CORANTES = ["white", "orange", "magenta", "light_blue", "yellow", "lime", "pink", "gray", "light_gray",
  "cyan", "purple", "blue", "brown", "green", "red", "black"].map((n) => `minecraft:${n}_dye`);

// Sem corante: os aviões antigos de madeira ficam na cor mais próxima; o resto, na de fábrica.
export const COR_DE_FABRICA = {
  "aviao:plane_oak": 0, "aviao:plane_spruce": 14, "aviao:plane_birch": 12, "aviao:plane_cherry": 7,
  "aviao:plane_dark_oak": 13, "aviao:plane_jungle": 5, "aviao:plane_acacia": 10, "aviao:plane": 15,
};

export const ehCorante = (typeId) => CORANTES.includes(typeId);

export const corDe = (corante, veiculoId) =>
  ehCorante(corante) ? CORANTES.indexOf(corante) + 1 : COR_DE_FABRICA[veiculoId] ?? 0;
