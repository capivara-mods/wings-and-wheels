"""Peças que mais de um veículo usa."""
import math
from kit import *

ACO, ACO_ESC, CROMO = '#8d979f', '#3f454b', '#d9dfe3'
BORRACHA, LATAO, COURO, COURO_ESC = '#24272b', '#c89a3c', '#7a4526', '#54301b'
CREME, MARINHO = '#efe6cf', '#22324f'
FAROL, VERM_LUZ, VERDE_LUZ, AMBAR = luz('#fff0b0'), luz('#ff4433'), luz('#4dff88'), luz('#ffae3b')
# Corante -> (nome, pintura, tom de contraste, filete). Vale para os cinco veículos; sem corante, cada um tem a pintura de fábrica.
CLARO, OURO, RUBRO = '#f6efdc', '#d9a52e', '#c23a30'
CORANTES = dict(white=('Branco', '#f0f2f1', MARINHO, RUBRO), orange=('Laranja', '#ee7a22', MARINHO, CLARO),
                magenta=('Magenta', '#c04fb7', '#3a1f45', CLARO), light_blue=('Azul-claro', '#42b2dc', MARINHO, CLARO), yellow=('Amarelo', '#fbd63a', '#2b2e33', CLARO),
                lime=('Verde-limão', '#83c526', '#22402a', CLARO), pink=('Rosa', '#f08cad', '#5a2745', CLARO), gray=('Cinza', '#50585c', CLARO, '#e07a24'),
                silver=('Cinza-claro', '#a5a8a4', '#2f363c', '#2a62a8'), cyan=('Ciano', '#189a9c', '#123640', CLARO), purple=('Roxo', '#8436b2', '#26163a', OURO),
                blue=('Azul', '#3b46ad', CLARO, OURO), brown=('Marrom', '#825434', CLARO, OURO), green=('Verde', '#5d7a1c', CLARO, OURO),
                red=('Vermelho', '#b12f28', '#2a2226', CLARO), black=('Preto', '#24252b', RUBRO, OURO))
PALIDAS = ('white', 'silver')     # somem na lona creme: o destaque vira o filete


def escuro(cor):
    """Tom de contraste, sempre escuro."""
    b = CORANTES[cor][2]
    return mul(hx(CORANTES[cor][1]), .42) if b in (CLARO, RUBRO) else b


VIDRO = (176, 220, 240, 70)
BRILHO = (236, 250, 255, 135)


def vidro(x, y, z):
    """Vidro com dois reflexos em diagonal."""
    k = (x + y * 1 + z) % 31
    return BRILHO if k in (3, 4, 5, 8) else VIDRO


def vidro_placa(cor_borda=None):
    def f(face, u, v, w, h):
        if face[0] not in 'ns':
            return cor_borda or VIDRO
        if cor_borda and (u in (0, w - 1) or v in (0, h - 1)):
            return (*hx(cor_borda), 255)
        return BRILHO if (u + v) % 13 in (3, 4, 7) else VIDRO
    return f


def anel(a, b, passo=2):
    """Listras ao longo da barra (mola, haste, corda)."""
    return lambda f, u, v, w, h: (a if ((u if f in ('east', 'west') else v) // passo) % 2 else b)


def corda(f, u, v, w, h):
    return '#cdb684' if (u + v) % 3 else '#a3895a'


def roda(o, lado, cx, cy, cz, r, esp, aro, cubo=LATAO, tala=True, raios=0):
    """Roda deitada no eixo x. lado = +1 (direita) ou -1: a calota fica para fora."""
    def pneu(x, y, z):
        d = math.hypot(y + .5 - cy, z + .5 - cz)
        a = math.degrees(math.atan2(y + .5 - cy, z + .5 - cz)) + 360
        c = hx(BORRACHA)
        if d > r - 1.1 and tala:                       # garras
            return mul(c, 1.75 if int(a / (360 / (r * 2))) % 2 else .8)
        return mul(c, 1.35 if d > r - 2 else 1.0)
    o.disco('x', cx, cy, cz, r, esp, pneu)
    fora = cx + esp - 1 if lado > 0 else cx
    ra = r * .62
    for k in [k for k in o.v if k[0] == fora and math.hypot(k[1] + .5 - cy, k[2] + .5 - cz) <= ra]:
        d = math.hypot(k[1] + .5 - cy, k[2] + .5 - cz)
        a = (math.degrees(math.atan2(k[1] + .5 - cy, k[2] + .5 - cz)) + 360) % 360
        vazio = raios and 1.6 < d < ra - 1.1 and (a % (360 / raios)) > 180 / raios
        o.v[k] = mul(hx(aro), .32) if vazio else hx(aro) if d < ra - 1 else mul(hx(aro), 1.15)
    f2 = fora + lado
    o.disco('x', f2, cy, cz, 1.6, 1, lambda *k: hx(cubo))


def bau(o, x, y, z, w, h, d, tampa=4):
    """Baú de viagem: madeira, cantoneiras e cintas de couro."""
    def cor(i, j, k):
        c = hx('#a8742f' if j < y + h - tampa else '#b98339')
        if j == y + h - tampa: return hx('#4a3115')
        borda = (i in (x, x + w - 1)) + (j in (y, y + h - 1)) + (k in (z, z + d - 1))
        if borda >= 2: return mul(hx('#6b4a20'), 1.0)
        if (j - y) % 3 == 0: c = mul(c, .86)
        if (i - x) in (2, w - 3): return hx(COURO_ESC)
        return mul(c, 1 + .08 * rnd(i // 3, j, k // 3))
    o.cx(x, y, z, w, h, d, cor)
    m = x + w // 2 - 1
    o.cx(m, y + h - tampa - 2, z + d, 2, 3, 1, lambda *k: hx(LATAO))


def estofado(cor, vivo=None):
    """Gomos de estofado."""
    c = hx(cor)
    return lambda x, y, z: mul(c, .84 if (x % 3 == 0) else 1.06 if x % 3 == 1 else 1)


def banco(o, cx, y, z, w=7, enc=10, cor=COURO, vivo='#b98a4a', cabeca=True):
    """Banco concha: y = topo do assento, z = frente do assento."""
    x = cx - w // 2 - (w % 2)
    e = estofado(cor)
    o.cx(x, y - 2, z, w, 2, 7, e)
    o.cx(x, y, z + 6, w, enc, 2, e)
    for q in (x - 1, x + w):
        o.cx(q, y - 2, z + 1, 1, 4, 6, liso(mul(hx(cor), .7)))
        o.cx(q, y, z + 6, 1, enc - 2, 2, liso(mul(hx(cor), .7)))
    o.cx(x, y + enc - 1, z + 6, w, 1, 2, liso(vivo))
    if cabeca:
        o.cx(x + 1, y + enc + 1, z + 6, w - 2, 3, 2, e)
        o.cx(x + 2, y + enc, z + 6, 1, 1, 1, liso(CROMO)); o.cx(x + w - 3, y + enc, z + 6, 1, 1, 1, liso(CROMO))


def volante(o, c, r, cor, incl=25, n=10):
    """Aro de volante feito de barrinhas, no plano inclinado."""
    s, k = math.sin(math.radians(incl)), math.cos(math.radians(incl))
    P = [[c[0] + r * math.cos(t), c[1] + r * math.sin(t) * k, c[2] - r * math.sin(t) * s] for t in (2 * math.pi * i / n for i in range(n + 1))]
    o.cano(P, .9, cor)
    for i in (0, n // 2, round(n * .75)):
        o.barra(c, P[i], .7, CROMO)
    o.placa([c[0] - 1, c[1] - 1, c[2] - .5], [2, 2, 1], CROMO, [-incl, 0, 0], c)
