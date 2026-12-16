(function () {
  'use strict';

  window.Caisse = window.Caisse || {};

  var filterState = {
    mode: 'day', // 'day' | 'all'
    dateKey: null,
    sortBy: 'subtotal' // 'subtotal' | 'qty' | 'name'
  };

  function getDeps() {
    return {
      i18n: window.Caisse.i18n,
      icons: window.Caisse.icons,
      audio: window.Caisse.audio,
      media: window.Caisse.media,
      db: window.Caisse.db,
      app: window.Caisse.app
    };
  }

  function ensureDateKey() {
    var i18n = window.Caisse.i18n;
    if (!filterState.dateKey) {
      filterState.dateKey = i18n && i18n.todayDateKey
        ? i18n.todayDateKey()
        : new Date().toISOString().slice(0, 10);
    }
    return filterState.dateKey;
  }

  function tr(key, en, fr, params) {
    var i18n = window.Caisse.i18n;
    if (i18n && typeof i18n.t === 'function') {
      var translated = i18n.t(key, params);
      if (translated && translated !== key) {
        return translated;
      }
    }
    var lang = i18n && typeof i18n.getLang === 'function' ? i18n.getLang() : 'en';
    var template = lang === 'fr' ? (fr || en) : en;
    if (!params) return template;
    return String(template).replace(/\{(\w+)\}/g, function (_, k) {
      return params[k] !== undefined ? String(params[k]) : '';
    });
  }

  function esc(str) {
    if (window.Caisse.media && typeof window.Caisse.media.escapeHtml === 'function') {
      return window.Caisse.media.escapeHtml(str);
    }
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function iconSvg(name, size) {
    var icons = window.Caisse.icons;
    if (icons && typeof icons.svg === 'function') {
      return icons.svg(name, size || 18);
    }
    return '';
  }

  function safeColor(color) {
    var c = String(color || '').trim();
    if (/^#[0-9a-fA-F]{3,8}$/.test(c)) return c;
    return '#64748b';
  }

  function money(cents, currency) {
    var i18n = window.Caisse.i18n;
    if (i18n && typeof i18n.formatMoney === 'function') {
      return i18n.formatMoney(cents || 0, currency || 'EUR');
    }
    return ((cents || 0) / 100).toFixed(2) + ' ' + (currency || 'EUR');
  }

  function getTxTimestamp(tx) {
    if (typeof tx.timestamp === 'number' && tx.timestamp > 0) return tx.timestamp;
    if (tx.createdAt) {
      var parsed = Date.parse(tx.createdAt);
      if (!isNaN(parsed)) return parsed;
    }
    return 0;
  }

  function getTxCashAppliedCents(tx) {
    if (typeof tx.cashAppliedCents === 'number' && tx.cashAppliedCents > 0) {
      return Math.round(tx.cashAppliedCents);
    }
    if (typeof tx.cashPaidCents === 'number' && tx.cashPaidCents > 0) {
      var ch = typeof tx.changeCents === 'number' ? tx.changeCents : (typeof tx.changeGivenCents === 'number' ? tx.changeGivenCents : 0);
      return Math.max(0, Math.round(tx.cashPaidCents - ch));
    }
    if (tx.paymentMethod === 'cash') {
      return Math.round(tx.totalCents || 0);
    }
    return 0;
  }

  function getTxCardAppliedCents(tx) {
    if (typeof tx.cardAppliedCents === 'number' && tx.cardAppliedCents > 0) {
      return Math.round(tx.cardAppliedCents);
    }
    if (typeof tx.cardPaidCents === 'number' && tx.cardPaidCents > 0) {
      return Math.round(tx.cardPaidCents);
    }
    if (tx.paymentMethod === 'card') {
      return Math.round(tx.totalCents || 0);
    }
    return 0;
  }

  function getTxTenderedCents(tx) {
    if (typeof tx.cashTenderedCents === 'number' && tx.cashTenderedCents > 0) {
      return Math.round(tx.cashTenderedCents);
    }
    if (typeof tx.cashPaidCents === 'number' && tx.cashPaidCents > 0) {
      return Math.round(tx.cashPaidCents);
    }
    return 0;
  }

  function getTxChangeCents(tx) {
    if (typeof tx.changeGivenCents === 'number' && tx.changeGivenCents > 0) {
      return Math.round(tx.changeGivenCents);
    }
    if (typeof tx.changeCents === 'number' && tx.changeCents > 0) {
      return Math.round(tx.changeCents);
    }
    var tendered = getTxTenderedCents(tx);
    var applied = getTxCashAppliedCents(tx);
    return tendered > applied ? tendered - applied : 0;
  }

  function computeReport(transactions, project, articles) {
    var articleColorMap = {};
    (articles || []).forEach(function (a) {
      articleColorMap[a.id] = safeColor(a.color);
    });

    // Sort ascending chronologically to assign fallback receipt numbers
    var chrono = (transactions || []).slice().sort(function (a, b) {
      var tsDiff = getTxTimestamp(a) - getTxTimestamp(b);
      if (tsDiff !== 0) return tsDiff;
      return (a.receiptNumber || 0) - (b.receiptNumber || 0);
    });

    var numberedTx = chrono.map(function (tx, idx) {
      return {
        tx: tx,
        seqNum: tx.receiptNumber || (idx + 1)
      };
    });

    var totalRevenueCents = 0;
    var cashSalesCents = 0;
    var cardSalesCents = 0;
    var cashTxCount = 0;
    var cardTxCount = 0;
    var splitTxCount = 0;
    var validSalesCount = 0;
    var voidedCount = 0;
    var totalItemsSold = 0;

    var articleMap = {};

    numberedTx.forEach(function (entry) {
      var tx = entry.tx;
      if (tx.voided) {
        voidedCount += 1;
        return;
      }

      validSalesCount += 1;
      var txTotal = Math.round(tx.totalCents || 0);
      var txCash = getTxCashAppliedCents(tx);
      var txCard = getTxCardAppliedCents(tx);

      totalRevenueCents += txTotal;
      cashSalesCents += txCash;
      cardSalesCents += txCard;

      if (txCash > 0) cashTxCount += 1;
      if (txCard > 0) cardTxCount += 1;
      if ((txCash > 0 && txCard > 0) || tx.paymentMethod === 'split') {
        splitTxCount += 1;
      }

      var items = Array.isArray(tx.items) ? tx.items : [];
      items.forEach(function (item) {
        var qty = Math.max(0, parseInt(item.qty, 10) || 0);
        if (qty === 0) return;
        totalItemsSold += qty;

        var unitPriceCents = Math.round(
          item.unitPriceCents != null ? item.unitPriceCents : (item.priceCents || 0)
        );
        var lineSubtotal = item.subtotalCents != null
          ? Math.round(item.subtotalCents)
          : (item.lineTotalCents != null ? Math.round(item.lineTotalCents) : unitPriceCents * qty);

        var key = item.articleId && !item.isCustom
          ? String(item.articleId)
          : 'custom:' + String(item.name || tr('register.customItemName', 'Custom Item', 'Article libre'));

        if (!articleMap[key]) {
          articleMap[key] = {
            key: key,
            articleId: item.articleId || null,
            name: item.name || tr('register.customItemName', 'Custom Item', 'Article libre'),
            color: safeColor(item.color || (item.articleId && articleColorMap[item.articleId]) || '#64748b'),
            unitPriceCents: unitPriceCents,
            variablePrice: false,
            qty: 0,
            subtotalCents: 0,
            percent: 0
          };
        }

        var row = articleMap[key];
        if (row.unitPriceCents !== unitPriceCents) {
          row.variablePrice = true;
        }
        row.qty += qty;
        row.subtotalCents += lineSubtotal;
      });
    });

    var articleSubtotals = Object.keys(articleMap).map(function (k) {
      var row = articleMap[k];
      row.percent = totalRevenueCents > 0
        ? Math.round((row.subtotalCents * 1000) / totalRevenueCents) / 10
        : 0;
      return row;
    });

    articleSubtotals.sort(function (a, b) {
      if (filterState.sortBy === 'qty') {
        if (b.qty !== a.qty) return b.qty - a.qty;
        return b.subtotalCents - a.subtotalCents;
      }
      if (filterState.sortBy === 'name') {
        return a.name.localeCompare(b.name);
      }
      if (b.subtotalCents !== a.subtotalCents) return b.subtotalCents - a.subtotalCents;
      return b.qty - a.qty;
    });

    var avgBasketCents = validSalesCount > 0 ? Math.round(totalRevenueCents / validSalesCount) : 0;
    var startingFloatCents = Math.round((project && project.startingFloatCents) || 0);
    var expectedDrawerCents = startingFloatCents + cashSalesCents;

    var historyList = numberedTx.slice().reverse();

    return {
      totalRevenueCents: totalRevenueCents,
      cashSalesCents: cashSalesCents,
      cardSalesCents: cardSalesCents,
      cashTxCount: cashTxCount,
      cardTxCount: cardTxCount,
      splitTxCount: splitTxCount,
      validSalesCount: validSalesCount,
      voidedCount: voidedCount,
      totalItemsSold: totalItemsSold,
      distinctArticlesCount: articleSubtotals.length,
      avgBasketCents: avgBasketCents,
      startingFloatCents: startingFloatCents,
      expectedDrawerCents: expectedDrawerCents,
      articleSubtotals: articleSubtotals,
      historyList: historyList
    };
  }

  function getPeriodLabel() {
    var i18n = window.Caisse.i18n;
    if (filterState.mode === 'all') {
      return tr('reports.allTime', 'All Time', 'Tout');
    }
    var dateKey = ensureDateKey();
    var todayKey = i18n && i18n.todayDateKey ? i18n.todayDateKey() : new Date().toISOString().slice(0, 10);
    var formatted = i18n && i18n.formatDateDisplay ? i18n.formatDateDisplay(dateKey) : dateKey;
    if (dateKey === todayKey) {
      return tr('reports.today', 'Today', 'Aujourd’hui') + ' — ' + formatted;
    }
    return formatted;
  }

  function paymentLabel(method) {
    if (method === 'cash') return tr('register.payCash', 'Cash', 'Espèces');
    if (method === 'card') return tr('register.payCard', 'Card', 'Carte');
    if (method === 'split') return tr('register.paySplit', 'Split', 'Mixte');
    return method || '';
  }

  function csvEscape(val) {
    var s = String(val == null ? '' : val);
    if (/[",\n\r;]/.test(s)) {
      return '"' + s.replace(/"/g, '""') + '"';
    }
    return s;
  }

  function exportCsv(report, project) {
    var deps = getDeps();
    var i18n = deps.i18n;
    var currency = (project && project.currency) || 'EUR';
    var projectName = (project && project.name) || 'Caisse';
    var period = filterState.mode === 'all' ? 'all-time' : ensureDateKey();
    var lines = [];

    lines.push([tr('reports.summary', 'Summary', 'Synthèse'), projectName].map(csvEscape).join(','));
    lines.push([tr('reports.selectDate', 'Date', 'Date'), getPeriodLabel()].map(csvEscape).join(','));
    lines.push([tr('projects.currency', 'Currency', 'Devise'), currency].map(csvEscape).join(','));
    lines.push('');
    lines.push([tr('reports.metric', 'Metric', 'Indicateur'), tr('reports.amount', 'Amount', 'Montant'), tr('reports.details', 'Details', 'Détails')].map(csvEscape).join(','));
    lines.push([tr('reports.totalRevenue', 'Total Revenue', 'Chiffre d’affaires'), money(report.totalRevenueCents, currency), tr('reports.txCount', '{count} sales', '{count} ventes', { count: report.validSalesCount })].map(csvEscape).join(','));
    lines.push([tr('reports.cashSales', 'Cash Sales', 'Ventes espèces'), money(report.cashSalesCents, currency), String(report.cashTxCount)].map(csvEscape).join(','));
    lines.push([tr('reports.cardSales', 'Card Sales', 'Ventes carte'), money(report.cardSalesCents, currency), String(report.cardTxCount)].map(csvEscape).join(','));
    lines.push([tr('reports.startingFloat', 'Starting Float', 'Fond initial'), money(report.startingFloatCents, currency), ''].map(csvEscape).join(','));
    lines.push([tr('reports.expectedDrawer', 'Expected Cash Drawer', 'Fond de caisse attendu'), money(report.expectedDrawerCents, currency), ''].map(csvEscape).join(','));
    lines.push([tr('reports.itemsSoldLabel', 'Items Sold', 'Articles vendus'), String(report.totalItemsSold), tr('reports.avgBasket', 'Avg. Order', 'Panier moyen') + ': ' + money(report.avgBasketCents, currency)].map(csvEscape).join(','));

    lines.push('');
    lines.push([tr('reports.articleSubtotals', 'Sales by Article', 'Sous-totaux par article')].map(csvEscape).join(','));
    lines.push([
      tr('reports.articleCol', 'Article', 'Article'),
      tr('reports.qtyCol', 'Qty', 'Qté'),
      tr('reports.unitPriceCol', 'Avg. Price', 'Prix moy.'),
      tr('reports.subtotalCol', 'Subtotal', 'Sous-total'),
      tr('reports.shareCol', 'Share', 'Part')
    ].map(csvEscape).join(','));

    report.articleSubtotals.forEach(function (row) {
      var avgUnit = row.qty > 0 ? Math.round(row.subtotalCents / row.qty) : row.unitPriceCents;
      lines.push([
        row.name,
        String(row.qty),
        money(row.variablePrice ? avgUnit : row.unitPriceCents, currency),
        money(row.subtotalCents, currency),
        row.percent.toFixed(1) + '%'
      ].map(csvEscape).join(','));
    });

    lines.push([
      tr('register.total', 'Total', 'Total'),
      String(report.totalItemsSold),
      '',
      money(report.totalRevenueCents, currency),
      report.totalRevenueCents > 0 ? '100.0%' : '0.0%'
    ].map(csvEscape).join(','));

    lines.push('');
    lines.push([tr('reports.transactions', 'Transactions', 'Transactions')].map(csvEscape).join(','));
    lines.push([
      '#',
      tr('reports.selectDate', 'Date', 'Date'),
      tr('reports.colTime', 'Time', 'Heure'),
      tr('reports.colStatus', 'Status', 'Statut'),
      tr('reports.colMethod', 'Payment', 'Paiement'),
      tr('register.payCash', 'Cash', 'Espèces'),
      tr('register.payCard', 'Card', 'Carte'),
      tr('register.total', 'Total', 'Total'),
      tr('articles.title', 'Articles', 'Articles'),
      tr('reports.colNote', 'Note', 'Note')
    ].map(csvEscape).join(','));

    report.historyList.slice().reverse().forEach(function (entry) {
      var tx = entry.tx;
      var ts = getTxTimestamp(tx);
      var dKey = tx.dateKey || (i18n && i18n.dateKeyFromTimestamp ? i18n.dateKeyFromTimestamp(ts) : '');
      var timeStr = i18n && i18n.formatTime ? i18n.formatTime(ts) : '';
      var itemsDesc = (tx.items || []).map(function (it) {
        return it.qty + 'x ' + it.name;
      }).join(' | ');
      lines.push([
        '#' + entry.seqNum,
        dKey,
        timeStr,
        tx.voided ? tr('reports.voided', 'Voided', 'Annulée') : 'OK',
        paymentLabel(tx.paymentMethod),
        money(getTxCashAppliedCents(tx), currency),
        money(getTxCardAppliedCents(tx), currency),
        money(tx.totalCents || 0, currency),
        itemsDesc,
        tx.note || ''
      ].map(csvEscape).join(','));
    });

    var safeSlug = projectName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'caisse';
    var filename = 'caisse-' + safeSlug + '-' + period + '.csv';
    var csvContent = '\uFEFF' + lines.join('\r\n');

    if (deps.media && deps.media.downloadTextFile) {
      deps.media.downloadTextFile(filename, csvContent, 'text/csv;charset=utf-8;');
    }
    if (deps.audio) deps.audio.playSuccess();
    if (deps.app) {
      deps.app.toast(tr('reports.csvExported', 'CSV report downloaded', 'Rapport CSV téléchargé'), 'success');
    }
  }

  function printZReport(report, project) {
    var printArea = document.getElementById('print-area');
    if (!printArea) {
      window.print();
      return;
    }

    var deps = getDeps();
    var i18n = deps.i18n;
    var currency = (project && project.currency) || 'EUR';
    var projectName = (project && project.name) || 'Caisse';
    var printedAt = new Date().toLocaleString(i18n && i18n.getLang() === 'fr' ? 'fr-FR' : 'en-GB');

    var subtotalRowsHtml = report.articleSubtotals.map(function (row) {
      var avgUnit = row.qty > 0 ? Math.round(row.subtotalCents / row.qty) : row.unitPriceCents;
      return (
        '<tr>' +
          '<td>' + esc(row.name) + '</td>' +
          '<td class="num">' + esc(String(row.qty)) + '</td>' +
          '<td class="num">' + esc(money(row.variablePrice ? avgUnit : row.unitPriceCents, currency)) + '</td>' +
          '<td class="num"><strong>' + esc(money(row.subtotalCents, currency)) + '</strong></td>' +
          '<td class="num">' + esc(row.percent.toFixed(1) + '%') + '</td>' +
        '</tr>'
      );
    }).join('');

    var txRowsHtml = report.historyList.slice().reverse().map(function (entry) {
      var tx = entry.tx;
      var timeStr = i18n && i18n.formatTime ? i18n.formatTime(getTxTimestamp(tx)) : '';
      var itemsSummary = (tx.items || []).map(function (it) {
        return it.qty + '× ' + it.name;
      }).join(', ');
      return (
        '<tr style="' + (tx.voided ? 'text-decoration:line-through;color:#777;' : '') + '">' +
          '<td>#' + esc(String(entry.seqNum)) + '</td>' +
          '<td>' + esc(timeStr) + '</td>' +
          '<td>' + esc(paymentLabel(tx.paymentMethod)) + (tx.voided ? ' (' + esc(tr('reports.voided', 'Voided', 'Annulée')) + ')' : '') + '</td>' +
          '<td>' + esc(itemsSummary) + (tx.note ? ' — ' + esc(tx.note) : '') + '</td>' +
          '<td class="num"><strong>' + esc(money(tx.totalCents || 0, currency)) + '</strong></td>' +
        '</tr>'
      );
    }).join('');

    printArea.innerHTML =
      '<div class="print-header">' +
        '<div>' +
          '<h1>' + esc(projectName) + '</h1>' +
          '<p>' + esc(tr('reports.printReport', 'Print Z-Report', 'Rapport Z')) + ' · <strong>' + esc(getPeriodLabel()) + '</strong></p>' +
        '</div>' +
        '<div class="muted">' + esc(printedAt) + '</div>' +
      '</div>' +

      '<div class="kpi-grid">' +
        '<div class="kpi-card">' +
          '<div class="kpi-label">' + esc(tr('reports.totalRevenue', 'Total Revenue', 'Chiffre d’affaires')) + '</div>' +
          '<div class="kpi-value">' + esc(money(report.totalRevenueCents, currency)) + '</div>' +
          '<div class="kpi-sub">' + esc(tr('reports.txCount', '{count} sales', '{count} ventes', { count: report.validSalesCount })) + ' · ' + esc(tr('reports.itemsSold', '{count} items sold', '{count} articles vendus', { count: report.totalItemsSold })) + '</div>' +
        '</div>' +
        '<div class="kpi-card">' +
          '<div class="kpi-label">' + esc(tr('reports.cashSales', 'Cash Sales', 'Ventes espèces')) + '</div>' +
          '<div class="kpi-value">' + esc(money(report.cashSalesCents, currency)) + '</div>' +
          '<div class="kpi-sub">' + esc(tr('reports.expectedDrawer', 'Expected Cash Drawer', 'Fond de caisse attendu')) + ': ' + esc(money(report.expectedDrawerCents, currency)) + '</div>' +
        '</div>' +
        '<div class="kpi-card">' +
          '<div class="kpi-label">' + esc(tr('reports.cardSales', 'Card Sales', 'Ventes carte')) + '</div>' +
          '<div class="kpi-value">' + esc(money(report.cardSalesCents, currency)) + '</div>' +
          '<div class="kpi-sub">' + esc(String(report.cardTxCount)) + ' ' + esc(tr('register.payCard', 'Card', 'Carte')) + '</div>' +
        '</div>' +
        '<div class="kpi-card">' +
          '<div class="kpi-label">' + esc(tr('reports.startingFloat', 'Starting Float', 'Fond initial')) + '</div>' +
          '<div class="kpi-value">' + esc(money(report.startingFloatCents, currency)) + '</div>' +
          '<div class="kpi-sub">' + esc(tr('reports.avgBasket', 'Avg. Order', 'Panier moyen')) + ': ' + esc(money(report.avgBasketCents, currency)) + '</div>' +
        '</div>' +
      '</div>' +

      '<div class="print-reconciliation">' +
        '<strong>' + esc(tr('reports.expectedDrawer', 'Expected Cash Drawer', 'Fond de caisse attendu')) + ': ' + esc(money(report.expectedDrawerCents, currency)) + '</strong>' +
        ' — ' + esc(tr('reports.cashDrawerNote', 'Starting float ({float}) + Cash sales ({cash})', 'Fond initial ({float}) + Ventes espèces ({cash})', {
          float: money(report.startingFloatCents, currency),
          cash: money(report.cashSalesCents, currency)
        })) +
      '</div>' +

      '<h2>' + esc(tr('reports.articleSubtotals', 'Sales by Article', 'Sous-totaux par article')) + '</h2>' +
      '<table>' +
        '<thead><tr>' +
          '<th>' + esc(tr('reports.articleCol', 'Article', 'Article')) + '</th>' +
          '<th class="num">' + esc(tr('reports.qtyCol', 'Qty', 'Qté')) + '</th>' +
          '<th class="num">' + esc(tr('reports.unitPriceCol', 'Avg. Price', 'Prix moy.')) + '</th>' +
          '<th class="num">' + esc(tr('reports.subtotalCol', 'Subtotal', 'Sous-total')) + '</th>' +
          '<th class="num">' + esc(tr('reports.shareCol', 'Share', 'Part')) + '</th>' +
        '</tr></thead>' +
        '<tbody>' +
          (subtotalRowsHtml || '<tr><td colspan="5" style="text-align:center;">' + esc(tr('reports.noSales', 'No sales recorded for this period yet.', 'Aucune vente enregistrée sur cette période.')) + '</td></tr>') +
        '</tbody>' +
        '<tfoot><tr>' +
          '<th>' + esc(tr('register.total', 'Total', 'Total')) + '</th>' +
          '<th class="num">' + esc(String(report.totalItemsSold)) + '</th>' +
          '<th></th>' +
          '<th class="num">' + esc(money(report.totalRevenueCents, currency)) + '</th>' +
          '<th class="num">' + (report.totalRevenueCents > 0 ? '100.0%' : '0.0%') + '</th>' +
        '</tr></tfoot>' +
      '</table>' +

      '<h2>' + esc(tr('reports.transactions', 'Transactions', 'Transactions')) + ' (' + esc(String(report.historyList.length)) + ')</h2>' +
      '<table>' +
        '<thead><tr>' +
          '<th>#</th>' +
          '<th>' + esc(tr('reports.colTime', 'Time', 'Heure')) + '</th>' +
          '<th>' + esc(tr('reports.colMethod', 'Payment', 'Paiement')) + '</th>' +
          '<th>' + esc(tr('articles.title', 'Articles', 'Articles')) + '</th>' +
          '<th class="num">' + esc(tr('register.total', 'Total', 'Total')) + '</th>' +
        '</tr></thead>' +
        '<tbody>' +
          (txRowsHtml || '<tr><td colspan="5" style="text-align:center;">—</td></tr>') +
        '</tbody>' +
      '</table>' +

      '<div class="print-footer">' +
        '<span>Caisse POS</span>' +
        '<span>' + esc(projectName) + ' · ' + esc(getPeriodLabel()) + '</span>' +
      '</div>';

    setTimeout(function () {
      window.print();
    }, 50);
  }

  function confirmVoidTransaction(txId, seqNum) {
    var deps = getDeps();
    var app = deps.app;
    if (app.state.settings && app.state.settings.volunteerLocked) {
      app.toast(tr('articles.lockedNotice', 'Volunteer Lock is enabled.', 'Le mode bénévole est activé.'), 'info');
      return;
    }

    var html =
      '<div class="modal-header">' +
        '<h2 class="modal-title">' + esc(tr('reports.void', 'Void', 'Annuler')) + ' #' + esc(String(seqNum)) + '</h2>' +
        '<button type="button" class="modal-close" data-modal-close aria-label="' + esc(tr('common.close', 'Close', 'Fermer')) + '">' + iconSvg('close', 18) + '</button>' +
      '</div>' +
      '<div class="modal-body">' +
        '<p>' + esc(tr('reports.confirmVoid', 'Void receipt #{number}? Its amount will be excluded from totals.', 'Annuler le ticket n°{number} ? Son montant sera déduit des totaux.', { number: seqNum })) + '</p>' +
      '</div>' +
      '<div class="modal-footer">' +
        '<button type="button" class="btn btn-secondary" data-modal-close>' + esc(tr('common.cancel', 'Cancel', 'Annuler')) + '</button>' +
        '<button type="button" class="btn btn-danger" id="btn-confirm-void-tx">' + esc(tr('reports.void', 'Void', 'Annuler')) + '</button>' +
      '</div>';

    app.openModal(html, {
      size: 'sm',
      onOpen: function (modalEl) {
        var btn = modalEl.querySelector('#btn-confirm-void-tx');
        if (btn) {
          btn.addEventListener('click', async function () {
            await deps.db.voidTransaction(txId);
            if (deps.audio) deps.audio.playSuccess();
            app.closeModal();
            await app.refreshData();
            app.toast(tr('reports.voidedToast', 'Transaction voided — totals updated', 'Ticket annulé — totaux mis à jour'), 'info');
          });
        }
      }
    });
  }

  async function restoreTransaction(txId) {
    var deps = getDeps();
    var app = deps.app;
    if (app.state.settings && app.state.settings.volunteerLocked) {
      app.toast(tr('articles.lockedNotice', 'Volunteer Lock is enabled.', 'Le mode bénévole est activé.'), 'info');
      return;
    }
    await deps.db.restoreTransaction(txId);
    if (deps.audio) deps.audio.playSuccess();
    await app.refreshData();
    app.toast(tr('reports.restoredToast', 'Transaction restored', 'Ticket rétabli'), 'success');
  }

  async function render() {
    var container = document.getElementById('view-reports');
    if (!container) return;

    var deps = getDeps();
    var app = deps.app;
    var i18n = deps.i18n;
    var state = (app && app.state) || {};
    var project = state.activeProject;
    if (!project) return;

    var currency = project.currency || 'EUR';
    var locked = Boolean(state.settings && state.settings.volunteerLocked);
    var todayKey = i18n && i18n.todayDateKey ? i18n.todayDateKey() : new Date().toISOString().slice(0, 10);
    var activeDateKey = ensureDateKey();
    var isToday = filterState.mode === 'day' && activeDateKey === todayKey;

    var queryDateKey = filterState.mode === 'day' ? activeDateKey : null;
    var transactions = await deps.db.getTransactions(project.id, queryDateKey);
    var report = computeReport(transactions, project, state.articles || []);

    var subtotalsHtml = '';
    if (report.articleSubtotals.length === 0) {
      subtotalsHtml =
        '<div class="empty-state">' +
          iconSvg('chart', 36) +
          '<p>' + esc(tr('reports.noSales', 'No sales recorded for this period yet.', 'Aucune vente enregistrée sur cette période.')) + '</p>' +
        '</div>';
    } else {
      var rowsHtml = report.articleSubtotals.map(function (row) {
        var avgUnit = row.qty > 0 ? Math.round(row.subtotalCents / row.qty) : row.unitPriceCents;
        var unitDisplay = money(row.variablePrice ? avgUnit : row.unitPriceCents, currency);
        var pctClamped = Math.max(0, Math.min(100, row.percent));

        return (
          '<tr>' +
            '<td>' +
              '<div class="article-cell">' +
                '<span class="color-dot" style="background:' + esc(row.color) + ';"></span>' +
                '<span>' + esc(row.name) + '</span>' +
              '</div>' +
            '</td>' +
            '<td style="text-align:right;font-weight:700;">' + esc(String(row.qty)) + '</td>' +
            '<td style="text-align:right;" class="muted">' + esc(unitDisplay) + '</td>' +
            '<td style="text-align:right;font-weight:800;">' + esc(money(row.subtotalCents, currency)) + '</td>' +
            '<td class="bar-cell">' +
              '<div style="display:flex;align-items:center;gap:8px;">' +
                '<div class="bar-track"><div class="bar-fill" style="width:' + pctClamped + '%;background:' + esc(row.color) + ';"></div></div>' +
                '<span class="muted" style="font-size:0.78rem;min-width:38px;text-align:right;">' + esc(row.percent.toFixed(1)) + '%</span>' +
              '</div>' +
            '</td>' +
          '</tr>'
        );
      }).join('');

      subtotalsHtml =
        '<table class="subtotal-table">' +
          '<thead>' +
            '<tr>' +
              '<th>' + esc(tr('reports.articleCol', 'Article', 'Article')) + '</th>' +
              '<th style="text-align:right;">' + esc(tr('reports.qtyCol', 'Qty', 'Qté')) + '</th>' +
              '<th style="text-align:right;">' + esc(tr('reports.unitPriceCol', 'Avg. Price', 'Prix moy.')) + '</th>' +
              '<th style="text-align:right;">' + esc(tr('reports.subtotalCol', 'Subtotal', 'Sous-total')) + '</th>' +
              '<th>' + esc(tr('reports.shareCol', 'Share', 'Part')) + '</th>' +
            '</tr>' +
          '</thead>' +
          '<tbody>' + rowsHtml + '</tbody>' +
          '<tfoot>' +
            '<tr class="total-row">' +
              '<td>' + esc(tr('register.total', 'Total', 'Total')) + '</td>' +
              '<td style="text-align:right;">' + esc(String(report.totalItemsSold)) + '</td>' +
              '<td></td>' +
              '<td style="text-align:right;">' + esc(money(report.totalRevenueCents, currency)) + '</td>' +
              '<td style="text-align:right;">' + (report.totalRevenueCents > 0 ? '100%' : '0%') + '</td>' +
            '</tr>' +
          '</tfoot>' +
        '</table>';
    }

    var txListHtml = '';
    if (report.historyList.length === 0) {
      txListHtml =
        '<div class="empty-state">' +
          '<p>' + esc(tr('reports.noSales', 'No sales recorded for this period yet.', 'Aucune vente enregistrée sur cette période.')) + '</p>' +
        '</div>';
    } else {
      txListHtml = '<div class="tx-list">' + report.historyList.map(function (entry) {
        var tx = entry.tx;
        var ts = getTxTimestamp(tx);
        var timeStr = i18n && i18n.formatTime ? i18n.formatTime(ts) : '';
        var datePrefix = filterState.mode === 'all' && tx.dateKey
          ? (i18n && i18n.formatDateDisplay ? i18n.formatDateDisplay(tx.dateKey) + ' · ' : tx.dateKey + ' · ')
          : '';
        var method = tx.paymentMethod || 'cash';
        var badgeClass = method === 'cash' ? 'tx-badge-cash' : (method === 'card' ? 'tx-badge-card' : 'tx-badge-split');
        var totalFormatted = money(tx.totalCents || 0, currency);

        var itemsSummary = (tx.items || []).map(function (it) {
          return it.qty + '× ' + it.name;
        }).join(', ');

        var paymentDetail = '';
        var txCash = getTxCashAppliedCents(tx);
        var txCard = getTxCardAppliedCents(tx);
        var txTendered = getTxTenderedCents(tx);
        var txChange = getTxChangeCents(tx);

        if (method === 'split') {
          paymentDetail =
            tr('register.payCash', 'Cash', 'Espèces') + ' ' + money(txCash, currency) +
            ' + ' + tr('register.payCard', 'Card', 'Carte') + ' ' + money(txCard, currency);
          if (txChange > 0) {
            paymentDetail += ' · ' + tr('pay.changeToGive', 'Change', 'Monnaie') + ' ' + money(txChange, currency);
          }
        } else if (method === 'cash' && txTendered > 0) {
          paymentDetail =
            tr('pay.cashReceived', 'Received', 'Reçu') + ' ' + money(txTendered, currency) +
            ' · ' + tr('pay.changeToGive', 'Change', 'Monnaie') + ' ' + money(txChange, currency);
        }

        var actionBtnHtml = tx.voided
          ? '<button type="button" class="btn btn-sm btn-secondary" data-tx-action="restore" data-tx-id="' + esc(tx.id) + '"' + (locked ? ' disabled' : '') + '>' +
              esc(tr('reports.restore', 'Restore', 'Rétablir')) +
            '</button>'
          : '<button type="button" class="btn btn-sm btn-ghost" style="color:var(--danger);" data-tx-action="void" data-tx-id="' + esc(tx.id) + '" data-tx-seq="' + esc(String(entry.seqNum)) + '"' + (locked ? ' disabled' : '') + '>' +
              esc(tr('reports.void', 'Void', 'Annuler')) +
            '</button>';

        return (
          '<div class="tx-row' + (tx.voided ? ' voided' : '') + '">' +
            '<div class="tx-top">' +
              '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">' +
                '<span>#' + esc(String(entry.seqNum)) + '</span>' +
                '<span class="muted" style="font-weight:600;font-size:0.84rem;">' + esc(datePrefix + timeStr) + '</span>' +
                '<span class="tx-badge ' + badgeClass + '">' + esc(paymentLabel(method)) + '</span>' +
                (tx.voided ? '<span class="tx-badge tx-badge-void">' + esc(tr('reports.voided', 'Voided', 'Annulée')) + '</span>' : '') +
              '</div>' +
              '<strong>' + esc(totalFormatted) + '</strong>' +
            '</div>' +
            '<div class="tx-items-summary">' + esc(itemsSummary || '—') + '</div>' +
            (tx.note ? '<div style="font-size:0.82rem;color:var(--text-muted);">📝 ' + esc(tx.note) + '</div>' : '') +
            '<div class="tx-meta">' +
              '<span>' + esc(paymentDetail) + '</span>' +
              actionBtnHtml +
            '</div>' +
          '</div>'
        );
      }).join('') + '</div>';
    }

    var cashPaymentsLine = report.cashTxCount + ' ' + tr('register.payCash', 'Cash', 'Espèces');
    var cardPaymentsLine = report.cardTxCount + ' ' + tr('register.payCard', 'Card', 'Carte') +
      (report.splitTxCount > 0 ? ' · ' + report.splitTxCount + ' ' + tr('register.paySplit', 'Split', 'Mixte') : '');

    var drawerSummaryLine = tr('reports.expectedDrawer', 'Expected Cash Drawer', 'Fond de caisse attendu') +
      ': <strong>' + esc(money(report.expectedDrawerCents, currency)) + '</strong>' +
      ' <span class="muted">(' + esc(tr('reports.cashDrawerNote', 'Starting float ({float}) + Cash sales ({cash})', 'Fond initial ({float}) + Ventes espèces ({cash})', {
        float: money(report.startingFloatCents, currency),
        cash: money(report.cashSalesCents, currency)
      })) + ')</span>';

    var totalSubLine =
      tr('reports.txCount', '{count} sales', '{count} ventes', { count: report.validSalesCount }) +
      ' · ' + tr('reports.itemsSold', '{count} items sold', '{count} articles vendus', { count: report.totalItemsSold }) +
      ' · ' + tr('reports.avgBasket', 'Avg. Order', 'Panier moyen') + ' ' + money(report.avgBasketCents, currency);

    container.innerHTML =
      '<div class="view-page">' +
        '<div class="page-container">' +
          '<div class="report-toolbar">' +
            '<div>' +
              '<h1 class="page-title">' + esc(tr('reports.title', 'Sales Reports', 'Rapports de ventes')) + '</h1>' +
              '<p class="page-subtitle">' + esc(project.name) + ' · ' + esc(getPeriodLabel()) + '</p>' +
            '</div>' +

            '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">' +
              '<button type="button" class="pill' + (isToday ? ' active' : '') + '" id="btn-report-today">' + esc(tr('reports.today', 'Today', 'Aujourd’hui')) + '</button>' +
              '<input type="date" id="report-date-picker" class="form-input" style="width:auto;min-height:40px;padding:6px 12px;border-radius:999px;font-size:0.88rem;font-weight:700;' + (filterState.mode === 'day' && !isToday ? 'border-color:var(--project-accent);' : '') + '" value="' + esc(activeDateKey) + '" aria-label="' + esc(tr('reports.selectDate', 'Date', 'Date')) + '">' +
              '<button type="button" class="pill' + (filterState.mode === 'all' ? ' active' : '') + '" id="btn-report-all">' + esc(tr('reports.allTime', 'All Time', 'Tout')) + '</button>' +
            '</div>' +

            '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">' +
              '<button type="button" class="btn btn-secondary btn-sm" id="btn-export-csv">' +
                iconSvg('download', 17) + ' <span>' + esc(tr('reports.exportCsv', 'Export CSV', 'Exporter CSV')) + '</span>' +
              '</button>' +
              '<button type="button" class="btn btn-primary btn-sm" id="btn-print-zreport">' +
                iconSvg('print', 17) + ' <span>' + esc(tr('reports.printReport', 'Print Z-Report', 'Imprimer le rapport Z')) + '</span>' +
              '</button>' +
            '</div>' +
          '</div>' +

          '<div class="kpi-grid">' +
            '<div class="kpi-card accent-total">' +
              '<div class="kpi-label">' + esc(tr('reports.totalRevenue', 'Total Revenue', 'Chiffre d’affaires')) + '</div>' +
              '<div class="kpi-value">' + esc(money(report.totalRevenueCents, currency)) + '</div>' +
              '<div class="kpi-sub">' + esc(totalSubLine) + '</div>' +
            '</div>' +

            '<div class="kpi-card accent-cash">' +
              '<div class="kpi-label">' + esc(tr('reports.cashSales', 'Cash Sales', 'Ventes espèces')) + '</div>' +
              '<div class="kpi-value">' + esc(money(report.cashSalesCents, currency)) + '</div>' +
              '<div class="kpi-sub">' + esc(cashPaymentsLine) + '</div>' +
              '<div class="kpi-sub" style="margin-top:2px;color:var(--text);">' + drawerSummaryLine + '</div>' +
            '</div>' +

            '<div class="kpi-card accent-card">' +
              '<div class="kpi-label">' + esc(tr('reports.cardSales', 'Card Sales', 'Ventes carte')) + '</div>' +
              '<div class="kpi-value">' + esc(money(report.cardSalesCents, currency)) + '</div>' +
              '<div class="kpi-sub">' + esc(cardPaymentsLine) + '</div>' +
            '</div>' +

            '<div class="kpi-card">' +
              '<div class="kpi-label">' + esc(tr('reports.itemsSoldLabel', 'Items Sold', 'Articles vendus')) + '</div>' +
              '<div class="kpi-value">' + esc(String(report.totalItemsSold)) + '</div>' +
              '<div class="kpi-sub">' + esc(tr('projects.articlesCount', '{count} articles', '{count} articles', { count: report.distinctArticlesCount })) + (report.splitTxCount > 0 ? ' · ' + esc(String(report.splitTxCount)) + ' ' + esc(tr('register.paySplit', 'Split', 'Mixte')) : '') + '</div>' +
            '</div>' +
          '</div>' +

          '<div class="report-columns">' +
            '<section class="report-card">' +
              '<div class="report-card-header" style="flex-wrap:wrap;">' +
                '<span>' + esc(tr('reports.articleSubtotals', 'Sales by Article', 'Sous-totaux par article')) + '</span>' +
                '<div style="display:flex;gap:6px;">' +
                  '<button type="button" class="pill' + (filterState.sortBy === 'subtotal' ? ' active' : '') + '" style="min-height:32px;padding:0 11px;font-size:0.8rem;" data-sort="subtotal">' + esc(tr('reports.subtotalCol', 'Subtotal', 'Sous-total')) + '</button>' +
                  '<button type="button" class="pill' + (filterState.sortBy === 'qty' ? ' active' : '') + '" style="min-height:32px;padding:0 11px;font-size:0.8rem;" data-sort="qty">' + esc(tr('reports.qtyCol', 'Qty', 'Qté')) + '</button>' +
                  '<button type="button" class="pill' + (filterState.sortBy === 'name' ? ' active' : '') + '" style="min-height:32px;padding:0 11px;font-size:0.8rem;" data-sort="name">' + esc(tr('reports.articleCol', 'Article', 'Article')) + '</button>' +
                '</div>' +
              '</div>' +
              '<div class="report-card-body">' + subtotalsHtml + '</div>' +
            '</section>' +

            '<section class="report-card">' +
              '<div class="report-card-header">' +
                '<span>' + esc(tr('reports.transactions', 'Transactions', 'Transactions')) + '</span>' +
                '<div style="display:flex;gap:6px;align-items:center;">' +
                  '<span class="badge">' + esc(tr('reports.txCount', '{count} sales', '{count} ventes', { count: report.validSalesCount })) + '</span>' +
                  (report.voidedCount > 0 ? '<span class="tx-badge tx-badge-void">' + esc(String(report.voidedCount)) + ' ' + esc(tr('reports.voided', 'Voided', 'Annulée')) + '</span>' : '') +
                '</div>' +
              '</div>' +
              '<div class="report-card-body">' + txListHtml + '</div>' +
            '</section>' +
          '</div>' +
        '</div>' +
      '</div>';

    bindReportEvents(container, report, project, todayKey);
  }

  function bindReportEvents(container, report, project, todayKey) {
    var deps = getDeps();

    var todayBtn = container.querySelector('#btn-report-today');
    if (todayBtn) {
      todayBtn.addEventListener('click', function () {
        if (deps.audio) deps.audio.playTap();
        filterState.mode = 'day';
        filterState.dateKey = todayKey;
        render();
      });
    }

    var datePicker = container.querySelector('#report-date-picker');
    if (datePicker) {
      datePicker.addEventListener('change', function (e) {
        if (!e.target.value) return;
        if (deps.audio) deps.audio.playTap();
        filterState.mode = 'day';
        filterState.dateKey = e.target.value;
        render();
      });
    }

    var allBtn = container.querySelector('#btn-report-all');
    if (allBtn) {
      allBtn.addEventListener('click', function () {
        if (deps.audio) deps.audio.playTap();
        filterState.mode = 'all';
        render();
      });
    }

    var csvBtn = container.querySelector('#btn-export-csv');
    if (csvBtn) {
      csvBtn.addEventListener('click', function () {
        exportCsv(report, project);
      });
    }

    var printBtn = container.querySelector('#btn-print-zreport');
    if (printBtn) {
      printBtn.addEventListener('click', function () {
        if (deps.audio) deps.audio.playTap();
        printZReport(report, project);
      });
    }

    container.querySelectorAll('[data-sort]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (deps.audio) deps.audio.playTap();
        filterState.sortBy = btn.getAttribute('data-sort') || 'subtotal';
        render();
      });
    });

    container.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-tx-action]');
      if (!btn || btn.disabled) return;
      var action = btn.getAttribute('data-tx-action');
      var txId = btn.getAttribute('data-tx-id');
      if (!txId) return;
      if (deps.audio) deps.audio.playTap();

      if (action === 'void') {
        confirmVoidTransaction(txId, btn.getAttribute('data-tx-seq') || '');
      } else if (action === 'restore') {
        restoreTransaction(txId);
      }
    });
  }

  window.Caisse.reports = {
    render: render,
    getFilterState: function () { return filterState; }
  };
})();
