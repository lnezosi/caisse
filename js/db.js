(function () {
  'use strict';

  window.Caisse = window.Caisse || {};

  var DB_NAME = 'CaissePOS_v1';
  var DB_VERSION = 1;
  var LS_KEY = 'CaissePOS_v1_fallback';

  function detectBrowserLang() {
    try {
      if (
        typeof navigator !== 'undefined' &&
        navigator.language &&
        navigator.language.toLowerCase().indexOf('fr') === 0
      ) {
        return 'fr';
      }
    } catch (err) {
      // ignore
    }
    return 'en';
  }

  var DEFAULT_SETTINGS = {
    lang: detectBrowserLang(),
    language: detectBrowserLang(),
    activeProjectId: null,
    soundEnabled: true,
    wakeLockEnabled: false,
    volunteerLocked: false,
    lockPin: ''
  };

  var idbInstance = null;
  var useLocalStorage = false;
  var memoryFallback = null;
  var initPromise = null;

  function uid(prefix) {
    var p = prefix || 'id';
    return (
      p +
      '_' +
      Date.now().toString(36) +
      '_' +
      Math.random().toString(36).slice(2, 8)
    );
  }

  function clone(obj) {
    if (obj === null || obj === undefined) return obj;
    return JSON.parse(JSON.stringify(obj));
  }

  // ---- LOCALSTORAGE FALLBACK ENGINE ----

  function emptyStore() {
    return {
      projects: [],
      articles: [],
      transactions: [],
      meta: []
    };
  }

  function readLS() {
    if (memoryFallback) return memoryFallback;
    try {
      var raw = window.localStorage.getItem(LS_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          return {
            projects: Array.isArray(parsed.projects) ? parsed.projects : [],
            articles: Array.isArray(parsed.articles) ? parsed.articles : [],
            transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
            meta: Array.isArray(parsed.meta) ? parsed.meta : []
          };
        }
      }
    } catch (err) {
      memoryFallback = emptyStore();
      return memoryFallback;
    }
    return emptyStore();
  }

  function writeLS(data) {
    if (memoryFallback) {
      memoryFallback = data;
      return;
    }
    try {
      window.localStorage.setItem(LS_KEY, JSON.stringify(data));
    } catch (err) {
      memoryFallback = data;
    }
  }

  function lsKeyField(storeName) {
    return storeName === 'meta' ? 'key' : 'id';
  }

  // ---- LOW-LEVEL STORE OPERATIONS ----

  function openIDB() {
    return new Promise(function (resolve, reject) {
      if (typeof indexedDB === 'undefined') {
        reject(new Error('IndexedDB unavailable'));
        return;
      }

      var req;
      try {
        req = indexedDB.open(DB_NAME, DB_VERSION);
      } catch (err) {
        reject(err);
        return;
      }

      req.onupgradeneeded = function (event) {
        var db = event.target.result;
        if (!db.objectStoreNames.contains('projects')) {
          db.createObjectStore('projects', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('articles')) {
          var articleStore = db.createObjectStore('articles', { keyPath: 'id' });
          articleStore.createIndex('projectId', 'projectId', { unique: false });
        }
        if (!db.objectStoreNames.contains('transactions')) {
          var txStore = db.createObjectStore('transactions', { keyPath: 'id' });
          txStore.createIndex('projectId', 'projectId', { unique: false });
          txStore.createIndex('projectDate', ['projectId', 'dateKey'], { unique: false });
        }
        if (!db.objectStoreNames.contains('meta')) {
          db.createObjectStore('meta', { keyPath: 'key' });
        }
      };

      req.onsuccess = function (event) {
        resolve(event.target.result);
      };

      req.onerror = function () {
        reject(req.error || new Error('IndexedDB open error'));
      };

      req.onblocked = function () {
        reject(new Error('IndexedDB blocked'));
      };
    });
  }

  function getAllFromStore(storeName) {
    if (useLocalStorage) {
      var data = readLS();
      return Promise.resolve(clone(data[storeName] || []));
    }
    return new Promise(function (resolve, reject) {
      var tx = idbInstance.transaction(storeName, 'readonly');
      var req = tx.objectStore(storeName).getAll();
      req.onsuccess = function () {
        resolve(req.result || []);
      };
      req.onerror = function () {
        reject(req.error);
      };
    });
  }

  function getByKey(storeName, key) {
    if (useLocalStorage) {
      var data = readLS();
      var list = data[storeName] || [];
      var kf = lsKeyField(storeName);
      for (var i = 0; i < list.length; i++) {
        if (list[i][kf] === key) return Promise.resolve(clone(list[i]));
      }
      return Promise.resolve(null);
    }
    return new Promise(function (resolve, reject) {
      var tx = idbInstance.transaction(storeName, 'readonly');
      var req = tx.objectStore(storeName).get(key);
      req.onsuccess = function () {
        resolve(req.result || null);
      };
      req.onerror = function () {
        reject(req.error);
      };
    });
  }

  function getByIndex(storeName, indexName, query) {
    if (useLocalStorage) {
      var data = readLS();
      var list = data[storeName] || [];
      var filtered = list.filter(function (item) {
        if (indexName === 'projectId') {
          return item.projectId === query;
        }
        if (indexName === 'projectDate' && Array.isArray(query)) {
          return item.projectId === query[0] && item.dateKey === query[1];
        }
        return false;
      });
      return Promise.resolve(clone(filtered));
    }
    return new Promise(function (resolve, reject) {
      var tx = idbInstance.transaction(storeName, 'readonly');
      var index = tx.objectStore(storeName).index(indexName);
      var req = index.getAll(query);
      req.onsuccess = function () {
        resolve(req.result || []);
      };
      req.onerror = function () {
        reject(req.error);
      };
    });
  }

  function putInStore(storeName, record) {
    if (useLocalStorage) {
      var data = readLS();
      var list = data[storeName] || [];
      var kf = lsKeyField(storeName);
      var copy = clone(record);
      var replaced = false;
      for (var i = 0; i < list.length; i++) {
        if (list[i][kf] === copy[kf]) {
          list[i] = copy;
          replaced = true;
          break;
        }
      }
      if (!replaced) list.push(copy);
      data[storeName] = list;
      writeLS(data);
      return Promise.resolve(clone(copy));
    }
    return new Promise(function (resolve, reject) {
      var tx = idbInstance.transaction(storeName, 'readwrite');
      var req = tx.objectStore(storeName).put(record);
      req.onsuccess = function () {
        resolve(clone(record));
      };
      req.onerror = function () {
        reject(req.error);
      };
    });
  }

  function putManyInStore(storeName, records) {
    if (!records || records.length === 0) return Promise.resolve();
    if (useLocalStorage) {
      var data = readLS();
      var list = data[storeName] || [];
      var kf = lsKeyField(storeName);
      var map = {};
      for (var i = 0; i < list.length; i++) {
        map[list[i][kf]] = i;
      }
      for (var j = 0; j < records.length; j++) {
        var copy = clone(records[j]);
        var k = copy[kf];
        if (map[k] !== undefined) {
          list[map[k]] = copy;
        } else {
          map[k] = list.length;
          list.push(copy);
        }
      }
      data[storeName] = list;
      writeLS(data);
      return Promise.resolve();
    }
    return new Promise(function (resolve, reject) {
      var tx = idbInstance.transaction(storeName, 'readwrite');
      var store = tx.objectStore(storeName);
      for (var i = 0; i < records.length; i++) {
        store.put(records[i]);
      }
      tx.oncomplete = function () {
        resolve();
      };
      tx.onerror = function () {
        reject(tx.error);
      };
    });
  }

  function deleteFromStore(storeName, key) {
    if (useLocalStorage) {
      var data = readLS();
      var kf = lsKeyField(storeName);
      data[storeName] = (data[storeName] || []).filter(function (item) {
        return item[kf] !== key;
      });
      writeLS(data);
      return Promise.resolve();
    }
    return new Promise(function (resolve, reject) {
      var tx = idbInstance.transaction(storeName, 'readwrite');
      var req = tx.objectStore(storeName).delete(key);
      req.onsuccess = function () {
        resolve();
      };
      req.onerror = function () {
        reject(req.error);
      };
    });
  }

  function clearStore(storeName) {
    if (useLocalStorage) {
      var data = readLS();
      data[storeName] = [];
      writeLS(data);
      return Promise.resolve();
    }
    return new Promise(function (resolve, reject) {
      var tx = idbInstance.transaction(storeName, 'readwrite');
      var req = tx.objectStore(storeName).clear();
      req.onsuccess = function () {
        resolve();
      };
      req.onerror = function () {
        reject(req.error);
      };
    });
  }

  // ---- DEMO SEEDING ----

  function buildDemoPayload(projectId, lang) {
    var isFr = lang === 'fr';
    var now = Date.now();
    var project = {
      id: projectId,
      name: isFr ? 'Marché de Noël — École' : 'School Christmas Market',
      emoji: '🎄',
      color: '#1b4332',
      currency: 'EUR',
      startingFloatCents: 5000,
      createdAt: now,
      updatedAt: now
    };

    var specs = isFr
      ? [
          { name: 'Chocolat chaud', emoji: '☕', priceCents: 250, color: '#7c2d12', category: 'Boissons' },
          { name: 'Vin chaud', emoji: '🍷', priceCents: 350, color: '#b91c1c', category: 'Boissons' },
          { name: 'Jus de pomme', emoji: '🧃', priceCents: 200, color: '#15803d', category: 'Boissons' },
          { name: 'Crêpe Nutella', emoji: '🥞', priceCents: 300, color: '#d97706', category: 'Gourmandises' },
          { name: 'Gaufre belge', emoji: '🧇', priceCents: 350, color: '#ea580c', category: 'Gourmandises' },
          { name: 'Pain d’épices', emoji: '🍪', priceCents: 150, color: '#ca8a04', category: 'Gourmandises' },
          { name: 'Confiture maison', emoji: '🫙', priceCents: 450, color: '#be185d', category: 'Gourmandises' },
          { name: 'Couronne de Noël', emoji: '🎄', priceCents: 1200, color: '#0f766e', category: 'Créations & Jeux' },
          { name: 'Bougie artisanale', emoji: '🕯️', priceCents: 600, color: '#6d28d9', category: 'Créations & Jeux' },
          { name: 'Ticket de tombola', emoji: '🎟️', priceCents: 200, color: '#0284c7', category: 'Créations & Jeux' }
        ]
      : [
          { name: 'Hot Chocolate', emoji: '☕', priceCents: 250, color: '#7c2d12', category: 'Drinks' },
          { name: 'Mulled Wine', emoji: '🍷', priceCents: 350, color: '#b91c1c', category: 'Drinks' },
          { name: 'Apple Juice', emoji: '🧃', priceCents: 200, color: '#15803d', category: 'Drinks' },
          { name: 'Crêpe Nutella', emoji: '🥞', priceCents: 300, color: '#d97706', category: 'Food' },
          { name: 'Belgian Waffle', emoji: '🧇', priceCents: 350, color: '#ea580c', category: 'Food' },
          { name: 'Gingerbread Cookie', emoji: '🍪', priceCents: 150, color: '#ca8a04', category: 'Food' },
          { name: 'Homemade Jam', emoji: '🫙', priceCents: 450, color: '#be185d', category: 'Food' },
          { name: 'Christmas Wreath', emoji: '🎄', priceCents: 1200, color: '#0f766e', category: 'Crafts & Fun' },
          { name: 'Handcrafted Candle', emoji: '🕯️', priceCents: 600, color: '#6d28d9', category: 'Crafts & Fun' },
          { name: 'Raffle Ticket', emoji: '🎟️', priceCents: 200, color: '#0284c7', category: 'Crafts & Fun' }
        ];

    var articles = specs.map(function (spec, index) {
      return {
        id: projectId === 'proj_xmas_demo' ? 'art_demo_' + (index + 1) : uid('art'),
        projectId: projectId,
        name: spec.name,
        priceCents: spec.priceCents,
        category: spec.category,
        color: spec.color,
        imageType: 'emoji',
        imageValue: spec.emoji,
        stockEnabled: false,
        stockQty: null,
        sortOrder: index,
        active: true,
        createdAt: now + index,
        updatedAt: now + index
      };
    });

    return { project: project, articles: articles };
  }

  function createDemoProject(lang, forceFixedId) {
    var resolvedLang =
      lang === 'fr' || lang === 'en'
        ? lang
        : (window.Caisse.i18n ? window.Caisse.i18n.getLang() : detectBrowserLang());

    return getProject('proj_xmas_demo').then(function (existing) {
      var projectId = (forceFixedId || !existing) ? 'proj_xmas_demo' : uid('proj');
      var payload = buildDemoPayload(projectId, resolvedLang);
      return putInStore('projects', payload.project)
        .then(function () {
          return putManyInStore('articles', payload.articles);
        })
        .then(function () {
          return clone(payload.project);
        });
    });
  }

  // ---- PUBLIC API ----

  function init() {
    if (initPromise) return initPromise;

    initPromise = openIDB()
      .then(function (db) {
        idbInstance = db;
        useLocalStorage = false;
      })
      .catch(function () {
        useLocalStorage = true;
      })
      .then(function () {
        return Promise.all([getProjects(), getSettings()]);
      })
      .then(function (res) {
        var projects = res[0];
        var settings = res[1];
        var initialLang = settings.lang || settings.language || detectBrowserLang();

        if (projects.length === 0) {
          return createDemoProject(initialLang, true).then(function (demoProj) {
            return saveSettings({
              activeProjectId: demoProj.id,
              lang: initialLang
            });
          });
        }

        var exists = projects.some(function (p) {
          return p.id === settings.activeProjectId;
        });
        if (!exists) {
          return saveSettings({ activeProjectId: projects[0].id });
        }
        return settings;
      })
      .then(function () {
        return true;
      });

    return initPromise;
  }

  // Settings
  function getSettings() {
    return getByKey('meta', 'settings').then(function (rec) {
      var stored = rec && rec.value ? rec.value : {};
      var merged = Object.assign({}, DEFAULT_SETTINGS, stored);
      var resolvedLang = stored.lang || stored.language || merged.lang || detectBrowserLang();
      merged.lang = resolvedLang;
      merged.language = resolvedLang;
      return merged;
    });
  }

  function saveSettings(partial) {
    return getSettings().then(function (current) {
      var patch = partial || {};
      var merged = Object.assign({}, current, patch);
      if (patch.lang && !patch.language) {
        merged.language = patch.lang;
      } else if (patch.language && !patch.lang) {
        merged.lang = patch.language;
      }
      return putInStore('meta', { key: 'settings', value: merged }).then(function () {
        return merged;
      });
    });
  }

  // Projects
  function getProjects() {
    return getAllFromStore('projects').then(function (list) {
      return list.sort(function (a, b) {
        return (a.createdAt || 0) - (b.createdAt || 0);
      });
    });
  }

  function getProject(id) {
    if (!id) return Promise.resolve(null);
    return getByKey('projects', id);
  }

  function saveProject(project) {
    var now = Date.now();
    var src = project || {};
    var isNew = !src.id;
    var record = Object.assign(
      {
        id: isNew ? uid('proj') : src.id,
        name: 'Untitled Project',
        emoji: '🛍️',
        color: '#1b4332',
        currency: 'EUR',
        startingFloatCents: 0,
        createdAt: now,
        updatedAt: now
      },
      src
    );
    if (!record.id) record.id = uid('proj');
    if (!record.name || !String(record.name).trim()) record.name = 'Untitled Project';
    record.startingFloatCents = Math.max(0, Math.round(Number(record.startingFloatCents) || 0));
    record.updatedAt = now;
    if (!record.createdAt) record.createdAt = now;

    return putInStore('projects', record);
  }

  function deleteProject(id) {
    return Promise.all([
      getArticles(id),
      getTransactions(id)
    ]).then(function (results) {
      var articles = results[0];
      var txs = results[1];

      var deletions = [deleteFromStore('projects', id)];
      for (var i = 0; i < articles.length; i++) {
        deletions.push(deleteFromStore('articles', articles[i].id));
      }
      for (var j = 0; j < txs.length; j++) {
        deletions.push(deleteFromStore('transactions', txs[j].id));
      }

      return Promise.all(deletions).then(function () {
        return Promise.all([getSettings(), getProjects()]).then(function (res) {
          var settings = res[0];
          var remaining = res[1];
          if (settings.activeProjectId === id) {
            return saveSettings({
              activeProjectId: remaining.length > 0 ? remaining[0].id : null
            });
          }
          return null;
        });
      });
    });
  }

  function duplicateProject(id, newName) {
    return Promise.all([getProject(id), getArticles(id)]).then(function (res) {
      var orig = res[0];
      var origArticles = res[1];
      if (!orig) {
        return Promise.reject(new Error('Project not found'));
      }

      var now = Date.now();
      var copiedProject = {
        id: uid('proj'),
        name: (newName && String(newName).trim()) ? String(newName).trim() : orig.name + ' (Copy)',
        emoji: orig.emoji || '🛍️',
        color: orig.color || '#1b4332',
        currency: orig.currency || 'EUR',
        startingFloatCents: orig.startingFloatCents || 0,
        createdAt: now,
        updatedAt: now
      };

      var copiedArticles = origArticles.map(function (art, idx) {
        return Object.assign({}, clone(art), {
          id: uid('art'),
          projectId: copiedProject.id,
          sortOrder: idx,
          createdAt: now + idx,
          updatedAt: now + idx
        });
      });

      return putInStore('projects', copiedProject)
        .then(function () {
          return putManyInStore('articles', copiedArticles);
        })
        .then(function () {
          return clone(copiedProject);
        });
    });
  }

  // Articles
  function getArticles(projectId) {
    if (!projectId) return Promise.resolve([]);
    return getByIndex('articles', 'projectId', projectId).then(function (list) {
      return list.sort(function (a, b) {
        var orderDiff = (a.sortOrder !== undefined ? a.sortOrder : 99999) - (b.sortOrder !== undefined ? b.sortOrder : 99999);
        if (orderDiff !== 0) return orderDiff;
        return (a.createdAt || 0) - (b.createdAt || 0);
      });
    });
  }

  function saveArticle(article) {
    var now = Date.now();
    var needsOrder = article.sortOrder === undefined || article.sortOrder === null;

    var orderPromise = needsOrder && article.projectId
      ? getArticles(article.projectId).then(function (list) {
          var maxOrder = -1;
          for (var i = 0; i < list.length; i++) {
            if (typeof list[i].sortOrder === 'number' && list[i].sortOrder > maxOrder) {
              maxOrder = list[i].sortOrder;
            }
          }
          return maxOrder + 1;
        })
      : Promise.resolve(article.sortOrder || 0);

    return orderPromise.then(function (sortOrder) {
      var stockEnabled = Boolean(article.stockEnabled);
      var record = Object.assign(
        {
          id: article.id || uid('art'),
          projectId: article.projectId,
          name: 'Article',
          priceCents: 0,
          category: '',
          color: '#15803d',
          imageType: 'emoji',
          imageValue: '🏷️',
          stockEnabled: false,
          stockQty: null,
          sortOrder: sortOrder,
          active: true,
          createdAt: now,
          updatedAt: now
        },
        article
      );

      record.id = record.id || uid('art');
      record.priceCents = Math.max(0, Math.round(Number(record.priceCents) || 0));
      record.stockEnabled = stockEnabled;
      record.stockQty = stockEnabled ? Math.max(0, Math.round(Number(article.stockQty) || 0)) : null;
      record.sortOrder = sortOrder;
      record.active = article.active !== false;
      record.updatedAt = now;
      if (!record.createdAt) record.createdAt = now;

      return putInStore('articles', record);
    });
  }

  function deleteArticle(id) {
    return deleteFromStore('articles', id);
  }

  function reorderArticles(projectId, orderedIds) {
    if (!projectId || !Array.isArray(orderedIds)) return Promise.resolve();
    return getArticles(projectId).then(function (articles) {
      var orderMap = {};
      for (var i = 0; i < orderedIds.length; i++) {
        orderMap[orderedIds[i]] = i;
      }

      var updated = [];
      var fallbackIdx = orderedIds.length;
      for (var j = 0; j < articles.length; j++) {
        var art = clone(articles[j]);
        if (orderMap[art.id] !== undefined) {
          art.sortOrder = orderMap[art.id];
        } else {
          art.sortOrder = fallbackIdx++;
        }
        art.updatedAt = Date.now();
        updated.push(art);
      }

      return putManyInStore('articles', updated);
    });
  }

  function adjustArticleStock(articleId, delta) {
    if (!articleId || !delta) return Promise.resolve(null);
    return getByKey('articles', articleId).then(function (article) {
      if (!article || !article.stockEnabled) return null;
      var nextQty = Math.max(0, (Number(article.stockQty) || 0) + Math.round(delta));
      article.stockQty = nextQty;
      article.updatedAt = Date.now();
      return putInStore('articles', article);
    });
  }

  // Transactions
  function getTransactions(projectId, dateKey) {
    if (!projectId) return Promise.resolve([]);
    var queryPromise = dateKey
      ? getByIndex('transactions', 'projectDate', [projectId, dateKey])
      : getByIndex('transactions', 'projectId', projectId);

    return queryPromise.then(function (list) {
      return list.sort(function (a, b) {
        var tsDiff = (b.timestamp || b.createdAt || 0) - (a.timestamp || a.createdAt || 0);
        if (tsDiff !== 0) return tsDiff;
        return (b.receiptNumber || 0) - (a.receiptNumber || 0);
      });
    });
  }

  function getNextReceiptNumber(projectId, dateKey) {
    var dk = dateKey || (window.Caisse.i18n ? window.Caisse.i18n.todayDateKey() : new Date().toISOString().slice(0, 10));
    return getTransactions(projectId, dk).then(function (list) {
      var maxNo = 0;
      for (var i = 0; i < list.length; i++) {
        var n = Number(list[i].receiptNumber) || 0;
        if (n > maxNo) maxNo = n;
      }
      return maxNo + 1;
    });
  }

  function addTransaction(tx) {
    var ts = tx.timestamp || tx.createdAt || Date.now();
    var dk =
      tx.dateKey ||
      (window.Caisse.i18n
        ? window.Caisse.i18n.dateKeyFromTimestamp(ts)
        : new Date(ts).toISOString().slice(0, 10));

    var receiptPromise = tx.receiptNumber
      ? Promise.resolve(tx.receiptNumber)
      : getNextReceiptNumber(tx.projectId, dk);

    return receiptPromise.then(function (receiptNumber) {
      var totalCents = Math.max(0, Math.round(Number(tx.totalCents) || 0));
      var method = tx.paymentMethod || 'cash';
      var cashTendered = Math.max(
        0,
        Math.round(
          Number(
            tx.cashTenderedCents !== undefined
              ? tx.cashTenderedCents
              : tx.cashPaidCents
          ) || 0
        )
      );
      var cashApplied =
        tx.cashAppliedCents !== undefined
          ? Math.max(0, Math.round(Number(tx.cashAppliedCents) || 0))
          : method === 'cash'
          ? totalCents
          : method === 'split'
          ? Math.min(totalCents, cashTendered)
          : 0;
      var cardApplied =
        tx.cardAppliedCents !== undefined
          ? Math.max(0, Math.round(Number(tx.cardAppliedCents) || 0))
          : tx.cardPaidCents !== undefined
          ? Math.max(0, Math.round(Number(tx.cardPaidCents) || 0))
          : method === 'card'
          ? totalCents
          : method === 'split'
          ? Math.max(0, totalCents - cashApplied)
          : 0;
      var changeGiven =
        tx.changeGivenCents !== undefined
          ? Math.max(0, Math.round(Number(tx.changeGivenCents) || 0))
          : tx.changeCents !== undefined
          ? Math.max(0, Math.round(Number(tx.changeCents) || 0))
          : Math.max(0, cashTendered - cashApplied);

      var record = {
        id: tx.id || uid('tx'),
        projectId: tx.projectId,
        receiptNumber: receiptNumber,
        dateKey: dk,
        timestamp: ts,
        createdAt: ts,
        items: Array.isArray(tx.items) ? clone(tx.items) : [],
        totalCents: totalCents,
        paymentMethod: method,
        cashTenderedCents: cashTendered,
        cashAppliedCents: cashApplied,
        cardAppliedCents: cardApplied,
        changeGivenCents: changeGiven,
        cashPaidCents: cashTendered,
        cardPaidCents: cardApplied,
        changeCents: changeGiven,
        note: tx.note ? String(tx.note).trim() : '',
        voided: Boolean(tx.voided),
        voidedAt: tx.voided ? (tx.voidedAt || Date.now()) : null
      };

      return putInStore('transactions', record);
    });
  }

  function voidTransaction(txId) {
    return getByKey('transactions', txId).then(function (tx) {
      if (!tx) return null;
      tx.voided = true;
      tx.voidedAt = Date.now();
      return putInStore('transactions', tx);
    });
  }

  function restoreTransaction(txId) {
    return getByKey('transactions', txId).then(function (tx) {
      if (!tx) return null;
      tx.voided = false;
      tx.voidedAt = null;
      return putInStore('transactions', tx);
    });
  }

  // Backup & Restore
  function exportAllData() {
    return Promise.all([
      getSettings(),
      getAllFromStore('projects'),
      getAllFromStore('articles'),
      getAllFromStore('transactions')
    ]).then(function (res) {
      return {
        version: 1,
        app: 'CaissePOS',
        exportedAt: new Date().toISOString(),
        settings: res[0],
        projects: res[1],
        articles: res[2],
        transactions: res[3]
      };
    });
  }

  function importAllData(payload, mode) {
    var importMode = mode === 'replace' ? 'replace' : 'merge';

    if (
      !payload ||
      typeof payload !== 'object' ||
      !Array.isArray(payload.projects) ||
      !Array.isArray(payload.articles) ||
      !Array.isArray(payload.transactions)
    ) {
      return Promise.reject(new Error('Invalid backup format'));
    }

    var prepPromise =
      importMode === 'replace'
        ? Promise.all([
            clearStore('projects'),
            clearStore('articles'),
            clearStore('transactions')
          ])
        : Promise.resolve();

    return prepPromise
      .then(function () {
        return Promise.all([
          putManyInStore('projects', payload.projects),
          putManyInStore('articles', payload.articles),
          putManyInStore('transactions', payload.transactions)
        ]);
      })
      .then(function () {
        if (payload.settings && typeof payload.settings === 'object') {
          return saveSettings(payload.settings);
        }
        return null;
      })
      .then(function () {
        return Promise.all([getSettings(), getProjects()]).then(function (res) {
          var settings = res[0];
          var projects = res[1];
          if (
            projects.length > 0 &&
            !projects.some(function (p) {
              return p.id === settings.activeProjectId;
            })
          ) {
            return saveSettings({ activeProjectId: projects[0].id });
          }
          return null;
        });
      })
      .then(function () {
        return {
          projectsCount: payload.projects.length,
          articlesCount: payload.articles.length,
          transactionsCount: payload.transactions.length
        };
      });
  }

  window.Caisse.db = {
    init: init,
    uid: uid,
    getSettings: getSettings,
    saveSettings: saveSettings,
    getProjects: getProjects,
    getProject: getProject,
    saveProject: saveProject,
    deleteProject: deleteProject,
    duplicateProject: duplicateProject,
    getArticles: getArticles,
    saveArticle: saveArticle,
    deleteArticle: deleteArticle,
    reorderArticles: reorderArticles,
    adjustArticleStock: adjustArticleStock,
    getTransactions: getTransactions,
    addTransaction: addTransaction,
    voidTransaction: voidTransaction,
    restoreTransaction: restoreTransaction,
    getNextReceiptNumber: getNextReceiptNumber,
    exportAllData: exportAllData,
    importAllData: importAllData,
    createDemoProject: createDemoProject
  };
})();
