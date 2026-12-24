// Configuração global da API
const API_BASE = ''; // Roda na mesma origem

// Variáveis de Estado Globais
let currentTab = 'dashboard';
let searchParams = {
  q: '',
  course: '',
  status: '',
  year: '',
  box: '',
  internId: '',
  startDate: '',
  endDate: '',
  page: 1,
  limit: 10
};

// Instâncias dos Gráficos Chart.js
let charts = {
  courses: null,
  statuses: null,
  years: null,
  docTypes: null,
  prodDaily: null,
  prodCourse: null,
  prodStatus: null
};

// Intervalo de polling do scanner
let scannerPollInterval = null;

// ================= INITIALIZATION =================

document.addEventListener('DOMContentLoaded', () => {
  initNavigation();
  initClock();
  initSearch();
  initScanner();
  initProductivity();
  initInterns();
  initCountModeToggle();
  initDailyChartToggle();
  
  // Carregar dados iniciais
  fetchStats();
  fetchSearchResults();
  checkScannerStatus();
  fetchRecentActivity();
});

// Relógio da Topbar
function initClock() {
  const updateTime = () => {
    const now = new Date();
    const timeStr = now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    document.getElementById('live-time').textContent = timeStr;
  };
  updateTime();
  setInterval(updateTime, 60000);
}

// ================= NAVIGATION =================

function initNavigation() {
  const navItems = document.querySelectorAll('.nav-item');
  const sections = document.querySelectorAll('.page-section');
  const pageTitle = document.getElementById('current-page-title');
  const pageSubtitle = document.getElementById('current-page-subtitle');
  
  const subtitleMap = {
    'dashboard': 'Visão geral do acervo de documentos digitalizados',
    'search': 'Busca textual de alunos com filtros dinâmicos',
    'productivity': 'Métricas de digitalização por período de tempo',
    'config': 'Gerenciamento de varredura e logs do servidor'
  };
  
  const titleMap = {
    'dashboard': 'Dashboard',
    'search': 'Busca de Alunos',
    'productivity': 'Produtividade dos Estagiários',
    'config': 'Configurações do Sistema'
  };

  navItems.forEach(item => {
    item.addEventListener('click', (e) => {
      e.preventDefault();
      
      const targetId = item.getAttribute('href').replace('#', '');
      if (targetId === currentTab) return;
      
      // Atualiza Navegação ativa
      navItems.forEach(n => n.classList.remove('active'));
      item.classList.add('active');
      
      // Alterna seções
      sections.forEach(sec => {
        sec.classList.remove('active');
        if (sec.id === `page-${targetId}`) {
          sec.classList.add('active');
        }
      });
      
      currentTab = targetId;
      pageTitle.textContent = titleMap[currentTab];
      pageSubtitle.textContent = subtitleMap[currentTab];
      
      // Ações ao mudar de página
      if (currentTab === 'dashboard') {
        fetchStats();
        fetchRecentActivity();
      } else if (currentTab === 'search') {
        fetchSearchResults();
      } else if (currentTab === 'productivity') {
        fetchProductivity();
        fetchRanking();
      } else if (currentTab === 'config') {
        checkScannerStatus();
        loadInternList();
        loadConfigDirs();
      }
    });
  });
  
  // Botão de Sincronizar Rápido na Topbar
  document.getElementById('btn-quick-sync').addEventListener('click', () => {
    triggerScan();
  });
}

// ================= CORE STATS & CHARTS =================

async function fetchStats() {
  try {
    const res = await fetch(`${API_BASE}/api/stats`);
    if (!res.ok) throw new Error('Falha ao obter estatísticas');
    const data = await res.json();
    
    // Atualiza os cards de métricas
    document.getElementById('stat-total-files').textContent = data.totalFiles.toLocaleString('pt-BR');
    document.getElementById('stat-total-students').textContent = data.totalStudents.toLocaleString('pt-BR');
    document.getElementById('stat-total-size').textContent = formatBytes(data.totalSize);
    document.getElementById('stat-total-pages').textContent = (data.totalEstimatedPages || 0).toLocaleString('pt-BR');
    document.getElementById('stat-avg-pages').textContent = `~${data.avgPagesPerFile || 0} pgs`;
    
    // Renderiza os gráficos
    renderCoursesChart(data.courses);
    renderStatusesChart(data.statuses);
    renderYearsChart(data.years);
    if (data.docTypes && data.docTypes.length > 0) {
      renderDocTypesChart(data.docTypes);
    }
  } catch (err) {
    console.error(err);
    showToast('Erro ao carregar dados do dashboard.', 'error');
  }
}

// Renderização: Gráfico de Cursos (Barras Horizontais)
function renderCoursesChart(courseData) {
  const ctx = document.getElementById('chart-courses').getContext('2d');
  
  if (charts.courses) {
    charts.courses.destroy();
  }
  
  // Limita a exibição aos top 8 cursos + Outros se necessário
  const maxItems = 8;
  let labelList = courseData.map(c => c.name);
  let countList = courseData.map(c => c.count);
  
  if (courseData.length > maxItems) {
    const topCourses = courseData.slice(0, maxItems);
    const othersCount = courseData.slice(maxItems).reduce((sum, item) => sum + item.count, 0);
    labelList = [...topCourses.map(c => c.name), 'Outros'];
    countList = [...topCourses.map(c => c.count), othersCount];
  }

  charts.courses = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: labelList,
      datasets: [{
        label: 'Arquivos',
        data: countList,
        backgroundColor: 'rgba(124, 58, 237, 0.75)',
        borderColor: 'rgb(139, 92, 246)',
        borderWidth: 1,
        borderRadius: 6,
        hoverBackgroundColor: 'rgba(124, 58, 237, 0.95)'
      }]
    },
    options: {
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: '#1e293b',
          titleFont: { family: 'Outfit', size: 13 },
          bodyFont: { family: 'Inter', size: 12 },
          borderColor: 'rgba(124, 58, 237, 0.3)',
          borderWidth: 1
        }
      },
      scales: {
        x: {
          grid: { color: 'rgba(255, 255, 255, 0.05)' },
          ticks: { color: '#94a3b8', font: { family: 'Inter', size: 11 } }
        },
        y: {
          grid: { display: false },
          ticks: { color: '#e2e8f0', font: { family: 'Inter', size: 11 } }
        }
      }
    }
  });
}

// Renderização: Gráfico de Status (Doughnut)
function renderStatusesChart(statusData) {
  const ctx = document.getElementById('chart-statuses').getContext('2d');
  
  if (charts.statuses) {
    charts.statuses.destroy();
  }

  const colors = [
    'rgba(124, 58, 237, 0.8)', // Purple
    'rgba(14, 165, 233, 0.8)', // Info Blue
    'rgba(34, 197, 94, 0.8)',  // Success Green
    'rgba(249, 115, 22, 0.8)', // Warning Orange
    'rgba(100, 116, 139, 0.8)' // Gray
  ];

  charts.statuses = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels: statusData.map(s => s.name),
      datasets: [{
        data: statusData.map(s => s.count),
        backgroundColor: colors,
        borderColor: '#0f172a',
        borderWidth: 2,
        hoverOffset: 4
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: 'bottom',
          labels: {
            color: '#e2e8f0',
            font: { family: 'Inter', size: 11 },
            boxWidth: 12,
            padding: 12
          }
        },
        tooltip: {
          backgroundColor: '#1e293b',
          titleFont: { family: 'Outfit', size: 13 },
          bodyFont: { family: 'Inter', size: 12 },
          borderWidth: 1
        }
      },
      cutout: '65%'
    }
  });
}

// Renderização: Gráfico de Anos (Linha Suave)
function renderYearsChart(yearData) {
  const ctx = document.getElementById('chart-years').getContext('2d');
  
  if (charts.years) {
    charts.years.destroy();
  }

  charts.years = new Chart(ctx, {
    type: 'line',
    data: {
      labels: yearData.map(y => y.name),
      datasets: [{
        label: 'Arquivos',
        data: yearData.map(y => y.count),
        borderColor: 'rgb(14, 165, 233)',
        backgroundColor: 'rgba(14, 165, 233, 0.1)',
        borderWidth: 2,
        fill: true,
        tension: 0.35,
        pointBackgroundColor: 'rgb(14, 165, 233)',
        pointHoverRadius: 6
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: '#1e293b',
          titleFont: { family: 'Outfit', size: 13 },
          bodyFont: { family: 'Inter', size: 12 },
          borderWidth: 1
        }
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: { color: '#94a3b8', font: { family: 'Inter', size: 11 } }
        },
        y: {
          grid: { color: 'rgba(255, 255, 255, 0.05)' },
          ticks: { color: '#94a3b8', font: { family: 'Inter', size: 11 } }
        }
      }
    }
  });
}

// Renderização: Gráfico de Tipos de Documento (Barras Horizontais)
function renderDocTypesChart(docTypeData) {
  const ctx = document.getElementById('chart-doctypes').getContext('2d');

  if (charts.docTypes) {
    charts.docTypes.destroy();
  }

  // Exibe top 10 tipos
  const top = docTypeData.slice(0, 10);

  const colorPalette = [
    'rgba(124, 58, 237, 0.75)',
    'rgba(14, 165, 233, 0.75)',
    'rgba(34, 197, 94, 0.75)',
    'rgba(249, 115, 22, 0.75)',
    'rgba(236, 72, 153, 0.75)',
    'rgba(20, 184, 166, 0.75)',
    'rgba(245, 158, 11, 0.75)',
    'rgba(99, 102, 241, 0.75)',
    'rgba(239, 68, 68, 0.75)',
    'rgba(100, 116, 139, 0.75)'
  ];

  charts.docTypes = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: top.map(d => d.name),
      datasets: [{
        label: 'Arquivos',
        data: top.map(d => d.count),
        backgroundColor: top.map((_, i) => colorPalette[i % colorPalette.length]),
        borderColor: top.map((_, i) => colorPalette[i % colorPalette.length].replace('0.75', '1')),
        borderWidth: 1,
        borderRadius: 6,
        hoverBackgroundColor: top.map((_, i) => colorPalette[i % colorPalette.length].replace('0.75', '0.95'))
      }]
    },
    options: {
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: '#1e293b',
          titleFont: { family: 'Outfit', size: 13 },
          bodyFont: { family: 'Inter', size: 12 },
          borderColor: 'rgba(124, 58, 237, 0.3)',
          borderWidth: 1,
          callbacks: {
            label: (item) => {
              const total = top.reduce((s, d) => s + d.count, 0);
              const pct = ((item.parsed.x / total) * 100).toFixed(1);
              return ` ${item.parsed.x.toLocaleString('pt-BR')} arquivos (${pct}%)`;
            }
          }
        }
      },
      scales: {
        x: {
          grid: { color: 'rgba(255, 255, 255, 0.05)' },
          ticks: { color: '#94a3b8', font: { family: 'Inter', size: 11 } }
        },
        y: {
          grid: { display: false },
          ticks: { color: '#e2e8f0', font: { family: 'Inter', size: 11 } }
        }
      }
    }
  });
}

// ================= ATIVIDADE RECENTE =================

// Ícone material por tipo de documento
function docTypeIcon(docType) {
  const t = (docType || '').toLowerCase();
  if (t.includes('assentamento')) return 'folder_open';
  if (t.includes('matr') || t.includes('rematr')) return 'assignment';
  if (t.includes('certid')) return 'verified';
  if (t.includes('hist') || t.includes('escola')) return 'school';
  if (t.includes('rg') || t.includes('cpf') || t.includes('identidade')) return 'badge';
  if (t.includes('resid') || t.includes('endere')) return 'home';
  if (t.includes('pasta')) return 'folder_copy';
  if (t.includes('título') || t.includes('eleitor')) return 'how_to_vote';
  if (t.includes('est') && t.includes('gio')) return 'work';
  return 'description';
}

async function fetchRecentActivity() {
  const listEl = document.getElementById('recent-activity-list');
  const badgeEl = document.getElementById('recent-badge');
  if (!listEl) return;

  try {
    const res = await fetch(`${API_BASE}/api/recent?limit=8`);
    if (!res.ok) throw new Error('Falha ao buscar atividade recente');
    const data = await res.json();

    if (badgeEl) {
      badgeEl.textContent = `${data.total.toLocaleString('pt-BR')} arquivos no acervo`;
    }

    if (!data.files || data.files.length === 0) {
      listEl.innerHTML = `<p style="color:var(--text-muted);text-align:center;padding:24px;font-size:14px;">Nenhum arquivo encontrado.</p>`;
      return;
    }

    listEl.innerHTML = data.files.map((f, idx) => {
      const icon = docTypeIcon(f.docType);
      const relDate = formatDateRelative(f.createdAt);
      const absDate = formatDate(f.createdAt);

      return `
        <div class="recent-item" style="animation-delay: ${idx * 50}ms">
          <div class="recent-item-icon">
            <span class="material-symbols-rounded">${icon}</span>
          </div>
          <div class="recent-item-info">
            <div class="recent-item-name">${escapeHtml(f.studentName || 'Desconhecido')}</div>
            <div class="recent-item-meta">
              <span class="recent-item-type">${escapeHtml(f.docType)}</span>
              <span class="recent-item-dot">·</span>
              <span>${escapeHtml(f.course)}</span>
            </div>
          </div>
          <div class="recent-item-right">
            <span class="recent-item-pages" title="${f.estimatedPages} páginas estimadas">
              <span class="material-symbols-rounded" style="font-size:13px;vertical-align:-2px;">description</span>
              ~${f.estimatedPages} pgs
            </span>
            <span class="recent-item-date" title="${absDate}">${relDate}</span>
          </div>
        </div>
      `;
    }).join('');

  } catch (err) {
    console.error(err);
    if (listEl) listEl.innerHTML = `<p style="color:var(--danger);text-align:center;padding:24px;font-size:13px;">Erro ao carregar atividade recente.</p>`;
  }
}

// ================= SEARCH ENGINE & RESULTS =================

function initSearch() {
  const inputSearch = document.getElementById('input-search');
  const btnClearSearch = document.getElementById('btn-clear-search');
  const btnToggleFilters = document.getElementById('btn-toggle-filters');
  const btnResetFilters = document.getElementById('btn-reset-filters');
  const panelFilters = document.getElementById('panel-filters');
  
  // Elementos do Filtro
  const filterCourse = document.getElementById('filter-course');
  const filterStatus = document.getElementById('filter-status');
  const filterYear = document.getElementById('filter-year');
  const filterBox = document.getElementById('filter-box');
  const selectLimit = document.getElementById('select-limit');

  // Input de busca com debounce simples
  let debounceTimer;
  inputSearch.addEventListener('input', () => {
    if (inputSearch.value.trim().length > 0) {
      btnClearSearch.style.display = 'block';
    } else {
      btnClearSearch.style.display = 'none';
    }
    
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      searchParams.q = inputSearch.value.trim();
      searchParams.page = 1; // Reseta página
      fetchSearchResults();
    }, 300);
  });

  // Limpar busca textual
  btnClearSearch.addEventListener('click', () => {
    inputSearch.value = '';
    btnClearSearch.style.display = 'none';
    searchParams.q = '';
    searchParams.page = 1;
    fetchSearchResults();
  });

  // Toggle do painel de filtros
  btnToggleFilters.addEventListener('click', () => {
    if (panelFilters.style.display === 'none') {
      panelFilters.style.display = 'block';
      btnToggleFilters.classList.add('active');
    } else {
      panelFilters.style.display = 'none';
      btnToggleFilters.classList.remove('active');
    }
  });

  // Listener para filtros dropdown e limite de página
  const onFilterChange = () => {
    searchParams.course = filterCourse.value;
    searchParams.status = filterStatus.value;
    searchParams.year = filterYear.value;
    searchParams.box = filterBox.value;
    searchParams.internId = document.getElementById('filter-intern').value;
    searchParams.startDate = document.getElementById('filter-date-start').value;
    searchParams.endDate = document.getElementById('filter-date-end').value;
    searchParams.limit = parseInt(selectLimit.value);
    searchParams.page = 1;
    
    // Mostra/oculta botão de reset de filtros
    if (searchParams.course || searchParams.status || searchParams.year || searchParams.box || searchParams.internId || searchParams.startDate || searchParams.endDate) {
      btnResetFilters.style.display = 'block';
    } else {
      btnResetFilters.style.display = 'none';
    }
    
    fetchSearchResults();
  };

  filterCourse.addEventListener('change', onFilterChange);
  filterStatus.addEventListener('change', onFilterChange);
  filterYear.addEventListener('change', onFilterChange);
  selectLimit.addEventListener('change', onFilterChange);
  document.getElementById('filter-intern').addEventListener('change', onFilterChange);
  document.getElementById('filter-date-start').addEventListener('change', onFilterChange);
  document.getElementById('filter-date-end').addEventListener('change', onFilterChange);
  
  // Filtro de caixa com debounce
  let boxDebounce;
  filterBox.addEventListener('input', () => {
    clearTimeout(boxDebounce);
    boxDebounce = setTimeout(onFilterChange, 300);
  });

  // Reset de todos os filtros
  btnResetFilters.addEventListener('click', () => {
    filterCourse.value = '';
    filterStatus.value = '';
    filterYear.value = '';
    filterBox.value = '';
    document.getElementById('filter-intern').value = '';
    document.getElementById('filter-date-start').value = '';
    document.getElementById('filter-date-end').value = '';
    btnResetFilters.style.display = 'none';
    
    searchParams.course = '';
    searchParams.status = '';
    searchParams.year = '';
    searchParams.box = '';
    searchParams.internId = '';
    searchParams.startDate = '';
    searchParams.endDate = '';
    searchParams.page = 1;
    
    fetchSearchResults();
  });

  // Paginação - Anterior
  document.getElementById('btn-page-prev').addEventListener('click', () => {
    if (searchParams.page > 1) {
      searchParams.page--;
      fetchSearchResults();
    }
  });

  // Paginação - Próximo
  document.getElementById('btn-page-next').addEventListener('click', () => {
    // Calculado dinamicamente com base no totalPages recebido
    searchParams.page++;
    fetchSearchResults();
  });
}

async function fetchSearchResults() {
  const tableBody = document.getElementById('table-body-results');
  const countIndicator = document.getElementById('results-count');
  
  // Loading state na tabela
  tableBody.innerHTML = `<tr><td colspan="6" style="text-align: center; padding: 40px; color: var(--text-muted);">Carregando registros...</td></tr>`;

  try {
    // Monta Query String
    const query = new URLSearchParams();
    for (let key in searchParams) {
      if (searchParams[key]) {
        query.append(key, searchParams[key]);
      }
    }

    const res = await fetch(`${API_BASE}/api/search?${query.toString()}`);
    if (!res.ok) throw new Error('Erro na requisição de busca');
    const data = await res.json();

    // Popula Filtros Dropdown Dinamicamente na primeira carga ou atualiza apenas opções não conflitantes
    populateDropdowns(data.filters);

    // Contagem de resultados
    countIndicator.textContent = `${data.total.toLocaleString('pt-BR')} registros encontrados`;

    // Se não houver resultados
    if (data.results.length === 0) {
      tableBody.innerHTML = `<tr><td colspan="6" style="text-align: center; padding: 40px; color: var(--text-muted);">Nenhum documento encontrado para os filtros selecionados.</td></tr>`;
      document.getElementById('pagination-controls').style.opacity = '0.3';
      document.getElementById('btn-page-prev').disabled = true;
      document.getElementById('btn-page-next').disabled = true;
      document.getElementById('text-page-indicator').textContent = 'Página 1 de 1';
      return;
    }

    // Habilita paginação
    document.getElementById('pagination-controls').style.opacity = '1';
    document.getElementById('text-page-indicator').textContent = `Página ${data.page} de ${data.totalPages}`;
    document.getElementById('btn-page-prev').disabled = data.page <= 1;
    document.getElementById('btn-page-next').disabled = data.page >= data.totalPages;

    // Renderiza as linhas
    tableBody.innerHTML = '';
    data.results.forEach(item => {
      // Cria a linha principal
      const trMain = document.createElement('tr');
      trMain.className = 'row-main';
      trMain.dataset.id = item.id;
      
      // Badge de status colorido
      let badgeClass = 'badge-gray';
      const statusLower = item.status.toLowerCase();
      if (statusLower.includes('andamento')) badgeClass = 'badge-orange';
      else if (statusLower.includes('finalizado')) badgeClass = 'badge-green';
      else if (statusLower.includes('gabinete')) badgeClass = 'badge-purple';
      else if (statusLower.includes('formando') || statusLower.includes('vivo')) badgeClass = 'badge-blue';

      // Termo de pesquisa destacado
      // Escapa o texto antes de destacar: nomes vêm de arquivos e pastas
      const highlight = (text) => {
        const safe = escapeHtml(text);
        if (!searchParams.q || !text) return safe;
        const q = escapeHtml(searchParams.q).replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&'); // Escapa regex
        const regex = new RegExp(`(${q})`, 'gi');
        return safe.replace(regex, `<mark style="background-color: var(--primary-glow); color: var(--text-main); border-radius: 2px; padding: 0 2px;">$1</mark>`);
      };

      trMain.innerHTML = `
        <td style="font-weight: 600;">${highlight(item.studentName)}</td>
        <td>${escapeHtml(item.course)}</td>
        <td><span class="badge badge-gray">${escapeHtml(item.year)}</span></td>
        <td><span class="badge ${badgeClass}">${escapeHtml(item.status)}</span></td>
        <td style="font-size: 13px; color: var(--text-muted);">${escapeHtml(item.docType)}</td>
        <td>
          <button class="btn btn-secondary btn-icon btn-sm btn-action-expand" style="padding: 4px 8px; font-size: 12px;" title="Detalhes">
            <span class="material-symbols-rounded">expand_more</span>
          </button>
        </td>
      `;

      // Linha detalhe (inicialmente oculta)
      const trDetail = document.createElement('tr');
      trDetail.className = 'row-detail';
      trDetail.style.display = 'none';
      
      trDetail.innerHTML = `
        <td colspan="6">
          <div class="detail-container">
            <div class="detail-info">
              <div class="detail-field">
                <strong>Caminho Completo do Arquivo:</strong>
                <span>${escapeHtml(item.filePath)}</span>
              </div>
              <div class="detail-field">
                <strong>Matrícula:</strong>
                <span>${escapeHtml(item.matricula)}</span>
              </div>
              <div class="detail-field">
                <strong>Tamanho do Arquivo:</strong>
                <span>${formatBytes(item.fileSize)}</span>
              </div>
              <div class="detail-field">
                <strong>Caixa / Pacote:</strong>
                <span>${escapeHtml(item.box)}</span>
              </div>
            </div>
            <div class="detail-actions">
              <button class="btn btn-primary btn-icon btn-open-file" data-id="${escapeHtml(item.id)}">
                <span class="material-symbols-rounded">picture_as_pdf</span>
                <span>Abrir PDF</span>
              </button>
              <button class="btn btn-secondary btn-icon btn-open-folder" data-id="${escapeHtml(item.id)}">
                <span class="material-symbols-rounded">folder_open</span>
                <span>Abrir Pasta</span>
              </button>
            </div>
          </div>
        </td>
      `;

      // Evento de expansão
      trMain.addEventListener('click', (e) => {
        // Ignora cliques diretos no botão de ação da linha para evitar conflito (embora façam a mesma coisa)
        const isCollapsed = trDetail.style.display === 'none';
        
        // Fecha outras linhas expandidas
        document.querySelectorAll('.row-detail').forEach(row => row.style.display = 'none');
        document.querySelectorAll('.row-main').forEach(row => row.classList.remove('expanded'));
        document.querySelectorAll('.btn-action-expand span').forEach(span => span.textContent = 'expand_more');

        if (isCollapsed) {
          trDetail.style.display = 'table-row';
          trMain.classList.add('expanded');
          trMain.querySelector('.btn-action-expand span').textContent = 'expand_less';
        }
      });

      // Eventos dos botões de ação abrir arquivo/pasta
      trDetail.querySelector('.btn-open-file').addEventListener('click', (e) => {
        e.stopPropagation();
        openStudentFile(item.id);
      });

      trDetail.querySelector('.btn-open-folder').addEventListener('click', (e) => {
        e.stopPropagation();
        openStudentFolder(item.id);
      });

      tableBody.appendChild(trMain);
      tableBody.appendChild(trDetail);
    });

  } catch (err) {
    console.error(err);
    tableBody.innerHTML = `<tr><td colspan="6" style="text-align: center; padding: 40px; color: var(--danger);">Falha de comunicação com a API. Verifique se o servidor está rodando.</td></tr>`;
  }
}

// Popula os filtros de dropdown dinamicamente
function populateDropdowns(filters) {
  if (!filters) return;

  const filterCourse = document.getElementById('filter-course');
  const filterStatus = document.getElementById('filter-status');
  const filterYear = document.getElementById('filter-year');

  // Só popula se não houver opção selecionada no momento para não atrapalhar a UI
  if (filterCourse.options.length <= 1) {
    filters.courses.forEach(c => {
      const opt = new Option(c, c);
      filterCourse.add(opt);
    });
  }

  if (filterStatus.options.length <= 1) {
    filters.statuses.forEach(s => {
      const opt = new Option(s, s);
      filterStatus.add(opt);
    });
  }

  if (filterYear.options.length <= 1) {
    filters.years.forEach(y => {
      const opt = new Option(y, y);
      filterYear.add(opt);
    });
  }
}

// Chamar API para abrir arquivo PDF local
async function openStudentFile(id) {
  try {
    showToast('Iniciando abertura do PDF...', 'info');
    const res = await fetch(`${API_BASE}/api/open-file`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Falha ao abrir PDF.');
    showToast('PDF aberto com sucesso.', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// Chamar API para abrir a pasta Explorer local
async function openStudentFolder(id) {
  try {
    showToast('Abrindo pasta no Explorer...', 'info');
    const res = await fetch(`${API_BASE}/api/open-folder`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Falha ao abrir pasta.');
    showToast('Pasta aberta com o Explorer.', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// ================= SCANNER MANAGEMENT =================

function initScanner() {
  const btnStartScan = document.getElementById('btn-start-scan');
  
  btnStartScan.addEventListener('click', () => {
    triggerScan();
  });
}

async function triggerScan() {
  try {
    showToast('Iniciando varredura das pastas...', 'info');
    const res = await fetch(`${API_BASE}/api/scan`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}) // Default roots no backend
    });
    const data = await res.json();
    
    if (!res.ok) throw new Error(data.error || 'Erro ao iniciar varredura');
    
    // Inicia Polling do Scanner
    startScannerPolling();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function startScannerPolling() {
  // Evita múltiplos timers
  if (scannerPollInterval) clearInterval(scannerPollInterval);
  
  updatePillState('scanning', 'Atualizando...');
  document.getElementById('container-progress-bar').style.display = 'block';
  
  scannerPollInterval = setInterval(async () => {
    try {
      const res = await fetch(`${API_BASE}/api/status`);
      const data = await res.json();
      
      // Atualiza monitor e logs
      document.getElementById('config-scanner-status').textContent = data.isScanning ? 'Varrendo Pastas' : 'Inativo';
      document.getElementById('config-scanner-progress').textContent = `${data.progress}%`;
      document.getElementById('config-scanner-total').textContent = data.totalFound.toLocaleString('pt-BR');
      document.getElementById('config-scanner-last').textContent = data.dbLastUpdated ? formatDate(data.dbLastUpdated) : 'Nunca';
      
      // Barra de progresso
      document.getElementById('fill-progress-bar').style.width = `${data.progress}%`;
      
      // Console logs
      const logBox = document.getElementById('console-scanner-log');
      if (data.currentFile) {
        logBox.textContent = `[${data.progress}%] Processando: ${data.currentFile}`;
        // Auto scroll to bottom
        logBox.scrollTop = logBox.scrollHeight;
      }
      
      if (!data.isScanning) {
        // Concluiu
        clearInterval(scannerPollInterval);
        scannerPollInterval = null;
        
        document.getElementById('container-progress-bar').style.display = 'none';
        updatePillState('online', 'Banco Sincronizado');
        
        // Recarregar os dados na UI
        fetchStats();
        fetchSearchResults();
        
        if (data.error) {
          showToast(`Erro na varredura: ${data.error}`, 'error');
          logBox.textContent += `\n[ERRO] ${data.error}`;
        } else {
          showToast('Varredura concluída com sucesso!', 'success');
          logBox.textContent = `Sincronização finalizada em ${formatDate(new Date().toISOString())}.\nTotal: ${data.dbTotal} arquivos catalogados.`;
          // Atualiza data do card
          document.getElementById('stat-last-update').textContent = formatDateRelative(data.dbLastUpdated);
        }
      }
    } catch (err) {
      console.error(err);
    }
  }, 1000);
}

// Verifica status inicial do scanner ao carregar a página
async function checkScannerStatus() {
  try {
    const res = await fetch(`${API_BASE}/api/status`);
    const data = await res.json();
    
    document.getElementById('config-scanner-status').textContent = data.isScanning ? 'Varrendo Pastas' : 'Inativo';
    document.getElementById('config-scanner-progress').textContent = `${data.progress}%`;
    document.getElementById('config-scanner-total').textContent = data.dbTotal.toLocaleString('pt-BR');
    document.getElementById('config-scanner-last').textContent = data.dbLastUpdated ? formatDate(data.dbLastUpdated) : 'Nunca';
    document.getElementById('stat-last-update').textContent = data.dbLastUpdated ? formatDateRelative(data.dbLastUpdated) : 'N/A';
    
    if (data.isScanning) {
      startScannerPolling();
    } else {
      updatePillState(data.dbLastUpdated ? 'online' : 'offline', data.dbLastUpdated ? 'Banco Sincronizado' : 'Varredura Necessária');
    }
  } catch (err) {
    updatePillState('offline', 'Sem Conexão API');
  }
}

function updatePillState(state, text) {
  const pill = document.getElementById('db-status-indicator');
  const label = document.getElementById('db-status-text');
  
  pill.className = `db-status-pill ${state}`;
  label.textContent = text;
}

// ================= UTILITIES =================

// Formatação amigável de tamanho de arquivo
function formatBytes(bytes, decimals = 2) {
  if (!bytes || bytes === 0) return '0 Bytes';
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
}

// Formatar data para exibição
function formatDate(isoString) {
  if (!isoString) return '--';
  const date = new Date(isoString);
  return date.toLocaleDateString('pt-BR') + ' ' + date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

// Formatar data em termos relativos (ex: Há 5 minutos)
function formatDateRelative(isoString) {
  if (!isoString) return '--';
  const now = new Date();
  const past = new Date(isoString);
  const diffMs = now - past;
  const diffMins = Math.floor(diffMs / 60000);
  
  if (diffMins < 1) return 'Agora mesmo';
  if (diffMins === 1) return 'Há 1 minuto';
  if (diffMins < 60) return `Há ${diffMins} minutos`;
  
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours === 1) return 'Há 1 hora';
  if (diffHours < 24) return `Há ${diffHours} horas`;
  
  return past.toLocaleDateString('pt-BR');
}

// Sistema de Notificações flutuantes (Toast)
function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  
  const icons = {
    'info': 'info',
    'success': 'check_circle',
    'warning': 'warning',
    'error': 'error'
  };
  
  toast.innerHTML = `
    <span class="material-symbols-rounded">${icons[type]}</span>
    <span>${escapeHtml(message)}</span>
    <button class="toast-close" onclick="this.parentElement.remove()" title="Fechar">
      <span class="material-symbols-rounded">close</span>
    </button>
  `;
  
  container.appendChild(toast);
  
  // Anima entrada
  requestAnimationFrame(() => {
    toast.classList.add('toast-visible');
  });

  // Remove após 4 segundos com fade-out via classe CSS
  const removeTimer = setTimeout(() => dismissToast(toast), 4000);

  // Cancelar auto-remove se o usuário passar o mouse por cima
  toast.addEventListener('mouseenter', () => clearTimeout(removeTimer));
  toast.addEventListener('mouseleave', () => {
    setTimeout(() => dismissToast(toast), 1500);
  });
}

function dismissToast(toast) {
  if (!toast || !toast.parentElement) return;
  toast.classList.remove('toast-visible');
  toast.classList.add('toast-hiding');
  toast.addEventListener('transitionend', () => toast.remove(), { once: true });
}

// ================= PRODUCTIVITY MODULE =================

function initProductivity() {
  const startInput = document.getElementById('prod-start-date');
  const endInput = document.getElementById('prod-end-date');
  const shortcuts = document.querySelectorAll('.period-shortcuts .btn-sm');
  const prodInternSelect = document.getElementById('prod-filter-intern');

  // Carrega estagiários no select da produtividade e da busca
  fetch('/api/interns').then(r => r.json()).then(data => {
    const interns = data.interns || [];
    // Select produtividade
    interns.forEach(i => {
      const isActive = !i.endDate;
      const label = isActive ? `${i.name} (Ativo)` : `${i.name} (${formatDateBR(i.startDate)} → ${formatDateBR(i.endDate)})`;
      prodInternSelect.add(new Option(label, i.id));
    });
    // Select busca de alunos
    const searchInternSelect = document.getElementById('filter-intern');
    if (searchInternSelect && searchInternSelect.options.length <= 1) {
      interns.forEach(i => {
        const isActive = !i.endDate;
        const label = isActive ? `${i.name} (Ativo)` : `${i.name} (${formatDateBR(i.startDate)} → ${formatDateBR(i.endDate)})`;
        searchInternSelect.add(new Option(label, i.id));
      });
    }
  }).catch(() => {});

  // Listener do filtro por estagiário na produtividade
  prodInternSelect.addEventListener('change', () => {
    const internId = prodInternSelect.value;
    const infoPanel = document.getElementById('prod-intern-info');
    const infoText = document.getElementById('prod-intern-info-text');
    if (internId) {
      // Busca dados do estagiário para mostrar info
      fetch('/api/interns').then(r => r.json()).then(data => {
        const intern = (data.interns || []).find(i => i.id === internId);
        if (intern) {
          const start = formatDateBR(intern.startDate);
          const end = intern.endDate ? formatDateBR(intern.endDate) : 'Presente';
          infoText.textContent = `Filtrando docs digitalizados no período de ${intern.name}: ${start} → ${end}`;
          infoPanel.style.display = 'flex';
        }
      });
    } else {
      infoPanel.style.display = 'none';
    }
    fetchProductivity();
    fetchRanking();
  });

  // Valor padrão: últimos 30 dias
  const today = new Date();
  const thirtyAgo = new Date();
  thirtyAgo.setDate(today.getDate() - 30);
  endInput.value = formatDateForInput(today);
  startInput.value = formatDateForInput(thirtyAgo);
  markActiveShortcut(30);

  // Quando mudar as datas manualmente
  startInput.addEventListener('change', () => {
    clearActiveShortcuts();
    fetchProductivity();
  });
  endInput.addEventListener('change', () => {
    clearActiveShortcuts();
    fetchProductivity();
  });

  // Botões de atalho de período
  shortcuts.forEach(btn => {
    btn.addEventListener('click', () => {
      const days = parseInt(btn.dataset.period);
      const now = new Date();
      endInput.value = formatDateForInput(now);

      if (days === 0) {
        // "Todo o período" – limpa as datas
        startInput.value = '';
        endInput.value = '';
      } else {
        const from = new Date();
        from.setDate(now.getDate() - days);
        startInput.value = formatDateForInput(from);
      }

      clearActiveShortcuts();
      btn.classList.add('active-period');
      fetchProductivity();
    });
  });
}

function clearActiveShortcuts() {
  document.querySelectorAll('.period-shortcuts .btn-sm').forEach(b => b.classList.remove('active-period'));
}

function markActiveShortcut(days) {
  const btn = document.querySelector(`.period-shortcuts .btn-sm[data-period="${days}"]`);
  if (btn) btn.classList.add('active-period');
}

// Data local (AAAA-MM-DD). toISOString() usaria UTC e, à noite no Brasil, já seria o dia seguinte.
function formatDateForInput(date) {
  const pad = n => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// ====== TOGGLE DE MODO DO GRÁFICO DIÁRIO ======
let dailyChartMode = 'corrected'; // 'corrected' | 'raw' | 'both'
let lastPerDayCorrectedData = []; // cache para re-renderizar ao trocar modo

const DAILY_MODE_META = {
  corrected: {
    title: 'Evolução Diária — Processos Corrigidos',
    sub: 'Múltiplos PDFs do mesmo aluno no mesmo dia contam como 1 processo'
  },
  raw: {
    title: 'Evolução Diária — Total de PDFs',
    sub: 'Contagem bruta de arquivos criados por dia (sem agrupamento)'
  },
  both: {
    title: 'Evolução Diária — Total de PDFs vs Processos Corrigidos',
    sub: 'Comparação lado a lado: PDFs brutos (esq.) e processos únicos (dir.)'
  }
};

function initDailyChartToggle() {
  const btns = document.querySelectorAll('.daily-mode-btn');
  btns.forEach(btn => {
    btn.addEventListener('click', () => {
      dailyChartMode = btn.dataset.mode;
      btns.forEach(b => b.classList.toggle('active', b.dataset.mode === dailyChartMode));
      applyDailyChartMode();
    });
  });
}

function applyDailyChartMode() {
  const wrapper = document.getElementById('daily-charts-wrapper');
  const panelCorrected = document.getElementById('daily-panel-corrected');
  const panelRaw = document.getElementById('daily-panel-raw');
  const titleEl = document.getElementById('daily-chart-title');
  const subEl = document.getElementById('daily-chart-subtitle');

  if (!wrapper) return;

  const meta = DAILY_MODE_META[dailyChartMode];
  if (titleEl) titleEl.textContent = meta.title;
  if (subEl) subEl.textContent = meta.sub;

  if (dailyChartMode === 'corrected') {
    panelCorrected.style.display = 'block';
    panelCorrected.style.flex = '1';
    panelRaw.style.display = 'none';
    wrapper.classList.remove('daily-both-mode');
  } else if (dailyChartMode === 'raw') {
    panelRaw.style.display = 'block';
    panelRaw.style.flex = '1';
    panelCorrected.style.display = 'none';
    wrapper.classList.remove('daily-both-mode');
  } else {
    // 'both'
    panelCorrected.style.display = 'block';
    panelCorrected.style.flex = '1';
    panelRaw.style.display = 'block';
    panelRaw.style.flex = '1';
    wrapper.classList.add('daily-both-mode');
  }

  // Re-renderiza os gráficos visíveis para ajustar ao novo tamanho
  if (lastPerDayData.length) renderProdDailyChart(lastPerDayData);
  if (lastPerDayCorrectedData.length) renderProdDailyCorrectedChart(lastPerDayCorrectedData);
}

async function fetchProductivity() {
  const startDate = document.getElementById('prod-start-date').value;
  const endDate = document.getElementById('prod-end-date').value;
  const internId = document.getElementById('prod-filter-intern').value;

  // Atualiza os cards com loading state
  ['prod-stat-total', 'prod-stat-avg', 'prod-stat-size', 'prod-stat-days'].forEach(id => {
    document.getElementById(id).textContent = '...';
  });

  try {
    const query = new URLSearchParams();
    if (startDate) query.append('startDate', startDate);
    if (endDate) query.append('endDate', endDate);
    if (internId) query.append('internId', internId);

    const res = await fetch(`${API_BASE}/api/productivity?${query.toString()}`);
    if (!res.ok) throw new Error('Erro ao buscar dados de produtividade');
    const data = await res.json();

    // Atualiza cards
    document.getElementById('prod-stat-total').textContent = data.total.toLocaleString('pt-BR');
    document.getElementById('prod-stat-avg').textContent = `${data.avgPerDay} docs/dia`;
    document.getElementById('prod-stat-size').textContent = formatBytes(data.totalSize);
    document.getElementById('prod-stat-days').textContent = data.activeDays;

    // Salva dados e renderiza os gráficos diários
    lastPerDayData = data.perDay;
    lastPerDayCorrectedData = data.perDayCorrected || data.perDay;
    applyDailyChartMode();
    renderProdCourseChart(data.perCourse);
    renderProdStatusChart(data.perStatus);

    // Atualiza o ranking com o mesmo período
    fetchRanking();

  } catch (err) {
    console.error(err);
    showToast('Erro ao carregar dados de produtividade.', 'error');
  }
}

function renderProdDailyChart(perDay) {
  const ctx = document.getElementById('chart-prod-daily').getContext('2d');
  if (charts.prodDaily) charts.prodDaily.destroy();

  // Salva os dados crus para uso no highlight por estagiário
  lastPerDayData = perDay;

  // Se havia um highlight ativo, limpa pois os dados mudaram
  if (activeInternHighlight) clearInternHighlight();

  const labels = perDay.map(d => {
    const [y, m, day] = d.date.split('-');
    return `${day}/${m}`;
  });
  const values = perDay.map(d => d.count);

  charts.prodDaily = new Chart(ctx, {
    type: 'bar',
    data: {
      labels,
      datasets: [{
        label: 'PDFs digitalizados',
        data: values,
        backgroundColor: (ctx) => {
          const v = ctx.parsed.y;
          if (v === 0) return 'rgba(100, 116, 139, 0.2)';
          if (v >= 20) return 'rgba(34, 197, 94, 0.8)';
          if (v >= 10) return 'rgba(14, 165, 233, 0.8)';
          return 'rgba(124, 58, 237, 0.75)';
        },
        borderRadius: 5,
        borderSkipped: false,
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: '#1e293b',
          titleFont: { family: 'Outfit', size: 13 },
          bodyFont: { family: 'Inter', size: 12 },
          callbacks: {
            title: (items) => {
              const idx = items[0].dataIndex;
              return perDay[idx].date;
            },
            label: (item) => ` ${item.parsed.y} PDFs digitalizados`
          }
        }
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: {
            color: '#94a3b8',
            font: { family: 'Inter', size: 10 },
            maxTicksLimit: 30,
            maxRotation: 45
          }
        },
        y: {
          grid: { color: 'rgba(255, 255, 255, 0.05)' },
          ticks: { color: '#94a3b8', font: { family: 'Inter', size: 11 } },
          beginAtZero: true
        }
      }
    }
  });
}

function renderProdDailyCorrectedChart(perDay) {
  const canvasEl = document.getElementById('chart-prod-daily-corrected');
  if (!canvasEl) return;
  const ctx = canvasEl.getContext('2d');
  if (charts.prodDailyCorrected) charts.prodDailyCorrected.destroy();

  const labels = perDay.map(d => {
    const [y, m, day] = d.date.split('-');
    return `${day}/${m}`;
  });
  const values = perDay.map(d => d.count);

  charts.prodDailyCorrected = new Chart(ctx, {
    type: 'bar',
    data: {
      labels,
      datasets: [{
        label: 'Processos corrigidos',
        data: values,
        backgroundColor: (ctx) => {
          const v = ctx.parsed.y;
          if (v === 0) return 'rgba(100, 116, 139, 0.2)';
          if (v >= 20) return 'rgba(20, 184, 166, 0.85)';
          if (v >= 10) return 'rgba(34, 197, 94, 0.85)';
          return 'rgba(16, 185, 129, 0.75)';
        },
        borderRadius: 5,
        borderSkipped: false,
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: '#1e293b',
          titleFont: { family: 'Outfit', size: 13 },
          bodyFont: { family: 'Inter', size: 12 },
          callbacks: {
            title: (items) => {
              const idx = items[0].dataIndex;
              return perDay[idx].date;
            },
            label: (item) => ` ${item.parsed.y} processos únicos`
          }
        }
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: {
            color: '#94a3b8',
            font: { family: 'Inter', size: 10 },
            maxTicksLimit: 30,
            maxRotation: 45
          }
        },
        y: {
          grid: { color: 'rgba(255, 255, 255, 0.05)' },
          ticks: { color: '#94a3b8', font: { family: 'Inter', size: 11 } },
          beginAtZero: true
        }
      }
    }
  });
}

function renderProdCourseChart(perCourse) {
  const ctx = document.getElementById('chart-prod-course').getContext('2d');
  if (charts.prodCourse) charts.prodCourse.destroy();

  // Top 8
  const top = perCourse.slice(0, 8);

  charts.prodCourse = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: top.map(c => c.name),
      datasets: [{
        label: 'Docs',
        data: top.map(c => c.count),
        backgroundColor: 'rgba(14, 165, 233, 0.75)',
        borderColor: 'rgb(14, 165, 233)',
        borderWidth: 1,
        borderRadius: 6,
        hoverBackgroundColor: 'rgba(14, 165, 233, 0.95)'
      }]
    },
    options: {
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: '#1e293b',
          bodyFont: { family: 'Inter', size: 12 }
        }
      },
      scales: {
        x: {
          grid: { color: 'rgba(255, 255, 255, 0.05)' },
          ticks: { color: '#94a3b8', font: { family: 'Inter', size: 11 } }
        },
        y: {
          grid: { display: false },
          ticks: { color: '#e2e8f0', font: { family: 'Inter', size: 11 } }
        }
      }
    }
  });
}

function renderProdStatusChart(perStatus) {
  const ctx = document.getElementById('chart-prod-status').getContext('2d');
  if (charts.prodStatus) charts.prodStatus.destroy();

  const colors = [
    'rgba(124, 58, 237, 0.8)',
    'rgba(14, 165, 233, 0.8)',
    'rgba(34, 197, 94, 0.8)',
    'rgba(249, 115, 22, 0.8)',
    'rgba(100, 116, 139, 0.8)'
  ];

  charts.prodStatus = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels: perStatus.map(s => s.name),
      datasets: [{
        data: perStatus.map(s => s.count),
        backgroundColor: colors,
        borderColor: '#0f172a',
        borderWidth: 2,
        hoverOffset: 4
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: 'bottom',
          labels: {
            color: '#e2e8f0',
            font: { family: 'Inter', size: 11 },
            boxWidth: 12,
            padding: 12
          }
        },
        tooltip: {
          backgroundColor: '#1e293b',
          bodyFont: { family: 'Inter', size: 12 }
        }
      },
      cutout: '65%'
    }
  });
}

// ================= INTERN MANAGEMENT MODULE =================

let internsCache = [];

function initInterns() {
  const form = document.getElementById('intern-form');
  const cancelBtn = document.getElementById('btn-intern-cancel');

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('intern-edit-id').value;
    const name = document.getElementById('intern-name').value.trim();
    const startDate = document.getElementById('intern-start').value;
    const endDate = document.getElementById('intern-end').value;
    if (!name || !startDate) return;
    try {
      const method = id ? 'PUT' : 'POST';
      const url = id ? `/api/interns/${id}` : '/api/interns';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, startDate, endDate: endDate || null })
      });
      if (!res.ok) { const err = await res.json(); throw new Error(err.error || 'Erro ao salvar.'); }
      resetInternForm();
      await loadInternList();
      showToast(id ? 'Estagi\u00e1rio atualizado!' : 'Estagi\u00e1rio cadastrado!', 'success');
    } catch (err) { showToast(err.message, 'error'); }
  });

  cancelBtn.addEventListener('click', resetInternForm);
}

function resetInternForm() {
  document.getElementById('intern-edit-id').value = '';
  document.getElementById('intern-name').value = '';
  document.getElementById('intern-start').value = '';
  document.getElementById('intern-end').value = '';
  document.getElementById('intern-submit-label').textContent = 'Cadastrar';
  document.getElementById('btn-intern-submit').querySelector('.material-symbols-rounded').textContent = 'person_add';
  document.getElementById('btn-intern-cancel').style.display = 'none';
}

async function loadInternList() {
  try {
    const res = await fetch('/api/interns');
    const data = await res.json();
    internsCache = data.interns || [];
    const list = document.getElementById('intern-list');
    const empty = document.getElementById('intern-empty');
    if (internsCache.length === 0) { list.innerHTML = ''; empty.style.display = 'flex'; return; }
    empty.style.display = 'none';

    list.innerHTML = internsCache.map(intern => {
      const initials = intern.name.split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase();
      const isActive = !intern.endDate;
      const start = formatDateBR(intern.startDate);
      const end = intern.endDate ? formatDateBR(intern.endDate) : 'Presente';
      const vacations = intern.vacations || [];
      const totalVacDays = vacations.reduce((s, v) => s + countDaysFromDates(v.startDate, v.endDate), 0);

      const vacListHtml = vacations.length === 0
        ? `<p class="vacation-empty-text">Nenhum período de férias cadastrado.</p>`
        : vacations.map(v => `
          <div class="vacation-item" data-vac-id="${v.id}">
            <span class="material-symbols-rounded" style="font-size:16px;color:var(--warning)">event_busy</span>
            <div class="vacation-item-info">
              <span class="vacation-item-dates">${formatDateBR(v.startDate)} → ${formatDateBR(v.endDate)}</span>
              ${v.description ? `<span class="vacation-item-desc">${escapeHtml(v.description)}</span>` : ''}
            </div>
            <span class="vacation-item-days">${countDaysFromDates(v.startDate, v.endDate)} dias</span>
            <button class="btn-icon-sm danger btn-del-vac" data-intern-id="${intern.id}" data-vac-id="${v.id}" title="Remover">
              <span class="material-symbols-rounded">delete</span>
            </button>
          </div>`).join('');

      return `<div class="intern-item-wrapper" data-id="${intern.id}">
        <div class="intern-item">
          <div class="intern-item-avatar">${escapeHtml(initials)}</div>
          <div class="intern-item-info">
            <div class="intern-item-name">${escapeHtml(intern.name)}</div>
            <div class="intern-item-period">${start} → ${end}</div>
          </div>
          <span class="intern-item-status ${isActive ? 'active' : 'inactive'}">${isActive ? 'Ativo' : 'Encerrado'}</span>
          <div class="intern-item-actions">
            <button class="btn-icon-sm vacation-toggle-btn" data-intern-id="${intern.id}" title="Gerenciar Férias">
              <span class="material-symbols-rounded">beach_access</span>
              ${vacations.length > 0 ? `<span class="vac-count-dot">${vacations.length}</span>` : ''}
            </button>
            <button class="btn-icon-sm" title="Editar" onclick="editIntern('${intern.id}')">
              <span class="material-symbols-rounded">edit</span>
            </button>
            <button class="btn-icon-sm danger" title="Remover" onclick="deleteIntern('${intern.id}')">
              <span class="material-symbols-rounded">delete</span>
            </button>
          </div>
        </div>
        <div class="intern-vacation-panel" id="vacation-panel-${intern.id}" style="display:none">
          <div class="vacation-panel-header">
            <span class="material-symbols-rounded" style="color:var(--warning)">beach_access</span>
            <strong>Períodos de Férias</strong>
            ${totalVacDays > 0 ? `<span class="vacation-total-chip">${totalVacDays} dias no total</span>` : ''}
          </div>
          <div class="vacation-list" id="vacation-list-${intern.id}">${vacListHtml}</div>
          <form class="vacation-add-form" id="vacation-form-${intern.id}">
            <div class="vacation-form-row">
              <input type="date" class="form-control vac-start" required title="Início das férias" style="flex:1;color-scheme:dark">
              <span style="color:var(--text-muted);font-size:13px">→</span>
              <input type="date" class="form-control vac-end" required title="Fim das férias" style="flex:1;color-scheme:dark">
              <input type="text" class="form-control vac-desc" placeholder="Descrição (opcional)" maxlength="60" style="flex:2">
              <button type="submit" class="btn btn-primary btn-icon btn-sm">
                <span class="material-symbols-rounded">add</span>
                <span>Adicionar</span>
              </button>
            </div>
          </form>
        </div>
      </div>`;
    }).join('');

    // Listeners: toggle painel de férias
    list.querySelectorAll('.vacation-toggle-btn').forEach(btn => {
      btn.addEventListener('click', () => toggleVacationPanel(btn.dataset.internId));
    });

    // Listeners: deletar férias
    list.querySelectorAll('.btn-del-vac').forEach(btn => {
      btn.addEventListener('click', () => deleteVacation(btn.dataset.internId, btn.dataset.vacId));
    });

    // Listeners: form adicionar férias
    list.querySelectorAll('.vacation-add-form').forEach(form => {
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const wrapper = form.closest('[data-id]');
        const internId = wrapper.dataset.id;
        const startDate = form.querySelector('.vac-start').value;
        const endDate = form.querySelector('.vac-end').value;
        const description = form.querySelector('.vac-desc').value.trim();
        await addVacation(internId, startDate, endDate, description);
      });
    });

  } catch (err) { showToast('Erro ao carregar estagiários.', 'error'); }
}


function editIntern(id) {
  const intern = internsCache.find(i => i.id === id);
  if (!intern) return;
  document.getElementById('intern-edit-id').value = intern.id;
  document.getElementById('intern-name').value = intern.name;
  document.getElementById('intern-start').value = intern.startDate;
  document.getElementById('intern-end').value = intern.endDate || '';
  document.getElementById('intern-submit-label').textContent = 'Salvar Altera\u00e7\u00f5es';
  document.getElementById('btn-intern-submit').querySelector('.material-symbols-rounded').textContent = 'save';
  document.getElementById('btn-intern-cancel').style.display = 'inline-flex';
  document.getElementById('intern-name').focus();
}

async function deleteIntern(id) {
  const intern = internsCache.find(i => i.id === id);
  if (!intern) return;
  if (!confirm(`Remover o estagi\u00e1rio "${intern.name}"?`)) return;
  try {
    const res = await fetch(`/api/interns/${id}`, { method: 'DELETE' });
    if (!res.ok) throw new Error('Erro ao remover.');
    await loadInternList();
    showToast('Estagi\u00e1rio removido.', 'success');
  } catch (err) { showToast(err.message, 'error'); }
}

function formatDateBR(dateStr) {
  if (!dateStr) return '';
  const [y, m, d] = dateStr.split('-');
  return `${d}/${m}/${y}`;
}

function escapeHtml(str) {
  return String(str ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
}

// ================= RANKING MODULE =================

// Estado do highlight do ranking
let activeInternHighlight = null;
let lastPerDayData = []; // cache dos dados do gráfico diário para highlight

// Modo de contagem: 'corrected' (padrão) ou 'raw'
let countMode = 'corrected';
let lastRankingData = null; // cache para re-renderizar ao trocar modo

function initCountModeToggle() {
  const btns = document.querySelectorAll('.count-mode-btn');
  btns.forEach(btn => {
    btn.addEventListener('click', () => {
      countMode = btn.dataset.mode;
      btns.forEach(b => b.classList.toggle('active', b.dataset.mode === countMode));
      document.getElementById('count-mode-info-corrected').style.display = countMode === 'corrected' ? 'flex' : 'none';
      document.getElementById('count-mode-info-raw').style.display = countMode === 'raw' ? 'flex' : 'none';
      const thDocs = document.getElementById('ranking-th-docs');
      if (thDocs) thDocs.textContent = countMode === 'corrected' ? 'Processos Atribuídos' : 'PDFs Atribuídos';
      if (lastRankingData) {
        // Re-ordena pelo modo ativo antes de re-renderizar
        const sorted = [...lastRankingData.ranking].sort((a, b) =>
          countMode === 'corrected' ? b.score - a.score : b.scoreRaw - a.scoreRaw
        );
        renderRanking({ ...lastRankingData, ranking: sorted }, null, true);
      }
    });
  });
}

async function fetchRanking() {
  const startDate = document.getElementById('prod-start-date').value;
  const endDate = document.getElementById('prod-end-date').value;
  const internId = document.getElementById('prod-filter-intern').value;
  const query = new URLSearchParams();
  if (startDate) query.append('startDate', startDate);
  if (endDate) query.append('endDate', endDate);
  // Ranking sempre mostra todos os estagiários no período, ignorando filtro por estagiário específico
  try {
    const res = await fetch(`/api/ranking?${query.toString()}`);
    if (!res.ok) throw new Error('Erro ao carregar ranking.');
    const data = await res.json();
    lastRankingData = data;
    // Ordena pelo modo atual
    const sorted = [...data.ranking].sort((a, b) =>
      countMode === 'corrected' ? b.score - a.score : b.scoreRaw - a.scoreRaw
    );
    renderRanking({ ...data, ranking: sorted }, internId);
  } catch (err) { console.error(err); }
}

// Helper: conta dias entre duas datas ISO
function countDaysFromDates(start, end) {
  if (!start || !end) return 0;
  const ms = new Date(end) - new Date(start);
  return Math.max(0, Math.round(ms / 86400000) + 1);
}

function renderRanking(data, highlightInternId, isToggleRerender) {
  const { ranking, totalDocs, totalDocsRaw } = data;
  // Badge: mostra contagem do modo ativo
  const badgeCount = countMode === 'corrected' ? (totalDocs || 0) : (totalDocsRaw || 0);
  const badgeLabel = countMode === 'corrected' ? 'processos no período' : 'PDFs no período';
  document.getElementById('ranking-total-badge').textContent = `${badgeCount.toLocaleString('pt-BR')} ${badgeLabel}`;
  const podiumEl = document.getElementById('ranking-podium');
  const tbodyEl = document.getElementById('ranking-tbody');
  const emptyEl = document.getElementById('ranking-empty');
  const tableContainer = document.getElementById('ranking-table-container');

  if (!ranking || ranking.length === 0) {
    podiumEl.innerHTML = '';
    tbodyEl.innerHTML = '';
    tableContainer.style.display = 'none';
    emptyEl.style.display = 'flex';
    document.getElementById('analytics-comparison').style.display = 'none';
    clearInternHighlight();
    return;
  }

  emptyEl.style.display = 'none';
  tableContainer.style.display = 'block';

  const medals = ['🥇','🥈','🥉'];
  const avatarClasses = ['gold','silver','bronze'];
  const blockClasses = ['b1','b2','b3'];
  const top3 = ranking.slice(0, 3);
  const podiumOrder = top3.length >= 2 ? [top3[1], top3[0], top3[2]].filter(Boolean) : top3;

  podiumEl.innerHTML = podiumOrder.map((intern) => {
    const realIdx = ranking.indexOf(intern);
    const initials = intern.name.split(' ').map(w => w[0]).slice(0,2).join('').toUpperCase();
    const ac = avatarClasses[realIdx] || 'other';
    const bc = blockClasses[realIdx] || '';
    const pos = realIdx + 1;
    return `<div class="podium-place" data-intern-id="${intern.id}" style="cursor:pointer" title="Clique para destacar o período no gráfico">
      <div class="podium-medal">${medals[realIdx] || ''}</div>
      <div class="podium-avatar ${ac}">${escapeHtml(initials)}</div>
      <div class="podium-name">${escapeHtml(intern.name)}</div>
      <div class="podium-score">${(countMode === 'corrected' ? intern.score : intern.scoreRaw).toLocaleString('pt-BR')} ${countMode === 'corrected' ? 'proc.' : 'PDFs'}</div>
      <div class="podium-block ${bc}">${pos}</div>
    </div>`;
  }).join('');

  podiumEl.querySelectorAll('.podium-place').forEach(el => {
    el.addEventListener('click', () => {
      const intern = ranking.find(r => r.id === el.dataset.internId);
      if (intern) toggleInternHighlight(intern, ranking);
    });
  });

  // Usa score do modo ativo para calcular posição e barras
  const getScore = (r) => countMode === 'corrected' ? r.score : r.scoreRaw;
  const getTotalDocs = () => countMode === 'corrected' ? (totalDocs || 0) : (totalDocsRaw || 0);
  const maxScore = getScore(ranking[0]) || 1;
  tbodyEl.innerHTML = ranking.map((intern, idx) => {
    const posClass = idx < 3 ? `p${idx+1}` : '';
    const initials = intern.name.split(' ').map(w => w[0]).slice(0,2).join('').toUpperCase();
    const activeScore = getScore(intern);
    const totalForPct = getTotalDocs();
    const pct = totalForPct > 0 ? ((activeScore / totalForPct) * 100).toFixed(1) : '0.0';
    const barPct = maxScore > 0 ? ((activeScore / maxScore) * 100).toFixed(1) : 0;
    const start = formatDateBR(intern.startDate);
    const end = intern.endDate ? formatDateBR(intern.endDate) : 'Presente';
    const vacBadge = intern.vacationDays > 0
      ? `<span class="vac-badge" title="${intern.vacationDays} dias de férias no período">🌴 ${intern.vacationDays}d</span>` : '';
    // Badge de correção: mostra quantos PDFs foram agrupados (apenas no modo corrigido)
    const rawCount = intern.docsInPeriodRaw || 0;
    const corrCount = intern.docsInPeriod || 0;
    const overCountBadge = (countMode === 'corrected' && rawCount > corrCount)
      ? `<span class="overcounted-badge" title="${rawCount} PDFs brutos → ${corrCount} processos (${rawCount - corrCount} PDFs agrupados)">${rawCount} PDFs → ${corrCount}</span>` : '';
    return `<tr class="ranking-row" data-intern-id="${intern.id}" style="cursor:pointer" title="Clique para destacar no gráfico">
      <td><span class="rank-position ${posClass}">${idx + 1}</span></td>
      <td><div style="display:flex;align-items:center;gap:10px;">
        <div class="intern-item-avatar" style="width:32px;height:32px;font-size:11px;">${escapeHtml(initials)}</div>
        <div><span class="rank-name">${escapeHtml(intern.name)}</span>${vacBadge}${overCountBadge}</div>
      </div></td>
      <td><span class="rank-period">${start} → ${end}</span></td>
      <td><span class="rank-score">${activeScore.toLocaleString('pt-BR')}</span></td>
      <td><span class="rank-pct">${pct}%</span></td>
      <td><div class="rank-bar-container"><div class="rank-bar"><div class="rank-bar-fill" style="width:${barPct}%"></div></div></div></td>
      <td><button class="btn-icon-sm" title="Destacar período no gráfico" onclick="event.stopPropagation()">
        <span class="material-symbols-rounded">stacked_line_chart</span>
      </button></td>
    </tr>`;
  }).join('');

  tbodyEl.querySelectorAll('.ranking-row').forEach(row => {
    row.addEventListener('click', () => {
      const intern = ranking.find(r => r.id === row.dataset.internId);
      if (intern) toggleInternHighlight(intern, ranking);
    });
  });

  document.getElementById('btn-clear-highlight').onclick = () => clearInternHighlight();

  if (highlightInternId) {
    const intern = ranking.find(r => r.id === highlightInternId);
    if (intern) setTimeout(() => highlightInternPeriod(intern, ranking), 150);
  } else {
    clearInternHighlight();
  }

  renderAnalyticsComparison(ranking, totalDocs);
}

// Alterna o highlight do estagiário (toggle)
function toggleInternHighlight(intern, ranking) {
  if (activeInternHighlight && activeInternHighlight.id === intern.id) {
    clearInternHighlight();
  } else {
    highlightInternPeriod(intern, ranking);
  }
}

// Destaca o período do estagiário no gráfico diário e mostra o painel de detalhe
function highlightInternPeriod(intern, ranking) {
  activeInternHighlight = intern;

  // Marca a linha como ativa
  document.querySelectorAll('.ranking-row').forEach(row => {
    row.classList.toggle('ranking-row-active', row.dataset.internId === intern.id);
  });
  document.querySelectorAll('.podium-place').forEach(el => {
    el.classList.toggle('podium-place-active', el.dataset.internId === intern.id);
  });

  // Aplica highlight no gráfico diário
  applyChartHighlight(intern);

  // Exibe painel de detalhes
  const panel = document.getElementById('intern-detail-panel');
  const initials = intern.name.split(' ').map(w => w[0]).slice(0,2).join('').toUpperCase();
  document.getElementById('intern-detail-avatar').textContent = initials;
  document.getElementById('intern-detail-name').textContent = intern.name;

  const startFmt = formatDateBR(intern.startDate);
  const endFmt = intern.endDate ? formatDateBR(intern.endDate) : 'Presente';
  document.getElementById('intern-detail-period-label').textContent = `${startFmt} → ${endFmt}`;
  document.getElementById('intern-detail-docs-period').textContent = (intern.docsInPeriod || 0).toLocaleString('pt-BR');
  document.getElementById('intern-detail-score').textContent = (intern.score || 0).toLocaleString('pt-BR');
  document.getElementById('intern-detail-period-days').textContent = (intern.periodDays || 0).toLocaleString('pt-BR');
  document.getElementById('intern-detail-active-days').textContent = (intern.datesActive ? intern.datesActive.length : 0).toLocaleString('pt-BR');

  panel.style.display = 'block';
  // Pequena animação de entrada
  requestAnimationFrame(() => panel.classList.add('intern-detail-panel-visible'));
}

// Remove o highlight
function clearInternHighlight() {
  activeInternHighlight = null;
  document.querySelectorAll('.ranking-row').forEach(row => row.classList.remove('ranking-row-active'));
  document.querySelectorAll('.podium-place').forEach(el => el.classList.remove('podium-place-active'));

  // Restaura cores originais do gráfico
  if (charts.prodDaily) {
    charts.prodDaily.data.datasets[0].backgroundColor = (ctx) => {
      const v = ctx.parsed.y;
      if (v === 0) return 'rgba(100, 116, 139, 0.2)';
      if (v >= 20) return 'rgba(34, 197, 94, 0.8)';
      if (v >= 10) return 'rgba(14, 165, 233, 0.8)';
      return 'rgba(124, 58, 237, 0.75)';
    };
    charts.prodDaily.update();
  }

  const panel = document.getElementById('intern-detail-panel');
  panel.classList.remove('intern-detail-panel-visible');
  panel.addEventListener('transitionend', () => {
    if (!activeInternHighlight) panel.style.display = 'none';
  }, { once: true });
}

// Aplica as cores de highlight no gráfico prodDaily
function applyChartHighlight(intern) {
  if (!charts.prodDaily || !intern.datesActive) return;

  const activeDatesSet = new Set(intern.datesActive);
  const labels = charts.prodDaily.data.labels; // Labels são dd/mm
  const rawDates = lastPerDayData; // array de objetos { date: 'YYYY-MM-DD', count }

  charts.prodDaily.data.datasets[0].backgroundColor = rawDates.map((d) => {
    const isActive = activeDatesSet.has(d.date);
    if (!isActive) return 'rgba(100, 116, 139, 0.15)'; // esmaecida
    const v = d.count;
    if (v >= 20) return 'rgba(34, 197, 94, 0.9)';
    if (v >= 10) return 'rgba(14, 165, 233, 0.9)';
    return 'rgba(124, 58, 237, 0.9)';
  });

  charts.prodDaily.update();
}

// ================= ANALYTICS COMPARATIVA =================

let chartInternEfficiency = null;

function renderAnalyticsComparison(ranking, totalDocs) {
  const section = document.getElementById('analytics-comparison');
  if (!ranking || ranking.length === 0) { section.style.display = 'none'; return; }
  section.style.display = 'block';

  // ---- Cards de destaque ----
  const withEffective = ranking.filter(r => r.effectiveDays > 0);
  const best = withEffective.length > 0
    ? withEffective.reduce((a, b) => a.avgDocsPerEffectiveDay > b.avgDocsPerEffectiveDay ? a : b)
    : null;
  const mostActive = ranking.reduce((a, b) => a.activityRate > b.activityRate ? a : b);
  const longestTenure = ranking.reduce((a, b) => a.tenure > b.tenure ? a : b);
  const mostVacation = ranking.reduce((a, b) => (a.totalVacationDays||0) > (b.totalVacationDays||0) ? a : b);
  const avgEfficiency = withEffective.length > 0
    ? (withEffective.reduce((s, r) => s + r.avgDocsPerEffectiveDay, 0) / withEffective.length).toFixed(1)
    : '—';

  const highlights = [
    { icon: 'rocket_launch', color: 'var(--success)', label: 'Mais eficiente', value: best ? `${best.avgDocsPerEffectiveDay} docs/dia` : '—', sub: best ? escapeHtml(best.name.split(' ')[0]) : '—' },
    { icon: 'trending_up', color: 'var(--info)', label: 'Média geral', value: `${avgEfficiency} docs/dia efetivo`, sub: `${ranking.length} estagiários` },
    { icon: 'workspace_premium', color: 'var(--warning)', label: 'Maior permanência', value: `${longestTenure.tenure} dias`, sub: escapeHtml(longestTenure.name.split(' ')[0]) },
    { icon: 'self_improvement', color: '#e879f9', label: 'Maior taxa de atividade', value: `${mostActive.activityRate}%`, sub: escapeHtml(mostActive.name.split(' ')[0]) },
    { icon: 'beach_access', color: 'var(--text-muted)', label: 'Mais férias (total)', value: `${mostVacation.totalVacationDays||0} dias`, sub: escapeHtml(mostVacation.name.split(' ')[0]) },
  ];
  document.getElementById('analytics-highlights').innerHTML = highlights.map(h => `
    <div class="analytics-highlight-card">
      <span class="material-symbols-rounded" style="color:${h.color};font-size:26px">${h.icon}</span>
      <div class="analytics-highlight-value">${h.value}</div>
      <div class="analytics-highlight-label">${h.label}</div>
      <div class="analytics-highlight-sub">${h.sub}</div>
    </div>`).join('');

  // ---- Gráfico de barras: docs/dia efetivo (usa avg do modo ativo) ----
  const getAvg = (r) => countMode === 'corrected' ? r.avgDocsPerEffectiveDay : (r.avgRaw || 0);
  const ctx = document.getElementById('chart-intern-efficiency').getContext('2d');
  if (chartInternEfficiency) chartInternEfficiency.destroy();
  const sorted = [...ranking].sort((a, b) => getAvg(b) - getAvg(a));
  const chartLabel = countMode === 'corrected' ? 'Processos/dia efetivo' : 'PDFs/dia efetivo';
  const colorPalette = [
    'rgba(124,58,237,0.8)','rgba(14,165,233,0.8)','rgba(34,197,94,0.8)',
    'rgba(249,115,22,0.8)','rgba(236,72,153,0.8)','rgba(20,184,166,0.8)',
    'rgba(245,158,11,0.8)','rgba(99,102,241,0.8)'
  ];
  chartInternEfficiency = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: sorted.map(r => r.name.split(' ')[0]),
      datasets: [{
        label: chartLabel,
        data: sorted.map(r => getAvg(r)),
        backgroundColor: sorted.map((_, i) => colorPalette[i % colorPalette.length]),
        borderRadius: 6, borderSkipped: false
      }]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: '#1e293b',
          callbacks: { label: item => ` ${item.parsed.y} ${chartLabel.toLowerCase()}` }
        }
      },
      scales: {
        x: { grid: { display: false }, ticks: { color: '#94a3b8', font: { family: 'Inter', size: 11 } } },
        y: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#94a3b8', font: { family: 'Inter', size: 11 } }, beginAtZero: true }
      }
    }
  });

  // ---- Tabela comparativa (usa valores do modo ativo) ----
  const getAvgTable = (r) => countMode === 'corrected' ? r.avgDocsPerEffectiveDay : (r.avgRaw || 0);
  const avgUnit = countMode === 'corrected' ? 'proc/dia' : 'PDFs/dia';
  document.getElementById('analytics-table-body').innerHTML = ranking.map(r => {
    const actClass = r.activityRate >= 50 ? 'text-success' : r.activityRate >= 25 ? 'text-warn' : 'text-muted-c';
    const initials = r.name.split(' ').map(w => w[0]).slice(0,2).join('').toUpperCase();
    const rawCount = r.docsInPeriodRaw || 0;
    const corrCount = r.docsInPeriod || 0;
    const correctionNote = (countMode === 'corrected' && rawCount > corrCount)
      ? `<br><span style="font-size:10px;color:var(--warning)" title="${rawCount} PDFs brutos foram agrupados em ${corrCount} processos">⚠ ${rawCount} PDFs → ${corrCount} proc.</span>` : '';
    return `<tr>
      <td><div style="display:flex;align-items:center;gap:8px">
        <div class="intern-item-avatar" style="width:28px;height:28px;font-size:10px">${escapeHtml(initials)}</div>
        <div><span>${escapeHtml(r.name)}</span>${correctionNote}</div>
      </div></td>
      <td><span class="analytics-badge">${r.tenure} dias</span></td>
      <td><span class="analytics-badge info">${r.effectiveDays} dias</span></td>
      <td><span class="analytics-badge ${r.totalVacationDays > 0 ? 'vacation' : ''}">${r.totalVacationDays||0} dias</span></td>
      <td><strong style="color:var(--text-main)">${getAvgTable(r)}</strong> <span style="font-size:11px;color:var(--text-muted)">${avgUnit}</span></td>
      <td><span class="${actClass}" style="font-weight:600">${r.activityRate}%</span></td>
    </tr>`;
  }).join('');
}

// ================= FÉRIAS DOS ESTAGIÁRIOS =================

function toggleVacationPanel(internId) {
  const panel = document.getElementById(`vacation-panel-${internId}`);
  if (!panel) return;
  const isOpen = panel.style.display !== 'none';
  // Fecha todos
  document.querySelectorAll('[id^="vacation-panel-"]').forEach(p => {
    p.style.display = 'none';
    p.previousElementSibling?.querySelector('.vacation-toggle-btn')?.classList.remove('active');
  });
  if (!isOpen) {
    panel.style.display = 'block';
    panel.previousElementSibling?.querySelector('.vacation-toggle-btn')?.classList.add('active');
  }
}

async function addVacation(internId, startDate, endDate, description) {
  try {
    const res = await fetch(`/api/interns/${internId}/vacations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ startDate, endDate, description })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Erro ao adicionar férias.');
    await loadInternList();
    showToast('Período de férias adicionado.', 'success');
    // Reabre o painel
    const panel = document.getElementById(`vacation-panel-${internId}`);
    if (panel) panel.style.display = 'block';
  } catch (err) { showToast(err.message, 'error'); }
}

async function deleteVacation(internId, vacId) {
  if (!confirm('Remover este período de férias?')) return;
  try {
    const res = await fetch(`/api/interns/${internId}/vacations/${vacId}`, { method: 'DELETE' });
    if (!res.ok) { const d = await res.json(); throw new Error(d.error || 'Erro ao remover férias.'); }
    await loadInternList();
    showToast('Período removido.', 'success');
    const panel = document.getElementById(`vacation-panel-${internId}`);
    if (panel) panel.style.display = 'block';
  } catch (err) { showToast(err.message, 'error'); }
}

// ================= GERENCIAMENTO DE DIRETÓRIOS (config.json) =================


/**
 * Estado local dos diretórios configurados.
 * Carregado via GET /api/config e sincronizado com POST /api/config.
 */
let configDirs = [];

/**
 * Carrega os diretórios configurados e renderiza a lista na UI.
 */
async function loadConfigDirs() {
  const listEl = document.getElementById('config-dirs-list');
  if (!listEl) return;

  listEl.innerHTML = `<div class="config-dirs-loading"><span class="material-symbols-rounded">hourglass_empty</span> Carregando...</div>`;

  try {
    const res = await fetch(`${API_BASE}/api/config`);
    if (!res.ok) throw new Error('Falha ao carregar configuração.');
    const data = await res.json();
    configDirs = data.scanDirectories || [];
    renderConfigDirsList();
  } catch (err) {
    listEl.innerHTML = `<div class="config-dirs-loading" style="color:var(--danger)"><span class="material-symbols-rounded">error</span> Erro ao carregar diretórios.</div>`;
    console.error(err);
  }

  // Inicializa o formulário apenas uma vez
  initConfigDirForm();
}

/**
 * Renderiza a lista de diretórios configurados com botão de excluir.
 */
function renderConfigDirsList() {
  const listEl = document.getElementById('config-dirs-list');
  if (!listEl) return;

  if (configDirs.length === 0) {
    listEl.innerHTML = `<p style="color:var(--text-muted); font-size:13px; margin:8px 0;">Nenhum diretório configurado.</p>`;
    return;
  }

  listEl.innerHTML = configDirs.map((dir, idx) => `
    <div class="folder-path-item" id="dir-item-${idx}">
      <span class="material-symbols-rounded">folder</span>
      <code class="dir-path-text">${escapeHtml(dir)}</code>
      <button
        class="btn btn-icon btn-sm btn-remove-dir"
        data-idx="${idx}"
        title="Remover diretório"
        aria-label="Remover ${escapeHtml(dir)}"
      >
        <span class="material-symbols-rounded">delete</span>
      </button>
    </div>
  `).join('');

  // Adiciona listeners para os botões de remoção
  listEl.querySelectorAll('.btn-remove-dir').forEach(btn => {
    btn.addEventListener('click', async () => {
      const idx = parseInt(btn.dataset.idx);
      const removed = configDirs[idx];

      if (configDirs.length <= 1) {
        showToast('Deve haver pelo menos um diretório configurado.', 'warning');
        return;
      }

      configDirs = configDirs.filter((_, i) => i !== idx);
      await saveConfigDirs(`Diretório "${removed}" removido.`);
    });
  });
}

/**
 * Inicializa o formulário de adição de novo diretório.
 * Usa uma flag para evitar adicionar múltiplos listeners.
 */
let _configDirFormInited = false;
function initConfigDirForm() {
  if (_configDirFormInited) return;
  const form = document.getElementById('config-dir-form');
  if (!form) return;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = document.getElementById('config-dir-input');
    const rawPath = input.value.trim();

    if (!rawPath) {
      showToast('Informe um caminho de diretório.', 'warning');
      return;
    }

    // Evita duplicatas (case-insensitive)
    if (configDirs.some(d => d.toLowerCase() === rawPath.toLowerCase())) {
      showToast('Este diretório já está na lista.', 'warning');
      return;
    }

    configDirs = [...configDirs, rawPath];
    input.value = '';
    await saveConfigDirs(`Diretório "${rawPath}" adicionado.`);
  });

  _configDirFormInited = true;
}

/**
 * Envia os diretórios atuais para o backend e atualiza a UI.
 * @param {string} successMsg Mensagem de toast em caso de sucesso.
 */
async function saveConfigDirs(successMsg) {
  try {
    const res = await fetch(`${API_BASE}/api/config`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ scanDirectories: configDirs })
    });

    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Falha ao salvar configuração.');

    configDirs = data.scanDirectories; // Usa a lista sanitizada pelo backend
    renderConfigDirsList();
    showToast(successMsg, 'success');
  } catch (err) {
    // Reverte o estado local em caso de erro
    await loadConfigDirs();
    showToast(err.message, 'error');
  }
}
