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

Para ver um exemplo pronto, abra `exemplos/bola.json` (uma bola quicando).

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

As cores de traço e preenchimento ficam embaixo das ferramentas; a espessura,
no painel da direita.

## Animar

- **Quadro-chave** (F6): guarda o desenho do quadro atual. **Chave vazia**
  (F7) começa um desenho do zero. Shift+F6 apaga a chave.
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

| Atalho | Ação |
|---|---|
| Espaço | Tocar / pausar |
| ← → ou , . | Quadro anterior / próximo |
| Ctrl+Z / Ctrl+Shift+Z (ou Ctrl+Y) | Desfazer / refazer |
| F6 / F7 / Shift+F6 | Quadro-chave / chave vazia / apagar chave |

## Exportar

- **Vídeo**: arquivo WebM, no ritmo de quadros por segundo do projeto.
- **HTML**: uma página que toca a animação sozinha, para pôr num site.
- **PNG** e **SVG**: o quadro atual como imagem (SVG continua vetorial).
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
