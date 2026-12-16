# Instruções para agentes de código

- Formato do projeto JSON, regras de interpolação e exemplo: [FORMATO.md](FORMATO.md).
- Fluxo: escrever o JSON → `node cli.js validar a.json` → `node cli.js resumo a.json`
  → `node cli.js svg a.json <quadro> q.svg` para conferir → `node cli.js folha a.json saida`.
- Projeto vazio: `node cli.js novo a.json`. Exemplo pronto: `exemplos/bola.json`.
- Quadros contam a partir de 0; y cresce para baixo; a camada 0 fica na frente.
- Código: JavaScript puro em módulos ES, sem dependências nem build; nomes e
  comentários em português; cada arquivo começa com um comentário dizendo o que faz.
- Testes: `npm test` (Node 22, `node --test`).
