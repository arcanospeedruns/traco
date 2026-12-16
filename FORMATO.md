# Formato do projeto do Traço

Um projeto do Traço é um arquivo JSON. Este documento descreve o formato
inteiro e o jeito recomendado de criar animações só com texto e terminal,
sem abrir o editor. Tudo aqui é verificado pelo `validar` (validar.js).

## Fluxo recomendado

1. Escreva o JSON (à mão ou com um script que usa `formas.js`).
2. `node cli.js validar anim.json` — imprime `ok` ou um erro por linha, com o
   caminho exato: `camadas[0].chaves.12.formas[0].pts[3].hx: deve ser número`.
   Código de saída 1 se houver erro.
3. `node cli.js resumo anim.json` — confere em texto: camadas, quadros-chave,
   o que interpola com qual suavização, avisos (reamostragem, formas que
   aparecem/somem, interpolar sem próxima chave) e a caixa que cada camada
   ocupa somando todos os quadros (avisa se sai do palco).
4. `node cli.js svg anim.json 5 q5.svg` — o quadro 5 como SVG, para conferir
   números exatos (`-` no lugar do arquivo imprime na tela).
5. `node cli.js folha anim.json saida` — `saida.svg` (todos os quadros em
   grade, fundo transparente) + `saida.json` (atlas). Para PNG, abra o
   projeto no editor e use **Folha de sprites**, ou converta o SVG.

`node cli.js novo anim.json` cria um projeto vazio válido para começar.
Códigos de saída: 0 ok, 1 projeto com erro, 2 comando/arquivo errado.

## Coordenadas e tempo

- Pixels, origem no canto de cima à esquerda, **y cresce para baixo**.
- `rot` em graus, positivo gira no sentido horário (na tela).
- Quadros contam a partir de **0** (o editor mostra "Quadro 1" para o 0).
  O último é `quadros - 1`. Duração em segundos = `quadros / fps`.

## Projeto

| Campo | Tipo | Obrigatório | Padrão |
|---|---|---|---|
| `largura`, `altura` | inteiro ≥ 1 | sim | |
| `fps` | inteiro ≥ 1 | sim | |
| `quadros` | inteiro ≥ 1 | sim | |
| `fundo` | cor `"#rrggbb"` | não | `"#ffffff"` |
| `versao` | `1` | não | `1` |
| `camadas` | lista de camadas (ao menos 1) | sim | |

A camada 0 fica **na frente**; a última fica no fundo.

## Camada

| Campo | Tipo | Padrão |
|---|---|---|
| `nome` | texto | `"Camada N"` |
| `visivel` | true/false | `true` |
| `chaves` | objeto `{ "número do quadro": chave }` | obrigatório |

Em cada quadro a camada mostra a chave **em vigor**: a última com número ≤ ao
quadro. Antes da primeira chave a camada não mostra nada. Números de chave
são inteiros de 0 a `quadros - 1`, escritos como texto (`"0"`, `"12"`).

## Chave (quadro-chave)

| Campo | Tipo | Padrão |
|---|---|---|
| `formas` | lista de formas (pode ser vazia) | obrigatório |
| `transf` | objeto transformação | tudo neutro |
| `interpolar` | true/false: anima até a próxima chave | `false` |
| `suavizar` | nome da suavização (tabela abaixo) | `"linear"` |

`transf` (todos opcionais, pode escrever só os que mudam):

| Campo | Significado | Padrão |
|---|---|---|
| `x`, `y` | deslocamento da camada | `0` |
| `rot` | rotação em graus em volta do pivô | `0` |
| `escala` | tamanho (1 = normal) em volta do pivô | `1` |
| `alfa` | opacidade de 0 a 1 (fora disso é cortado) | `1` |

O **pivô** é o centro da caixa dos pontos (sem contar as alças) de todas as
formas da chave. Se as formas mudam de uma chave para a outra, o pivô também
muda; para girar algo sem que ele "ande", mantenha as formas iguais.

## Forma

| Campo | Tipo | Padrão |
|---|---|---|
| `pts` | lista de pontos (ao menos 2) | obrigatório |
| `fechado` | true/false: liga o último ponto ao primeiro | `false` |
| `traco` | cor `"#rrggbb"` ou `null` | `"#000000"` |
| `esp` | espessura do traço (0 = sem traço) | `2` |
| `preench` | cor `"#rrggbb"` ou `null` (sem preenchimento) | `null` |

Traço com pontas e junções redondas. Preenchimento pela regra "nonzero".
As formas da chave são desenhadas em ordem: a última fica por cima.

## Ponto e alças

| Campo | Significado | Padrão |
|---|---|---|
| `x`, `y` | posição | obrigatório |
| `hx`, `hy` | alça de **saída**: a curva sai indo para `(x+hx, y+hy)` | `0` |
| `ex`, `ey` | alça de **entrada**, só se for diferente: a curva chega vindo de `(x−ex, y−ey)` | igual a `hx, hy` |

Cada trecho entre o ponto `a` e o seguinte `b` é uma Bézier cúbica com
controles `(a.x+a.hx, a.y+a.hy)` e `(b.x−b.ex, b.y−b.ey)`. Alças zero dão
linha reta e canto vivo. Círculo de raio r com 4 pontos: alça = 0,5523·r,
na direção da tangente (veja `elipse` em formas.js). `ex`/`ey` vêm juntos ou
nenhum dos dois; servem para curvas com bico e aparecem quando a interpolação
divide um segmento.

## Suavizações

`t` vai de 0 (chave A) a 1 (chave B).

| Nome | Efeito |
|---|---|
| `linear` | velocidade constante |
| `entrada` | começa devagar e acelera (queda) |
| `saida` | começa rápido e freia (subida, chegada) |
| `ambos` | devagar, rápido, devagar |
| `antecipacao` | recua um pouco (t < 0, uns 10%) antes de ir |
| `continuidade` | passa do ponto (t > 1, uns 10%) e volta |

## Regras de interpolação

Quando a chave A tem `interpolar: true` e existe uma chave B depois dela,
cada quadro `q` entre as duas usa `t = suavizar((q − A) / (B − A))`:

- `transf`: cada número é misturado (`a + (b − a)·t`). O pivô também.
- Formas: a forma `i` de A vira a forma `i` de B.
  - Mesmo número de pontos: o ponto `i` vira o ponto `i`. Você controla a
    correspondência.
  - Números diferentes: a forma com menos pontos ganha pontos no meio dos
    segmentos mais longos (sem mudar o desenho) e a ordem dos pontos de B é
    girada/invertida para ficar o mais perto possível de A. Funciona, mas
    para controle fino use o mesmo número de pontos.
  - Forma que só existe em A encolhe até sumir no próprio centro; forma que
    só existe em B cresce a partir do próprio centro.
  - Cores misturadas canal a canal; com `null` de um lado, troca na metade.
    `esp` misturada. `fechado` vem de A.
- No quadro B a camada mostra exatamente a chave B.
- Sem `interpolar`, a chave A fica parada até o quadro B − 1.

Para um ciclo (loop) num jogo, faça a última chave igual à primeira.

## Exemplo completo: bola quicando

`exemplos/bola.json`: a bola cai acelerando (`entrada`), amassa no chão
passando do ponto (`continuidade`), estica para subir com um pequeno recuo
antes (`antecipacao`) e freia no alto (`saida`). A sombra cresce e escurece
quando a bola chega perto do chão. Os campos com valor padrão foram omitidos.

```json
{
  "largura": 160,
  "altura": 200,
  "fps": 24,
  "quadros": 24,
  "camadas": [
    {
      "nome": "bola",
      "chaves": {
        "0": {
          "formas": [
            {
              "pts": [
                { "x": 100, "y": 40, "hx": 0, "hy": 11.05 },
                { "x": 80, "y": 60, "hx": -11.05, "hy": 0 },
                { "x": 60, "y": 40, "hx": 0, "hy": -11.05 },
                { "x": 80, "y": 20, "hx": 11.05, "hy": 0 }
              ],
              "fechado": true,
              "traco": "#1d1b26",
              "esp": 3,
              "preench": "#e8553e"
            }
          ],
          "interpolar": true,
          "suavizar": "entrada"
        },
        "8": {
          "formas": [
            {
              "pts": [
                { "x": 100, "y": 40, "hx": 0, "hy": 11.05 },
                { "x": 80, "y": 60, "hx": -11.05, "hy": 0 },
                { "x": 60, "y": 40, "hx": 0, "hy": -11.05 },
                { "x": 80, "y": 20, "hx": 11.05, "hy": 0 }
              ],
              "fechado": true,
              "traco": "#1d1b26",
              "esp": 3,
              "preench": "#e8553e"
            }
          ],
          "transf": { "y": 120 },
          "interpolar": true,
          "suavizar": "continuidade"
        },
        "10": {
          "formas": [
            {
              "pts": [
                { "x": 106, "y": 46, "hx": 0, "hy": 7.73 },
                { "x": 80, "y": 60, "hx": -14.36, "hy": 0 },
                { "x": 54, "y": 46, "hx": 0, "hy": -7.73 },
                { "x": 80, "y": 32, "hx": 14.36, "hy": 0 }
              ],
              "fechado": true,
              "traco": "#1d1b26",
              "esp": 3,
              "preench": "#e8553e"
            }
          ],
          "transf": { "y": 120 },
          "interpolar": true,
          "suavizar": "antecipacao"
        },
        "13": {
          "formas": [
            {
              "pts": [
                { "x": 96, "y": 34, "hx": 0, "hy": 14.36 },
                { "x": 80, "y": 60, "hx": -8.84, "hy": 0 },
                { "x": 64, "y": 34, "hx": 0, "hy": -14.36 },
                { "x": 80, "y": 8, "hx": 8.84, "hy": 0 }
              ],
              "fechado": true,
              "traco": "#1d1b26",
              "esp": 3,
              "preench": "#e8553e"
            }
          ],
          "transf": { "y": 100 },
          "interpolar": true,
          "suavizar": "saida"
        },
        "23": {
          "formas": [
            {
              "pts": [
                { "x": 100, "y": 40, "hx": 0, "hy": 11.05 },
                { "x": 80, "y": 60, "hx": -11.05, "hy": 0 },
                { "x": 60, "y": 40, "hx": 0, "hy": -11.05 },
                { "x": 80, "y": 20, "hx": 11.05, "hy": 0 }
              ],
              "fechado": true,
              "traco": "#1d1b26",
              "esp": 3,
              "preench": "#e8553e"
            }
          ]
        }
      }
    },
    {
      "nome": "sombra",
      "chaves": {
        "0": {
          "formas": [
            {
              "pts": [
                { "x": 102, "y": 182, "hx": 0, "hy": 2.76 },
                { "x": 80, "y": 187, "hx": -12.15, "hy": 0 },
                { "x": 58, "y": 182, "hx": 0, "hy": -2.76 },
                { "x": 80, "y": 177, "hx": 12.15, "hy": 0 }
              ],
              "fechado": true,
              "esp": 0,
              "preench": "#000000"
            }
          ],
          "transf": { "escala": 0.5, "alfa": 0.15 },
          "interpolar": true,
          "suavizar": "entrada"
        },
        "8": {
          "formas": [
            {
              "pts": [
                { "x": 102, "y": 182, "hx": 0, "hy": 2.76 },
                { "x": 80, "y": 187, "hx": -12.15, "hy": 0 },
                { "x": 58, "y": 182, "hx": 0, "hy": -2.76 },
                { "x": 80, "y": 177, "hx": 12.15, "hy": 0 }
              ],
              "fechado": true,
              "esp": 0,
              "preench": "#000000"
            }
          ],
          "transf": { "alfa": 0.35 }
        },
        "13": {
          "formas": [
            {
              "pts": [
                { "x": 102, "y": 182, "hx": 0, "hy": 2.76 },
                { "x": 80, "y": 187, "hx": -12.15, "hy": 0 },
                { "x": 58, "y": 182, "hx": 0, "hy": -2.76 },
                { "x": 80, "y": 177, "hx": 12.15, "hy": 0 }
              ],
              "fechado": true,
              "esp": 0,
              "preench": "#000000"
            }
          ],
          "transf": { "alfa": 0.35 },
          "interpolar": true,
          "suavizar": "saida"
        },
        "23": {
          "formas": [
            {
              "pts": [
                { "x": 102, "y": 182, "hx": 0, "hy": 2.76 },
                { "x": 80, "y": 187, "hx": -12.15, "hy": 0 },
                { "x": 58, "y": 182, "hx": 0, "hy": -2.76 },
                { "x": 80, "y": 177, "hx": 12.15, "hy": 0 }
              ],
              "fechado": true,
              "esp": 0,
              "preench": "#000000"
            }
          ],
          "transf": { "escala": 0.5, "alfa": 0.15 }
        }
      }
    }
  ]
}
```

`node cli.js resumo exemplos/bola.json` mostra, entre outras linhas:

```
camada 0 "bola"
  chave 0: x=0 y=0 rot=0 escala=1 alfa=1 | interpola até 8 (entrada)
    1 forma(s): [4 pts fechada preench #e8553e traço #1d1b26 3]
  chave 8: x=0 y=120 rot=0 escala=1 alfa=1 | interpola até 10 (continuidade)
  ...
  caixa em todos os quadros: x 51.61..108.39, y 18.5..183.28 (dentro do palco)
```

## Gerar formas por script

`formas.js` não depende de navegador:

```js
import { retangulo, elipse, poligono, estrela, linha } from './formas.js';
const estilo = { preench: '#39c5bb', traco: '#1d1b26', esp: 3 };
elipse(80, 40, 20, 20, estilo);       // centro, raio x, raio y: 4 pontos
retangulo(10, 10, 50, 30, estilo);    // canto, largura, altura: 4 pontos
poligono(50, 50, 20, 6, estilo);      // hexágono, primeiro vértice para cima
estrela(50, 50, 30, 12, 5, estilo);   // 10 pontos
linha([[0, 0], [40, 10]], estilo);    // aberta
```

## Atlas da folha de sprites

Formato "JSON Hash" do TexturePacker: `frames` com um item por quadro
(`nome_000`, `nome_001`...), cada um com `frame {x,y,w,h}`, `rotated: false`,
`trimmed: false`, `spriteSourceSize`, `sourceSize` e `duration` (ms);
`animations` (lista dos nomes, para PixiJS) e `meta` com `image`, `size`,
`scale` e `frameTags` (uma animação com todos os quadros).

Phaser 3:

```js
this.load.atlas('bola', 'bola.png', 'bola.json');
this.anims.create({ key: 'quicar', frames: this.anims.generateFrameNames('bola', { prefix: 'bola_', start: 0, end: 23, zeroPad: 3 }), frameRate: 24, repeat: -1 });
```

PixiJS: `const folha = await Assets.load('bola.json'); new AnimatedSprite(folha.animations.bola);`
