from pecas import *

ESC = '#2a2e33'


def buggy(cor='padrao'):
    LARANJA, BRANCO = ('#e2641c', '#f5f1e6') if cor == 'padrao' else (CORANTES[cor][1], CORANTES[cor][3])     # pintura e faixas
    v = Veiculo(); c = v.osso('corpo', (0, 10, 0))
    est = [(-29, 4.5, 11.5, 2, 2.4), (-25, 7.6, 12, 4, 2.6), (-17, 9.4, 13, 5.4, 3), (-9, 10.8, 13.5, 6, 3.4), (9, 10.8, 13.5, 6, 3.4), (15, 8.6, 13.5, 5, 3)]

    def pele(x, y, z):
        ax = abs(x + .5)
        if z < -8 and y > 12 and 1 < ax < 4: return hx(BRANCO)
        if y < 9: return hx(ESC)
        if 10 <= y < 11 and z > -24: return hx(BRANCO)
        return liso(LARANJA)(x, y, z)
    c.casco(est, pele)
    c.cava(lambda x, y, z: abs(x) < 8.6 and y > 11 and -11 < z < 9)
    c.pinta(lambda x, y, z, q: '#23272b' if y == 10 and abs(x + .5) < 8.6 and -11 <= z < 9 else None)
    # porta baixa: recorte curvo na lateral, com friso de borracha
    c.cava(lambda x, y, z: abs(x) >= 8.6 and y > 16 + ((z + 2) / 6.5) ** 2 * 3 and -9 < z < 6)
    # números: círculo branco com 8 nos dois lados
    for z in range(-7, 2):
        for y in range(9, 17):
            if (z + 2.5) ** 2 + (y - 13) ** 2 <= 14 and y > 10:
                ks = [k[0] for k in c.v if k[1] == y and k[2] == z]
                if not ks: continue
                oito = abs(z + 2.5) < 2 and (abs(z + 2.5) >= 1 or y in (11, 13, 15)) and 11 <= y <= 15
                for x in (min(ks), max(ks)): c.v[x, y, z] = hx(ESC if oito else BRANCO)
    # para-lamas em arco, folgados sobre a roda
    m = Osso('m', 0, 0, 0)
    for cz, cy, r, x0, w in ((-19, 6, 8.6, 8, 9), (15, 8, 10.8, 8, 11)):
        m.onde(x0, x0 + w, 0, 22, math.floor(cz - r), math.ceil(cz + r),
               lambda x, y, z: r - 1.6 <= math.hypot(y - cy, z - cz) <= r + (.4 if x < x0 + w - 1 else -.4) and y > cy + 2.5 - (z > cz) * 1.5, lambda x, y, z: hx(BRANCO) if x == x0 + w - 1 else liso(LARANJA)(x, y, z))
    for k, q in m.v.items(): c.v.setdefault(k, q); c.v.setdefault((-k[0] - 1, *k[1:]), q)
    # faróis redondos saltados, grade, piscas e quebra-mato de tubo
    for s in (1, -1):
        fx = 6 if s > 0 else -6
        c.disco('z', fx, 17.5, -24, 3.2, 4, lambda x, y, z: hx(CROMO) if (x + .5 - fx) ** 2 + (y + .5 - 17.5) ** 2 > 6 or z > -24 else FAROL)
        c.cx(7 if s > 0 else -9, 12, -26, 2, 1, 1, lambda *k: AMBAR)
        c.cano([[s * 9, 8, -28], [s * 9, 13, -31], [s * 5, 16, -32], [0, 16, -32]], 1.3, CROMO); c.cano([[s * 9, 8, -28], [s * 6, 8, -32], [0, 8, -32]], 1.3, CROMO)
        c.barra([s * 3, 8, -32], [s * 3, 16, -32], 1.1, CROMO)
    c.cx(-3, 11, -30, 6, 2, 1, lambda x, y, z: hx('#15181b') if x % 2 else hx(CROMO)); c.placa([-4, 5.6, -31], [8, .8, 9], ACO, [18, 0, 0], [0, 7, -24])
    # painel, volante, alavanca e bancos concha (nos lugares de hoje)
    c.cx(-9, 16, -12, 18, 3, 3, liso(ESC))
    c.pinta(lambda x, y, z, q: luz('#ffd27a') if z == -10 and y in (17,) and x in (-7, -6, -3, -2) else luz('#ff6a50') if z == -10 and y == 17 and x == 0 else None)
    vo = v.osso('volante', (-4.5, 18.5, -8)); volante(vo, [-4.5, 18.5, -8], 3.1, ESC, 28); c.barra([-4.5, 18.5, -8], [-4.5, 16.5, -11], 1, ACO)
    c.cano([[0, 11, -3], [0, 15, -4]], .7, CROMO); c.cx(-1, 15, -5, 2, 2, 2, liso(BRANCO))
    for x in (-5, 4):
        banco(c, x, 14, -8, 7, 11, '#3a3f45', LARANJA)
        for q in (x - 2, x + 1): c.placa([q - .1, 14.2, -2.5], [1.2, 9.5, .6], LARANJA)
    # gaiola de tubo com travas em X, teto de lona e 4 faróis
    T = lambda *p: c.cano([list(k) for k in p], 1.4, '#e9edf0')
    for s in (1, -1):
        T((s * 10, 17, -11), (s * 8.6, 35, -7), (s * 8.2, 37.5, -4), (s * 8.2, 38, 4), (s * 9.6, 16, 6)); T((s * 8.2, 38, 4), (s * 7.5, 28, 14), (s * 7, 16, 24))
        T((s * 9.6, 20, 5.6), (s * 9.9, 21, -5), (s * 9.8, 20, -10.4))
    T((-8.4, 37.4, -4), (8.4, 37.4, -4)); T((-8.2, 38, 4), (8.2, 38, 4)); T((-8.6, 35, -7), (8.6, 35, -7)); T((-9.4, 18, 5.8), (8.3, 36.6, 4.2)); T((9.4, 18, 5.8), (-8.3, 36.6, 4.2))
    c.placa([-8, 38.6, -4.5], [16, .7, 9], lambda f, u, w, W, H: hx(BRANCO) if u in (5, 6, 9, 10) else hx(LARANJA), [-3, 0, 0], [0, 38, 0])
    for x in (-7, -3, 1, 5):
        c.disco('z', x + 1, 39.2, -9, 2, 2, lambda i, j, z: FAROL if z == -9 and (i + .5 - x - 1) ** 2 + (j + .5 - 39.2) ** 2 < 2.4 else hx(ESC))
    # giroflex no teto: dois lados âmbar que se alternam
    c.cx(-6, 39, 1, 12, 1, 4, liso(ESC))
    for i, x in enumerate((-3, 3)): v.pisca('pisca_teto_' + 'ed'[i], (x, 41, 3), '#ffa01e', ALTERNA[i], 1, t=(5, 2, 3))
    # motor traseiro à mostra: bloco, ventoinha, correia, filtro e escapes de corneta
    c.cx(-6, 9, 15, 12, 7, 9, lambda x, y, z: hx('#5b636a') if y % 2 else hx('#3b4147'))
    c.cx(-9, 10, 16, 18, 4, 6, lambda x, y, z: hx('#8d979f') if z % 2 else hx('#4a5157'))
    c.disco('z', 0, 18, 18, 4.6, 5, lambda x, y, z: hx(CROMO) if math.hypot(x + .5, y + .5 - 18) > 3.4 else hx('#262a2e') if (int(math.degrees(math.atan2(x + .5, y + .5 - 18)) + 360) // 30) % 2 else hx('#7d878e'))
    c.disco('z', 0, 12, 24, 2.5, 1, liso(LARANJA)); c.barra([2.4, 12, 24.4], [4, 18, 24], .6, BORRACHA); c.barra([-2.4, 12, 24.4], [-4, 18, 24], .6, BORRACHA)
    for s in (1, -1):
        c.cano([[s * 8, 10, 19], [s * 9.5, 8.5, 24], [s * 7, 10, 28], [s * 6, 15, 30]], 1.6, CROMO); c.barra([s * 6, 15, 30], [s * 5.7, 18, 31], 2.2, '#8f979d')
        c.disco('y', s * 5.5, 16, 19, 2.6, 2, lambda x, y, z: hx(CROMO) if y == 17 else hx('#c0392b'))
        c.cx(9 if s > 0 else -11, 13, 26, 2, 2, 1, lambda *k: VERM_LUZ)
        c.barra([s * 10, 14, 26.2], [s * 6, 13, 22], .8, ACO)
        # braços e molas da suspensão
        for z, y, xr, cor in ((-19, 6, 12, AMARELA), (15, 8, 12, AMARELA)):
            c.barra([s * 6, 9.5, z - 3], [s * xr, y, z], 1, ACO); c.barra([s * 6, 9.5, z + 3], [s * xr, y, z], 1, ACO)
            c.barra([s * 7.5, 18 if z > 0 else 16, z], [s * (xr - .6), y + 1, z], 2.4, anel(cor, ESC, 1))
    # galão e antena com bandeirinha
    c.cx(-12, 12, 9, 2, 6, 5, lambda x, y, z: hx('#b3312c') if (y - z) % 4 else hx('#8c2521')); c.cx(-12, 18, 10, 2, 1, 2, liso(ESC))
    an = v.osso('antena', (9.5, 17, 10)); an.barra([9.5, 16, 10], [9.5, 48, 13], .5, ESC); an.placa([9.3, 42, 13], [.4, 5, 8], lambda f, u, w, W, H: hx('#ffd23c') if (u + w) % 4 < 2 else hx(LARANJA), [6, 0, 0], [9.5, 44, 12.6])
    # rodas: garras fundas, aro cromado; as da frente viram com o volante
    for n, s, cy, cz, r, e, x in (('roda_fe', -1, 6, -19, 6.2, 5, -15), ('roda_fd', 1, 6, -19, 6.2, 5, 10), ('roda_te', -1, 8, 15, 8.2, 7, -17), ('roda_td', 1, 8, 15, 8.2, 7, 10)):
        w = v.osso(n, (x + e / 2, cy, cz)); roda(w, s, x, cy, cz, r, e, '#dfe4e8', LARANJA, raios=5)
    b = v.osso('bau', (0, 26, 15))
    for s in (1, -1): b.cano([[s * 7.6, 27, 8], [s * 7.6, 27, 22]], 1, ACO_ESC); b.barra([s * 7.6, 27, 21], [s * 6, 16, 23], 1, ACO_ESC)
    for z in (9, 15, 21): b.barra([-7.6, 27, z], [7.6, 27, z], .9, ACO_ESC)
    bau(b, -6, 28, 10, 12, 9, 10)
    return v


AMARELA = '#f2c230'
