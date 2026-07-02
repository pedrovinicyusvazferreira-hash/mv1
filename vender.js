/**
 * vender.js — Registro de vendas (vender.html)
 */

(function () {
  'use strict';

  DB.initDB();
  Utils.renderSidebar('vender');

  var elBusca = document.getElementById('busca-produto');
  var elSugestoes = document.getElementById('lista-sugestoes');
  var elCarrinho = document.getElementById('carrinho-itens');
  var elDesconto = document.getElementById('desconto');
  var elSubtotal = document.getElementById('total-subtotal');
  var elTotalDesconto = document.getElementById('total-desconto');
  var elTotalFinal = document.getElementById('total-final');
  var btnLimpar = document.getElementById('btn-limpar');
  var btnFinalizar = document.getElementById('btn-finalizar');
  var overlay = document.getElementById('sidebar-overlay');
  var sidebar = document.getElementById('sidebar');

  /** Carrinho: { produtoId: { produto, quantidade } } */
  var carrinho = {};

  if (overlay && sidebar) {
    overlay.addEventListener('click', function () {
      sidebar.classList.remove('sidebar--open');
      overlay.classList.remove('sidebar-overlay--visible');
    });
    document.getElementById('sidebar-toggle').addEventListener('click', function () {
      overlay.classList.toggle('sidebar-overlay--visible');
    });
  }

  /**
   * Adiciona produto ao carrinho (ou incrementa quantidade).
   */
  function adicionarAoCarrinho(produto, qtd) {
    qtd = qtd || 1;
    if (produto.estoque <= 0) {
      Utils.showToast('Produto sem estoque.', 'warning');
      return;
    }

    var id = produto.id;
    var atual = carrinho[id] ? carrinho[id].quantidade : 0;
    if (atual + qtd > produto.estoque) {
      Utils.showToast('Quantidade maior que o estoque disponível.', 'warning');
      return;
    }

    carrinho[id] = {
      produto: produto,
      quantidade: atual + qtd
    };

    renderCarrinho();
    elBusca.value = '';
    elSugestoes.innerHTML = '';
    elBusca.focus();
  }

  /**
   * Altera quantidade de item no carrinho.
   */
  function alterarQuantidade(produtoId, delta) {
    var item = carrinho[produtoId];
    if (!item) return;

    var novaQtd = item.quantidade + delta;
    if (novaQtd <= 0) {
      delete carrinho[produtoId];
    } else if (novaQtd > item.produto.estoque) {
      Utils.showToast('Estoque insuficiente.', 'warning');
      return;
    } else {
      item.quantidade = novaQtd;
    }

    renderCarrinho();
  }

  /**
   * Calcula totais do carrinho.
   */
  function calcularTotais() {
    var subtotal = 0;
    for (var key in carrinho) {
      if (Object.prototype.hasOwnProperty.call(carrinho, key)) {
        var item = carrinho[key];
        subtotal += item.produto.precoVenda * item.quantidade;
      }
    }

    var desconto = parseFloat(elDesconto.value) || 0;
    if (desconto < 0) desconto = 0;
    if (desconto > subtotal) desconto = subtotal;

    return {
      subtotal: subtotal,
      desconto: desconto,
      total: subtotal - desconto
    };
  }

  /**
   * Renderiza itens do carrinho e totais.
   */
  function renderCarrinho() {
    var keys = Object.keys(carrinho);

    if (keys.length === 0) {
      elCarrinho.innerHTML = '<p class="text-muted">Nenhum item no carrinho</p>';
    } else {
      var html = '';
      for (var i = 0; i < keys.length; i++) {
        var item = carrinho[keys[i]];
        var p = item.produto;
        var sub = p.precoVenda * item.quantidade;

        html +=
          '<div class="carrinho-item">' +
          '<div class="carrinho-item__info">' +
          '<div class="carrinho-item__nome">' + Utils.escapeHtml(p.nome) + '</div>' +
          '<div class="carrinho-item__preco">' +
          Utils.formatCurrency(p.precoVenda) + ' &times; ' + item.quantidade +
          ' = ' + Utils.formatCurrency(sub) +
          '</div></div>' +
          '<div class="qty-control">' +
          '<button type="button" class="qty-btn" data-action="minus" data-id="' + p.id + '">−</button>' +
          '<span class="qty-value">' + item.quantidade + '</span>' +
          '<button type="button" class="qty-btn" data-action="plus" data-id="' + p.id + '">+</button>' +
          '</div></div>';
      }
      elCarrinho.innerHTML = html;

      elCarrinho.querySelectorAll('.qty-btn').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var id = Number(btn.getAttribute('data-id'));
          var action = btn.getAttribute('data-action');
          alterarQuantidade(id, action === 'plus' ? 1 : -1);
        });
      });
    }

    var totais = calcularTotais();
    elSubtotal.textContent = Utils.formatCurrency(totais.subtotal);
    elTotalDesconto.textContent = Utils.formatCurrency(totais.desconto);
    elTotalFinal.textContent = Utils.formatCurrency(totais.total);
  }

  /**
   * Busca produtos para sugestões.
   */
  function buscarProdutos(termo) {
    termo = termo.trim().toLowerCase();
    if (termo.length < 1) {
      elSugestoes.innerHTML = '';
      return;
    }

    var produtos = DB.getProdutos().filter(function (p) {
      if (p.estoque <= 0) return false;
      return (
        (p.nome && p.nome.toLowerCase().indexOf(termo) !== -1) ||
        (p.codigo && String(p.codigo).toLowerCase().indexOf(termo) !== -1)
      );
    }).slice(0, 8);

    if (produtos.length === 0) {
      elSugestoes.innerHTML = '<p class="text-muted">Nenhum produto encontrado</p>';
      return;
    }

    var html = '';
    for (var i = 0; i < produtos.length; i++) {
      var p = produtos[i];
      html +=
        '<div class="produto-sugestao" data-id="' + p.id + '">' +
        '<div class="produto-sugestao__nome">' + Utils.escapeHtml(p.nome) + '</div>' +
        '<div class="produto-sugestao__meta">' +
        'Cód: ' + Utils.escapeHtml(p.codigo) + ' &middot; ' +
        Utils.formatCurrency(p.precoVenda) + ' &middot; Est: ' + p.estoque +
        '</div></div>';
    }
    elSugestoes.innerHTML = html;

    elSugestoes.querySelectorAll('.produto-sugestao').forEach(function (el) {
      el.addEventListener('click', function () {
        var id = Number(el.getAttribute('data-id'));
        var produto = DB.getProdutoById(id);
        if (produto) adicionarAoCarrinho(produto);
      });
    });
  }

  var buscaDebounced = Utils.debounce(function () {
    buscarProdutos(elBusca.value);
  }, 200);

  elBusca.addEventListener('input', buscaDebounced);

  elBusca.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') {
      e.preventDefault();
      var first = elSugestoes.querySelector('.produto-sugestao');
      if (first) first.click();
    }
  });

  elDesconto.addEventListener('input', renderCarrinho);

  btnLimpar.addEventListener('click', function () {
    if (Object.keys(carrinho).length === 0) return;
    if (Utils.confirmAction('Limpar todo o carrinho?')) {
      carrinho = {};
      elDesconto.value = 0;
      renderCarrinho();
    }
  });

  /**
   * Finaliza venda e registra no banco local.
   */
  btnFinalizar.addEventListener('click', function () {
    var keys = Object.keys(carrinho);
    if (keys.length === 0) {
      Utils.showToast('Adicione produtos ao carrinho.', 'warning');
      return;
    }

    var itens = [];
    for (var i = 0; i < keys.length; i++) {
      var item = carrinho[keys[i]];
      itens.push({
        produtoId: item.produto.id,
        quantidade: item.quantidade
      });
    }

    var result = DB.registrarVenda({
      itens: itens,
      desconto: parseFloat(elDesconto.value) || 0
    });

    if (result.ok) {
      Utils.showToast(
        'Venda #' + result.venda.id + ' registrada! Total: ' +
        Utils.formatCurrency(result.venda.total),
        'success'
      );
      carrinho = {};
      elDesconto.value = 0;
      renderCarrinho();
    } else {
      Utils.showToast(result.erro || 'Erro ao registrar venda.', 'error');
    }
  });

  /**
   * Adiciona produto via URL (?add=ID) vindo da listagem.
   */
  function initFromQuery() {
    var addId = Utils.getQueryParam('add');
    if (addId) {
      var produto = DB.getProdutoById(addId);
      if (produto) {
        adicionarAoCarrinho(produto);
      }
    }
  }

  renderCarrinho();
  initFromQuery();

  window.addEventListener('trafegomv:updated', function () {
    var keys = Object.keys(carrinho);
    for (var i = 0; i < keys.length; i++) {
      var id = Number(keys[i]);
      var atualizado = DB.getProdutoById(id);
      if (atualizado) {
        carrinho[id].produto = atualizado;
        if (carrinho[id].quantidade > atualizado.estoque) {
          carrinho[id].quantidade = atualizado.estoque;
          if (carrinho[id].quantidade <= 0) delete carrinho[id];
        }
      } else {
        delete carrinho[id];
      }
    }
    renderCarrinho();
  });
})();
