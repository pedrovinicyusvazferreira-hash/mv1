/**
 * app.js — Lógica do Dashboard (index.html)
 */

(function () {
  'use strict';

  DB.initDB();
  Utils.renderSidebar('dashboard');

  var elDataAtual = document.getElementById('data-atual');
  var elKpiTotal = document.getElementById('kpi-total-produtos');
  var elKpiEstoque = document.getElementById('kpi-estoque-total');
  var elKpiValor = document.getElementById('kpi-valor-estoque');
  var elKpiBaixo = document.getElementById('kpi-estoque-baixo');
  var elKpiSem = document.getElementById('kpi-sem-estoque');
  var elKpiFat = document.getElementById('kpi-faturamento');
  var elKpiVendido = document.getElementById('kpi-vendido');
  var tbProdutos = document.getElementById('tb-ultimos-produtos');
  var tbMovs = document.getElementById('tb-movimentacoes');
  var tbBaixo = document.getElementById('tb-estoque-baixo');
  var btnExportar = document.getElementById('btn-exportar');
  var btnRestaurar = document.getElementById('btn-restaurar');
  var inputBackup = document.getElementById('input-backup');
  var overlay = document.getElementById('sidebar-overlay');
  var sidebar = document.getElementById('sidebar');

  if (overlay && sidebar) {
    overlay.addEventListener('click', function () {
      sidebar.classList.remove('sidebar--open');
      overlay.classList.remove('sidebar-overlay--visible');
    });

    document.getElementById('sidebar-toggle').addEventListener('click', function () {
      overlay.classList.toggle('sidebar-overlay--visible');
    });
  }

  function renderDataAtual() {
    var hoje = new Date();
    var dias = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
    elDataAtual.textContent =
      dias[hoje.getDay()] + ', ' + Utils.formatDate(hoje);
  }

  function renderKPIs() {
    var ind = DB.getIndicadores();
    elKpiTotal.textContent = ind.totalProdutos;
    elKpiEstoque.textContent = ind.estoqueTotal.toLocaleString('pt-BR');
    elKpiValor.textContent = Utils.formatCurrency(ind.valorEstoque);
    elKpiBaixo.textContent = ind.estoqueBaixo;
    elKpiSem.textContent = ind.semEstoque;
    elKpiFat.textContent = Utils.formatCurrency(ind.faturamentoDia);
    elKpiVendido.textContent = ind.qtdVendidaDia.toLocaleString('pt-BR');
  }

  function renderUltimosProdutos() {
    var produtos = DB.getProdutos()
      .slice()
      .sort(function (a, b) {
        return new Date(b.criadoEm || 0) - new Date(a.criadoEm || 0);
      })
      .slice(0, 8);

    if (produtos.length === 0) {
      tbProdutos.innerHTML =
        '<tr><td colspan="4" class="table__empty">Nenhum produto cadastrado</td></tr>';
      return;
    }

    var html = '';
    for (var i = 0; i < produtos.length; i++) {
      var p = produtos[i];
      html +=
        '<tr>' +
        '<td>' + Utils.escapeHtml(p.nome) + '</td>' +
        '<td>' + Utils.escapeHtml(p.categoria || '—') + '</td>' +
        '<td>' + Utils.formatCurrency(p.precoVenda) + '</td>' +
        '<td>' + Utils.estoqueBadge(p.estoque) + '</td>' +
        '</tr>';
    }
    tbProdutos.innerHTML = html;
  }

  function renderMovimentacoes() {
    var movs = DB.getMovimentacoes().slice(0, 10);

    if (movs.length === 0) {
      tbMovs.innerHTML =
        '<tr><td colspan="5" class="table__empty">Nenhuma movimentação</td></tr>';
      return;
    }

    var html = '';
    for (var i = 0; i < movs.length; i++) {
      var m = movs[i];
      html +=
        '<tr>' +
        '<td>' + Utils.escapeHtml(m.produtoNome) + '</td>' +
        '<td><span class="badge badge--info">' +
        Utils.escapeHtml(Utils.tipoMovimentacaoLabel(m.tipo)) +
        '</span></td>' +
        '<td>' + m.quantidade + '</td>' +
        '<td>' + Utils.formatDate(m.data) + '</td>' +
        '<td>' + Utils.formatTime(m.data) + '</td>' +
        '</tr>';
    }
    tbMovs.innerHTML = html;
  }

  function renderEstoqueBaixo() {
    var produtos = DB.getProdutos().filter(function (p) {
      return DB.isEstoqueBaixo(p);
    });

    if (produtos.length === 0) {
      tbBaixo.innerHTML =
        '<tr><td colspan="3" class="table__empty">Nenhum produto com estoque baixo</td></tr>';
      return;
    }

    var html = '';
    for (var i = 0; i < produtos.length; i++) {
      var p = produtos[i];
      html +=
        '<tr>' +
        '<td>' + Utils.escapeHtml(p.nome) + '</td>' +
        '<td>' + Utils.escapeHtml(p.categoria || '—') + '</td>' +
        '<td>' + Utils.estoqueBadge(p.estoque) + '</td>' +
        '</tr>';
    }
    tbBaixo.innerHTML = html;
  }

  function renderCharts() {
    var catData = DB.getProdutosPorCategoria();
    Utils.drawDonutChart(
      document.getElementById('chart-categorias'),
      catData.labels,
      catData.valores
    );

    var vendasData = DB.getVendasPorDia(7);
    Utils.drawLineChart(
      document.getElementById('chart-vendas'),
      vendasData.labels,
      [
        {
          label: 'Faturamento',
          valores: vendasData.faturamento,
          color: '#2563eb'
        }
      ],
      { legend: true }
    );

    var estData = DB.getEstoquePorCategoria();
    Utils.drawBarChart(
      document.getElementById('chart-estoque'),
      estData.labels,
      estData.valores
    );

    Utils.drawLineChart(
      document.getElementById('chart-quantidade'),
      vendasData.labels,
      [
        {
          label: 'Itens vendidos',
          valores: vendasData.quantidade,
          color: '#0891b2'
        }
      ],
      { legend: true }
    );
  }

  function handleExportar() {
    var backup = DB.exportBackup();
    var nome =
      'trafegomv-backup-' +
      new Date().toISOString().slice(0, 10) +
      '.json';
    Utils.downloadJSON(backup, nome);
    Utils.showToast('Backup exportado com sucesso!', 'success');
  }

  function handleRestaurar() {
    inputBackup.click();
  }

  inputBackup.addEventListener('change', function (e) {
    var file = e.target.files[0];
    if (!file) return;

    Utils.readJSONFile(file)
      .then(function (data) {
        if (
          !Utils.confirmAction(
            'Isso substituirá todos os dados atuais. Deseja continuar?'
          )
        ) {
          inputBackup.value = '';
          return;
        }

        var result = DB.importBackup(data);
        if (result.ok) {
          Utils.showToast('Backup restaurado com sucesso!', 'success');
          refreshDashboard();
        } else {
          Utils.showToast(result.erro || 'Erro ao restaurar.', 'error');
        }
        inputBackup.value = '';
      })
      .catch(function () {
        Utils.showToast('Arquivo inválido.', 'error');
        inputBackup.value = '';
      });
  });

  btnExportar.addEventListener('click', handleExportar);
  btnRestaurar.addEventListener('click', handleRestaurar);

  function refreshDashboard() {
    renderKPIs();
    renderUltimosProdutos();
    renderMovimentacoes();
    renderEstoqueBaixo();
    renderCharts();
  }

  var resizeTimer;
  window.addEventListener('resize', function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(renderCharts, 200);
  });

  window.addEventListener('trafegomv:updated', refreshDashboard);

  renderDataAtual();
  refreshDashboard();
})();
