(function () {
  'use strict';

  window.Caisse = window.Caisse || {};

  var state = {
    settings: null,
    projects: [],
    activeProject: null,
    articles: [],
    todayTransactions: [],
    activeView: 'register',
    deferredInstallPrompt: null,
    wakeLockSentinel: null
  };

  var currentModalOptions = null;

  function getDeps() {
    return {
      i18n: window.Caisse.i18n,
      icons: window.Caisse.icons,
      audio: window.Caisse.audio,
      media: window.Caisse.media,
      db: window.Caisse.db,
      register: window.Caisse.register,
      catalog: window.Caisse.catalog,
      reports: window.Caisse.reports
    };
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
    return '#1b4332';
  }

  function applyThemeAccent(project) {
    var color = safeColor(project && project.color ? project.color : '#1b4332');
    document.documentElement.style.setProperty('--project-accent', color);
    var themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute('content', color);
    }
    document.title = project && project.name ? project.name + ' — Caisse' : 'Caisse';
  }

  function updateTopbar() {
    var deps = getDeps();
    var i18n = deps.i18n;
    var lang = i18n && i18n.getLang ? i18n.getLang() : 'en';
    var project = state.activeProject;
    var settings = state.settings || {};
    var locked = Boolean(settings.volunteerLocked);
    var soundOn = settings.soundEnabled !== false;

    document.documentElement.lang = lang;
    applyThemeAccent(project);

    var pillEmoji = document.getElementById('project-pill-emoji');
    var pillName = document.getElementById('project-pill-name');
    var pillChevron = document.getElementById('project-pill-chevron');
    if (pillEmoji) pillEmoji.textContent = (project && project.emoji) || '🎄';
    if (pillName) pillName.textContent = (project && project.name) || 'Caisse';
    if (pillChevron) pillChevron.innerHTML = iconSvg('chevronDown', 16);

    var tabRegister = document.getElementById('tab-register');
    var tabArticles = document.getElementById('tab-articles');
    var tabReports = document.getElementById('tab-reports');
    if (tabRegister) {
      tabRegister.innerHTML = iconSvg('cart', 18) + '<span>' + esc(tr('nav.register', 'Register', 'Caisse')) + '</span>';
    }
    if (tabArticles) {
      tabArticles.innerHTML = iconSvg('grid', 18) + '<span>' + esc(tr('nav.articles', 'Articles', 'Articles')) + '</span>';
    }
    if (tabReports) {
      tabReports.innerHTML = iconSvg('chart', 18) + '<span>' + esc(tr('nav.reports', 'Reports', 'Rapports')) + '</span>';
    }

    var lockBtn = document.getElementById('btn-volunteer-lock');
    if (lockBtn) {
      lockBtn.innerHTML = iconSvg(locked ? 'lock' : 'unlock', 19);
      lockBtn.classList.toggle('active', locked);
      var lockTitle = locked
        ? tr('common.locked', 'Locked', 'Verrouillé') + ' — ' + tr('settings.volunteerLock', 'Volunteer Lock', 'Verrouillage bénévole')
        : tr('common.unlocked', 'Unlocked', 'Déverrouillé') + ' — ' + tr('settings.volunteerLock', 'Volunteer Lock', 'Verrouillage bénévole');
      lockBtn.title = lockTitle;
      lockBtn.setAttribute('aria-label', lockTitle);
    }

    var soundBtn = document.getElementById('btn-sound-toggle');
    if (soundBtn) {
      soundBtn.innerHTML = iconSvg(soundOn ? 'soundOn' : 'soundOff', 19);
      var soundTitle = tr('settings.soundEffects', 'Sound Effects', 'Effets sonores') + ': ' + (soundOn ? 'ON' : 'OFF');
      soundBtn.title = soundTitle;
      soundBtn.setAttribute('aria-label', soundTitle);
    }

    var langBtn = document.getElementById('btn-lang-toggle');
    if (langBtn) {
      langBtn.textContent = lang === 'fr' ? '🇫🇷 FR' : '🇬🇧 EN';
      var langTitle = lang === 'fr' ? 'Switch to English' : 'Passer en français';
      langBtn.title = langTitle;
      langBtn.setAttribute('aria-label', langTitle);
    }

    var settingsBtn = document.getElementById('btn-settings');
    if (settingsBtn) {
      settingsBtn.innerHTML = iconSvg('settings', 19);
      var setTitle = tr('settings.title', 'Settings', 'Réglages');
      settingsBtn.title = setTitle;
      settingsBtn.setAttribute('aria-label', setTitle);
    }
  }

  function renderActiveView() {
    var deps = getDeps();
    if (state.activeView === 'register' && deps.register && typeof deps.register.render === 'function') {
      deps.register.render();
    } else if (state.activeView === 'articles' && deps.catalog && typeof deps.catalog.render === 'function') {
      deps.catalog.render();
    } else if (state.activeView === 'reports' && deps.reports && typeof deps.reports.render === 'function') {
      deps.reports.render();
    }
  }

  async function refreshData() {
    var deps = getDeps();
    var db = deps.db;
    var i18n = deps.i18n;

    var settings = await db.getSettings();
    var lang = settings.language || settings.lang || (i18n ? i18n.getLang() : 'en');
    settings.language = lang;
    settings.lang = lang;
    state.settings = settings;

    if (i18n && i18n.getLang() !== lang) {
      i18n.setLang(lang);
    }

    var projects = await db.getProjects();
    if (!projects || projects.length === 0) {
      var demo = await db.createDemoProject(lang);
      projects = await db.getProjects();
      if (demo) {
        await db.saveSettings({ activeProjectId: demo.id });
        state.settings.activeProjectId = demo.id;
      }
    }
    state.projects = projects;

    var active = projects.find(function (p) { return p.id === state.settings.activeProjectId; }) || projects[0] || null;
    if (active && state.settings.activeProjectId !== active.id) {
      await db.saveSettings({ activeProjectId: active.id });
      state.settings.activeProjectId = active.id;
    }
    state.activeProject = active;

    if (active) {
      var todayKey = i18n && i18n.todayDateKey ? i18n.todayDateKey() : new Date().toISOString().slice(0, 10);
      var results = await Promise.all([
        db.getArticles(active.id),
        db.getTransactions(active.id, todayKey)
      ]);
      state.articles = results[0] || [];
      state.todayTransactions = results[1] || [];
    } else {
      state.articles = [];
      state.todayTransactions = [];
    }

    updateTopbar();
    renderActiveView();
  }

  function switchView(viewName) {
    if (viewName !== 'register' && viewName !== 'articles' && viewName !== 'reports') return;
    state.activeView = viewName;

    document.querySelectorAll('.view').forEach(function (sec) {
      sec.classList.toggle('active', sec.id === 'view-' + viewName);
    });
    document.querySelectorAll('.nav-tab').forEach(function (tab) {
      var active = tab.getAttribute('data-view') === viewName;
      tab.classList.toggle('active', active);
      tab.setAttribute('aria-selected', active ? 'true' : 'false');
    });

    renderActiveView();
  }

  async function switchProject(projectId) {
    var deps = getDeps();
    var target = state.projects.find(function (p) { return p.id === projectId; });
    if (!target) return;

    await deps.db.saveSettings({ activeProjectId: target.id });
    if (deps.audio) deps.audio.playSuccess();
    closeModal();
    await refreshData();
    toast((target.emoji ? target.emoji + ' ' : '') + target.name, 'success');
  }

  function openModal(html, options) {
    var root = document.getElementById('modal-root');
    if (!root) return null;

    var opts = options || {};
    var size = opts.size || 'md';
    var sizeClass = size === 'sm' ? 'modal-sm' : (size === 'lg' ? 'modal-lg' : 'modal-md');

    currentModalOptions = {
      closable: opts.closable !== false,
      onClose: typeof opts.onClose === 'function' ? opts.onClose : null
    };

    root.innerHTML =
      '<div class="modal ' + sizeClass + '" role="dialog" aria-modal="true">' +
        html +
      '</div>';

    var modalEl = root.querySelector('.modal');

    // Ensure register.js's .modal-card wrapper flex-scrolls smoothly inside .modal
    var modalCard = modalEl && modalEl.querySelector(':scope > .modal-card');
    if (modalCard) {
      modalCard.style.display = 'flex';
      modalCard.style.flexDirection = 'column';
      modalCard.style.minHeight = '0';
      modalCard.style.flex = '1 1 auto';
      modalCard.style.overflow = 'hidden';
    }

    root.setAttribute('aria-hidden', 'false');

    if (typeof opts.onOpen === 'function' && modalEl) {
      opts.onOpen(modalEl);
    }

    return modalEl;
  }

  function closeModal() {
    var root = document.getElementById('modal-root');
    if (!root) return;
    if (root.getAttribute('aria-hidden') === 'true' && !root.innerHTML) return;

    var cb = currentModalOptions && currentModalOptions.onClose;
    currentModalOptions = null;

    root.setAttribute('aria-hidden', 'true');
    root.innerHTML = '';

    if (typeof cb === 'function') {
      try {
        cb();
      } catch (err) {
        // Ignore onClose errors
      }
    }
  }

  function toast(message, type) {
    var root = document.getElementById('toast-root');
    if (!root) return;

    var kind = type === 'success' ? 'toast-success' : (type === 'error' ? 'toast-error' : 'toast-info');
    var el = document.createElement('div');
    el.className = 'toast ' + kind;
    el.textContent = String(message || '');
    root.appendChild(el);

    setTimeout(function () {
      el.style.transition = 'opacity 0.22s ease, transform 0.22s ease';
      el.style.opacity = '0';
      el.style.transform = 'translateY(8px)';
      setTimeout(function () {
        if (el.parentNode) el.parentNode.removeChild(el);
      }, 240);
    }, 3000);
  }

  async function setVolunteerLocked(nextLocked) {
    var deps = getDeps();
    await deps.db.saveSettings({ volunteerLocked: Boolean(nextLocked) });
    if (state.settings) state.settings.volunteerLocked = Boolean(nextLocked);
    if (deps.audio) deps.audio.playTap();
    updateTopbar();
    renderActiveView();
    toast(
      nextLocked
        ? tr('settings.volunteerLock', 'Volunteer Lock', 'Verrouillage bénévole') + ': ' + tr('common.locked', 'Locked', 'Verrouillé')
        : tr('settings.volunteerLock', 'Volunteer Lock', 'Verrouillage bénévole') + ': ' + tr('common.unlocked', 'Unlocked', 'Déverrouillé'),
      'info'
    );
  }

  function toggleVolunteerLock() {
    var settings = state.settings || {};
    var isLocked = Boolean(settings.volunteerLocked);
    var pin = String(settings.lockPin || '').trim();

    if (isLocked && pin) {
      openPinUnlockModal(pin);
      return;
    }

    setVolunteerLocked(!isLocked);
  }

  function openPinUnlockModal(expectedPin) {
    var deps = getDeps();
    var html =
      '<div class="modal-header">' +
        '<h2 class="modal-title">' + iconSvg('lock', 20) + ' <span>' + esc(tr('settings.enterPin', 'Enter PIN to unlock', 'Saisir le code PIN pour déverrouiller')) + '</span></h2>' +
        '<button type="button" class="modal-close" data-modal-close aria-label="' + esc(tr('common.close', 'Close', 'Fermer')) + '">' + iconSvg('close', 18) + '</button>' +
      '</div>' +
      '<form id="pin-unlock-form" novalidate>' +
        '<div class="modal-body">' +
          '<div class="form-group">' +
            '<input type="password" id="pin-unlock-input" class="form-input num" inputmode="numeric" maxlength="8" autocomplete="off" style="font-size:1.8rem;text-align:center;letter-spacing:0.4em;" placeholder="••••">' +
          '</div>' +
          '<div id="pin-unlock-error" style="color:var(--danger);font-size:0.86rem;font-weight:700;text-align:center;min-height:1.2em;"></div>' +
        '</div>' +
        '<div class="modal-footer">' +
          '<button type="button" class="btn btn-secondary" data-modal-close>' + esc(tr('common.cancel', 'Cancel', 'Annuler')) + '</button>' +
          '<button type="submit" class="btn btn-primary">' + iconSvg('unlock', 18) + ' <span>' + esc(tr('common.unlocked', 'Unlock', 'Déverrouiller')) + '</span></button>' +
        '</div>' +
      '</form>';

    openModal(html, {
      size: 'sm',
      onOpen: function (modalEl) {
        var form = modalEl.querySelector('#pin-unlock-form');
        var input = modalEl.querySelector('#pin-unlock-input');
        var errEl = modalEl.querySelector('#pin-unlock-error');
        setTimeout(function () { if (input) input.focus(); }, 60);

        form.addEventListener('submit', async function (e) {
          e.preventDefault();
          var entered = String(input.value || '').trim();
          if (entered === expectedPin) {
            closeModal();
            await setVolunteerLocked(false);
          } else {
            if (deps.audio) deps.audio.playError();
            errEl.textContent = tr('settings.wrongPin', 'Incorrect PIN. Please try again.', 'Code PIN incorrect. Veuillez réessayer.');
            input.value = '';
            input.focus();
          }
        });
      }
    });
  }

  async function toggleSound() {
    var deps = getDeps();
    var current = state.settings ? state.settings.soundEnabled !== false : true;
    var next = !current;
    await deps.db.saveSettings({ soundEnabled: next });
    if (state.settings) state.settings.soundEnabled = next;
    updateTopbar();
    if (next && deps.audio) deps.audio.playTap();
    toast(
      tr('settings.soundEffects', 'Sound Effects', 'Effets sonores') + ': ' + (next ? 'ON' : 'OFF'),
      'info'
    );
  }

  async function setLanguage(nextLang) {
    var deps = getDeps();
    var lang = nextLang === 'fr' ? 'fr' : 'en';
    if (deps.i18n) deps.i18n.setLang(lang);
    await deps.db.saveSettings({ language: lang });
    if (state.settings) {
      state.settings.language = lang;
      state.settings.lang = lang;
    }
    if (deps.audio) deps.audio.playTap();
    updateTopbar();
    renderActiveView();
  }

  async function toggleLang() {
    var deps = getDeps();
    var current = deps.i18n ? deps.i18n.getLang() : 'en';
    var next = current === 'fr' ? 'en' : 'fr';
    await setLanguage(next);
    toast(next === 'fr' ? '🇫🇷 Langue : Français' : '🇬🇧 Language: English', 'info');
  }

  async function toggleWakeLock(enable) {
    var deps = getDeps();
    var want = Boolean(enable);

    if (state.settings) state.settings.wakeLockEnabled = want;
    await deps.db.saveSettings({ wakeLockEnabled: want });

    if (!want) {
      if (state.wakeLockSentinel) {
        try {
          await state.wakeLockSentinel.release();
        } catch (err) {
          // Ignore release errors
        }
        state.wakeLockSentinel = null;
      }
      return false;
    }

    if (!('wakeLock' in navigator) || !navigator.wakeLock || typeof navigator.wakeLock.request !== 'function') {
      return false;
    }

    try {
      state.wakeLockSentinel = await navigator.wakeLock.request('screen');
      state.wakeLockSentinel.addEventListener('release', function () {
        state.wakeLockSentinel = null;
      });
      return true;
    } catch (err) {
      state.wakeLockSentinel = null;
      return false;
    }
  }

  // ---- PROJECT SWITCHER & PROJECT EDITOR MODALS ----

  async function openProjectSwitcherModal() {
    var deps = getDeps();
    var i18n = deps.i18n;
    var locked = Boolean(state.settings && state.settings.volunteerLocked);
    var projects = await deps.db.getProjects();
    state.projects = projects;

    var articleCounts = await Promise.all(
      projects.map(function (p) {
        return deps.db.getArticles(p.id).then(function (list) { return list.length; });
      })
    );

    var cardsHtml = projects.map(function (p, idx) {
      var isActive = state.activeProject && state.activeProject.id === p.id;
      var color = safeColor(p.color);
      var floatText = i18n ? i18n.formatMoney(p.startingFloatCents || 0, p.currency || 'EUR') : '0.00';
      var countText = tr('projects.articlesCount', '{count} articles', '{count} articles', { count: articleCounts[idx] || 0 });
      var canDelete = !locked && projects.length > 1;

      return (
        '<div class="project-card' + (isActive ? ' active' : '') + '" data-project-switch="' + esc(p.id) + '" style="border-left:5px solid ' + esc(color) + ';">' +
          '<div class="project-card-emoji" style="background:' + esc(color) + '18;">' + esc(p.emoji || '🛍️') + '</div>' +
          '<div class="project-card-info">' +
            '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">' +
              '<strong style="font-size:1rem;">' + esc(p.name) + '</strong>' +
              (isActive ? '<span class="badge" style="background:var(--project-accent);color:#fff;">' + esc(tr('projects.active', 'Active', 'Actif')) + '</span>' : '') +
            '</div>' +
            '<div class="muted" style="font-size:0.83rem;">' +
              esc(countText) + ' · ' + esc(p.currency || 'EUR') + ' · ' + esc(tr('reports.startingFloat', 'Float', 'Fond')) + ': ' + esc(floatText) +
            '</div>' +
          '</div>' +
          '<div class="project-card-actions">' +
            '<button type="button" class="icon-btn" data-project-action="edit" data-project-id="' + esc(p.id) + '" title="' + esc(tr('projects.editProject', 'Edit Project', 'Modifier le projet')) + '"' + (locked ? ' disabled' : '') + '>' +
              iconSvg('edit', 17) +
            '</button>' +
            '<button type="button" class="icon-btn" data-project-action="duplicate" data-project-id="' + esc(p.id) + '" title="' + esc(tr('projects.duplicate', 'Duplicate', 'Dupliquer')) + '"' + (locked ? ' disabled' : '') + '>' +
              iconSvg('copy', 17) +
            '</button>' +
            '<button type="button" class="icon-btn" style="color:var(--danger);" data-project-action="delete" data-project-id="' + esc(p.id) + '" title="' + esc(tr('projects.delete', 'Delete', 'Supprimer')) + '"' + (!canDelete ? ' disabled' : '') + '>' +
              iconSvg('trash', 17) +
            '</button>' +
          '</div>' +
        '</div>'
      );
    }).join('');

    var html =
      '<div class="modal-header">' +
        '<h2 class="modal-title">' + iconSvg('folder', 20) + ' <span>' + esc(tr('projects.title', 'Projects & Events', 'Projets & Événements')) + '</span></h2>' +
        '<button type="button" class="modal-close" data-modal-close aria-label="' + esc(tr('common.close', 'Close', 'Fermer')) + '">' + iconSvg('close', 18) + '</button>' +
      '</div>' +
      '<div class="modal-body">' +
        '<p class="muted" style="font-size:0.9rem;margin-bottom:14px;">' + esc(tr('projects.subtitle', 'Each project keeps its own catalog, currency, and sales history.', 'Chaque projet possède son catalogue, sa devise et son historique de ventes.')) + '</p>' +
        '<div class="project-list" id="project-switcher-list">' + cardsHtml + '</div>' +
      '</div>' +
      '<div class="modal-footer" style="justify-content:space-between;flex-wrap:wrap;">' +
        '<button type="button" class="btn btn-secondary btn-sm" id="btn-load-demo-project"' + (locked ? ' disabled' : '') + '>' +
          iconSvg('sparkles', 17) + ' <span>' + esc(tr('projects.loadDemo', 'Load Christmas Market Demo', 'Charger la démo Marché de Noël')) + '</span>' +
        '</button>' +
        '<button type="button" class="btn btn-primary" id="btn-new-project"' + (locked ? ' disabled' : '') + '>' +
          iconSvg('plus', 18) + ' <span>' + esc(tr('projects.newProject', 'New Project', 'Nouveau projet')) + '</span>' +
        '</button>' +
      '</div>';

    openModal(html, {
      size: 'md',
      onOpen: function (modalEl) {
        var listEl = modalEl.querySelector('#project-switcher-list');
        if (listEl) {
          listEl.addEventListener('click', async function (e) {
            var actBtn = e.target.closest('[data-project-action]');
            if (actBtn) {
              e.stopPropagation();
              if (actBtn.disabled) return;
              var action = actBtn.getAttribute('data-project-action');
              var pid = actBtn.getAttribute('data-project-id');
              if (deps.audio) deps.audio.playTap();

              if (action === 'edit') {
                openProjectEditorModal(pid);
              } else if (action === 'duplicate') {
                var orig = projects.find(function (x) { return x.id === pid; });
                var suffix = tr('common.copySuffix', '(Copy)', '(Copie)');
                var copied = await deps.db.duplicateProject(pid, orig ? orig.name + ' ' + suffix : undefined);
                if (deps.audio) deps.audio.playSuccess();
                await deps.db.saveSettings({ activeProjectId: copied.id });
                await refreshData();
                toast(tr('projects.duplicated', 'Project duplicated', 'Projet dupliqué'), 'success');
                openProjectSwitcherModal();
              } else if (action === 'delete') {
                confirmDeleteProject(pid);
              }
              return;
            }

            var card = e.target.closest('[data-project-switch]');
            if (card) {
              var switchId = card.getAttribute('data-project-switch');
              if (switchId) {
                switchProject(switchId);
              }
            }
          });
        }

        var newBtn = modalEl.querySelector('#btn-new-project');
        if (newBtn) {
          newBtn.addEventListener('click', function () {
            if (deps.audio) deps.audio.playTap();
            openProjectEditorModal(null);
          });
        }

        var demoBtn = modalEl.querySelector('#btn-load-demo-project');
        if (demoBtn) {
          demoBtn.addEventListener('click', async function () {
            if (deps.audio) deps.audio.playTap();
            var lang = i18n && i18n.getLang ? i18n.getLang() : 'en';
            var demoProj = await deps.db.createDemoProject(lang);
            if (demoProj && demoProj.id) {
              await deps.db.saveSettings({ activeProjectId: demoProj.id });
            }
            if (deps.audio) deps.audio.playSuccess();
            closeModal();
            await refreshData();
            toast((demoProj && demoProj.emoji ? demoProj.emoji + ' ' : '🎄 ') + (demoProj ? demoProj.name : 'Demo'), 'success');
          });
        }
      }
    });
  }

  function confirmDeleteProject(projectId) {
    var deps = getDeps();
    if (state.projects.length <= 1) {
      toast(tr('projects.cannotDeleteLast', 'You must keep at least one project.', 'Vous devez conserver au moins un projet.'), 'error');
      return;
    }
    var project = state.projects.find(function (p) { return p.id === projectId; });
    if (!project) return;

    var html =
      '<div class="modal-header">' +
        '<h2 class="modal-title">' + esc(tr('projects.delete', 'Delete', 'Supprimer')) + '</h2>' +
        '<button type="button" class="modal-close" data-modal-close aria-label="' + esc(tr('common.close', 'Close', 'Fermer')) + '">' + iconSvg('close', 18) + '</button>' +
      '</div>' +
      '<div class="modal-body">' +
        '<p>' + esc(tr('projects.confirmDelete', 'Delete project "{name}" and all its articles and sales? This cannot be undone.', 'Supprimer le projet « {name} » ainsi que tous ses articles et ventes ? Action irréversible.', { name: project.name })) + '</p>' +
      '</div>' +
      '<div class="modal-footer">' +
        '<button type="button" class="btn btn-secondary" data-modal-close>' + esc(tr('common.cancel', 'Cancel', 'Annuler')) + '</button>' +
        '<button type="button" class="btn btn-danger" id="btn-confirm-del-proj">' + iconSvg('trash', 17) + ' <span>' + esc(tr('common.delete', 'Delete', 'Supprimer')) + '</span></button>' +
      '</div>';

    openModal(html, {
      size: 'sm',
      onOpen: function (modalEl) {
        var btn = modalEl.querySelector('#btn-confirm-del-proj');
        if (btn) {
          btn.addEventListener('click', async function () {
            await deps.db.deleteProject(project.id);
            if (deps.audio) deps.audio.playSuccess();
            closeModal();
            await refreshData();
            toast(tr('projects.deleted', 'Project deleted', 'Projet supprimé'), 'info');
          });
        }
      }
    });
  }

  function openProjectEditorModal(projectId) {
    var deps = getDeps();
    var i18n = deps.i18n;
    var icons = deps.icons;
    if (state.settings && state.settings.volunteerLocked) {
      toast(tr('articles.lockedNotice', 'Volunteer Lock is enabled.', 'Le mode bénévole est activé.'), 'info');
      return;
    }

    var existing = projectId
      ? state.projects.find(function (p) { return p.id === projectId; })
      : null;

    var projectEmojis = (icons && icons.PROJECT_EMOJIS && icons.PROJECT_EMOJIS.length)
      ? icons.PROJECT_EMOJIS
      : ['🎄', '🧁', '☕', '🎁', '🏫', '🛍️', '🎟️', '⭐', '🎨', '🍿', '💐', '🎪'];
    var swatches = (icons && icons.COLOR_SWATCHES && icons.COLOR_SWATCHES.length)
      ? icons.COLOR_SWATCHES
      : ['#1b4332', '#b91c1c', '#ea580c', '#d97706', '#15803d', '#0f766e', '#0284c7', '#2563eb', '#6d28d9', '#be185d', '#475569'];

    var selectedEmoji = existing ? (existing.emoji || '🛍️') : '🛍️';
    var selectedColor = existing ? safeColor(existing.color) : '#1b4332';
    var selectedCurrency = existing ? (existing.currency || 'EUR') : 'EUR';
    var floatStr = existing ? ((existing.startingFloatCents || 0) / 100).toFixed(2) : '50.00';

    var emojiHtml = projectEmojis.map(function (em) {
      return '<button type="button" class="emoji-btn' + (em === selectedEmoji ? ' selected' : '') + '" data-proj-emoji="' + esc(em) + '">' + esc(em) + '</button>';
    }).join('');

    var swatchList = swatches.indexOf('#1b4332') === -1 ? ['#1b4332'].concat(swatches) : swatches;
    var swatchHtml = swatchList.map(function (hex) {
      return '<button type="button" class="swatch' + (hex.toLowerCase() === selectedColor.toLowerCase() ? ' selected' : '') + '" data-proj-color="' + esc(hex) + '" style="background:' + esc(hex) + ';" aria-label="' + esc(hex) + '"></button>';
    }).join('');

    var title = existing
      ? tr('projects.editProject', 'Edit Project', 'Modifier le projet')
      : tr('projects.newProject', 'New Project', 'Nouveau projet');

    var html =
      '<div class="modal-header">' +
        '<h2 class="modal-title">' + esc(title) + '</h2>' +
        '<button type="button" class="modal-close" data-modal-close aria-label="' + esc(tr('common.close', 'Close', 'Fermer')) + '">' + iconSvg('close', 18) + '</button>' +
      '</div>' +
      '<form id="project-editor-form" style="display:flex;flex-direction:column;min-height:0;flex:1 1 auto;overflow:hidden;" novalidate>' +
        '<div class="modal-body">' +
          '<div class="form-group">' +
            '<label class="form-label" for="proj-name">' + esc(tr('projects.name', 'Project Name', 'Nom du projet')) + ' *</label>' +
            '<input type="text" id="proj-name" class="form-input" required maxlength="60" value="' + esc(existing ? existing.name : '') + '" placeholder="' + esc(tr('projects.namePlaceholder', 'e.g. School Christmas Market', 'ex. Marché de Noël de l’école')) + '" autocomplete="off">' +
          '</div>' +

          '<div class="form-row">' +
            '<div class="form-group">' +
              '<label class="form-label" for="proj-currency">' + esc(tr('projects.currency', 'Currency', 'Devise')) + '</label>' +
              '<select id="proj-currency" class="form-select">' +
                '<option value="EUR"' + (selectedCurrency === 'EUR' ? ' selected' : '') + '>EUR (€)</option>' +
                '<option value="USD"' + (selectedCurrency === 'USD' ? ' selected' : '') + '>USD ($)</option>' +
                '<option value="GBP"' + (selectedCurrency === 'GBP' ? ' selected' : '') + '>GBP (£)</option>' +
                '<option value="CHF"' + (selectedCurrency === 'CHF' ? ' selected' : '') + '>CHF (CHF)</option>' +
              '</select>' +
            '</div>' +
            '<div class="form-group">' +
              '<label class="form-label" for="proj-float">' + esc(tr('projects.startingFloat', 'Starting Cash Float', 'Fond de caisse initial')) + '</label>' +
              '<input type="text" id="proj-float" class="form-input num" inputmode="decimal" value="' + esc(floatStr) + '" placeholder="50.00" autocomplete="off">' +
            '</div>' +
          '</div>' +

          '<div class="form-group">' +
            '<label class="form-label">' + esc(tr('projects.emoji', 'Icon', 'Icône')) + '</label>' +
            '<div class="emoji-grid" id="proj-emoji-grid">' + emojiHtml + '</div>' +
          '</div>' +

          '<div class="form-group">' +
            '<label class="form-label">' + esc(tr('projects.color', 'Theme Color', 'Couleur du thème')) + '</label>' +
            '<div class="swatch-grid" id="proj-swatch-grid">' + swatchHtml + '</div>' +
          '</div>' +
        '</div>' +
        '<div class="modal-footer">' +
          '<button type="button" class="btn btn-secondary" data-modal-close>' + esc(tr('common.cancel', 'Cancel', 'Annuler')) + '</button>' +
          '<button type="submit" class="btn btn-primary">' + iconSvg('check', 18) + ' <span>' + esc(existing ? tr('projects.save', 'Save Project', 'Enregistrer') : tr('projects.create', 'Create Project', 'Créer le projet')) + '</span></button>' +
        '</div>' +
      '</form>';

    openModal(html, {
      size: 'md',
      onOpen: function (modalEl) {
        var form = modalEl.querySelector('#project-editor-form');
        var nameInput = modalEl.querySelector('#proj-name');
        var currencySelect = modalEl.querySelector('#proj-currency');
        var floatInput = modalEl.querySelector('#proj-float');
        var emojiGrid = modalEl.querySelector('#proj-emoji-grid');
        var swatchGrid = modalEl.querySelector('#proj-swatch-grid');

        emojiGrid.addEventListener('click', function (e) {
          var btn = e.target.closest('[data-proj-emoji]');
          if (!btn) return;
          if (deps.audio) deps.audio.playTap();
          selectedEmoji = btn.getAttribute('data-proj-emoji');
          emojiGrid.querySelectorAll('.emoji-btn').forEach(function (b) {
            b.classList.toggle('selected', b === btn);
          });
        });

        swatchGrid.addEventListener('click', function (e) {
          var btn = e.target.closest('[data-proj-color]');
          if (!btn) return;
          if (deps.audio) deps.audio.playTap();
          selectedColor = btn.getAttribute('data-proj-color');
          swatchGrid.querySelectorAll('.swatch').forEach(function (b) {
            b.classList.toggle('selected', b === btn);
          });
        });

        form.addEventListener('submit', async function (e) {
          e.preventDefault();
          var name = (nameInput.value || '').trim();
          if (!name) {
            if (deps.audio) deps.audio.playError();
            toast(tr('projects.nameRequired', 'Please enter a project name.', 'Veuillez saisir un nom de projet.'), 'error');
            nameInput.focus();
            return;
          }

          var rawFloat = (floatInput.value || '').trim();
          var floatCents = rawFloat === ''
            ? 0
            : (i18n && i18n.parsePriceToCents ? i18n.parsePriceToCents(rawFloat) : 0);

          if (!Number.isFinite(floatCents) || floatCents < 0) {
            if (deps.audio) deps.audio.playError();
            toast(tr('projects.floatInvalid', 'Please enter a valid starting float.', 'Veuillez saisir un fond de caisse valide.'), 'error');
            floatInput.focus();
            return;
          }

          try {
            var payload = {
              name: name,
              emoji: selectedEmoji,
              color: selectedColor,
              currency: currencySelect.value || 'EUR',
              startingFloatCents: floatCents
            };
            if (existing && existing.id) {
              payload.id = existing.id;
              if (existing.createdAt) payload.createdAt = existing.createdAt;
            }

            var saved = await deps.db.saveProject(payload);

            if (!existing && saved && saved.id) {
              await deps.db.saveSettings({ activeProjectId: saved.id });
            }

            if (deps.audio) deps.audio.playSuccess();
            closeModal();
            await refreshData();
            toast(
              existing
                ? tr('projects.saved', 'Project updated', 'Projet mis à jour')
                : tr('projects.created', 'Project created', 'Projet créé'),
              'success'
            );
          } catch (err) {
            if (deps.audio) deps.audio.playError();
            toast(
              tr('projects.saveError', 'Could not save project. Please try again.', 'Impossible d’enregistrer le projet. Veuillez réessayer.'),
              'error'
            );
            if (typeof console !== 'undefined' && console.error) console.error('saveProject failed:', err);
          }
        });

        if (!existing) {
          setTimeout(function () { nameInput.focus(); }, 60);
        }
      }
    });
  }

  // ---- SETTINGS MODAL ----

  function openSettingsModal() {
    var deps = getDeps();
    var i18n = deps.i18n;
    var project = state.activeProject;
    var settings = state.settings || {};
    var lang = i18n ? i18n.getLang() : 'en';
    var soundOn = settings.soundEnabled !== false;
    var wakeOn = Boolean(settings.wakeLockEnabled);
    var locked = Boolean(settings.volunteerLocked);
    var lockPin = settings.lockPin || '';
    var wakeSupported = 'wakeLock' in navigator;

    var floatText = project && i18n
      ? i18n.formatMoney(project.startingFloatCents || 0, project.currency || 'EUR')
      : '';

    var installHtml = state.deferredInstallPrompt
      ? '<button type="button" class="btn btn-primary btn-block" id="btn-install-pwa">' +
          iconSvg('download', 18) + ' <span>' + esc(tr('settings.installApp', 'Install App on Device', 'Installer l’application')) + '</span>' +
        '</button>' +
        '<p class="form-hint" style="margin-top:8px;">' + esc(tr('settings.installHint', 'Use offline like a native register app on your tablet or phone.', 'Utilisez Caisse hors ligne comme une vraie caisse sur votre tablette ou téléphone.')) + '</p>'
      : '<p class="form-hint">' + esc(tr('settings.installTip', 'To install on Samsung Galaxy Tab / Android: open browser menu (⋮) → "Add to Home screen" or "Install app".', 'Pour installer sur tablette Samsung / Android : ouvrez le menu du navigateur (⋮) → « Ajouter à l’écran d’accueil » ou « Installer l’application ».')) + '</p>';

    var html =
      '<div class="modal-header">' +
        '<h2 class="modal-title">' + iconSvg('settings', 20) + ' <span>' + esc(tr('settings.title', 'Settings', 'Réglages')) + '</span></h2>' +
        '<button type="button" class="modal-close" data-modal-close aria-label="' + esc(tr('common.close', 'Close', 'Fermer')) + '">' + iconSvg('close', 18) + '</button>' +
      '</div>' +
      '<div class="modal-body">' +
        '<div class="settings-section">' +
          '<div class="settings-section-title">' + esc(tr('settings.projectSection', 'Current Project', 'Projet actif')) + '</div>' +
          '<div class="settings-row">' +
            '<div style="display:flex;align-items:center;gap:12px;min-width:0;">' +
              '<span style="font-size:1.8rem;line-height:1;">' + esc(project ? project.emoji : '🎄') + '</span>' +
              '<div style="min-width:0;">' +
                '<div style="font-weight:800;">' + esc(project ? project.name : '') + '</div>' +
                '<div class="form-hint">' + esc((project && project.currency) || 'EUR') + ' · ' + esc(tr('reports.startingFloat', 'Starting Float', 'Fond initial')) + ': ' + esc(floatText) + '</div>' +
              '</div>' +
            '</div>' +
            '<div style="display:flex;gap:8px;flex-shrink:0;">' +
              '<button type="button" class="btn btn-sm btn-secondary" id="btn-settings-edit-proj"' + (locked ? ' disabled' : '') + '>' + esc(tr('common.edit', 'Edit', 'Modifier')) + '</button>' +
              '<button type="button" class="btn btn-sm btn-secondary" id="btn-settings-switch-proj">' + esc(tr('projects.switch', 'Open', 'Ouvrir')) + '</button>' +
            '</div>' +
          '</div>' +
        '</div>' +

        '<div class="settings-section">' +
          '<div class="settings-section-title">' + esc(tr('settings.appSection', 'Register & Preferences', 'Caisse & Préférences')) + '</div>' +

          '<div class="settings-row">' +
            '<div>' +
              '<div style="font-weight:700;">' + esc(tr('settings.language', 'Language', 'Langue')) + '</div>' +
            '</div>' +
            '<div class="segment-tabs" id="settings-lang-tabs">' +
              '<button type="button" class="segment-tab' + (lang === 'en' ? ' active' : '') + '" data-lang="en">🇬🇧 English</button>' +
              '<button type="button" class="segment-tab' + (lang === 'fr' ? ' active' : '') + '" data-lang="fr">🇫🇷 Français</button>' +
            '</div>' +
          '</div>' +

          '<div class="settings-row">' +
            '<div>' +
              '<div style="font-weight:700;">' + esc(tr('settings.soundEffects', 'Sound Effects', 'Effets sonores')) + '</div>' +
            '</div>' +
            '<label class="switch">' +
              '<input type="checkbox" id="settings-sound-toggle"' + (soundOn ? ' checked' : '') + '>' +
              '<span class="switch-slider"></span>' +
            '</label>' +
          '</div>' +

          '<div class="settings-row">' +
            '<div>' +
              '<div style="font-weight:700;">' + esc(tr('settings.wakeLock', 'Keep Screen Awake', 'Garder l’écran allumé')) + '</div>' +
              '<div class="form-hint">' + esc(wakeSupported
                ? tr('settings.wakeLockHint', 'Prevents the tablet screen from dimming while the register is open.', 'Empêche la mise en veille de la tablette pendant l’utilisation de la caisse.')
                : tr('settings.wakeLockUnsupported', 'Not supported by this browser.', 'Non pris en charge par ce navigateur.')) + '</div>' +
            '</div>' +
            '<label class="switch">' +
              '<input type="checkbox" id="settings-wakelock-toggle"' + (wakeOn ? ' checked' : '') + (!wakeSupported ? ' disabled' : '') + '>' +
              '<span class="switch-slider"></span>' +
            '</label>' +
          '</div>' +

          '<div class="settings-row">' +
            '<div>' +
              '<div style="font-weight:700;">' + esc(tr('settings.volunteerLock', 'Volunteer Lock', 'Verrouillage bénévole')) + '</div>' +
              '<div class="form-hint">' + esc(tr('settings.volunteerLockHint', 'Prevents accidental editing of articles, prices, or projects during rush hours.', 'Empêche toute modification accidentelle des articles, prix ou projets pendant l’affluence.')) + '</div>' +
            '</div>' +
            '<label class="switch">' +
              '<input type="checkbox" id="settings-lock-toggle"' + (locked ? ' checked' : '') + '>' +
              '<span class="switch-slider"></span>' +
            '</label>' +
          '</div>' +

          '<div class="settings-row">' +
            '<div style="flex:1 1 auto;">' +
              '<label class="form-label" for="settings-lock-pin">' + esc(tr('settings.pinOptional', 'Optional 4-digit PIN', 'Code PIN à 4 chiffres (optionnel)')) + '</label>' +
            '</div>' +
            '<div style="display:flex;gap:8px;align-items:center;">' +
              '<input type="password" id="settings-lock-pin" class="form-input num" inputmode="numeric" maxlength="8" style="width:120px;min-height:40px;text-align:center;" value="' + esc(lockPin) + '" placeholder="' + esc(tr('settings.pinPlaceholder', 'e.g. 1234', 'ex. 1234')) + '"' + (locked ? ' disabled' : '') + '>' +
              '<button type="button" class="btn btn-sm btn-secondary" id="btn-save-pin"' + (locked ? ' disabled' : '') + '>' + esc(tr('common.save', 'Save', 'Enregistrer')) + '</button>' +
            '</div>' +
          '</div>' +
        '</div>' +

        '<div class="settings-section">' +
          '<div class="settings-section-title">' + esc(tr('settings.backupSection', 'Backup & Restore', 'Sauvegarde & Restauration')) + '</div>' +
          '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">' +
            '<button type="button" class="btn btn-secondary" id="btn-export-backup">' +
              iconSvg('download', 18) + ' <span>' + esc(tr('settings.exportBackup', 'Export Full Backup (JSON)', 'Exporter la sauvegarde (JSON)')) + '</span>' +
            '</button>' +
            '<label class="btn btn-secondary" style="width:100%;">' +
              iconSvg('upload', 18) + ' <span>' + esc(tr('settings.importBackup', 'Import Backup (JSON)', 'Importer une sauvegarde (JSON)')) + '</span>' +
              '<input type="file" id="input-import-backup" accept="application/json,.json" style="display:none;">' +
            '</label>' +
          '</div>' +
          '<p class="form-hint" style="margin-top:8px;">' + esc(tr('settings.backupHint', 'Includes all projects, articles, photos, and sales history — ideal for moving setup from laptop to tablet.', 'Inclut tous les projets, articles, photos et ventes — idéal pour transférer la configuration vers la tablette.')) + '</p>' +
        '</div>' +

        '<div class="settings-section">' +
          '<div class="settings-section-title">' + esc(tr('settings.installApp', 'Install & Updates', 'Installation & Mises à jour')) + ' <span class="badge" style="margin-left:6px;">v4</span></div>' +
          installHtml +
          '<div style="margin-top:10px;">' +
            '<button type="button" class="btn btn-secondary btn-block" id="btn-check-updates">' +
              iconSvg('undo', 17) + ' <span>' + esc(tr('settings.checkUpdates', 'Check for updates & reload', 'Vérifier les mises à jour et recharger')) + '</span>' +
            '</button>' +
          '</div>' +
          '<p class="form-hint" style="margin-top:10px;font-weight:600;">' + esc(tr('settings.aboutOffline', '100% offline-first. All data stays privately on this device (updates never erase your data).', '100 % hors ligne. Toutes vos données restent sur cet appareil (les mises à jour ne suppriment rien).')) + '</p>' +
        '</div>' +
      '</div>' +
      '<div class="modal-footer">' +
        '<button type="button" class="btn btn-primary" data-modal-close>' + esc(tr('common.close', 'Close', 'Fermer')) + '</button>' +
      '</div>';

    openModal(html, {
      size: 'md',
      onOpen: function (modalEl) {
        var updateBtn = modalEl.querySelector('#btn-check-updates');
        if (updateBtn) {
          updateBtn.addEventListener('click', async function () {
            if (deps.audio) deps.audio.playTap();
            updateBtn.disabled = true;
            try {
              if ('serviceWorker' in navigator) {
                var regs = await navigator.serviceWorker.getRegistrations();
                for (var r = 0; r < regs.length; r++) {
                  await regs[r].update().catch(function () {});
                }
              }
              if (typeof caches !== 'undefined' && caches.keys) {
                var keys = await caches.keys();
                await Promise.all(keys.map(function (k) { return caches.delete(k); }));
              }
            } catch (err) {
              // Proceed to reload anyway
            }
            window.location.reload();
          });
        }

        var editProjBtn = modalEl.querySelector('#btn-settings-edit-proj');
        if (editProjBtn && project) {
          editProjBtn.addEventListener('click', function () {
            if (deps.audio) deps.audio.playTap();
            openProjectEditorModal(project.id);
          });
        }

        var switchProjBtn = modalEl.querySelector('#btn-settings-switch-proj');
        if (switchProjBtn) {
          switchProjBtn.addEventListener('click', function () {
            if (deps.audio) deps.audio.playTap();
            openProjectSwitcherModal();
          });
        }

        var langTabs = modalEl.querySelector('#settings-lang-tabs');
        if (langTabs) {
          langTabs.addEventListener('click', async function (e) {
            var btn = e.target.closest('[data-lang]');
            if (!btn) return;
            var chosen = btn.getAttribute('data-lang');
            await setLanguage(chosen);
            openSettingsModal();
          });
        }

        var soundToggle = modalEl.querySelector('#settings-sound-toggle');
        if (soundToggle) {
          soundToggle.addEventListener('change', async function () {
            var next = Boolean(soundToggle.checked);
            await deps.db.saveSettings({ soundEnabled: next });
            if (state.settings) state.settings.soundEnabled = next;
            updateTopbar();
            if (next && deps.audio) deps.audio.playTap();
          });
        }

        var wakeToggle = modalEl.querySelector('#settings-wakelock-toggle');
        if (wakeToggle) {
          wakeToggle.addEventListener('change', async function () {
            var ok = await toggleWakeLock(Boolean(wakeToggle.checked));
            if (wakeToggle.checked && !ok) {
              toast(tr('settings.wakeLockUnsupported', 'Wake lock could not be activated.', 'Impossible d’activer le maintien de l’écran.'), 'info');
            }
          });
        }

        var lockToggle = modalEl.querySelector('#settings-lock-toggle');
        if (lockToggle) {
          lockToggle.addEventListener('change', async function () {
            var wantLock = Boolean(lockToggle.checked);
            var existingPin = String((state.settings && state.settings.lockPin) || '').trim();
            if (!wantLock && existingPin) {
              lockToggle.checked = true;
              openPinUnlockModal(existingPin);
              return;
            }
            await setVolunteerLocked(wantLock);
            openSettingsModal();
          });
        }

        var savePinBtn = modalEl.querySelector('#btn-save-pin');
        var pinInput = modalEl.querySelector('#settings-lock-pin');
        if (savePinBtn && pinInput) {
          savePinBtn.addEventListener('click', async function () {
            var val = String(pinInput.value || '').trim();
            await deps.db.saveSettings({ lockPin: val });
            if (state.settings) state.settings.lockPin = val;
            if (deps.audio) deps.audio.playSuccess();
            toast(
              val
                ? tr('settings.pinSaved', 'PIN saved', 'Code PIN enregistré')
                : tr('settings.pinCleared', 'PIN cleared', 'Code PIN supprimé'),
              'success'
            );
          });
        }

        var exportBtn = modalEl.querySelector('#btn-export-backup');
        if (exportBtn) {
          exportBtn.addEventListener('click', async function () {
            var data = await deps.db.exportAllData();
            var dateStr = i18n && i18n.todayDateKey ? i18n.todayDateKey() : new Date().toISOString().slice(0, 10);
            var filename = 'caisse-backup-' + dateStr + '.json';
            if (deps.media && deps.media.downloadTextFile) {
              deps.media.downloadTextFile(filename, JSON.stringify(data, null, 2), 'application/json;charset=utf-8');
            }
            if (deps.audio) deps.audio.playSuccess();
            toast(tr('settings.backupExported', 'Backup downloaded', 'Sauvegarde téléchargée'), 'success');
          });
        }

        var importInput = modalEl.querySelector('#input-import-backup');
        if (importInput) {
          importInput.addEventListener('change', function (e) {
            var file = e.target.files && e.target.files[0];
            if (!file) return;
            var reader = new FileReader();
            reader.onload = function () {
              try {
                var payload = JSON.parse(String(reader.result || ''));
                if (!payload || !Array.isArray(payload.projects) || !Array.isArray(payload.articles) || !Array.isArray(payload.transactions)) {
                  throw new Error('Invalid format');
                }
                openImportConfirmModal(payload);
              } catch (err) {
                if (deps.audio) deps.audio.playError();
                toast(tr('settings.importError', 'Could not read backup file. Please select a valid Caisse JSON export.', 'Impossible de lire le fichier. Choisissez une sauvegarde JSON Caisse valide.'), 'error');
              }
            };
            reader.readAsText(file);
          });
        }

        var installBtn = modalEl.querySelector('#btn-install-pwa');
        if (installBtn && state.deferredInstallPrompt) {
          installBtn.addEventListener('click', async function () {
            var promptEvent = state.deferredInstallPrompt;
            if (!promptEvent) return;
            try {
              promptEvent.prompt();
              await promptEvent.userChoice;
            } catch (err) {
              // Ignore install prompt errors
            }
            state.deferredInstallPrompt = null;
            openSettingsModal();
          });
        }
      }
    });
  }

  function openImportConfirmModal(payload) {
    var deps = getDeps();
    var summary = tr('settings.importPreview', '{projects} projects, {articles} articles, {transactions} sales', '{projects} projets, {articles} articles, {transactions} ventes', {
      projects: payload.projects.length,
      articles: payload.articles.length,
      transactions: payload.transactions.length
    });

    var html =
      '<div class="modal-header">' +
        '<h2 class="modal-title">' + esc(tr('settings.importBackup', 'Import Backup (JSON)', 'Importer une sauvegarde (JSON)')) + '</h2>' +
        '<button type="button" class="modal-close" data-modal-close aria-label="' + esc(tr('common.close', 'Close', 'Fermer')) + '">' + iconSvg('close', 18) + '</button>' +
      '</div>' +
      '<div class="modal-body">' +
        '<p style="margin-bottom:10px;"><strong>' + esc(summary) + '</strong></p>' +
        '<p class="muted" style="font-size:0.9rem;">' + esc(tr('settings.importModePrompt', 'Choose whether to merge with your existing data or replace everything on this device.', 'Choisissez de fusionner avec vos données actuelles ou de tout remplacer sur cet appareil.')) + '</p>' +
      '</div>' +
      '<div class="modal-footer" style="justify-content:space-between;flex-wrap:wrap;">' +
        '<button type="button" class="btn btn-secondary" data-modal-close>' + esc(tr('common.cancel', 'Cancel', 'Annuler')) + '</button>' +
        '<div style="display:flex;gap:8px;">' +
          '<button type="button" class="btn btn-primary" id="btn-import-merge">' + esc(tr('settings.importMerge', 'Merge', 'Fusionner')) + '</button>' +
          '<button type="button" class="btn btn-danger" id="btn-import-replace">' + esc(tr('settings.importReplace', 'Replace All', 'Tout remplacer')) + '</button>' +
        '</div>' +
      '</div>';

    openModal(html, {
      size: 'sm',
      onOpen: function (modalEl) {
        async function runImport(mode) {
          try {
            var res = await deps.db.importAllData(payload, mode);
            if (deps.audio) deps.audio.playSuccess();
            closeModal();
            await refreshData();
            toast(
              tr('settings.importSuccess', 'Backup restored: {projects} projects, {articles} articles, {transactions} sales.', 'Sauvegarde restaurée : {projects} projets, {articles} articles, {transactions} ventes.', {
                projects: res.projectsCount,
                articles: res.articlesCount,
                transactions: res.transactionsCount
              }),
              'success'
            );
          } catch (err) {
            if (deps.audio) deps.audio.playError();
            toast(tr('settings.importError', 'Could not read backup file. Please select a valid Caisse JSON export.', 'Impossible de lire le fichier. Choisissez une sauvegarde JSON Caisse valide.'), 'error');
          }
        }

        modalEl.querySelector('#btn-import-merge').addEventListener('click', function () { runImport('merge'); });
        modalEl.querySelector('#btn-import-replace').addEventListener('click', function () { runImport('replace'); });
      }
    });
  }

  // ---- INITIALIZATION ----

  function bindGlobalEvents() {
    var deps = getDeps();

    var switcherBtn = document.getElementById('btn-project-switcher');
    if (switcherBtn) {
      switcherBtn.addEventListener('click', function () {
        if (deps.audio) deps.audio.playTap();
        openProjectSwitcherModal();
      });
    }

    document.querySelectorAll('.nav-tab[data-view]').forEach(function (tab) {
      tab.addEventListener('click', function () {
        var view = tab.getAttribute('data-view');
        if (deps.audio) deps.audio.playTap();
        switchView(view);
      });
    });

    var lockBtn = document.getElementById('btn-volunteer-lock');
    if (lockBtn) {
      lockBtn.addEventListener('click', function () {
        toggleVolunteerLock();
      });
    }

    var soundBtn = document.getElementById('btn-sound-toggle');
    if (soundBtn) {
      soundBtn.addEventListener('click', function () {
        toggleSound();
      });
    }

    var langBtn = document.getElementById('btn-lang-toggle');
    if (langBtn) {
      langBtn.addEventListener('click', function () {
        toggleLang();
      });
    }

    var settingsBtn = document.getElementById('btn-settings');
    if (settingsBtn) {
      settingsBtn.addEventListener('click', function () {
        if (deps.audio) deps.audio.playTap();
        openSettingsModal();
      });
    }

    // Modal backdrop & [data-modal-close] delegation
    var modalRoot = document.getElementById('modal-root');
    if (modalRoot) {
      modalRoot.addEventListener('click', function (e) {
        if (e.target === modalRoot) {
          if (!currentModalOptions || currentModalOptions.closable !== false) {
            closeModal();
          }
          return;
        }
        if (e.target.closest('[data-modal-close]')) {
          closeModal();
        }
      });
    }

    // Escape key closes modal
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        var root = document.getElementById('modal-root');
        if (root && root.getAttribute('aria-hidden') === 'false') {
          if (!currentModalOptions || currentModalOptions.closable !== false) {
            closeModal();
          }
        }
      }
    });

    // Re-acquire Wake Lock when returning to tab
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible' && state.settings && state.settings.wakeLockEnabled) {
        toggleWakeLock(true);
      }
    });

    // PWA install prompt
    window.addEventListener('beforeinstallprompt', function (e) {
      e.preventDefault();
      state.deferredInstallPrompt = e;
    });

    window.addEventListener('appinstalled', function () {
      state.deferredInstallPrompt = null;
      toast(tr('settings.installedToast', 'Caisse installed on your device!', 'Caisse installée sur votre appareil !'), 'success');
    });
  }

  function registerServiceWorker() {
    if (
      (window.location.protocol === 'http:' || window.location.protocol === 'https:') &&
      'serviceWorker' in navigator
    ) {
      var hadController = Boolean(navigator.serviceWorker.controller);
      var reloaded = false;
      navigator.serviceWorker.addEventListener('controllerchange', function () {
        if (hadController && !reloaded) {
          reloaded = true;
          window.location.reload();
        }
      });

      navigator.serviceWorker
        .register('./sw.js', { updateViaCache: 'none' })
        .then(function (reg) {
          if (reg && typeof reg.update === 'function') {
            reg.update().catch(function () {});
          }
        })
        .catch(function () {
          // Ignore service worker registration errors
        });
    }
  }

  async function init() {
    var deps = getDeps();
    bindGlobalEvents();
    registerServiceWorker();

    try {
      await deps.db.init();
      var settings = await deps.db.getSettings();
      var initialLang = settings.language || settings.lang || 'en';
      if (deps.i18n) {
        deps.i18n.setLang(initialLang);
      }
      settings.language = initialLang;
      settings.lang = initialLang;
      state.settings = settings;

      await refreshData();

      if (state.settings && state.settings.wakeLockEnabled) {
        toggleWakeLock(true);
      }
    } catch (err) {
      toast('Error initializing Caisse: ' + (err && err.message ? err.message : String(err)), 'error');
    }
  }

  window.Caisse.app = {
    state: state,
    refreshData: refreshData,
    switchView: switchView,
    switchProject: switchProject,
    toggleVolunteerLock: toggleVolunteerLock,
    toggleSound: toggleSound,
    toggleLang: toggleLang,
    setLanguage: setLanguage,
    toggleWakeLock: toggleWakeLock,
    openModal: openModal,
    closeModal: closeModal,
    toast: toast,
    openProjectSwitcherModal: openProjectSwitcherModal,
    openProjectEditorModal: openProjectEditorModal,
    openSettingsModal: openSettingsModal
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
