"""Hangar de Montagem em cubos (px de modelo, 16 px = 1 bloco), do quadro 10 do canvas.

Frente = norte (z 0). x 0..16 é a metade da mesa, 16..32 a metade aberta.
`MESA` marca o cubo que leva as texturas da mesa de trabalho do jogo.
"""
import random

from PIL import Image

DARKMETAL = ('metal', '#4A5056')
RUBBER = ('rubber', '#26292C')
PROP = ('planks', '#9A6A3A')
IRON = ('metal', '#C9CED2')

AMARELO = ('metal', '#E0A526')
CROMO = ('metal', '#D5DADF')
VERMELHO = ('metal', '#B3312C')
VERM_ESC = ('metal', '#8E2420')
MOTOR = ('metal', '#3E444A')
LARANJA = ('metal', '#FF8A2A')
PEDRA = ('rubber', '#858585')
CABECA = ('planks', '#A88A55')
BIGORNA = ('rubber', '#3F3F46')
PRATELEIRA = ('planks', '#6B4A2B')
MIOLO = ('planks', '#5A3E22')
AZUL = ('metal', '#2E5E9E')
LUZ = ('glow', '#FFE08A')
MESA = 'MESA'


def C(o, s, m, r=None, p=None):
    return {'o': list(o), 's': list(s), 'm': m, 'r': r, 'p': p}


def _px(w, h, fn):
    im = Image.new('RGBA', (w, h))
    p = im.load()
    for y in range(h):
        for x in range(w):
            p[x, y] = fn(x, y)
    return im


def chapa(w, h):
    """Tampo de Chapa de Metal: painéis de 8 px com rebites."""
    rnd = random.Random(7)

    def f(x, y):
        k = 1 + rnd.uniform(-0.03, 0.03)
        c = (184, 192, 198)
        if x % 8 == 0 or y % 8 == 0 or x == w - 1 or y == h - 1:
            c = (150, 159, 166)
        elif x % 8 in (1, 7) and y % 8 in (1, 7):
            c = (88, 96, 104)
        elif x % 8 == 1 or y % 8 == 1:
            c = (206, 213, 218)
        return (*(int(v * k) for v in c), 255)
    return _px(w, h, f)


def faixa(w, h):
    """Faixa de segurança amarela e preta na borda do tampo."""
    return _px(w, h, lambda x, y: ((232, 178, 32, 255) if ((x + y) // 2) % 2 == 0 else (38, 40, 44, 255)))


def planta(w, h):
    """Planta azul com um aviãozinho em linhas brancas."""
    B, L, W = (47, 95, 168, 255), (88, 134, 200, 255), (236, 242, 250, 255)
    aviao = {(4, 1), (4, 2), (4, 3), (4, 4), (4, 5), (1, 2), (2, 2), (3, 2), (5, 2), (6, 2), (7, 2), (3, 5), (5, 5)}
    return _px(w, h, lambda x, y: W if (x, y) in aviao else (L if x in (0, w - 1) or y in (0, h - 1) else B))


def quadro(w, h):
    """Quadro de ferramentas: martelo, chave de boca e serrote."""
    rnd = random.Random(3)
    M, F, E = (122, 84, 46, 255), (205, 211, 216, 255), (74, 80, 86, 255)
    des = {}
    for y in range(2, 7):
        des[(2, y)] = M
    for x in (1, 2, 3):
        des[(x, 1)] = E
    for y in range(1, 7):
        des[(6, y)] = F
    des[(5, 1)] = F; des[(7, 1)] = F; des[(5, 6)] = F; des[(7, 6)] = F
    for i in range(4):
        des[(9, 2 + i)] = F
        if i < 3:
            des[(10, 2 + i)] = F
    des[(9, 1)] = M; des[(10, 1)] = M

    def f(x, y):
        if des.get((x, y)):
            return des[(x, y)]
        k = 1 + rnd.uniform(-0.04, 0.04)
        c = (196, 164, 112) if (x + y) % 2 else (186, 154, 104)
        if x in (0, w - 1) or y in (0, h - 1):
            c = (120, 92, 58)
        return (*(int(v * k) for v in c), 255)
    return _px(w, h, f)


def bigorna(x, z):
    return [C([x, 15, z], [6, 1, 4], BIGORNA), C([x + 1, 16, z + 0.5], [4, 1, 3], BIGORNA),
            C([x + 2, 17, z + 1], [2, 1, 2], BIGORNA), C([x - 1, 18, z], [8, 2, 4], BIGORNA),
            C([x + 7, 19, z + 1], [1, 1, 2], BIGORNA)]


def morsa(x, z):
    return [C([x, 15, z], [3, 2, 4], VERMELHO), C([x, 17, z], [3, 2, 1], VERM_ESC), C([x, 17, z + 3], [3, 2, 1], VERM_ESC),
            C([x + 1, 16, z - 1], [1, 1, 1], CROMO), C([x - 1, 16, z - 1.5], [5, 1, 0.5], CROMO)]


def hangar():
    """Cubos do Hangar 2x1 (32 x 29 x 16 px). Cubo com 'f' tem textura própria por face."""
    c = [C([1, 0, 1], [15, 12, 14], MESA)]  # a mesa de trabalho da receita
    # metade aberta: pés de aço, prateleira, caixa de ferramentas e pneu
    c += [C([29, 0, 1], [2, 12, 2], DARKMETAL), C([29, 0, 13], [2, 12, 2], DARKMETAL),
          C([16, 3, 2], [15, 1, 12], PRATELEIRA), C([29.5, 3, 3], [1, 1, 10], DARKMETAL),
          C([18, 4, 4], [8, 4, 5], VERMELHO), C([18, 8, 4], [8, 1, 5], VERM_ESC), C([21, 9, 6], [2, 1, 1], CROMO),
          C([21.5, 6, 3.7], [1, 2, 0.3], CROMO),
          C([27, 4, 4], [2, 8, 8], RUBBER), C([26.7, 6, 6], [0.3, 4, 4], CROMO)]
    # tampo: miolo com faixa de segurança + Chapa de Metal
    miolo = C([0, 12, 0], [32, 2, 16], MIOLO)
    miolo['f'] = {n: faixa for n in ('north', 'south', 'east', 'west')}
    tampo = C([0, 14, 0], [32, 1, 16], ('metal', '#AEB6BC'))
    tampo['f'] = {'up': chapa}
    c += [miolo, tampo]
    # pórtico: dois pistões e a viga amarela da talha
    for x in (0, 28):
        c += [C([x, 15, 11], [4, 5, 4], PEDRA), C([x, 18, 10.8], [4, 1, 4.4], DARKMETAL),
              C([x + 1, 20, 12], [2, 5, 2], IRON), C([x, 25, 11], [4, 1, 4], CABECA)]
    c += [C([0, 26, 11.5], [32, 3, 3], AMARELO), C([0, 26, 11.3], [1, 3, 3.4], DARKMETAL),
          C([31, 26, 11.3], [1, 3, 3.4], DARKMETAL),
          C([21, 25, 11], [5, 1, 4], DARKMETAL), C([23, 22, 12.5], [1, 3, 1], DARKMETAL), C([22.5, 21, 12], [2, 1, 2], CROMO),
          C([13, 25, 12], [4, 1, 2], LUZ)]
    # motor com hélice pendurado na talha (bloco só gira de 22,5 em 22,5: 67,5)
    c += [C([20, 15, 10], [1, 1, 6], DARKMETAL), C([26, 15, 10], [1, 1, 6], DARKMETAL),
          C([20, 16, 10], [7, 5, 6], MOTOR), C([21, 17, 9.5], [5, 3, 0.5], LARANJA),
          C([20, 21, 11], [2, 1, 4], CROMO), C([25, 21, 11], [2, 1, 4], CROMO),
          C([27, 18, 11], [1, 1, 4], CROMO),
          C([22.5, 17.5, 8.5], [2, 2, 1], CROMO),
          C([22.75, 11.5, 8], [1.5, 14, 0.5], PROP, r=[0, 0, 67.5], p=[23.5, 18.5, 8.25])]
    # bigorna, morsa, planta, chave e almotolia
    c += bigorna(8, 9) + morsa(17, 2)
    pl = C([4, 15, 1], [9, 0.1, 7], ('metal', '#2F5FA8'))
    pl['f'] = {'up': planta}
    c += [pl, C([4, 15, 8], [9, 1, 1], ('metal', '#DCE6F2')),
          C([23, 15, 3], [6, 0.3, 1], CROMO), C([28, 15, 2.5], [2, 0.3, 2], CROMO),
          C([29, 15, 6], [2, 3, 2], AZUL), C([29.5, 18, 6.5], [1, 1, 1], CROMO)]
    qd = C([4, 17, 14.5], [12, 9, 0.5], ('planks', '#7A5C3A'))
    qd['f'] = {'north': quadro}
    c.append(qd)
    return c
