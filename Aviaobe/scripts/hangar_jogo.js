// Hangar de Montagem: o item coloca a mesa (metade 0) e este script põe a metade
// aberta (1) ao lado; quebrar qualquer metade tira a outra e devolve 1 item.
import * as mc from "@minecraft/server";
import { outraMetade } from "./lib/hangar.js";
import { log } from "./lib/log.js";

const ID = "aviao:hangar";
const DIR = "minecraft:cardinal_direction";
const METADE = "aviao:metade";

const criativo = (p) => p?.getGameMode?.() === mc.GameMode.Creative;
const devolver = (dim, pos) => dim.spawnItem(new mc.ItemStack(ID, 1), { x: pos.x + 0.5, y: pos.y + 0.5, z: pos.z + 0.5 });

export function instalarHangar() {
  mc.world.afterEvents.playerPlaceBlock.subscribe((ev) => {
    try {
      const b = ev.block;
      if (b.typeId !== ID || b.permutation.getState(METADE) !== 0) return;
      const dir = b.permutation.getState(DIR);
      const pos = outraMetade(b.location, 0, dir);
      const lado = b.dimension.getBlock(pos);
      if (!lado || !(lado.isAir || lado.isLiquid)) {
        b.setType("minecraft:air");
        if (!criativo(ev.player)) devolver(b.dimension, b.location);
        ev.player.onScreenDisplay.setActionBar({ translate: "aviao.barra.hangar_sem_espaco" });
        return;
      }
      lado.setPermutation(mc.BlockPermutation.resolve(ID, { [METADE]: 1, [DIR]: dir }));
    } catch (e) {
      log("colocar hangar", e);
    }
  });

  mc.world.afterEvents.playerBreakBlock.subscribe((ev) => {
    try {
      const perm = ev.brokenBlockPermutation;
      if (perm.type.id !== ID) return;
      const pos = outraMetade(ev.block.location, perm.getState(METADE), perm.getState(DIR));
      const outra = ev.dimension.getBlock(pos);
      if (outra?.typeId === ID) outra.setType("minecraft:air");
      if (!criativo(ev.player)) devolver(ev.dimension, ev.block.location);
    } catch (e) {
      log("quebrar hangar", e);
    }
  });
}
