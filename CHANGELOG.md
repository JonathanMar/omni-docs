# Changelog

Mudanças relevantes por versão, no formato [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) e com
[versionamento semântico](https://semver.org/lang/pt-BR/).

## [Não lançado]

### Segurança

- "Abrir PDF" usa o `explorer.exe` em vez de `cmd.exe /c start`, que interpretava `&`, `|`, `^` e `%` no caminho do
  arquivo: um PDF com nome malicioso podia executar comandos ao ser aberto. Só arquivos `.pdf` podem ser abertos.
- Removido o CORS aberto: a API recusa requisições vindas de outros sites, que antes podiam ler os dados dos alunos e
  alterar a configuração a partir do navegador de quem usa o painel.
- O servidor escuta só em `127.0.0.1` por padrão; a rede interna passa a ser opt-in com `HOST=0.0.0.0`.
- `POST /api/scan` não aceita mais diretórios enviados pelo cliente: varre só os do `config.json`.
- O painel escapa nomes de alunos, cursos, caminhos e mensagens antes de inseri-los no HTML.
- `/api/search` limita a página a 200 registros.
- Dependências atualizadas (`express` 4.22.3, `compression` 1.8.2): `npm audit --omit=dev` sem alertas.

## [1.0.0] - 2026-12-15

Primeira versão pública.

### Adicionado

- **Dashboard** com total de PDFs, alunos, tamanho do acervo, páginas estimadas e gráficos por curso, status, ano e
  tipo de documento.
- **Busca de alunos** por nome, matrícula ou caixa, com filtros por curso, status, ano, caixa, estagiário e data, e
  botões para abrir o PDF ou a pasta.
- **Produtividade** por período, **ranking de estagiários** com divisão proporcional em dias compartilhados e férias
  excluídas, **correção de sobrecontagem** (processo único) e **análise comparativa**.
- Regras específicas de cada acervo (nomes de cursos, pastas especiais, prefixo dos arquivos e diretórios) no
  `config.json` local, fora do versionamento. Sem `config.json`, nenhum diretório é varrido.
- **Acervo de demonstração**: `npm run demo` gera cerca de 9.500 PDFs fictícios e quatro estagiários para
  experimentar o painel sem dados reais (`scripts/gerar-demo.js`).
- Testes do scanner e da API com `node:test` (`npm test`) e CI no Linux (Node 18, 20 e 22) e no Windows.
- Documentação em `docs/` (`INSTALACAO.md`, `ARQUITETURA.md`) com capturas de tela, `CONTRIBUTING.md`,
  `SECURITY.md`, `CODE_OF_CONDUCT.md`, `CITATION.cff`, modelos de issue e de pull request, `.gitattributes` e
  `.nvmrc`. Licença MIT.

### Corrigido

- Iniciar uma varredura sem diretórios configurados apagava o `db.json`; agora a varredura é recusada (HTTP 409) e o
  banco é mantido.
- Os atalhos de período usavam a data em UTC: à noite no Brasil, a "Data Fim" já aparecia como o dia seguinte.

[Não lançado]: https://github.com/JonathanMar/omni-docs/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/JonathanMar/omni-docs/releases/tag/v1.0.0
