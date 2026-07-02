/**
 * resumo.js — Resumo diário de vendas (resumo.html)
 */

(function () {
  'use strict';

  DB.initDB();
  Utils.renderSidebar('resumo');

  var elFiltroData = document.getElementById('filtro-data');
  var elResumoData = document.getElementById('resumo-data');
  var elFat = document.getElementById('resumo-faturamento');
  var elQtdVendas = document.getElementById('resumo-qtd-vendas');
  var elItens = document.getElementById('resumo-itens');
  var elTicket = document.getElementById('resumo-ticket');
  var elDescontos = document.getElementById('resumo-descontos');
  var tbVendas = document.getElementById('tb-vendas');
  var tbTop = document.getElementById('tb-top-produtos');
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

  function toInputDate(d) {
    return (
      d.getFullYear() +
      '-' +
      String(d.getMonth() + 1).padStart(2, '0') +
      '-' +
      String(d.getDate()).padStart(2, '0')
    );
  }

  function getVendasDoDia(dataStr) {
    var partes = dataStr.split('-');
    var alvo = new Date(partes[0], partes[1] - 1, partes[2]);

    return DB.getVendas().filter(function (v) {
      return Utils.isSameDay(v.data, alvo);
    });
  }

  function renderResumo() {
    var dataStr = elFiltroData.value;
    var partes = dataStr.split('-');
    var dataObj = new Date(partes[0], partes[1] - 1, partes[2]);

    elResumoData.textContent = Utils.formatDate(dataObj);

    var vendas = getVendasDoDia(dataStr);

    var faturamento = 0;
    var itens = 0;
    var descontos = 0;

    for (var i = 0; i < vendas.length; i++) {
      faturamento += vendas[i].total;
      itens += vendas[i].quantidadeItens;
      descontos += vendas[i].desconto;
    }

    var ticket = vendas.length > 0 ? faturamento / vendas.length : 0;

    elFat.textContent = Utils.formatCurrency(faturamento);
    elQtdVendas.textContent = vendas.length;
    elItens.textContent = itens;
    elTicket.textContent = Utils.formatCurrency(ticket);
    elDescontos.textContent = Utils.formatCurrency(descontos);

    renderTabelaVendas(vendas);
    renderTopProdutos(vendas);
  }

  function renderTabelaVendas(vendas) {
    if (vendas.length === 0) {
      tbVendas.innerHTML =
        '<tr><td colspan="6" class="table__empty">Nenhuma venda neste dia</td></tr>';
      return;
    }

    var html = '';
    for (var i = 0; i < vendas.length; i++) {
      var v = vendas[i];
      html +=
        '<tr>' +
        '<td>#' + v.id + '</td>' +
        '<td>' + Utils.formatTime(v.data) + '</td>' +
        '<td>' + v.quantidadeItens + '</td>' +
        '<td>' + Utils.formatCurrency(v.subtotal) + '</td>' +
        '<td>' + Utils.formatCurrency(v.desconto) + '</td>' +
        '<td><strong>' + Utils.formatCurrency(v.total) + '</strong></td>' +
        '</tr>';
    }
    tbVendas.innerHTML = html;
  }

  function renderTopProdutos(vendas) {
    var mapa = {};

    for (var i = 0; i < vendas.length; i++) {
      var itens = vendas[i].itens;
      for (var j = 0; j < itens.length; j++) {
        var item = itens[j];
        if (!mapa[item.produtoId]) {
          mapa[item.produtoId] = {
            nome: item.produtoNome,
            qtd: 0,
            fat: 0
          };
        }
        mapa[item.produtoId].qtd += item.quantidade;
        mapa[item.produtoId].fat += item.subtotal;
      }
    }

    var lista = [];
    for (var key in mapa) {
      if (Object.prototype.hasOwnProperty.call(mapa, key)) {
        lista.push(mapa[key]);
      }
    }

    lista.sort(function (a, b) {
      return b.qtd - a.qtd;
    });

    if (lista.length === 0) {
      tbTop.innerHTML =
        '<tr><td colspan="3" class="table__empty">Nenhum produto vendido</td></tr>';
      return;
    }

    var html = '';
    for (var k = 0; k < lista.length; k++) {
      var p = lista[k];
      html +=
        '<tr>' +
        '<td>' + Utils.escapeHtml(p.nome) + '</td>' +
        '<td>' + p.qtd + '</td>' +
        '<td>' + Utils.formatCurrency(p.fat) + '</td>' +
        '</tr>';
    }
    tbTop.innerHTML = html;
  }

  elFiltroData.value = toInputDate(new Date());
  elFiltroData.addEventListener('change', renderResumo);
  window.addEventListener('trafegomv:updated', renderResumo);

  renderResumo();
})();
