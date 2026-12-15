# Traço

Editor de animação 2D vetorial que roda no navegador. Sem dependências,
sem build: HTML, CSS e JavaScript puro (módulos ES), cerca de 850 linhas.

## Como rodar

Os módulos ES não abrem direto do disco (`file://`), então sirva a pasta:

```
npx serve .            # ou: python3 -m http.server
```

e abra o endereço que aparecer. Testes da interpolação: `npm test` (Node 22).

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
- **Interpolação de forma**: quando as duas chaves têm formas com o mesmo
  número de pontos (ex.: retângulo vira elipse; mover um ponto com a seleção).
- **Papel vegetal** (onion skin): dois quadros antes e dois depois.
- **Tocar** (espaço), desfazer/refazer, salvamento automático no navegador.
- **Exportar**: vídeo WebM, página HTML que toca sozinha, PNG do quadro.
- **Salvar/Abrir** projeto em `.json`.

## Arquivos

| Arquivo | O que faz |
|---|---|
| `projeto.js` | Formato dos dados: projeto → camadas → quadros-chave → formas. Desfazer. |
| `render.js` | Desenha formas (Bézier cúbica) e calcula cada quadro: chave anterior, interpolação, suavização. |
| `ferramentas.js` | Caneta, pincel, formas, seleção, mover, balde, borracha. |
| `linha-do-tempo.js` | Monta a linha do tempo (camadas × quadros). |
| `exportar.js` | Salvar/abrir, vídeo, HTML e PNG. |
| `main.js` | Liga tudo: estado, tela, painel, teclado, play. |

## Formato de uma forma

Toda forma é uma lista de pontos `{x, y, hx, hy}`. A curva sai de cada ponto na
direção `+alça` e chega no próximo vindo de `-alça` (Bézier cúbica). Alça zero
dá canto reto. Assim retângulo, elipse, traço do pincel e caneta são a mesma
coisa, e a interpolação de forma é só misturar os números ponto a ponto.

## Próximos passos

- Símbolos (um desenho reutilizável com animação própria).
- Ossos e cinemática inversa.
- Movimento seguindo um caminho; interpolação de forma entre formas com
  números de pontos diferentes (reamostrar).
- Som, exportar GIF.
- Script de blocos: as suavizações já têm os nomes dos blocos de princípios do
  Animablocos; um bloco poderia gerar os quadros-chave de uma camada.

Licença MIT.
