<div align="center">

<img src="docs/images/logo.png" width="128" alt="Logo do Wings & Wheels">

# Wings & Wheels

**Cinco veículos para o Minecraft Bedrock, montados no seu hangar: teco-teco, girocóptero, buggy, lancha e balão.**

[![CurseForge](https://img.shields.io/badge/CurseForge-baixar-F16436)](https://www.curseforge.com/minecraft-bedrock/addons/wings-wheels)
[![Minecraft Bedrock](https://img.shields.io/badge/Minecraft%20Bedrock-26.50%2B-3C8527)](#requisitos)
[![Idiomas](https://img.shields.io/badge/Idiomas-EN%20|%20PT--BR-D9534F)](#guia-dentro-do-jogo)
[![Licença](https://img.shields.io/badge/Licença-Todos%20os%20direitos%20reservados-lightgrey)](LICENSE)

[English](README.md) · **Português**

<img src="docs/images/cover.webp" alt="Capa do Wings & Wheels: os cinco veículos" width="100%">

</div>

## Baixar

**[Baixe no CurseForge](https://www.curseforge.com/minecraft-bedrock/addons/wings-wheels)**, abra o arquivo `.mcaddon` e o Minecraft importa os dois pacotes. Depois ligue o pacote de comportamento e o de recursos nas configurações do mundo.

### Requisitos

- Minecraft Bedrock 26.50 ou mais novo.
- Sem cheats, comandos nem opções experimentais.
- Funciona em mundo de um jogador e em servidor dedicado.

## O que ele faz

- **Teco-teco.** 2 lugares. Voa para onde você olha, com a velocidade no slot da hotbar: 5 a 15 blocos/s, ou até 32 com o Motor Turbo.
- **Girocóptero.** 4 lugares. Segure espaço para subir e solte para descer devagar.
- **Buggy.** 2 lugares e bagageiro, só para a terra.
- **Lancha.** Rápida na água, e aceita o Motor Turbo.
- **Balão.** 6 lugares, a tranquilos 7 blocos/s.
- **Flutuadores.** O avião e o girocóptero viram hidroaviões.
- **16 cores.** Ponha um corante na tela do veículo. Ele não gasta.
- **Combustível de fornalha.** Carvão, madeira ou balde de lava enchem o tanque. Sem combustível, o avião plana.
- **Cabe num item.** Bata no veículo vazio para guardar com carga, combustível, cor e peças dentro.

<table>
  <tr>
    <td width="50%"><img src="docs/images/teco-teco.webp" alt="O Teco-teco"></td>
    <td width="50%"><img src="docs/images/gyrocopter.webp" alt="O girocóptero"></td>
  </tr>
  <tr>
    <td align="center"><sub>Teco-teco</sub></td>
    <td align="center"><sub>Girocóptero</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/images/buggy.webp" alt="O buggy"></td>
    <td width="50%"><img src="docs/images/speedboat.webp" alt="A lancha"></td>
  </tr>
  <tr>
    <td align="center"><sub>Buggy</sub></td>
    <td align="center"><sub>Lancha</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/images/balloon.webp" alt="O balão"></td>
    <td width="50%"><img src="docs/images/hangar.webp" alt="O Hangar de Montagem"></td>
  </tr>
  <tr>
    <td align="center"><sub>Balão</sub></td>
    <td align="center"><sub>O Hangar de Montagem</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/images/colors.webp" alt="Veículos em várias cores"></td>
    <td width="50%"><img src="docs/images/night.webp" alt="Luzes dos veículos à noite"></td>
  </tr>
  <tr>
    <td align="center"><sub>16 cores</sub></td>
    <td align="center"><sub>Luzes que piscam à noite</sub></td>
  </tr>
</table>

## Receitas

1. **Chapas de Metal:** 1 bloco de ferro no cortador de pedra dá 8.
2. **Hangar de Montagem:** na mesa de trabalho.
3. **Peças e depois veículos:** no Hangar.

<table>
  <tr>
    <td width="50%"><img src="docs/images/recipes-1.webp" alt="Receitas, passo 1"></td>
    <td width="50%"><img src="docs/images/recipes-2.webp" alt="Receitas, passo 2"></td>
  </tr>
  <tr>
    <td align="center"><sub>Passo 1</sub></td>
    <td align="center"><sub>Passo 2</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/images/recipes-3.webp" alt="Receitas, passo 3"></td>
    <td width="50%"><img src="docs/images/recipes-4.webp" alt="Receitas, passo 4"></td>
  </tr>
  <tr>
    <td align="center"><sub>Passo 3</sub></td>
    <td align="center"><sub>Passo 4</sub></td>
  </tr>
</table>

## Guia dentro do jogo

<img src="docs/images/guide.webp" alt="O livro-guia aberto (em inglês), com abas à esquerda e uma página com imagens" width="100%">

Todo jogador ganha um livro-guia na primeira entrada, em português ou inglês, conforme o idioma do jogo. Perdeu? Faça outro: livro + Chapa de Metal.

## Pilotar

- **Abrir a tela do veículo:** agache e clique no veículo, ou abra o inventário montado nele. Lá ficam o baú, o corante, os flutuadores, o turbo e o combustível.
- **Volume dos motores**, para quem cuida do servidor: `/scriptevent aviao:som 0.5` (0 é mudo, 1 é normal).

<img src="docs/images/fuel.webp" alt="O tanque de combustível na tela do veículo" width="100%">

## Desenvolvimento

Precisa de Node 22 ou mais novo. Os scripts que desenham as texturas usam Python 3 com Pillow.

```sh
npm test                  # sem dependências para instalar
bash tools/build.sh       # testa e empacota em dist/
```

O build gera `dist/wings-and-wheels-<versão>.mcaddon`, para importar no Minecraft, e `dist/wings-and-wheels-server.tgz`, com as duas pastas para um servidor dedicado.

### Refazer texturas e modelos

```sh
python3 tools/gerar_aviao.py            # entidades e itens do avião
python3 tools/gerar_veiculos_pack.py    # os outros quatro veículos
python3 tools/gerar_modelos.py          # modelos, pinturas, luzes e animações
python3 tools/retrato.py                # ícones dos itens e do pacote
python3 tools/gerar_tela.py             # a tela do veículo
python3 tools/gerar_sons.py             # sons; precisa de numpy, scipy e oggenc
```

### Como é feito

- **Pacote de comportamento** (`Aviaobe`): voo, combustível e a tela do veículo rodam na Script API. A física são funções simples em `scripts/lib`, cobertas pelos testes.
- **Pacote de recursos** (`Aviaore`): modelos, pinturas, sons, textos e o guia.
- Entidades, modelos, texturas e sons saem dos scripts de `tools`. Mude o script, não o arquivo gerado.
- A janela do guia (`ui/server_form.json`) é igual nos nossos quatro add-ons, para cada guia abrir certo quando estão juntos. Mude nos quatro ou em nenhum.
- Os textos que o jogador vê ficam nos arquivos `.lang`, nos dois idiomas.

## Licença

© 2026 Adriano Rodrigues. [Todos os direitos reservados](LICENSE): não republique nem reaproveite o código, a arte ou os sons sem permissão por escrito.

Não é um produto oficial do Minecraft. Não é aprovado pela Mojang ou pela Microsoft nem tem ligação com elas.
