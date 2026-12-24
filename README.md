<div align="center">

# OmniDocs

**Indexação, busca e análise de produtividade para acervos de documentos digitalizados.**
Varre pastas de PDFs na rede, cataloga cada aluno e documento e mostra quanto e quando foi digitalizado.

<sub>Web dashboard to index, search and analyse scanned-document archives of academic offices · Node.js + Express + Chart.js, no database server. Docs in Brazilian Portuguese; <a href="#english-summary">English summary</a> below.</sub>

[![Testes](https://github.com/JonathanMar/omni-docs/actions/workflows/testes.yml/badge.svg)](https://github.com/JonathanMar/omni-docs/actions/workflows/testes.yml)
[![Licença: MIT](https://img.shields.io/badge/licen%C3%A7a-MIT-green.svg)](LICENSE)
[![Node.js 18+](https://img.shields.io/badge/node-18%2B-brightgreen.svg)](https://nodejs.org/)
[![Sem build](https://img.shields.io/badge/frontend-vanilla%20JS%20%C2%B7%20sem%20build-informational.svg)](docs/ARQUITETURA.md)

[Telas](#como-é) ·
[Começar](#começar) ·
[Destaques técnicos](#destaques-técnicos) ·
[Instalação](docs/INSTALACAO.md) ·
[Arquitetura](docs/ARQUITETURA.md) ·
[Contribuir](CONTRIBUTING.md)

<img src="docs/img/telas/dashboard.jpg" alt="Dashboard do OmniDocs: cards com total de PDFs, alunos catalogados, tamanho do acervo e páginas estimadas; gráficos de distribuição por curso e por status" width="100%">

<sub>Todas as capturas usam o <b>acervo de demonstração</b> (<code>npm run demo</code>): nomes, matrículas e caminhos são fictícios.</sub>

</div>

---

## O que é

Secretarias acadêmicas digitalizam milhares de documentos de alunos (RG, histórico, certidões, fichas de matrícula) e
guardam os PDFs em pastas de rede. Achar um documento vira uma busca manual pelo Explorer, e ninguém sabe ao certo
quanto já foi digitalizado nem por quem.

O **OmniDocs** varre essas pastas, extrai os metadados **da estrutura de pastas e do nome de cada arquivo** (aluno,
matrícula, curso, tipo de documento, ano, caixa) e monta um painel web com busca instantânea, estatísticas do acervo e
métricas de produtividade por estagiário. Não precisa de banco de dados nem de alterar os PDFs.

| Área | O que faz |
|---|---|
| **Dashboard** | Total de PDFs, alunos, tamanho, páginas estimadas e gráficos por curso, status, ano e tipo de documento |
| **Busca** | Texto livre por nome, matrícula ou caixa; filtros por curso, status, ano, caixa, estagiário e data; abre o PDF ou a pasta |
| **Produtividade** | Documentos digitalizados por dia, curso e status em qualquer período |
| **Ranking** | Pontuação proporcional quando dois estagiários trabalham no mesmo dia, sem contar as férias |
| **Correção de sobrecontagem** | PDFs do mesmo aluno no mesmo dia contam como **1 processo**, para comparar épocas com convenções diferentes |
| **Análise comparativa** | Docs por dia efetivo, taxa de atividade, permanência e férias de cada estagiário |

## Como é

<table>
<tr>
<td width="50%" valign="top">
<a href="docs/img/telas/busca.jpg"><img src="docs/img/telas/busca.jpg" alt="Busca de alunos com o termo 'santos' destacado nos resultados e uma linha expandida mostrando caminho do arquivo, matrícula, tamanho e botões Abrir PDF e Abrir Pasta"></a>
<b>Busca de alunos.</b> Resultado instantâneo com destaque do termo; cada linha abre os detalhes, o PDF ou a pasta.
</td>
<td width="50%" valign="top">
<a href="docs/img/telas/produtividade.jpg"><img src="docs/img/telas/produtividade.jpg" alt="Tela de produtividade com atalhos de período, filtro por estagiário, cards de documentos digitalizados, média por dia, volume e dias com atividade e o gráfico de evolução diária"></a>
<b>Produtividade.</b> Atalhos de período, filtro por estagiário e evolução diária em processos ou em PDFs.
</td>
</tr>
<tr>
<td width="50%" valign="top">
<a href="docs/img/telas/ranking-bruto.jpg"><img src="docs/img/telas/ranking-bruto.jpg" alt="Ranking no modo Total de PDFs: Ana Beatriz Souza em primeiro com 3.551 PDFs, seguida de Carlos e Fernanda"></a>
<b>Ranking por total de PDFs.</b> Quem salvava um PDF por documento parece ter produzido muito mais.
</td>
<td width="50%" valign="top">
<a href="docs/img/telas/ranking-corrigido.jpg"><img src="docs/img/telas/ranking-corrigido.jpg" alt="Ranking no modo Corrigida: Fernanda Rocha passa para primeiro com 1.414 processos; selos mostram quantos PDFs viraram quantos processos"></a>
<b>Ranking corrigido.</b> Agrupando por aluno e dia, a comparação fica justa, e o pódio muda.
</td>
</tr>
<tr>
<td width="50%" valign="top">
<a href="docs/img/telas/analise-comparativa.jpg"><img src="docs/img/telas/analise-comparativa.jpg" alt="Análise comparativa com cards de destaque, gráfico de documentos por dia efetivo e tabela de permanência, dias efetivos, férias e taxa de atividade"></a>
<b>Análise comparativa.</b> Eficiência por dia efetivo, descontando férias e sobreposições.
</td>
<td width="50%" valign="top">
<a href="docs/img/telas/estagiarios.jpg"><img src="docs/img/telas/estagiarios.jpg" alt="Cadastro de estagiários com período de estágio, situação ativo ou encerrado e botões de férias, edição e exclusão"></a>
<b>Estagiários e férias.</b> Cadastro com períodos de estágio e várias férias por pessoa.
</td>
</tr>
</table>

## Começar

Precisa do **Node.js 18** ou mais novo.

```bash
git clone https://github.com/JonathanMar/omni-docs.git
cd omni-docs
npm install
npm run demo     # gera um acervo fictício para experimentar
npm start        # http://localhost:3000
```

Para usar com um acervo real, copie o `config.example.json` para `config.json` e informe os diretórios e as regras do
seu acervo (nomes de cursos, pastas especiais, prefixo dos arquivos). Esse arquivo não é versionado: **nenhum dado de
aluno, caminho de rede ou regra de instituição fica no repositório**.

```json
{
  "scanDirectories": ["D:\\acervo\\arquivos_digitalizados", "D:\\acervo\\arquivos_vivos"],
  "parsing": {
    "docPrefix": "DOC",
    "courseNames": { "licenciatura_em_matematica": "Licenciatura em Matemática" }
  }
}
```

Todas as opções, a convenção de nomes esperada e problemas comuns: **[docs/INSTALACAO.md](docs/INSTALACAO.md)**.

## Como funciona

```mermaid
flowchart LR
    A[Pastas de PDFs<br/>rede ou disco] --> B[Scanner<br/>pastas + nome do arquivo]
    C[config.json<br/>regras do acervo] --> B
    B --> D[(db.json)]
    E[(interns.json<br/>estagiários e férias)] --> F
    D --> F[API REST<br/>Express]
    F --> G[Painel web<br/>Chart.js]
```

Um arquivo como `2023001_2023_DOC_RG_CPF_maria_de_souza.pdf`, dentro de `licenciatura_em_matematica/em_andamento/`,
vira um registro com matrícula `2023001`, ano `2023`, tipo **RG / CPF**, aluna **Maria de Souza**, curso
**Licenciatura em Matemática** e status **Em Andamento**. O número de páginas é estimado pelo tamanho do arquivo,
sem abrir o PDF.

No ranking, cada documento é atribuído a quem estava ativo no dia em que foi criado. Em dias com dois estagiários, a
pontuação é dividida, e documentos criados durante as férias de alguém não contam para essa pessoa. Detalhes, fórmulas
e a API: [docs/ARQUITETURA.md](docs/ARQUITETURA.md).

## Destaques técnicos

- **Sem banco de dados e sem build.** Node.js + Express no servidor, JavaScript puro e Chart.js no painel. O índice é
  um `db.json` com backup automático e cache em memória: instala com `npm install` num computador comum da secretaria.
- **Métrica que corrige o viés da contagem.** Contar PDFs premiava quem salvava um arquivo por documento. A contagem
  por processo (aluno + curso + status + dia) mostra que o pódio muda quando a comparação é justa.
- **Regras do acervo fora do código.** Cursos, pastas especiais e prefixos ficam num `config.json` local; o mesmo
  código serve a outro acervo sem alteração.
- **Dados fictícios para quem quiser testar.** `npm run demo` gera cerca de 9.500 PDFs e quatro estagiários
  inventados. Todas as telas deste README vêm dele.
- **Testes e CI.** Scanner e API testados com `node:test`, no Linux (Node 18, 20 e 22) e no Windows.
- **Segurança pensada para dados pessoais.** Sem shell ao abrir arquivos, só a mesma origem, só `localhost` por padrão
  e HTML escapado no painel. Detalhes em [docs/ARQUITETURA.md](docs/ARQUITETURA.md#segurança).

## Limitações

- **Os botões "Abrir PDF" e "Abrir Pasta" só funcionam no Windows** (usam o `explorer.exe`). O resto roda em qualquer
  sistema com Node.js.
- **A data de digitalização é a data de criação do arquivo.** Copiar o acervo para outro disco ou servidor pode
  reiniciar essa data e distorcer as métricas de produtividade; mova os arquivos em vez de copiá-los.
- **As páginas são estimadas pelo tamanho** (cerca de 400 KB por página em A4, 300 DPI), sem abrir o PDF.
- **Os metadados dependem da convenção de nomes.** Arquivos fora do padrão entram com o nome formatado e status
  "Outros"; veja [docs/INSTALACAO.md](docs/INSTALACAO.md).
- **Não há login.** Qualquer pessoa que alcance a porta vê os dados de todos os alunos.

## Documentação

| Documento | Conteúdo |
|---|---|
| [INSTALACAO.md](docs/INSTALACAO.md) | Instalação, demonstração, `config.json`, variáveis de ambiente e problemas comuns |
| [ARQUITETURA.md](docs/ARQUITETURA.md) | Estrutura, scanner, estimativa de páginas, lógica do ranking, API REST e segurança |
| [CHANGELOG.md](CHANGELOG.md) | O que entrou em cada versão |
| [CONTRIBUTING.md](CONTRIBUTING.md) | Ambiente, testes e padrão de commits |
| [SECURITY.md](SECURITY.md) | Como relatar vulnerabilidades e cuidados de instalação |

## Segurança e privacidade

O OmniDocs foi feito para rodar **num computador ou na rede interna** da secretaria. Por padrão o servidor só
responde em `localhost` e recusa requisições vindas de outros sites; para liberar a rede interna, use `HOST=0.0.0.0`
([docs/INSTALACAO.md](docs/INSTALACAO.md#variáveis-de-ambiente)). A API não tem login: não exponha a porta à
internet. O `db.json` contém nomes e matrículas de alunos (dados pessoais pela LGPD) e fica fora do Git, assim como o
`interns.json`. Mais em [SECURITY.md](SECURITY.md).

## Contribuir

Correções, novos padrões de nome de arquivo e melhorias no painel são bem-vindos. Leia o
[CONTRIBUTING.md](CONTRIBUTING.md) e o [Código de Conduta](CODE_OF_CONDUCT.md). Rode `npm test` antes de abrir um
pull request.

## Licença

[MIT](LICENSE). Se o projeto for útil, cite-o pelo botão "Cite this repository" ([CITATION.cff](CITATION.cff)).

---

<a id="english-summary"></a>
<details>
<summary><b>English summary</b></summary>

**OmniDocs** is a lightweight web dashboard for academic offices that digitise student records. It recursively scans
network folders of scanned PDFs, extracts metadata (student, ID number, programme, document type, year, box) from the
folder structure and file names, and stores the index in a JSON file, with no database server. The dashboard
(Node.js, Express, vanilla JS and Chart.js) offers instant search with filters, archive statistics, estimated page
counts, daily productivity charts and an intern ranking that splits credit on shared days, excludes vacations and
corrects over-counting when one student's documents were saved as several PDFs.

Quick start: `npm install && npm run demo && npm start`, then open <http://localhost:3000>. Institution-specific rules
live in a local, untracked `config.json`. The server listens on localhost only by default (`HOST=0.0.0.0` opens it to
the LAN), rejects cross-origin requests, opens files without a shell and escapes all file-derived text in the UI.
There is no login, so never expose it to the internet. The "open PDF/folder" buttons are Windows-only. Tested on Linux
and Windows with `node:test` in CI. Documentation is in Brazilian Portuguese.

</details>
