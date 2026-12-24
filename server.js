const express = require('express');
const compression = require('compression');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process'); // spawn é seguro contra Command Injection
const scanner = require('./scanner');

const app = express();
const PORT = process.env.PORT || 3000;
// Por padrão só aceita conexões desta máquina. Para liberar na rede interna: HOST=0.0.0.0
const HOST = process.env.HOST || '127.0.0.1';

// ================= MIDDLEWARES =================

// Sem CORS: o painel é servido pela mesma origem. Requisições vindas de outros
// sites (cabeçalho Origin diferente do Host) são recusadas, para que uma página
// maliciosa aberta no navegador não leia dados de alunos nem altere a configuração.
app.use('/api', (req, res, next) => {
  const origin = req.headers.origin;
  if (!origin) return next();
  try {
    if (new URL(origin).host === req.headers.host) return next();
  } catch { /* Origin inválido */ }
  return res.status(403).json({ error: 'Origem não permitida.' });
});
app.use(compression()); // Compressão Gzip/Brotli automática em todas as respostas
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Logger de requisições com carimbo de data/hora
app.use((req, res, next) => {
  const ts = new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
  console.log(`[${ts}] ${req.method} ${req.path}`);
  next();
});

// ================= HELPER SEGURO PARA ABRIR ARQUIVOS/PASTAS =================
// Usa spawn() com argumentos separados — NÃO interpreta shell.
// Isso previne Command Injection mesmo que o nome do arquivo contenha
// caracteres especiais como &, |, ;, aspas, etc.

function openFileInOS(filePath) {
  return new Promise((resolve, reject) => {
    // Não usa "cmd /c start": o cmd.exe interpreta &, |, ^ e % no caminho, e um
    // arquivo chamado "x&calc&.pdf" executaria um comando. O explorer.exe abre o
    // arquivo com o programa padrão sem passar por um shell.
    const proc = spawn('explorer.exe', [filePath], {
      detached: true,
      stdio: 'ignore',
      windowsHide: true
    });
    proc.on('error', reject);
    // O explorer.exe costuma sair com código 1 mesmo quando abre o arquivo
    proc.on('spawn', () => resolve());
    proc.unref();
  });
}

function openFolderInExplorer(filePath) {
  return new Promise((resolve, reject) => {
    // /select, faz o Explorer abrir a pasta e pré-selecionar o arquivo
    const proc = spawn('explorer.exe', ['/select,', filePath], {
      detached: true,
      stdio: 'ignore',
      windowsHide: true
    });
    proc.on('error', reject);
    proc.on('close', (code) => {
      if (code === 0 || code === null) resolve();
      else reject(new Error(`Processo encerrou com código ${code}`));
    });
    proc.unref();
  });
}

function openDirInExplorer(dirPath) {
  return new Promise((resolve, reject) => {
    const proc = spawn('explorer.exe', [dirPath], {
      detached: true,
      stdio: 'ignore',
      windowsHide: true
    });
    proc.on('error', reject);
    proc.on('close', (code) => {
      if (code === 0 || code === null) resolve();
      else reject(new Error(`Processo encerrou com código ${code}`));
    });
    proc.unref();
  });
}

// ================= API ROUTES =================

// Status do Scanner
app.get('/api/status', (req, res) => {
  const db = scanner.loadDb();
  res.json({
    ...scanner.scannerState,
    dbLastUpdated: db.lastUpdated,
    dbTotal: db.total
  });
});

// Disparar Scanner
app.post('/api/scan', (req, res) => {
  // Os diretórios vêm sempre do config.json: a rota não aceita caminhos do cliente,
  // para não varrer pastas arbitrárias (nem compartilhamentos de rede de terceiros).
  if (scanner.scannerState.isScanning) {
    return res.status(400).json({ error: 'Varredura já está em andamento.' });
  }

  const started = scanner.startScan();
  if (!started) {
    return res.status(409).json({
      error: scanner.scannerState.isScanning
        ? 'Já existe uma varredura em andamento.'
        : scanner.scannerState.error || 'Não foi possível iniciar a varredura.'
    });
  }
  res.json({ message: 'Varredura iniciada em segundo plano.' });
});

// ================= CONFIGURAÇÃO DINÂMICA DE DIRETÓRIOS =================

// Retorna a configuração atual (lista de diretórios mapeados)
app.get('/api/config', (req, res) => {
  const config = scanner.loadConfig();
  res.json(config);
});

// Salva nova configuração de diretórios
app.post('/api/config', (req, res) => {
  const { scanDirectories } = req.body;

  if (!Array.isArray(scanDirectories)) {
    return res.status(400).json({ error: 'O campo "scanDirectories" deve ser um array de caminhos.' });
  }

  // Filtra entradas vazias e garante que são strings
  const cleaned = scanDirectories
    .filter(d => typeof d === 'string' && d.trim().length > 0)
    .map(d => d.trim());

  if (cleaned.length === 0) {
    return res.status(400).json({ error: 'A lista de diretórios não pode ficar vazia.' });
  }

  try {
    scanner.saveConfig({ scanDirectories: cleaned });
    res.json({ success: true, scanDirectories: cleaned });
  } catch (err) {
    console.error('[Config] Erro ao salvar config.json:', err);
    res.status(500).json({ error: 'Falha ao salvar configuração.' });
  }
});

// ================= ESTATÍSTICAS =================

// Estatísticas para os Gráficos
app.get('/api/stats', (req, res) => {
  const db = scanner.loadDb();
  
  if (!db.files || db.files.length === 0) {
    return res.json({
      totalFiles: 0,
      totalStudents: 0,
      totalEstimatedPages: 0,
      avgPagesPerFile: 0,
      unidentifiedCount: 0,
      courses: [],
      years: [],
      statuses: [],
      docTypes: [],
      totalSize: 0
    });
  }

  const courseCounts = {};
  const yearCounts = {};
  const statusCounts = {};
  const docTypeCounts = {};
  const studentsSet = new Set();
  let totalSize = 0;
  let totalEstimatedPages = 0;
  let unidentifiedCount = 0;

  db.files.forEach(file => {
    // Alunos únicos (case-insensitive)
    if (file.studentName && file.studentName !== 'Desconhecido') {
      studentsSet.add(file.studentName.trim().toLowerCase());
    } else {
      unidentifiedCount++;
    }
    
    // Contagem por curso
    courseCounts[file.course] = (courseCounts[file.course] || 0) + 1;
    
    // Contagem por ano
    if (file.year && file.year !== 'N/A') {
      yearCounts[file.year] = (yearCounts[file.year] || 0) + 1;
    }
    
    // Contagem por status
    statusCounts[file.status] = (statusCounts[file.status] || 0) + 1;

    // Contagem por tipo de documento
    docTypeCounts[file.docType] = (docTypeCounts[file.docType] || 0) + 1;
    
    // Tamanho total
    totalSize += file.fileSize || 0;

    // Páginas estimadas: usa o campo pré-calculado ou recalcula com fallback
    totalEstimatedPages += file.estimatedPages || Math.max(1, Math.round((file.fileSize || 0) / 400_000));
  });

  // Formatar para exibição no gráfico
  const formatStatsMap = (countsObj) => {
    return Object.keys(countsObj).map(key => ({
      name: key,
      count: countsObj[key]
    })).sort((a, b) => b.count - a.count);
  };

  const formatYearsMap = (countsObj) => {
    return Object.keys(countsObj).map(key => ({
      name: key,
      count: countsObj[key]
    })).sort((a, b) => a.name.localeCompare(b.name)); // Ordem cronológica
  };

  const avgPagesPerFile = db.files.length > 0
    ? Math.round(totalEstimatedPages / db.files.length)
    : 0;

  // Top 5 arquivos mais recentemente digitalizados para o widget de atividade
  const topRecentFiles = [...db.files]
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .slice(0, 5)
    .map(f => ({
      id: f.id,
      studentName: f.studentName,
      docType: f.docType,
      course: f.course,
      estimatedPages: f.estimatedPages || 1,
      createdAt: f.createdAt
    }));

  res.json({
    totalFiles: db.files.length,
    totalEstimatedPages,
    avgPagesPerFile,
    totalStudents: studentsSet.size,
    unidentifiedCount,
    courses: formatStatsMap(courseCounts),
    years: formatYearsMap(yearCounts),
    statuses: formatStatsMap(statusCounts),
    docTypes: formatStatsMap(docTypeCounts),
    topRecentFiles,
    totalSize
  });
});

// Métricas de Produtividade por Período
app.get('/api/productivity', (req, res) => {
  const { startDate, endDate, internId } = req.query;
  const db = scanner.loadDb();

  if (!db.files || db.files.length === 0) {
    return res.json({ total: 0, totalSize: 0, perDay: [], perCourse: [], perStatus: [], avgPerDay: 0, internFilter: null });
  }

  // Se internId fornecido, restringe o intervalo ao período do estagiário
  let start = startDate ? new Date(startDate) : null;
  let end = endDate ? new Date(endDate + 'T23:59:59') : null;
  let internFilter = null;

  if (internId) {
    const { interns } = loadInterns();
    const intern = interns.find(i => i.id === internId);
    if (intern) {
      const iStart = new Date(intern.startDate);
      const iEnd = intern.endDate ? new Date(intern.endDate + 'T23:59:59') : new Date();
      // Intersecciona com o filtro de data escolhido pelo usuário
      start = start ? new Date(Math.max(start, iStart)) : iStart;
      end = end ? new Date(Math.min(end, iEnd)) : iEnd;
      internFilter = { id: intern.id, name: intern.name, startDate: intern.startDate, endDate: intern.endDate };
    }
  }

  // Filtra por período usando a data de criação do arquivo (birthtime)
  const filtered = db.files.filter(f => {
    if (!f.createdAt) return false;
    const d = new Date(f.createdAt);
    if (start && d < start) return false;
    if (end && d > end) return false;
    return true;
  });

  // Agrupa por dia (raw: 1 por PDF) e corrigido (1 por processo único)
  const perDayMap = {};
  const perDayCorrectedMap = {};
  const perCourseMap = {};
  const perStatusMap = {};
  let totalSize = 0;

  // Rastreia processos únicos já vistos por dia (para a contagem corrigida)
  const seenProcessKeys = {};

  filtered.forEach(f => {
    const day = f.createdAt.slice(0, 10);

    // Contagem raw (1 por PDF)
    perDayMap[day] = (perDayMap[day] || 0) + 1;

    // Contagem corrigida (1 por processo único = aluno+status+curso+dia)
    const procKey = makeProcessKey(f);
    if (!seenProcessKeys[day]) seenProcessKeys[day] = new Set();
    if (!seenProcessKeys[day].has(procKey)) {
      seenProcessKeys[day].add(procKey);
      perDayCorrectedMap[day] = (perDayCorrectedMap[day] || 0) + 1;
    }

    // Por curso e status
    perCourseMap[f.course] = (perCourseMap[f.course] || 0) + 1;
    perStatusMap[f.status] = (perStatusMap[f.status] || 0) + 1;

    totalSize += f.fileSize || 0;
  });

  // Preenche dias sem digitalização dentro do intervalo (para o gráfico ficar contínuo)
  const perDay = [];
  const perDayCorrected = [];
  if (start && end) {
    const cursor = new Date(start);
    while (cursor <= end) {
      const key = cursor.toISOString().slice(0, 10);
      perDay.push({ date: key, count: perDayMap[key] || 0 });
      perDayCorrected.push({ date: key, count: perDayCorrectedMap[key] || 0 });
      cursor.setDate(cursor.getDate() + 1);
    }
  } else {
    // Sem filtro: usa a união de dias com dados
    const allDays = new Set([...Object.keys(perDayMap), ...Object.keys(perDayCorrectedMap)]);
    Array.from(allDays).sort().forEach(day => {
      perDay.push({ date: day, count: perDayMap[day] || 0 });
      perDayCorrected.push({ date: day, count: perDayCorrectedMap[day] || 0 });
    });
  }

  // Totais corrigidos
  const totalCorrected = perDayCorrected.reduce((s, d) => s + d.count, 0);

  // Calcula média diária (apenas dias com pelo menos 1 doc)
  const activeDays = perDay.filter(d => d.count > 0).length;
  const avgPerDay = activeDays > 0 ? Math.round(filtered.length / activeDays) : 0;

  res.json({
    total: filtered.length,
    totalCorrected,
    totalSize,
    avgPerDay,
    activeDays,
    perDay,
    perDayCorrected,
    internFilter,
    perCourse: Object.keys(perCourseMap)
      .map(k => ({ name: k, count: perCourseMap[k] }))
      .sort((a, b) => b.count - a.count),
    perStatus: Object.keys(perStatusMap)
      .map(k => ({ name: k, count: perStatusMap[k] }))
      .sort((a, b) => b.count - a.count)
  });
});

// ================= INTERNS (ESTAGIÁRIOS) =================

const INTERNS_FILE = path.join(__dirname, 'interns.json');

function loadInterns() {
  if (!fs.existsSync(INTERNS_FILE)) return { interns: [] };
  try { return JSON.parse(fs.readFileSync(INTERNS_FILE, 'utf8')); }
  catch { return { interns: [] }; }
}

function saveInterns(data) {
  fs.writeFileSync(INTERNS_FILE, JSON.stringify(data, null, 2), 'utf8');
}

// Listar estagiários
app.get('/api/interns', (req, res) => {
  res.json(loadInterns());
});

// Cadastrar estagiário
app.post('/api/interns', (req, res) => {
  const { name, startDate, endDate } = req.body;
  if (!name || !startDate) {
    return res.status(400).json({ error: 'Nome e data de início são obrigatórios.' });
  }
  const data = loadInterns();
  const intern = {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    name: name.trim(),
    startDate,
    endDate: endDate || null,
    createdAt: new Date().toISOString()
  };
  data.interns.push(intern);
  saveInterns(data);
  res.json(intern);
});

// Editar estagiário
app.put('/api/interns/:id', (req, res) => {
  const { id } = req.params;
  const { name, startDate, endDate } = req.body;
  if (!name || !startDate) {
    return res.status(400).json({ error: 'Nome e data de início são obrigatórios.' });
  }
  const data = loadInterns();
  const idx = data.interns.findIndex(i => i.id === id);
  if (idx === -1) return res.status(404).json({ error: 'Estagiário não encontrado.' });
  data.interns[idx] = { ...data.interns[idx], name: name.trim(), startDate, endDate: endDate || null };
  saveInterns(data);
  res.json(data.interns[idx]);
});

// Remover estagiário
app.delete('/api/interns/:id', (req, res) => {
  const { id } = req.params;
  const data = loadInterns();
  data.interns = data.interns.filter(i => i.id !== id);
  saveInterns(data);
  res.json({ success: true });
});

// ================= FÉRIAS DE ESTAGIÁRIOS =================

// Adicionar período de férias
app.post('/api/interns/:id/vacations', (req, res) => {
  const { id } = req.params;
  const { startDate, endDate, description } = req.body;
  if (!startDate || !endDate)
    return res.status(400).json({ error: 'Data de início e fim são obrigatórias.' });
  if (new Date(endDate) < new Date(startDate))
    return res.status(400).json({ error: 'Data fim não pode ser anterior à data início.' });
  const data = loadInterns();
  const intern = data.interns.find(i => i.id === id);
  if (!intern) return res.status(404).json({ error: 'Estagiário não encontrado.' });
  if (!intern.vacations) intern.vacations = [];
  const vacation = {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
    startDate,
    endDate,
    description: description ? description.trim() : ''
  };
  intern.vacations.push(vacation);
  saveInterns(data);
  res.json(intern);
});

// Editar período de férias
app.put('/api/interns/:id/vacations/:vacId', (req, res) => {
  const { id, vacId } = req.params;
  const { startDate, endDate, description } = req.body;
  if (!startDate || !endDate)
    return res.status(400).json({ error: 'Data de início e fim são obrigatórias.' });
  if (new Date(endDate) < new Date(startDate))
    return res.status(400).json({ error: 'Data fim não pode ser anterior à data início.' });
  const data = loadInterns();
  const intern = data.interns.find(i => i.id === id);
  if (!intern) return res.status(404).json({ error: 'Estagiário não encontrado.' });
  const vacIdx = (intern.vacations || []).findIndex(v => v.id === vacId);
  if (vacIdx === -1) return res.status(404).json({ error: 'Período de férias não encontrado.' });
  intern.vacations[vacIdx] = {
    ...intern.vacations[vacIdx], startDate, endDate,
    description: description ? description.trim() : ''
  };
  saveInterns(data);
  res.json(intern);
});

// Remover período de férias
app.delete('/api/interns/:id/vacations/:vacId', (req, res) => {
  const { id, vacId } = req.params;
  const data = loadInterns();
  const intern = data.interns.find(i => i.id === id);
  if (!intern) return res.status(404).json({ error: 'Estagiário não encontrado.' });
  intern.vacations = (intern.vacations || []).filter(v => v.id !== vacId);
  saveInterns(data);
  res.json({ success: true });
});

// ================= HELPERS DE FÉRIAS =================

// Conta dias de férias de um estagiário dentro de [rangeStart, rangeEnd]
function countVacationDaysInRange(intern, rangeStart, rangeEnd) {
  const counted = new Set();
  (intern.vacations || []).forEach(v => {
    const vS = new Date(v.startDate);
    const vE = new Date(v.endDate + 'T23:59:59');
    const cursor = new Date(Math.max(vS.getTime(), rangeStart.getTime()));
    const limit  = new Date(Math.min(vE.getTime(), rangeEnd.getTime()));
    while (cursor <= limit) {
      counted.add(cursor.toISOString().slice(0, 10));
      cursor.setDate(cursor.getDate() + 1);
    }
  });
  return counted.size;
}

// ---- Helper: gera chave de processo único (aluno + status + curso + dia) ----
// Um "processo" = digitalização de documentos do mesmo aluno, no mesmo dia,
// dentro do mesmo contexto (status/curso). PDFs separados do mesmo processo
// devem contar como 1, não como N.
function makeProcessKey(file) {
  const day = file.createdAt ? file.createdAt.slice(0, 10) : 'N/A';
  const name = (file.studentName || 'Desconhecido').trim().toLowerCase();
  const status = (file.status || '').trim().toLowerCase();
  const course = (file.course || '').trim().toLowerCase();
  return `${name}|${status}|${course}|${day}`;
}

// Ranking de produtividade — Opção B: docs em dias de férias NÃO contam
// Retorna tanto score corrigido (por processo único) quanto scoreRaw (por PDF)
app.get('/api/ranking', (req, res) => {
  const { startDate, endDate } = req.query;
  const db = scanner.loadDb();
  const { interns } = loadInterns();

  if (!db.files || db.files.length === 0 || !interns || interns.length === 0) {
    return res.json({ ranking: [], totalDocs: 0, totalDocsRaw: 0 });
  }

  const start = startDate ? new Date(startDate) : null;
  const end   = endDate   ? new Date(endDate + 'T23:59:59') : null;

  // Documentos no período filtrado
  const docs = db.files.filter(f => {
    if (!f.createdAt) return false;
    const d = new Date(f.createdAt);
    if (start && d < start) return false;
    if (end   && d > end)   return false;
    return true;
  });

  // Pré-computa set de datas de férias por estagiário
  const vacSets = {};
  interns.forEach(i => {
    vacSets[i.id] = new Set();
    (i.vacations || []).forEach(v => {
      const vS = new Date(v.startDate);
      const vE = new Date(v.endDate + 'T23:59:59');
      const lo = start ? new Date(Math.max(vS.getTime(), start.getTime())) : vS;
      const hi = end   ? new Date(Math.min(vE.getTime(), end.getTime()))   : vE;
      const cur = new Date(lo);
      while (cur <= hi) {
        vacSets[i.id].add(cur.toISOString().slice(0, 10));
        cur.setDate(cur.getDate() + 1);
      }
    });
  });

  // Acumuladores: RAW (1 por PDF) e CORRIGIDO (1 por processo único)
  const scoresRaw    = {}, scoresCorrected = {};
  const docsRaw      = {}, docsCorrected   = {};
  const datesActive  = {};
  // Processos únicos já contabilizados por estagiário (para score corrigido)
  const processedKeys = {};

  interns.forEach(i => {
    scoresRaw[i.id]    = 0;
    scoresCorrected[i.id] = 0;
    docsRaw[i.id]      = 0;
    docsCorrected[i.id]= 0;
    datesActive[i.id]  = new Set();
    processedKeys[i.id]= new Set();
  });

  // Para cada documento, identifica estagiários ativos e distribui crédito
  docs.forEach(f => {
    const docDate  = new Date(f.createdAt);
    const dateKey  = f.createdAt.slice(0, 10);
    const procKey  = makeProcessKey(f);

    const active = interns.filter(i => {
      const iS = new Date(i.startDate);
      const iE = i.endDate ? new Date(i.endDate + 'T23:59:59') : new Date('2099-12-31');
      return docDate >= iS && docDate <= iE && !vacSets[i.id].has(dateKey);
    });

    if (active.length > 0) {
      const share = 1 / active.length;
      active.forEach(i => {
        // Score RAW: conta cada PDF
        scoresRaw[i.id]  += share;
        docsRaw[i.id]++;
        datesActive[i.id].add(dateKey);

        // Score CORRIGIDO: conta apenas 1 por processo único por estagiário
        if (!processedKeys[i.id].has(procKey)) {
          processedKeys[i.id].add(procKey);
          scoresCorrected[i.id] += share;
          docsCorrected[i.id]++;
        }
      });
    }
  });

  // Contagem corrigida de processos únicos no período (para o badge do total)
  const totalProcessKeys = new Set(docs.map(f => makeProcessKey(f)));

  const today = new Date();

  const ranking = interns.map(i => {
    const iS = new Date(i.startDate);
    const iE = i.endDate ? new Date(i.endDate + 'T23:59:59') : today;

    // Permanência total (sem filtro)
    const tenure = Math.max(0, Math.round((iE - iS) / 86400000) + 1);

    // Período do estagiário dentro do filtro
    const pS = start ? new Date(Math.max(iS.getTime(), start.getTime())) : iS;
    const pE = end   ? new Date(Math.min(iE.getTime(), end.getTime()))   : iE;
    const periodDays = pE >= pS ? Math.round((pE - pS) / 86400000) + 1 : 0;

    // Férias dentro do período filtrado
    const vacationDays = countVacationDaysInRange(i, pS, pE < pS ? pS : pE);

    // Férias no estágio completo
    const totalVacationDays = countVacationDaysInRange(i, iS, iE);

    const effectiveDays = Math.max(0, periodDays - vacationDays);
    const datesActiveArr = Array.from(datesActive[i.id]).sort();

    // --- Métricas RAW (total de PDFs) ---
    const scoreRaw    = Math.round(scoresRaw[i.id] * 10) / 10;
    const avgRaw      = effectiveDays > 0 ? Math.round((scoreRaw / effectiveDays) * 10) / 10 : 0;

    // --- Métricas CORRIGIDAS (por processo único) ---
    const score       = Math.round(scoresCorrected[i.id] * 10) / 10;
    const scoreInt    = Math.round(scoresCorrected[i.id]);
    const avgDocsPerEffectiveDay = effectiveDays > 0
      ? Math.round((score / effectiveDays) * 10) / 10 : 0;

    const activityRate = effectiveDays > 0
      ? Math.round((datesActiveArr.length / effectiveDays) * 100) : 0;

    return {
      id: i.id, name: i.name, startDate: i.startDate, endDate: i.endDate,
      vacations: i.vacations || [],
      // Contagem corrigida (principal)
      score, scoreInt,
      docsInPeriod: docsCorrected[i.id] || 0,
      avgDocsPerEffectiveDay,
      // Contagem bruta (total de PDFs)
      scoreRaw, scoreRawInt: Math.round(scoresRaw[i.id]),
      docsInPeriodRaw: docsRaw[i.id] || 0,
      avgRaw,
      // Campos compartilhados
      datesActive: datesActiveArr,
      periodDays: Math.max(0, periodDays),
      vacationDays, effectiveDays, totalVacationDays,
      activityRate, tenure
    };
  }).sort((a, b) => b.score - a.score);

  res.json({
    ranking,
    totalDocs: totalProcessKeys.size,   // processos únicos (corrigido)
    totalDocsRaw: docs.length            // total bruto de PDFs
  });
});

// ================= ATIVIDADE RECENTE =================



// Retorna os N arquivos mais recentemente digitalizados (por data de criação)
app.get('/api/recent', (req, res) => {
  const limit = Math.min(parseInt(req.query.limit) || 10, 50);
  const db = scanner.loadDb();

  if (!db.files || db.files.length === 0) {
    return res.json({ files: [], total: 0 });
  }

  const recent = [...db.files]
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .slice(0, limit)
    .map(f => ({
      id: f.id,
      studentName: f.studentName,
      fileName: f.fileName,
      docType: f.docType,
      course: f.course,
      status: f.status,
      estimatedPages: f.estimatedPages || Math.max(1, Math.round((f.fileSize || 0) / 400_000)),
      fileSize: f.fileSize,
      createdAt: f.createdAt
    }));

  res.json({ files: recent, total: db.files.length });
});

// Busca de Alunos e Documentos
app.get('/api/search', (req, res) => {

  const { q, course, status, year, box, internId, startDate, endDate, page = 1, limit = 10 } = req.query;
  const db = scanner.loadDb();
  
  if (!db.files || db.files.length === 0) {
    return res.json({
      total: 0,
      results: [],
      page: parseInt(page),
      limit: parseInt(limit),
      totalPages: 0
    });
  }

  let filtered = db.files;

  // 1. Busca textual (Nome do aluno, nome do arquivo, matrícula)
  if (q) {
    const searchLower = q.toLowerCase().trim();
    filtered = filtered.filter(f => 
      (f.studentName && f.studentName.toLowerCase().includes(searchLower)) ||
      (f.fileName && f.fileName.toLowerCase().includes(searchLower)) ||
      (f.matricula && f.matricula.toLowerCase().includes(searchLower)) ||
      (f.box && f.box.toLowerCase().includes(searchLower))
    );
  }

  // 2. Filtro de Curso
  if (course) {
    const filterCourses = Array.isArray(course) ? course : [course];
    filtered = filtered.filter(f => filterCourses.includes(f.course));
  }

  // 3. Filtro de Status
  if (status) {
    const filterStatuses = Array.isArray(status) ? status : [status];
    filtered = filtered.filter(f => filterStatuses.includes(f.status));
  }

  // 4. Filtro de Ano
  if (year) {
    const filterYears = Array.isArray(year) ? year : [year];
    filtered = filtered.filter(f => filterYears.includes(f.year));
  }

  // 5. Filtro de Caixa
  if (box) {
    filtered = filtered.filter(f => f.box && f.box.toLowerCase().includes(box.toLowerCase().trim()));
  }

  // 6. Filtro por Estagiário (período de trabalho) + intervalo de datas opcionais
  if (internId) {
    const { interns } = loadInterns();
    const intern = interns.find(i => i.id === internId);
    if (intern) {
      const iStart = new Date(intern.startDate);
      const iEnd = intern.endDate ? new Date(intern.endDate + 'T23:59:59') : new Date();
      const rangeStart = startDate ? new Date(Math.max(new Date(startDate), iStart)) : iStart;
      const rangeEnd = endDate ? new Date(Math.min(new Date(endDate + 'T23:59:59'), iEnd)) : iEnd;
      filtered = filtered.filter(f => {
        if (!f.createdAt) return false;
        const d = new Date(f.createdAt);
        return d >= rangeStart && d <= rangeEnd;
      });
    }
  } else if (startDate || endDate) {
    // 7. Filtro por data de digitalização sem estagiário
    const rangeStart = startDate ? new Date(startDate) : null;
    const rangeEnd = endDate ? new Date(endDate + 'T23:59:59') : null;
    filtered = filtered.filter(f => {
      if (!f.createdAt) return false;
      const d = new Date(f.createdAt);
      if (rangeStart && d < rangeStart) return false;
      if (rangeEnd && d > rangeEnd) return false;
      return true;
    });
  }

  // Métricas para filtros dinâmicos
  const uniqueCourses = [...new Set(db.files.map(f => f.course))].sort();
  const uniqueStatuses = [...new Set(db.files.map(f => f.status))].sort();
  const uniqueYears = [...new Set(db.files.map(f => f.year))].filter(y => y !== 'N/A').sort();

  // Paginação
  const pageInt = Math.max(1, parseInt(page) || 1);
  const limitInt = Math.min(Math.max(1, parseInt(limit) || 10), 200);
  const total = filtered.length;
  const totalPages = Math.ceil(total / limitInt);
  const startIndex = (pageInt - 1) * limitInt;
  const paginated = filtered.slice(startIndex, startIndex + limitInt);

  res.json({
    total,
    results: paginated,
    page: pageInt,
    limit: limitInt,
    totalPages,
    filters: {
      courses: uniqueCourses,
      statuses: uniqueStatuses,
      years: uniqueYears
    }
  });
});

// ================= ABRIR ARQUIVOS/PASTAS NO SISTEMA OPERACIONAL =================
// Usa spawn() — seguro contra Command Injection.

// Rota para Abrir o Arquivo no Sistema Operacional
app.post('/api/open-file', (req, res) => {
  const { id } = req.body;
  if (!id) return res.status(400).json({ error: 'ID do arquivo não informado.' });

  const db = scanner.loadDb();
  const file = db.files.find(f => f.id === id);

  if (!file) {
    return res.status(404).json({ error: 'Arquivo não encontrado no banco de dados.' });
  }

  if (path.extname(file.filePath).toLowerCase() !== '.pdf') {
    return res.status(400).json({ error: 'Só arquivos PDF podem ser abertos.' });
  }

  if (!fs.existsSync(file.filePath)) {
    return res.status(404).json({ error: `Arquivo físico não encontrado no caminho: ${file.filePath}` });
  }

  openFileInOS(file.filePath)
    .then(() => res.json({ success: true, message: 'Arquivo aberto com sucesso.' }))
    .catch(err => {
      console.error('[OS] Erro ao abrir arquivo:', err);
      res.status(500).json({ error: `Erro ao abrir o arquivo: ${err.message}` });
    });
});

// Rota para Abrir a Pasta Contendo o Arquivo no Explorer
app.post('/api/open-folder', (req, res) => {
  const { id } = req.body;
  if (!id) return res.status(400).json({ error: 'ID do arquivo não informado.' });

  const db = scanner.loadDb();
  const file = db.files.find(f => f.id === id);

  if (!file) {
    return res.status(404).json({ error: 'Arquivo não encontrado no banco de dados.' });
  }

  const dirPath = path.dirname(file.filePath);

  if (!fs.existsSync(dirPath)) {
    return res.status(404).json({ error: `Pasta física não encontrada no caminho: ${dirPath}` });
  }

  // Tenta abrir a pasta com o arquivo pré-selecionado (Explorer /select)
  openFolderInExplorer(file.filePath)
    .then(() => res.json({ success: true, message: 'Pasta aberta no Explorer.' }))
    .catch(() => {
      // Fallback: abre apenas a pasta sem selecionar o arquivo
      openDirInExplorer(dirPath)
        .then(() => res.json({ success: true, message: 'Pasta aberta no Explorer (fallback).' }))
        .catch(err2 => res.status(500).json({ error: `Erro ao abrir pasta: ${err2.message}` }));
    });
});

// Fallback para SPA (Servir index.html para qualquer rota não mapeada)
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// ================= MIDDLEWARE DE TRATAMENTO GLOBAL DE ERROS =================
// Captura erros lançados em qualquer rota e retorna HTTP 500 formatado,
// impedindo que o processo Node.js caia completamente.
// DEVE ser registrado após todas as rotas.
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  const ts = new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
  console.error(`[${ts}] ERRO NÃO TRATADO em ${req.method} ${req.path}:`, err);
  res.status(500).json({
    error: 'Erro interno do servidor. Tente novamente.',
    detail: process.env.NODE_ENV === 'development' ? err.message : undefined
  });
});

// ================= INICIALIZAÇÃO DO SERVIDOR =================
app.listen(PORT, HOST, () => {
  console.log('==================================================');
  console.log(`Servidor rodando em: http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}`);
  if (HOST !== '127.0.0.1' && HOST !== 'localhost') {
    console.log('Atenção: o painel aceita conexões da rede e não tem login.');
  }
  console.log('Ambiente Windows pronto para acesso a arquivos locais.');
  console.log('==================================================');

  // Se o db.json não existe ou está vazio, inicia varredura com os dirs do config.json
  const db = scanner.loadDb();
  if (!db.files || db.files.length === 0) {
    console.log('[Init] Banco de dados vazio. Iniciando varredura em segundo plano...');
    const started = scanner.startScan(); // Vai ler dirs do config.json automaticamente
    if (!started) {
      console.log('[Init] Para experimentar sem um acervo real, rode "npm run demo".');
    }
  }
});
