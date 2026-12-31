from pecas import *
from aviao import disco_giro

def girocoptero(cor='padrao'):
    _, AMARELO, BAIXO, FILETE = (CORANTES | dict(padrao=('', '#e9ac22', MARINHO, CLARO)))[cor]
    ESCURO = '#2b2f36' if BAIXO == CLARO or cor == 'black' else BAIXO      # motor e pés dos esquis
    v = Veiculo(); c = v.osso('corpo', (0, 20, 0))
    est = [(-33, 3.5, 16, 3.5, 2), (-29, 8.2, 17.5, 7.6, 2.1), (-23, 11.2, 19.5, 11.2, 2.3), (-14, 13, 21.4, 14, 2.6), (6, 13, 22, 14.4, 2.7),
           (16, 10.6, 24, 12, 2.4), (25, 6, 27.5, 7, 2.1), (36, 3.7, 29.5, 4.2, 2), (84, 2, 32, 2.3, 2)]
    onda = lambda z: 13.5 + max(0, z + 16) ** 1.32 * .125        # linha da pintura: sobe para a cauda

    def pele(x, y, z):
        f = onda(z)
        if y < f - 1: return liso(BAIXO)(x, y, z)
        if y < f + 1: return hx(FILETE)
        if z > 66 and (z // 5) % 2: return hx(FILETE)
        return liso(AMARELO)(x, y, z)
    c.casco(est, pele, 2)
    # cabine oca com piso
    def dentro(x, y, z):
        hw, cy, hh, n = secao(est, z // 2 * 2 + 1)
        return -30 < z < 13 and y > 11 and (abs(x) / (hw - 1.3)) ** n + (abs(y - cy) / (hh - 1.3)) ** n < 1
    c.cava(dentro)
    c.pinta(lambda x, y, z, q: '#33383d' if y == 10 and dentro(x + .5, 11.6, z + .5) else None)
    # vidro de verdade: bolha da frente, portas e janelas de trás; sobram só as colunas finas
    g = v.osso('vidro', (0, 0, 0), 'corpo', 'vidro')
    for (x, y, z), q in list(c.v.items()):
        ax = abs(x + .5)
        if not -33 <= z < 12 or y < 12: continue
        hw, cy, hh, n = secao(est, z // 2 * 2 + 1)
        casca = (ax / (hw - 1.3)) ** n + (abs(y + .5 - cy) / (hh - 1.3)) ** n >= 1
        frente = z < -13 and y > 14 + max(0, z + 24) * .1 and y < 33 and ax > .9
        teto = z < -11 and y >= 33 and ax > 1
        porta = -11 <= z < 0 and 18 <= y < 32 and ax > 6
        tras = 2 <= z < 11 and 19 <= y < 31 and ax > 6
        if (frente and not (z == -14)) or (teto and z < -14) or porta or tras:
            if casca: g.v[x, y, z] = vidro(x, y, z)
            del c.v[x, y, z]
    # contorno das portas e maçanetas
    c.pinta(lambda x, y, z, q: mul(q, .72) if abs(x + .5) > 9 and ((z in (-12, 0, 1, 11) and 9 <= y < 34) or (y == 9 and -12 <= z < 12)) else None)
    for s in (1, -1):
        c.barra([s * 13.3, 16, -3], [s * 13.3, 16, -.5], .9, CROMO); c.barra([s * 12.9, 16, 8], [s * 12.9, 16, 10], .9, CROMO)
        c.cx(9 if s > 0 else -10, 19, -25, 1, 1, 1, liso(ACO))
    P = [[0, sum(secao(est, z)[1:3]) - .4, z] for z in (-31, -29, -27, -24, -21, -17, -13)]
    c.cano([[0, 14, -32.6]] + P, 1.8, AMARELO)      # coluna do meio, inteira
    # painel aceso, manches e 4 bancos nos lugares de hoje
    c.cx(-8, 11, -26, 16, 3, 4, liso('#262b30')); c.cx(-6, 14, -25, 12, 5, 3, liso('#262b30'))
    c.pinta(lambda x, y, z, q: (luz('#8dffb4') if x % 4 == 0 else luz('#ffc862')) if z == -23 and y in (15, 16, 17) and -6 < x < 5 and x % 4 in (0, 1) and y != 16 - (x % 4) else None)
    for s in (1, -1): c.cano([[s * 5.4, 11, -17], [s * 5.4, 16, -19], [s * 5.4, 19, -18]], .8, ACO)
    for z in (-13, 3):
        for x in (-5, 6): banco(c, x, 14, z, 7, 11, '#8a4b2a', CLARO)
    # casa do motor no teto, com entrada de ar e escapamento
    c.casco([(-9, 3, 37, 2, 2), (-4, 6.5, 37.5, 4, 2.4), (10, 6.5, 38, 4.4, 2.4), (22, 3, 35, 3, 2)], lambda x, y, z: hx('#14181d') if (z % 3 == 0 and 0 <= z < 14 and abs(x + .5) > 4) else liso(ESCURO)(x, y, z))
    c.onde(-4, 4, 36, 40, -9, -4, lambda x, y, z: abs(x) < 3 and z < -5, liso('#14181d'))
    for s in (1, -1): c.cano([[s * 4, 38, 14], [s * 6.5, 39.5, 19], [s * 7.5, 41, 23]], 2.6, '#6f6257')
    # farol de busca no queixo, luzes e antena
    c.disco('z', 0, 9.8, -28, 3, 3, lambda x, y, z: FAROL if z == -28 else hx(ACO_ESC))
    v.pisca('pisca_barriga', (0, 6.8, 3), '#ff3524', FAROL_VOO, 1)
    c.barra([0, 34, 40], [0, 41, 47], .6, ACO)
    # cauda: deriva enflechada, estabilizador com placas na ponta e rotor protegido
    def fin(o, y0, y1, zf, d, cor):
        for y in range(y0, y1):
            z0 = round(zf(y))
            for z in range(z0, z0 + d(y)):
                for x in (-1, 0): o.v[x, y, z] = _q(cor, x, y, z)
    _q = lambda cor, *k: cor(*k)
    fin(c, 33, 50, lambda y: 74 + (y - 33) * .62, lambda y: 11 - (y - 33) // 4, lambda x, y, z: hx(FILETE) if 44 <= y < 46 else liso(BAIXO)(x, y, z))
    fin(c, 20, 31, lambda y: 76 + (31 - y) * .45, lambda y: 8 - (31 - y) // 3, liso(BAIXO))
    v.pisca('pisca_cauda', (0, 51, 85), '#ff3524', FAROL_VOO, 1.1)
    for s, n in ((-13.5, 'e'), (13.5, 'd')): v.pisca('pisca_lado_' + n, (s, 37, 65), '#ffffff', ESTROBO, .9)
    c.cx(-13, 31, 62, 26, 1, 6, lambda x, y, z: liso(AMARELO)(x, y, z) if abs(x + .5) < 10 else hx(FILETE))
    for s in (13, -14): c.cx(s, 28, 61, 1, 8, 8, lambda x, y, z: hx(FILETE) if y == 35 else VERM_LUZ if (y == 31 and z == 61 and x < 0) else VERDE_LUZ if (y == 31 and z == 61) else liso(BAIXO)(x, y, z))
    c.cano([[3, 25, 78], [3.5, 22, 86], [3, 24, 95]], 1, ACO); c.barra([0, 25, 80], [3, 25, 79], 1, ACO)
    h = v.osso('helice', (4, 34, 84))
    h.disco('x', 2, 34, 84, 2, 3, liso(ACO))
    for a in range(4):
        h.placa([4.6, 36, 82.8], [.7, 9, 2.4], lambda f, u, w, W, H: hx(VERM_LUZ[:3]) if w < 2 else hx('#2b3035'), [a * 90, 0, 0], [4, 34, 84])
    dh = v.osso('disco_helice', (4, 34, 84), 'helice', 'vidro')
    dh.placa([5, 23, 73], [0, 22, 22], lambda f, *k: disco_giro(11, '#ff5a48', '#59636b')(f, *k) if f in ('east', 'west') else None)
    # rotor principal: cubo com punhos, pás com ponta amarela e leve queda
    r = v.osso('rotor', (0, 45, 0))
    r.disco('y', 0, 40, 0, 1.7, 7, liso(CROMO)); r.disco('y', 0, 43, 0, 4, 1, liso(ACO_ESC)); r.disco('y', 0, 45, 0, 3.4, 2, liso(ACO)); r.disco('y', 0, 47, 0, 1.6, 1, liso(AMARELO))
    pa = lambda f, u, w, W, H: hx(AMARELO) if (w < 5 or 8 <= w < 11) and f in ('up', 'down') else hx('#31373d') if u else hx('#4b545b')
    for a in range(4):
        r.placa([-1, 45.3, -11], [2, 1.2, 9], ACO, [0, a * 90, 0], [0, 46, 0])
        r.placa([-2.2, 45.6, -67], [4.4, .7, 57], pa, [-1.8, a * 90, 0], [0, 46, 0])
        r.placa([1.8, 43.4, -3.4], [.7, 3, .7], CROMO, [0, a * 90, 0], [0, 46, 0])
    dr = v.osso('disco_rotor', (0, 46, 0), 'rotor', 'vidro')
    dr.placa([-67, 47.5, -67], [134, 0, 134], lambda f, *k: disco_giro(67, AMARELO, '#4b545b')(f, *k) if f in ('up', 'down') else None)
    # esquis curvos com amortecedor
    e = v.osso('rodas', (0, 0, 0))
    for s in (1, -1):
        e.cano([[s * 16, 8.4, -33], [s * 16, 4.4, -30], [s * 16, 1.8, -25], [s * 16, 1.1, -20], [s * 16, 1.1, 22], [s * 16, 2, 26]], 2, ACO)
        e.barra([s * 16, .4, -18], [s * 16, .4, 20], 2.4, ACO_ESC, h=.8)
        for z in (-13, 9):
            e.cano([[s * 8, 8.6, z], [s * 12.6, 7.2, z], [s * 15.2, 4.4, z], [s * 16, 1.4, z]], 1.7, ESCURO, )
            e.barra([s * 9.6, 11, z + 3], [s * 15.4, 3, z + 1], 1.2, anel(AMARELO, ACO_ESC, 1))
    # flutuadores infláveis com cintas
    f = v.osso('flutuadores', (0, 0, 0)); m = Osso('m', 0, 0, 0)
    m.casco([(-32, 1.5, 5, 1.6, 2), (-27, 3.8, 4, 3.6, 2.1), (-10, 4.4, 3.6, 4.2, 2.2), (14, 4.4, 3.6, 4.2, 2.2), (28, 3, 4.4, 3, 2.1)],
            lambda x, y, z: hx(AMARELO) if (z + 32) % 14 in (0, 1) else mul(hx('#3a4148'), 1.25 if y > 5 else 1))
    for (x, y, z), q in m.v.items(): f.v[x + 17, y, z] = q
    f.espelha()
    for z in (-13, 9): f.par([8, 9, z], [15, 5, z], 1.8, ESCURO)
    # carga lateral: cesto de metal com o baú preso
    b = v.osso('bau', (14, 14, 6))
    b.cx(13, 10, 1, 10, 1, 15, liso(ACO_ESC)); bau(b, 14, 11, 2, 8, 9, 13)
    b.cano([[23, 11, 1], [23, 15, 1], [23, 15, 16], [23, 11, 16]], .9, CROMO)
    return v
