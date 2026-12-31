#!/usr/bin/env python3
"""Sintetiza os sons dos veículos (originais, feitos aqui com numpy/scipy) e escreve
Aviaore/sounds/aviao/*.ogg (mono, 44,1 kHz) e Aviaore/sounds/sound_definitions.json.

Uso:
  python3 tools/gerar_sons.py                 # gera os .ogg e o sound_definitions
  python3 tools/gerar_sons.py --previa DIR    # também salva em DIR um .wav de cada som e
                                              # um demo_<veículo>.wav imitando o laço no jogo
  python3 tools/gerar_sons.py --variantes DIR # só as demos das variantes do buggy e da lancha
                                              # (demo_buggy_A.wav ... demo_lancha_C.wav); não mexe no pack
  python3 tools/gerar_sons.py --buggy B --lancha A   # gera o pack com as variantes escolhidas

Precisa de numpy, scipy e do oggenc (vorbis-tools) no PATH ou em /opt/homebrew/bin.

Os tempos (período e emenda, em ticks) têm de bater com SOM em
Aviaobe/scripts/lib/sons.js; tests/sons.test.js confere a duração de cada .ogg.

Como o laço emenda: o jogo toca o trecho de novo a cada `periodo`, e o trecho dura
`periodo + cruz`, com fade nas pontas. Tudo o que é periódico (explosões do motor,
batida do rotor) cabe um número inteiro de vezes no período, então o trecho novo
entra em fase com o que ainda está soando.
"""
import argparse
import json
import shutil
import subprocess
import sys
import tempfile
import wave
from pathlib import Path

import numpy as np
from scipy import signal

ROOT = Path(__file__).resolve().parent.parent
SONS = ROOT / 'Aviaore/sounds'
SR = 44100
TICK = 0.05

# id -> (arquivo, periodo, cruz, max_distance de fora). Espelha lib/sons.js.
TABELA = {
    'aviao.teco.motor': ('teco_motor', 24, 6, 40),
    'aviao.teco.partida': ('teco_partida', 26, 6, 40),
    'aviao.giro.motor': ('giro_motor', 24, 6, 40),
    'aviao.giro.partida': ('giro_partida', 34, 6, 40),
    'aviao.buggy.motor': ('buggy_motor', 24, 6, 20),
    'aviao.buggy.partida': ('buggy_partida', 16, 6, 20),
    'aviao.lancha.motor': ('lancha_motor', 24, 6, 28),
    'aviao.lancha.partida': ('lancha_partida', 22, 6, 28),
    'aviao.balao.queimador': ('balao_queimador', 16, 4, 24),
    'aviao.balao.acende': ('balao_acende', 8, 4, 24),
    'aviao.balao.vento': ('balao_vento', 48, 12, 12),
}
MIN_DIST = 4
# marcha lenta de cada motor (pitch mínimo do PERFIL em lib/sons.js): a partida termina nela
LENTA = {'teco': 0.8, 'giro': 0.85, 'buggy': 0.8, 'lancha': 0.75}
# explosões por segundo com pitch 1; vezes 1,2 s (o período) dá sempre inteiro
F0 = {'teco': 80.0, 'giro': 100.0, 'buggy': 40.0, 'lancha': 110.0}
# o ciclo mais lento de cada motor, em explosões (batimento do teco, volta do rotor, par de cilindros)
CICLO = {'teco': 16, 'giro': 8, 'buggy': 1, 'lancha': 2}


# ---------- peças ----------

def tempo(seg):
    return np.arange(int(round(seg * SR))) / SR


def ruido(n, rng):
    return rng.standard_normal(n)


def passa(x, lo=None, hi=None, ordem=2):
    if lo and hi:
        sos = signal.butter(ordem, [lo, hi], 'bandpass', fs=SR, output='sos')
    elif lo:
        sos = signal.butter(ordem, lo, 'highpass', fs=SR, output='sos')
    else:
        sos = signal.butter(ordem, hi, 'lowpass', fs=SR, output='sos')
    return signal.sosfilt(sos, x)


def ressoa(x, f, q):
    b, a = signal.iirpeak(f, q, fs=SR)
    return signal.lfilter(b, a, x)


def grao(parciais, seg, rng=None, chiado=None):
    """Estalo curto: senos amortecidos [(freq, amplitude, queda em s)] + um sopro de ruído."""
    t = tempo(seg)
    g = sum(a * np.sin(2 * np.pi * f * t) * np.exp(-t / d) for f, a, d in parciais)
    if chiado:
        lo, hi, amp, queda = chiado
        g = g + amp * passa(ruido(len(t), rng), lo, hi) * np.exp(-t / queda)
    ataque = np.minimum(1, t / 0.002)
    return g * ataque


def eventos(fase):
    """Índices das amostras em que a fase (em voltas) cruza um inteiro."""
    return np.nonzero(np.diff(np.floor(fase)) > 0)[0] + 1


def trem(fase, g, amp=lambda i, k: 1.0):
    """Um grão em cada volta da fase. amp(i, k): i = amostra, k = número da volta."""
    out = np.zeros(len(fase) + len(g))
    for i in eventos(fase):
        out[i:i + len(g)] += g * amp(i, int(np.floor(fase[i])))
    return out[:len(fase)]


def harmonicos(fase, n, queda, rng, freq=None, teto=6000):
    """Soma de harmônicos (timbre de serra): amplitude 1/k^queda, fases sorteadas."""
    out = np.zeros(len(fase))
    for k in range(1, n + 1):
        parte = np.sin(2 * np.pi * (k * fase + rng.random())) / k ** queda
        if freq is not None:
            parte = parte * (k * freq < teto)  # sem aliasing quando o giro sobe
        out += parte
    return out


def bordas(x, entra, sai):
    """Fade de cosseno nas pontas (os dois somam 1 quando se cruzam)."""
    x = x.copy()
    for seg, lado in ((entra, 0), (sai, 1)):
        n = int(round(seg * SR))
        if n <= 0:
            continue
        rampa = 0.5 - 0.5 * np.cos(np.pi * np.arange(n) / n)
        if lado == 0:
            x[:n] *= rampa
        else:
            x[-n:] *= rampa[::-1]
    return x


def satura(x, ganho=1.5):
    x = x / (np.max(np.abs(x)) + 1e-9)
    return np.tanh(ganho * x)


def u(x):
    """Mesma força para todo ingrediente (RMS 1), para a mistura ser só os pesos."""
    return x / (np.sqrt(np.mean(x ** 2)) + 1e-9)


def nivel(x, rms=0.2, teto=0.9):
    """Todos os sons com a mesma força média; o que passar do teto é arredondado, não cortado."""
    x = u(x) * rms
    return np.tanh(x / teto) * teto if np.max(np.abs(x)) > teto else x


def pico(x, alvo=0.8):
    return x * (alvo / (np.max(np.abs(x)) + 1e-9))


# ---------- motores: recebem a fase das explosões (voltas) e o giro (Hz) ----------

def motor_teco(fase, freq, rng):
    """Monomotor a hélice: 4 cilindros desiguais, zumbido de serra e o 'prrr' da hélice."""
    n = len(fase)
    cil = [1.0, 0.78, 0.92, 0.70]  # cada cilindro bate de um jeito: dá o ronco
    escape = trem(fase, grao([(150, 1.0, 0.016), (235, 0.8, 0.013), (420, 0.6, 0.009), (760, 0.3, 0.006)], 0.09, rng,
                             chiado=(250, 1400, 1.2, 0.010)),
                  lambda i, k: cil[k % 4])
    zumbido = passa(harmonicos(fase, 40, 0.8, rng, freq), lo=280)
    pa = (0.5 + 0.5 * np.cos(2 * np.pi * fase)) ** 3  # a pá passando
    helice = passa(ruido(n, rng), 500, 3600) * pa
    x = 1.0 * u(escape) + 0.75 * u(zumbido) + 0.5 * u(helice)
    x *= 1 + 0.08 * np.sin(2 * np.pi * fase / 16)  # batimento lento
    return passa(satura(x, 1.4), hi=6500)


def motor_giro(fase, freq, rng):
    """Helicóptero pequeno: a batida do rotor (1 a cada 8 explosões) manda; motor por baixo."""
    n = len(fase)
    rotor = fase / 8
    tum = trem(rotor, grao([(82, 1.0, 0.045), (150, 0.8, 0.030), (290, 0.4, 0.018)], 0.20, rng,
                           chiado=(110, 800, 2.4, 0.032)))
    pa = (0.5 + 0.5 * np.cos(2 * np.pi * (rotor - 0.04))) ** 10
    corte = passa(ruido(n, rng), 1200, 5200) * pa  # o ar cortado pela pá
    motor = passa(harmonicos(fase, 16, 1.2, rng, freq), 150, 1600) * (0.75 + 0.25 * pa)
    cauda = np.sin(2 * np.pi * rotor * 20) + 0.5 * np.sin(2 * np.pi * rotor * 40)  # rotor de cauda
    x = 1.0 * u(satura(tum, 1.2)) + 0.40 * u(corte) + 0.50 * u(motor) + 0.10 * u(cauda)
    return passa(x, hi=7000)


def motor_buggy(fase, freq, rng):
    """Um cilindro só, escapamento curto: 'pó-pó-pó' de kart."""
    forca = 1 + 0.12 * rng.standard_normal(4096)
    po = trem(fase, grao([(165, 1.0, 0.018), (260, 0.9, 0.014), (430, 0.6, 0.010), (700, 0.35, 0.007)], 0.11, rng,
                         chiado=(350, 2200, 2.0, 0.009)),
              lambda i, k: forca[k % 4096])
    valvula = trem(fase * 2 + 0.3, grao([(2600, 0.5, 0.002)], 0.012, rng, chiado=(2000, 6000, 1.0, 0.003)))
    base = passa(harmonicos(fase, 24, 0.9, rng, freq), 180, 900)
    x = 1.0 * u(po) + 0.22 * u(valvula) + 0.35 * u(base)
    return passa(satura(x, 1.8), hi=6000)


def motor_lancha(fase, freq, rng):
    """Motor de popa 2 tempos: zunido anasalado ('rim-dim-dim') e a água borbulhando atrás."""
    n = len(fase)
    falha = 1 + 0.15 * rng.standard_normal(8192)  # 2 tempos falha de leve
    k = np.clip(np.floor(fase).astype(int), 0, None) % 8192
    serra = harmonicos(fase, 44, 0.8, rng, freq) * falha[k]
    par = np.sin(2 * np.pi * fase / 2)  # dois cilindros que não são iguais
    nasal = serra + 1.8 * ressoa(serra, 650, 4) + 1.3 * ressoa(serra, 1900, 5)
    zunido = satura(u(passa(nasal, lo=160)) + 0.25 * par, 1.4)
    env = np.abs(passa(ruido(n, rng), hi=12))
    env = env / (env.max() + 1e-9)
    borbulha = passa(ruido(n, rng), 140, 800) * (0.3 + env)
    spray = passa(ruido(n, rng), lo=3000) * (0.5 + 0.5 * env)
    x = 1.0 * u(zunido) + 0.45 * u(borbulha) + 0.16 * u(spray)
    return passa(x, hi=7500)


MOTOR = {'teco': motor_teco, 'giro': motor_giro, 'buggy': motor_buggy, 'lancha': motor_lancha}


# ---------- variantes do buggy e da lancha (para escolher ouvindo) ----------
# Diferente dos motores acima: nada de soma de harmônicos (soava a sintetizador).
# Aqui cada explosão é um pulso que atravessa as ressonâncias do escapamento, com
# força e instante variando de leve, e o ruído só aparece junto da explosão.
# No laço, todo sorteio e todo ruído se repetem exatamente a cada período: o
# trecho seguinte entra igual ao que está saindo e a emenda não "respira".

class Fonte:
    """Sorteios e ruídos de um motor. Com f0 e período, tudo se repete a cada período."""

    def __init__(self, rng, f0=None, periodo_s=None):
        self.rng, self.f0 = rng, f0
        self.amostras = int(round(periodo_s * SR)) if periodo_s else None
        self.voltas = int(round(f0 * periodo_s)) if periodo_s else None
        self.tabs = {}

    def ruido(self, fase, nome):
        if self.amostras is None:
            return self.rng.standard_normal(len(fase))
        tab = self.tabs.setdefault(nome, self.rng.standard_normal(self.amostras))
        return tab[np.round(fase / self.f0 * SR).astype(np.int64) % self.amostras]

    def sorteio(self, nome):
        """Um número por explosão (média 0, desvio 1, sem extremos)."""
        if nome not in self.tabs:
            self.tabs[nome] = np.clip(self.rng.standard_normal(self.voltas or 4096), -2, 2)
        return self.tabs[nome]


def pulso(ms):
    n = max(2, int(ms / 1000 * SR))
    return 0.5 - 0.5 * np.cos(2 * np.pi * np.arange(n) / n)


def trem_j(fase, g, freq, amp, atraso=lambda k: 0.0):
    """Um grão por volta; amp(k) e atraso(k) (em fração de volta) por explosão."""
    n = len(fase)
    out = np.zeros(n + len(g))
    f = np.broadcast_to(freq, (n,))
    for i in eventos(fase):
        k = int(np.floor(fase[i]))
        j = i + int(atraso(k) / max(f[i], 1.0) * SR)
        if 0 <= j < n:
            out[j:j + len(g)] += g * amp(k)
    return out[:n]


def explosoes(fase, freq, fonte, ms, forcas, atrasos, var_forca, var_tempo):
    """Trem de pulsos do escape: cada cilindro com a sua força e o seu atraso."""
    sf, st = fonte.sorteio('forca'), fonte.sorteio('tempo')
    c = len(forcas)
    return trem_j(fase, pulso(ms), freq,
                  lambda k: forcas[k % c] * (1 + var_forca * sf[k % len(sf)]),
                  lambda k: atrasos[k % c] + var_tempo * st[k % len(st)])


def sopro(fase, freq, fonte, nome, lo, hi, queda_ms):
    """Ruído que só existe junto de cada explosão (o gás saindo), não um chiado contínuo."""
    t = np.arange(int(queda_ms * 5 / 1000 * SR)) / SR
    sf = fonte.sorteio('forca')
    env = trem_j(fase, np.exp(-t / (queda_ms / 1000)), freq, lambda k: 1 + 0.3 * sf[k % len(sf)])
    return passa(fonte.ruido(fase, nome), lo, hi) * env


def cano(x, formantes, direto=0.0, corte=None):
    """Ressonâncias do escapamento: [(freq, Q, ganho)] em paralelo."""
    y = sum(g * u(ressoa(x, f, q)) for f, q, g in formantes)
    if direto:
        y = y + direto * u(passa(x, hi=corte or 400))
    return y


def buggy_A(fase, freq, fonte):
    """Kart/moto 2 tempos: agudo e rasgado, com o 'rim-dim' do escape de expansão."""
    ex = explosoes(fase, freq, fonte, 1.1, [1.0, 0.78], [0, 0.02], 0.16, 0.025)
    corpo = cano(ex, [(410, 2.5, 1.0), (940, 3.5, 0.9), (2050, 4, 0.6), (3300, 4, 0.3)], direto=0.5, corte=300)
    rasgo = sopro(fase, freq, fonte, 'rasgo', 1300, 4200, 4)
    x = satura(u(corpo) + 0.38 * u(rasgo), 2.4)
    return passa(passa(x, lo=110), hi=6200)


def buggy_B(fase, freq, fonte):
    """Fusca/buggy de praia: boxer 4 cilindros a ar, ronco grave com as explosões fora de compasso."""
    ex = explosoes(fase, freq, fonte, 4.5, [1.0, 0.62, 0.88, 0.55], [0, 0.15, 0.02, -0.12], 0.14, 0.02)
    corpo = cano(ex, [(92, 2, 1.0), (175, 2.5, 0.9), (300, 3, 0.6), (610, 2.5, 0.3)], direto=0.6, corte=220)
    ronco = sopro(fase, freq, fonte, 'ronco', 180, 1100, 14)
    st = fonte.sorteio('tucho')
    tucho = passa(trem_j(fase * 2 + 0.37, pulso(0.5), freq * 2,
                         lambda k: 0.6 + 0.2 * st[k % len(st)], lambda k: 0.04 * st[(k + 7) % len(st)]), 2300, 4500)
    ventoinha = passa(fonte.ruido(fase, 'ventoinha'), 500, 1500)
    x = satura(u(corpo) + 0.42 * u(ronco), 1.3) * 3 + 0.10 * u(tucho) + 0.12 * u(ventoinha)
    return passa(passa(x, lo=55), hi=3400)


def buggy_C(fase, freq, fonte):
    """Carrinho elétrico: zunido do motor e da engrenagem, pneu rolando; sem explosão nenhuma."""
    treme = passa(fonte.ruido(fase, 'treme'), 2, 14)
    treme = treme / (np.max(np.abs(treme)) + 1e-9)
    f = 2 * np.pi * fase
    motor = (np.sin(6 * f + 0.9 * treme) + 0.32 * np.sin(12 * f + 1.6 * treme + 1.0)
             + 0.14 * np.sin(18 * f + 2.2 * treme + 2.1))
    dente = np.sin(19 * f + 1.5 * treme) * (0.6 + 0.4 * np.cos(f)) + 0.4 * np.sin(38 * f + 3 * treme)
    pneu = passa(fonte.ruido(fase, 'pneu'), 110, 650) * (0.8 + 0.2 * treme)
    x = (u(motor) * (0.85 + 0.15 * np.cos(f / 2)) + 0.22 * u(dente) + 0.55 * u(pneu)
         + 0.05 * u(passa(fonte.ruido(fase, 'ar'), 900, 2600)))
    return passa(x, hi=5000)


def batidas(fase, freq, fonte, voltas_por_batida, grave=(85, 0.07), agua=(250, 2200, 0.10)):
    """Casco batendo na água: baque surdo + respingo, num ritmo que não é de relógio."""
    lenta = fase / voltas_por_batida
    forcas, atrasos = [1.0, 0.55, 0.8], [0, 0.09, -0.07]
    t = np.arange(int(0.3 * SR)) / SR
    baque = np.sin(2 * np.pi * (grave[0] * t - 70 * t ** 2)) * np.exp(-t / grave[1]) * np.minimum(1, t / 0.004)
    lf = freq / voltas_por_batida
    b = trem_j(lenta, baque, lf, lambda k: forcas[k % 3], lambda k: atrasos[k % 3])
    env = trem_j(lenta, np.minimum(1, t / 0.018) * np.exp(-t / agua[2]), lf, lambda k: forcas[k % 3], lambda k: atrasos[k % 3])
    return u(b) + 0.9 * u(passa(fonte.ruido(fase, 'respingo'), agua[0], agua[1]) * env)


def onda(fase, voltas, k=1, f0=0.0):
    """Sobe e desce devagar, k vezes por período (0..1)."""
    return 0.5 + 0.5 * np.sin(2 * np.pi * (k * fase / voltas + f0))


def lancha_A(fase, freq, fonte):
    """Rabeta: popa 2 tempos pequeno e agudo, com o casco batendo na marola."""
    ex = explosoes(fase, freq, fonte, 0.9, [1.0, 0.8], [0, 0.03], 0.18, 0.03)
    corpo = cano(ex, [(540, 3, 1.0), (1230, 4, 0.9), (2550, 4, 0.5)], direto=0.35, corte=300)
    rasgo = sopro(fase, freq, fonte, 'rasgo', 1100, 3800, 3.5)
    motor = passa(satura(u(corpo) + 0.3 * u(rasgo), 2.0), 150, 6000)
    V = fonte.voltas or 144
    casco = batidas(fase, freq, fonte, V / 3)
    esteira = passa(fonte.ruido(fase, 'esteira'), 350, 2600) * (0.6 + 0.4 * onda(fase, V, 2, 0.2))
    x = u(motor) * (0.9 + 0.1 * onda(fase, V, 3)) + 0.55 * u(casco) + 0.22 * u(esteira)
    return passa(x, hi=6500)


def lancha_B(fase, freq, fonte):
    """Motor de centro V8 abafado: ronco grave e desigual, com o escape borbulhando na água."""
    ex = explosoes(fase, freq, fonte, 5.0, [1.0, 0.7, 0.85, 0.6, 0.95, 0.75, 0.8, 0.65],
                   [0, 0.07, -0.04, 0.06, 0, -0.07, 0.04, -0.06], 0.12, 0.02)
    corpo = cano(ex, [(72, 2, 1.0), (132, 2.5, 1.0), (245, 3, 0.7), (470, 2.5, 0.3)], direto=0.6, corte=180)
    ronco = sopro(fase, freq, fonte, 'ronco', 110, 700, 18)
    bolha = np.abs(passa(fonte.ruido(fase, 'bolha_env'), 6, 22))
    bolha = (bolha / (bolha.max() + 1e-9)) ** 1.5
    borbulho = ressoa(passa(fonte.ruido(fase, 'bolha'), 120, 620), 330, 2) * bolha
    fio = passa(fonte.ruido(fase, 'fio'), 1500, 3500) * bolha
    x = satura(u(corpo) + 0.45 * u(ronco), 1.25) * 3 + 0.5 * u(borbulho) + 0.10 * u(fio)
    return passa(passa(x, lo=45), hi=3200)


def lancha_C(fase, freq, fonte):
    """Jet ski: motor de giro alto e liso, e o jato d'água roncando e pulsando com o casco."""
    ex = explosoes(fase, freq, fonte, 1.6, [1.0, 0.85, 0.92], [0, 0.02, -0.02], 0.10, 0.015)
    corpo = cano(ex, [(310, 2.5, 1.0), (720, 3, 0.8), (1500, 3.5, 0.45)], direto=0.5, corte=260)
    motor = passa(satura(u(corpo) + 0.2 * u(sopro(fase, freq, fonte, 'rasgo', 900, 3000, 3)), 1.6), 120, 5000)
    V = fonte.voltas or 180
    pulsa = 0.55 + 0.3 * onda(fase, V, 3, 0.1) + 0.15 * onda(fase, V, 7, 0.4)
    r = fonte.ruido(fase, 'jato')
    jato = (u(passa(r, 250, 1100)) + 0.6 * u(passa(r, 1100, 2800))) * pulsa
    casco = batidas(fase, freq, fonte, V / 3, grave=(110, 0.05), agua=(400, 2600, 0.08))
    x = u(motor) * (0.8 + 0.2 * pulsa) + 0.7 * u(jato) + 0.25 * u(casco)
    return passa(x, hi=6000)



def helice(fase, freq, fonte, queda=0.9, n=24, desigual=0.25):
    """Hélice de 2 pás: o tom da pá passando (BPF = explosões, num 4 cilindros) e os
    harmônicos dele, o 'nhééé' de todo teco-teco. As pás não são iguais: sobra um
    pouco do tom de cada volta (metade da BPF)."""
    pas = harmonicos(fase, n, queda, fonte.rng, freq, teto=2500)
    volta = harmonicos(fase / 2, 8, 1.2, fonte.rng, None)
    return u(pas) + desigual * u(volta)


def escape_teco(fase, freq, fonte, ms, forcas, rasgo=0.5):
    """Escape curto dos 4 cilindros (Continental de Paulistinha/Cub), sem silencioso."""
    ex = explosoes(fase, freq, fonte, ms, forcas, [0, 0.04, -0.03, 0.05], 0.10, 0.015)
    corpo = cano(ex, [(140, 2, 1.0), (290, 2.5, 0.8), (560, 3, 0.5), (1100, 3.5, 0.25)], direto=0.5, corte=260)
    return u(corpo) + rasgo * u(sopro(fase, freq, fonte, 'rasgo', 500, 3000, 3.5))


def teco_A(fase, freq, fonte):
    """Cruzeiro (~2150 rpm): zumbido da hélice por cima do escape, o 'nhéééé' do avião passando."""
    x = 1.0 * helice(fase, freq, fonte) + 0.8 * u(satura(escape_teco(fase, freq, fonte, 2.2, [1.0, 0.8, 0.9, 0.75]), 1.6))
    return passa(passa(x, lo=50), hi=4500)


def teco_B(fase, freq, fonte):
    """Marcha lenta (~1200 rpm): cada explosão separada, um cilindro mais forte, 'teco-teco-teco'."""
    esc = escape_teco(fase, freq, fonte, 3.5, [1.0, 0.45, 0.7, 0.4], rasgo=0.7)
    x = 1.0 * u(satura(esc, 1.8)) + 0.45 * helice(fase, freq, fonte, queda=1.1, n=16, desigual=0.5)
    return passa(passa(x, lo=45), hi=4000)


def teco_C(fase, freq, fonte):
    """Subindo (~1700 rpm, motor puxando): escape rasgado e estalado na frente, hélice por baixo."""
    esc = escape_teco(fase, freq, fonte, 1.6, [1.0, 0.7, 0.85, 0.6], rasgo=1.0)
    x = 1.0 * u(satura(esc, 2.2)) + 0.6 * helice(fase, freq, fonte, queda=1.0, n=20, desigual=0.35)
    return passa(passa(x, lo=50), hi=5000)

# nome -> (motor, explosões por segundo no pitch 1, ciclo mais lento, partida)
VARIANTES = {
    'buggy': {
        'A': (buggy_A, 90.0, 2, dict(gira=0.25, pega=0.40, tipo='corda')),     # pedal/corda de kart
        'B': (buggy_B, 50.0, 4, dict(gira=0.36, pega=0.40)),
        'C': (buggy_C, 60.0, 2, dict(gira=0.06, pega=0.70, tipo='contator')),
        'D': (teco_B, 50.0, 4, dict(gira=0.36, pega=0.40)),  # o teco-teco B (marcha lenta), escolhido para o buggy
    },
    'lancha': {
        'A': (lancha_A, 120.0, 2, dict(gira=0.38, pega=0.50, tipo='corda')),
        'B': (lancha_B, 80.0, 8, dict(gira=0.45, pega=0.50)),
        'C': (lancha_C, 150.0, 3, dict(gira=0.25, pega=0.60)),
    },
    'teco': {
        # no jogo toca em pitch 0,8 (LENTA): 90 -> 72 explosões/s = 2150 rpm de cruzeiro
        'A': (teco_A, 90.0, 4, dict(gira=0.60, pega=0.55)),
        'B': (teco_B, 50.0, 4, dict(gira=0.60, pega=0.45)),  # 40/s = 1200 rpm
        'C': (teco_C, 70.0, 4, dict(gira=0.60, pega=0.50)),  # 56/s = 1700 rpm
    },
}
SEMENTE = {'buggy': 40, 'lancha': 50, 'teco': 60}


def laco_variante(veiculo, letra, periodo, cruz):
    motor, f0, ciclo, _ = VARIANTES[veiculo][letra]
    P = periodo * TICK
    voltas = f0 * P / ciclo
    assert abs(voltas - round(voltas)) < 1e-9, 'o ciclo mais lento do motor tem de caber inteiro no período'
    rng = np.random.default_rng(SEMENTE[veiculo] + ord(letra))
    n_p = int(round(P * SR))
    # uma volta inteira antes do começo, para os filtros já entrarem assentados
    t = (np.arange(n_p + int(round((periodo + cruz) * TICK * SR))) - n_p) / SR
    x = motor(f0 * t, f0, Fonte(rng, f0, P))[n_p:]
    return bordas(nivel(x), cruz * TICK, cruz * TICK)


def partida_variante(veiculo, letra, periodo, cruz):
    motor, f0, _ciclo, opc = VARIANTES[veiculo][letra]
    rng = np.random.default_rng(SEMENTE[veiculo] + ord(letra) + 100)
    return partida(veiculo, periodo, cruz, None, rng=rng, f0=f0,
                   motor=lambda fase, freq, _rng: motor(fase, freq, Fonte(rng)), **opc)


def laco(nome, periodo, cruz, semente):
    rng = np.random.default_rng(semente)
    t = tempo((periodo + cruz) * TICK)
    voltas = F0[nome] * periodo * TICK / CICLO[nome]
    assert abs(voltas - round(voltas)) < 1e-9, 'o ciclo mais lento do motor tem de caber inteiro no período'
    x = MOTOR[nome](F0[nome] * t, F0[nome], rng)
    return bordas(nivel(x), cruz * TICK, cruz * TICK)


# ---------- partidas ----------

def arranque_eletrico(fase, seg, rng, freq=250.0):
    """Motor de arranque: gemido que cede a cada compressão do motor."""
    n = len(fase)
    t = np.arange(n) / SR
    aperto = (0.5 + 0.5 * np.cos(2 * np.pi * fase)) ** 2
    f = freq * (1 + 0.25 * np.minimum(1, t / seg)) * (1 - 0.14 * aperto)
    f_fase = np.cumsum(f) / SR
    x = harmonicos(f_fase, 10, 1.0, rng) + 0.5 * passa(ruido(n, rng), 1500, 3500)
    env = np.minimum(1, t / 0.03) * (t < seg) + np.exp(-np.maximum(0, t - seg) / 0.03) * (t >= seg)
    return passa(x, hi=4000) * env * (0.75 + 0.25 * (1 - aperto))


def arranque_corda(n, seg, rng):
    """Corda de partida: catraca que vai perdendo o embalo."""
    t = np.arange(n) / SR
    f = np.where(t < seg, 75 - 45 * (t / seg), 0.0)
    fase = np.cumsum(f) / SR
    clique = grao([(1800, 0.6, 0.003)], 0.02, rng, chiado=(1500, 5000, 1.0, 0.004))
    x = trem(fase, clique)
    zip_ = passa(ruido(n, rng), 600, 2400) * np.exp(-t / (seg * 0.6)) * (t < seg)
    return x + 0.5 * zip_


def partida(nome, periodo, cruz, semente, gira, pega, tipo='eletrico', rng=None, f0=None, motor=None):
    """Arranque girando o motor devagar por `gira` s; depois o motor pega e assenta na
    marcha lenta em `pega` s. O fim (fade de `cruz`) casa com o começo do laço."""
    rng = rng or np.random.default_rng(semente)
    t = tempo((periodo + cruz) * TICK)
    lenta = (f0 or F0[nome]) * LENTA[nome]
    freq = np.empty(len(t))
    antes = t < gira
    freq[antes] = lenta * 0.13 * (0.6 + 0.4 * np.minimum(1, t[antes] / gira))
    u = np.clip((t[~antes] - gira) / pega, 0, 1)
    sobe = 1 - np.exp(-5 * u)
    freq[~antes] = lenta * (0.3 + 0.7 * sobe + 0.16 * np.sin(np.pi * u) * (1 - u))  # passa um pouco e assenta
    fase = np.cumsum(freq) / SR
    motor = (motor or MOTOR[nome])(fase, freq, rng)
    ganho = np.where(antes, 0.45, 0.6 + 0.4 * np.clip((t - gira) / 0.15, 0, 1))
    motor = pico(motor) * ganho
    if tipo == 'contator':  # elétrico: só o estalo da chave; o motor sobe do zero
        motor = motor * np.clip((t - gira) / 0.5, 0, 1) ** 1.5
        arr = np.zeros(len(t))
        g = grao([(900, 1.0, 0.006), (2300, 0.6, 0.003)], 0.04, rng, chiado=(800, 4000, 0.8, 0.004))
        arr[int(0.01 * SR):int(0.01 * SR) + len(g)] = 0.5 * g / np.max(np.abs(g))
    elif tipo == 'corda':
        arr = pico(arranque_corda(len(t), gira, rng), 0.5)
    else:
        arr = pico(arranque_eletrico(fase, gira, rng), 0.38)
    return bordas(nivel(motor + arr), 0.01, cruz * TICK)


# ---------- balão ----------

def queimador(periodo, cruz, semente):
    """Sopro do queimador: ronco grave + corpo + chiado de gás, tremendo como chama."""
    rng = np.random.default_rng(semente)
    n = len(tempo((periodo + cruz) * TICK))
    r = ruido(n + SR // 2, rng)
    tremor = passa(ruido(n + SR // 2, rng), hi=28)
    tremor = 1 + 0.38 * tremor / np.max(np.abs(tremor))
    x = (0.7 * u(passa(r, 70, 260)) + 0.75 * u(passa(r, 300, 1300))
         + 0.45 * u(passa(r, 2200, 7000)) + 0.4 * u(ressoa(r, 480, 3)))
    x = (x * tremor)[SR // 2:]  # joga fora o transiente dos filtros
    return bordas(nivel(x), cruz * TICK, cruz * TICK)


def acende(periodo, cruz, semente):
    """'Fwoomp': o estalo da faísca e a chama abrindo."""
    rng = np.random.default_rng(semente)
    t = tempo((periodo + cruz) * TICK)
    n = len(t)
    r = ruido(n, rng)
    abre = np.clip(t / 0.12, 0, 1)
    sopro = (1 - abre) * passa(r, hi=500) * 2.0 + abre * (passa(r, hi=260) * 2 + passa(r, 300, 1500) + 0.25 * passa(r, 2600, 7000))
    env = np.minimum(1, t / 0.05) ** 2 * (0.4 + 0.6 * np.exp(-np.maximum(0, t - 0.05) / 0.16))
    bum = 0.9 * np.sin(2 * np.pi * (70 * t - 60 * t ** 2)) * np.exp(-t / 0.09)
    faisca = np.zeros(n)
    g = grao([(3200, 1.0, 0.002), (5100, 0.6, 0.0015)], 0.01, rng)
    faisca[int(0.004 * SR):int(0.004 * SR) + len(g)] += g
    x = pico(sopro * env, 1) + bum + 0.35 * faisca
    return bordas(nivel(x), 0.002, cruz * TICK)


def vento(periodo, cruz, semente):
    """Quase silêncio lá em cima: vento leve e o vime do cesto rangendo de vez em quando."""
    rng = np.random.default_rng(semente)
    seg = (periodo + cruz) * TICK
    P = periodo * TICK
    t = tempo(seg)
    n = len(t)
    r = ruido(n + SR, rng)
    sopro = passa(r, 140, 650)[SR:]
    assobio = ressoa(r, 880, 9)[SR:]
    # a rajada tem o tamanho do período: o trecho seguinte continua a mesma onda
    rajada = 0.62 + 0.25 * np.sin(2 * np.pi * t / P) + 0.13 * np.sin(2 * np.pi * 2 * t / P + 1.3)
    x = pico(sopro, 1) * rajada + 0.10 * pico(assobio, 1) * rajada ** 2
    for quando, dur, f_ini, f_fim, amp in ((0.95, 0.30, 22, 55, 0.50), (1.95, 0.22, 48, 20, 0.38)):
        m = int(dur * SR)
        tt = np.arange(m) / SR
        fase = np.cumsum(f_ini + (f_fim - f_ini) * tt / dur) / SR
        estalo = trem(fase, grao([(700, 1.0, 0.004), (1150, 0.7, 0.003), (1800, 0.4, 0.002)], 0.02, rng),
                      lambda i, k: 0.6 + 0.4 * rng.random())
        estalo = ressoa(estalo, 950, 6) * np.sin(np.pi * tt / dur) ** 0.7
        i = int(quando * SR)
        x[i:i + m] += amp * pico(estalo, 1)
    return bordas(nivel(x, 0.15), cruz * TICK, cruz * TICK)


def gerar(buggy='original', lancha='original', aviao='original'):
    """nome do arquivo -> amostras (float, -1..1). buggy/lancha: 'original', 'A', 'B' ou 'C'."""
    T = {arq: (p, c) for arq, p, c, _ in TABELA.values()}
    sons = {
        'teco_motor': laco('teco', *T['teco_motor'], 11),
        'giro_motor': laco('giro', *T['giro_motor'], 12),
        'buggy_motor': laco('buggy', *T['buggy_motor'], 13),
        'lancha_motor': laco('lancha', *T['lancha_motor'], 14),
        'teco_partida': partida('teco', *T['teco_partida'], 21, gira=0.60, pega=0.55),
        'giro_partida': partida('giro', *T['giro_partida'], 22, gira=0.45, pega=1.20),  # rotor pesado
        'buggy_partida': partida('buggy', *T['buggy_partida'], 23, gira=0.28, pega=0.40),
        'lancha_partida': partida('lancha', *T['lancha_partida'], 24, gira=0.38, pega=0.50, tipo='corda'),
        'balao_queimador': queimador(*T['balao_queimador'], 31),
        'balao_acende': acende(*T['balao_acende'], 32),
        'balao_vento': vento(*T['balao_vento'], 33),
    }
    for veiculo, letra in (('buggy', buggy), ('lancha', lancha), ('teco', aviao)):
        if letra != 'original':
            sons[f'{veiculo}_motor'] = laco_variante(veiculo, letra, *T[f'{veiculo}_motor'])
            sons[f'{veiculo}_partida'] = partida_variante(veiculo, letra, *T[f'{veiculo}_partida'])
    return sons


# ---------- arquivos ----------

def salvar_wav(caminho, x):
    pcm = (np.clip(x, -1, 1) * 32767).astype('<i2')
    with wave.open(str(caminho), 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())


def oggenc():
    return shutil.which('oggenc') or '/opt/homebrew/bin/oggenc'


def definicoes():
    defs = {}
    for ident, (arq, _p, _c, alcance) in TABELA.items():
        nome = f'sounds/aviao/{arq}'
        # de fora: no lugar do veículo, some com a distância
        defs[ident] = {'category': 'neutral', 'min_distance': MIN_DIST, 'max_distance': alcance,
                       'sounds': [{'name': nome, 'volume': 1.0, 'load_on_low_memory': True}]}
        # cabine: sem posição, para o veículo não "deixar o som para trás" de quem vai nele
        defs[f'{ident}.cabine'] = {'category': 'neutral', 'min_distance': 16, 'max_distance': 64,
                                   'sounds': [{'name': nome, 'volume': 1.0, 'is3D': False, 'load_on_low_memory': True}]}
    return {'format_version': '1.14.0', 'sound_definitions': defs}


def tocar_no_tom(x, pitch):
    """O que o jogo faz com pitch: toca mais rápido (e mais agudo)."""
    n = int(len(x) / pitch)
    return np.interp(np.arange(n) * pitch, np.arange(len(x)), x)


def demo(sons, laco_arq, entrada_arq, tons, esperar=True, volumes=None):
    """Imita o sons_jogo.js: entrada, depois o laço retocado a cada período afinado."""
    periodo = {arq: p for arq, p, _c, _ in TABELA.values()}
    out = np.zeros(SR * 60)
    pos = 0
    fim = 0
    if entrada_arq:
        e = sons[entrada_arq] * 0.8
        out[:len(e)] += e
        fim = len(e)
        if esperar:
            pos = int(periodo[entrada_arq] * TICK * SR)
    for i, tom in enumerate(tons):
        ticks = max(1, round(periodo[laco_arq] / tom))
        trecho = tocar_no_tom(sons[laco_arq], periodo[laco_arq] / ticks) * (volumes[i] if volumes else 1.0)
        out[pos:pos + len(trecho)] += trecho
        fim = max(fim, pos + len(trecho))
        pos += int(ticks * TICK * SR)
    return pico(out[:fim], 0.85)


def _sobe(a, b, n):
    return list(np.linspace(a, b, n))


def demo_buggy(sons):
    """Partida, marcha lenta, acelera, corre, solta."""
    return demo(sons, 'buggy_motor', 'buggy_partida',
                [0.8] * 2 + _sobe(0.8, 1.4, 5) + [1.4] * 5 + _sobe(1.4, 0.8, 4) + [0.8] * 2)


def demo_lancha(sons):
    """Partida, sai devagar, plana (mais forte), turbo, volta."""
    return demo(sons, 'lancha_motor', 'lancha_partida',
                [0.75] * 2 + _sobe(0.8, 1.1, 5) + [1.22] * 4 + _sobe(1.3, 1.45, 3) + [1.45] * 3 + _sobe(1.2, 0.75, 4),
                volumes=[0.45] * 2 + [0.6] * 3 + [0.75] * 2 + [0.9] * 4 + [1.0] * 6 + [0.7] * 2 + [0.5] * 2)


def demo_constante(sons, veiculo, laco_arq, entrada_arq, n=12):
    """Partida e depois o motor constante na marcha lenta (como fica no jogo agora)."""
    return demo(sons, laco_arq, entrada_arq, [LENTA[veiculo]] * n)


def previa_variantes(pasta, so=None):
    """demo_buggy_A.wav ... demo_lancha_C.wav, para escolher ouvindo."""
    pasta.mkdir(parents=True, exist_ok=True)
    T = {arq: (p, c) for arq, p, c, _ in TABELA.values()}
    for veiculo in so or ('buggy', 'lancha', 'teco'):
        for letra in VARIANTES[veiculo]:
            sons = {f'{veiculo}_motor': laco_variante(veiculo, letra, *T[f'{veiculo}_motor']),
                    f'{veiculo}_partida': partida_variante(veiculo, letra, *T[f'{veiculo}_partida'])}
            salvar_wav(pasta / f'demo_{veiculo}_{letra}.wav',
                       demo_constante(sons, veiculo, f'{veiculo}_motor', f'{veiculo}_partida'))
    print(f'demos de variantes em {pasta}')


def previa(sons, pasta):
    pasta.mkdir(parents=True, exist_ok=True)
    for arq, x in sons.items():
        salvar_wav(pasta / f'{arq}.wav', x)
    sobe = _sobe
    demos = {
        # partida, marcha lenta, slots 1 a 9 com turbo, e volta
        'demo_aviao': demo(sons, 'teco_motor', 'teco_partida',
                           [0.8] * 2 + [0.8 + 0.7 * v / 32 for v in (5, 7, 9, 11, 13, 15, 20, 26, 32) for _ in (0, 1)] + sobe(1.5, 0.8, 5)),
        # chão, decola subindo, cruzeiro, pousa
        'demo_girocoptero': demo(sons, 'giro_motor', 'giro_partida',
                                 [0.85] * 2 + [1.045] * 4 + [1.15] * 3 + [1.03] * 4 + [0.925] * 2 + [0.85] * 2),
        'demo_buggy': demo_buggy(sons),
        'demo_lancha': demo_lancha(sons),
        'demo_balao_queimador': demo(sons, 'balao_queimador', 'balao_acende', [1.0] * 4, esperar=False),
        'demo_balao_vento': demo(sons, 'balao_vento', None, [1.0] * 3),
    }
    for nome, x in demos.items():
        salvar_wav(pasta / f'{nome}.wav', x)
    print(f'{len(sons) + len(demos)} .wav de prévia em {pasta}')


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('--previa', type=Path, help='pasta para os .wav de conferência')
    ap.add_argument('--buggy', choices=['original', 'A', 'B', 'C', 'D'], default='original', help='variante do motor do buggy')
    ap.add_argument('--aviao', choices=['original', 'A', 'B', 'C'], default='original', help='variante do motor do avião')
    ap.add_argument('--lancha', choices=['original', 'A', 'B', 'C'], default='original', help='variante do motor da lancha')
    ap.add_argument('--variantes', type=Path, help='só salva nesta pasta as demos de todas as variantes (não mexe no pack)')
    ap.add_argument('--so', nargs='+', choices=['buggy', 'lancha', 'teco'], help='com --variantes: só estes veículos')
    args = ap.parse_args()
    if args.variantes:
        previa_variantes(args.variantes, args.so)
        return
    sons = gerar(args.buggy, args.lancha, args.aviao)
    destino = SONS / 'aviao'
    destino.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        for arq, x in sons.items():
            wav = Path(tmp) / f'{arq}.wav'
            salvar_wav(wav, x)
            r = subprocess.run([oggenc(), '-Q', '-q', '5', '--serial', '1', '-o', str(destino / f'{arq}.ogg'), str(wav)])
            if r.returncode:
                sys.exit(f'oggenc falhou em {arq}')
    (SONS / 'sound_definitions.json').write_text(json.dumps(definicoes(), indent=2, ensure_ascii=False) + '\n')
    total = sum((destino / f'{a}.ogg').stat().st_size for a in sons)
    print(f'{len(sons)} sons em {destino} ({total // 1024} KB) + sound_definitions.json')
    if args.previa:
        previa(sons, args.previa)


if __name__ == '__main__':
    main()
