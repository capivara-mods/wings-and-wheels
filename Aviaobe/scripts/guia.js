// Guia do mod: o livro que abre a tela com abas e páginas. Gerado: a tela é a mesma nos nossos quatro mods.
import { ItemStack, system, world } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";

const ITEM = "aviao:guia";
const CHAVE = "aviao.guia"; // começo das chaves no .lang
const TITULO = "§1§g§u§a§a§r"; // invisível: o ui/server_form.json do RP desenha o guia quando vê isto
const RECEBIDO = "guia:recebido"; // marca salva no jogador; cada mod tem a sua
// Clique nestes blocos e bichos com o guia na mão abre só a tela deles.
const COM_TELA = /^(elev:painel|(org|aviao|moch|adp):.*)$|(chest|barrel)$/;

const abertos = new Set();
const cliques = new Map();

function avisa(onde, e) {
  console.warn(`[${ITEM}] ${onde}: ${e?.message ?? e}`);
}

export function darGuia(player) {
  const sobra = player.getComponent("minecraft:inventory").container.addItem(new ItemStack(ITEM, 1));
  if (sobra) player.dimension.spawnItem(sobra, player.location);
  player.sendMessage({ translate: `${CHAVE}.recebido` });
}

async function abrir(player) {
  const { id } = player;
  if (abertos.has(id) || system.currentTick - (cliques.get(id) ?? -100) <= 2) return;
  abertos.add(id);
  try {
    // As abas e as páginas são do RP. O texto e o botão só aparecem se outro pacote trocar a tela.
    await new ActionFormData()
      .title({ rawtext: [{ text: TITULO }, { translate: `${CHAVE}.titulo` }] })
      .body({ translate: `${CHAVE}.aviso` })
      .button({ translate: `${CHAVE}.fechar` })
      .show(player);
  } catch (e) {
    avisa("abrir", e);
  } finally {
    abertos.delete(id);
  }
}

system.beforeEvents.startup.subscribe(({ itemComponentRegistry }) => {
  itemComponentRegistry.registerCustomComponent(ITEM, {
    onUse({ source }) {
      system.run(() => { if (source.isValid) abrir(source); });
    },
  });
});

const anotaClique = ({ player, block, target }) => {
  if (COM_TELA.test((block ?? target).typeId)) cliques.set(player.id, system.currentTick);
};
world.beforeEvents.playerInteractWithBlock.subscribe(anotaClique);
world.beforeEvents.playerInteractWithEntity.subscribe(anotaClique);
world.afterEvents.playerLeave.subscribe(({ playerId }) => cliques.delete(playerId));

// Todo jogador ganha um guia na primeira vez que entra com o mod instalado.
world.afterEvents.playerSpawn.subscribe(({ player, initialSpawn }) => {
  if (!initialSpawn) return;
  system.runTimeout(() => {
    try {
      if (!player.isValid || player.getDynamicProperty(RECEBIDO)) return;
      darGuia(player);
      player.setDynamicProperty(RECEBIDO, true);
    } catch (e) {
      avisa("entrega", e);
    }
  }, 40);
});
