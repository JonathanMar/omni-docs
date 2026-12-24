# Arquitetura

Referência técnica do OmniDocs: como os PDFs viram registros, como o ranking é calculado e quais rotas a API expõe.
Para instalar e configurar, veja [INSTALACAO.md](INSTALACAO.md).

```mermaid
flowchart LR
    A[Pastas de PDFs<br/>rede ou disco local] --> B[scanner.js<br/>varredura recursiva]
    C[config.json<br/>regras de parsing] --> B
    B --> D[(db.json<br/>cache em memória)]
    E[(interns.json<br/>estagiários e férias)] --> F
    D --> F[server.js<br/>API REST Express]
    F --> G[public/<br/>SPA + Chart.js]
```

## Estrutura do Projeto

```
omni-docs/
├── .github/                # CI (testes.yml) e modelos de issue e pull request
├── public/
│   ├── index.html          # Interface principal (SPA, dark glassmorphism)
│   ├── app.js              # Lógica do frontend (vanilla JS, ~2200 linhas)
│   └── style.css           # Estilos (CSS variables, animações, responsivo)
├── scripts/
│   └── gerar-demo.js       # Gera um acervo fictício para demonstração
├── test/                   # Testes (node:test) do scanner e da API
├── docs/                   # Documentação e capturas de tela
├── scanner.js              # Motor de varredura recursiva e parsing de metadados
├── server.js               # API REST (Express) com rotas de stats, busca, ranking etc.
├── config.example.json     # Template de configuração (diretórios e regras de parsing)
├── package.json
├── CHANGELOG.md · CONTRIBUTING.md · SECURITY.md · CODE_OF_CONDUCT.md · CITATION.cff
├── LICENSE
└── .gitignore
```

> **Arquivos gerados localmente (não versionados):**
> - `db.json` — banco de dados flat-file gerado pelo scanner
> - `db.backup.json` — backup automático criado antes de cada re-varredura
> - `config.json` — configuração local de diretórios e regras de parsing
> - `interns.json` — cadastro de estagiários e férias

## Como Funciona o Scanner

O scanner percorre **recursivamente** os diretórios configurados (`config.json`) e, para cada PDF encontrado, extrai metadados a partir da **estrutura de pastas e do nome do arquivo**:

| Campo | Origem |
|---|---|
| `studentName` | Nome da pasta do aluno ou padrão no nome do arquivo |
| `course` | Nome da pasta de curso, via `parsing.courseNames` (`licenciatura_em_matematica` → `Licenciatura em Matemática`) |
| `docType` | Tipo no nome do arquivo (`DOC_ASSENTAMENTO_DO_ALUNO` → `Assentamento do Aluno`) |
| `year` | Ano extraído do nome do arquivo (`_2024_`) |
| `status` | Subpasta de status (`em_andamento`, `finalizados`) |
| `box` | Referência de caixa (`caixa_01`, `-cx3`) |
| `estimatedPages` | Calculado como `fileSize / 400 KB` (calibrado para A4, 300 DPI) |

Para iniciar uma varredura acesse **Configurações → Iniciar Nova Varredura**. Sem diretórios configurados, a varredura é recusada e o `db.json` atual é mantido.

## Estimativa de Páginas

Como os PDFs do acervo são gerados por scanners físicos com configuração padronizada (A4, 300 DPI, compressão MRC/flate), é possível estimar o número de páginas de cada arquivo pela proporção de tamanho:

```
estimatedPages = max(1, round(fileSize / 400.000))
```

**Calibração:** Um arquivo de referência de 19,4 MB resulta em ~49 páginas estimadas, condizente com um "Assentamento do Aluno" típico do acervo.

> Ajuste a constante `AVG_BYTES_PER_PAGE` em [`scanner.js`](../scanner.js) se a qualidade de digitalização mudar.

## Lógica do Ranking

O ranking atribui documentos a estagiários com base no período em que cada um estava ativo, **excluindo automaticamente os dias de férias**:

- **Dias exclusivos sem férias**: 100% dos documentos são atribuídos ao estagiário ativo
- **Dias compartilhados** (dois estagiários simultâneos, ambos sem férias): pontuação dividida proporcionalmente (50%/50%)
- **Dias de férias**: documentos digitalizados nesses dias **não são contabilizados** para o estagiário de férias — se houver outro estagiário ativo, ele recebe 100%

### Correção de Sobrecarga (Processo Único)

Para garantir comparação justa entre estagiários de diferentes épocas, o sistema aplica uma correção de agrupamento:

```
Chave de processo = aluno + status + curso + dia
```

Múltiplos PDFs com a mesma chave (ex: RG, CPF e Histórico do mesmo aluno, mesmo dia) contam como **1 processo**, não como 3. O score bruto (PDFs individuais) é mantido separadamente e pode ser consultado pelo toggle na interface.

### Modelo de dados — Férias (`interns.json`)

```json
{
  "interns": [
    {
      "id": "abc123def456",
      "name": "Maria Exemplo",
      "startDate": "2025-03-01",
      "endDate": null,
      "vacations": [
        {
          "id": "vac_xyz123",
          "startDate": "2025-07-01",
          "endDate": "2025-07-15",
          "description": "Férias de fim de ano"
        }
      ]
    }
  ]
}
```

## Segurança

- **Sem shell ao abrir arquivos**: `spawn('explorer.exe', [caminho])` com argumentos separados. O `cmd.exe /c start` foi evitado de propósito: ele interpreta `&`, `|`, `^` e `%` no caminho, e um PDF chamado `x&calc&.pdf` executaria um comando. Só caminhos `.pdf` indexados pelo scanner podem ser abertos
- **Só a mesma origem**: sem CORS; requisições à API com cabeçalho `Origin` diferente do `Host` recebem 403, para que outro site aberto no navegador não leia dados de alunos nem altere a configuração
- **Só localhost por padrão**: o servidor escuta em `127.0.0.1`; a rede interna é opt-in com `HOST=0.0.0.0`
- **Varredura só dos diretórios do `config.json`**: `POST /api/scan` não aceita caminhos vindos do cliente
- **Escape de HTML no painel**: nomes de alunos, cursos, caminhos e mensagens vindos de arquivos e pastas são escapados antes de entrar no DOM
- **Paginação limitada**: `/api/search` devolve no máximo 200 registros por página
- **Compressão Gzip/Brotli** automática em todas as respostas (middleware `compression`)
- **Middleware global de erros** no Express: captura exceções não tratadas sem derrubar o servidor
- **Backup automático**: antes de sobrescrever `db.json`, uma cópia é salva em `db.backup.json`
- **Cache em memória**: `db.json` é lido do disco uma única vez por ciclo de varredura
- `config.json`, `db.json` e `interns.json` são **ignorados pelo git** (dados locais de cada instalação — nenhum dado de aluno, caminho de rede ou regra específica de instituição fica no repositório)
- ⚠️ **Projetado para rodar localmente / em rede interna**: a API não tem autenticação. Não exponha o servidor à internet.

## API REST

| Método | Rota | Descrição |
|---|---|---|
| `GET` | `/api/status` | Status do scanner e do banco de dados |
| `POST` | `/api/scan` | Dispara nova varredura em segundo plano (400 se já há uma em andamento; 409 se não há diretórios configurados) |
| `GET` | `/api/stats` | Estatísticas gerais (cursos, anos, tipos de doc, páginas etc.) |
| `GET` | `/api/search` | Busca com filtros, paginação, filtro por estagiário e data |
| `GET` | `/api/recent?limit=N` | Últimos N arquivos adicionados ao acervo |
| `GET` | `/api/productivity` | Métricas de digitalização por período (suporta `?internId=`) |
| `GET` | `/api/ranking` | Ranking com score proporcional, férias, correção de processo e analytics |
| `GET` | `/api/config` | Retorna diretórios configurados |
| `POST` | `/api/config` | Salva novos diretórios no `config.json` |
| `GET` | `/api/interns` | Lista estagiários (inclui array `vacations`) |
| `POST` | `/api/interns` | Cadastra estagiário |
| `PUT` | `/api/interns/:id` | Edita estagiário |
| `DELETE` | `/api/interns/:id` | Remove estagiário |
| `POST` | `/api/interns/:id/vacations` | Adiciona período de férias |
| `PUT` | `/api/interns/:id/vacations/:vacId` | Edita período de férias |
| `DELETE` | `/api/interns/:id/vacations/:vacId` | Remove período de férias |
| `POST` | `/api/open-file` | Abre PDF no visualizador padrão do Windows |
| `POST` | `/api/open-folder` | Abre pasta no Explorer (selecionando o arquivo) |

### Campos retornados pelo `/api/ranking`

```json
{
  "ranking": [
    {
      "id": "...",
      "name": "...",
      "score": 42.5,
      "scoreInt": 43,
      "docsInPeriod": 110,
      "avgDocsPerEffectiveDay": 0.9,
      "scoreRaw": 48.0,
      "scoreRawInt": 48,
      "docsInPeriodRaw": 125,
      "avgRaw": 1.0,
      "periodDays": 60,
      "vacationDays": 10,
      "effectiveDays": 50,
      "totalVacationDays": 15,
      "activityRate": 40,
      "tenure": 270,
      "datesActive": ["2025-11-01", "..."],
      "vacations": [{ "id": "...", "startDate": "...", "endDate": "...", "description": "..." }]
    }
  ],
  "totalDocs": 1000,
  "totalDocsRaw": 1200
}
```

> `score` / `docsInPeriod` / `avgDocsPerEffectiveDay` → contagem **corrigida** por processo único  
> `scoreRaw` / `docsInPeriodRaw` / `avgRaw` → contagem **bruta** de PDFs individuais  
> `totalDocs` → processos únicos no período · `totalDocsRaw` → total de PDFs

## Tecnologias

| Camada | Tecnologia |
|---|---|
| Backend | Node.js + Express 4 |
| Segurança | `child_process.spawn()` (anti Command Injection) |
| Performance | `compression` (Gzip/Brotli), cache em memória |
| Frontend | HTML5 + CSS (Vanilla, glassmorphism dark) + JavaScript (ES2022) |
| Gráficos | Chart.js |
| Banco de dados | JSON flat-file (`db.json`, `interns.json`) |
| Fontes | Google Fonts — Outfit + Inter |
| Ícones | Material Symbols Rounded |
| Testes | `node:test` (nativo do Node.js), CI no GitHub Actions |

