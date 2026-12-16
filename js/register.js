(function () {
  'use strict';

  window.Caisse = window.Caisse || {};

  // Per-project in-memory state (keyed by projectId)
  var cartsByProject = Object.create(null);
  var heldByProject = Object.create(null);
  var uiStateByProject = Object.create(null);

  // Active modal keyboard handler (guarantees zero duplicate listeners or leaks)
  var activeModalKeyHandler = null;

  function getI18n() { return window.Caisse.i18n || {}; }
  function getLang() {
    var i18n = getI18n();
    return typeof i18n.getLang === 'function' ? i18n.getLang() : 'en';
  }
  function getIcons() { return window.Caisse.icons || {}; }
  function getAudio() { return window.Caisse.audio || {}; }
  function getMedia() { return window.Caisse.media || {}; }
  function getDb() { return window.Caisse.db || {}; }
  function getApp() { return window.Caisse.app || {}; }

  function esc(str) {
    var media = getMedia();
    if (typeof media.escapeHtml === 'function') {
      return media.escapeHtml(str == null ? '' : String(str));
    }
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function tr(key, enFallback, frFallback, params) {
    var i18n = getI18n();
    if (typeof i18n.t === 'function') {
      var val = i18n.t(key, params);
      if (val && val !== key) return val;
    }
    var lang = typeof i18n.getLang === 'function' ? i18n.getLang() : 'en';
    var out = (lang === 'fr' && frFallback) ? frFallback : (enFallback || key);
    if (params && typeof params === 'object') {
      out = out.replace(/\{(\w+)\}/g, function (_, k) {
        return params[k] !== undefined && params[k] !== null ? String(params[k]) : '{' + k + '}';
      });
    }
    return out;
  }

  function fmtMoney(cents, currency) {
    var i18n = getI18n();
    var cur = currency || getActiveCurrency();
    var safeCents = Math.round(Number(cents) || 0);
    if (typeof i18n.formatMoney === 'function') {
      return i18n.formatMoney(safeCents, cur);
    }
    return (safeCents / 100).toFixed(2) + ' ' + cur;
  }

  function icon(name, size) {
    var icons = getIcons();
    if (typeof icons.svg === 'function') {
      return icons.svg(name, size) || '';
    }
    return '';
  }

  function playSound(kind) {
    var audio = getAudio();
    if (kind === 'tap' && typeof audio.playTap === 'function') audio.playTap();
    else if (kind === 'success' && typeof audio.playSuccess === 'function') audio.playSuccess();
    else if (kind === 'error' && typeof audio.playError === 'function') audio.playError();
  }

  function safeCssColor(color) {
    if (typeof color !== 'string') return '#15803d';
    var trimmed = color.trim();
    if (/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(trimmed)) {
      return trimmed;
    }
    if (/^(rgb|hsl)a?\([\d\s.,%+-]+\)$/.test(trimmed)) {
      return trimmed;
    }
    return '#15803d';
  }

  function getActiveProject() {
    var app = getApp();
    return (app.state && app.state.activeProject) || null;
  }

  function getActiveProjectId() {
    var proj = getActiveProject();
    return proj ? proj.id : null;
  }

  function getActiveCurrency() {
    var proj = getActiveProject();
    if (proj && proj.currency) return proj.currency;
    return 'EUR';
  }

  function getActiveArticles() {
    var app = getApp();
    var all = (app.state && Array.isArray(app.state.articles)) ? app.state.articles : [];
    return all.filter(function (a) {
      return a && a.active !== false && a.archived !== true;
    });
  }

  function findArticleById(articleId) {
    if (!articleId) return null;
    var articles = getActiveArticles();
    for (var i = 0; i < articles.length; i++) {
      if (articles[i].id === articleId) return articles[i];
    }
    return null;
  }

  function ensureProjectState(projectId) {
    if (!projectId) return null;
    if (!cartsByProject[projectId]) cartsByProject[projectId] = [];
    if (!heldByProject[projectId]) heldByProject[projectId] = [];
    if (!uiStateByProject[projectId]) {
      uiStateByProject[projectId] = { category: '__ALL__', search: '' };
    }
    return {
      cart: cartsByProject[projectId],
      held: heldByProject[projectId],
      ui: uiStateByProject[projectId]
    };
  }

  function getCart(projectId) {
    var pid = projectId || getActiveProjectId();
    if (!pid) return [];
    ensureProjectState(pid);
    return cartsByProject[pid];
  }

  function getHeldOrders(projectId) {
    var pid = projectId || getActiveProjectId();
    if (!pid) return [];
    ensureProjectState(pid);
    return heldByProject[pid];
  }

  function getUiState(projectId) {
    var pid = projectId || getActiveProjectId();
    if (!pid) return { category: '__ALL__', search: '' };
    ensureProjectState(pid);
    return uiStateByProject[pid];
  }

  function getCartTotalCents(cart) {
    var total = 0;
    for (var i = 0; i < cart.length; i++) {
      total += (Math.round(cart[i].unitPriceCents) || 0) * (Math.round(cart[i].qty) || 0);
    }
    return total;
  }

  function getCartItemCount(cart) {
    var count = 0;
    for (var i = 0; i < cart.length; i++) {
      count += Math.round(cart[i].qty) || 0;
    }
    return count;
  }

  function getArticleQtyInCart(projectId, articleId) {
    var cart = getCart(projectId);
    var qty = 0;
    for (var i = 0; i < cart.length; i++) {
      if (cart[i].articleId === articleId) {
        qty += cart[i].qty;
      }
    }
    return qty;
  }

  function getArticleStockQty(article) {
    if (!article || !article.stockEnabled) return Infinity;
    if (typeof article.stockQty === 'number') return Math.max(0, Math.round(article.stockQty));
    if (typeof article.stockCount === 'number') return Math.max(0, Math.round(article.stockCount));
    return Math.max(0, Math.round(Number(article.stockQty || 0)));
  }

  function getRemainingStock(article, projectId) {
    if (!article || !article.stockEnabled) return Infinity;
    return getArticleStockQty(article) - getArticleQtyInCart(projectId, article.id);
  }

  function clearCart(projectId) {
    var pid = projectId || getActiveProjectId();
    if (!pid) return;
    cartsByProject[pid] = [];
    if (pid === getActiveProjectId()) {
      render();
    }
  }

  function resetForProject(projectId) {
    if (!projectId) return;
    ensureProjectState(projectId);
    uiStateByProject[projectId].category = '__ALL__';
    uiStateByProject[projectId].search = '';
    if (projectId === getActiveProjectId()) {
      render();
    }
  }

  // --- Cart Mutation Operations ---

  function addArticleToCart(articleId) {
    var pid = getActiveProjectId();
    if (!pid) return;
    var article = findArticleById(articleId);
    if (!article) return;

    if (article.stockEnabled) {
      var remaining = getRemainingStock(article, pid);
      if (remaining <= 0) {
        playSound('error');
        var app = getApp();
        if (typeof app.toast === 'function') {
          app.toast(
            tr('register.soldOut', 'Sold out', 'Épuisé') + ' — ' + article.name,
            'error'
          );
        }
        return;
      }
    }

    var cart = getCart(pid);
    var key = 'art:' + article.id;
    var existing = null;
    for (var i = 0; i < cart.length; i++) {
      if (cart[i].key === key) {
        existing = cart[i];
        break;
      }
    }

    if (existing) {
      existing.qty += 1;
      existing.name = article.name;
      existing.unitPriceCents = Math.round(Number(article.priceCents) || 0);
      existing.color = safeCssColor(article.color);
    } else {
      cart.push({
        key: key,
        articleId: article.id,
        name: article.name,
        unitPriceCents: Math.round(Number(article.priceCents) || 0),
        qty: 1,
        color: safeCssColor(article.color),
        isCustom: false
      });
    }

    playSound('tap');
    render();
  }

  function addCustomItemToCart(label, priceCents) {
    var pid = getActiveProjectId();
    if (!pid) return;
    var cents = Math.round(Number(priceCents) || 0);
    if (cents <= 0) return;

    var cleanLabel = (label || '').trim() || tr('register.customItemName', 'Custom Item', 'Article libre');
    var cart = getCart(pid);
    var key = 'custom:' + cleanLabel.toLowerCase() + ':' + cents;
    var existing = null;
    for (var i = 0; i < cart.length; i++) {
      if (cart[i].key === key) {
        existing = cart[i];
        break;
      }
    }

    if (existing) {
      existing.qty += 1;
    } else {
      cart.push({
        key: key,
        articleId: null,
        name: cleanLabel,
        unitPriceCents: cents,
        qty: 1,
        color: '#6d28d9',
        isCustom: true
      });
    }

    playSound('tap');
    render();
  }

  function adjustCartItemQty(itemKey, delta) {
    var pid = getActiveProjectId();
    if (!pid) return;
    var cart = getCart(pid);
    var idx = -1;
    for (var i = 0; i < cart.length; i++) {
      if (cart[i].key === itemKey) {
        idx = i;
        break;
      }
    }
    if (idx === -1) return;

    var item = cart[idx];
    if (delta > 0 && item.articleId) {
      var article = findArticleById(item.articleId);
      if (article && article.stockEnabled) {
        var remaining = getRemainingStock(article, pid);
        if (remaining < delta) {
          playSound('error');
          var app = getApp();
          if (typeof app.toast === 'function') {
            app.toast(
              tr('register.soldOut', 'Sold out', 'Épuisé') + ' — ' + article.name,
              'error'
            );
          }
          return;
        }
      }
    }

    var nextQty = item.qty + delta;
    if (nextQty <= 0) {
      cart.splice(idx, 1);
    } else {
      item.qty = nextQty;
    }

    playSound('tap');
    render();
  }

  function removeCartItem(itemKey) {
    var pid = getActiveProjectId();
    if (!pid) return;
    var cart = getCart(pid);
    for (var i = 0; i < cart.length; i++) {
      if (cart[i].key === itemKey) {
        cart.splice(i, 1);
        playSound('tap');
        render();
        return;
      }
    }
  }

  function holdCurrentOrder() {
    var pid = getActiveProjectId();
    if (!pid) return;
    var cart = getCart(pid);
    if (cart.length === 0) return;

    var held = getHeldOrders(pid);
    var snapshot = cart.map(function (item) {
      return {
        key: item.key,
        articleId: item.articleId,
        name: item.name,
        unitPriceCents: item.unitPriceCents,
        qty: item.qty,
        color: item.color,
        isCustom: item.isCustom
      };
    });

    held.unshift({
      id: 'hold_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6),
      createdAt: Date.now(),
      items: snapshot,
      totalCents: getCartTotalCents(snapshot)
    });

    cartsByProject[pid] = [];
    playSound('tap');
    var app = getApp();
    if (typeof app.toast === 'function') {
      app.toast(
        tr('register.orderHeld', 'Order held — ready for next customer', 'Commande mise en attente'),
        'info'
      );
    }
    render();
  }

  function resumeHeldOrder(holdId) {
    var pid = getActiveProjectId();
    if (!pid) return;
    var held = getHeldOrders(pid);
    var idx = -1;
    for (var i = 0; i < held.length; i++) {
      if (held[i].id === holdId) {
        idx = i;
        break;
      }
    }
    if (idx === -1) return;

    var target = held.splice(idx, 1)[0];

    // If current cart is non-empty, park it automatically so nothing is lost
    var currentCart = getCart(pid);
    if (currentCart.length > 0) {
      var currentSnapshot = currentCart.map(function (it) { return Object.assign({}, it); });
      held.unshift({
        id: 'hold_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6),
        createdAt: Date.now(),
        items: currentSnapshot,
        totalCents: getCartTotalCents(currentSnapshot)
      });
    }

    cartsByProject[pid] = target.items.map(function (it) { return Object.assign({}, it); });
    playSound('tap');
    var app = getApp();
    if (typeof app.closeModal === 'function') app.closeModal();
    if (typeof app.toast === 'function') {
      app.toast(
        tr('register.orderResumed', 'Held order resumed', 'Commande reprise'),
        'info'
      );
    }
    render();
  }

  function deleteHeldOrder(holdId) {
    var pid = getActiveProjectId();
    if (!pid) return;
    var held = getHeldOrders(pid);
    for (var i = 0; i < held.length; i++) {
      if (held[i].id === holdId) {
        held.splice(i, 1);
        break;
      }
    }
    playSound('tap');
    render();
    var app = getApp();
    if (held.length === 0) {
      if (typeof app.closeModal === 'function') app.closeModal();
    } else {
      openHeldOrdersModal();
    }
  }

  // --- Strict Integer-Cent Numpad & Change Helpers ---

  function parseNumpadToCents(raw) {
    if (!raw) return 0;
    var normalized = String(raw).replace(/,/g, '.').replace(/[^0-9.]/g, '');
    if (!normalized || normalized === '.') return 0;
    var parts = normalized.split('.');
    var wholeStr = parts[0] || '0';
    var fracStr = parts.length > 1 ? parts[1] : '';
    var whole = parseInt(wholeStr, 10);
    if (isNaN(whole) || whole < 0) whole = 0;
    var fracPadded = (fracStr + '00').slice(0, 2);
    var frac = parseInt(fracPadded, 10);
    if (isNaN(frac) || frac < 0) frac = 0;
    return whole * 100 + frac;
  }

  function centsToNumpadRaw(cents) {
    var safe = Math.max(0, Math.round(Number(cents) || 0));
    if (safe === 0) return '';
    var whole = Math.floor(safe / 100);
    var frac = safe % 100;
    if (frac === 0) return String(whole);
    var fracStr = frac < 10 ? '0' + frac : String(frac);
    if (fracStr.charAt(1) === '0') fracStr = fracStr.charAt(0);
    return whole + '.' + fracStr;
  }

  function applyNumpadKey(currentRaw, key) {
    var raw = String(currentRaw || '');
    if (key === 'C' || key === 'clear') return '';
    if (key === 'backspace' || key === '⌫') {
      return raw.slice(0, -1);
    }
    if (key === '.' || key === ',') {
      if (raw.indexOf('.') !== -1) return raw;
      return raw === '' ? '0.' : raw + '.';
    }
    if (key === '00') {
      raw = applyNumpadKey(raw, '0');
      return applyNumpadKey(raw, '0');
    }
    if (/^[0-9]$/.test(key)) {
      var dotIdx = raw.indexOf('.');
      if (dotIdx !== -1) {
        if (raw.slice(dotIdx + 1).length >= 2) return raw;
        return raw + key;
      }
      if (raw === '0') {
        return key === '0' ? '0' : key;
      }
      if (raw.length >= 6) return raw; // Cap at 999,999.99
      return raw + key;
    }
    return raw;
  }

  function formatRawAmountPreview(raw, currency) {
    var cents = parseNumpadToCents(raw);
    if (!raw) return fmtMoney(0, currency);
    if (raw.indexOf('.') !== -1) {
      var parts = raw.split('.');
      if (parts[1].length < 2) {
        return esc(fmtMoney(cents, currency)) +
          ' <span class="muted" style="font-size:0.46em;font-weight:700;">(' + esc(raw) + ')</span>';
      }
    }
    return esc(fmtMoney(cents, currency));
  }

  function getCurrencyDenominationValues(currency) {
    var i18n = getI18n();
    var map = i18n.CURRENCY_DENOMINATIONS;
    var list = map && map[currency];
    if (!Array.isArray(list) || list.length === 0) {
      return [5000, 2000, 1000, 500, 200, 100, 50, 20, 10, 5, 2, 1];
    }
    return list.map(function (entry) {
      if (typeof entry === 'number') return Math.round(entry);
      if (entry && typeof entry.denomCents === 'number') return Math.round(entry.denomCents);
      if (entry && typeof entry.valueCents === 'number') return Math.round(entry.valueCents);
      return 0;
    }).filter(function (v) { return v > 0; });
  }

  function getQuickCashAmounts(totalCents, currency) {
    var total = Math.max(0, Math.round(totalCents));
    var result = [{ cents: total, isExact: true }];
    if (total <= 0) return result;

    var seen = Object.create(null);
    seen[total] = true;
    var candidates = [];

    function pushCandidate(val) {
      var v = Math.round(val);
      if (v > total && !seen[v]) {
        seen[v] = true;
        candidates.push(v);
      }
    }

    // Next whole unit (e.g. 6.50 -> 7.00)
    if (total % 100 !== 0) {
      pushCandidate(Math.ceil(total / 100) * 100);
    }

    // Smart round notes / multiples above total
    var steps = [500, 1000, 2000, 5000, 10000];
    for (var s = 0; s < steps.length; s++) {
      var step = steps[s];
      var nextMult = Math.ceil(total / step) * step;
      if (nextMult === total) nextMult += step;
      pushCandidate(nextMult);
    }

    // Currency-specific bills (>= 5 units)
    var denoms = getCurrencyDenominationValues(currency);
    for (var d = 0; d < denoms.length; d++) {
      if (denoms[d] >= 500) pushCandidate(denoms[d]);
    }

    candidates.sort(function (a, b) { return a - b; });
    for (var i = 0; i < candidates.length && result.length < 6; i++) {
      result.push({ cents: candidates[i], isExact: false });
    }
    return result;
  }

  function getQuickSplitCashAmounts(totalCents) {
    var total = Math.max(0, Math.round(totalCents));
    if (total <= 100) return [];
    var seen = Object.create(null);
    var candidates = [];
    function add(v) {
      var n = Math.round(v);
      if (n > 0 && n < total && !seen[n]) {
        seen[n] = true;
        candidates.push(n);
      }
    }

    var halfWhole = Math.round(total / 200) * 100;
    if (halfWhole > 0 && halfWhole < total) add(halfWhole);

    var standards = [500, 1000, 2000, 5000, 10000];
    for (var i = 0; i < standards.length; i++) add(standards[i]);

    var floorTen = Math.floor(total / 1000) * 1000;
    if (floorTen > 0 && floorTen < total) add(floorTen);
    var floorFive = Math.floor(total / 500) * 500;
    if (floorFive > 0 && floorFive < total) add(floorFive);

    candidates.sort(function (a, b) { return a - b; });
    return candidates.slice(0, 6);
  }

  function renderBreakdownChipsHtml(changeCents, currency) {
    if (changeCents <= 0) return '';
    var i18n = getI18n();
    var breakdown = [];
    if (typeof i18n.computeChangeBreakdown === 'function') {
      breakdown = i18n.computeChangeBreakdown(changeCents, currency) || [];
    } else {
      var denoms = getCurrencyDenominationValues(currency).slice().sort(function (a, b) { return b - a; });
      var rem = changeCents;
      for (var i = 0; i < denoms.length && rem > 0; i++) {
        var count = Math.floor(rem / denoms[i]);
        if (count > 0) {
          breakdown.push({ denomCents: denoms[i], count: count });
          rem -= count * denoms[i];
        }
      }
    }

    if (!breakdown.length) return '';
    return '<div class="pay-breakdown-chips">' + breakdown.map(function (item) {
      var cnt = item.count || item.qty || 1;
      var valCents = item.denomCents != null
        ? item.denomCents
        : (item.valueCents != null ? item.valueCents : (item.cents != null ? item.cents : 0));
      var lbl = item.label || fmtMoney(valCents, currency);
      return '<span class="chip">' + cnt + ' &times; ' + esc(lbl) + '</span>';
    }).join('') + '</div>';
  }

  // --- Modal Lifecycle & Keyboard Safety ---

  function clearModalKeyHandler() {
    if (activeModalKeyHandler) {
      document.removeEventListener('keydown', activeModalKeyHandler);
      activeModalKeyHandler = null;
    }
  }

  function setModalKeyHandler(handler) {
    clearModalKeyHandler();
    activeModalKeyHandler = function (e) {
      var modalRoot = document.getElementById('modal-root');
      if (!modalRoot || !modalRoot.firstElementChild || modalRoot.getAttribute('aria-hidden') === 'true') {
        clearModalKeyHandler();
        return;
      }
      handler(e);
    };
    document.addEventListener('keydown', activeModalKeyHandler);
  }

  function openModalMounted(html, size, mountFn) {
    var app = getApp();
    if (typeof app.openModal !== 'function') return;
    var mounted = false;

    function runMount(modalEl) {
      if (mounted) return;
      var target = modalEl || (document.getElementById('modal-root') && document.getElementById('modal-root').querySelector('.modal'));
      if (!target) return;
      mounted = true;
      mountFn(target);
    }

    app.openModal(html, {
      size: size || 'md',
      onOpen: function (modalEl) {
        runMount(modalEl);
      },
      onClose: function () {
        clearModalKeyHandler();
      }
    });

    // Fallback in case app.openModal mounts synchronously without invoking onOpen
    runMount(null);
  }

  // --- Main Register View Render ---

  function getDistinctCategories(articles) {
    var cats = [];
    var seen = Object.create(null);
    for (var i = 0; i < articles.length; i++) {
      var raw = (articles[i].category || '').trim();
      if (raw && !seen[raw]) {
        seen[raw] = true;
        cats.push(raw);
      }
    }
    return cats;
  }

  function render() {
    var container = document.getElementById('view-register');
    if (!container) return;

    bindRegisterDelegation(container);

    var project = getActiveProject();
    if (!project) {
      container.innerHTML =
        '<div class="empty-state" style="height:100%;">' +
          icon('folder', 42) +
          '<h2>' + esc(tr('register.noProject', 'No active project', 'Aucun projet actif')) + '</h2>' +
          '<p>' + esc(tr('register.noProjectHint', 'Create or select a project to start selling.', 'Créez ou sélectionnez un projet pour commencer.')) + '</p>' +
        '</div>';
      return;
    }

    var pid = project.id;
    var currency = getActiveCurrency();
    var articles = getActiveArticles();
    var cart = getCart(pid);
    var held = getHeldOrders(pid);
    var ui = getUiState(pid);

    var categories = getDistinctCategories(articles);
    if (ui.category !== '__ALL__' && categories.indexOf(ui.category) === -1) {
      ui.category = '__ALL__';
    }

    var showSearch = articles.length > 6;
    if (!showSearch && ui.search) {
      ui.search = '';
    }

    // Mount persistent split-screen shell once so search input never loses focus while typing
    var layout = container.querySelector('.register-layout');
    if (!layout) {
      container.innerHTML =
        '<div class="register-layout">' +
          '<div class="register-catalog">' +
            '<div class="catalog-topbar">' +
              '<div class="category-bar" role="tablist"></div>' +
              '<div class="search-box" hidden>' +
                icon('search', 18) +
                '<input type="search" class="form-input search-input" autocomplete="off" spellcheck="false" />' +
                '<button type="button" class="search-clear-btn" data-action="clear-search" hidden aria-label="Clear">' + icon('close', 16) + '</button>' +
              '</div>' +
            '</div>' +
            '<div class="article-grid"></div>' +
          '</div>' +
          '<aside class="register-cart"></aside>' +
        '</div>';
      layout = container.querySelector('.register-layout');
    }

    // 1. Update search box state in place (preserves focus & cursor position)
    var searchBox = layout.querySelector('.search-box');
    var searchInput = layout.querySelector('.search-input');
    var searchClearBtn = layout.querySelector('.search-clear-btn');
    if (searchBox && searchInput) {
      searchBox.hidden = !showSearch;
      searchInput.placeholder = tr('register.searchPlaceholder', 'Search articles…', 'Rechercher un article…');
      if (document.activeElement !== searchInput && searchInput.value !== ui.search) {
        searchInput.value = ui.search;
      }
      if (searchClearBtn) {
        searchClearBtn.hidden = !ui.search;
      }
    }

    // 2. Render category filter pills
    var categoryBar = layout.querySelector('.category-bar');
    if (categoryBar) {
      var catHtml =
        '<button type="button" class="pill' + (ui.category === '__ALL__' ? ' active' : '') + '" data-action="select-category" data-category="__ALL__">' +
          esc(tr('register.allCategories', 'All', 'Tout')) +
        '</button>';

      for (var c = 0; c < categories.length; c++) {
        var cat = categories[c];
        var isActive = ui.category === cat;
        catHtml +=
          '<button type="button" class="pill' + (isActive ? ' active' : '') + '" data-action="select-category" data-category="' + esc(cat) + '">' +
            esc(cat) +
          '</button>';
      }
      categoryBar.innerHTML = catHtml;
    }

    // 3. Filter and render article tiles
    var query = (ui.search || '').trim().toLowerCase();
    var filtered = articles.filter(function (a) {
      if (ui.category !== '__ALL__' && (a.category || '').trim() !== ui.category) {
        return false;
      }
      if (query) {
        var hay = ((a.name || '') + ' ' + (a.category || '')).toLowerCase();
        return hay.indexOf(query) !== -1;
      }
      return true;
    });

    var gridEl = layout.querySelector('.article-grid');
    if (gridEl) {
      var gridHtml = '';
      var soldOutLabel = tr('register.soldOut', 'Sold out', 'Épuisé');

      for (var i = 0; i < filtered.length; i++) {
        var art = filtered[i];
        var qtyInCart = getArticleQtyInCart(pid, art.id);
        var remaining = getRemainingStock(art, pid);
        var isSoldOut = Boolean(art.stockEnabled && remaining <= 0);
        var tileColor = safeCssColor(art.color);

        var classes = 'article-tile';
        if (qtyInCart > 0) classes += ' in-cart';
        if (isSoldOut) classes += ' sold-out';

        var hasImage = (art.imageType === 'dataurl' || art.imageType === 'url') && art.imageValue;
        var mediaHtml = hasImage
          ? '<div class="article-tile-media"><img src="' + esc(art.imageValue) + '" alt="' + esc(art.name) + '" loading="lazy" draggable="false" /></div>'
          : '<div class="article-tile-media" aria-hidden="true">' + esc(art.imageValue || '🏷️') + '</div>';

        var qtyBadgeHtml = qtyInCart > 0
          ? '<span class="article-tile-qty-badge">&times;' + qtyInCart + '</span>'
          : '';

        var stockBadgeHtml = '';
        if (art.stockEnabled) {
          var stockText = remaining <= 0
            ? soldOutLabel
            : tr('register.leftInStock', '{count} left', '{count} restant(s)', { count: remaining });
          stockBadgeHtml = '<span class="article-tile-stock-badge">' + esc(stockText) + '</span>';
        }

        gridHtml +=
          '<button type="button" class="' + classes + '" style="--tile-color:' + esc(tileColor) + ';" data-action="add-article" data-article-id="' + esc(art.id) + '">' +
            qtyBadgeHtml +
            stockBadgeHtml +
            mediaHtml +
            '<div class="article-tile-body">' +
              '<span class="article-tile-name">' + esc(art.name) + '</span>' +
              '<span class="article-tile-price">' + esc(fmtMoney(art.priceCents, currency)) + '</span>' +
            '</div>' +
          '</button>';
      }

      // Dedicated "+ Custom Amount" tile at the end (when search is empty)
      if (!query) {
        gridHtml +=
          '<button type="button" class="article-tile custom-tile" data-action="custom-amount">' +
            '<div class="article-tile-media" aria-hidden="true">' + icon('plus', 32) + '</div>' +
            '<div class="article-tile-body">' +
              '<span class="article-tile-name">' + esc(tr('register.customAmount', 'Custom Amount', 'Montant libre')) + '</span>' +
              '<span class="article-tile-price">' + esc(tr('register.customAmountHint', 'Donation / Misc', 'Don / Divers')) + '</span>' +
            '</div>' +
          '</button>';
      }

      // Helpful quick card next to Custom Amount if the project has 0 articles yet
      if (articles.length === 0) {
        gridHtml +=
          '<div class="panel" style="grid-column:span 2;display:flex;flex-direction:column;justify-content:center;align-items:flex-start;gap:10px;min-height:158px;">' +
            '<div style="display:flex;align-items:center;gap:8px;font-weight:800;font-size:1rem;">' +
              icon('sparkles', 20) +
              '<span>' + esc(tr('register.quickAddArticle', 'Add First Article', 'Ajouter un premier article')) + '</span>' +
            '</div>' +
            '<p class="muted" style="font-size:0.88rem;">' +
              esc(tr('articles.empty', 'No articles yet. Add your first item to start selling!', 'Aucun article pour le moment. Ajoutez votre premier produit !')) +
            '</p>' +
            '<button type="button" class="btn btn-primary btn-sm" data-action="go-articles">' +
              icon('plus', 16) + ' ' + esc(tr('nav.articles', 'Articles', 'Articles')) +
            '</button>' +
          '</div>';
      } else if (filtered.length === 0 && query) {
        gridHtml +=
          '<div class="empty-state" style="grid-column:1 / -1;">' +
            icon('search', 32) +
            '<p>' + esc(tr('register.noSearchResults', 'No articles match "{query}"', 'Aucun article trouvé pour « {query} »', { query: ui.search })) + '</p>' +
            '<button type="button" class="btn btn-secondary btn-sm" data-action="clear-search">' +
              esc(tr('pay.clear', 'Clear', 'Effacer')) +
            '</button>' +
          '</div>';
      }

      gridEl.innerHTML = gridHtml;
    }

    // 4. Render cart sidebar
    var cartEl = layout.querySelector('.register-cart');
    if (cartEl) {
      cartEl.innerHTML = buildCartHtml(cart, held, currency);
    }
  }

  function buildCartHtml(cart, held, currency) {
    var totalCents = getCartTotalCents(cart);
    var itemCount = getCartItemCount(cart);
    var hasItems = cart.length > 0;
    var canPay = totalCents > 0;

    var heldBtnHtml = held.length > 0
      ? '<button type="button" class="held-orders-btn" data-action="open-held" title="' + esc(tr('register.heldOrders', 'Held Orders', 'Commandes en attente')) + '">' +
          icon('hold', 15) +
          '<span>' + esc(tr('register.holdOrder', 'Hold', 'En attente')) + '</span>' +
          '<span class="badge">' + held.length + '</span>' +
        '</button>'
      : '';

    var clearBtnHtml = hasItems
      ? '<button type="button" class="btn btn-ghost btn-sm" data-action="clear-cart" title="' + esc(tr('register.clearCart', 'Clear', 'Vider')) + '">' +
          icon('trash', 16) + ' ' + esc(tr('register.clearCart', 'Clear', 'Vider')) +
        '</button>'
      : '';

    var itemsHtml = '';
    if (!hasItems) {
      itemsHtml =
        '<div class="empty-state" style="flex:1 1 auto;">' +
          icon('cart', 40) +
          '<strong style="font-size:1rem;color:var(--text);">' + esc(tr('register.cartEmpty', 'Order is empty', 'Commande vide')) + '</strong>' +
          '<p style="font-size:0.88rem;max-width:230px;">' + esc(tr('register.cartEmptyHint', 'Tap any article on the left to add it to the order.', 'Touchez un article à gauche pour l’ajouter à la commande.')) + '</p>' +
        '</div>';
    } else {
      for (var i = 0; i < cart.length; i++) {
        var item = cart[i];
        var lineCents = item.unitPriceCents * item.qty;
        itemsHtml +=
          '<div class="cart-item" data-key="' + esc(item.key) + '">' +
            '<span class="cart-item-dot" style="--tile-color:' + esc(safeCssColor(item.color)) + ';"></span>' +
            '<div class="cart-item-info">' +
              '<div class="cart-item-name">' + esc(item.name) + '</div>' +
              '<div class="cart-item-unit">' + esc(fmtMoney(item.unitPriceCents, currency)) + '</div>' +
            '</div>' +
            '<div class="cart-item-qty">' +
              '<button type="button" class="qty-btn" data-action="qty-dec" data-key="' + esc(item.key) + '" aria-label="Decrease">&minus;</button>' +
              '<span class="qty-val">' + item.qty + '</span>' +
              '<button type="button" class="qty-btn" data-action="qty-inc" data-key="' + esc(item.key) + '" aria-label="Increase">+</button>' +
            '</div>' +
            '<div class="cart-item-sub">' + esc(fmtMoney(lineCents, currency)) + '</div>' +
            '<button type="button" class="cart-item-remove" data-action="remove-item" data-key="' + esc(item.key) + '" aria-label="Remove">' + icon('close', 16) + '</button>' +
          '</div>';
      }
    }

    return (
      '<div class="cart-header">' +
        '<div class="cart-title">' +
          '<span>' + esc(tr('register.cartTitle', 'Current Order', 'Commande en cours')) + '</span>' +
          (itemCount > 0 ? '<span class="badge">' + itemCount + '</span>' : '') +
        '</div>' +
        '<div class="cart-header-actions">' +
          heldBtnHtml +
          clearBtnHtml +
        '</div>' +
      '</div>' +
      '<div class="cart-items">' + itemsHtml + '</div>' +
      '<div class="cart-footer">' +
        '<div class="cart-total-row">' +
          '<span class="cart-total-label">' + esc(tr('register.total', 'Total', 'Total')) + '</span>' +
          '<span class="cart-total-value">' + esc(fmtMoney(totalCents, currency)) + '</span>' +
        '</div>' +
        '<div class="cart-pay-primary">' +
          '<button type="button" class="btn btn-cash" data-action="pay-cash"' + (canPay ? '' : ' disabled') + '>' +
            icon('cash', 22) + ' ' + esc(tr('register.payCash', 'Cash', 'Espèces')) +
          '</button>' +
          '<button type="button" class="btn btn-card" data-action="pay-card"' + (canPay ? '' : ' disabled') + '>' +
            icon('card', 22) + ' ' + esc(tr('register.payCard', 'Card', 'Carte')) +
          '</button>' +
        '</div>' +
        '<div class="cart-pay-secondary">' +
          '<button type="button" class="btn btn-split" data-action="pay-split"' + (canPay ? '' : ' disabled') + '>' +
            icon('split', 17) + ' ' + esc(tr('register.paySplit', 'Split', 'Mixte')) +
          '</button>' +
          '<button type="button" class="btn btn-secondary" data-action="hold-order"' + (hasItems ? '' : ' disabled') + '>' +
            icon('hold', 17) + ' ' + esc(tr('register.holdOrder', 'Hold', 'En attente')) +
          '</button>' +
        '</div>' +
      '</div>'
    );
  }

  // --- Single Delegated Event Binding on #view-register ---

  function bindRegisterDelegation(container) {
    if (container.dataset.registerBound === '1') return;
    container.dataset.registerBound = '1';

    container.addEventListener('click', function (e) {
      var target = e.target.closest('[data-action]');
      if (!target || !container.contains(target)) return;
      if (target.disabled) return;

      var action = target.getAttribute('data-action');
      var pid = getActiveProjectId();

      switch (action) {
        case 'select-category': {
          if (!pid) return;
          var ui = getUiState(pid);
          ui.category = target.getAttribute('data-category') || '__ALL__';
          playSound('tap');
          render();
          break;
        }
        case 'clear-search': {
          if (!pid) return;
          var uiState = getUiState(pid);
          uiState.search = '';
          var input = container.querySelector('.search-input');
          if (input) {
            input.value = '';
            input.focus();
          }
          render();
          break;
        }
        case 'add-article': {
          addArticleToCart(target.getAttribute('data-article-id'));
          break;
        }
        case 'custom-amount': {
          playSound('tap');
          openCustomAmountModal();
          break;
        }
        case 'go-articles': {
          playSound('tap');
          var app = getApp();
          if (typeof app.switchView === 'function') app.switchView('articles');
          break;
        }
        case 'qty-dec': {
          adjustCartItemQty(target.getAttribute('data-key'), -1);
          break;
        }
        case 'qty-inc': {
          adjustCartItemQty(target.getAttribute('data-key'), 1);
          break;
        }
        case 'remove-item': {
          removeCartItem(target.getAttribute('data-key'));
          break;
        }
        case 'clear-cart': {
          playSound('tap');
          clearCart();
          break;
        }
        case 'hold-order': {
          holdCurrentOrder();
          break;
        }
        case 'open-held': {
          playSound('tap');
          openHeldOrdersModal();
          break;
        }
        case 'pay-cash': {
          playSound('tap');
          openPaymentModal('cash');
          break;
        }
        case 'pay-card': {
          playSound('tap');
          openPaymentModal('card');
          break;
        }
        case 'pay-split': {
          playSound('tap');
          openPaymentModal('split');
          break;
        }
      }
    });

    container.addEventListener('input', function (e) {
      if (e.target && e.target.classList.contains('search-input')) {
        var pid = getActiveProjectId();
        if (!pid) return;
        var ui = getUiState(pid);
        ui.search = e.target.value;
        render();
      }
    });
  }

  // --- Shared Tactile Numpad HTML Builder ---

  function buildNumpadHtml() {
    var decLabel = getLang() === 'fr' ? ',' : '.';
    var keys = [
      { key: '7', label: '7' },
      { key: '8', label: '8' },
      { key: '9', label: '9' },
      { key: '4', label: '4' },
      { key: '5', label: '5' },
      { key: '6', label: '6' },
      { key: '1', label: '1' },
      { key: '2', label: '2' },
      { key: '3', label: '3' },
      { key: '.', label: decLabel },
      { key: '0', label: '0' },
      { key: 'backspace', label: '⌫' },
      { key: 'C', label: esc(tr('pay.clear', 'Clear', 'Effacer')), span: 2 },
      { key: '00', label: '00' }
    ];

    var html = '<div class="numpad">';
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      var extraStyle = k.span ? ' style="grid-column:span ' + k.span + ';font-size:1rem;"' : '';
      html += '<button type="button" class="numpad-btn" data-numpad="' + esc(k.key) + '"' + extraStyle + '>' + k.label + '</button>';
    }
    html += '</div>';
    return html;
  }

  // --- Held Orders Modal ---

  function openHeldOrdersModal() {
    var pid = getActiveProjectId();
    if (!pid) return;

    var held = getHeldOrders(pid);
    var currency = getActiveCurrency();
    var i18n = getI18n();

    var listHtml = '';
    if (held.length === 0) {
      listHtml =
        '<div class="empty-state">' +
          icon('hold', 34) +
          '<p>' + esc(tr('register.noHeldOrders', 'No held orders.', 'Aucune commande en attente.')) + '</p>' +
        '</div>';
    } else {
      listHtml = '<div class="tx-list">';
      for (var i = 0; i < held.length; i++) {
        var order = held[i];
        var timeStr = typeof i18n.formatTime === 'function'
          ? i18n.formatTime(order.createdAt)
          : new Date(order.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        var summary = order.items.map(function (it) {
          return it.qty + '× ' + it.name;
        }).join(', ');

        listHtml +=
          '<div class="tx-row">' +
            '<div class="tx-top">' +
              '<span>' + esc(timeStr) + ' &middot; ' + esc(tr('register.itemsCount', '{count} items', '{count} articles', { count: getCartItemCount(order.items) })) + '</span>' +
              '<strong>' + esc(fmtMoney(order.totalCents, currency)) + '</strong>' +
            '</div>' +
            '<div class="tx-items-summary">' + esc(summary) + '</div>' +
            '<div class="tx-meta" style="justify-content:flex-end;margin-top:4px;">' +
              '<button type="button" class="btn btn-ghost btn-sm" data-hold-action="delete" data-hold-id="' + esc(order.id) + '">' +
                icon('trash', 15) + ' ' + esc(tr('register.deleteHeld', 'Discard', 'Supprimer')) +
              '</button>' +
              '<button type="button" class="btn btn-primary btn-sm" data-hold-action="resume" data-hold-id="' + esc(order.id) + '">' +
                icon('undo', 15) + ' ' + esc(tr('register.resumeOrder', 'Resume', 'Reprendre')) +
              '</button>' +
            '</div>' +
          '</div>';
      }
      listHtml += '</div>';
    }

    var html =
      '<div class="modal-header">' +
        '<h2 class="modal-title">' + icon('hold', 20) + ' ' + esc(tr('register.heldOrders', 'Held Orders', 'Commandes en attente')) + ' <span class="badge">' + held.length + '</span></h2>' +
        '<button type="button" class="modal-close" data-modal-close aria-label="' + esc(tr('common.close', 'Close', 'Fermer')) + '">' + icon('close', 18) + '</button>' +
      '</div>' +
      '<div class="modal-body">' + listHtml + '</div>' +
      '<div class="modal-footer">' +
        '<button type="button" class="btn btn-secondary" data-modal-close>' + esc(tr('common.close', 'Close', 'Fermer')) + '</button>' +
      '</div>';

    openModalMounted(html, 'md', function (modalEl) {
      modalEl.addEventListener('click', function (e) {
        var btn = e.target.closest('[data-hold-action]');
        if (!btn) return;
        var act = btn.getAttribute('data-hold-action');
        var hid = btn.getAttribute('data-hold-id');
        if (act === 'resume') resumeHeldOrder(hid);
        else if (act === 'delete') deleteHeldOrder(hid);
      });
    });
  }

  // --- Custom Amount / Donation Modal ---

  function openCustomAmountModal() {
    var app = getApp();
    var currency = getActiveCurrency();
    var isFr = getLang() === 'fr';
    var rawAmount = '';

    var labelPresets = isFr
      ? [
          { emoji: '❤️', label: 'Don' },
          { emoji: '🏫', label: 'Soutien école' },
          { emoji: '🎁', label: 'Article divers' },
          { emoji: '🎟️', label: 'Tombola' }
        ]
      : [
          { emoji: '❤️', label: 'Donation' },
          { emoji: '🏫', label: 'School support' },
          { emoji: '🎁', label: 'Misc item' },
          { emoji: '🎟️', label: 'Raffle' }
        ];

    var amountPresets = [100, 200, 500, 1000, 2000, 5000];

    var presetLabelsHtml = labelPresets.map(function (p) {
      return '<button type="button" class="pill" data-custom-label="' + esc(p.label) + '">' +
        '<span>' + esc(p.emoji) + '</span><span>' + esc(p.label) + '</span>' +
      '</button>';
    }).join('');

    var presetAmountsHtml = amountPresets.map(function (cents) {
      return '<button type="button" class="quick-cash-btn" data-custom-amount="' + cents + '">' +
        esc(fmtMoney(cents, currency)) +
      '</button>';
    }).join('');

    var addBaseLabel = tr('register.addToCart', 'Add to Order', 'Ajouter au panier');

    var html =
      '<div class="modal-header">' +
        '<h2 class="modal-title">' + icon('sparkles', 20) + ' ' + esc(tr('register.addCustom', 'Add Custom Amount', 'Ajouter un montant libre / Don')) + '</h2>' +
        '<button type="button" class="modal-close" data-modal-close aria-label="' + esc(tr('common.close', 'Close', 'Fermer')) + '">' + icon('close', 18) + '</button>' +
      '</div>' +
      '<div class="modal-body">' +
        '<div class="pay-layout">' +
          '<div style="display:flex;flex-direction:column;gap:14px;">' +
            '<div class="pay-received-box" style="text-align:center;">' +
              '<span class="pay-label">' + esc(tr('register.enterAmount', 'Enter amount', 'Montant sélectionné')) + '</span>' +
              '<span id="custom-amount-display" class="num">' + esc(fmtMoney(0, currency)) + '</span>' +
            '</div>' +
            '<div>' +
              '<div class="form-label" style="margin-bottom:8px;">' + esc(isFr ? 'Montants rapides' : 'Quick amounts') + '</div>' +
              '<div class="quick-cash-grid">' + presetAmountsHtml + '</div>' +
            '</div>' +
            '<div class="form-group" style="margin-bottom:0;">' +
              '<div class="form-label" style="margin-bottom:8px;">' + esc(isFr ? 'Motif rapide (optionnel)' : 'Quick label (optional)') + '</div>' +
              '<div class="custom-preset-chips" id="custom-label-chips">' + presetLabelsHtml + '</div>' +
              '<input id="custom-item-label" type="text" class="form-input" style="margin-top:8px;" maxlength="60" placeholder="' + esc(tr('register.customLabelPlaceholder', 'Or type another label…', 'Ou saisir un autre libellé…')) + '" autocomplete="off" />' +
            '</div>' +
          '</div>' +
          '<div style="display:flex;flex-direction:column;gap:10px;justify-content:center;">' +
            '<div class="form-label" style="margin-bottom:0;">' + esc(isFr ? 'Ou taper un montant exact' : 'Or enter exact amount') + '</div>' +
            buildNumpadHtml() +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="modal-footer">' +
        '<button type="button" class="btn btn-secondary btn-lg" data-modal-close>' + esc(tr('common.cancel', 'Cancel', 'Annuler')) + '</button>' +
        '<button type="button" class="btn btn-primary btn-lg" id="btn-add-custom-item" disabled>' +
          icon('plus', 18) + ' <span id="btn-add-custom-label">' + esc(addBaseLabel) + '</span>' +
        '</button>' +
      '</div>';

    openModalMounted(html, 'lg', function (modalEl) {
      var labelInput = modalEl.querySelector('#custom-item-label');
      var labelChips = modalEl.querySelector('#custom-label-chips');
      var displayEl = modalEl.querySelector('#custom-amount-display');
      var addBtn = modalEl.querySelector('#btn-add-custom-item');
      var addBtnLabel = modalEl.querySelector('#btn-add-custom-label');

      function syncLabelChips() {
        var val = (labelInput && labelInput.value || '').trim().toLowerCase();
        if (!labelChips) return;
        labelChips.querySelectorAll('[data-custom-label]').forEach(function (chip) {
          var target = (chip.getAttribute('data-custom-label') || '').toLowerCase();
          chip.classList.toggle('active', Boolean(val) && val === target);
        });
      }

      function updateDisplay() {
        var cents = parseNumpadToCents(rawAmount);
        displayEl.innerHTML = formatRawAmountPreview(rawAmount, currency);
        addBtn.disabled = cents <= 0;
        if (addBtnLabel) {
          addBtnLabel.textContent = cents > 0
            ? addBaseLabel + ' · ' + fmtMoney(cents, currency)
            : addBaseLabel;
        }
        modalEl.querySelectorAll('[data-custom-amount]').forEach(function (btn) {
          var presetVal = parseInt(btn.getAttribute('data-custom-amount'), 10);
          btn.classList.toggle('exact-btn', presetVal === cents);
        });
      }

      function submitCustom() {
        var cents = parseNumpadToCents(rawAmount);
        if (cents <= 0) return;
        var label = labelInput ? labelInput.value.trim() : '';
        clearModalKeyHandler();
        if (typeof app.closeModal === 'function') app.closeModal();
        addCustomItemToCart(label, cents);
      }

      if (labelInput) {
        labelInput.addEventListener('input', syncLabelChips);
      }

      modalEl.addEventListener('click', function (e) {
        var presetAmtBtn = e.target.closest('[data-custom-amount]');
        if (presetAmtBtn) {
          var presetCents = parseInt(presetAmtBtn.getAttribute('data-custom-amount'), 10) || 0;
          rawAmount = centsToNumpadRaw(presetCents);
          playSound('tap');
          updateDisplay();
          return;
        }
        var presetLabelBtn = e.target.closest('[data-custom-label]');
        if (presetLabelBtn) {
          var lbl = presetLabelBtn.getAttribute('data-custom-label') || '';
          if (labelInput) {
            labelInput.value = (labelInput.value.trim() === lbl) ? '' : lbl;
          }
          playSound('tap');
          syncLabelChips();
          return;
        }
        var numBtn = e.target.closest('[data-numpad]');
        if (numBtn) {
          rawAmount = applyNumpadKey(rawAmount, numBtn.getAttribute('data-numpad'));
          playSound('tap');
          updateDisplay();
          return;
        }
        if (e.target.closest('#btn-add-custom-item')) {
          submitCustom();
        }
      });

      setModalKeyHandler(function (e) {
        var inTextInput = document.activeElement === labelInput;
        if (e.key === 'Escape') {
          e.preventDefault();
          clearModalKeyHandler();
          if (typeof app.closeModal === 'function') app.closeModal();
          return;
        }
        if (e.key === 'Enter') {
          if (parseNumpadToCents(rawAmount) > 0) {
            e.preventDefault();
            submitCustom();
          }
          return;
        }
        if (inTextInput) return;

        if (/^[0-9]$/.test(e.key) || e.key === '.' || e.key === ',') {
          e.preventDefault();
          rawAmount = applyNumpadKey(rawAmount, e.key);
          playSound('tap');
          updateDisplay();
        } else if (e.key === 'Backspace') {
          e.preventDefault();
          rawAmount = applyNumpadKey(rawAmount, 'backspace');
          playSound('tap');
          updateDisplay();
        } else if (e.key === 'Delete' || e.key === 'c' || e.key === 'C') {
          e.preventDefault();
          rawAmount = '';
          playSound('tap');
          updateDisplay();
        }
      });
    });
  }

  // --- Payment Modal (Cash / Card / Split) ---

  function openPaymentModal(method) {
    var project = getActiveProject();
    if (!project) return;

    var cart = getCart(project.id);
    var totalCents = getCartTotalCents(cart);
    if (totalCents <= 0) return;

    var currency = getActiveCurrency();
    var mode = (method === 'card' || method === 'split') ? method : 'cash';

    if (mode === 'cash') {
      openCashPaymentModal(project, cart, totalCents, currency);
    } else if (mode === 'card') {
      openCardPaymentModal(project, cart, totalCents, currency);
    } else {
      openSplitPaymentModal(project, cart, totalCents, currency);
    }
  }

  function openCashPaymentModal(project, cart, totalCents, currency) {
    var app = getApp();
    var rawReceived = '';
    var isSubmitting = false;

    var quickAmounts = getQuickCashAmounts(totalCents, currency);
    var quickBtnsHtml = quickAmounts.map(function (q) {
      if (q.isExact) {
        return (
          '<button type="button" class="quick-cash-btn exact-btn" data-quick-cents="' + q.cents + '">' +
            esc(tr('pay.exact', 'Exact', 'Appoint')) + ' ' + esc(fmtMoney(q.cents, currency)) +
          '</button>'
        );
      }
      return (
        '<button type="button" class="quick-cash-btn" data-quick-cents="' + q.cents + '">' +
          esc(fmtMoney(q.cents, currency)) +
        '</button>'
      );
    }).join('');

    var html =
      '<div class="modal-header">' +
        '<h2 class="modal-title">' + icon('cash', 22) + ' ' + esc(tr('pay.cashTitle', 'Cash Payment', 'Paiement en espèces')) + '</h2>' +
        '<button type="button" class="modal-close" data-modal-close aria-label="' + esc(tr('common.close', 'Close', 'Fermer')) + '">' + icon('close', 18) + '</button>' +
      '</div>' +
      '<div class="modal-body">' +
        '<div class="pay-layout">' +
          '<div style="display:flex;flex-direction:column;gap:12px;">' +
            '<div class="pay-due-box">' +
              '<span class="pay-label">' + esc(tr('pay.totalDue', 'Total Due', 'Total à payer')) + '</span>' +
              '<span class="pay-amount-huge">' + esc(fmtMoney(totalCents, currency)) + '</span>' +
            '</div>' +
            '<div class="pay-received-box">' +
              '<span class="pay-label">' + esc(tr('pay.cashReceived', 'Cash Received', 'Espèces reçues')) + '</span>' +
              '<span id="pay-cash-received" class="num">' + esc(fmtMoney(0, currency)) + '</span>' +
            '</div>' +
            '<div class="pay-change-box short" id="pay-change-box"></div>' +
            '<input type="text" id="pay-note-input" class="form-input" maxlength="120" placeholder="' + esc(tr('pay.notePlaceholder', 'Optional order note…', 'Note optionnelle…')) + '" />' +
          '</div>' +
          '<div style="display:flex;flex-direction:column;gap:12px;">' +
            '<div class="quick-cash-grid">' + quickBtnsHtml + '</div>' +
            buildNumpadHtml() +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="modal-footer">' +
        '<button type="button" class="btn btn-secondary btn-lg" data-modal-close>' + esc(tr('common.cancel', 'Cancel', 'Annuler')) + '</button>' +
        '<button type="button" class="btn btn-cash btn-xl" id="btn-confirm-cash" disabled>' +
          icon('check', 22) + ' ' + esc(tr('pay.confirmCash', 'Complete Cash Sale', 'Valider en espèces')) +
        '</button>' +
      '</div>';

    openModalMounted(html, 'lg', function (modalEl) {
      var receivedEl = modalEl.querySelector('#pay-cash-received');
      var changeBoxEl = modalEl.querySelector('#pay-change-box');
      var confirmBtn = modalEl.querySelector('#btn-confirm-cash');
      var noteInput = modalEl.querySelector('#pay-note-input');

      function updateCashUi() {
        var receivedCents = parseNumpadToCents(rawReceived);
        receivedEl.innerHTML = formatRawAmountPreview(rawReceived, currency);

        if (receivedCents >= totalCents) {
          var changeCents = receivedCents - totalCents;
          changeBoxEl.className = 'pay-change-box ready';
          var breakdownHtml = changeCents > 0 ? renderBreakdownChipsHtml(changeCents, currency) : '';
          changeBoxEl.innerHTML =
            '<span class="pay-label">' + esc(tr('pay.changeToGive', 'Change to Give', 'Monnaie à rendre')) + '</span>' +
            '<span class="pay-change-amount">' + esc(fmtMoney(changeCents, currency)) + '</span>' +
            breakdownHtml;
          confirmBtn.disabled = false;
        } else {
          var shortCents = totalCents - receivedCents;
          changeBoxEl.className = 'pay-change-box short';
          changeBoxEl.innerHTML =
            '<span class="pay-label">' + esc(tr('pay.stillNeeded', 'Still Needed', 'Reste à percevoir')) + '</span>' +
            '<span class="pay-change-amount">' + esc(fmtMoney(shortCents, currency)) + '</span>';
          confirmBtn.disabled = true;
        }
      }

      function submitCash() {
        if (isSubmitting) return;
        var receivedCents = parseNumpadToCents(rawReceived);
        if (receivedCents < totalCents) return;
        isSubmitting = true;
        confirmBtn.disabled = true;

        var changeCents = receivedCents - totalCents;
        var note = noteInput ? noteInput.value.trim() : '';

        finalizeSale({
          project: project,
          cart: cart,
          currency: currency,
          method: 'cash',
          totalCents: totalCents,
          cashTenderedCents: receivedCents,
          cashAppliedCents: totalCents,
          cardAppliedCents: 0,
          changeGivenCents: changeCents,
          note: note
        }, modalEl).catch(function () {
          isSubmitting = false;
          updateCashUi();
        });
      }

      updateCashUi();

      modalEl.addEventListener('click', function (e) {
        var qBtn = e.target.closest('[data-quick-cents]');
        if (qBtn) {
          var qCents = parseInt(qBtn.getAttribute('data-quick-cents'), 10) || 0;
          rawReceived = centsToNumpadRaw(qCents);
          playSound('tap');
          updateCashUi();
          return;
        }

        var numBtn = e.target.closest('[data-numpad]');
        if (numBtn) {
          rawReceived = applyNumpadKey(rawReceived, numBtn.getAttribute('data-numpad'));
          playSound('tap');
          updateCashUi();
          return;
        }

        if (e.target.closest('#btn-confirm-cash')) {
          submitCash();
        }
      });

      setModalKeyHandler(function (e) {
        var inNote = document.activeElement === noteInput;
        if (e.key === 'Escape') {
          e.preventDefault();
          clearModalKeyHandler();
          if (typeof app.closeModal === 'function') app.closeModal();
          return;
        }
        if (e.key === 'Enter') {
          if (!inNote && parseNumpadToCents(rawReceived) >= totalCents) {
            e.preventDefault();
            submitCash();
          }
          return;
        }
        if (inNote) return;

        if (/^[0-9]$/.test(e.key) || e.key === '.' || e.key === ',') {
          e.preventDefault();
          rawReceived = applyNumpadKey(rawReceived, e.key);
          playSound('tap');
          updateCashUi();
        } else if (e.key === 'Backspace') {
          e.preventDefault();
          rawReceived = applyNumpadKey(rawReceived, 'backspace');
          playSound('tap');
          updateCashUi();
        } else if (e.key === 'Delete' || e.key === 'c' || e.key === 'C') {
          e.preventDefault();
          rawReceived = '';
          playSound('tap');
          updateCashUi();
        }
      });
    });
  }

  function openCardPaymentModal(project, cart, totalCents, currency) {
    var app = getApp();
    var isSubmitting = false;

    var html =
      '<div class="modal-header">' +
        '<h2 class="modal-title">' + icon('card', 22) + ' ' + esc(tr('pay.cardTitle', 'Card Payment', 'Paiement par carte')) + '</h2>' +
        '<button type="button" class="modal-close" data-modal-close aria-label="' + esc(tr('common.close', 'Close', 'Fermer')) + '">' + icon('close', 18) + '</button>' +
      '</div>' +
      '<div class="modal-body" style="display:flex;flex-direction:column;gap:14px;">' +
        '<div class="card-terminal-box">' +
          icon('card', 36) +
          '<span class="pay-label" style="color:#1e40af;">' + esc(tr('pay.totalDue', 'Total Due', 'Total à payer')) + '</span>' +
          '<div class="card-terminal-amount">' + esc(fmtMoney(totalCents, currency)) + '</div>' +
          '<p style="font-size:0.94rem;font-weight:600;max-width:380px;">' + esc(tr('pay.terminalPrompt', 'Process payment on your card reader, then confirm below.', 'Encaissez sur le terminal de paiement, puis confirmez ci-dessous.')) + '</p>' +
        '</div>' +
        '<input type="text" id="pay-note-input" class="form-input" maxlength="120" placeholder="' + esc(tr('pay.notePlaceholder', 'Optional order note…', 'Note optionnelle…')) + '" />' +
      '</div>' +
      '<div class="modal-footer">' +
        '<button type="button" class="btn btn-secondary btn-lg" data-modal-close>' + esc(tr('common.cancel', 'Cancel', 'Annuler')) + '</button>' +
        '<button type="button" class="btn btn-card btn-xl" id="btn-confirm-card">' +
          icon('check', 22) + ' ' + esc(tr('pay.confirmCard', 'Confirm Card Paid', 'Confirmer paiement carte')) +
        '</button>' +
      '</div>';

    openModalMounted(html, 'md', function (modalEl) {
      var confirmBtn = modalEl.querySelector('#btn-confirm-card');
      var noteInput = modalEl.querySelector('#pay-note-input');

      function submitCard() {
        if (isSubmitting) return;
        isSubmitting = true;
        confirmBtn.disabled = true;

        var note = noteInput ? noteInput.value.trim() : '';
        finalizeSale({
          project: project,
          cart: cart,
          currency: currency,
          method: 'card',
          totalCents: totalCents,
          cashTenderedCents: 0,
          cashAppliedCents: 0,
          cardAppliedCents: totalCents,
          changeGivenCents: 0,
          note: note
        }, modalEl).catch(function () {
          isSubmitting = false;
          confirmBtn.disabled = false;
        });
      }

      confirmBtn.addEventListener('click', submitCard);

      setModalKeyHandler(function (e) {
        var inNote = document.activeElement === noteInput;
        if (e.key === 'Escape') {
          e.preventDefault();
          clearModalKeyHandler();
          if (typeof app.closeModal === 'function') app.closeModal();
        } else if (e.key === 'Enter' && !inNote) {
          e.preventDefault();
          submitCard();
        }
      });
    });
  }

  function openSplitPaymentModal(project, cart, totalCents, currency) {
    var app = getApp();
    var rawCashPortion = '';
    var isSubmitting = false;

    var quickPortions = getQuickSplitCashAmounts(totalCents);
    var quickHtml = quickPortions.length > 0
      ? '<div class="quick-cash-grid">' + quickPortions.map(function (c) {
          return '<button type="button" class="quick-cash-btn" data-quick-cents="' + c + '">' + esc(fmtMoney(c, currency)) + '</button>';
        }).join('') + '</div>'
      : '';

    var html =
      '<div class="modal-header">' +
        '<h2 class="modal-title">' + icon('split', 22) + ' ' + esc(tr('pay.splitTitle', 'Split Payment (Cash + Card)', 'Paiement mixte (Espèces + Carte)')) + '</h2>' +
        '<button type="button" class="modal-close" data-modal-close aria-label="' + esc(tr('common.close', 'Close', 'Fermer')) + '">' + icon('close', 18) + '</button>' +
      '</div>' +
      '<div class="modal-body">' +
        '<div class="pay-layout">' +
          '<div style="display:flex;flex-direction:column;gap:12px;">' +
            '<div class="pay-due-box">' +
              '<span class="pay-label">' + esc(tr('pay.totalDue', 'Total Due', 'Total à payer')) + '</span>' +
              '<span class="pay-amount-huge">' + esc(fmtMoney(totalCents, currency)) + '</span>' +
            '</div>' +
            '<div class="pay-received-box">' +
              '<span class="pay-label">' + esc(tr('pay.cashPortion', 'Cash Portion', 'Part en espèces')) + '</span>' +
              '<span id="split-cash-amount" class="num">' + esc(fmtMoney(0, currency)) + '</span>' +
            '</div>' +
            '<div class="card-terminal-box" id="split-card-box" style="padding:16px 18px;gap:6px;">' +
              '<span class="pay-label" style="color:#1e40af;">' + esc(tr('pay.cardRemaining', 'Remaining on Card', 'Reste par carte')) + '</span>' +
              '<span class="pay-change-amount num" id="split-card-amount" style="color:#1d4ed8;">' + esc(fmtMoney(totalCents, currency)) + '</span>' +
              '<span id="split-hint" style="font-size:0.84rem;font-weight:700;"></span>' +
            '</div>' +
            '<input type="text" id="pay-note-input" class="form-input" maxlength="120" placeholder="' + esc(tr('pay.notePlaceholder', 'Optional order note…', 'Note optionnelle…')) + '" />' +
          '</div>' +
          '<div style="display:flex;flex-direction:column;gap:12px;">' +
            quickHtml +
            buildNumpadHtml() +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="modal-footer">' +
        '<button type="button" class="btn btn-secondary btn-lg" data-modal-close>' + esc(tr('common.cancel', 'Cancel', 'Annuler')) + '</button>' +
        '<button type="button" class="btn btn-primary btn-xl" id="btn-confirm-split" disabled>' +
          icon('check', 22) + ' ' + esc(tr('pay.confirmSplit', 'Complete Split Sale', 'Valider paiement mixte')) +
        '</button>' +
      '</div>';

    openModalMounted(html, 'lg', function (modalEl) {
      var cashAmtEl = modalEl.querySelector('#split-cash-amount');
      var cardAmtEl = modalEl.querySelector('#split-card-amount');
      var hintEl = modalEl.querySelector('#split-hint');
      var confirmBtn = modalEl.querySelector('#btn-confirm-split');
      var noteInput = modalEl.querySelector('#pay-note-input');

      function updateSplitUi() {
        var cashPortion = parseNumpadToCents(rawCashPortion);
        var cardPortion = totalCents - cashPortion;
        var valid = cashPortion > 0 && cashPortion < totalCents;

        cashAmtEl.innerHTML = formatRawAmountPreview(rawCashPortion, currency);

        if (cashPortion >= totalCents) {
          cardAmtEl.textContent = fmtMoney(0, currency);
          hintEl.textContent = tr('pay.cashExceedsTotal', 'Cash portion covers the full total — use Cash payment instead.', 'Le montant espèces couvre déjà le total — utilisez le paiement Espèces.');
          hintEl.style.color = 'var(--danger)';
        } else if (cashPortion <= 0) {
          cardAmtEl.textContent = fmtMoney(totalCents, currency);
          hintEl.textContent = tr('register.enterAmount', 'Enter amount', 'Saisir le montant');
          hintEl.style.color = '#1e40af';
        } else {
          cardAmtEl.textContent = fmtMoney(cardPortion, currency);
          hintEl.textContent = tr('pay.terminalPrompt', 'Process payment on your card reader, then confirm below.', 'Encaissez sur le terminal de paiement, puis confirmez ci-dessous.');
          hintEl.style.color = '#1e40af';
        }

        confirmBtn.disabled = !valid;
      }

      function submitSplit() {
        if (isSubmitting) return;
        var cashPortion = parseNumpadToCents(rawCashPortion);
        if (cashPortion <= 0 || cashPortion >= totalCents) return;
        isSubmitting = true;
        confirmBtn.disabled = true;

        var cardPortion = totalCents - cashPortion;
        var note = noteInput ? noteInput.value.trim() : '';

        finalizeSale({
          project: project,
          cart: cart,
          currency: currency,
          method: 'split',
          totalCents: totalCents,
          cashTenderedCents: cashPortion,
          cashAppliedCents: cashPortion,
          cardAppliedCents: cardPortion,
          changeGivenCents: 0,
          note: note
        }, modalEl).catch(function () {
          isSubmitting = false;
          updateSplitUi();
        });
      }

      updateSplitUi();

      modalEl.addEventListener('click', function (e) {
        var qBtn = e.target.closest('[data-quick-cents]');
        if (qBtn) {
          var qCents = parseInt(qBtn.getAttribute('data-quick-cents'), 10) || 0;
          rawCashPortion = centsToNumpadRaw(qCents);
          playSound('tap');
          updateSplitUi();
          return;
        }

        var numBtn = e.target.closest('[data-numpad]');
        if (numBtn) {
          rawCashPortion = applyNumpadKey(rawCashPortion, numBtn.getAttribute('data-numpad'));
          playSound('tap');
          updateSplitUi();
          return;
        }

        if (e.target.closest('#btn-confirm-split')) {
          submitSplit();
        }
      });

      setModalKeyHandler(function (e) {
        var inNote = document.activeElement === noteInput;
        if (e.key === 'Escape') {
          e.preventDefault();
          clearModalKeyHandler();
          if (typeof app.closeModal === 'function') app.closeModal();
          return;
        }
        if (e.key === 'Enter') {
          var cashPortion = parseNumpadToCents(rawCashPortion);
          if (!inNote && cashPortion > 0 && cashPortion < totalCents) {
            e.preventDefault();
            submitSplit();
          }
          return;
        }
        if (inNote) return;

        if (/^[0-9]$/.test(e.key) || e.key === '.' || e.key === ',') {
          e.preventDefault();
          rawCashPortion = applyNumpadKey(rawCashPortion, e.key);
          playSound('tap');
          updateSplitUi();
        } else if (e.key === 'Backspace') {
          e.preventDefault();
          rawCashPortion = applyNumpadKey(rawCashPortion, 'backspace');
          playSound('tap');
          updateSplitUi();
        } else if (e.key === 'Delete' || e.key === 'c' || e.key === 'C') {
          e.preventDefault();
          rawCashPortion = '';
          playSound('tap');
          updateSplitUi();
        }
      });
    });
  }

  // --- Finalize Transaction & Show Safety Completion Screen ---

  function finalizeSale(payload, modalEl) {
    var db = getDb();
    var i18n = getI18n();
    var app = getApp();

    var now = Date.now();
    var dateKey = typeof i18n.todayDateKey === 'function'
      ? i18n.todayDateKey()
      : new Date(now).toISOString().slice(0, 10);

    var itemsSnapshot = payload.cart.map(function (item) {
      var unit = Math.round(item.unitPriceCents) || 0;
      var qty = Math.round(item.qty) || 1;
      return {
        articleId: item.articleId || null,
        name: item.name,
        color: safeCssColor(item.color),
        unitPriceCents: unit,
        qty: qty,
        subtotalCents: unit * qty,
        isCustom: Boolean(item.isCustom)
      };
    });

    var getReceiptPromise = typeof db.getNextReceiptNumber === 'function'
      ? Promise.resolve(db.getNextReceiptNumber(payload.project.id, dateKey))
      : Promise.resolve(1);

    return getReceiptPromise.then(function (receiptNumber) {
      var tx = {
        projectId: payload.project.id,
        dateKey: dateKey,
        timestamp: now,
        receiptNumber: receiptNumber,
        items: itemsSnapshot,
        totalCents: payload.totalCents,
        paymentMethod: payload.method,
        // Fields persisted by db.js
        cashPaidCents: payload.cashTenderedCents,
        cardPaidCents: payload.cardAppliedCents,
        changeCents: payload.changeGivenCents,
        // Explicit breakdown fields for downstream consumers
        cashTenderedCents: payload.cashTenderedCents,
        cashAppliedCents: payload.cashAppliedCents,
        cardAppliedCents: payload.cardAppliedCents,
        changeGivenCents: payload.changeGivenCents,
        currency: payload.currency,
        note: payload.note || '',
        voided: false
      };

      var savePromise = typeof db.addTransaction === 'function'
        ? Promise.resolve(db.addTransaction(tx))
        : Promise.resolve(tx);

      return savePromise.then(function (saved) {
        var merged = Object.assign({}, tx, saved || {});
        // Decrement stock for stock-tracked articles
        var stockPromises = [];
        if (typeof db.adjustArticleStock === 'function') {
          for (var i = 0; i < itemsSnapshot.length; i++) {
            var it = itemsSnapshot[i];
            if (it.articleId) {
              var art = findArticleById(it.articleId);
              if (art && art.stockEnabled) {
                stockPromises.push(Promise.resolve(db.adjustArticleStock(it.articleId, -it.qty)));
              }
            }
          }
        }
        return Promise.all(stockPromises).then(function () {
          return merged;
        });
      });
    }).then(function (savedTx) {
      // Clear cart and refresh app state
      cartsByProject[payload.project.id] = [];

      var refreshPromise = typeof app.refreshData === 'function'
        ? Promise.resolve(app.refreshData())
        : Promise.resolve();

      return refreshPromise.then(function () {
        playSound('success');
        render();
        showSuccessScreen(modalEl, savedTx);
      });
    }).catch(function (err) {
      playSound('error');
      if (typeof app.toast === 'function') {
        app.toast(
          tr('register.saleError', 'Could not save sale. Please try again.', 'Impossible d’enregistrer la vente.'),
          'error'
        );
      }
      throw err;
    });
  }

  function showSuccessScreen(modalEl, tx) {
    var app = getApp();
    var currency = tx.currency || getActiveCurrency();
    var changeGiven = Math.max(0, Math.round(Number(tx.changeGivenCents != null ? tx.changeGivenCents : tx.changeCents) || 0));

    var methodBadgeClass = tx.paymentMethod === 'cash'
      ? 'tx-badge-cash'
      : (tx.paymentMethod === 'card' ? 'tx-badge-card' : 'tx-badge-split');

    var methodText = tx.paymentMethod === 'cash'
      ? tr('pay.paidByCash', 'Paid by Cash', 'Payé en espèces')
      : (tx.paymentMethod === 'card'
        ? tr('pay.paidByCard', 'Paid by Card', 'Payé par carte')
        : tr('pay.paidBySplit', 'Paid by Cash + Card', 'Payé en espèces + carte'));

    var changeBannerHtml = '';
    if (tx.paymentMethod === 'cash' && changeGiven > 0) {
      changeBannerHtml =
        '<div class="pay-success-change">' +
          '<span class="pay-label" style="color:#166534;">' + esc(tr('pay.changeToGive', 'Change to Give', 'Monnaie à rendre')) + '</span>' +
          '<span class="pay-change-amount">' + esc(fmtMoney(changeGiven, currency)) + '</span>' +
          renderBreakdownChipsHtml(changeGiven, currency) +
        '</div>';
    }

    var splitSummaryHtml = '';
    if (tx.paymentMethod === 'split') {
      splitSummaryHtml =
        '<div class="split-summary-row" style="width:100%;">' +
          '<span>' + esc(tr('register.payCash', 'Cash', 'Espèces')) + ': ' + esc(fmtMoney(tx.cashAppliedCents, currency)) + '</span>' +
          '<span>' + esc(tr('register.payCard', 'Card', 'Carte')) + ': ' + esc(fmtMoney(tx.cardAppliedCents, currency)) + '</span>' +
        '</div>';
    }

    var bodyHtml =
      '<div class="modal-body">' +
        '<div class="pay-success-screen">' +
          '<div class="pay-success-icon">' + icon('check', 38) + '</div>' +
          '<h2 style="font-size:1.6rem;font-weight:900;">' + esc(tr('pay.saleComplete', 'Sale Complete!', 'Vente enregistrée !')) + '</h2>' +
          '<div class="pay-success-meta">' +
            '<span class="badge" style="font-size:0.88rem;padding:5px 11px;">' + esc(tr('pay.receiptNo', 'Receipt #{number}', 'Ticket n°{number}', { number: tx.receiptNumber || 1 })) + '</span>' +
            '<span class="tx-badge ' + methodBadgeClass + '" style="font-size:0.84rem;padding:5px 11px;">' + esc(methodText) + '</span>' +
            '<strong class="num" style="font-size:1.15rem;color:var(--text);">' + esc(fmtMoney(tx.totalCents, currency)) + '</strong>' +
          '</div>' +
          changeBannerHtml +
          splitSummaryHtml +
          '<button type="button" class="btn btn-primary btn-xl btn-block" id="btn-new-sale" style="margin-top:6px;">' +
            esc(tr('pay.newSale', 'New Sale', 'Nouvelle vente')) +
          '</button>' +
        '</div>' +
      '</div>';

    // Replace modal contents in place — NEVER auto-close so cashier can hand over change calmly
    if (modalEl) {
      modalEl.classList.remove('modal-lg', 'modal-sm');
      modalEl.classList.add('modal-md');
      modalEl.innerHTML = bodyHtml;
    } else {
      openModalMounted(bodyHtml, 'md', function () {});
    }

    var newSaleBtn = document.getElementById('btn-new-sale');
    function closeSuccess() {
      clearModalKeyHandler();
      if (typeof app.closeModal === 'function') app.closeModal();
    }

    if (newSaleBtn) {
      newSaleBtn.addEventListener('click', closeSuccess);
      setTimeout(function () {
        try { newSaleBtn.focus(); } catch (_) {}
      }, 30);
    }

    setModalKeyHandler(function (e) {
      if (e.key === 'Enter' || e.key === 'Escape') {
        e.preventDefault();
        closeSuccess();
      }
    });
  }

  window.Caisse.register = {
    getCart: getCart,
    getHeldOrders: getHeldOrders,
    clearCart: clearCart,
    resetForProject: resetForProject,
    render: render,
    openCustomAmountModal: openCustomAmountModal,
    openPaymentModal: openPaymentModal,
    openHeldOrdersModal: openHeldOrdersModal
  };
})();
