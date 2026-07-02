/**
 * db.js — Camada de persistência e sincronização automática do TrafegoMV
 * Cache local (localStorage) + nuvem compartilhada (Firebase Realtime Database).
 * Todos os dispositivos que acessam o site compartilham os mesmos dados automaticamente.
 */

(function (global) {
  'use strict';

  /**
   * URL do Firebase Realtime Database (projeto gratuito).
   * Exemplo: 'https://seu-projeto-default-rtdb.firebaseio.com'
   * Deixe vazio apenas para testes locais sem sincronização.
   */
  var FIREBASE_DB_URL = 'https://mvtrafego-6c23c-default-rtdb.firebaseio.com/';

  /** Intervalo de sincronização automática (ms) */
  var SYNC_INTERVAL = 2500;

  /** Chaves utilizadas no localStorage */
  var KEYS = {
    produtos: 'trafegomv_produtos',
    movimentacoes: 'trafegomv_movimentacoes',
    vendas: 'trafegomv_vendas',
    config: 'trafegomv_config',
    syncVersion: 'trafegomv_sync_version',
    deviceId: 'trafegomv_device_id'
  };

  /** Configuração padrão do sistema */
  var DEFAULT_CONFIG = {
    estoqueMinimo: 5,
    nomeLoja: 'TrafegoMV'
  };

  var syncPushTimer = null;
  var syncPullTimer = null;
  var isPushing = false;
  var syncStatus = 'idle';

  /**
   * Lê e faz parse seguro de um item do localStorage.
   */
  function read(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      if (raw === null || raw === '') return fallback;
      return JSON.parse(raw);
    } catch (e) {
      console.error('[db] Erro ao ler', key, e);
      return fallback;
    }
  }

  /**
   * Grava valor no localStorage (sem disparar sync).
   */
  function writeLocal(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (e) {
      console.error('[db] Erro ao gravar', key, e);
      return false;
    }
  }

  /**
   * Grava valor e agenda envio automático para a nuvem.
   */
  function write(key, value) {
    var ok = writeLocal(key, value);
    if (ok) scheduleSyncPush();
    return ok;
  }

  function getSyncVersion() {
    return Number(localStorage.getItem(KEYS.syncVersion) || 0);
  }

  function setSyncVersion(v) {
    localStorage.setItem(KEYS.syncVersion, String(v));
  }

  function getDeviceId() {
    var id = localStorage.getItem(KEYS.deviceId);
    if (!id) {
      id = 'dev-' + Date.now() + '-' + Math.random().toString(36).slice(2, 9);
      localStorage.setItem(KEYS.deviceId, id);
    }
    return id;
  }

  function isSyncEnabled() {
    return Boolean(FIREBASE_DB_URL && FIREBASE_DB_URL.indexOf('firebaseio.com') !== -1);
  }

  /**
   * Monta pacote completo para sincronização na nuvem.
   */
  function buildSyncPayload() {
    return {
      version: Date.now(),
      deviceId: getDeviceId(),
      updatedAt: new Date().toISOString(),
      produtos: read(KEYS.produtos, []),
      movimentacoes: read(KEYS.movimentacoes, []),
      vendas: read(KEYS.vendas, []),
      config: read(KEYS.config, DEFAULT_CONFIG)
    };
  }

  /**
   * Aplica dados recebidos da nuvem no dispositivo local.
   */
  function applySyncPayload(data, fromRemote) {
    if (!data || !Array.isArray(data.produtos)) return false;

    var remoteVersion = Number(data.version) || 0;
    var localVersion = getSyncVersion();

    if (fromRemote && remoteVersion <= localVersion) return false;

    writeLocal(KEYS.produtos, data.produtos);
    writeLocal(KEYS.movimentacoes, data.movimentacoes || []);
    writeLocal(KEYS.vendas, data.vendas || []);
    writeLocal(KEYS.config, Object.assign({}, DEFAULT_CONFIG, data.config || {}));
    setSyncVersion(remoteVersion);

    global.dispatchEvent(new CustomEvent('trafegomv:updated'));
    return true;
  }

  /**
   * Envia dados locais para a nuvem (automático após cada alteração).
   */
  function syncPush() {
    if (!isSyncEnabled() || isPushing) return Promise.resolve();

    isPushing = true;
    syncStatus = 'syncing';

    var payload = buildSyncPayload();
    setSyncVersion(payload.version);

    return fetch(FIREBASE_DB_URL + '/trafegomv.json', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    })
      .then(function (res) {
        if (!res.ok) throw new Error('Falha ao enviar dados');
        syncStatus = 'synced';
        updateSyncIndicator();
      })
      .catch(function (err) {
        console.warn('[sync] Erro ao enviar:', err);
        syncStatus = 'error';
        updateSyncIndicator();
      })
      .finally(function () {
        isPushing = false;
      });
  }

  /**
   * Busca dados da nuvem e atualiza o dispositivo (automático a cada intervalo).
   */
  function syncPull() {
    if (!isSyncEnabled() || isPushing) return Promise.resolve();

    return fetch(FIREBASE_DB_URL + '/trafegomv.json')
      .then(function (res) {
        if (!res.ok) throw new Error('Falha ao buscar dados');
        return res.json();
      })
      .then(function (data) {
        if (!data) return;
        if (applySyncPayload(data, true)) {
          syncStatus = 'synced';
          updateSyncIndicator();
        }
      })
      .catch(function (err) {
        console.warn('[sync] Erro ao buscar:', err);
        syncStatus = 'error';
        updateSyncIndicator();
      });
  }

  function scheduleSyncPush() {
    if (!isSyncEnabled()) return;
    clearTimeout(syncPushTimer);
    syncPushTimer = setTimeout(syncPush, 400);
  }

  /**
   * Inicia sincronização automática contínua entre dispositivos.
   */
  function initSync() {
    updateSyncIndicator();

    if (!isSyncEnabled()) {
      console.info('[sync] Configure FIREBASE_DB_URL em db.js para sincronização automática.');
      return;
    }

    syncPull().then(function () {
      syncPush();
    });

    syncPullTimer = setInterval(syncPull, SYNC_INTERVAL);

    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) syncPull();
    });
  }

  /**
   * Atualiza indicador visual de sincronização no menu lateral.
   */
  function updateSyncIndicator() {
    var el = document.querySelector('.sidebar__footer');
    if (!el) return;

    if (!isSyncEnabled()) {
      el.textContent = 'Modo local — configure Firebase em db.js';
      el.style.color = '#fbbf24';
      return;
    }

    if (syncStatus === 'syncing') {
      el.textContent = '⟳ Sincronizando...';
      el.style.color = '#94a3b8';
    } else if (syncStatus === 'error') {
      el.textContent = '⚠ Erro de sync — verifique internet';
      el.style.color = '#f87171';
    } else {
      el.textContent = '● Sincronizado — todos os dispositivos';
      el.style.color = '#34d399';
    }
  }

  function initDB() {
    if (localStorage.getItem(KEYS.produtos) === null) writeLocal(KEYS.produtos, []);
    if (localStorage.getItem(KEYS.movimentacoes) === null) writeLocal(KEYS.movimentacoes, []);
    if (localStorage.getItem(KEYS.vendas) === null) writeLocal(KEYS.vendas, []);
    if (localStorage.getItem(KEYS.config) === null) writeLocal(KEYS.config, DEFAULT_CONFIG);
    initSync();
  }

  function getConfig() {
    return Object.assign({}, DEFAULT_CONFIG, read(KEYS.config, DEFAULT_CONFIG));
  }

  function saveConfig(partial) {
    var current = getConfig();
    write(KEYS.config, Object.assign({}, current, partial));
  }

  function generateId(lista) {
    if (!lista || lista.length === 0) return 1;
    var max = 0;
    for (var i = 0; i < lista.length; i++) {
      if (lista[i].id > max) max = lista[i].id;
    }
    return max + 1;
  }

  /* ─── Produtos ─── */

  function getProdutos() {
    return read(KEYS.produtos, []);
  }

  function saveProdutos(produtos) {
    return write(KEYS.produtos, produtos);
  }

  function getProdutoById(id) {
    var produtos = getProdutos();
    var numId = Number(id);
    for (var i = 0; i < produtos.length; i++) {
      if (produtos[i].id === numId) return produtos[i];
    }
    return null;
  }

  function getProdutoByCodigo(codigo) {
    var produtos = getProdutos();
    var cod = String(codigo).trim().toLowerCase();
    for (var i = 0; i < produtos.length; i++) {
      if (String(produtos[i].codigo).trim().toLowerCase() === cod) {
        return produtos[i];
      }
    }
    return null;
  }

  function saveProduto(produto) {
    var produtos = getProdutos();
    var now = new Date().toISOString();

    if (produto.id) {
      var idx = -1;
      for (var i = 0; i < produtos.length; i++) {
        if (produtos[i].id === produto.id) {
          idx = i;
          break;
        }
      }
      if (idx === -1) return { ok: false, erro: 'Produto não encontrado.' };
      produto.atualizadoEm = now;
      produtos[idx] = produto;
    } else {
      produto.id = generateId(produtos);
      produto.criadoEm = now;
      produto.atualizadoEm = now;
      produtos.push(produto);
    }

    saveProdutos(produtos);
    return { ok: true, produto: produto };
  }

  function deleteProduto(id) {
    var produtos = getProdutos().filter(function (p) {
      return p && p.id !== Number(id);
    });
    saveProdutos(produtos);
  }

  function deleteAllProdutos() {
    var produtos = getProdutos();
    var total = Array.isArray(produtos) ? produtos.length : 0;
    saveProdutos([]);
    global.dispatchEvent(new CustomEvent('trafegomv:updated'));
    return { ok: true, removidos: total };
  }

  function ajustarEstoque(produtoId, quantidade, tipo, observacao) {
    var produtos = getProdutos();
    var produto = null;
    var idx = -1;

    for (var i = 0; i < produtos.length; i++) {
      if (produtos[i].id === Number(produtoId)) {
        produto = produtos[i];
        idx = i;
        break;
      }
    }

    if (!produto) return { ok: false, erro: 'Produto não encontrado.' };

    var novoEstoque = produto.estoque + quantidade;
    if (novoEstoque < 0) return { ok: false, erro: 'Estoque insuficiente.' };

    produto.estoque = novoEstoque;
    produto.atualizadoEm = new Date().toISOString();
    produtos[idx] = produto;
    saveProdutos(produtos);

    addMovimentacao({
      produtoId: produto.id,
      produtoNome: produto.nome,
      tipo: tipo,
      quantidade: Math.abs(quantidade),
      observacao: observacao || ''
    });

    return { ok: true, produto: produto };
  }

  /* ─── Movimentações ─── */

  function getMovimentacoes() {
    return read(KEYS.movimentacoes, []);
  }

  function addMovimentacao(mov) {
    var lista = getMovimentacoes();
    mov.id = generateId(lista);
    mov.data = new Date().toISOString();
    lista.unshift(mov);
    write(KEYS.movimentacoes, lista);
    return mov;
  }

  /* ─── Vendas ─── */

  function getVendas() {
    return read(KEYS.vendas, []);
  }

  function registrarVenda(venda) {
    var itensProcessados = [];
    var totalVenda = 0;
    var totalItens = 0;

    for (var i = 0; i < venda.itens.length; i++) {
      var item = venda.itens[i];
      var produto = getProdutoById(item.produtoId);
      if (!produto) {
        return { ok: false, erro: 'Produto não encontrado.' };
      }
      if (item.quantidade <= 0) {
        return { ok: false, erro: 'Quantidade inválida para ' + produto.nome + '.' };
      }
      if (produto.estoque < item.quantidade) {
        return { ok: false, erro: 'Estoque insuficiente: ' + produto.nome + '.' };
      }

      var subtotal = produto.precoVenda * item.quantidade;

      itensProcessados.push({
        produtoId: produto.id,
        produtoNome: produto.nome,
        codigo: produto.codigo,
        quantidade: item.quantidade,
        precoUnitario: produto.precoVenda,
        subtotal: subtotal
      });

      totalVenda += subtotal;
      totalItens += item.quantidade;
    }

    var desconto = venda.desconto || 0;
    if (desconto < 0) desconto = 0;
    if (desconto > totalVenda) desconto = totalVenda;

    var totalFinal = totalVenda - desconto;

    var registro = {
      id: generateId(getVendas()),
      data: new Date().toISOString(),
      itens: itensProcessados,
      subtotal: totalVenda,
      desconto: desconto,
      total: totalFinal,
      quantidadeItens: totalItens
    };

    var vendas = getVendas();
    vendas.unshift(registro);
    write(KEYS.vendas, vendas);

    for (var j = 0; j < itensProcessados.length; j++) {
      var ip = itensProcessados[j];
      ajustarEstoque(ip.produtoId, -ip.quantidade, 'venda', 'Venda #' + registro.id);
    }

    return { ok: true, venda: registro };
  }

  /* ─── Estatísticas ─── */

  function getEstoqueMinimo() {
    return getConfig().estoqueMinimo;
  }

  function isEstoqueBaixo(produto) {
    return produto.estoque > 0 && produto.estoque <= getEstoqueMinimo();
  }

  function isSemEstoque(produto) {
    return produto.estoque <= 0;
  }

  function getIndicadores() {
    var produtos = getProdutos();
    var vendas = getVendas();
    var hoje = new Date();
    hoje.setHours(0, 0, 0, 0);

    var estoqueTotal = 0;
    var valorEstoque = 0;
    var estoqueBaixo = 0;
    var semEstoque = 0;

    for (var i = 0; i < produtos.length; i++) {
      var p = produtos[i];
      estoqueTotal += p.estoque;
      valorEstoque += p.estoque * p.precoVenda;
      if (isSemEstoque(p)) semEstoque++;
      else if (isEstoqueBaixo(p)) estoqueBaixo++;
    }

    var faturamentoDia = 0;
    var qtdVendidaDia = 0;

    for (var j = 0; j < vendas.length; j++) {
      var v = vendas[j];
      var dataVenda = new Date(v.data);
      dataVenda.setHours(0, 0, 0, 0);
      if (dataVenda.getTime() === hoje.getTime()) {
        faturamentoDia += v.total;
        qtdVendidaDia += v.quantidadeItens;
      }
    }

    return {
      totalProdutos: produtos.length,
      estoqueTotal: estoqueTotal,
      valorEstoque: valorEstoque,
      estoqueBaixo: estoqueBaixo,
      semEstoque: semEstoque,
      faturamentoDia: faturamentoDia,
      qtdVendidaDia: qtdVendidaDia
    };
  }

  function getProdutosPorCategoria() {
    var produtos = getProdutos();
    var mapa = {};

    for (var i = 0; i < produtos.length; i++) {
      var cat = produtos[i].categoria || 'Sem categoria';
      mapa[cat] = (mapa[cat] || 0) + 1;
    }

    var labels = [];
    var valores = [];
    for (var key in mapa) {
      if (Object.prototype.hasOwnProperty.call(mapa, key)) {
        labels.push(key);
        valores.push(mapa[key]);
      }
    }
    return { labels: labels, valores: valores };
  }

  function getVendasPorDia(dias) {
    dias = dias || 7;
    var vendas = getVendas();
    var hoje = new Date();
    hoje.setHours(0, 0, 0, 0);

    var labels = [];
    var faturamento = [];
    var quantidade = [];

    for (var d = dias - 1; d >= 0; d--) {
      var dia = new Date(hoje);
      dia.setDate(dia.getDate() - d);
      var label =
        String(dia.getDate()).padStart(2, '0') +
        '/' +
        String(dia.getMonth() + 1).padStart(2, '0');
      labels.push(label);

      var fat = 0;
      var qtd = 0;
      for (var i = 0; i < vendas.length; i++) {
        var vData = new Date(vendas[i].data);
        vData.setHours(0, 0, 0, 0);
        if (vData.getTime() === dia.getTime()) {
          fat += vendas[i].total;
          qtd += vendas[i].quantidadeItens;
        }
      }
      faturamento.push(fat);
      quantidade.push(qtd);
    }

    return { labels: labels, faturamento: faturamento, quantidade: quantidade };
  }

  function getEstoquePorCategoria() {
    var produtos = getProdutos();
    var mapa = {};

    for (var i = 0; i < produtos.length; i++) {
      var cat = produtos[i].categoria || 'Sem categoria';
      mapa[cat] = (mapa[cat] || 0) + produtos[i].estoque;
    }

    var labels = [];
    var valores = [];
    for (var key in mapa) {
      if (Object.prototype.hasOwnProperty.call(mapa, key)) {
        labels.push(key);
        valores.push(mapa[key]);
      }
    }
    return { labels: labels, valores: valores };
  }

  /* ─── Backup ─── */

  function exportBackup() {
    return {
      versao: 2,
      exportadoEm: new Date().toISOString(),
      produtos: getProdutos(),
      movimentacoes: getMovimentacoes(),
      vendas: getVendas(),
      config: getConfig()
    };
  }

  function importBackup(data) {
    if (!data || !Array.isArray(data.produtos)) {
      return { ok: false, erro: 'Arquivo de backup inválido.' };
    }

    writeLocal(KEYS.produtos, data.produtos);
    writeLocal(KEYS.movimentacoes, data.movimentacoes || []);
    writeLocal(KEYS.vendas, data.vendas || []);
    writeLocal(KEYS.config, Object.assign({}, DEFAULT_CONFIG, data.config || {}));
    setSyncVersion(Date.now());
    scheduleSyncPush();
    global.dispatchEvent(new CustomEvent('trafegomv:updated'));

    return { ok: true };
  }

  global.DB = {
    initDB: initDB,
    getConfig: getConfig,
    saveConfig: saveConfig,
    getProdutos: getProdutos,
    saveProdutos: saveProdutos,
    getProdutoById: getProdutoById,
    getProdutoByCodigo: getProdutoByCodigo,
    saveProduto: saveProduto,
    deleteProduto: deleteProduto,
    deleteAllProdutos: deleteAllProdutos,
    ajustarEstoque: ajustarEstoque,
    getMovimentacoes: getMovimentacoes,
    addMovimentacao: addMovimentacao,
    getVendas: getVendas,
    registrarVenda: registrarVenda,
    getIndicadores: getIndicadores,
    getProdutosPorCategoria: getProdutosPorCategoria,
    getVendasPorDia: getVendasPorDia,
    getEstoquePorCategoria: getEstoquePorCategoria,
    getEstoqueMinimo: getEstoqueMinimo,
    isEstoqueBaixo: isEstoqueBaixo,
    isSemEstoque: isSemEstoque,
    exportBackup: exportBackup,
    importBackup: importBackup,
    isSyncEnabled: isSyncEnabled,
    syncPull: syncPull
  };
})(window);
