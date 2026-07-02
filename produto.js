/**
 * produto.js — Cadastro e edição de produto (produto.html)
 */

(function () {
  'use strict';

  DB.initDB();
  Utils.renderSidebar('cadastro');

  var form = document.getElementById('form-produto');
  var elCodigo = document.getElementById('codigo');
  var elNome = document.getElementById('nome');
  var elCategoria = document.getElementById('categoria');
  var elPrecoVenda = document.getElementById('precoVenda');
  var elEstoque = document.getElementById('estoque');
  var btnExcluir = document.getElementById('btn-excluir');
  var pageTitle = document.getElementById('page-title');
  var datalistCat = document.getElementById('lista-categorias');
  var overlay = document.getElementById('sidebar-overlay');
  var sidebar = document.getElementById('sidebar');

  var editId = Utils.getQueryParam('id');
  var produtoOriginal = null;

  if (overlay && sidebar) {
    overlay.addEventListener('click', function () {
      sidebar.classList.remove('sidebar--open');
      overlay.classList.remove('sidebar-overlay--visible');
    });
    document.getElementById('sidebar-toggle').addEventListener('click', function () {
      overlay.classList.toggle('sidebar-overlay--visible');
    });
  }

  function popularDatalistCategorias() {
    var produtos = DB.getProdutos();
    var cats = {};
    for (var i = 0; i < produtos.length; i++) {
      if (produtos[i].categoria) cats[produtos[i].categoria] = true;
    }
    var keys = Object.keys(cats).sort();
    datalistCat.innerHTML = '';
    for (var j = 0; j < keys.length; j++) {
      var opt = document.createElement('option');
      opt.value = keys[j];
      datalistCat.appendChild(opt);
    }
  }

  function carregarProduto() {
    if (!editId) return;

    var produto = DB.getProdutoById(editId);
    if (!produto) {
      Utils.showToast('Produto não encontrado.', 'error');
      return;
    }

    produtoOriginal = JSON.parse(JSON.stringify(produto));

    pageTitle.textContent = 'Editar Produto';
    document.title = 'Editar Produto — TrafegoMV';
    elCodigo.value = produto.codigo;
    elNome.value = produto.nome;
    elCategoria.value = produto.categoria || '';
    elPrecoVenda.value = produto.precoVenda;
    elEstoque.value = produto.estoque;
    btnExcluir.classList.remove('hidden');
  }

  function validar() {
    if (!elCodigo.value.trim()) {
      Utils.showToast('Informe o código do produto.', 'warning');
      elCodigo.focus();
      return false;
    }
    if (!elNome.value.trim()) {
      Utils.showToast('Informe o nome do produto.', 'warning');
      elNome.focus();
      return false;
    }
    if (!elCategoria.value.trim()) {
      Utils.showToast('Informe a categoria.', 'warning');
      elCategoria.focus();
      return false;
    }

    var venda = parseFloat(elPrecoVenda.value);
    var estoque = parseInt(elEstoque.value, 10);

    if (isNaN(venda) || venda < 0) {
      Utils.showToast('Preço de venda inválido.', 'warning');
      return false;
    }
    if (isNaN(estoque) || estoque < 0) {
      Utils.showToast('Estoque inválido.', 'warning');
      return false;
    }

    var codigoExistente = DB.getProdutoByCodigo(elCodigo.value.trim());
    if (codigoExistente && (!editId || codigoExistente.id !== Number(editId))) {
      Utils.showToast('Já existe produto com este código.', 'error');
      return false;
    }

    return true;
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (!validar()) return;

    var produto = {
      codigo: elCodigo.value.trim(),
      nome: elNome.value.trim(),
      categoria: elCategoria.value.trim(),
      precoVenda: parseFloat(elPrecoVenda.value),
      estoque: parseInt(elEstoque.value, 10)
    };

    if (editId) {
      produto.id = Number(editId);
      produto.criadoEm = produtoOriginal ? produtoOriginal.criadoEm : undefined;

      if (produtoOriginal) {
        var diffEstoque = produto.estoque - produtoOriginal.estoque;
        if (diffEstoque !== 0) {
          DB.addMovimentacao({
            produtoId: produto.id,
            produtoNome: produto.nome,
            tipo: 'ajuste',
            quantidade: Math.abs(diffEstoque),
            observacao: 'Ajuste manual de estoque'
          });
        }
      }
    }

    var result = DB.saveProduto(produto);
    if (result.ok) {
      Utils.showToast(
        editId ? 'Produto atualizado!' : 'Produto cadastrado!',
        'success'
      );
      setTimeout(function () {
        window.location.href = 'produtos.html';
      }, 600);
    } else {
      Utils.showToast(result.erro || 'Erro ao salvar.', 'error');
    }
  });

  btnExcluir.addEventListener('click', function () {
    if (
      !Utils.confirmAction(
        'Tem certeza que deseja excluir este produto? Esta ação não pode ser desfeita.'
      )
    ) {
      return;
    }

    DB.deleteProduto(editId);
    Utils.showToast('Produto excluído.', 'success');
    setTimeout(function () {
      window.location.href = 'produtos.html';
    }, 600);
  });

  window.addEventListener('trafegomv:updated', function () {
    popularDatalistCategorias();
    if (editId) carregarProduto();
  });

  popularDatalistCategorias();
  carregarProduto();
})();
