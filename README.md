# OmniDocs

Dashboard web para gerenciamento, busca e análise de acervos de documentos digitalizados de secretarias acadêmicas. Permite varrer pastas de PDFs em rede, indexar o acervo em um banco flat-file e gerar estatísticas de produtividade por estagiário.

---

## ✨ Funcionalidades

### 📊 Dashboard
- **6 cards de métricas** em tempo real: total de arquivos, alunos catalogados, tamanho do acervo, páginas estimadas, média de páginas/arquivo e última sincronização
- **Gráfico de distribuição por curso** (barras horizontais, top 8)
- **Gráfico de fase/status** (doughnut chart)
- **Gráfico de ano de ingresso/emissão** (linha suave, ordem cronológica)
- **Gráfico de tipos de documento** (barras horizontais, top 10, com percentual no tooltip)
- **Widget de Atividade Recente**: últimos 8 arquivos adicionados ao acervo com skeleton loading animado

### 🔍 Busca de Alunos
- Busca textual em tempo real por nome, matrícula, arquivo ou caixa
- **Filtro por estagiário (Digitalizador)**: exibe somente documentos criados dentro do período de trabalho de um estagiário específico
- **Filtro por data de digitalização**: intervalo de datas de criação do arquivo
- Filtros dinâmicos por curso, status, ano e caixa
- Paginação configurável (10/25/50/100 por página)
- Expansão de linha com detalhes completos e ações de abrir PDF/pasta

### 📈 Produtividade
- Métricas de digitalização em qualquer período de tempo
- **Filtro por estagiário**: ao selecionar um estagiário, os gráficos e cards são recalculados somente com os documentos do período de trabalho dele — excluindo férias
- Chip informativo exibe o intervalo exato sendo analisado
- Gráficos diários, por curso e por status
- Atalhos de período (7, 30, 90, 365 dias e todo o período)

### 🏆 Ranking de Estagiários
- Ranking proporcional com divisão de pontuação em dias com múltiplos estagiários ativos
- **Férias excluídas do score**: documentos criados em dias de férias de um estagiário não são contabilizados para ele
- Badge 🌴 indica quando há dias de férias no período filtrado
- Pódio visual (🥇🥈🥉) com clique interativo
- Destaque automático de período ao usar o filtro por estagiário
- Painel de detalhes com período, documentos e pontuação ajustada

#### 🔄 Toggle de Modo de Contagem

O ranking oferece dois modos de visualização, alternáveis por um toggle no topo da seção:

| Modo | Comportamento |
|---|---|
| **Corrigida** *(padrão)* | Múltiplos PDFs do mesmo aluno digitalizados no mesmo dia são agrupados e contam como **1 processo**. Ideal para comparar estagiários de épocas diferentes que usavam convenções distintas de digitalização. |
| **Total de PDFs** | Cada arquivo PDF conta separadamente, sem correção. Reproduz a contagem bruta histórica. |

**Por que isso importa?** Em períodos anteriores, cada tipo de documento era salvo num PDF separado (RG num arquivo, CPF em outro, histórico em outro). Isso inflava a contagem de quem digitalizava assim comparado a quem salvava tudo num único PDF. A correção agrupa por `(aluno + status + curso + dia)` como unidade de processo.

- Ao trocar de modo, o pódio, a tabela, as barras de progresso e a Análise Comparativa atualizam dinamicamente
- Cada linha exibe um badge `X PDFs → Y proc.` em azul quando há diferença entre os modos (apenas no modo Corrigida)

### 📊 Análise Comparativa de Estagiários
Seção exibida automaticamente abaixo do ranking com:

| Componente | Descrição |
|---|---|
| **5 cards de destaque** | Mais eficiente, média geral, maior permanência, maior taxa de atividade, mais férias |
| **Gráfico de eficiência** | Docs/processos por dia efetivo, ordenado do mais produtivo (reflete o modo de contagem ativo) |
| **Tabela comparativa** | Permanência · Dias efetivos · Férias totais · Docs/dia efetivo · Taxa de atividade |

**Métricas calculadas:**

| Métrica | Definição |
|---|---|
| **Permanência** | Dias totais do início ao fim do estágio (sem filtro de data) |
| **Dias efetivos** | Permanência no período filtrado menos dias de férias |
| **Docs/dia efetivo** | Score (do modo ativo) ÷ dias efetivos |
| **Taxa de atividade** | (dias com digitalização ÷ dias efetivos) × 100 |
| **Férias totais** | Total de dias de férias em todo o período de estágio |

### ⚙️ Configurações
- **Scanner em segundo plano** com barra de progresso em tempo real e console de log
- **Configuração dinâmica de diretórios**: adicione ou remova caminhos de varredura sem editar código
- **Cadastro de estagiários** (CRUD completo com datas de início/fim)
- **Gerenciamento de férias por estagiário**: múltiplos períodos de férias por estagiário, com descrição opcional e contagem de dias

---

## 🔐 Segurança

- **Prevenção de Command Injection**: abertura de arquivos via `spawn()` com argumentos separados — nunca interpola strings em shell
- **Compressão Gzip/Brotli** automática em todas as respostas (middleware `compression`)
- **Middleware global de erros** no Express: captura exceções não tratadas sem derrubar o servidor
- **Backup automático**: antes de sobrescrever `db.json`, uma cópia é salva em `db.backup.json`
- **Cache em memória**: `db.json` é lido do disco uma única vez por ciclo de varredura
- `config.json`, `db.json` e `interns.json` são **ignorados pelo git** (dados locais de cada instalação — nenhum dado de aluno, caminho de rede ou regra específica de instituição fica no repositório)
- ⚠️ **Projetado para rodar localmente / em rede interna**: a API não tem autenticação e usa CORS aberto. Não exponha o servidor à internet.

---

## 🚀 Instalação e Uso

### Pré-requisitos

- [Node.js](https://nodejs.org/) v18 ou superior
- Windows (a abertura de arquivos usa `cmd.exe` e `explorer.exe`)
- Acesso à pasta mapeada em rede ou drive local com os PDFs digitalizados

### Passos

```bash
# 1. Clone o repositório
git clone https://github.com/JonathanMar/omni-docs.git
cd omni-docs

# 2. Instale as dependências
npm install

# 3. Configure os diretórios de varredura
cp config.example.json config.json
# Edite o config.json com os caminhos reais dos seus drives

# 4. Inicie o servidor
npm start
```

O servidor sobe em **http://localhost:3000** por padrão.

### Configuração (`config.json`)

O `config.json` concentra **tudo que é específico de cada acervo**: os diretórios varridos e as regras de interpretação de pastas e nomes de arquivos. Os diretórios também podem ser editados pela interface em **Configurações → Diretórios Mapeados** (as regras de `parsing` são preservadas).

```json
{
  "scanDirectories": [
    "D:\\acervo\\arquivos_digitalizados",
    "D:\\acervo\\arquivos_vivos"
  ],
  "parsing": {
    "digitizedRootFolder": "arquivos_digitalizados",
    "liveRootFolder": "arquivos_vivos",
    "docPrefix": "DOC",
    "courseNames": {
      "licenciatura_em_matematica": "Licenciatura em Matemática"
    },
    "specialFolders": [
      { "folder": "colacao_de_grau_especial", "status": "Colação de Grau", "defaultYear": "2024" }
    ],
    "boxedFolderPrefixes": ["tecnico_em_administracao"]
  }
}
```

| Chave | Descrição |
|---|---|
| `scanDirectories` | Diretórios varridos recursivamente. Sem `config.json`, nenhum diretório é varrido. |
| `parsing.digitizedRootFolder` | Nome da pasta-raiz do acervo digitalizado (padrão: `arquivos_digitalizados`) |
| `parsing.liveRootFolder` | Nome da pasta-raiz de arquivos vivos (padrão: `arquivos_vivos`) |
| `parsing.docPrefix` | Prefixo opcional no nome dos arquivos (ex.: `DOC` em `123_2024_DOC_RG_nome.pdf`) |
| `parsing.courseNames` | Mapeamento `nome_da_pasta` → nome legível do curso. Pastas sem mapeamento são formatadas automaticamente. |
| `parsing.specialFolders` | Pastas com regra própria de status e ano padrão |
| `parsing.boxedFolderPrefixes` | Trechos de nome de pasta de cursos organizados por caixa/pacote |

> **Nota:** O `config.json` **não é versionado**. Use o `config.example.json` como referência ao instalar em uma nova máquina.

### Variáveis de Ambiente

```env
PORT=3000   # Porta do servidor (padrão: 3000)
```

---

## 📁 Estrutura do Projeto

```
omnidocs/
├── public/
│   ├── index.html          # Interface principal (SPA, dark glassmorphism)
│   ├── app.js              # Lógica do frontend (vanilla JS, ~2000 linhas)
│   └── style.css           # Estilos (CSS variables, animações, responsivo)
├── scanner.js              # Motor de varredura recursiva e parsing de metadados
├── server.js               # API REST (Express) com rotas de stats, busca, ranking etc.
├── config.example.json     # Template de configuração (diretórios e regras de parsing)
├── package.json
├── LICENSE
└── .gitignore
```

> **Arquivos gerados localmente (não versionados):**
> - `db.json` — banco de dados flat-file gerado pelo scanner
> - `db.backup.json` — backup automático criado antes de cada re-varredura
> - `config.json` — configuração local de diretórios e regras de parsing
> - `interns.json` — cadastro de estagiários e férias

---

## ⚙️ Como Funciona o Scanner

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

Para iniciar uma varredura acesse **Configurações → Iniciar Nova Varredura**.

---

## 📐 Estimativa de Páginas

Como os PDFs do acervo são gerados por scanners físicos com configuração padronizada (A4, 300 DPI, compressão MRC/flate), é possível estimar o número de páginas de cada arquivo pela proporção de tamanho:

```
estimatedPages = max(1, round(fileSize / 400.000))
```

**Calibração:** Um arquivo de referência de 19,4 MB resulta em ~49 páginas estimadas, condizente com um "Assentamento do Aluno" típico do acervo.

> Ajuste a constante `AVG_BYTES_PER_PAGE` em `scanner.js` se a qualidade de digitalização mudar.

---

## 🏆 Lógica do Ranking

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

---

## 🛠️ API REST

| Método | Rota | Descrição |
|---|---|---|
| `GET` | `/api/status` | Status do scanner e do banco de dados |
| `POST` | `/api/scan` | Dispara nova varredura em segundo plano |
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

---

## 🛠️ Tecnologias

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

---

## 📝 Licença

Distribuído sob a licença [MIT](LICENSE).
