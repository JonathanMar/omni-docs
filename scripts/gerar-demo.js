#!/usr/bin/env node
// Gera um acervo FICTÍCIO (db.json e interns.json) para experimentar o OmniDocs
// sem ter PDFs reais. Nomes, matrículas e caminhos são inventados.
//
// Uso:
//   npm run demo                      # gera na raiz do projeto
//   node scripts/gerar-demo.js --out pasta --force
//
// --force sobrescreve db.json e interns.json existentes.

const fs = require('fs');
const path = require('path');

const args = process.argv.slice(2);
const force = args.includes('--force');
const outIdx = args.indexOf('--out');
const outDir = path.resolve(outIdx >= 0 ? args[outIdx + 1] : path.join(__dirname, '..'));

const dbPath = path.join(outDir, 'db.json');
const internsPath = path.join(outDir, 'interns.json');

if (!force && (fs.existsSync(dbPath) || fs.existsSync(internsPath))) {
  console.error(`Já existe db.json ou interns.json em ${outDir}.`);
  console.error('Para substituir pelos dados de demonstração, rode com --force (os dados atuais serão perdidos).');
  process.exit(1);
}

// Gerador pseudoaleatório com semente fixa: a demonstração é sempre igual
let seed = 42;
const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
const pick = arr => arr[Math.floor(rnd() * arr.length)];
const int = (min, max) => min + Math.floor(rnd() * (max - min + 1));

const NOMES = ['Ana', 'Bruno', 'Camila', 'Diego', 'Eduarda', 'Felipe', 'Gabriela', 'Heitor', 'Isabela', 'João', 'Larissa', 'Mateus', 'Natália', 'Otávio', 'Paula', 'Rafael', 'Sofia', 'Thiago', 'Valentina', 'Vinícius', 'Yasmin', 'Leonardo', 'Mariana', 'Gustavo', 'Beatriz', 'Pedro', 'Letícia', 'Arthur', 'Clara', 'Samuel'];
const SOBRENOMES = ['Almeida', 'Barbosa', 'Cardoso', 'Dias', 'Esteves', 'Ferreira', 'Gomes', 'Honorato', 'Lopes', 'Moreira', 'Nogueira', 'Oliveira', 'Pires', 'Queiroz', 'Ribeiro', 'Santos', 'Teixeira', 'Vieira', 'Xavier', 'Campos'];
const CURSOS = ['Bacharelado em Administração', 'Bacharelado em Sistemas de Informação', 'Licenciatura em Matemática', 'Licenciatura em Letras', 'Pedagogia', 'Engenharia Civil', 'Técnico em Informática Integrado ao Médio', 'Técnico em Enfermagem Subsequente'];
const STATUS = ['Em Andamento', 'Em Andamento', 'Finalizado', 'Finalizado', 'Formando (OK)', 'Estágio e Monografia', 'Digitalizado (Caixa)'];
const TIPOS = ['RG / CPF', 'Histórico do Ensino Médio', 'Certidão de Nascimento', 'Comprovante de Residência', 'Ficha de Matrícula', 'Assentamento do Aluno', 'Pasta Documental Completa'];

const slug = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
const iso = d => d.toISOString().slice(0, 10);

// Datas relativas a hoje, para os atalhos "últimos 7/30/90 dias" terem dados
const now = new Date();
const end = new Date(now);
end.setUTCHours(12, 0, 0, 0);
const daysAgo = n => { const d = new Date(end); d.setUTCDate(d.getUTCDate() - n); return iso(d); };

// Dois estagiários antigos salvavam um PDF por documento (multiPdf);
// os novos salvam um PDF único por aluno. Isso mostra a correção do ranking.
const INTERNS = [
  { id: 'demo_ana', name: 'Ana Beatriz Souza', startDate: daysAgo(680), endDate: daysAgo(470), vacations: [{ id: 'vac_a1', startDate: daysAgo(520), endDate: daysAgo(509), description: 'Recesso de julho' }], multiPdf: true, rate: 9 },
  { id: 'demo_carlos', name: 'Carlos Henrique Lima', startDate: daysAgo(560), endDate: daysAgo(320), vacations: [{ id: 'vac_c1', startDate: daysAgo(360), endDate: daysAgo(341), description: 'Férias de fim de ano' }], multiPdf: true, rate: 7 },
  { id: 'demo_fernanda', name: 'Fernanda Rocha', startDate: daysAgo(400), endDate: null, vacations: [{ id: 'vac_f1', startDate: daysAgo(160), endDate: daysAgo(149), description: 'Recesso de julho' }], multiPdf: false, rate: 6 },
  { id: 'demo_lucas', name: 'Lucas Martins', startDate: daysAgo(290), endDate: null, vacations: [{ id: 'vac_l1', startDate: daysAgo(90), endDate: daysAgo(86), description: 'Semana de provas' }], multiPdf: false, rate: 5 }
];

const onVacation = (it, day) => it.vacations.some(v => day >= v.startDate && day <= v.endDate);
const isActive = (it, day) => day >= it.startDate && (!it.endDate || day <= it.endDate) && !onVacation(it, day);

const files = [];
let matricula = 2019000;
for (let d = new Date(daysAgo(680) + 'T12:00:00Z'); d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
  const weekday = d.getUTCDay();
  if (weekday === 0 || weekday === 6) continue;
  const day = iso(d);

  for (const it of INTERNS.filter(i => isActive(i, day))) {
    if (rnd() < 0.12) continue; // dias sem digitalização
    const alunos = Math.round(it.rate * (0.5 + rnd()));
    for (let a = 0; a < alunos; a++) {
      const nome = `${pick(NOMES)} ${pick(SOBRENOMES)} ${pick(SOBRENOMES)}`;
      const curso = pick(CURSOS);
      const status = pick(STATUS);
      const ano = String(int(2012, end.getUTCFullYear()));
      const mat = String(++matricula);
      const box = status === 'Digitalizado (Caixa)' ? `CX ${int(1, 40)}` : 'N/A';
      const docs = it.multiPdf ? TIPOS.slice(0, int(2, 5)) : [pick(['Pasta Documental Completa', 'Assentamento do Aluno'])];

      for (const tipo of docs) {
        const t = new Date(d);
        t.setUTCHours(int(11, 20), int(0, 59), int(0, 59));
        if (t > now) continue; // nada no futuro
        const fileName = `${mat}_${ano}_DOC_${slug(tipo).toUpperCase()}_${slug(nome)}.pdf`;
        const filePath = `D:\\acervo-demo\\arquivos_digitalizados\\${slug(curso)}\\${slug(status)}\\${fileName}`;
        const fileSize = docs.length > 1 ? int(300_000, 3_000_000) : int(6_000_000, 24_000_000);
        files.push({
          id: Buffer.from(filePath).toString('base64').replace(/=/g, ''),
          fileName,
          filePath,
          studentName: nome,
          course: curso,
          year: ano,
          docType: tipo,
          status,
          box,
          matricula: mat,
          fileSize,
          estimatedPages: Math.max(1, Math.round(fileSize / 400_000)),
          createdAt: t.toISOString(),
          modifiedAt: t.toISOString()
        });
      }
    }
  }
}

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(dbPath, JSON.stringify({ lastUpdated: now.toISOString(), demo: true, total: files.length, files }, null, 2));
fs.writeFileSync(internsPath, JSON.stringify({ interns: INTERNS.map(({ multiPdf, rate, ...rest }) => rest) }, null, 2));

const alunos = new Set(files.map(f => f.studentName)).size;
console.log(`Acervo de demonstração gerado: ${files.length} PDFs fictícios, ${alunos} alunos, ${INTERNS.length} estagiários.`);
console.log(`Arquivos: ${dbPath} e ${internsPath}`);
console.log('Rode "npm start" e abra http://localhost:3000');
