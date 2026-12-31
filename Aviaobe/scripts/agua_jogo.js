// Água para os veículos: está na água? onde fica o topo dela?
export const WATER_IDS = new Set(["minecraft:water", "minecraft:flowing_water"]);

// Está tocando a água? (pés ou bloco logo abaixo)
export function isOnWater(plane) {
  try {
    const loc = plane.location, dim = plane.dimension;
    const fx = Math.floor(loc.x), fy = Math.floor(loc.y), fz = Math.floor(loc.z);
    const feet = dim.getBlock({ x: fx, y: fy, z: fz });
    const below = dim.getBlock({ x: fx, y: fy - 1, z: fz });
    return (!!feet && WATER_IDS.has(feet.typeId)) || (!!below && WATER_IDS.has(below.typeId));
  } catch {
    return false; // chunk descarregado: esperado, sem log
  }
}

// Topo da água na coluna do avião (y do primeiro bloco que não é água acima dela).
export function topoDaAgua(plane) {
  const l = plane.location, dim = plane.dimension;
  const x = Math.floor(l.x), z = Math.floor(l.z);
  let y = Math.floor(l.y);
  const ehAgua = (yy) => WATER_IDS.has(dim.getBlock({ x, y: yy, z })?.typeId);
  if (!ehAgua(y)) { if (!ehAgua(y - 1)) return undefined; y -= 1; }
  for (let i = 0; i < 8 && ehAgua(y + 1); i++) y++;
  return y + 1;
}

