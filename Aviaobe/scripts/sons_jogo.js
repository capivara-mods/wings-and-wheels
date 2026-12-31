// Sons dos veículos: toca o que lib/sons.js decide. Só veículo com piloto faz som.
// Cada trecho vai por player.playSound, jogador a jogador: quem está montado ouve a
// versão de cabine (sem posição, mais baixa); quem está perto ouve a de fora, no
// lugar do veículo, e só os MAX_FORA veículos mais próximos.
//   scriptevent aviao:som        -> mostra o volume geral
//   scriptevent aviao:som 0,5    -> volume geral (0 = mudo, 1 = normal)
import * as mc from "@minecraft/server";
import { tipoDe } from "./lib/veiculos.js";
import { PERFIL, CABINE, volumeCabine, passoSom, ouvintes, medir, lerVolume } from "./lib/sons.js";
import { pilotoDe } from "./tela_jogo.js";
import { temCombustivel } from "./combustivel_jogo.js";
import { log } from "./lib/log.js";

const P_VOLUME = "aviao:som_volume";
const SUBINDO = 1; // blocos/s para cima que já contam como "subindo" (girocóptero)

const sons = new Map(); // veículo id -> estado do passoSom
const medidas = new Map(); // veículo id -> medida de velocidade
const montou = new Map(); // jogador id -> { v: veículo id, tick } (o motor baixa com o tempo montado)
let geral;

function volumeGeral() {
  if (geral === undefined) {
    try { geral = lerVolume(String(mc.world.getDynamicProperty(P_VOLUME) ?? "1")) ?? 1; } catch { return 1; }
  }
  return geral;
}

const lugar = (e) => {
  const l = e.location;
  return { x: l.x, y: l.y, z: l.z, dim: e.dimension.id };
};

// O buggy não tem aviao:agua, nem a lancha aviao:queimando: propriedade que falta vale undefined.
const prop = (v, nome) => {
  try { return v.getProperty(nome); } catch { return undefined; }
};

function estadoDe(v, tipo, m) {
  const naAgua = prop(v, "aviao:agua") === true;
  return {
    vel: m.vel,
    subindo: m.vy > SUBINDO,
    planeio: tipo === "lancha" ? prop(v, "aviao:planeio") ?? 0 : 0,
    queimando: tipo === "balao" && prop(v, "aviao:queimando") === true,
    noAr: !v.isOnGround && !naAgua,
    temCombustivel: temCombustivel(v),
  };
}

function passo() {
  const vol = volumeGeral();
  if (vol <= 0) { sons.clear(); medidas.clear(); montou.clear(); return; }
  const agora = mc.system.currentTick;
  const porId = new Map(); // jogador id -> Player
  const jogadores = [];
  const ativos = new Map(); // veículo id -> { id, v, tipo, pos, alcance }
  for (const p of mc.world.getPlayers()) {
    const v = p.getComponent("minecraft:riding")?.entityRidingOn;
    const tipo = v?.isValid ? tipoDe(v.typeId) : undefined;
    porId.set(p.id, p);
    jogadores.push({ id: p.id, pos: lugar(p), veiculoId: tipo ? v.id : undefined });
    if (!tipo) montou.delete(p.id);
    else if (montou.get(p.id)?.v !== v.id) montou.set(p.id, { v: v.id, tick: agora });
    if (tipo && !ativos.has(v.id) && pilotoDe(v)?.id === p.id) {
      ativos.set(v.id, { id: v.id, v, tipo, pos: lugar(v), alcance: PERFIL[tipo].alcance });
    }
  }
  for (const id of montou.keys()) if (!porId.has(id)) montou.delete(id); // saiu do jogo
  for (const id of sons.keys()) if (!ativos.has(id)) { sons.delete(id); medidas.delete(id); }
  const lista = [...ativos.values()];
  for (const a of lista) {
    try {
      const m = medir(medidas.get(a.id), a.pos, agora);
      medidas.set(a.id, m);
      const r = passoSom(sons.get(a.id), { tipo: a.tipo, estado: estadoDe(a.v, a.tipo, m), agora });
      sons.set(a.id, r.est);
      for (const s of r.tocar) {
        for (const o of ouvintes({ veiculo: a, ativos: lista, jogadores, soCabine: s.soCabine })) {
          const p = porId.get(o.id);
          if (o.cabine) p.playSound(s.id + CABINE, { pitch: s.pitch, volume: s.volume * volumeCabine(a.tipo, agora - montou.get(o.id).tick) * vol });
          else p.playSound(s.id, { location: a.v.location, pitch: s.pitch, volume: s.volume * vol });
        }
      }
    } catch (e) {
      log("som do veículo", e);
    }
  }
}

export function instalarSons() {
  mc.system.runInterval(() => {
    try { passo(); } catch (e) { log("sons", e); }
  }, 1);

  mc.system.afterEvents.scriptEventReceive.subscribe((ev) => {
    if (ev.id !== "aviao:som") return;
    try {
      const msg = (ev.message ?? "").trim();
      if (msg) {
        const n = lerVolume(msg);
        if (n === undefined) return mc.world.sendMessage({ translate: "aviao.msg.volume_invalido", with: [msg] });
        mc.world.setDynamicProperty(P_VOLUME, String(n));
        geral = n;
      }
      mc.world.sendMessage({ translate: "aviao.msg.volume", with: [String(volumeGeral())] });
    } catch (e) {
      log("aviao:som", e);
    }
  });
}
