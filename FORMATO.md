# Formato do projeto do Traço

Referência técnica para quem lê ou gera projetos do Traço em jogos e
ferramentas. Um projeto é um arquivo JSON (`.traco.json`).

**Como o Traço abre um arquivo** (editor e `node cli.js validar`): só recusa
o que impede de desenhar (não é um objeto JSON, `camadas` não é uma lista).
O resto é consertado com aviso: campo inválido vira o padrão, quadro-chave
depois do fim é descartado, forma com ponto sem `x`/`y` numérico é
descartada, cor `"#rgb"` vira `"#rrggbb"`. Campos desconhecidos são mantidos.
`versao` maior que 1 abre com aviso. `node cli.js validar --estrito` confere
o formato exato descrito aqui (útil para quem gera arquivos).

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
| `versao` | `1` (versão do formato) | não | `1` |
| `camadas` | lista de camadas (ao menos 1) | sim | |
| `pecas` | objeto `{ "id": peça }` (veja Peças) | não | `{}` |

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
| `peca` | instância de peça (veja Peças); com ela, `formas` fica `[]` | nenhuma |
| `caminho` | caminho de movimento até a próxima chave (veja Caminho de movimento) | nenhum |

`transf` (todos opcionais, pode escrever só os que mudam):

| Campo | Significado | Padrão |
|---|---|---|
| `x`, `y` | deslocamento da camada | `0` |
| `rot` | rotação em graus em volta do pivô | `0` |
| `escala` | tamanho (1 = normal) em volta do pivô | `1` |
| `alfa` | opacidade de 0 a 1 (fora disso é cortado) | `1` |

O **pivô** é o centro da caixa dos pontos (sem contar as alças) de todas as
formas da chave. Se as formas mudam de uma chave para a outra, o pivô também
muda; para girar algo sem que ele "ande", mantenha as formas iguais. Uma
chave sem formas (chave vazia) usa o pivô da última chave com desenho antes
dela.

## Forma

| Campo | Tipo | Padrão |
|---|---|---|
| `pts` | lista de pontos (ao menos 1) | obrigatório |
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
- Formas (só se A e B têm o mesmo número de formas): a forma `i` de A vira a forma `i` de B.
  - Mesmo número de pontos: o ponto `i` vira o ponto `i`. Você controla a
    correspondência.
  - Números de pontos diferentes: a forma com menos pontos ganha pontos no
    meio dos segmentos mais longos (divisão de de Casteljau, o desenho não
    muda) e a ordem dos pontos de B é girada/invertida para começar perto do
    primeiro ponto de A. Para controle fino use o mesmo número de pontos.
  - Cores misturadas canal a canal; com `null` de um lado, troca na metade.
    `esp` misturada. `fechado` vem de A.
- Números de **formas** diferentes: não há interpolação de forma; a camada
  mostra as formas de A até o quadro B − 1 (a `transf` continua animando).
- Nos quadros A e B a camada mostra exatamente a chave A e a chave B.
- Sem `interpolar`, a chave A fica parada até o quadro B − 1.

Para um ciclo (loop) num jogo, faça a última chave igual à primeira.

## Caminho de movimento

Com `caminho` numa chave A que tem `interpolar: true`, a camada (formas ou
peça) vai até a chave B seguindo uma curva em vez da linha reta.

As **pontas** da curva não são guardadas: são sempre as posições das chaves,
`posição = transf.x/y + pivô` (o pivô é o centro das formas, ou a origem da
peça; uma chave sem desenho usa o pivô da última chave com desenho antes
dela). Assim, mover A ou B leva a curva junto. O caminho guarda só o resto:

| Campo | Tipo | Padrão |
|---|---|---|
| `meio` | lista de pontos do meio (pode ser vazia), iguais aos das formas (`x`, `y`, `hx`, `hy` e, se quiser, `ex`, `ey`) | obrigatório |
| `saida` | `{x, y}`: alça da curva em A (a curva sai de A nessa direção) | `{x: 0, y: 0}` |
| `chegada` | `{x, y}`: alça da curva em B (a curva chega em B vindo de B − `chegada`) | `{x: 0, y: 0}` |
| `orientar` | true/false: gira a camada pela direção do caminho | `false` |

O `x`/`y` de um ponto do meio é **relativo à reta de A até B**: o ponto `k`
(contando de 0) de `n` fica em `A + (B − A)·(k+1)/(n+1) + (x, y)`. Com um ponto
só, `(0, -50)` é "50 acima do meio da reta". Mover B estica a curva como um
elástico: um ponto perto de B anda quase junto com B, um perto de A quase
não anda. Com A e B no mesmo lugar (um laço), os pontos são só deslocamentos
a partir de A. As alças (`hx`/`hy`, `ex`/`ey`, `saida`, `chegada`) são
vetores, como nas formas, e não mudam quando A ou B se movem.

O caminho é sempre aberto. Em cada quadro entre A e B:

1. `t = suavizar((q − A) / (B − A))`, como sempre.
2. `t` vira uma fração do **comprimento** do caminho: o ponto do caminho a
   `t·comprimento` do começo (velocidade constante ao longo da curva; a
   suavização continua valendo). `t` fora de 0 a 1 (antecipação,
   continuidade) segue reto na direção da ponta.
3. `x`/`y` misturados de A a B, como sempre, **mais** a diferença entre esse
   ponto e a reta de A até B: o pivô anda sobre a curva.

**Orientar.** Com `orientar`, a `rot` guardada nas chaves passa a contar a
partir da direção do caminho (0 = alinhada com a curva):

- No quadro A, aparece `rot de A + direção de saída` (se o trecho que chega
  em A também orienta, vale a direção de chegada desse trecho).
- No quadro B, aparece `rot de B + direção de chegada`.
- No meio, `direção no ponto + (rot de A relativa à saída, misturada até rot
  de B)`. Não há pulo em A nem em B.

As direções são ângulos em graus (0 = para a direita, 90 = para baixo). A de
saída fica entre −180 e 180; dentro do trecho a direção é contada sem pulos
(um laço completo gira 360); a de chegada que aparece em B é trazida para
entre −180 e 180, para o trecho seguinte não "desenrolar" a volta. Nada é
gravado nas chaves: desligar `orientar` só faz a `rot` guardada voltar a
valer como está. Sem `interpolar` ou sem chave depois, `caminho` fica
guardado mas não muda nada. O caminho não aparece no desenho nem nas
exportações.

Ao abrir, um `caminho` sem a lista `meio` (ou com ponto sem `x`/`y`
numéricos) é retirado com aviso, e a camada volta a ir reto; `saida` ou
`chegada` ilegíveis viram `{x: 0, y: 0}`.

Exemplo: `exemplos/caminho.json` (um avião de papel dá uma volta orientado
pelo caminho; uma bola pula num arco). Uma meia volta de raio 100, de A em
(100, 0) até B em (−100, 0), passando por (0, 100):

```json
"caminho": {
  "meio": [{ "x": 0, "y": 100, "hx": -55.23, "hy": 0 }],
  "saida": { "x": 0, "y": 55.23 },
  "chegada": { "x": 0, "y": -55.23 },
  "orientar": true
}
```

## Peças

Uma peça é um desenho reutilizável com **linha do tempo própria** (uma asa
batendo, um olho piscando). Fica em `pecas`, com um id que não muda quando
ela é renomeada:

| Campo | Tipo | Padrão |
|---|---|---|
| `nome` | texto | o id |
| `origem` | `{ x, y }`: pivô da peça, nas coordenadas dela | `{ x: 0, y: 0 }` |
| `quadros` | inteiro ≥ 1 | obrigatório |
| `camadas` | lista de camadas, iguais às do projeto | obrigatório |

As chaves das camadas de uma peça vão de 0 a `quadros - 1` da peça. Uma
chave (da cena ou de outra peça) mostra uma peça com `peca`:

| Campo | Significado | Padrão |
|---|---|---|
| `id` | id da peça em `pecas` | obrigatório |
| `inicio` | quadro da peça (contando do 0) mostrado no quadro da chave | `0` |
| `modo` | `"repete"`, `"uma-vez"` ou `"parada"` | `"repete"` |

- **Tempo de dentro**: no quadro `q` da camada, com a chave no quadro `k`, a
  peça mostra o quadro `inicio + (q − k)`. Em `"repete"` volta ao 0 depois do
  último (resto da divisão por `quadros`); em `"uma-vez"` para no último; em
  `"parada"` fica sempre em `inicio`.
- **Transformação**: a `transf` da chave move a peça inteira. O pivô é a
  `origem` da peça (fixo, não o centro do desenho), para a rotação não tremer
  quando o desenho de dentro muda.
- **Interpolação**: entre duas chaves que mostram a mesma peça, só a `transf`
  é misturada; o tempo de dentro continua contando da chave A. Se B mostra
  outra peça ou formas, aparece A (a `transf` continua animando).
- **Opacidade**: multiplica pela das camadas de dentro.
- Uma peça pode mostrar outras peças, mas **nunca ela mesma** (direta ou
  indiretamente). Ao abrir, a instância que fecha um ciclo é retirada com
  aviso, e uma instância de peça que não existe também. Por segurança o
  desenho não desce mais que 8 peças.
- No SVG, cada instância vira um `<g transform>` com as camadas da peça
  dentro (sem `<symbol>`/`<use>`).

Exemplo: `exemplos/peca.json` (um passarinho batendo a asa em ciclo
atravessa a cena; um segundo, menor, usa a mesma peça com `inicio` 3).

## Atlas da folha de sprites

Formato "JSON Hash" do TexturePacker: `frames` com um item por quadro
(`nome_000`, `nome_001`...), cada um com `frame {x,y,w,h}`, `rotated: false`,
`trimmed: false`, `spriteSourceSize`, `sourceSize` e `duration` (ms);
`animations` (lista dos nomes, para PixiJS) e `meta` com `image`, `size`,
`scale` e `frameTags` (uma animação com todos os quadros).

No editor dá para exportar só um intervalo de quadros; os nomes recomeçam em
`nome_000` no primeiro quadro escolhido. A imagem PNG precisa caber em
16384 px de lado e 16384² px de área (limite comum dos navegadores). Pela
linha de comando a folha sai em SVG (sem esse limite) com o mesmo atlas.

Phaser 3:

```js
this.load.atlas('bola', 'bola.png', 'bola.json');
this.anims.create({ key: 'quicar', frames: this.anims.generateFrameNames('bola', { prefix: 'bola_', start: 0, end: 23, zeroPad: 3 }), frameRate: 24, repeat: -1 });
```

PixiJS: `const folha = await Assets.load('bola.json'); new AnimatedSprite(folha.animations.bola);`
