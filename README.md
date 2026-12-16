# Traço

Editor de animação 2D vetorial que roda no navegador. Sem dependências,
sem build: HTML, CSS e JavaScript puro (módulos ES). O núcleo também roda no
Node, então dá para criar e exportar animações só pela linha de comando.

## Como rodar

Os módulos ES não abrem direto do disco (`file://`), então sirva a pasta:

```
npx serve .            # ou: python3 -m http.server
```

e abra o endereço que aparecer. Testes: `npm test` (Node 22).

## O que já tem

- **Desenho vetorial**: caneta Bézier (clique = ponto, arraste = curva,
  clique no primeiro ponto fecha, Enter termina), pincel com suavização,
  retângulo, elipse, balde (preenchimento) e borracha.
- **Seleção**: arrasta a forma inteira; na forma selecionada, arrasta um ponto.
- **Linha do tempo** com camadas (mostrar/esconder, renomear, ordem) e
  quadros-chave: F6 copia o desenho atual, F7 cria chave vazia, Shift+F6 apaga.
- **Interpolação de movimento** (posição, rotação, escala, opacidade) com
  suavizações nomeadas pelos princípios da animação: suavizar entrada/saída,
  antecipação e continuidade.
- **Interpolação de forma**: ponto a ponto quando as formas têm o mesmo
  número de pontos; com números diferentes, a forma com menos pontos é
  reamostrada sem mudar o desenho (ex.: quadrado vira estrela). Formas que
  sobram encolhem até sumir; formas novas crescem.
- **Papel vegetal** (onion skin): dois quadros antes e dois depois.
- **Tocar** (espaço), desfazer/refazer, salvamento automático no navegador.
- **Exportar**: vídeo WebM, página HTML que toca sozinha, PNG do quadro,
  folha de sprites (PNG em grade + atlas JSON para Phaser/PixiJS).
- **Salvar/Abrir** projeto em `.json`.

## Usar pela linha de comando

Sem navegador, com Node 22. O formato do JSON está em [FORMATO.md](FORMATO.md).

```
node cli.js novo anim.json            # projeto vazio válido
node cli.js validar anim.json         # "ok" ou erros com o caminho exato
node cli.js resumo anim.json          # camadas, chaves, interpolação, caixas
node cli.js svg anim.json 5 q5.svg    # quadro 5 (conta a partir de 0) em SVG
node cli.js folha anim.json saida     # saida.svg (grade) + saida.json (atlas)
```

Exemplo pronto: `exemplos/bola.json`.

## Arquivos

| Arquivo | O que faz |
|---|---|
| `projeto.js` | Formato dos dados: projeto → camadas → quadros-chave → formas. Desfazer. |
| `render.js` | Desenha formas (Bézier cúbica) e calcula cada quadro: chave anterior, interpolação, suavização. |
| `matriz.js` | Matriz 2D `[a,b,c,d,e,f]` (o desenho não depende do navegador). |
| `reamostrar.js` | Iguala números de pontos para a interpolação de forma (de Casteljau) e alinha os pontos. |
| `formas.js` | Formas prontas: retângulo, elipse, polígono, estrela, linha. |
| `validar.js` | Confere um projeto (erros com caminho exato) e completa campos opcionais. |
| `svg.js` | Quadro e folha de sprites em SVG, sem navegador. |
| `folha.js` | Grade da folha de sprites e atlas JSON (TexturePacker "JSON Hash"). |
| `cli.js` | Linha de comando: validar, resumo, svg, folha, novo. |
| `ferramentas.js` | Caneta, pincel, formas, seleção, mover, balde, borracha. |
| `linha-do-tempo.js` | Monta a linha do tempo (camadas × quadros). |
| `exportar.js` | Salvar/abrir, vídeo, HTML, PNG e folha de sprites. |
| `main.js` | Liga tudo: estado, tela, painel, teclado, play. |

## Formato de uma forma

Toda forma é uma lista de pontos `{x, y, hx, hy}`. A curva sai de cada ponto na
direção `+alça` e chega no próximo vindo de `-alça` (Bézier cúbica). Alça zero
dá canto reto. Assim retângulo, elipse, traço do pincel e caneta são a mesma
coisa, e a interpolação de forma é só misturar os números ponto a ponto.
Formato completo do projeto: [FORMATO.md](FORMATO.md).

## Próximos passos

- Símbolos (um desenho reutilizável com animação própria).
- Ossos e cinemática inversa.
- Movimento seguindo um caminho.
- PNG direto pela linha de comando (hoje a folha sai em SVG; PNG pelo editor).
- Som, exportar GIF.
- Script de blocos: as suavizações já têm os nomes dos blocos de princípios do
  Animablocos; um bloco poderia gerar os quadros-chave de uma camada.

Licença MIT.
