#!/usr/bin/env node
// Linha de comando do Traço, para quem leva animações para jogos ou
// ferramentas: confere projetos e exporta SVG e folha de sprites sem navegador.
// Saída: 0 = ok, 1 = projeto com problema, 2 = comando ou arquivo errado.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { carregarProjeto } from './carregar.js';
import { validarProjeto } from './validar.js';
import { quadroSVG, folhaSVG } from './svg.js';
import { nomeQuadro } from './folha.js';

const AJUDA = `Traço: linha de comando

  node cli.js validar arquivo.json [--estrito]  abre como o editor e lista os ajustes;
                                                --estrito: confere o formato exato (FORMATO.md)
  node cli.js svg arquivo.json <q> [saida]      SVG do quadro q (começa em 0); saida "-" = tela
  node cli.js folha arquivo.json [saida]        folha de sprites: saida.svg + saida.json (atlas)
        --colunas N   colunas da grade      --fundo   pinta o fundo (padrão: transparente)

Saída: 0 ok, 1 projeto com problema, 2 uso errado.`;

class ErroUso extends Error {}

function lerTexto(arquivo) {
  if (!arquivo) throw new ErroUso('falta o arquivo .json do projeto');
  if (!existsSync(arquivo)) throw new ErroUso(`arquivo não existe: ${arquivo}`);
  return readFileSync(arquivo, 'utf8');
}

// Abre como o editor abre; os ajustes vão para a saída de erro.
function abrir(arquivo) {
  const texto = lerTexto(arquivo);
  try {
    const { projeto, avisos } = carregarProjeto(texto);
    for (const a of avisos) console.error(`aviso: ${a}`);
    return { projeto, avisos };
  } catch (e) {
    const erro = new Error(`não deu para abrir ${arquivo}: ${e.message}${e.detalhe ? ` (${e.detalhe})` : ''}`);
    erro.codigo = 1;
    throw erro;
  }
}

function gravar(caminho, texto) {
  if (caminho === '-') return process.stdout.write(texto);
  writeFileSync(caminho, texto);
  console.log(`gravado: ${caminho}`);
}
const semExtensao = (arquivo) => join(dirname(arquivo), basename(arquivo).replace(/\.(traco\.)?(json|svg|png)$/i, ''));

function lerOpcoes(args) {
  const livres = [], opcoes = {};
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--fundo') opcoes.fundo = true;
    else if (args[i] === '--estrito') opcoes.estrito = true;
    else if (args[i] === '--colunas') {
      opcoes.colunas = Number(args[++i]);
      if (!Number.isInteger(opcoes.colunas) || opcoes.colunas < 1) throw new ErroUso('--colunas precisa de um inteiro ≥ 1');
    } else if (args[i].startsWith('--') && args[i] !== '--') throw new ErroUso(`opção desconhecida: ${args[i]}`);
    else livres.push(args[i]);
  }
  return { livres, opcoes };
}

const comandos = {
  validar([arquivo], { estrito }) {
    if (estrito) {
      let p;
      try { p = JSON.parse(lerTexto(arquivo).replace(/^﻿/, '')); } catch (e) {
        if (e instanceof ErroUso) throw e;
        console.log(`${arquivo}: não é um JSON válido (${e.message})`);
        return 1;
      }
      const erros = validarProjeto(p);
      console.log(erros.length ? `${arquivo}: ${erros.length} erro(s)\n` + erros.map((e) => '  ' + e).join('\n') : 'ok');
      return erros.length ? 1 : 0;
    }
    const { avisos } = abrir(arquivo);
    console.log(avisos.length ? `abre com ${avisos.length} ajuste(s)` : 'ok');
    return 0;
  },
  svg([arquivo, quadro, saida]) {
    const { projeto: p } = abrir(arquivo);
    if (!/^\d+$/.test(quadro ?? '') || Number(quadro) >= p.quadros) throw new ErroUso(`quadro deve ser um inteiro de 0 a ${p.quadros - 1} (veio: ${quadro ?? 'nada'})`);
    const q = Number(quadro);
    gravar(saida ?? `${semExtensao(arquivo)}_${nomeQuadro('', q, p.quadros).slice(1)}.svg`, quadroSVG(p, q));
    return 0;
  },
  folha([arquivo, saida], opcoes) {
    const { projeto: p } = abrir(arquivo), base = semExtensao(saida ?? arquivo), nome = basename(base);
    const { svg, atlas } = folhaSVG(p, { nome, imagem: nome + '.svg', colunas: opcoes.colunas, fundo: !!opcoes.fundo });
    gravar(base + '.svg', svg);
    gravar(base + '.json', JSON.stringify(atlas, null, 2) + '\n');
    const { w, h } = atlas.meta.size;
    console.log(`${p.quadros} quadros de ${p.largura}x${p.altura} em ${w}x${h}; nomes ${nome}_000...`);
    if (w > 4096 || h > 4096) console.error(`aviso: ${w}x${h} passa de 4096 px; algumas placas de vídeo não carregam. Use --colunas.`);
    return 0;
  },
};

function principal(args) {
  const [comando, ...resto] = args;
  if (!comando || comando === 'ajuda' || comando === '--help' || comando === '-h') { console.log(AJUDA); return comando ? 0 : 2; }
  if (!comandos[comando]) throw new ErroUso(`comando desconhecido: ${comando} (veja: node cli.js ajuda)`);
  const { livres, opcoes } = lerOpcoes(resto);
  return comandos[comando](livres, opcoes);
}

try {
  process.exitCode = principal(process.argv.slice(2));
} catch (e) {
  console.error('erro: ' + e.message);
  process.exitCode = e.codigo ?? 2;
}
