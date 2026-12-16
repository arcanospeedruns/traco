#!/usr/bin/env node
// Linha de comando do Traço: valida, resume e exporta projetos .json sem
// navegador. Feita para quem trabalha só com texto e terminal.
// Uso: node cli.js <comando> arquivo.json [...]   (ver AJUDA abaixo)
// Saída: 0 = ok, 1 = projeto com erro, 2 = comando ou arquivo errado.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { novoProjeto, indices } from './projeto.js';
import { validarProjeto, completarProjeto } from './validar.js';
import { estadoCamada, matriz, segmentos } from './render.js';
import { aplicar } from './matriz.js';
import { quadroSVG, folhaSVG } from './svg.js';
import { nomeQuadro } from './folha.js';

const AJUDA = `Traço: linha de comando

  node cli.js validar arquivo.json            confere o projeto; imprime erros ou "ok"
  node cli.js resumo arquivo.json             descreve camadas, chaves e caixas em texto
  node cli.js svg arquivo.json <q> [saida]    SVG do quadro q (começa em 0); saida "-" = tela
  node cli.js folha arquivo.json [saida]      folha de sprites: saida.svg + saida.json (atlas)
        --colunas N   colunas da grade      --fundo   pinta o fundo (padrão: transparente)
  node cli.js novo [saida.json]               projeto vazio válido (sem saida: imprime)

Formato do arquivo: FORMATO.md. Saída: 0 ok, 1 projeto com erro, 2 uso errado.`;

class ErroUso extends Error {}

// Lê e confere o projeto. Erro de JSON mostra a linha e uma seta na coluna.
function lerProjeto(arquivo) {
  if (!arquivo) throw new ErroUso('falta o arquivo .json do projeto');
  if (!existsSync(arquivo)) throw new ErroUso(`arquivo não existe: ${arquivo}`);
  const texto = readFileSync(arquivo, 'utf8').replace(/^﻿/, '');
  let p;
  try { p = JSON.parse(texto); } catch (e) {
    const pos = Number(e.message.match(/position (\d+)/)?.[1] ?? texto.length);
    const antes = texto.slice(0, pos).split('\n'), linha = antes.length, coluna = antes.at(-1).length + 1;
    const trecho = texto.split('\n')[linha - 1] ?? '';
    throw new ErroUso(`JSON inválido em ${arquivo}, linha ${linha}, coluna ${coluna}: ${e.message}\n  ${trecho}\n  ${' '.repeat(coluna - 1)}^`);
  }
  const erros = validarProjeto(p);
  return { projeto: erros.length ? null : completarProjeto(p), erros };
}

// Para comandos que precisam de um projeto válido.
function projetoValido(arquivo) {
  const { projeto, erros } = lerProjeto(arquivo);
  if (erros.length) { const e = new Error(listarErros(arquivo, erros)); e.codigo = 1; throw e; }
  return projeto;
}
const listarErros = (arquivo, erros) => `${arquivo}: ${erros.length} erro(s)\n` + erros.map((e) => '  ' + e).join('\n');

function gravar(caminho, texto) {
  if (caminho === '-') return process.stdout.write(texto);
  writeFileSync(caminho, texto);
  console.log(`gravado: ${caminho}`);
}
const semExtensao = (arquivo) => join(dirname(arquivo), basename(arquivo).replace(/\.(traco\.)?(json|svg|png)$/i, ''));

// ---- resumo ----
const num = (v) => String(Math.round(v * 100) / 100);

function descreverFormas(formas) {
  if (!formas.length) return 'vazia';
  const uma = (f) => `${f.pts.length} pts ${f.fechado ? 'fechada' : 'aberta'}${f.preench ? ' preench ' + f.preench : ''}${f.esp > 0 ? ` traço ${f.traco} ${num(f.esp)}` : ''}`;
  return `${formas.length} forma(s): ` + formas.map((f) => `[${uma(f)}]`).join(' ');
}

// Caixa da camada no palco somando todos os quadros (inclui meia espessura do traço).
function caixaCamada(projeto, camada) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let q = 0; q < projeto.quadros; q++) {
    const e = estadoCamada(camada, q);
    if (!e) continue;
    const m = matriz(e), margem = (f) => (f.esp > 0 ? (f.esp / 2) * Math.abs(e.transf.escala) : 0);
    for (const f of e.formas) {
      let ant = f.pts[0];
      const pontos = [ant];
      for (const [c1x, c1y, c2x, c2y, x, y] of segmentos(f)) {
        for (let k = 1; k <= 8; k++) {
          const t = k / 8, s = 1 - t;
          pontos.push({ x: s ** 3 * ant.x + 3 * s * s * t * c1x + 3 * s * t * t * c2x + t ** 3 * x, y: s ** 3 * ant.y + 3 * s * s * t * c1y + 3 * s * t * t * c2y + t ** 3 * y });
        }
        ant = { x, y };
      }
      for (const p of pontos.map((p) => aplicar(m, p))) {
        x0 = Math.min(x0, p.x - margem(f)); x1 = Math.max(x1, p.x + margem(f));
        y0 = Math.min(y0, p.y - margem(f)); y1 = Math.max(y1, p.y + margem(f));
      }
    }
  }
  return x0 === Infinity ? null : { x0, y0, x1, y1 };
}

function resumo(arquivo, projeto) {
  const p = projeto, linhas = [];
  linhas.push(`${arquivo}`);
  linhas.push(`palco ${p.largura}x${p.altura}, ${p.fps} quadros/s, ${p.quadros} quadros (0 a ${p.quadros - 1}, ${num(p.quadros / p.fps)} s), fundo ${p.fundo}`);
  linhas.push(`${p.camadas.length} camada(s); a camada 0 fica na frente`);
  p.camadas.forEach((c, n) => {
    linhas.push(`camada ${n} "${c.nome}"${c.visivel ? '' : ' (escondida)'}`);
    const ids = indices(c);
    if (!ids.length) linhas.push('  sem quadros-chave: não mostra nada');
    ids.forEach((i, k) => {
      const ch = c.chaves[i], prox = ids[k + 1], t = ch.transf;
      let trecho;
      if (prox === undefined) trecho = `parada até o fim${ch.interpolar ? ' (interpolar ligado, mas não há próxima chave)' : ''}`;
      else if (!ch.interpolar) trecho = `parada até ${prox - 1}`;
      else {
        const b = c.chaves[prox].formas, a = ch.formas;
        const avisos = [];
        if (a.length !== b.length) avisos.push(`formas ${a.length}→${b.length}: as que sobram encolhem/crescem no centro`);
        a.forEach((f, j) => { if (b[j] && b[j].pts.length !== f.pts.length) avisos.push(`forma ${j} pts ${f.pts.length}→${b[j].pts.length}: reamostrada`); });
        trecho = `interpola até ${prox} (${ch.suavizar})${avisos.length ? '; ' + avisos.join('; ') : ''}`;
      }
      linhas.push(`  chave ${i}: x=${num(t.x)} y=${num(t.y)} rot=${num(t.rot)} escala=${num(t.escala)} alfa=${num(t.alfa)} | ${trecho}`);
      linhas.push(`    ${descreverFormas(ch.formas)}`);
    });
    const cx = caixaCamada(p, c);
    if (cx) {
      const fora = cx.x0 < 0 || cx.y0 < 0 || cx.x1 > p.largura || cx.y1 > p.altura;
      linhas.push(`  caixa em todos os quadros: x ${num(cx.x0)}..${num(cx.x1)}, y ${num(cx.y0)}..${num(cx.y1)}${fora ? ' (SAI DO PALCO: será cortada)' : ' (dentro do palco)'}`);
    }
  });
  return linhas.join('\n');
}

// ---- comandos ----
function lerOpcoes(args) {
  const livres = [], opcoes = {};
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--fundo') opcoes.fundo = true;
    else if (args[i] === '--colunas') {
      opcoes.colunas = Number(args[++i]);
      if (!Number.isInteger(opcoes.colunas) || opcoes.colunas < 1) throw new ErroUso('--colunas precisa de um inteiro ≥ 1');
    } else if (args[i].startsWith('--') && args[i] !== '--') throw new ErroUso(`opção desconhecida: ${args[i]}`);
    else livres.push(args[i]);
  }
  return { livres, opcoes };
}

const comandos = {
  validar(arquivo) {
    const { erros } = lerProjeto(arquivo);
    if (erros.length) { console.log(listarErros(arquivo, erros)); return 1; }
    console.log('ok');
    return 0;
  },
  resumo(arquivo) {
    console.log(resumo(arquivo, projetoValido(arquivo)));
    return 0;
  },
  svg(arquivo, quadro, saida) {
    const p = projetoValido(arquivo), q = Number(quadro);
    if (quadro === undefined || !Number.isInteger(q) || q < 0 || q >= p.quadros) throw new ErroUso(`quadro deve ser um inteiro de 0 a ${p.quadros - 1} (veio: ${quadro ?? 'nada'})`);
    gravar(saida ?? `${semExtensao(arquivo)}_${nomeQuadro('', q, p.quadros).slice(1)}.svg`, quadroSVG(p, q));
    return 0;
  },
  folha(arquivo, saida, opcoes) {
    const p = projetoValido(arquivo), base = semExtensao(saida ?? arquivo), nome = basename(base);
    const { svg, atlas } = folhaSVG(p, { nome, imagem: nome + '.svg', colunas: opcoes.colunas, fundo: !!opcoes.fundo });
    gravar(base + '.svg', svg);
    gravar(base + '.json', JSON.stringify(atlas, null, 2) + '\n');
    const { w, h } = atlas.meta.size;
    console.log(`${p.quadros} quadros de ${p.largura}x${p.altura} em ${w}x${h}; nomes ${nome}_000...`);
    if (w > 4096 || h > 4096) console.error(`aviso: ${w}x${h} passa de 4096 px; algumas placas de vídeo não carregam. Diminua o palco ou use --colunas.`);
    return 0;
  },
  novo(saida, _, opcoes) {
    const texto = JSON.stringify(novoProjeto(), null, 2) + '\n';
    if (!saida) { process.stdout.write(texto); return 0; }
    if (existsSync(saida)) throw new ErroUso(`já existe: ${saida} (não sobrescrevo; apague ou escolha outro nome)`);
    gravar(saida, texto);
    return 0;
  },
};

function principal(args) {
  const [comando, ...resto] = args;
  if (!comando || comando === 'ajuda' || comando === '--help' || comando === '-h') { console.log(AJUDA); return comando ? 0 : 2; }
  if (!comandos[comando]) throw new ErroUso(`comando desconhecido: ${comando}`);
  const { livres, opcoes } = lerOpcoes(resto);
  if (comando === 'folha' || comando === 'novo') return comandos[comando](livres[0], livres[1], opcoes);
  return comandos[comando](...livres);
}

try {
  process.exitCode = principal(process.argv.slice(2));
} catch (e) {
  console.error('erro: ' + e.message + (e instanceof ErroUso ? '\n\n' + AJUDA.split('\n').slice(2, 9).join('\n') : ''));
  process.exitCode = e.codigo ?? 2;
}
