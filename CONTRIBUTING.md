# Como contribuir

Obrigado pelo interesse! Correções, novos padrões de nome de arquivo, melhorias no painel, documentação e traduções
são bem-vindos.

Ao participar, você concorda com o [Código de Conduta](CODE_OF_CONDUCT.md).

## Por onde começar

- **Achou um erro?** Abra uma [issue de bug](https://github.com/JonathanMar/omni-docs/issues/new/choose) com os passos
  para reproduzir, o sistema operacional, a versão do Node.js e o log do servidor.
- **Seu acervo usa outra convenção de nomes?** Abra uma issue com exemplos **fictícios** de pastas e arquivos.
- **Ideia de funcionalidade?** Abra uma issue antes de começar algo grande, para combinar o caminho.
- **Vulnerabilidade?** Não abra issue pública: siga o [SECURITY.md](SECURITY.md).

## Ambiente de desenvolvimento

```bash
git clone https://github.com/JonathanMar/omni-docs.git
cd omni-docs
npm install
npm run demo        # acervo fictício para desenvolver sem dados reais
npm run dev         # reinicia o servidor a cada alteração (nodemon)
```

O editor pega o estilo do [`.editorconfig`](.editorconfig) (2 espaços, LF, UTF-8).

### Onde fica cada coisa

| Arquivo ou pasta | O que tem |
|---|---|
| `scanner.js` | varredura das pastas, parsing de nomes de arquivo e regras do `config.json` |
| `server.js` | API REST (Express): estatísticas, busca, produtividade, ranking, estagiários e configuração |
| `public/` | painel (HTML, CSS e JavaScript sem build, gráficos com Chart.js) |
| `scripts/gerar-demo.js` | gerador do acervo fictício |
| `test/` | testes do scanner e da API (`node:test`) |
| `docs/` | documentação e capturas de tela |

Mapa completo em [docs/ARQUITETURA.md](docs/ARQUITETURA.md).

## Testes

```bash
npm test
```

Toda mudança de comportamento vem com teste. Os testes do scanner criam PDFs vazios numa pasta temporária; os da API
sobem o servidor numa cópia temporária do projeto com o acervo de demonstração. A CI roda no Linux (Node 18, 20 e 22)
e no Windows; o pull request só entra com tudo verde.

## Dados reais

**Nunca** inclua no Git, em issues ou em prints: nomes ou matrículas de alunos, caminhos de rede da instituição,
`db.json`, `interns.json` ou `config.json`. Para prints, use `npm run demo`.

## Branches e commits

- Crie uma branch a partir da `main`: `fix/...`, `feat/...` ou `docs/...`.
- Mensagens no padrão [Conventional Commits](https://www.conventionalcommits.org/pt-br/), em português:
  `fix: corrige estimativa de páginas para PDFs vazios`.
- Um pull request por assunto, preenchendo o modelo.
- Registre mudanças visíveis em [CHANGELOG.md](CHANGELOG.md), na seção "Não lançado".
