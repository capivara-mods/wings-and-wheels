#!/usr/bin/env python3
"""Gera os arquivos de pack dos veículos: entidade, item e a entrada no item_texture.json.
A aparência (modelo, cores, luzes) sai de tools/gerar_modelos.py e as receitas de tools/gerar_crafts.py.

Uso: python3 tools/gerar_veiculos_pack.py
Posições de banco em blocos: o modelo aponta o nariz para -z em pixels, e a
entidade tem a frente em +z, então z_entidade = -z_modelo/16 (o mesmo do avião).
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BP, RP = ROOT / 'Aviaobe', ROOT / 'Aviaore'
DUR_MAX = 1201  # lib/item_aviao.js


def escrever(caminho, dados):
    caminho.parent.mkdir(parents=True, exist_ok=True)
    caminho.write_text(json.dumps(dados, indent=2, ensure_ascii=False) + '\n')


def assentos(posicoes):
    n = len(posicoes)
    return [{'position': p, 'min_rider_count': 0 if i == 0 else i, 'max_rider_count': n}
            for i, p in enumerate(posicoes)]


def entidade(nome, lugares, props, comps_extra, colisao):
    ident = f'aviao:{nome}'
    sensor = {'triggers': [
        {'on_damage': {'filters': {'test': 'rider_count', 'operator': '>', 'value': 0}}, 'deals_damage': 'no'},
        # só golpe de jogador quebra: queda, lava ou mob não (o vazio caindo quebrava)
        {'on_damage': {'filters': {'all_of': [
            {'test': 'rider_count', 'operator': '==', 'value': 0},
            {'test': 'is_family', 'subject': 'other', 'value': 'player'}]}, 'event': 'aviao:quebrar'},
         'deals_damage': 'no'},
        {'cause': 'all', 'deals_damage': 'no'}]}
    comps = {
        'minecraft:type_family': {'family': ['aviao_veiculo', nome, 'inanimate']},
        'minecraft:collision_box': {'width': colisao[0], 'height': colisao[1]},
        'minecraft:health': {'value': 50, 'max': 50},
        'minecraft:damage_sensor': sensor,
        'minecraft:knockback_resistance': {'value': 1.0},
        'minecraft:pushable': {'is_pushable': False, 'is_pushable_by_piston': False},
        'minecraft:physics': {},
        'minecraft:persistent': {},
        'minecraft:nameable': {'allow_name_tag_renaming': False, 'always_show': False},
        # agachado, o clique pula a montaria e abre este baú; um minecraft:interact aqui engole o clique
        'minecraft:inventory': {'private': False, 'inventory_size': 27, 'container_type': 'container'},
        'minecraft:rideable': {'seat_count': len(lugares), 'controlling_seat': 0, 'crouching_skip_interact': True,
                               'pull_in_entities': False, 'family_types': ['player'],
                               'interact_text': 'action.interact.mount', 'seats': assentos(lugares)},
        'minecraft:buoyant': {'base_buoyancy': 1.0, 'apply_gravity': False, 'can_auto_step_from_liquid': True,
                              'movement_type': 'none', 'liquid_blocks': ['minecraft:water', 'minecraft:flowing_water']},
        **comps_extra,
    }
    return {'format_version': '1.26.0', 'minecraft:entity': {
        'description': {'identifier': ident, 'is_spawnable': False, 'is_summonable': True, 'is_experimental': False,
                        'properties': props},
        'component_groups': {
            'aviao:quebrar': {
                'minecraft:transformation': {'into': f'{ident}<despawn>', 'delay': 0.1, 'drop_inventory': True},
                'minecraft:damage_sensor': {'triggers': [{'cause': 'all', 'deals_damage': 'no'}]}},
            'despawn': {'minecraft:instant_despawn': {}}},
        'components': comps,
        'events': {'aviao:quebrar': {'add': {'component_groups': ['aviao:quebrar']}},
                   'despawn': {'add': {'component_groups': ['despawn']}}}}}


BAU = {'type': 'bool', 'default': False, 'client_sync': True}


def cor(fabrica=0):
    """Pintura: 0 é a de fábrica, 1 a 16 são os corantes (scripts/lib/cores.js)."""
    return {'type': 'int', 'range': [0, 16], 'default': fabrica, 'client_sync': True}


GIRO = entidade(
    'girocoptero',
    # piloto na frente à esquerda; carona ao lado; 2 atrás
    [[0.34, 0.45, 0.69], [-0.34, 0.45, 0.69], [0.34, 0.45, -0.31], [-0.34, 0.45, -0.31]],
    {'aviao:bau': BAU, 'aviao:cor': cor(),
     'aviao:trem': {'type': 'enum', 'values': ['rodas', 'flutuadores'], 'default': 'rodas', 'client_sync': True},
     'aviao:agua': {'type': 'bool', 'default': False, 'client_sync': True}},
    # Montaria com pulo próprio de força 0, como o avião: sem isso o espaço desmonta.
    # movement 0: o jogo não anda com ele; quem move é o script.
    {'minecraft:movement': {'value': 0.0}, 'minecraft:underwater_movement': {'value': 0},
     'minecraft:movement.basic': {}, 'minecraft:jump.static': {},
     'minecraft:input_ground_controlled': {}, 'minecraft:can_power_jump': {},
     'minecraft:horse.jump_strength': {'value': {'range_min': 0, 'range_max': 0}},
     'minecraft:is_tamed': {}, 'minecraft:behavior.player_ride_tamed': {'priority': 1}},
    (2.2, 2.0))

LANCHA = entidade(
    'lancha',
    [[0.41, 0.31, -0.16], [-0.41, 0.31, -0.16]],   # piloto à esquerda, carona à direita
    {'aviao:bau': BAU, 'aviao:cor': cor(),
     'aviao:turbo': {'type': 'bool', 'default': False},
     'aviao:agua': {'type': 'bool', 'default': False, 'client_sync': True},
     'aviao:planeio': {'type': 'int', 'range': [0, 3], 'default': 0, 'client_sync': True},
     'aviao:curva': {'type': 'int', 'range': [-2, 2], 'default': 0, 'client_sync': True}},
    # Montaria com pulo próprio de força 0, como o avião: sem isso o espaço desmonta.
    # movement 0: o jogo não anda com ele; quem move é o script.
    {'minecraft:movement': {'value': 0.0}, 'minecraft:underwater_movement': {'value': 0},
     'minecraft:movement.basic': {}, 'minecraft:jump.static': {},
     'minecraft:input_ground_controlled': {}, 'minecraft:can_power_jump': {},
     'minecraft:horse.jump_strength': {'value': {'range_min': 0, 'range_max': 0}},
     'minecraft:is_tamed': {}, 'minecraft:behavior.player_ride_tamed': {'priority': 1}},
    (1.8, 1.0))

BALAO = entidade(
    'balao',
    [[0, 0.18, 0.34], [0.85, 0.18, 0.34], [-0.85, 0.18, 0.34],
     [0.85, 0.56, -0.78], [0, 0.56, -0.78], [-0.85, 0.56, -0.78]],   # piloto no meio da frente; banco de trás num degrau
    {'aviao:bau': BAU, 'aviao:cor': cor(),
     'aviao:agua': {'type': 'bool', 'default': False, 'client_sync': True},
     'aviao:queimando': {'type': 'bool', 'default': False, 'client_sync': True}},
    # Montaria com pulo próprio de força 0, como o girocóptero: sem isso o espaço desmonta.
    # movement 0: o jogo não anda com ele; quem move é o script.
    {'minecraft:movement': {'value': 0.0}, 'minecraft:underwater_movement': {'value': 0},
     'minecraft:movement.basic': {}, 'minecraft:jump.static': {},
     'minecraft:input_ground_controlled': {}, 'minecraft:can_power_jump': {},
     'minecraft:horse.jump_strength': {'value': {'range_min': 0, 'range_max': 0}},
     'minecraft:is_tamed': {}, 'minecraft:behavior.player_ride_tamed': {'priority': 1}},
    (3.0, 1.4))

BUGGY = entidade(
    'buggy',
    [[0.28, 0.3, 0.28], [-0.28, 0.3, 0.28]],
    {'aviao:bau': BAU, 'aviao:cor': cor()},
    {'minecraft:movement': {'value': 0.29}, 'minecraft:movement.basic': {}, 'minecraft:jump.static': {},
     'minecraft:input_ground_controlled': {}, 'minecraft:behavior.player_ride_tamed': {'priority': 1},
     'minecraft:is_tamed': {}, 'minecraft:underwater_movement': {'value': 0.05},
     'minecraft:variable_max_auto_step': {'base_value': 1.0625, 'controlled_value': 1.0625, 'jump_prevented_value': 1.0625}},
    (1.8, 1.6))


def item(nome, menu='equipment'):
    return {'format_version': '1.21.90', 'minecraft:item': {
        'description': {'identifier': f'aviao:{nome}', 'menu_category': {'category': menu}},
        'components': {'minecraft:icon': nome, 'minecraft:display_name': {'value': f'aviao.item.{nome}'},
                       'minecraft:max_stack_size': 1, 'minecraft:durability': {'max_durability': DUR_MAX},
                       'aviao:colocar': {},
                       # lancha: mirar na água conta como clicar no bloco de água (como o barco do jogo)
                       **({'minecraft:liquid_clipped': True} if nome == 'lancha' else {})}}}


# Girocóptero e lancha são movidos pelo script: sem resistência a knockback.
del GIRO['minecraft:entity']['components']['minecraft:knockback_resistance']
del LANCHA['minecraft:entity']['components']['minecraft:knockback_resistance']
del BALAO['minecraft:entity']['components']['minecraft:knockback_resistance']


def main():
    escrever(BP / 'entities/girocoptero.json', GIRO)
    escrever(BP / 'entities/buggy.json', BUGGY)
    escrever(BP / 'entities/lancha.json', LANCHA)
    escrever(BP / 'entities/balao.json', BALAO)
    # caixa invisível que leva a bagagem para a estrutura salva; vive menos de um tick (scripts/carga_jogo.js)
    escrever(BP / 'entities/bagagem.json', {'format_version': '1.21.0', 'minecraft:entity': {
        'description': {'identifier': 'aviao:bagagem', 'is_spawnable': False, 'is_summonable': True},
        'components': {
            'minecraft:type_family': {'family': ['aviao_bagagem']},
            'minecraft:collision_box': {'width': 0.2, 'height': 0.2},
            'minecraft:physics': {'has_gravity': False, 'has_collision': False},
            'minecraft:persistent': {},
            'minecraft:damage_sensor': {'triggers': [{'cause': 'all', 'deals_damage': 'no'}]},
            'minecraft:inventory': {'container_type': 'container', 'inventory_size': 27, 'private': True}}}})
    for n in ('girocoptero', 'buggy', 'lancha', 'balao'):
        escrever(BP / f'items/{n}.json', item(n))
    # Motor Turbo: espaço 3 da tela (avião e lancha): libera a tabela turbo da hotbar, até 2,0x
    escrever(BP / 'items/motor_turbo.json', {'format_version': '1.21.90', 'minecraft:item': {
        'description': {'identifier': 'aviao:motor_turbo', 'menu_category': {'category': 'equipment'}},
        'components': {'minecraft:icon': 'aviao_motor_turbo', 'minecraft:display_name': {'value': 'aviao.item.motor_turbo'},
                       'minecraft:max_stack_size': 1}}})
    p = RP / 'textures/item_texture.json'
    tex = json.loads(p.read_text())
    for n in ('aviao', 'girocoptero', 'buggy', 'lancha', 'balao', 'aviao_motor_turbo'):
        tex['texture_data'][n] = {'textures': f'textures/items/{n}'}
    escrever(p, tex)
    print('pack do girocóptero e do buggy gerado (receitas: tools/gerar_crafts.py)')


if __name__ == '__main__':
    main()
