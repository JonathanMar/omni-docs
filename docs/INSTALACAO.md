# Instalação e configuração

## Pré-requisitos

- [Node.js](https://nodejs.org/) 18 ou mais novo (a CI testa o 18, o 20 e o 22)
- Para abrir PDFs e pastas pelo painel: **Windows** (usa `cmd.exe` e `explorer.exe`). O restante funciona em Linux e macOS.
- Acesso à pasta de rede ou ao disco com os PDFs digitalizados

## Instalar

```bash
git clone https://github.com/JonathanMar/omni-docs.git
cd omni-docs
npm install
```

## Experimentar com dados fictícios

Sem um acervo real, gere uma demonstração com cerca de 9.500 PDFs fictícios e quatro estagiários:

```bash
npm run demo
npm start
```

Abra <http://localhost:3000>. Os nomes, matrículas e caminhos são inventados; os botões **Abrir PDF** e **Abrir Pasta**
avisam que o arquivo não existe. O `npm run demo` não sobrescreve um `db.json` ou `interns.json` existente sem `--force`.

## Usar com um acervo real

```bash
cp config.example.json config.json   # Windows: copy config.example.json config.json
# edite o config.json com os caminhos e as regras do seu acervo
npm start
```

Na primeira execução, com o banco vazio, a varredura começa sozinha. Depois, use **Configurações → Iniciar Nova Varredura**.

## Configuração (`config.json`)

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

## Variáveis de ambiente

```env
PORT=3000        # Porta do servidor (padrão: 3000)
HOST=127.0.0.1   # Interface de rede (padrão: só esta máquina)
```

Por padrão o painel só responde em `http://localhost:3000`, no próprio computador. Para que outras máquinas da rede
interna acessem, rode com `HOST=0.0.0.0` (Windows: `set HOST=0.0.0.0 && npm start`). O painel não tem login: faça isso
só numa rede que você controla e, de preferência, libere a porta no firewall apenas para os computadores da secretaria.

---

## Problemas comuns

| Sintoma | Causa provável |
|---|---|
| "Nenhum diretório configurado" | Falta o `config.json` ou a lista `scanDirectories` está vazia |
| Cursos aparecem como o nome da pasta | A pasta não está em `parsing.courseNames`; ela é apenas formatada |
| Tudo aparece com status "Outros" | Os PDFs não estão dentro de uma pasta chamada como `digitizedRootFolder` ou `liveRootFolder` |
| "Abrir PDF" não faz nada fora do Windows | A abertura de arquivos usa o `explorer.exe` |
| Outro computador da rede não abre o painel | O servidor escuta só em `127.0.0.1`; veja `HOST` acima |
| Porta 3000 ocupada | Rode com outra porta: `PORT=3001 npm start` (Windows: `set PORT=3001 && npm start`) |
