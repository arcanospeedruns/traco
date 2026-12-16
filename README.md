# Traço

Editor de animação 2D vetorial que roda no navegador. Você desenha, cria
quadros-chave na linha do tempo e o Traço faz o meio do caminho. Gratuito,
de código aberto (MIT), sem instalar nada além de um navegador.

## Como começar

Baixe ou clone esta pasta e, dentro dela, rode:

```
npx serve .
```

Abra o endereço que aparecer (algo como `http://localhost:3000`). Sem Node,
`python3 -m http.server` também serve. Seu trabalho fica guardado no próprio
navegador enquanto você mexe; para levar para outro lugar use **Salvar**, que
baixa um arquivo `.traco.json`, e **Abrir** para continuar depois.

Para ver exemplos prontos, abra `exemplos/bola.json` (uma bola quicando),
`exemplos/peca.json` (passarinhos que batem as asas enquanto voam) ou
`exemplos/caminho.json` (um avião de papel que dá uma volta no ar).

## Ferramentas

| Ferramenta | Tecla | O que faz |
|---|---|---|
| Selecionar | V | Clica numa forma para escolher; arrasta para mover. Na forma escolhida, arrasta um quadradinho para mover só aquele ponto. Delete apaga. |
| Mover camada | M | Move a camada inteira. É isso que a interpolação anima. |
| Caneta | P | Clique cria um ponto reto, clique e arraste cria uma curva. Clique no primeiro ponto para fechar; Enter ou Esc termina. |
| Pincel | B | Desenho à mão livre, com a linha suavizada. |
| Retângulo | R | Arraste de um canto ao outro. |
| Elipse | O | Arraste de um canto ao outro. |
| Balde | K | Pinta o preenchimento da forma clicada. |
| Borracha | E | Apaga a forma clicada. |
| Caminho | C | Desenha a curva que a camada segue até a próxima chave (veja Caminho de movimento). Só funciona com Interpolar ligado. |

As cores de traço e preenchimento ficam embaixo das ferramentas; a espessura,
no painel da direita.

## Animar

- **Quadro-chave** (F6): guarda o desenho do quadro atual. **Chave vazia**
  (F7) começa um desenho do zero, no lugar onde a camada estava. Num quadro
  que já é chave, F6 e F7 criam a chave no quadro seguinte (nada é apagado). Shift+F6 apaga a chave (a única
  chave de uma camada fica).
- Entre duas chaves a camada repete a primeira. Marque **Interpolar até a
  próxima chave** para o Traço animar sozinho posição, rotação, escala e
  opacidade (painel da direita).
- **Suavização**: linear, suavizar entrada, suavizar saída, os dois,
  antecipação (recua antes de ir) e continuidade (passa do ponto e volta).
- **Mudar a forma**: se as duas chaves têm o mesmo número de formas, cada
  forma se transforma na forma correspondente da outra chave (a primeira na
  primeira, a segunda na segunda...). Para controle fino, edite os pontos com
  a ferramenta Selecionar.
- **Camadas**: + Camada, − Camada, ↑ e ↓ para mudar a ordem. A de cima da
  lista fica na frente. Clique no nome para renomear e na bolinha para
  esconder.
- **Papel vegetal**: mostra clarinhos os dois quadros antes e os dois depois.

### Caminho de movimento

Para a camada fazer uma curva (um avião dando uma volta, uma bola num arco)
em vez de ir em linha reta até a próxima chave:

1. Na primeira chave, marque **Interpolar até a próxima chave** (precisa
   haver uma chave depois).
2. Escolha a ferramenta **Caminho** (tecla C, ou **Desenhar caminho** no
   painel da direita) e desenhe no palco como com a caneta: clique põe um
   ponto, clique e arraste faz curva. Enter (ou clicar de novo no último
   ponto) termina.
3. Pronto: a camada sai do começo do caminho na primeira chave e chega ao
   fim dele na segunda. Ou seja, **as duas chaves vão para as pontas do que
   você desenhou** (se desenhou de trás para a frente, o Traço percebe e
   vira o caminho). A velocidade ao longo da curva é constante, e a
   suavização escolhida continua valendo.

O caminho aparece tracejado em azul quando a camada está escolhida (nunca
nos vídeos e arquivos exportados), e um risco azul na linha do tempo marca
o trecho. As pontas do caminho são as próprias chaves: **mova a camada numa
das chaves e a curva vai junto**, esticando como um elástico. Com a seta
(Selecionar), arraste os quadradinhos azuis (pontos do meio) e as bolinhas
(alças, que dão a curvatura) para ajustar; dá para fazer isso em qualquer
quadro do trecho, inclusive no da segunda chave.

**Orientar pelo caminho** faz a camada girar acompanhando a curva (o bico do
avião aponta para onde ele vai). Com ele ligado, a **Rotação** das duas
chaves passa a contar a partir da direção do caminho: 0 é "alinhado com a
curva"; ponha 20 para o avião ir sempre um pouco empinado. O campo mostra a
rotação como você vê no palco e continua editável; desligar Orientar não
apaga nada.

**Apagar caminho** volta à linha reta, com as chaves onde estão (funciona
mesmo com Interpolar desligado). Um quadro-chave novo (F6 ou F7) no meio do
trecho divide o caminho em dois sem mudar o movimento; apagar a segunda
chave (Shift+F6) faz o caminho ir até a chave seguinte. Também funciona com
peças. Veja `exemplos/caminho.json`.

| Atalho | Ação |
|---|---|
| Espaço | Tocar / pausar |
| ← → ou , . | Quadro anterior / próximo |
| Ctrl+Z / Ctrl+Shift+Z (ou Ctrl+Y) | Desfazer / refazer |
| F6 / F7 / Shift+F6 | Quadro-chave / chave vazia / apagar chave |
| F8 | Transformar em peça |
| Ctrl+Shift+B | Soltar peça (vira desenho solto) |
| Esc | Sair da peça aberta |

## Peças

Uma peça é um desenho que se reaproveita e tem a **própria linha do tempo**:
anime a asa batendo uma vez dentro da peça e depois só mova o passarinho
pela cena; a asa continua batendo sozinha.

- **Transformar em peça** (F8, ou o botão embaixo das ferramentas): o
  desenho todo da camada atual, na chave em vigor, vira uma peça. Ela
  aparece na lista **Peças**, no painel da direita. Uma chave que se
  transforma em outra (mudar a forma) não vira peça: a animação mudaria.
- **Editar por dentro**: dois cliques na peça (com Selecionar ou Mover) ou
  o botão **Editar peça**. A cena fica clarinha por baixo, para você
  desenhar no lugar certo. Lá dentro há camadas, quadros-chave e papel
  vegetal como na cena. Para a peça ficar mais longa, clique numa das
  células apagadas depois do fim da linha do tempo (ou aperte F6 no último
  quadro); o número de quadros também fica em **Peça aberta**. Volte pela
  trilha em cima do palco (Cena › Nome), com Esc ou com dois cliques no
  vazio.
- **Usar de novo**: arraste a peça da lista para o palco, ou clique em
  **Pôr**. Ela entra numa camada nova, no quadro atual. Mudou a peça, mudam
  todas as cópias.
- **Mover e animar**: com Selecionar ou Mover, arraste a peça inteira. A
  interpolação anima posição, rotação (em volta da origem da peça), escala e
  opacidade, como numa camada comum.
- **Tempo da peça** (painel da direita, com a chave da peça escolhida):
  repetir sem parar, tocar uma vez e parar, ou ficar parada num quadro; e em
  que quadro da peça ela começa (bom para duas cópias não baterem as asas
  juntas).
- **Soltar peça** (Ctrl+Shift+B ou o botão no painel): a peça vira desenho
  solto naquela chave, exatamente como aparece no quadro atual.
- Na lista: dois cliques no nome renomeia; × apaga uma peça que não está em
  uso.

## Exportar

- **Vídeo**: arquivo WebM, no ritmo de quadros por segundo do projeto.
- **HTML**: uma página que toca a animação sozinha, para pôr num site.
- **PNG** e **SVG**: o quadro atual da cena como imagem (SVG continua
  vetorial), mesmo com uma peça aberta.
- **Folha de sprites (para jogos)**: todos os quadros numa imagem só, em
  grade, mais um arquivo que diz onde está cada quadro. Antes de exportar dá
  para escolher colunas, quais quadros e se o fundo vai junto, e ver o
  tamanho final da imagem.

Os arquivos baixados levam o nome do projeto aberto.

## Para desenvolvedores e jogos

Sem navegador, com Node 22:

```
node cli.js validar anim.json [--estrito]   # abre como o editor e lista o que precisou ajustar
node cli.js svg anim.json 5 q5.svg          # quadro 5 (contando do 0) em SVG
node cli.js folha anim.json saida           # saida.svg (grade) + saida.json (atlas Phaser/PixiJS)
```

O formato do arquivo, as regras de interpolação e o atlas estão em
[FORMATO.md](FORMATO.md).

## Contribuir

- Tudo em português: código, comentários, textos da interface e commits.
- Sem dependências e sem etapa de build: HTML, CSS e JavaScript puro em
  módulos ES.
- Código curto e fácil de explicar; cada arquivo começa com um comentário
  dizendo o que faz.
- Testes com `npm test` (Node 22). O desenho, a interpolação e as exportações
  rodam no Node, sem navegador.

Licença MIT.
