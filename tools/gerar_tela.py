#!/usr/bin/env python3
"""Gera Aviaore/ui/chest_screen.json: o desenho da tela do avião.

Convive com a mochila e o foguete de outro add-on: insere o próprio painel em
small_chest_panel e, nos títulos de avião, zera os painéis deles.
Uso: python3 tools/gerar_tela.py
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
# título -> tipo de tela (cada tipo mostra só os espaços que usa)
# veículo -> tipo de tela, na ordem de scripts/lib/titulos.js (o título é §r§0§<hex da posição>)
VEICULOS = [(f"aviao:{p}", "aviao") for p in ["plane", "plane_oak", "plane_spruce", "plane_birch", "plane_cherry",
                                             "plane_dark_oak", "plane_jungle", "plane_acacia"]] + [
    ("aviao:girocoptero", "giro"), ("aviao:buggy", "buggy"), ("aviao:lancha", "lancha"), ("aviao:balao", "balao")]
TITULOS = {f"§r§0§{'0123456789abcdef'[i]}": (ident, tipo) for i, (ident, tipo) in enumerate(VEICULOS)}
# tipo -> espaços da fileira de cima: (índice do container, chave do rótulo). O Combustível (2) fica no painel ao lado.
_BAU, _TREM, _TURBO, _TINTA = ((0, "aviao.tela.bau"), (1, "aviao.tela.trem"), (3, "aviao.tela.turbo"), (5, "aviao.tela.tinta"))
ESPACOS = {
    "aviao": [_BAU, _TREM, _TURBO, _TINTA], "giro": [_BAU, _TREM, _TINTA], "buggy": [_BAU, _TINTA],
    "lancha": [_BAU, _TURBO, _TINTA], "balao": [_BAU, _TINTA],
}

COR = [0.25, 0.25, 0.25]
X0 = 7            # borda esquerda dos espaços, como no baú do jogo
Y_TITULO = 6
Y_ROTULO = 17
Y_LINHA1 = 27     # baú, pouso, turbo e tinta
Y_BAGAGEM = 49    # 2 fileiras de 9
ALTURA = 177      # baú comum = 166; +11 dos rótulos
PASSO = 34        # distância entre os espaços da fileira de cima (rótulos não grudam)
JANELA = 176      # largura da janela do baú do jogo
VAO = 2           # entre a janela e o painel do combustível
LADO = [38, ALTURA]  # painel do combustível, colado à direita
TUBO = [20, 122]  # tanque de lava; o item que esconde a parte vazia é um quadrado de 128 no centro dele


def label(texto, x, y, escala=1.0):
    d = {"type": "label", "color": COR, "size": ["default", "default"], "text": texto,
         "anchor_from": "top_left", "anchor_to": "top_left", "offset": [x, y]}
    if escala != 1.0:
        d["font_scale_factor"] = escala
    return d


def fila(nome, x, y, indices, modelo, passo):
    return {nome: {
        "type": "stack_panel", "orientation": "horizontal", "size": [passo * len(indices), passo],
        "anchor_from": "top_left", "anchor_to": "top_left", "offset": [x, y],
        "collection_name": "container_items",
        "controls": [{f"s{i}@chest.{modelo}": {"collection_index": i}} for i in indices],
    }}


def slot(tam, fundo):
    return {
        "size": [tam, tam], "$item_collection_name": "container_items",
        "$cell_image_size": [tam, tam], "$item_renderer_panel_size": [tam, tam],
        "$item_renderer_size": [16, 16] if tam >= 16 else [tam, tam], "$item_renderer_offset": [0, 0],
        "$background_images": fundo, "$durability_bar_required": False, "$storage_bar_required": False,
    }


def main():
    ui = {"namespace": "chest"}
    ui["aviao_vazio"] = {"type": "panel", "size": [0, 0]}
    ui["aviao_slot_fundo"] = {"type": "image", "texture": "textures/ui/cell_image", "size": ["100%", "100%"], "layer": 1}
    ui["aviao_slot@common.container_item"] = slot(18, "chest.aviao_slot_fundo")
    # tanque: o item do espaço 4 cobre a parte vazia. Só o tubo recebe o clique (o quadrado de 128 passaria por
    # cima da bagagem); a imagem maior é só desenho.
    medidor = slot(18, "chest.aviao_vazio")
    medidor["size"] = medidor["$cell_image_size"] = medidor["$item_renderer_panel_size"] = TUBO
    medidor["$item_renderer_size"] = [128, 128]
    medidor["$stack_count_required"] = False
    ui["aviao_medidor@common.container_item"] = medidor

    # a lava do próprio jogo por trás do tubo: 32 quadros lado a lado, porque o flip_book anda para a direita
    ui["aviao_lava_anim"] = {"anim_type": "flip_book", "initial_uv": [0, 0], "frame_count": 32, "frame_step": 16,
                             "fps": 2, "easing": "linear"}

    # painel ao lado, igual em todos: gota, tanque e o espaço do Combustível na linha da hotbar
    xt, yt = (LADO[0] - TUBO[0]) // 2, 22
    canto = {"anchor_from": "top_left", "anchor_to": "top_left"}
    tubo = fila("f_medidor", xt, yt, [4], "aviao_medidor", 18)
    tubo["f_medidor"].update(size=TUBO, layer=2)
    ui["aviao_combustivel"] = {
        "type": "panel", "size": LADO, **canto, "offset": [JANELA + VAO, 0],
        "controls": [
            {"common_panel@common.common_panel": {"$show_close_button": False}},
            {"dentro": {"type": "panel", "layer": 5, "controls": [
                {"gota": {"type": "image", "texture": "textures/ui/aviao_gota", "size": [9, 11], **canto, "offset": [15, 7]}},
                {"lava": {"type": "image", "texture": "textures/ui/aviao_lava", "size": [16, 112], **canto,
                          "offset": [xt + 2, yt + 5], "layer": 1, "uv": "@chest.aviao_lava_anim", "uv_size": [16, 112]}},
                tubo,
                # acima do item (camada 7 dentro do espaço) e abaixo do texto de ajuda (29)
                {"vidro": {"type": "image", "texture": "textures/ui/aviao_tanque", "size": TUBO, **canto,
                           "offset": [xt, yt], "layer": 14}},
                fila("f_2", (LADO[0] - 18) // 2, 152, [2], "aviao_slot", 18),
            ]}},
        ],
    }

    for tipo, espacos in ESPACOS.items():
        topo = [{"titulo": label("$aviao_nome", X0 + 1, Y_TITULO)}]
        for k, (idx, rotulo) in enumerate(espacos):
            topo.append({f"r_{idx}": label(rotulo, X0 + k * PASSO, Y_ROTULO, 0.8)})
            topo.append(fila(f"f_{idx}", X0 + k * PASSO, Y_LINHA1, [idx], "aviao_slot", 18))
        topo += [
            fila("f_bag1", X0, Y_BAGAGEM, list(range(9, 18)), "aviao_slot", 18),
            fila("f_bag2", X0, Y_BAGAGEM + 18, list(range(18, 27)), "aviao_slot", 18),
        ]
        ui[f"aviao_topo_{tipo}"] = {"type": "panel", "size": ["100%", Y_BAGAGEM + 36],
                                    "anchor_from": "top_left", "anchor_to": "top_left",
                                    "collection_name": "container_items", "controls": topo}
        ui[f"aviao_painel_root_{tipo}@common.root_panel"] = {
            # a raiz cobre a janela e o painel: clicar no painel não conta como clicar fora
            "layer": 1, "size": [JANELA + VAO + LADO[0], ALTURA],
            "controls": [
                {"janela": {"type": "panel", "size": [JANELA, ALTURA], "anchor_from": "top_left", "anchor_to": "top_left", "controls": [
                    {"common_panel@common.common_panel": {}}]}},
                {"combustivel@chest.aviao_combustivel": {}},
                {"chest_panel": {"type": "panel", "layer": 5, "size": [JANELA, ALTURA], "anchor_from": "top_left", "anchor_to": "top_left", "controls": [
                    {f"topo@chest.aviao_topo_{tipo}": {}},
                    {"inventory_panel_bottom_half_with_label@common.inventory_panel_bottom_half_with_label": {}},
                    {"hotbar_grid@common.hotbar_grid_template": {}},
                    {"inventory_take_progress_icon_button@common.inventory_take_progress_icon_button": {}},
                    {"flying_item_renderer@common.flying_item_renderer": {"layer": 15}},
                ]}},
                {"inventory_selected_icon_button@common.inventory_selected_icon_button": {}},
                {"gamepad_cursor@common.gamepad_cursor_button": {}},
            ],
        }
    ui["small_chest_panel"] = {
        "$aviao_root_panel|default": "chest.aviao_vazio",
        "modifications": [{"array_name": "controls", "operation": "insert_back",
                           "value": {"aviao_panel@$aviao_root_panel": {}}}],
    }
    ui["small_chest_screen"] = {
        "$aviao_title": "$container_title",
        "modifications": [{"array_name": "variables", "operation": "insert_back", "value": [
            {"requires": f"($aviao_title = '{t}')", "$aviao_root_panel": f"chest.aviao_painel_root_{tipo}",
             "$aviao_nome": f"entity.{ident}.name",
             "$moch_root_panel": "chest.aviao_vazio", "$sols_root_panel": "chest.aviao_vazio"}
            for t, (ident, tipo) in TITULOS.items()]}],
    }
    out = ROOT / "Aviaore/ui/chest_screen.json"
    out.parent.mkdir(exist_ok=True)
    out.write_text(json.dumps(ui, indent=1, ensure_ascii=False) + "\n")
    print(out)


if __name__ == "__main__":
    main()
