# Política de segurança

## Versões com suporte

| Versão | Suporte |
|---|---|
| 1.x (`main`) | sim |

## Como relatar uma vulnerabilidade

**Não abra uma issue pública.** Use o relato privado do GitHub:
[**Security → Report a vulnerability**](https://github.com/JonathanMar/omni-docs/security/advisories/new).

Inclua o que for possível: a rota ou o arquivo afetado, os passos para reproduzir, o impacto e uma sugestão de
correção. A resposta inicial vem em até 7 dias. Pedimos que a falha não seja divulgada antes da correção.

## O que está no escopo

- Rotas que abrem arquivos e pastas no sistema operacional (`/api/open-file`, `/api/open-folder`).
- Gravação de configuração e de estagiários (`/api/config`, `/api/interns`).
- Injeção de comandos, HTML ou JavaScript no painel a partir de nomes de arquivos ou pastas.
- Exposição de dados de alunos a quem não deveria vê-los.

## Modelo de uso e boas práticas de quem instala

O OmniDocs foi projetado para rodar **localmente ou na rede interna**: a API **não tem autenticação**. Por padrão o
servidor só escuta em `127.0.0.1` e recusa requisições vindas de outros sites (cabeçalho `Origin` diferente).

- Só libere a rede interna (`HOST=0.0.0.0`) numa rede que você controla, de preferência com o firewall restrito aos
  computadores da secretaria. Qualquer pessoa que alcance a porta vê os dados de todos os alunos.
- Não exponha a porta (padrão 3000) à internet.
- O `db.json` e o `db.backup.json` têm nomes e matrículas de alunos, dados pessoais pela LGPD: restrinja o acesso à
  pasta do projeto e não os envie para o Git (já estão no `.gitignore`).
- O `interns.json` tem nomes e períodos de trabalho dos estagiários; trate-o da mesma forma.
- Mantenha as dependências atualizadas (`npm audit`).
