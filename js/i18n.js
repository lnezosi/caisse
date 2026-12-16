(function () {
  'use strict';

  window.Caisse = window.Caisse || {};

  var currentLang = (
    typeof navigator !== 'undefined' &&
    navigator.language &&
    navigator.language.toLowerCase().indexOf('fr') === 0
  ) ? 'fr' : 'en';

  var CURRENCY_META = {
    EUR: { symbol: '€', after: true, code: 'EUR' },
    USD: { symbol: '$', after: false, code: 'USD' },
    GBP: { symbol: '£', after: false, code: 'GBP' },
    CHF: { symbol: 'CHF', after: false, code: 'CHF' }
  };

  var CURRENCY_DENOMINATIONS = {
    EUR: [5000, 2000, 1000, 500, 200, 100, 50, 20, 10, 5, 2, 1],
    USD: [10000, 5000, 2000, 1000, 500, 100, 25, 10, 5, 1],
    GBP: [5000, 2000, 1000, 500, 200, 100, 50, 20, 10, 5, 2, 1],
    CHF: [10000, 5000, 2000, 1000, 500, 200, 100, 50, 20, 10, 5]
  };

  var TRANSLATIONS = {
    en: {
      // Navigation
      'nav.register': 'Register',
      'nav.articles': 'Articles',
      'nav.reports': 'Reports',

      // Register
      'register.allCategories': 'All',
      'register.customAmount': 'Custom Amount',
      'register.customItemName': 'Custom Item',
      'register.searchPlaceholder': 'Search articles…',
      'register.cartTitle': 'Current Order',
      'register.cartEmpty': 'Order is empty',
      'register.cartEmptyHint': 'Tap any article on the left to add it to the order.',
      'register.clearCart': 'Clear',
      'register.holdOrder': 'Hold',
      'register.heldOrders': 'Held Orders',
      'register.resumeOrder': 'Resume',
      'register.deleteHeld': 'Discard',
      'register.itemsCount': '{count} items',
      'register.total': 'Total',
      'register.payCash': 'Cash',
      'register.payCard': 'Card',
      'register.paySplit': 'Split',
      'register.soldOut': 'Sold out',
      'register.leftInStock': '{count} left',
      'register.addCustom': 'Add Custom Amount',
      'register.customLabelPlaceholder': 'Optional label (e.g. Donation)',
      'register.enterAmount': 'Enter amount',
      'register.addToCart': 'Add to Order',
      'register.quickAddArticle': 'Add First Article',

      // Payments
      'pay.cashTitle': 'Cash Payment',
      'pay.cardTitle': 'Card Payment',
      'pay.splitTitle': 'Split Payment (Cash + Card)',
      'pay.totalDue': 'Total Due',
      'pay.cashReceived': 'Cash Received',
      'pay.exact': 'Exact',
      'pay.changeToGive': 'Change to Give',
      'pay.stillNeeded': 'Still Needed',
      'pay.suggestedChange': 'Suggested Change',
      'pay.confirmCash': 'Complete Cash Sale',
      'pay.confirmCard': 'Confirm Card Paid',
      'pay.confirmSplit': 'Complete Split Sale',
      'pay.terminalPrompt': 'Process payment on your card reader, then confirm below.',
      'pay.cashPortion': 'Cash Portion',
      'pay.cardRemaining': 'Remaining on Card',
      'pay.cashExceedsTotal': 'Cash portion covers the full total — use Cash payment instead.',
      'pay.saleComplete': 'Sale Complete!',
      'pay.receiptNo': 'Receipt #{number}',
      'pay.paidByCash': 'Paid by Cash',
      'pay.paidByCard': 'Paid by Card',
      'pay.paidBySplit': 'Paid by Cash + Card',
      'pay.newSale': 'New Sale',
      'pay.clear': 'Clear',
      'pay.back': 'Back',
      'pay.notePlaceholder': 'Optional order note…',

      // Articles / Catalog
      'articles.title': 'Articles',
      'articles.subtitle': 'Manage items, prices, photos, and stock for this event.',
      'articles.addNew': 'New Article',
      'articles.editTitle': 'Edit Article',
      'articles.newTitle': 'New Article',
      'articles.name': 'Article Name',
      'articles.namePlaceholder': 'e.g. Hot Chocolate',
      'articles.price': 'Price',
      'articles.category': 'Category',
      'articles.categoryPlaceholder': 'e.g. Drinks, Food, Crafts',
      'articles.color': 'Tile Color',
      'articles.image': 'Visual / Photo',
      'articles.tabPhoto': 'Photo',
      'articles.tabIcon': 'Emoji Icon',
      'articles.tabUrl': 'Image URL',
      'articles.uploadPhoto': 'Choose Photo',
      'articles.takePhoto': 'Take Photo',
      'articles.removePhoto': 'Remove Photo',
      'articles.urlPlaceholder': 'https://example.com/photo.jpg',
      'articles.stockTracking': 'Track stock quantity',
      'articles.stockQty': 'Quantity in stock',
      'articles.preview': 'Tile Preview',
      'articles.save': 'Save Article',
      'articles.cancel': 'Cancel',
      'articles.delete': 'Delete',
      'articles.duplicate': 'Duplicate',
      'articles.confirmDelete': 'Delete "{name}"? Past sales reports will keep its history.',
      'articles.empty': 'No articles yet. Add your first item to start selling!',
      'articles.lockedNotice': 'Volunteer Lock is enabled. Unlock in Settings to edit articles.',
      'articles.moveUp': 'Move up',
      'articles.moveDown': 'Move down',

      // Reports
      'reports.title': 'Sales Reports',
      'reports.today': 'Today',
      'reports.allTime': 'All Time',
      'reports.selectDate': 'Date',
      'reports.exportCsv': 'Export CSV',
      'reports.printReport': 'Print Z-Report',
      'reports.totalRevenue': 'Total Revenue',
      'reports.cashSales': 'Cash Sales',
      'reports.cardSales': 'Card Sales',
      'reports.salesCount': 'Transactions',
      'reports.avgBasket': 'Avg. Order',
      'reports.expectedDrawer': 'Expected Cash Drawer',
      'reports.startingFloat': 'Starting Float',
      'reports.articleSubtotals': 'Sales by Article',
      'reports.articleCol': 'Article',
      'reports.qtyCol': 'Qty',
      'reports.unitPriceCol': 'Avg. Price',
      'reports.subtotalCol': 'Subtotal',
      'reports.shareCol': 'Share',
      'reports.noSales': 'No sales recorded for this period yet.',
      'reports.transactions': 'Transactions',
      'reports.void': 'Void',
      'reports.restore': 'Restore',
      'reports.voided': 'Voided',
      'reports.confirmVoid': 'Void receipt #{number}? Its amount will be excluded from totals.',
      'reports.itemsSold': '{count} items sold',
      'reports.summary': 'Summary',
      'reports.txCount': '{count} sales',
      'reports.cashDrawerNote': 'Starting float ({float}) + Cash sales ({cash})',

      // Projects / Events
      'projects.title': 'Projects & Events',
      'projects.subtitle': 'Each project keeps its own catalog, currency, and sales history.',
      'projects.newProject': 'New Project',
      'projects.editProject': 'Edit Project',
      'projects.name': 'Project Name',
      'projects.namePlaceholder': 'e.g. School Christmas Market',
      'projects.emoji': 'Icon',
      'projects.color': 'Theme Color',
      'projects.currency': 'Currency',
      'projects.startingFloat': 'Starting Cash Float',
      'projects.create': 'Create Project',
      'projects.save': 'Save Project',
      'projects.duplicate': 'Duplicate',
      'projects.delete': 'Delete',
      'projects.confirmDelete': 'Delete project "{name}" and all its articles and sales? This cannot be undone.',
      'projects.cannotDeleteLast': 'You must keep at least one project.',
      'projects.switch': 'Open',
      'projects.active': 'Active',
      'projects.articlesCount': '{count} articles',
      'projects.loadDemo': 'Load Christmas Market Demo',

      // Settings
      'settings.title': 'Settings',
      'settings.projectSection': 'Current Project',
      'settings.appSection': 'Register & Preferences',
      'settings.backupSection': 'Backup & Restore',
      'settings.volunteerLock': 'Volunteer Lock',
      'settings.volunteerLockHint': 'Prevents accidental editing of articles, prices, or projects during rush hours.',
      'settings.pinOptional': 'Optional 4-digit PIN',
      'settings.pinPlaceholder': 'e.g. 1234',
      'settings.enterPin': 'Enter PIN to unlock',
      'settings.wrongPin': 'Incorrect PIN. Please try again.',
      'settings.soundEffects': 'Sound Effects',
      'settings.wakeLock': 'Keep Screen Awake',
      'settings.wakeLockHint': 'Prevents the tablet screen from dimming while the register is open.',
      'settings.language': 'Language',
      'settings.exportBackup': 'Export Full Backup (JSON)',
      'settings.importBackup': 'Import Backup (JSON)',
      'settings.importSuccess': 'Backup restored: {projects} projects, {articles} articles, {transactions} sales.',
      'settings.importError': 'Could not read backup file. Please select a valid Caisse JSON export.',
      'settings.installApp': 'Install App on Device',
      'settings.installHint': 'Use offline like a native register app on your tablet or phone.',
      'settings.aboutOffline': '100% offline-first. All data stays privately on this device.',

      // Common
      'common.cancel': 'Cancel',
      'common.save': 'Save',
      'common.close': 'Close',
      'common.delete': 'Delete',
      'common.edit': 'Edit',
      'common.confirm': 'Confirm',
      'common.yes': 'Yes',
      'common.no': 'No',
      'common.locked': 'Locked',
      'common.unlocked': 'Unlocked'
    },

    fr: {
      // Navigation
      'nav.register': 'Caisse',
      'nav.articles': 'Articles',
      'nav.reports': 'Bilan',

      // Register
      'register.allCategories': 'Tout',
      'register.customAmount': 'Montant libre',
      'register.customItemName': 'Article libre',
      'register.searchPlaceholder': 'Rechercher un article…',
      'register.cartTitle': 'Commande en cours',
      'register.cartEmpty': 'Commande vide',
      'register.cartEmptyHint': 'Touchez un article à gauche pour l’ajouter à la commande.',
      'register.clearCart': 'Vider',
      'register.holdOrder': 'Mettre en attente',
      'register.heldOrders': 'Commandes en attente',
      'register.resumeOrder': 'Reprendre',
      'register.deleteHeld': 'Supprimer',
      'register.itemsCount': '{count} articles',
      'register.total': 'Total',
      'register.payCash': 'Espèces',
      'register.payCard': 'Carte bancaire',
      'register.paySplit': 'Paiement mixte',
      'register.soldOut': 'Épuisé',
      'register.leftInStock': '{count} restant(s)',
      'register.addCustom': 'Ajouter un montant libre',
      'register.customLabelPlaceholder': 'Libellé optionnel (ex. Don)',
      'register.enterAmount': 'Saisir le montant',
      'register.addToCart': 'Ajouter au panier',
      'register.quickAddArticle': 'Ajouter un premier article',

      // Payments
      'pay.cashTitle': 'Paiement en espèces',
      'pay.cardTitle': 'Paiement par carte bancaire',
      'pay.splitTitle': 'Paiement mixte (Espèces + Carte)',
      'pay.totalDue': 'Total à régler',
      'pay.cashReceived': 'Espèces reçues',
      'pay.exact': 'Appoint',
      'pay.changeToGive': 'Monnaie à rendre',
      'pay.stillNeeded': 'Reste à percevoir',
      'pay.suggestedChange': 'Détail de la monnaie',
      'pay.confirmCash': 'Encaisser en espèces',
      'pay.confirmCard': 'Confirmer la carte bancaire',
      'pay.confirmSplit': 'Valider le paiement mixte',
      'pay.terminalPrompt': 'Encaissez sur le terminal de paiement, puis confirmez ci-dessous.',
      'pay.cashPortion': 'Part en espèces',
      'pay.cardRemaining': 'Reste par carte bancaire',
      'pay.cashExceedsTotal': 'Le montant espèces couvre déjà le total — utilisez le paiement Espèces.',
      'pay.saleComplete': 'Vente enregistrée !',
      'pay.receiptNo': 'Ticket n°{number}',
      'pay.paidByCash': 'Payé en espèces',
      'pay.paidByCard': 'Payé par carte bancaire',
      'pay.paidBySplit': 'Payé en espèces + carte bancaire',
      'pay.newSale': 'Nouvelle vente',
      'pay.clear': 'Effacer',
      'pay.back': 'Retour',
      'pay.notePlaceholder': 'Note optionnelle…',

      // Articles / Catalog
      'articles.title': 'Articles',
      'articles.subtitle': 'Gérez les produits, tarifs, photos et stocks pour cet événement.',
      'articles.addNew': 'Nouvel article',
      'articles.editTitle': 'Modifier l’article',
      'articles.newTitle': 'Nouvel article',
      'articles.name': 'Nom de l’article',
      'articles.namePlaceholder': 'ex. Chocolat chaud',
      'articles.price': 'Prix',
      'articles.category': 'Catégorie',
      'articles.categoryPlaceholder': 'ex. Boissons, Gourmandises, Créations',
      'articles.color': 'Couleur de la touche',
      'articles.image': 'Visuel / Photo',
      'articles.tabPhoto': 'Photo',
      'articles.tabIcon': 'Icône Emoji',
      'articles.tabUrl': 'URL d’image',
      'articles.uploadPhoto': 'Choisir une photo',
      'articles.takePhoto': 'Prendre une photo',
      'articles.removePhoto': 'Retirer la photo',
      'articles.urlPlaceholder': 'https://exemple.fr/photo.jpg',
      'articles.stockTracking': 'Suivre le stock',
      'articles.stockQty': 'Quantité en stock',
      'articles.preview': 'Aperçu de la touche',
      'articles.save': 'Enregistrer',
      'articles.cancel': 'Annuler',
      'articles.delete': 'Supprimer',
      'articles.duplicate': 'Dupliquer',
      'articles.confirmDelete': 'Supprimer « {name} » ? L’historique des ventes sera conservé.',
      'articles.empty': 'Aucun article pour le moment. Ajoutez votre premier produit !',
      'articles.lockedNotice': 'Le verrou bénévole est activé. Déverrouillez dans les Réglages pour modifier les articles.',
      'articles.moveUp': 'Monter',
      'articles.moveDown': 'Descendre',

      // Reports
      'reports.title': 'Bilan du jour',
      'reports.today': 'Aujourd’hui',
      'reports.allTime': 'Tout',
      'reports.selectDate': 'Date',
      'reports.exportCsv': 'Exporter en CSV',
      'reports.printReport': 'Imprimer le rapport Z',
      'reports.totalRevenue': 'Chiffre d’affaires',
      'reports.cashSales': 'Ventes espèces',
      'reports.cardSales': 'Ventes carte bancaire',
      'reports.salesCount': 'Encaissements',
      'reports.avgBasket': 'Panier moyen',
      'reports.expectedDrawer': 'Caisse attendue (espèces)',
      'reports.startingFloat': 'Fond de caisse',
      'reports.articleSubtotals': 'Sous-totaux par article',
      'reports.articleCol': 'Article',
      'reports.qtyCol': 'Qté',
      'reports.unitPriceCol': 'Prix moy.',
      'reports.subtotalCol': 'Sous-total',
      'reports.shareCol': 'Part',
      'reports.noSales': 'Aucune vente enregistrée sur cette période.',
      'reports.transactions': 'Historique des ventes',
      'reports.void': 'Annuler',
      'reports.restore': 'Rétablir',
      'reports.voided': 'Annulée',
      'reports.confirmVoid': 'Annuler le ticket n°{number} ? Son montant sera déduit des totaux.',
      'reports.itemsSold': '{count} articles vendus',
      'reports.summary': 'Synthèse',
      'reports.txCount': '{count} ventes',
      'reports.cashDrawerNote': 'Fond de caisse ({float}) + Ventes espèces ({cash})',

      // Projects / Events
      'projects.title': 'Projets & Événements',
      'projects.subtitle': 'Chaque projet possède son catalogue, sa devise et son historique de ventes.',
      'projects.newProject': 'Nouveau projet',
      'projects.editProject': 'Modifier le projet',
      'projects.name': 'Nom du projet',
      'projects.namePlaceholder': 'ex. Marché de Noël — École',
      'projects.emoji': 'Icône',
      'projects.color': 'Couleur du thème',
      'projects.currency': 'Devise',
      'projects.startingFloat': 'Fond de caisse',
      'projects.create': 'Créer le projet',
      'projects.save': 'Enregistrer',
      'projects.duplicate': 'Dupliquer',
      'projects.delete': 'Supprimer',
      'projects.confirmDelete': 'Supprimer le projet « {name} » ainsi que tous ses articles et ventes ? Action irréversible.',
      'projects.cannotDeleteLast': 'Vous devez conserver au moins un projet.',
      'projects.switch': 'Ouvrir',
      'projects.active': 'Actif',
      'projects.articlesCount': '{count} articles',
      'projects.loadDemo': 'Charger la démo Marché de Noël',

      // Settings
      'settings.title': 'Réglages',
      'settings.projectSection': 'Projet actif',
      'settings.appSection': 'Caisse & Préférences',
      'settings.backupSection': 'Sauvegarde & Restauration',
      'settings.volunteerLock': 'Verrou bénévole',
      'settings.volunteerLockHint': 'Empêche toute modification accidentelle des articles, prix ou projets pendant l’affluence.',
      'settings.pinOptional': 'Code PIN à 4 chiffres (optionnel)',
      'settings.pinPlaceholder': 'ex. 1234',
      'settings.enterPin': 'Saisir le code PIN pour déverrouiller',
      'settings.wrongPin': 'Code PIN incorrect. Veuillez réessayer.',
      'settings.soundEffects': 'Effets sonores',
      'settings.wakeLock': 'Garder l’écran allumé',
      'settings.wakeLockHint': 'Empêche la mise en veille de la tablette pendant l’utilisation de la caisse.',
      'settings.language': 'Langue',
      'settings.exportBackup': 'Exporter la sauvegarde (JSON)',
      'settings.importBackup': 'Importer une sauvegarde (JSON)',
      'settings.importSuccess': 'Sauvegarde restaurée : {projects} projets, {articles} articles, {transactions} ventes.',
      'settings.importError': 'Impossible de lire le fichier. Choisissez une sauvegarde JSON Caisse valide.',
      'settings.installApp': 'Installer l’application',
      'settings.installHint': 'Utilisez Caisse hors ligne comme une vraie caisse sur votre tablette ou téléphone.',
      'settings.aboutOffline': '100 % hors ligne. Toutes vos données restent en privé sur cet appareil.',

      // Common
      'common.cancel': 'Annuler',
      'common.save': 'Enregistrer',
      'common.close': 'Fermer',
      'common.delete': 'Supprimer',
      'common.edit': 'Modifier',
      'common.confirm': 'Confirmer',
      'common.yes': 'Oui',
      'common.no': 'Non',
      'common.locked': 'Verrouillé',
      'common.unlocked': 'Déverrouillé'
    }
  };

  function getLang() {
    return currentLang;
  }

  function setLang(lang) {
    if (lang === 'fr' || lang === 'en') {
      currentLang = lang;
    }
    if (typeof document !== 'undefined' && document.documentElement) {
      document.documentElement.lang = currentLang;
    }
    return currentLang;
  }

  function t(key, params) {
    var dict = TRANSLATIONS[currentLang] || TRANSLATIONS.en;
    var str = Object.prototype.hasOwnProperty.call(dict, key)
      ? dict[key]
      : (Object.prototype.hasOwnProperty.call(TRANSLATIONS.en, key) ? TRANSLATIONS.en[key] : key);

    if (params && typeof params === 'object') {
      str = str.replace(/\{(\w+)\}/g, function (match, name) {
        return params[name] !== undefined && params[name] !== null ? String(params[name]) : match;
      });
    }
    return str;
  }

  function currencySymbol(currency) {
    var code = currency || 'EUR';
    var meta = CURRENCY_META[code] || CURRENCY_META.EUR;
    return meta.symbol;
  }

  function formatGroupedInteger(num, sep) {
    var s = String(num);
    if (s.length <= 3) return s;
    var out = '';
    var count = 0;
    for (var i = s.length - 1; i >= 0; i--) {
      if (count > 0 && count % 3 === 0) {
        out = sep + out;
      }
      out = s[i] + out;
      count++;
    }
    return out;
  }

  function formatMoney(cents, currency) {
    var code = currency || 'EUR';
    var meta = CURRENCY_META[code] || CURRENCY_META.EUR;
    var safeCents = Number.isFinite(Number(cents)) ? Math.round(Number(cents)) : 0;
    var isNegative = safeCents < 0;
    var absCents = Math.abs(safeCents);
    var whole = Math.floor(absCents / 100);
    var frac = String(absCents % 100);
    if (frac.length < 2) frac = '0' + frac;

    var sign = isNegative ? '-' : '';

    if (currentLang === 'fr') {
      var frNum = formatGroupedInteger(whole, '\u202f') + ',' + frac;
      return sign + frNum + '\u00a0' + meta.symbol;
    }

    var enNum = formatGroupedInteger(whole, ',') + '.' + frac;
    if (code === 'CHF') {
      return sign + 'CHF ' + enNum;
    }
    return sign + meta.symbol + enNum;
  }

  function parsePriceToCents(str) {
    if (typeof str === 'number') {
      if (!Number.isFinite(str) || str < 0) return NaN;
      return Math.round(str * 100);
    }
    if (str === null || str === undefined) {
      return 0;
    }

    var raw = String(str).trim();
    if (raw === '') {
      return 0;
    }

    // Remove currency symbols/codes and whitespace
    var cleaned = raw
      .replace(/CHF|EUR|USD|GBP/gi, '')
      .replace(/[€$£\s\u00a0\u202f]/g, '');

    if (cleaned === '') {
      return NaN;
    }

    // Disallow explicit negative or invalid signs
    if (cleaned.indexOf('-') !== -1 || cleaned.indexOf('+') !== -1) {
      return NaN;
    }

    var hasDot = cleaned.indexOf('.') !== -1;
    var hasComma = cleaned.indexOf(',') !== -1;

    if (hasDot && hasComma) {
      // Whichever appears last is treated as decimal separator
      if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
        cleaned = cleaned.replace(/\./g, '').replace(',', '.');
      } else {
        cleaned = cleaned.replace(/,/g, '');
      }
    } else if (hasComma) {
      var commaParts = cleaned.split(',');
      if (commaParts.length > 2) return NaN;
      cleaned = commaParts[0] + '.' + commaParts[1];
    } else if (hasDot) {
      var dotParts = cleaned.split('.');
      if (dotParts.length > 2) return NaN;
    }

    if (!/^(\d+(\.\d*)?|\.\d+)$/.test(cleaned)) {
      return NaN;
    }

    var parts = cleaned.split('.');
    var wholeStr = parts[0] || '0';
    var fracStr = parts[1] || '';

    var whole = parseInt(wholeStr, 10);
    if (!Number.isFinite(whole) || whole < 0) {
      return NaN;
    }

    var paddedFrac = (fracStr + '00').slice(0, 2);
    var cents = whole * 100 + parseInt(paddedFrac, 10);

    // Round half-up if 3rd decimal digit is present
    if (fracStr.length > 2 && parseInt(fracStr.charAt(2), 10) >= 5) {
      cents += 1;
    }

    return cents;
  }

  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function dateKeyFromTimestamp(ts) {
    var d = ts instanceof Date ? ts : new Date(ts);
    if (isNaN(d.getTime())) {
      d = new Date();
    }
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  function todayDateKey() {
    return dateKeyFromTimestamp(new Date());
  }

  function formatTime(ts) {
    var d = ts instanceof Date ? ts : new Date(ts);
    if (isNaN(d.getTime())) return '--:--';
    return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }

  function formatDateDisplay(dateKey) {
    if (!dateKey || typeof dateKey !== 'string') return '';
    var match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey.trim());
    if (!match) return dateKey;

    var year = parseInt(match[1], 10);
    var month = parseInt(match[2], 10) - 1;
    var day = parseInt(match[3], 10);
    var d = new Date(year, month, day);

    try {
      var locale = currentLang === 'fr' ? 'fr-FR' : 'en-GB';
      return new Intl.DateTimeFormat(locale, {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        year: 'numeric'
      }).format(d);
    } catch (err) {
      return dateKey;
    }
  }

  function computeChangeBreakdown(changeCents, currency) {
    var remaining = Number.isFinite(Number(changeCents)) ? Math.round(Number(changeCents)) : 0;
    if (remaining <= 0) {
      return [];
    }

    var code = currency || 'EUR';
    var denoms = CURRENCY_DENOMINATIONS[code] || CURRENCY_DENOMINATIONS.EUR;
    var breakdown = [];

    for (var i = 0; i < denoms.length; i++) {
      var denom = denoms[i];
      if (remaining >= denom) {
        var count = Math.floor(remaining / denom);
        remaining -= count * denom;
        breakdown.push({
          denomCents: denom,
          count: count
        });
      }
      if (remaining === 0) break;
    }

    return breakdown;
  }

  window.Caisse.i18n = {
    getLang: getLang,
    setLang: setLang,
    t: t,
    CURRENCY_META: CURRENCY_META,
    CURRENCY_DENOMINATIONS: CURRENCY_DENOMINATIONS,
    formatMoney: formatMoney,
    currencySymbol: currencySymbol,
    parsePriceToCents: parsePriceToCents,
    todayDateKey: todayDateKey,
    dateKeyFromTimestamp: dateKeyFromTimestamp,
    formatTime: formatTime,
    formatDateDisplay: formatDateDisplay,
    computeChangeBreakdown: computeChangeBreakdown
  };
})();
