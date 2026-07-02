/**
 * utils.js — Funções utilitárias compartilhadas do TrafegoMV
 */

(function (global) {
  'use strict';

  /**
   * Formata número como moeda brasileira (BRL).
   * @param {number} valor
   * @returns {string}
   */
  function formatCurrency(valor) {
    var num = Number(valor) || 0;
    return num.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  }

  /**
   * Formata data ISO para dd/mm/aaaa.
   * @param {string|Date} data
   * @returns {string}
   */
  function formatDate(data) {
    var d = data instanceof Date ? data : new Date(data);
    if (isNaN(d.getTime())) return '—';
    return (
      String(d.getDate()).padStart(2, '0') +
      '/' +
      String(d.getMonth() + 1).padStart(2, '0') +
      '/' +
      d.getFullYear()
    );
  }

  /**
   * Formata hora HH:mm.
   * @param {string|Date} data
   * @returns {string}
   */
  function formatTime(data) {
    var d = data instanceof Date ? data : new Date(data);
    if (isNaN(d.getTime())) return '—';
    return (
      String(d.getHours()).padStart(2, '0') +
      ':' +
      String(d.getMinutes()).padStart(2, '0')
    );
  }

  /**
   * Verifica se duas datas são o mesmo dia.
   */
  function isSameDay(a, b) {
    var da = a instanceof Date ? a : new Date(a);
    var db = b instanceof Date ? b : new Date(b);
    return (
      da.getFullYear() === db.getFullYear() &&
      da.getMonth() === db.getMonth() &&
      da.getDate() === db.getDate()
    );
  }

  /**
   * Retorna início do dia atual.
   */
  function getTodayStart() {
    var hoje = new Date();
    hoje.setHours(0, 0, 0, 0);
    return hoje;
  }

  /**
   * Escapa HTML para evitar XSS ao renderizar strings do usuário.
   * @param {string} str
   * @returns {string}
   */
  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /**
   * Exibe toast de notificação temporária.
   * @param {string} mensagem
   * @param {'success'|'error'|'info'|'warning'} [tipo]
   */
  function showToast(mensagem, tipo) {
    tipo = tipo || 'info';
    var container = document.getElementById('toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'toast-container';
      container.className = 'toast-container';
      document.body.appendChild(container);
    }

    var toast = document.createElement('div');
    toast.className = 'toast toast--' + tipo;
    toast.textContent = mensagem;
    container.appendChild(toast);

    requestAnimationFrame(function () {
      toast.classList.add('toast--visible');
    });

    setTimeout(function () {
      toast.classList.remove('toast--visible');
      setTimeout(function () {
        if (toast.parentNode) toast.parentNode.removeChild(toast);
      }, 300);
    }, 3200);
  }

  /**
   * Diálogo de confirmação nativo encapsulado.
   */
  function confirmAction(mensagem) {
    return window.confirm(mensagem);
  }

  /**
   * Debounce para campos de busca.
   */
  function debounce(fn, delay) {
    var timer;
    return function () {
      var ctx = this;
      var args = arguments;
      clearTimeout(timer);
      timer = setTimeout(function () {
        fn.apply(ctx, args);
      }, delay);
    };
  }

  /**
   * Obtém parâmetro da URL (?id=123).
   */
  function getQueryParam(nome) {
    var params = new URLSearchParams(window.location.search);
    return params.get(nome);
  }

  /**
   * Renderiza badge de estoque com cor semântica.
   */
  function estoqueBadge(estoque, minimo) {
    minimo = minimo !== undefined ? minimo : DB.getEstoqueMinimo();
    var cls = 'badge badge--ok';
    if (estoque <= 0) cls = 'badge badge--danger';
    else if (estoque <= minimo) cls = 'badge badge--warning';
    return '<span class="' + cls + '">' + estoque + '</span>';
  }

  /**
   * Label legível para tipo de movimentação.
   */
  function tipoMovimentacaoLabel(tipo) {
    var mapa = {
      entrada: 'Entrada',
      saida: 'Saída',
      venda: 'Venda',
      ajuste: 'Ajuste'
    };
    return mapa[tipo] || tipo;
  }

  /* ─── Gráficos Canvas (sem bibliotecas) ─── */

  var CHART_COLORS = [
    '#2563eb', '#0891b2', '#059669', '#d97706',
    '#7c3aed', '#db2777', '#dc2626', '#4f46e5',
    '#0d9488', '#ca8a04'
  ];

  /**
   * Desenha gráfico de barras em canvas.
   * @param {HTMLCanvasElement} canvas
   * @param {string[]} labels
   * @param {number[]} valores
   * @param {Object} [opts]
   */
  function drawBarChart(canvas, labels, valores, opts) {
    opts = opts || {};
    var ctx = canvas.getContext('2d');
    var dpr = window.devicePixelRatio || 1;
    var rect = canvas.getBoundingClientRect();
    var w = rect.width;
    var h = rect.height;

    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);

    if (!valores.length) {
      ctx.fillStyle = '#94a3b8';
      ctx.font = '14px Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Sem dados', w / 2, h / 2);
      return;
    }

    var padding = { top: 20, right: 16, bottom: 48, left: 16 };
    var chartW = w - padding.left - padding.right;
    var chartH = h - padding.top - padding.bottom;
    var maxVal = Math.max.apply(null, valores.concat([1]));
    var barGap = 8;
    var barW = (chartW - barGap * (valores.length - 1)) / valores.length;

    for (var i = 0; i < valores.length; i++) {
      var barH = (valores[i] / maxVal) * chartH;
      var x = padding.left + i * (barW + barGap);
      var y = padding.top + chartH - barH;
      var color = opts.colors && opts.colors[i] ? opts.colors[i] : CHART_COLORS[i % CHART_COLORS.length];

      ctx.fillStyle = color;
      ctx.beginPath();
      var radius = 4;
      ctx.moveTo(x, y + radius);
      ctx.arcTo(x, y, x + radius, y, radius);
      ctx.arcTo(x + barW, y, x + barW, y + barH, radius);
      ctx.lineTo(x + barW, padding.top + chartH);
      ctx.lineTo(x, padding.top + chartH);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#64748b';
      ctx.font = '11px Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      var label = labels[i] || '';
      if (label.length > 10) label = label.substring(0, 9) + '…';
      ctx.fillText(label, x + barW / 2, h - 12);

      if (opts.showValues !== false && valores[i] > 0) {
        ctx.fillStyle = '#334155';
        ctx.font = '10px Segoe UI, sans-serif';
        var valText = opts.formatValue ? opts.formatValue(valores[i]) : String(valores[i]);
        ctx.fillText(valText, x + barW / 2, y - 6);
      }
    }
  }

  /**
   * Desenha gráfico de linhas (útil para vendas/lucro).
   */
  function drawLineChart(canvas, labels, series, opts) {
    opts = opts || {};
    var ctx = canvas.getContext('2d');
    var dpr = window.devicePixelRatio || 1;
    var rect = canvas.getBoundingClientRect();
    var w = rect.width;
    var h = rect.height;

    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);

    if (!labels.length) {
      ctx.fillStyle = '#94a3b8';
      ctx.font = '14px Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Sem dados', w / 2, h / 2);
      return;
    }

    var padding = { top: 24, right: 16, bottom: 48, left: 16 };
    var chartW = w - padding.left - padding.right;
    var chartH = h - padding.top - padding.bottom;

    var allVals = [];
    for (var s = 0; s < series.length; s++) {
      allVals = allVals.concat(series[s].valores);
    }
    var maxVal = Math.max.apply(null, allVals.concat([1]));

    var stepX = labels.length > 1 ? chartW / (labels.length - 1) : chartW;

    for (var si = 0; si < series.length; si++) {
      var serie = series[si];
      var color = serie.color || CHART_COLORS[si % CHART_COLORS.length];
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();

      for (var i = 0; i < serie.valores.length; i++) {
        var x = padding.left + i * stepX;
        var y = padding.top + chartH - (serie.valores[i] / maxVal) * chartH;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      ctx.fillStyle = color;
      for (var j = 0; j < serie.valores.length; j++) {
        var px = padding.left + j * stepX;
        var py = padding.top + chartH - (serie.valores[j] / maxVal) * chartH;
        ctx.beginPath();
        ctx.arc(px, py, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.fillStyle = '#64748b';
    ctx.font = '11px Segoe UI, sans-serif';
    ctx.textAlign = 'center';
    for (var k = 0; k < labels.length; k++) {
      ctx.fillText(labels[k], padding.left + k * stepX, h - 12);
    }

    if (opts.legend) {
      var lx = padding.left;
      for (var li = 0; li < series.length; li++) {
        ctx.fillStyle = series[li].color || CHART_COLORS[li % CHART_COLORS.length];
        ctx.fillRect(lx, 6, 12, 12);
        ctx.fillStyle = '#475569';
        ctx.font = '11px Segoe UI, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(series[li].label, lx + 16, 16);
        lx += ctx.measureText(series[li].label).width + 36;
      }
    }
  }

  /**
   * Desenha gráfico tipo donut (produtos por categoria).
   */
  function drawDonutChart(canvas, labels, valores) {
    var ctx = canvas.getContext('2d');
    var dpr = window.devicePixelRatio || 1;
    var rect = canvas.getBoundingClientRect();
    var w = rect.width;
    var h = rect.height;

    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);

    var total = 0;
    for (var i = 0; i < valores.length; i++) total += valores[i];

    if (total === 0) {
      ctx.fillStyle = '#94a3b8';
      ctx.font = '14px Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Sem dados', w / 2, h / 2);
      return;
    }

    var cx = w * 0.35;
    var cy = h / 2;
    var radius = Math.min(w * 0.28, h * 0.38);
    var inner = radius * 0.58;
    var start = -Math.PI / 2;

    for (var j = 0; j < valores.length; j++) {
      var slice = (valores[j] / total) * Math.PI * 2;
      ctx.fillStyle = CHART_COLORS[j % CHART_COLORS.length];
      ctx.beginPath();
      ctx.arc(cx, cy, radius, start, start + slice);
      ctx.arc(cx, cy, inner, start + slice, start, true);
      ctx.closePath();
      ctx.fill();
      start += slice;
    }

    ctx.fillStyle = '#1e293b';
    ctx.font = 'bold 18px Segoe UI, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(total), cx, cy + 6);
    ctx.font = '11px Segoe UI, sans-serif';
    ctx.fillStyle = '#64748b';
    ctx.fillText('produtos', cx, cy + 22);

    var ly = 24;
    var lx = w * 0.62;
    ctx.textAlign = 'left';
    for (var k = 0; k < labels.length; k++) {
      ctx.fillStyle = CHART_COLORS[k % CHART_COLORS.length];
      ctx.fillRect(lx, ly - 10, 10, 10);
      ctx.fillStyle = '#475569';
      ctx.font = '12px Segoe UI, sans-serif';
      var txt = (labels[k] || '') + ' (' + valores[k] + ')';
      if (txt.length > 22) txt = txt.substring(0, 21) + '…';
      ctx.fillText(txt, lx + 16, ly);
      ly += 22;
    }
  }

  /**
   * Marca página ativa no menu lateral.
   */
  function setActiveNav(page) {
    var links = document.querySelectorAll('.nav-link');
    for (var i = 0; i < links.length; i++) {
      var link = links[i];
      if (link.getAttribute('data-page') === page) {
        link.classList.add('nav-link--active');
      } else {
        link.classList.remove('nav-link--active');
      }
    }
  }

  /**
   * Monta layout base do sidebar (chamado em cada página).
   */
  function renderSidebar(activePage) {
    setActiveNav(activePage);
    var toggle = document.getElementById('sidebar-toggle');
    var sidebar = document.getElementById('sidebar');
    if (toggle && sidebar) {
      toggle.addEventListener('click', function () {
        sidebar.classList.toggle('sidebar--open');
      });
    }
  }

  /**
   * Download de arquivo JSON (backup).
   */
  function downloadJSON(obj, filename) {
    var blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  /**
   * Lê arquivo JSON via input file.
   */
  function readJSONFile(file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function (e) {
        try {
          resolve(JSON.parse(e.target.result));
        } catch (err) {
          reject(err);
        }
      };
      reader.onerror = reject;
      reader.readAsText(file);
    });
  }

  global.Utils = {
    formatCurrency: formatCurrency,
    formatDate: formatDate,
    formatTime: formatTime,
    isSameDay: isSameDay,
    getTodayStart: getTodayStart,
    escapeHtml: escapeHtml,
    showToast: showToast,
    confirmAction: confirmAction,
    debounce: debounce,
    getQueryParam: getQueryParam,
    estoqueBadge: estoqueBadge,
    tipoMovimentacaoLabel: tipoMovimentacaoLabel,
    drawBarChart: drawBarChart,
    drawLineChart: drawLineChart,
    drawDonutChart: drawDonutChart,
    setActiveNav: setActiveNav,
    renderSidebar: renderSidebar,
    downloadJSON: downloadJSON,
    readJSONFile: readJSONFile
  };
})(window);
