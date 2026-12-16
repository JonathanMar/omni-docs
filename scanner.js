const fs = require('fs');
const path = require('path');

const DB_FILE = path.join(__dirname, 'db.json');
const DB_BACKUP_FILE = path.join(__dirname, 'db.backup.json');
const CONFIG_FILE = path.join(__dirname, 'config.json');

// Calibração de páginas por arquivo PDF.
// Base: arquivo de referência de 19.44 MB (≈ 49 páginas a 400 KB/pág).
// Digitalização padrão: A4, 300 DPI, PDF comprimido (MRC/flate).
// Ajuste este valor se a qualidade de varredura mudar.
const AVG_BYTES_PER_PAGE = 400_000; // 400 KB por página

// ================= CACHE EM MEMÓRIA =================
// Evita ler o db.json do disco a cada requisição de API.
// O cache é invalidado apenas ao iniciar ou finalizar uma varredura.
let dbCache = null;

// ================= CONFIG DINÂMICA =================

// Regras de parsing padrão. Tudo que é específico de uma instalação
// (nomes de cursos, pastas especiais, prefixo de arquivos) deve ficar
// no config.json local — veja config.example.json.
const DEFAULT_PARSING = {
  // Nome das pastas-raiz reconhecidas dentro de cada diretório varrido
  digitizedRootFolder: 'arquivos_digitalizados',
  liveRootFolder: 'arquivos_vivos',
  // Prefixo opcional usado no nome dos arquivos (ex.: "DOC" em 123_2024_DOC_RG_nome.pdf)
  docPrefix: '',
  // Mapeamento "nome_da_pasta" -> "Nome Legível do Curso"
  courseNames: {},
  // Pastas com regra própria: { folder, status, defaultYear }
  specialFolders: [],
  // Pastas de cursos organizadas por caixa (o nome da pasta contém um destes trechos)
  boxedFolderPrefixes: []
};

/**
 * Lê as configurações do config.json.
 * @returns {{ scanDirectories: string[], parsing?: object }}
 */
function loadConfig() {
  try {
    if (fs.existsSync(CONFIG_FILE)) {
      const raw = fs.readFileSync(CONFIG_FILE, 'utf-8');
      const parsed = JSON.parse(raw);
      return { scanDirectories: [], ...parsed };
    }
  } catch (err) {
    console.warn('[Config] Falha ao ler config.json, usando padrões:', err.message);
  }
  // Sem config.json: nenhum diretório é varrido até que um seja configurado
  return { scanDirectories: [] };
}

/**
 * Salva as configurações no config.json, preservando as chaves não informadas
 * (ex.: a seção "parsing" não é apagada ao alterar só os diretórios).
 * @param {{ scanDirectories?: string[], parsing?: object }} partial
 */
function saveConfig(partial) {
  const current = loadConfig();
  const merged = { ...current, ...partial };
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(merged, null, 2), 'utf-8');
}

/**
 * Regras de parsing efetivas (padrões + config.json).
 */
function loadParsingRules() {
  const cfg = loadConfig().parsing || {};
  return { ...DEFAULT_PARSING, ...cfg };
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// ================= HELPERS DE PARSING =================

// Mapeamento de nomes de pastas para nomes legíveis de cursos (definido no config.json)
function mapCourseName(folder, rules) {
  const mapping = Object.fromEntries(
    Object.entries(rules.courseNames || {}).map(([k, v]) => [k.toLowerCase().trim(), v])
  );

  const key = folder.toLowerCase().trim();
  if (mapping[key]) return mapping[key];

  return formatName(folder);
}

// Limpa e formata o nome de um aluno ou termo
function formatName(name) {
  if (!name) return 'Desconhecido';
  
  // Substitui underscores e hífens por espaço
  let cleaned = name.replace(/[_-]/g, ' ').replace(/\s+/g, ' ').trim();
  
  // Capitaliza a primeira letra de cada palavra (respeitando preposições)
  const prepositions = new Set(['de', 'da', 'do', 'dos', 'das', 'e', 'em']);
  return cleaned
    .toLowerCase()
    .split(' ')
    .map((word, index) => {
      if (prepositions.has(word) && index > 0) return word;
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(' ');
}

// Limpa e classifica o tipo do documento
function cleanDocType(fileName, prefixRe = '') {
  const nameWithoutExt = fileName.replace(/\.pdf$/i, '');
  
  if (/certidao_nascimento|certid\u00e3o.*nascimento/i.test(nameWithoutExt)) {
    return 'Certid\u00e3o de Nascimento';
  }
  if (/certidao_casamento|certid\u00e3o.*casamento/i.test(nameWithoutExt)) {
    return 'Certid\u00e3o de Casamento';
  }
  if (/rg_cpf/i.test(nameWithoutExt)) {
    return 'RG / CPF';
  }
  if (/cpf/i.test(nameWithoutExt)) {
    return 'CPF';
  }
  if (/rg|identidade/i.test(nameWithoutExt)) {
    return 'Documento de Identidade (RG)';
  }
  if (/endereco|resid\u00eancia|residencia|comprovante_residencia/i.test(nameWithoutExt)) {
    return 'Comprovante de Resid\u00eancia';
  }
  if (/historico_em|hist\u00f3rico.*m\u00e9dio|historico.*medio|historico_ensino_medio/i.test(nameWithoutExt)) {
    return 'Hist\u00f3rico do Ensino M\u00e9dio';
  }
  if (/matricula|ficha_matricula/i.test(nameWithoutExt)) {
    return 'Ficha de Matr\u00edcula';
  }
  if (/rematricula/i.test(nameWithoutExt)) {
    return 'Renova\u00e7\u00e3o de Matr\u00edcula';
  }
  if (/pasta_documental/i.test(nameWithoutExt)) {
    return 'Pasta Documental Completa';
  }
  if (/assentamento_do_aluno/i.test(nameWithoutExt)) {
    return 'Assentamento do Aluno';
  }

  // Fallback legível
  let cleaned = nameWithoutExt.replace(new RegExp(`^[0-9.]+_\\d{4}_${prefixRe}`, 'i'), '');
  cleaned = cleaned.replace(/_(\d{2})_(\d{2})_(\d{4})/g, ''); // Remove datas
  cleaned = cleaned.replace(/[_-]/g, ' ').replace(/\s+/g, ' ').trim();
  
  return formatName(cleaned);
}

// Extrai número da caixa
function extractBox(str) {
  const match = str.match(/cx\s*(\d+)/i);
  if (match) return `cx ${match[1]}`;
  const pacoteMatch = str.match(/pacote\s*(\d+)/i);
  if (pacoteMatch) return `pacote ${pacoteMatch[1]}`;
  return '';
}

// Extrai ano do texto
function extractYear(str) {
  const match = str.match(/\b(20\d{2})\b/);
  if (match) return match[1];
  return '';
}

// Formata o status de forma amigável
function formatStatus(folder) {
  const statusMap = {
    'em_andamento': 'Em Andamento',
    'em andamento': 'Em Andamento',
    'finalizados': 'Finalizado',
    'finalizado': 'Finalizado'
  };
  return statusMap[folder.toLowerCase()] || formatName(folder);
}

// Faz o parsing de um único arquivo PDF
function parseFile(filePath, rules = loadParsingRules()) {
  const normalizedPath = filePath.replace(/\\/g, '/');
  const fileName = path.basename(filePath);
  
  if (path.extname(fileName).toLowerCase() !== '.pdf') return null;

  let stats;
  try {
    stats = fs.statSync(filePath);
  } catch (err) {
    return null; // Arquivo inacessível
  }
  const fileSize = stats.size;
  // birthtime = quando o arquivo foi criado no servidor (data de digitalização)
  const createdAt = stats.birthtime ? stats.birthtime.toISOString() : stats.mtime.toISOString();
  const modifiedAt = stats.mtime.toISOString();

  let studentName = '';
  let course = 'Outros';
  let year = '';
  let docType = 'Documento';
  let status = 'Outros';
  let box = '';
  let matricula = '';

  const digitizedMarker = `/${rules.digitizedRootFolder}/`;
  const liveMarker = `/${rules.liveRootFolder}/`;
  const prefixRe = rules.docPrefix ? `(?:${escapeRegex(rules.docPrefix)}_)?` : '';
  const special = (rules.specialFolders || []);
  const boxedPrefixes = (rules.boxedFolderPrefixes || []);

  if (normalizedPath.includes(digitizedMarker)) {
    const relativePart = normalizedPath.split(digitizedMarker)[1];
    const parts = relativePart.split('/');
    const topFolder = parts[0];
    
    course = mapCourseName(topFolder, rules);

    const specialRule = special.find(sf => sf.folder && sf.folder.toLowerCase() === topFolder.toLowerCase());

    if (specialRule) {
      status = specialRule.status || formatName(topFolder);
      if (parts.length >= 2) {
        studentName = parts[1];
      }
      docType = cleanDocType(fileName, prefixRe);
      year = extractYear(fileName) || specialRule.defaultYear || '';
    } else if (boxedPrefixes.some(part => topFolder.toLowerCase().includes(part.toLowerCase()))) {
      status = 'Digitalizado (Caixa)';
      if (parts.length >= 2) {
        const subFolder = parts[1];
        box = extractBox(subFolder) || extractBox(fileName);
        year = extractYear(subFolder) || extractYear(fileName);
      }
      
      const nameMatch = fileName.match(/^(\d+)_\s*(.*?)(?:-cx\s*\d+|\.pdf|$)/i);
      if (nameMatch) {
        matricula = nameMatch[1];
        studentName = nameMatch[2].replace(/-cx.*$/i, '').trim();
      } else {
        studentName = fileName.replace('.pdf', '').replace(/-cx.*$/i, '').trim();
      }
      docType = 'Pasta Documental';
    } else {
      if (parts.length >= 2) {
        status = formatStatus(parts[1]);
      }
      
      // Lista de tipos de documento conhecidos para capturar o tipo sem engolir o nome do aluno
      const docTypePatterns = [
        'assentamento_do_aluno',
        'pasta_documental',
        'RG_CPF',
        'RG',
        'CPF',
        'HISTORICO_ENSINO_MEDIO',
        'HIST\u00d3RICO_ENSINO_M\u00c9DIO',
        'HISTORICO_MEDIO',
        'HIST\u00d3RICO_M\u00c9DIO',
        'HISTORICO_ESCOLAR',
        'HIST\u00d3RICO_ESCOLAR',
        'HISTORICO',
        'HIST\u00d3RICO',
        'CERTIDAO_NASCIMENTO',
        'CERTID\u00c3O_NASCIMENTO',
        'CERTIDAO_CASAMENTO',
        'CERTID\u00c3O_CASAMENTO',
        'DOCUMENTO_IDENTIDADE',
        'DOCUMENTO_DENTIDADE',
        'ENDERECO',
        'COMPROVANTE_RESIDENCIA',
        'COMPROVANTE_DE_RESIDENCIA',
        'RESIDENCIA',
        'RESID\u00caNCIA',
        'MATRICULA',
        'REMATRICULA',
        'TITULO_ELEITOR',
        'TITULO_DE_ELEITOR',
        'T\u00cdTULO_DE_ELEITOR'
      ];
      
      const patternRegex = new RegExp(`^([0-9.]+)_(\\d{4})_(${prefixRe}(?:${docTypePatterns.join('|')}))_(.*?)\\.pdf$`, 'i');
      const fileMatch = fileName.match(patternRegex);
      
      if (fileMatch) {
        matricula = fileMatch[1];
        year = fileMatch[2];
        docType = cleanDocType(fileMatch[3], prefixRe);
        studentName = fileMatch[4];
      } else {
        const yearMatch = fileName.match(/_(\d{4})_/);
        if (yearMatch) year = yearMatch[1];
        
        let tempName = fileName.replace('.pdf', '');
        tempName = tempName.replace(new RegExp(`^[0-9.]+_\\d{4}_${prefixRe}(assentamento_do_aluno_)?`, 'i'), '');
        studentName = tempName;
        docType = cleanDocType(fileName, prefixRe);
      }
    }
  } else if (normalizedPath.includes(liveMarker)) {
    const relativePart = normalizedPath.split(liveMarker)[1];
    const parts = relativePart.split('/');
    const topFolder = parts[0];
    
    if (topFolder === 'estagio_e_monografia') {
      status = 'Est\u00e1gio e Monografia';
      if (parts.length >= 3) {
        course = mapCourseName(parts[1], rules);
        studentName = parts[2];
      } else if (parts.length === 2) {
        studentName = parts[1];
      }
      docType = cleanDocType(fileName, prefixRe);
      year = extractYear(normalizedPath) || '';
    } else if (topFolder === 'formandos') {
      status = 'Formando (OK)';
      if (parts.length >= 3) {
        course = mapCourseName(parts[1], rules);
        studentName = parts[2];
      } else if (parts.length === 2) {
        studentName = parts[1];
      }
      docType = cleanDocType(fileName, prefixRe);
      year = extractYear(normalizedPath) || '';
    } else {
      status = 'Arquivos Vivos';
      if (parts.length >= 2) {
        studentName = parts[parts.length - 2];
      }
      docType = cleanDocType(fileName, prefixRe);
      year = extractYear(normalizedPath) || '';
    }
  }

  studentName = formatName(studentName);

  // Estima o número de páginas com base no tamanho do arquivo.
  // Não é uma leitura real do PDF — é uma estimativa proporcional calibrada
  // para a digitalização padrão do acervo (A4, 300 DPI, PDF comprimido).
  const estimatedPages = Math.max(1, Math.round(fileSize / AVG_BYTES_PER_PAGE));

  return {
    id: Buffer.from(filePath).toString('base64').replace(/=/g, ''), // ID baseado no caminho
    fileName,
    filePath: path.normalize(filePath),
    studentName,
    course,
    year: year || 'N/A',
    docType,
    status,
    box: box ? box.toUpperCase() : 'N/A',
    matricula: matricula || 'N/A',
    fileSize,
    estimatedPages,
    createdAt,
    modifiedAt
  };
}

// Walker de diretórios recursivo (Síncrono para garantir integridade e velocidade)
function walkSync(dir, filelist = []) {
  if (!fs.existsSync(dir)) return filelist;
  
  let files;
  try {
    files = fs.readdirSync(dir);
  } catch (err) {
    console.error(`Erro ao ler diret\u00f3rio ${dir}:`, err);
    return filelist;
  }

  files.forEach(file => {
    const filePath = path.join(dir, file);
    let stat;
    try {
      stat = fs.statSync(filePath);
    } catch (err) {
      return; // Pula arquivos inacess\u00edveis
    }

    if (stat.isDirectory()) {
      filelist = walkSync(filePath, filelist);
    } else {
      if (path.extname(file).toLowerCase() === '.pdf') {
        filelist.push(filePath);
      }
    }
  });
  return filelist;
}

// Objeto de estado global do Scanner
const scannerState = {
  isScanning: false,
  progress: 0,
  totalFound: 0,
  currentFile: '',
  lastScanTime: null,
  error: null
};

// Inicia a varredura
// Se `roots` não for fornecido, lê do config.json automaticamente.
function startScan(roots) {
  if (scannerState.isScanning) return false;

  // Resolve os diretórios: parâmetro explícito > config.json
  const config = loadConfig();
  const pathsToScan = (roots && Array.isArray(roots) && roots.length > 0)
    ? roots
    : config.scanDirectories;

  const rules = loadParsingRules();

  // Sem diretórios não há o que varrer: não sobrescreve o banco atual com um acervo vazio
  if (!pathsToScan || pathsToScan.length === 0) {
    const msg = 'Nenhum diretório configurado. Adicione caminhos em Configurações ou no config.json.';
    console.warn(`[Scanner] ${msg}`);
    scannerState.error = msg;
    return false;
  }

  scannerState.isScanning = true;
  scannerState.progress = 0;
  scannerState.totalFound = 0;
  scannerState.currentFile = 'Procurando arquivos PDF...';
  scannerState.error = null;

  // Invalida o cache ao iniciar a varredura
  dbCache = null;

  // Roda em background
  setTimeout(() => {
    try {
      let allPdfPaths = [];
      pathsToScan.forEach(root => {
        console.log(`[Scanner] Buscando PDFs em: ${root}`);
        allPdfPaths = walkSync(root, allPdfPaths);
      });

      scannerState.totalFound = allPdfPaths.length;
      console.log(`[Scanner] Total de PDFs encontrados: ${scannerState.totalFound}`);

      const results = [];
      for (let i = 0; i < allPdfPaths.length; i++) {
        const filePath = allPdfPaths[i];
        scannerState.currentFile = filePath;
        scannerState.progress = Math.round(((i + 1) / allPdfPaths.length) * 100);

        const parsed = parseFile(filePath, rules);
        if (parsed) {
          results.push(parsed);
        }
      }

      // === BACKUP AUTOMÁTICO ===
      // Antes de sobrescrever o db.json, salva uma cópia como db.backup.json
      if (fs.existsSync(DB_FILE)) {
        try {
          fs.copyFileSync(DB_FILE, DB_BACKUP_FILE);
          console.log('[Scanner] Backup do db.json salvo em db.backup.json');
        } catch (backupErr) {
          console.warn('[Scanner] Falha ao criar backup do db.json:', backupErr.message);
        }
      }

      const newDb = {
        lastUpdated: new Date().toISOString(),
        total: results.length,
        files: results
      };

      // Salva em db.json
      fs.writeFileSync(DB_FILE, JSON.stringify(newDb, null, 2), 'utf-8');

      // Atualiza o cache em memória com os dados recém-gerados
      dbCache = newDb;

      scannerState.isScanning = false;
      scannerState.progress = 100;
      scannerState.currentFile = 'Varredura conclu\u00edda com sucesso!';
      scannerState.lastScanTime = new Date().toISOString();
      console.log(`[Scanner] Varredura finalizada. ${results.length} arquivos catalogados em db.json`);
    } catch (err) {
      console.error('[Scanner] Erro durante a varredura:', err);
      scannerState.isScanning = false;
      scannerState.error = err.message;
      scannerState.currentFile = 'Erro na varredura.';
      // Invalida o cache em caso de erro
      dbCache = null;
    }
  }, 0);

  return true;
}

// Carrega o banco de dados atual.
// Usa cache em memória se disponível, evitando leitura de disco a cada requisição.
function loadDb() {
  if (dbCache !== null) {
    return dbCache;
  }

  if (!fs.existsSync(DB_FILE)) {
    return { lastUpdated: null, total: 0, files: [] };
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    dbCache = parsed; // Popula o cache na primeira leitura
    return dbCache;
  } catch (err) {
    console.error('[Scanner] Erro ao ler db.json:', err);
    return { lastUpdated: null, total: 0, files: [] };
  }
}

module.exports = {
  startScan,
  parseFile,
  loadDb,
  loadConfig,
  saveConfig,
  scannerState
};
