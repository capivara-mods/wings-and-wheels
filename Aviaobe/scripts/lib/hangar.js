// Hangar de Montagem: 2 blocos (metade 0 = mesa, 1 = aberta). Sem @minecraft/server.
// A direção é o minecraft:cardinal_direction do bloco: para onde a frente aponta
// (y_rotation_offset 180: aponta para quem colocou). O modelo é desenhado com a
// frente para o norte e a metade aberta no +x; girar a frente gira o +x junto.

export const DIRECOES = ["north", "south", "east", "west"];

const LADO = {
  north: { x: 1, z: 0 },
  south: { x: -1, z: 0 },
  west: { x: 0, z: -1 },
  east: { x: 0, z: 1 },
};

/** Para que lado (a partir da mesa) fica a metade aberta. */
export function ladoAberto(direcao) {
  return LADO[direcao] ?? LADO.north;
}

/** Posição da outra metade: da mesa (0) para a aberta (1) e vice-versa. */
export function outraMetade(pos, metade, direcao) {
  const l = ladoAberto(direcao);
  const s = metade === 0 ? 1 : -1;
  return { x: pos.x + s * l.x, y: pos.y, z: pos.z + s * l.z };
}
