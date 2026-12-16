const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const { parseFile } = require('../scanner');

// Regras de exemplo, como viriam da seção "parsing" do config.json
const RULES = {
  digitizedRootFolder: 'arquivos_digitalizados',
  liveRootFolder: 'arquivos_vivos',
  docPrefix: 'DOC',
  courseNames: {
    licenciatura_em_matematica: 'Licenciatura em Matemática',
    matematica_ok: 'Licenciatura em Matemática'
  },
  specialFolders: [{ folder: 'colacao_especial', status: 'Colação de Grau', defaultYear: '2024' }],
  boxedFolderPrefixes: ['tecnico_em_administracao']
};

let root;
function pdf(relPath, bytes = 1000) {
  const full = path.join(root, ...relPath.split('/'));
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, Buffer.alloc(bytes));
  return full;
}

test.before(() => { root = fs.mkdtempSync(path.join(os.tmpdir(), 'omnidocs-test-')); });
test.after(() => fs.rmSync(root, { recursive: true, force: true }));

test('extrai matrícula, ano, tipo e aluno do padrão de nome de arquivo', () => {
  const f = parseFile(pdf('arquivos_digitalizados/licenciatura_em_matematica/em_andamento/2023001_2023_DOC_RG_CPF_maria_de_souza.pdf'), RULES);
  assert.equal(f.course, 'Licenciatura em Matemática');
  assert.equal(f.status, 'Em Andamento');
  assert.equal(f.docType, 'RG / CPF');
  assert.equal(f.studentName, 'Maria de Souza');
  assert.equal(f.matricula, '2023001');
  assert.equal(f.year, '2023');
});

test('prefixo de documento é opcional', () => {
  const f = parseFile(pdf('arquivos_digitalizados/licenciatura_em_matematica/finalizados/555_2020_assentamento_do_aluno_joao_pereira.pdf'), RULES);
  assert.equal(f.docType, 'Assentamento do Aluno');
  assert.equal(f.studentName, 'Joao Pereira');
  assert.equal(f.status, 'Finalizado');
});

test('pasta sem mapeamento vira nome legível', () => {
  const f = parseFile(pdf('arquivos_digitalizados/engenharia_de_producao/em_andamento/1_2022_DOC_CPF_ana.pdf'), RULES);
  assert.equal(f.course, 'Engenharia de Producao');
});

test('pasta especial usa status e ano padrão do config', () => {
  const f = parseFile(pdf('arquivos_digitalizados/colacao_especial/carlos_lima/rg.pdf'), RULES);
  assert.equal(f.status, 'Colação de Grau');
  assert.equal(f.studentName, 'Carlos Lima');
  assert.equal(f.year, '2024');
});

test('curso organizado por caixa extrai caixa e matrícula', () => {
  const f = parseFile(pdf('arquivos_digitalizados/tecnico_em_administracao_subsequente/cx3 2019/5555_ana_exemplo-cx3.pdf'), RULES);
  assert.equal(f.status, 'Digitalizado (Caixa)');
  assert.equal(f.box, 'CX 3');
  assert.equal(f.year, '2019');
  assert.equal(f.matricula, '5555');
  assert.equal(f.studentName, 'Ana Exemplo');
});

test('arquivos vivos: formandos e estágio', () => {
  const formando = parseFile(pdf('arquivos_vivos/formandos/matematica_ok/lucia_teste/historico_ensino_medio.pdf'), RULES);
  assert.equal(formando.status, 'Formando (OK)');
  assert.equal(formando.course, 'Licenciatura em Matemática');
  assert.equal(formando.docType, 'Histórico do Ensino Médio');

  const estagio = parseFile(pdf('arquivos_vivos/estagio_e_monografia/licenciatura_em_matematica/pedro/termo.pdf'), RULES);
  assert.equal(estagio.status, 'Estágio e Monografia');
  assert.equal(estagio.studentName, 'Pedro');
});

test('estima páginas pelo tamanho do arquivo (400 KB por página)', () => {
  const f = parseFile(pdf('arquivos_vivos/outros/zeca/endereco.pdf', 2_000_000), RULES);
  assert.equal(f.estimatedPages, 5);
  assert.equal(f.docType, 'Comprovante de Residência');
});

test('ignora arquivos que não são PDF', () => {
  const full = path.join(root, 'nota.txt');
  fs.writeFileSync(full, 'x');
  assert.equal(parseFile(full, RULES), null);
});
