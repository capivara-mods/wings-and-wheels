#!/usr/bin/env python3
"""Teco-teco: as 8 entidades (uma por madeira), os itens, a aparência no cliente,
as poses de chão/voo e o controlador de partes. O voo é todo do script
(scripts/lib/decolagem.js + main.js); a pose de voo vem da propriedade aviao:voando.

Uso: python3 tools/gerar_aviao.py
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from gerar_veiculos_pack import BP, DUR_MAX, BAU, cor, entidade, escrever  # noqa: E402

# O avião é um só (plane_oak). Os outros sete ids eram as madeiras: continuam existindo para quem já tem um,
# com o mesmo modelo e, sem corante, a cor mais próxima da que tinham (COR_DE_FABRICA em scripts/lib/cores.js).
IDS = {'plane_oak': 0, 'plane': 15, 'plane_spruce': 14, 'plane_birch': 12, 'plane_cherry': 7, 'plane_dark_oak': 13,
       'plane_jungle': 5, 'plane_acacia': 10}
LUGARES = [[0, 0.75, -0.25], [0, 0.75, -1.25]]  # piloto na frente, carona atrás
BOOL = {'type': 'bool', 'default': False}
SYNC = {'type': 'bool', 'default': False, 'client_sync': True}
PROPS = {
    'aviao:bau': BAU,
    'aviao:trem': {'type': 'enum', 'values': ['rodas', 'flutuadores'], 'default': 'rodas', 'client_sync': True},
    'aviao:decola': BOOL,
    'aviao:agua': SYNC,
    'aviao:decolando': BOOL,
    'aviao:turbo': BOOL,
    'aviao:voando': SYNC,
}
# No chão o avião anda como montaria (W/S); no ar quem move é o script.
CHAO = {
    'minecraft:movement': {'value': 0.2}, 'minecraft:movement.basic': {}, 'minecraft:jump.static': {},
    'minecraft:input_ground_controlled': {}, 'minecraft:can_power_jump': {},
    # pulo de força 0: o espaço não desmonta
    'minecraft:horse.jump_strength': {'value': {'range_min': 0, 'range_max': 0}},
    'minecraft:is_tamed': {}, 'minecraft:behavior.player_ride_tamed': {'priority': 1},
    'minecraft:underwater_movement': {'value': 0},
}


def aviao(ident):
    e = entidade(ident, LUGARES, {**PROPS, 'aviao:cor': cor(IDS[ident])}, CHAO, (1.0, 1.5))
    ent = e['minecraft:entity']
    c = ent['components']
    del c['minecraft:knockback_resistance']  # o empuxo é por knockback
    del c['minecraft:pushable']
    c['minecraft:type_family']['family'] = ['aviao_veiculo', 'plane', 'inanimate']
    # No chão com piloto, o script liga o puxar: mob perto vira carona. A montaria fica
    # só nos grupos, que se revezam: tirar um grupo tira o rideable dele, mesmo que a
    # base tenha outro, e aí o clique abriria o baú em vez de montar.
    base = c.pop('minecraft:rideable')
    puxar = dict(base, family_types=['player', 'mob'], pull_in_entities=True, passenger_max_width=1.0)
    ent['component_groups']['aviao:montar'] = {'minecraft:rideable': base}
    ent['component_groups']['aviao:puxar'] = {'minecraft:rideable': puxar}
    ent['events']['minecraft:entity_spawned'] = {'add': {'component_groups': ['aviao:montar']}}
    ent['events']['aviao:puxar_liga'] = {'sequence': [{'remove': {'component_groups': ['aviao:montar']}},
                                                      {'add': {'component_groups': ['aviao:puxar']}}]}
    ent['events']['aviao:puxar_desliga'] = {'sequence': [{'remove': {'component_groups': ['aviao:puxar']}},
                                                         {'add': {'component_groups': ['aviao:montar']}}]}
    return e


def item(ident):
    return {'format_version': '1.21.90', 'minecraft:item': {
        'description': {'identifier': f'aviao:{ident}', 'menu_category': {'category': 'equipment' if ident == 'plane_oak' else 'none'}},
        'components': {'minecraft:icon': 'aviao', 'minecraft:display_name': {'value': f'aviao.item.{ident}'},
                       'minecraft:max_stack_size': 1,
                       # a barra de durabilidade é o tanque (lib/item_aviao.js: DUR_MAX)
                       'minecraft:durability': {'max_durability': DUR_MAX}, 'aviao:colocar': {}}}}


def main():
    for i in IDS:
        escrever(BP / f'entities/{i}.json', aviao(i))
        escrever(BP / f'items/{i}.json', item(i))
    print(f'{len(IDS)} aviões (entidade e item)')


if __name__ == '__main__':
    main()
