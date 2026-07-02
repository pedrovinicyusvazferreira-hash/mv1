/**
 * produtos.js — Listagem e filtros de produtos (produtos.html)
 */

(function () {
  'use strict';

  DB.initDB();
  Utils.renderSidebar('produtos');

  var elBusca = document.getElementById('busca');
  var elFiltroCat = document.getElementById('filtro-categoria');
  var elFiltroEst = document.getElementById('filtro-estoque');
  var tbProdutos = document.getElementById('tb-produtos');
  var elTotal = document.getElementById('total-listados');
  var btnExcluirTodos = document.getElementById('btn-excluir-todos');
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

  function popularCategorias() {
    var produtos = DB.getProdutos();
    var cats = {};
    for (var i = 0; i < produtos.length; i++) {
      var c = produtos[i] && produtos[i].categoria;
      if (c) cats[c] = true;
    }
    var keys = Object.keys(cats).sort();
    var current = elFiltroCat.value;
    while (elFiltroCat.options.length > 1) {
      elFiltroCat.remove(1);
    }
    for (var j = 0; j < keys.length; j++) {
      var opt = document.createElement('option');
      opt.value = keys[j];
      opt.textContent = keys[j];
      elFiltroCat.appendChild(opt);
    }
    elFiltroCat.value = current;
  }

  function filtrarProdutos() {
    var termo = elBusca.value.trim().toLowerCase();
    var cat = elFiltroCat.value;
    var est = elFiltroEst.value;
    var produtos = DB.getProdutos();

    return produtos.filter(function (p) {
      if (!p || p.id == null) return false;
      if (cat && p.categoria !== cat) return false;
      if (est === 'baixo' && !DB.isEstoqueBaixo(p)) return false;
      if (est === 'zerado' && !DB.isSemEstoque(p)) return false;
      if (est === 'ok' && (DB.isSemEstoque(p) || DB.isEstoqueBaixo(p))) return false;

      if (termo) {
        var match =
          (p.nome && p.nome.toLowerCase().indexOf(termo) !== -1) ||
          (p.codigo && String(p.codigo).toLowerCase().indexOf(termo) !== -1) ||
          (p.categoria && p.categoria.toLowerCase().indexOf(termo) !== -1);
        if (!match) return false;
      }

      return true;
    });
  }

  function renderTabela() {
    var produtos = filtrarProdutos().sort(function (a, b) {
      return (a.nome || '').localeCompare(b.nome || '', 'pt-BR');
    });

    elTotal.textContent = produtos.length + ' produto' + (produtos.length !== 1 ? 's' : '');

    if (produtos.length === 0) {
      tbProdutos.innerHTML =
        '<tr><td colspan="6" class="table__empty">Nenhum produto encontrado</td></tr>';
      return;
    }

    var html = '';
    for (var i = 0; i < produtos.length; i++) {
      var p = produtos[i];
      html +=
        '<tr>' +
        '<td>' + Utils.escapeHtml(p.codigo) + '</td>' +
        '<td><strong>' + Utils.escapeHtml(p.nome) + '</strong></td>' +
        '<td>' + Utils.escapeHtml(p.categoria || '—') + '</td>' +
        '<td>' + Utils.formatCurrency(p.precoVenda) + '</td>' +
        '<td>' + Utils.estoqueBadge(p.estoque) + '</td>' +
        '<td>' +
        '<a href="produto.html?id=' + p.id + '" class="btn btn--sm btn--outline">Editar</a> ' +
        '<a href="vender.html?add=' + p.id + '" class="btn btn--sm btn--success">Vender</a> ' +
        '<button type="button" class="btn btn--sm btn--danger" data-action="excluir" data-id="' +
        p.id +
        '">Excluir</button>' +
        '</td>' +
        '</tr>';
    }
    tbProdutos.innerHTML = html;
  }

  function refresh() {
    popularCategorias();
    renderTabela();
  }

  var buscaDebounced = Utils.debounce(renderTabela, 250);

  function excluirProduto(id) {
    var produto = DB.getProdutoById(id);
    if (!produto) {
      Utils.showToast('Produto não encontrado.', 'error');
      return;
    }

    if (
      !Utils.confirmAction(
        'Tem certeza que deseja excluir "' +
          produto.nome +
          '"? Esta ação não pode ser desfeita.'
      )
    ) {
      return;
    }

    DB.deleteProduto(id);
    Utils.showToast('Produto excluído.', 'success');
    refresh();
  }

  function excluirTodosProdutos() {
    var produtos = DB.getProdutos();
    var total = Array.isArray(produtos) ? produtos.length : 0;

    if (total === 0) {
      Utils.showToast('Não há produtos para excluir.', 'warning');
      return;
    }

    if (
      !Utils.confirmAction(
        'Tem certeza que deseja excluir TODOS os ' +
          total +
          ' produto(s)?\n\nIsso inclui registros inválidos ou corrompidos. Esta ação não pode ser desfeita.'
      )
    ) {
      return;
    }

    var result = DB.deleteAllProdutos();
    Utils.showToast(result.removidos + ' produto(s) excluído(s).', 'success');
    refresh();
  }

  btnExcluirTodos.addEventListener('click', excluirTodosProdutos);

  tbProdutos.addEventListener('click', function (e) {
    var btn = e.target.closest('[data-action="excluir"]');
    if (!btn) return;
    excluirProduto(Number(btn.dataset.id));
  });

  elBusca.addEventListener('input', buscaDebounced);
  elFiltroCat.addEventListener('change', renderTabela);
  elFiltroEst.addEventListener('change', renderTabela);

  window.addEventListener('trafegomv:updated', refresh);

  refresh();
})();
