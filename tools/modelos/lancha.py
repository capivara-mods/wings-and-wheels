import random
from pecas import *

BRANCO, ESTOFO = '#f4f2ea', '#f0e6cf'


def lancha(cor='padrao'):
    AZUL, VERMELHO, FAIXA, CONSOLE = '#1d4f86', '#c8362e', BRANCO, '#16385f'
    if cor != 'padrao':
        AZUL, FAIXA, CONSOLE = CORANTES[cor][1], CORANTES[cor][3], escuro(cor)
        if cor in ('red', 'orange', 'pink', 'magenta', 'purple', 'brown'): VERMELHO = escuro(cor)      # fundo vermelho brigaria com o casco
    v = Veiculo(); c = v.osso('corpo', (0, 6, 0))
    def forma(z):
        """meia-largura no convés, y do fundo e y do convés em cada z."""
        t = max(0, (-8 - z) / 37)
        return 14.2 * (1 - t ** 1.85) - max(0, z - 12) * .06, 11 * max(0, (-18 - z) / 27) ** 2, 13 + 3.6 * t ** 1.4
    teca = lambda x, y, z: mul(hx('#b87a42'), .74 if x % 3 == 0 else (1 + .12 * rnd(x // 3, z // 9)))

    def pele(x, y, z, conv):
        if y >= conv - 1: return hx(CROMO) if y == conv - 1 else teca(x, y, z)
        if y < 4: return mul(hx(VERMELHO), .9)
        if y == 4: return hx(FAIXA)
        ax = abs(x + .5)
        if y == conv - 3 and z < 24: return hx(FAIXA)
        return liso(AZUL)(x, y, z)
    for z in range(-45, 28):
        hw, yb, yt = forma(z + .5)
        conv = round(yt)
        for y in range(math.floor(yb), conv + 1):
            k = (y + .5 - yb)
            w = min(hw * (.80 + .20 * min(1, y / conv) ** 1.5), 1 + k * (3.4 if z > -30 else 2.2)) if y < conv else hw - 1
            for x in range(-math.ceil(w), math.ceil(w)):
                if abs(x + .5) <= w: c.v[x, y, z] = pele(x, y, z, conv)
    # cockpit oco com piso de teca
    c.cava(lambda x, y, z: abs(x) < 11.5 and y > 8 and -9 < z < 14)
    c.pinta(lambda x, y, z, q: teca(x, y, z) if y == 7 and abs(x + .5) < 11.5 and -9 <= z < 14 else None)
    # convés de proa: escotilha, borda branca e farol
    c.pinta(lambda x, y, z, q: BRANCO if z < -11 and y == round(forma(z + .5)[2]) and abs(x + .5) > forma(z + .5)[0] - 2.6 else None)
    c.cx(-4, 14, -26, 8, 1, 8, lambda x, y, z: hx(CROMO) if x in (-4, 3) or z in (-26, -19) else hx('#27394b'))
    c.cx(-2, 17, -40, 3, 1, 3, liso(CROMO)); c.disco('z', 0, 19, -41, 2, 3, lambda x, y, z: FAROL if z == -41 else hx(CROMO))
    c.cx(-9, 15, -29, 2, 1, 3, lambda *k: VERM_LUZ); c.cx(7, 15, -29, 2, 1, 3, lambda *k: VERDE_LUZ)
    # guarda-mancebo curvo
    P = [[forma(z)[0] - 1.4, forma(z)[2] + 5.4, z] for z in (-14, -20, -26, -32, -37, -41)]
    P[0][1] -= 4.4
    for s in (1, -1):
        c.cano([[s * p[0], p[1], p[2]] for p in P] + [[0, 21.6, -45]], .9, CROMO)
        for p in P[1:]: c.barra([s * p[0], p[1], p[2]], [s * p[0], forma(p[2])[2] + 1, p[2]], .7, CROMO)
        c.cx(12 if s > 0 else -13, 14, 21, 1, 1, 4, liso(CROMO)); c.cx(9 if s > 0 else -10, 15, -15, 1, 1, 4, liso(CROMO))
        # defensas penduradas
        for z in (4, 15):
            c.disco('y', s * 15.6, 5, z, 1.6, 6, lambda x, y, z: hx(BRANCO) if y not in (5, 10) else hx(AZUL)); c.barra([s * 15.4, 11, z], [s * 13.6, 14, z], .5, '#cdb684')
    # para-brisa envolvente inclinado, de vidro
    g = v.osso('vidro', (0, 0, 0), 'corpo', 'vidro'); vp = vidro_placa(CROMO)
    g.placa([-8, 14, -11], [8, 9, .5], vp, [28, 0, 0], [0, 14, -11]); g.placa([0, 14, -11], [8, 9, .5], vp, [28, 0, 0], [0, 14, -11])
    for s in (1, -1): g.placa([s * 11 - 3.8, 14, -9], [7.6, 8, .5], vp, [24, -s * 52, 0], [s * 11, 14, -9])
    for s in (1, -1): g.placa([s * 13 - .25, 14, -6], [.5, 5, 8], lambda f, a, b, W, H: None if f not in ('east', 'west') else (*hx(CROMO), 255) if b == 0 else VIDRO)
    # painel com relógios acesos, volante e manete
    c.cx(-11, 8, -9, 22, 5, 3, liso(CONSOLE)); c.cx(-11, 13, -10, 22, 1, 5, teca)
    for x in (-9, -5, 3, 7): c.disco('z', x + 1, 10.6, -6, 1.6, 1, lambda i, j, z: luz('#bfe9ff') if (i + .5 - x - 1) ** 2 + (j + .5 - 10.6) ** 2 < 1.2 else hx(CROMO))
    vo = v.osso('volante', (-6.5, 13, -3.5)); volante(vo, [-6.5, 13, -3.5], 3, '#8a5228', 30); c.barra([-6.5, 13, -3.5], [-6.5, 11, -6], 1, CROMO)
    c.cx(-2, 8, -6, 4, 4, 10, lambda x, y, z: teca(x, y, z) if y == 11 else hx(CONSOLE)); c.barra([.8, 12, -1], [.8, 15.5, -2.5], .8, CROMO); c.cx(0, 15, -4, 2, 2, 2, liso(VERMELHO))
    for x in (-6, 7):
        banco(c, x, 12, -1, 7, 10, ESTOFO, VERMELHO); c.disco('y', x - .5, 8, 2, 2, 2, liso(CROMO))
    # arco esportivo inclinado, com faróis, antena e luz de cima
    for s in (1, -1):
        c.barra([s * 13, 14, 13], [s * 11.6, 31, 7], 1.8, BRANCO, h=3.4); c.barra([s * 11.6, 31, 7], [s * 8, 33, 6.4], 1.8, BRANCO, h=3)
        c.disco('z', s * 6, 31, 4, 1.9, 2, lambda x, y, z: FAROL if z == 4 else hx(CROMO))
    c.barra([-8.4, 33, 6.4], [8.4, 33, 6.4], 1.8, BRANCO, h=3.2); v.pisca('pisca_arco', (0, 35.4, 7), '#ffffff', ESTROBO, 1.1)
    for i, x in enumerate((-6.4, 6.4)): v.pisca('pisca_arco_' + 'ed'[i], (x, 35.4, 6.4), '#28d7ff', ALTERNA[i], .9, t=(4, 1.6, 2))
    c.barra([5, 34, 7], [5.6, 45, 11], .5, ACO_ESC)
    # solário estofado na popa (o baú prende aqui)
    c.cx(-11, 14, 15, 22, 2, 11, lambda x, y, z: mul(hx(ESTOFO), .82 if x % 4 == 0 or z == 20 else 1.03) if abs(x + .5) < 10 else hx(VERMELHO))
    c.cx(-12, 5, 28, 24, 1, 5, teca); c.cx(-12, 4, 28, 24, 1, 5, liso(CROMO))
    for x in (-11, 9): c.cx(x, 8, 28, 2, 2, 1, lambda *k: VERM_LUZ)
    # motor de popa arredondado
    c.cx(-3, 6, 28, 6, 8, 2, liso(ACO_ESC))
    c.casco([(30, 3, 16, 3.2, 2.3), (32, 4.2, 17, 5, 2.5), (36, 4.2, 17, 5, 2.5), (41, 2.8, 16, 3, 2.2)], lambda x, y, z: hx(VERMELHO) if y in (15, 16) else hx(BRANCO) if y == 14 else liso('#22282e')(x, y, z))
    c.casco([(31, 1.6, 8, 5, 2.4), (36, 1.6, 8, 5, 2.4), (39, .9, 8, 3, 2)], liso('#30373d')); c.cx(-3, 4, 32, 6, 1, 8, liso(ACO_ESC))
    c.casco([(31, 1, 2.4, 1, 2), (34, 1.9, 2.4, 1.9, 2), (39, 1.4, 2.4, 1.4, 2)], liso('#30373d')); c.cx(-1, -1, 34, 2, 2, 4, liso('#30373d'))
    h = v.osso('helice', (0, 2.4, 40)); h.ell(0, 2.4, 40.4, 1.4, 1.4, 1.8, liso(LATAO))
    for a in range(3): h.placa([-1.1, 3, 39.8], [2.2, 3, .5], LATAO, [0, 25, a * 120], [0, 2.4, 40])
    # bandeira em duas partes, para tremular
    c.barra([10.5, 14, 26], [10.5, 27, 28.4], .8, CROMO)
    pano = lambda f, u, w, W, H: hx(BRANCO) if w in (2, 3) else hx(VERMELHO)
    b1 = v.osso('bandeira', (10.5, 24, 28.2)); b1.placa([10.3, 21, 28.2], [.4, 6, 5], pano)
    b2 = v.osso('bandeira2', (10.5, 24, 33.2), 'bandeira'); b2.placa([10.3, 21, 33.2], [.4, 6, 5], pano)
    # espuma: bigode na proa, faixa no costado e esteira do motor (só aparece andando)
    # recortada (branco sólido ou nada): em material translúcido o jogo apaga a água que está atrás
    e = v.osso('espuma', (0, 6, 0))
    def agua(fim):
        def f(face, u, w, W, H):
            k = random.Random(f'{fim} {u} {w // 2}').random() - .5      # gota de 1 x 2 px
            d = 1 - w / H if face == 'up' else 1
            return hx('#ffffff' if k > .2 else '#e9f6fb') if k > .5 - .55 * d else None
        return f
    for s in (1, -1):
        e.placa([s * 13 - 3.5, 6.6, -30], [7, 0, 40], agua(1), [0, s * 9, 0], [s * 13, 6.6, -30]); e.placa([s * 9.6, 4, -36], [.2, 5, 20], agua(2), [0, s * 24, -s * 28], [s * 9.6, 6, -36])
        e.placa([s * 9 - 4, 6.5, 30], [8, 0, 34], lambda f, u, w, W, H: agua(3)('up', u, H - 1 - w, W, H) and agua(3)(f, u, w, W, H), [0, s * 10, 0], [s * 9, 6.5, 30])
    e.placa([-5, 6.7, 41], [10, 0, 34], agua(4))
    b = v.osso('bau', (0, 16, 20)); bau(b, -6, 16, 16, 12, 9, 9)
    return v
