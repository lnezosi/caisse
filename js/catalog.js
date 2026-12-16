(function () {
  'use strict';

  window.Caisse = window.Caisse || {};

  var searchQuery = '';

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
    return '#15803d';
  }

  function isValidImageUrl(url) {
    if (!url) return false;
    var trimmed = String(url).trim();
    return /^https?:\/\//i.test(trimmed) || /^data:image\//i.test(trimmed);
  }

  function getArticleVisual(article) {
    if (!article) {
      return { type: 'emoji', value: '🏷️' };
    }
    if ((article.imageType === 'dataurl' || article.imageType === 'url') && article.imageValue) {
      return { type: article.imageType, value: article.imageValue };
    }
    if (article.imageDataUrl) {
      return { type: 'dataurl', value: article.imageDataUrl };
    }
    if (article.imageUrl) {
      return { type: 'url', value: article.imageUrl };
    }
    return { type: 'emoji', value: article.imageValue || article.emoji || '🏷️' };
  }

  function getDefaultCategories() {
    var i18n = window.Caisse.i18n;
    var lang = i18n && typeof i18n.getLang === 'function' ? i18n.getLang() : 'en';
    if (lang === 'fr') {
      return ['Boissons', 'Gourmandises', 'Créations', 'Autre'];
    }
    return ['Drinks', 'Food', 'Crafts', 'Other'];
  }

  function renderArticleCards(articles, project, locked) {
    var deps = getDeps();
    var i18n = deps.i18n;
    var currency = (project && project.currency) || 'EUR';
    var q = searchQuery.trim().toLowerCase();

    var filtered = q
      ? articles.filter(function (a) {
          var nameMatch = String(a.name || '').toLowerCase().indexOf(q) !== -1;
          var catMatch = String(a.category || '').toLowerCase().indexOf(q) !== -1;
          return nameMatch || catMatch;
        })
      : articles;

    if (articles.length === 0) {
      return (
        '<div class="card empty-state">' +
          '<div style="font-size:2.6rem;line-height:1;" aria-hidden="true">🛍️</div>' +
          '<h3>' + esc(tr('articles.empty', 'No articles yet. Add your first item to start selling!', 'Aucun article pour le moment. Ajoutez votre premier produit !')) + '</h3>' +
          '<button type="button" class="btn btn-primary btn-lg" id="btn-add-first-article"' + (locked ? ' disabled' : '') + '>' +
            iconSvg('plus', 20) + ' <span>' + esc(tr('register.quickAddArticle', 'Add First Article', 'Ajouter un premier article')) + '</span>' +
          '</button>' +
        '</div>'
      );
    }

    if (filtered.length === 0) {
      return (
        '<div class="card empty-state">' +
          iconSvg('search', 36) +
          '<h3>' + esc(tr('articles.noMatches', 'No matching articles', 'Aucun article correspondant')) + '</h3>' +
          '<button type="button" class="btn btn-secondary" id="btn-clear-catalog-search">' +
            esc(tr('pay.clear', 'Clear', 'Effacer')) +
          '</button>' +
        '</div>'
      );
    }

    var cardsHtml = filtered.map(function (article, idx) {
      var color = safeColor(article.color);
      var visual = getArticleVisual(article);
      var hasImg = (visual.type === 'dataurl' || visual.type === 'url') && isValidImageUrl(visual.value);
      var emoji = visual.type === 'emoji' ? visual.value : '🏷️';
      var priceText = i18n ? i18n.formatMoney(article.priceCents || 0, currency) : ((article.priceCents || 0) / 100).toFixed(2);
      var cat = String(article.category || '').trim();
      var stockEnabled = Boolean(article.stockEnabled);
      var stockQty = typeof article.stockQty === 'number' ? article.stockQty : 0;

      var stockBadgeStyle = stockQty <= 0
        ? 'background:var(--danger-soft);color:#991b1b;'
        : (stockQty <= 3 ? 'background:var(--warning-soft);color:#92400e;' : '');

      var isFirst = idx === 0 || Boolean(q);
      var isLast = idx === filtered.length - 1 || Boolean(q);

      var thumbHtml = hasImg
        ? '<img src="' + esc(visual.value) + '" alt="' + esc(article.name) + '" loading="lazy" onerror="this.style.display=\'none\';this.nextElementSibling.style.display=\'inline\';">' +
          '<span style="display:none;">' + esc(emoji) + '</span>'
        : '<span>' + esc(emoji) + '</span>';

      var canDrag = !locked && !q && filtered.length > 1;
      var gripSvg =
        '<svg width="16" height="18" viewBox="0 0 16 18" fill="currentColor" aria-hidden="true">' +
          '<circle cx="5" cy="4" r="1.5"/><circle cx="11" cy="4" r="1.5"/>' +
          '<circle cx="5" cy="9" r="1.5"/><circle cx="11" cy="9" r="1.5"/>' +
          '<circle cx="5" cy="14" r="1.5"/><circle cx="11" cy="14" r="1.5"/>' +
        '</svg>';

      return (
        '<div class="catalog-card' + (canDrag ? ' is-draggable' : '') + '" data-article-id="' + esc(article.id) + '" style="--tile-color:' + esc(color) + ';">' +
          (canDrag
            ? '<button type="button" class="drag-handle" data-drag-handle title="' + esc(tr('articles.dragHint', 'Drag to reorder', 'Glisser pour réorganiser')) + '" aria-label="' + esc(tr('articles.dragHint', 'Drag to reorder', 'Glisser pour réorganiser')) + '">' + gripSvg + '</button>'
            : '') +
          '<div class="catalog-card-thumb">' + thumbHtml + '</div>' +
          '<div class="catalog-card-info">' +
            '<div style="font-weight:800;font-size:0.98rem;line-height:1.25;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + esc(article.name) + '</div>' +
            '<div style="font-weight:800;font-size:1rem;color:' + esc(color) + ';" class="num">' + esc(priceText) + '</div>' +
            '<div class="catalog-card-meta">' +
              (cat ? '<span class="badge">' + esc(cat) + '</span>' : '') +
              (stockEnabled
                ? '<span class="badge" style="' + stockBadgeStyle + '">' +
                    esc(tr('articles.stockBadge', 'Stock: {n}', 'Stock : {n}', { n: stockQty })) +
                  '</span>'
                : '') +
            '</div>' +
          '</div>' +
          '<div class="catalog-card-actions">' +
            '<div style="display:flex;flex-direction:column;gap:4px;">' +
              '<button type="button" class="icon-btn" style="width:32px;height:30px;border-radius:8px;" data-action="move-up" data-id="' + esc(article.id) + '" title="' + esc(tr('articles.moveUp', 'Move up', 'Monter')) + '" aria-label="' + esc(tr('articles.moveUp', 'Move up', 'Monter')) + '"' + (locked || isFirst ? ' disabled' : '') + '>' +
                iconSvg('arrowUp', 15) +
              '</button>' +
              '<button type="button" class="icon-btn" style="width:32px;height:30px;border-radius:8px;" data-action="move-down" data-id="' + esc(article.id) + '" title="' + esc(tr('articles.moveDown', 'Move down', 'Descendre')) + '" aria-label="' + esc(tr('articles.moveDown', 'Move down', 'Descendre')) + '"' + (locked || isLast ? ' disabled' : '') + '>' +
                iconSvg('arrowDown', 15) +
              '</button>' +
            '</div>' +
            '<button type="button" class="icon-btn" data-action="edit" data-id="' + esc(article.id) + '" title="' + esc(tr('common.edit', 'Edit', 'Modifier')) + '" aria-label="' + esc(tr('common.edit', 'Edit', 'Modifier')) + '"' + (locked ? ' disabled' : '') + '>' +
              iconSvg('edit', 18) +
            '</button>' +
            '<button type="button" class="icon-btn" data-action="duplicate" data-id="' + esc(article.id) + '" title="' + esc(tr('articles.duplicate', 'Duplicate', 'Dupliquer')) + '" aria-label="' + esc(tr('articles.duplicate', 'Duplicate', 'Dupliquer')) + '"' + (locked ? ' disabled' : '') + '>' +
              iconSvg('copy', 18) +
            '</button>' +
            '<button type="button" class="icon-btn" style="color:var(--danger);" data-action="delete" data-id="' + esc(article.id) + '" title="' + esc(tr('articles.delete', 'Delete', 'Supprimer')) + '" aria-label="' + esc(tr('articles.delete', 'Delete', 'Supprimer')) + '"' + (locked ? ' disabled' : '') + '>' +
              iconSvg('trash', 18) +
            '</button>' +
          '</div>' +
        '</div>'
      );
    }).join('');

    return '<div class="catalog-grid">' + cardsHtml + '</div>';
  }

  function render() {
    var container = document.getElementById('view-articles');
    if (!container) return;

    var deps = getDeps();
    var app = deps.app;
    var state = (app && app.state) || {};
    var project = state.activeProject;
    var articles = state.articles || [];
    var locked = Boolean(state.settings && state.settings.volunteerLocked);

    var countLabel = tr('projects.articlesCount', '{count} articles', '{count} articles', { count: articles.length });
    var projectName = project ? project.name : '';

    var lockBannerHtml = locked
      ? '<div class="lock-banner">' +
          '<div style="display:flex;align-items:center;gap:10px;">' +
            iconSvg('lock', 18) +
            '<span>' + esc(tr('articles.lockedNotice', 'Volunteer Lock is enabled. Unlock to edit articles.', 'Le mode bénévole est activé. Déverrouillez pour modifier les articles.')) + '</span>' +
          '</div>' +
          '<button type="button" class="btn btn-sm btn-secondary" id="btn-catalog-unlock">' +
            iconSvg('unlock', 16) + ' <span>' + esc(tr('common.unlock', 'Unlock', 'Déverrouiller')) + '</span>' +
          '</button>' +
        '</div>'
      : '';

    var dragHintText = (!locked && articles.length > 1)
      ? ' · ' + tr('articles.dragSubtitle', 'Drag ⠿ to reorder', 'Glissez ⠿ pour trier')
      : '';

    container.innerHTML =
      '<div class="view-page">' +
        '<div class="page-container">' +
          lockBannerHtml +
          '<div class="page-header">' +
            '<div>' +
              '<h1 class="page-title">' + esc(tr('articles.title', 'Articles', 'Articles')) + '</h1>' +
              '<p class="page-subtitle">' + esc(countLabel) + (projectName ? ' · ' + esc(projectName) : '') + esc(dragHintText) + '</p>' +
            '</div>' +
            '<div class="page-actions">' +
              '<div class="search-box">' +
                iconSvg('search', 17) +
                '<input type="search" id="catalog-search" class="form-input" value="' + esc(searchQuery) + '" placeholder="' + esc(tr('register.searchPlaceholder', 'Search articles…', 'Rechercher un article…')) + '" autocomplete="off">' +
              '</div>' +
              '<button type="button" class="btn btn-primary" id="btn-add-article"' + (locked ? ' disabled' : '') + '>' +
                iconSvg('plus', 19) + ' <span>' + esc(tr('articles.addNew', 'New Article', 'Nouvel article')) + '</span>' +
              '</button>' +
            '</div>' +
          '</div>' +
          '<div id="catalog-list-host">' +
            renderArticleCards(articles, project, locked) +
          '</div>' +
        '</div>' +
      '</div>';

    bindCatalogEvents(container);
  }

  function updateCardsOnly() {
    var host = document.getElementById('catalog-list-host');
    if (!host) return;
    var state = (window.Caisse.app && window.Caisse.app.state) || {};
    host.innerHTML = renderArticleCards(
      state.articles || [],
      state.activeProject,
      Boolean(state.settings && state.settings.volunteerLocked)
    );
  }

  function bindCatalogEvents(container) {
    var deps = getDeps();

    var unlockBtn = container.querySelector('#btn-catalog-unlock');
    if (unlockBtn) {
      unlockBtn.addEventListener('click', function () {
        if (deps.app && deps.app.toggleVolunteerLock) {
          deps.app.toggleVolunteerLock();
        }
      });
    }

    var addBtn = container.querySelector('#btn-add-article');
    if (addBtn) {
      addBtn.addEventListener('click', function () {
        if (deps.audio) deps.audio.playTap();
        openArticleModal(null);
      });
    }

    var searchInput = container.querySelector('#catalog-search');
    if (searchInput) {
      searchInput.addEventListener('input', function (e) {
        searchQuery = e.target.value || '';
        updateCardsOnly();
      });
    }

    var host = container.querySelector('#catalog-list-host');
    if (host) {
      host.addEventListener('click', function (e) {
        var clearBtn = e.target.closest('#btn-clear-catalog-search');
        if (clearBtn) {
          searchQuery = '';
          if (searchInput) searchInput.value = '';
          updateCardsOnly();
          return;
        }

        var addFirstBtn = e.target.closest('#btn-add-first-article');
        if (addFirstBtn) {
          if (deps.audio) deps.audio.playTap();
          openArticleModal(null);
          return;
        }

        var actionBtn = e.target.closest('[data-action]');
        if (!actionBtn || actionBtn.disabled) return;

        var action = actionBtn.getAttribute('data-action');
        var id = actionBtn.getAttribute('data-id');
        if (!id) return;

        if (deps.audio) deps.audio.playTap();

        if (action === 'edit') {
          openArticleModal(id);
        } else if (action === 'duplicate') {
          duplicateArticle(id);
        } else if (action === 'delete') {
          confirmDeleteArticle(id);
        } else if (action === 'move-up') {
          moveArticle(id, -1);
        } else if (action === 'move-down') {
          moveArticle(id, 1);
        }
      });

      bindDragAndDrop(host, container);
    }
  }

  function bindDragAndDrop(host, container) {
    var deps = getDeps();
    var activeDrag = null;

    function getOrderFromGrid(grid) {
      var ids = [];
      if (!grid) return ids;
      var cards = grid.querySelectorAll('.catalog-card[data-article-id]');
      for (var i = 0; i < cards.length; i++) {
        ids.push(cards[i].getAttribute('data-article-id'));
      }
      return ids;
    }

    function stopAutoScroll() {
      if (activeDrag && activeDrag.scrollTimer) {
        clearInterval(activeDrag.scrollTimer);
        activeDrag.scrollTimer = null;
      }
    }

    function cleanupDrag() {
      if (!activeDrag) return;
      stopAutoScroll();
      if (activeDrag.ghost && activeDrag.ghost.parentNode) {
        activeDrag.ghost.parentNode.removeChild(activeDrag.ghost);
      }
      if (activeDrag.card) {
        activeDrag.card.classList.remove('drag-placeholder');
      }
      document.body.classList.remove('is-dragging-article');
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerEnd);
      window.removeEventListener('pointercancel', onPointerEnd);
      activeDrag = null;
    }

    function updateDropTarget(clientX, clientY) {
      if (!activeDrag || !activeDrag.grid) return;
      var grid = activeDrag.grid;
      var draggedCard = activeDrag.card;
      var cards = Array.prototype.slice.call(grid.querySelectorAll('.catalog-card[data-article-id]'));

      var targetCard = null;
      for (var i = 0; i < cards.length; i++) {
        var c = cards[i];
        if (c === draggedCard) continue;
        var r = c.getBoundingClientRect();
        if (clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom) {
          targetCard = c;
          break;
        }
      }

      if (!targetCard) return;

      var draggedIdx = cards.indexOf(draggedCard);
      var targetIdx = cards.indexOf(targetCard);
      if (draggedIdx === -1 || targetIdx === -1 || draggedIdx === targetIdx) return;

      if (draggedIdx < targetIdx) {
        grid.insertBefore(draggedCard, targetCard.nextSibling);
      } else {
        grid.insertBefore(draggedCard, targetCard);
      }
      if (deps.audio) deps.audio.playTap();
    }

    function onPointerMove(e) {
      if (!activeDrag || e.pointerId !== activeDrag.pointerId) return;
      e.preventDefault();

      var dx = e.clientX - activeDrag.startX;
      var dy = e.clientY - activeDrag.startY;
      activeDrag.lastClientX = e.clientX;
      activeDrag.lastClientY = e.clientY;
      activeDrag.ghost.style.transform = 'translate3d(' + dx + 'px,' + dy + 'px,0) scale(1.03)';

      updateDropTarget(e.clientX, e.clientY);

      // Gentle auto-scroll near top/bottom of .view-page
      var scrollEl = activeDrag.scrollEl;
      if (scrollEl) {
        var sr = scrollEl.getBoundingClientRect();
        var edge = 76;
        var speed = 0;
        if (e.clientY < sr.top + edge) {
          speed = -10;
        } else if (e.clientY > sr.bottom - edge) {
          speed = 10;
        }
        if (speed !== 0) {
          activeDrag.scrollSpeed = speed;
          if (!activeDrag.scrollTimer) {
            activeDrag.scrollTimer = setInterval(function () {
              if (!activeDrag) return;
              activeDrag.scrollEl.scrollTop += activeDrag.scrollSpeed;
              updateDropTarget(activeDrag.lastClientX, activeDrag.lastClientY);
            }, 16);
          }
        } else {
          stopAutoScroll();
        }
      }
    }

    async function onPointerEnd(e) {
      if (!activeDrag || e.pointerId !== activeDrag.pointerId) return;
      var grid = activeDrag.grid;
      var initialOrder = activeDrag.initialOrder;
      var finalOrder = getOrderFromGrid(grid);
      cleanupDrag();

      var changed = initialOrder.length === finalOrder.length &&
        initialOrder.some(function (id, idx) { return id !== finalOrder[idx]; });

      if (!changed) return;

      var app = deps.app;
      var project = app && app.state && app.state.activeProject;
      if (!project || !deps.db) return;

      try {
        await deps.db.reorderArticles(project.id, finalOrder);
        if (deps.audio) deps.audio.playSuccess();
        if (app && app.refreshData) await app.refreshData();
      } catch (err) {
        if (deps.audio) deps.audio.playError();
        if (app && app.refreshData) await app.refreshData();
      }
    }

    host.addEventListener('pointerdown', function (e) {
      if (e.button && e.button !== 0) return;
      var handle = e.target.closest('[data-drag-handle]');
      if (!handle) return;

      var app = deps.app;
      var state = (app && app.state) || {};
      if ((state.settings && state.settings.volunteerLocked) || (searchQuery && searchQuery.trim())) {
        return;
      }

      var card = handle.closest('.catalog-card[data-article-id]');
      var grid = card && card.closest('.catalog-grid');
      if (!card || !grid) return;

      e.preventDefault();

      var rect = card.getBoundingClientRect();
      var ghost = card.cloneNode(true);
      ghost.classList.add('drag-ghost');
      ghost.style.position = 'fixed';
      ghost.style.left = rect.left + 'px';
      ghost.style.top = rect.top + 'px';
      ghost.style.width = rect.width + 'px';
      ghost.style.height = rect.height + 'px';
      ghost.style.margin = '0';
      ghost.style.pointerEvents = 'none';
      ghost.style.zIndex = '2500';
      document.body.appendChild(ghost);

      card.classList.add('drag-placeholder');
      document.body.classList.add('is-dragging-article');

      try {
        handle.setPointerCapture(e.pointerId);
      } catch (err) {
        // Ignore pointer capture errors
      }

      activeDrag = {
        pointerId: e.pointerId,
        card: card,
        grid: grid,
        ghost: ghost,
        scrollEl: container.querySelector('.view-page'),
        startX: e.clientX,
        startY: e.clientY,
        lastClientX: e.clientX,
        lastClientY: e.clientY,
        initialOrder: getOrderFromGrid(grid),
        scrollTimer: null,
        scrollSpeed: 0
      };

      if (deps.audio) deps.audio.playTap();
      window.addEventListener('pointermove', onPointerMove, { passive: false });
      window.addEventListener('pointerup', onPointerEnd);
      window.addEventListener('pointercancel', onPointerEnd);
    });
  }

  async function moveArticle(articleId, delta) {
    var deps = getDeps();
    var app = deps.app;
    var state = app.state;
    if (state.settings && state.settings.volunteerLocked) return;

    var articles = (state.articles || []).slice();
    var idx = articles.findIndex(function (a) { return a.id === articleId; });
    if (idx === -1) return;
    var targetIdx = idx + delta;
    if (targetIdx < 0 || targetIdx >= articles.length) return;

    var moved = articles.splice(idx, 1)[0];
    articles.splice(targetIdx, 0, moved);

    var orderedIds = articles.map(function (a) { return a.id; });
    await deps.db.reorderArticles(state.activeProject.id, orderedIds);
    await app.refreshData();
  }

  async function duplicateArticle(articleId) {
    var deps = getDeps();
    var app = deps.app;
    var state = app.state;
    if (state.settings && state.settings.volunteerLocked) return;

    var orig = (state.articles || []).find(function (a) { return a.id === articleId; });
    if (!orig) return;

    var copySuffix = tr('common.copySuffix', '(copy)', '(copie)');
    var visual = getArticleVisual(orig);
    var now = Date.now();

    var clone = {
      id: deps.db.uid('art'),
      projectId: orig.projectId || state.activeProject.id,
      name: (orig.name || '') + ' ' + copySuffix,
      priceCents: orig.priceCents || 0,
      category: orig.category || '',
      color: safeColor(orig.color),
      imageType: visual.type,
      imageValue: visual.value,
      stockEnabled: Boolean(orig.stockEnabled),
      stockQty: orig.stockEnabled ? (typeof orig.stockQty === 'number' ? orig.stockQty : 0) : null,
      active: true,
      createdAt: now,
      updatedAt: now
    };

    await deps.db.saveArticle(clone);
    if (deps.audio) deps.audio.playSuccess();
    await app.refreshData();
    app.toast(tr('articles.duplicated', 'Article duplicated', 'Article dupliqué'), 'success');
  }

  function confirmDeleteArticle(articleId, onAfterDelete) {
    var deps = getDeps();
    var app = deps.app;
    var state = app.state;
    if (state.settings && state.settings.volunteerLocked) return;

    var article = (state.articles || []).find(function (a) { return a.id === articleId; });
    if (!article) return;

    var html =
      '<div class="modal-header">' +
        '<h2 class="modal-title">' + esc(tr('articles.delete', 'Delete', 'Supprimer')) + '</h2>' +
        '<button type="button" class="modal-close" data-modal-close aria-label="' + esc(tr('common.close', 'Close', 'Fermer')) + '">' + iconSvg('close', 18) + '</button>' +
      '</div>' +
      '<div class="modal-body">' +
        '<p>' + esc(tr('articles.confirmDelete', 'Delete "{name}"? Past sales reports will keep its history.', 'Supprimer « {name} » ? L’historique des ventes sera conservé.', { name: article.name })) + '</p>' +
      '</div>' +
      '<div class="modal-footer">' +
        '<button type="button" class="btn btn-secondary" data-modal-close>' + esc(tr('common.cancel', 'Cancel', 'Annuler')) + '</button>' +
        '<button type="button" class="btn btn-danger" id="btn-confirm-delete-article">' + iconSvg('trash', 17) + ' <span>' + esc(tr('common.delete', 'Delete', 'Supprimer')) + '</span></button>' +
      '</div>';

    app.openModal(html, {
      size: 'sm',
      onOpen: function (modalEl) {
        var btn = modalEl.querySelector('#btn-confirm-delete-article');
        if (btn) {
          btn.addEventListener('click', async function () {
            await deps.db.deleteArticle(article.id);
            if (deps.audio) deps.audio.playSuccess();
            app.closeModal();
            await app.refreshData();
            app.toast(tr('articles.deleted', 'Article deleted', 'Article supprimé'), 'info');
            if (typeof onAfterDelete === 'function') onAfterDelete();
          });
        }
      }
    });
  }

  function openArticleModal(articleId) {
    var deps = getDeps();
    var app = deps.app;
    var i18n = deps.i18n;
    var icons = deps.icons;
    var state = app.state;

    if (state.settings && state.settings.volunteerLocked) {
      app.toast(tr('articles.lockedNotice', 'Volunteer Lock is enabled. Unlock to edit articles.', 'Le mode bénévole est activé. Déverrouillez pour modifier les articles.'), 'info');
      return;
    }

    var project = state.activeProject;
    if (!project) return;
    var currency = project.currency || 'EUR';
    var currencySym = i18n && i18n.currencySymbol ? i18n.currencySymbol(currency) : '€';

    var existing = articleId
      ? (state.articles || []).find(function (a) { return a.id === articleId; })
      : null;

    var swatches = (icons && icons.COLOR_SWATCHES && icons.COLOR_SWATCHES.length)
      ? icons.COLOR_SWATCHES
      : ['#b91c1c', '#dc2626', '#ea580c', '#d97706', '#ca8a04', '#15803d', '#0f766e', '#0284c7', '#2563eb', '#6d28d9', '#be185d', '#475569'];
    var presetEmojis = (icons && icons.PRESET_EMOJIS && icons.PRESET_EMOJIS.length)
      ? icons.PRESET_EMOJIS
      : ['☕', '🍷', '🍫', '🧃', '🥞', '🧇', '🍪', '🧁', '🍰', '🥨', '🎄', '🎁', '🕯️', '🎟️', '🛍️', '⭐'];

    var existingVisual = getArticleVisual(existing);
    var defaultTab = 'emoji';
    if (existingVisual.type === 'dataurl') defaultTab = 'photo';
    else if (existingVisual.type === 'url') defaultTab = 'url';

    var draft = {
      name: existing ? (existing.name || '') : '',
      priceStr: existing ? ((existing.priceCents || 0) / 100).toFixed(2) : '',
      category: existing ? (existing.category || '') : '',
      color: existing ? safeColor(existing.color) : swatches[Math.floor(Math.random() * swatches.length)],
      emoji: existingVisual.type === 'emoji' ? existingVisual.value : '🧁',
      imageDataUrl: existingVisual.type === 'dataurl' ? existingVisual.value : '',
      imageUrl: existingVisual.type === 'url' ? existingVisual.value : '',
      imageTab: defaultTab,
      stockEnabled: existing ? Boolean(existing.stockEnabled) : false,
      stockQty: existing && typeof existing.stockQty === 'number' ? existing.stockQty : 20
    };

    var catSet = {};
    var categories = [];
    getDefaultCategories().forEach(function (c) {
      var k = c.toLowerCase();
      if (!catSet[k]) {
        catSet[k] = true;
        categories.push(c);
      }
    });
    (state.articles || []).forEach(function (a) {
      var c = String(a.category || '').trim();
      if (c && !catSet[c.toLowerCase()]) {
        catSet[c.toLowerCase()] = true;
        categories.push(c);
      }
    });

    var datalistOptions = categories.map(function (c) {
      return '<option value="' + esc(c) + '"></option>';
    }).join('');

    var swatchButtonsHtml = swatches.map(function (hex) {
      var selected = hex.toLowerCase() === draft.color.toLowerCase();
      return (
        '<button type="button" class="swatch' + (selected ? ' selected' : '') + '" data-swatch="' + esc(hex) + '" style="background:' + esc(hex) + ';" aria-label="' + esc(hex) + '"></button>'
      );
    }).join('');

    var emojiButtonsHtml = presetEmojis.map(function (em) {
      var selected = em === draft.emoji;
      return (
        '<button type="button" class="emoji-btn' + (selected ? ' selected' : '') + '" data-emoji="' + esc(em) + '">' + esc(em) + '</button>'
      );
    }).join('');

    var modalTitle = existing
      ? tr('articles.editTitle', 'Edit Article', 'Modifier l’article')
      : tr('articles.newTitle', 'New Article', 'Nouvel article');

    var html =
      '<div class="modal-header">' +
        '<h2 class="modal-title">' + esc(modalTitle) + '</h2>' +
        '<button type="button" class="modal-close" data-modal-close aria-label="' + esc(tr('common.close', 'Close', 'Fermer')) + '">' + iconSvg('close', 18) + '</button>' +
      '</div>' +
      '<form id="article-editor-form" style="display:flex;flex-direction:column;min-height:0;flex:1 1 auto;overflow:hidden;" novalidate>' +
        '<div class="modal-body">' +
          '<div class="article-editor-grid">' +
            '<div>' +
              '<div class="form-group">' +
                '<label class="form-label" for="art-name">' + esc(tr('articles.name', 'Article Name', 'Nom de l’article')) + ' *</label>' +
                '<input type="text" id="art-name" class="form-input" required maxlength="60" value="' + esc(draft.name) + '" placeholder="' + esc(tr('articles.namePlaceholder', 'e.g. Hot Chocolate', 'ex. Chocolat chaud')) + '" autocomplete="off">' +
              '</div>' +

              '<div class="form-row">' +
                '<div class="form-group">' +
                  '<label class="form-label" for="art-price">' + esc(tr('articles.price', 'Price', 'Prix')) + ' (' + esc(currencySym) + ') *</label>' +
                  '<input type="text" id="art-price" class="form-input num" inputmode="decimal" value="' + esc(draft.priceStr) + '" placeholder="2.50" autocomplete="off">' +
                '</div>' +
                '<div class="form-group">' +
                  '<label class="form-label" for="art-category">' + esc(tr('articles.category', 'Category', 'Catégorie')) + '</label>' +
                  '<input type="text" id="art-category" class="form-input" list="article-categories-list" maxlength="40" value="' + esc(draft.category) + '" placeholder="' + esc(tr('articles.categoryPlaceholder', 'e.g. Drinks, Food, Crafts', 'ex. Boissons, Gourmandises, Créations')) + '" autocomplete="off">' +
                  '<datalist id="article-categories-list">' + datalistOptions + '</datalist>' +
                '</div>' +
              '</div>' +

              '<div class="form-group">' +
                '<label class="form-label">' + esc(tr('articles.color', 'Tile Color', 'Couleur de la touche')) + '</label>' +
                '<div class="swatch-grid" id="art-swatch-grid">' +
                  swatchButtonsHtml +
                  '<label class="swatch" style="position:relative;overflow:hidden;background:conic-gradient(red,yellow,lime,cyan,blue,magenta,red);" title="' + esc(tr('articles.customColor', 'Custom color', 'Couleur personnalisée')) + '">' +
                    '<input type="color" id="art-color-custom" value="' + esc(draft.color) + '" style="position:absolute;inset:-6px;width:54px;height:54px;opacity:0;cursor:pointer;">' +
                  '</label>' +
                '</div>' +
              '</div>' +

              '<div class="form-group">' +
                '<div class="toggle-row">' +
                  '<div>' +
                    '<div style="font-weight:700;font-size:0.92rem;">' + esc(tr('articles.stockTracking', 'Track stock quantity', 'Suivre le stock')) + '</div>' +
                    '<div class="form-hint">' + esc(tr('articles.trackStockHint', 'Counts down remaining items automatically on each sale', 'Décrémente automatiquement le stock à chaque vente')) + '</div>' +
                  '</div>' +
                  '<label class="switch">' +
                    '<input type="checkbox" id="art-track-stock"' + (draft.stockEnabled ? ' checked' : '') + '>' +
                    '<span class="switch-slider"></span>' +
                  '</label>' +
                '</div>' +
                '<div id="art-stock-qty-wrap" style="margin-top:8px;' + (draft.stockEnabled ? '' : 'display:none;') + '">' +
                  '<label class="form-label" for="art-stock-qty">' + esc(tr('articles.stockQty', 'Quantity in stock', 'Quantité en stock')) + '</label>' +
                  '<input type="number" id="art-stock-qty" class="form-input num" min="0" step="1" inputmode="numeric" value="' + esc(String(draft.stockQty)) + '">' +
                '</div>' +
              '</div>' +
            '</div>' +

            '<div>' +
              '<div class="tile-preview-panel" style="margin-bottom:14px;">' +
                '<div class="form-label" style="justify-content:center;">' + esc(tr('articles.preview', 'Tile Preview', 'Aperçu de la touche')) + '</div>' +
                '<div id="art-live-preview"></div>' +
              '</div>' +

              '<div class="form-group">' +
                '<label class="form-label">' + esc(tr('articles.image', 'Visual / Photo', 'Visuel / Photo')) + '</label>' +
                '<div class="segment-tabs" id="art-image-tabs" style="width:100%;margin-bottom:10px;">' +
                  '<button type="button" class="segment-tab' + (draft.imageTab === 'emoji' ? ' active' : '') + '" data-img-tab="emoji">' + esc(tr('articles.tabIcon', 'Emoji Icon', 'Icône Emoji')) + '</button>' +
                  '<button type="button" class="segment-tab' + (draft.imageTab === 'photo' ? ' active' : '') + '" data-img-tab="photo">' + esc(tr('articles.tabPhoto', 'Photo', 'Photo')) + '</button>' +
                  '<button type="button" class="segment-tab' + (draft.imageTab === 'url' ? ' active' : '') + '" data-img-tab="url">' + esc(tr('articles.tabUrl', 'Image URL', 'URL d’image')) + '</button>' +
                '</div>' +

                '<div class="img-tab-panel" data-panel="emoji"' + (draft.imageTab === 'emoji' ? '' : ' style="display:none;"') + '>' +
                  '<div class="emoji-grid" id="art-emoji-grid" style="max-height:176px;overflow-y:auto;padding:2px;">' + emojiButtonsHtml + '</div>' +
                  '<div style="display:flex;align-items:center;gap:10px;margin-top:10px;">' +
                    '<label class="form-label" for="art-custom-emoji" style="white-space:nowrap;">' + esc(tr('articles.customEmoji', 'Custom emoji', 'Emoji libre')) + '</label>' +
                    '<input type="text" id="art-custom-emoji" class="form-input" style="max-width:96px;text-align:center;font-size:1.3rem;min-height:40px;padding:4px 8px;" maxlength="8" value="' + esc(draft.emoji) + '" placeholder="🧁">' +
                  '</div>' +
                '</div>' +

                '<div class="img-tab-panel" data-panel="photo"' + (draft.imageTab === 'photo' ? '' : ' style="display:none;"') + '>' +
                  '<div class="photo-upload-box" style="min-height:auto;cursor:default;">' +
                    '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;width:100%;">' +
                      '<label class="btn btn-secondary" style="width:100%;">' +
                        iconSvg('image', 18) + ' <span>' + esc(tr('articles.uploadPhoto', 'Choose Photo', 'Choisir une photo')) + '</span>' +
                        '<input type="file" id="art-photo-file" accept="image/*" style="display:none;">' +
                      '</label>' +
                      '<label class="btn btn-primary" style="width:100%;">' +
                        iconSvg('camera', 18) + ' <span>' + esc(tr('articles.takePhoto', 'Take Photo', 'Prendre une photo')) + '</span>' +
                        '<input type="file" id="art-camera-file" accept="image/*" capture="environment" style="display:none;">' +
                      '</label>' +
                    '</div>' +
                    '<div id="art-photo-status" style="width:100%;"></div>' +
                  '</div>' +
                '</div>' +

                '<div class="img-tab-panel" data-panel="url"' + (draft.imageTab === 'url' ? '' : ' style="display:none;"') + '>' +
                  '<div style="display:flex;gap:8px;align-items:center;">' +
                    '<input type="url" id="art-image-url" class="form-input" value="' + esc(draft.imageUrl) + '" placeholder="' + esc(tr('articles.urlPlaceholder', 'https://example.com/photo.jpg', 'https://exemple.fr/photo.jpg')) + '">' +
                    '<button type="button" class="btn btn-sm btn-ghost" id="btn-clear-img-url">' + esc(tr('pay.clear', 'Clear', 'Effacer')) + '</button>' +
                  '</div>' +
                  '<p class="form-hint" style="margin-top:6px;">' + esc(tr('articles.urlHint', 'Paste a direct https:// image URL.', 'Collez un lien direct https:// vers une image.')) + '</p>' +
                '</div>' +
              '</div>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="modal-footer" style="justify-content:space-between;">' +
          '<div>' +
            (existing
              ? '<button type="button" class="btn btn-ghost" style="color:var(--danger);" id="btn-modal-delete-article">' + iconSvg('trash', 17) + ' <span>' + esc(tr('articles.delete', 'Delete', 'Supprimer')) + '</span></button>'
              : '') +
          '</div>' +
          '<div style="display:flex;gap:10px;">' +
            '<button type="button" class="btn btn-secondary" data-modal-close>' + esc(tr('articles.cancel', 'Cancel', 'Annuler')) + '</button>' +
            '<button type="submit" class="btn btn-primary" id="btn-save-article">' + iconSvg('check', 18) + ' <span>' + esc(tr('articles.save', 'Save Article', 'Enregistrer')) + '</span></button>' +
          '</div>' +
        '</div>' +
      '</form>';

    app.openModal(html, {
      size: 'lg',
      onOpen: function (modalEl) {
        var form = modalEl.querySelector('#article-editor-form');
        var nameInput = modalEl.querySelector('#art-name');
        var priceInput = modalEl.querySelector('#art-price');
        var catInput = modalEl.querySelector('#art-category');
        var swatchGrid = modalEl.querySelector('#art-swatch-grid');
        var customColorInput = modalEl.querySelector('#art-color-custom');
        var trackStockCheckbox = modalEl.querySelector('#art-track-stock');
        var stockQtyWrap = modalEl.querySelector('#art-stock-qty-wrap');
        var stockQtyInput = modalEl.querySelector('#art-stock-qty');
        var previewStage = modalEl.querySelector('#art-live-preview');
        var tabsWrap = modalEl.querySelector('#art-image-tabs');
        var emojiGrid = modalEl.querySelector('#art-emoji-grid');
        var customEmojiInput = modalEl.querySelector('#art-custom-emoji');
        var photoFileInput = modalEl.querySelector('#art-photo-file');
        var cameraFileInput = modalEl.querySelector('#art-camera-file');
        var photoStatusEl = modalEl.querySelector('#art-photo-status');
        var imageUrlInput = modalEl.querySelector('#art-image-url');
        var clearUrlBtn = modalEl.querySelector('#btn-clear-img-url');
        var deleteBtn = modalEl.querySelector('#btn-modal-delete-article');

        function renderPhotoStatus() {
          if (!photoStatusEl) return;
          if (draft.imageDataUrl) {
            photoStatusEl.innerHTML =
              '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%;margin-top:6px;">' +
                '<span style="color:var(--cash);font-weight:700;font-size:0.85rem;display:inline-flex;align-items:center;gap:5px;">' +
                  iconSvg('check', 16) + ' ' + esc(tr('articles.photoReady', 'Photo ready (saved offline)', 'Photo prête (hors-ligne)')) +
                '</span>' +
                '<button type="button" class="btn btn-sm btn-ghost" style="color:var(--danger);" id="btn-remove-photo">' + esc(tr('articles.removePhoto', 'Remove Photo', 'Retirer la photo')) + '</button>' +
              '</div>';
            var rm = photoStatusEl.querySelector('#btn-remove-photo');
            if (rm) {
              rm.addEventListener('click', function () {
                draft.imageDataUrl = '';
                if (photoFileInput) photoFileInput.value = '';
                if (cameraFileInput) cameraFileInput.value = '';
                renderPhotoStatus();
                updatePreview();
              });
            }
          } else {
            photoStatusEl.innerHTML =
              '<div class="form-hint" style="margin-top:4px;">' + esc(tr('articles.photoHint', 'Photos are compressed automatically so everything stays fast and 100% offline.', 'Les photos sont compressées automatiquement pour rester rapides et 100 % hors-ligne.')) + '</div>';
          }
        }

        function updatePreview() {
          if (!previewStage) return;
          var parsed = i18n && i18n.parsePriceToCents ? i18n.parsePriceToCents(priceInput.value) : 0;
          var cents = (Number.isFinite(parsed) && parsed >= 0) ? parsed : 0;
          var displayPrice = i18n ? i18n.formatMoney(cents, currency) : (cents / 100).toFixed(2);
          var displayName = (nameInput.value || '').trim() || tr('articles.name', 'Article Name', 'Nom de l’article');
          var color = safeColor(draft.color);

          var activeImg = '';
          if (draft.imageTab === 'photo' && draft.imageDataUrl) {
            activeImg = draft.imageDataUrl;
          } else if (draft.imageTab === 'url' && isValidImageUrl(draft.imageUrl)) {
            activeImg = draft.imageUrl.trim();
          }

          var stockBadge = draft.stockEnabled
            ? '<span class="article-tile-stock-badge">' + esc(tr('register.leftInStock', '{count} left', '{count} restant(s)', { count: Math.max(0, parseInt(stockQtyInput.value, 10) || 0) })) + '</span>'
            : '';

          var mediaHtml = activeImg
            ? '<div class="article-tile-media"><img src="' + esc(activeImg) + '" alt="" onerror="this.style.display=\'none\';"></div>'
            : '<div class="article-tile-media">' + esc(draft.emoji || '🏷️') + '</div>';

          previewStage.innerHTML =
            '<div class="article-tile" style="--tile-color:' + esc(color) + ';">' +
              stockBadge +
              mediaHtml +
              '<div class="article-tile-body">' +
                '<div class="article-tile-name">' + esc(displayName) + '</div>' +
                '<div class="article-tile-price">' + esc(displayPrice) + '</div>' +
              '</div>' +
            '</div>';
        }

        function switchImageTab(tabName) {
          draft.imageTab = tabName;
          tabsWrap.querySelectorAll('.segment-tab').forEach(function (b) {
            b.classList.toggle('active', b.getAttribute('data-img-tab') === tabName);
          });
          modalEl.querySelectorAll('.img-tab-panel').forEach(function (panel) {
            panel.style.display = panel.getAttribute('data-panel') === tabName ? '' : 'none';
          });
          updatePreview();
        }

        nameInput.addEventListener('input', updatePreview);
        priceInput.addEventListener('input', updatePreview);

        swatchGrid.addEventListener('click', function (e) {
          var btn = e.target.closest('[data-swatch]');
          if (!btn) return;
          if (deps.audio) deps.audio.playTap();
          draft.color = btn.getAttribute('data-swatch');
          customColorInput.value = draft.color;
          swatchGrid.querySelectorAll('.swatch[data-swatch]').forEach(function (b) {
            b.classList.toggle('selected', b === btn);
          });
          updatePreview();
        });

        customColorInput.addEventListener('input', function (e) {
          draft.color = safeColor(e.target.value);
          swatchGrid.querySelectorAll('.swatch[data-swatch]').forEach(function (b) {
            b.classList.toggle('selected', b.getAttribute('data-swatch').toLowerCase() === draft.color.toLowerCase());
          });
          updatePreview();
        });

        trackStockCheckbox.addEventListener('change', function () {
          draft.stockEnabled = Boolean(trackStockCheckbox.checked);
          stockQtyWrap.style.display = draft.stockEnabled ? '' : 'none';
          updatePreview();
        });

        stockQtyInput.addEventListener('input', updatePreview);

        tabsWrap.addEventListener('click', function (e) {
          var btn = e.target.closest('[data-img-tab]');
          if (!btn) return;
          if (deps.audio) deps.audio.playTap();
          switchImageTab(btn.getAttribute('data-img-tab'));
        });

        emojiGrid.addEventListener('click', function (e) {
          var btn = e.target.closest('[data-emoji]');
          if (!btn) return;
          if (deps.audio) deps.audio.playTap();
          draft.emoji = btn.getAttribute('data-emoji');
          customEmojiInput.value = draft.emoji;
          emojiGrid.querySelectorAll('.emoji-btn').forEach(function (b) {
            b.classList.toggle('selected', b === btn);
          });
          updatePreview();
        });

        customEmojiInput.addEventListener('input', function (e) {
          var val = e.target.value.trim();
          if (val) {
            draft.emoji = val;
            emojiGrid.querySelectorAll('.emoji-btn').forEach(function (b) {
              b.classList.toggle('selected', b.getAttribute('data-emoji') === draft.emoji);
            });
            updatePreview();
          }
        });

        async function handlePhotoUpload(file) {
          if (!file) return;
          try {
            var dataUrl = await deps.media.compressImageFile(file, 360, 0.82);
            draft.imageDataUrl = dataUrl;
            switchImageTab('photo');
            renderPhotoStatus();
            updatePreview();
            if (deps.audio) deps.audio.playSuccess();
          } catch (err) {
            if (deps.audio) deps.audio.playError();
            app.toast(tr('articles.photoError', 'Could not load that image. Please try another photo.', 'Impossible de charger cette image. Essayez une autre photo.'), 'error');
          }
        }

        if (photoFileInput) {
          photoFileInput.addEventListener('change', function (e) {
            if (e.target.files && e.target.files[0]) {
              handlePhotoUpload(e.target.files[0]);
            }
          });
        }

        if (cameraFileInput) {
          cameraFileInput.addEventListener('change', function (e) {
            if (e.target.files && e.target.files[0]) {
              handlePhotoUpload(e.target.files[0]);
            }
          });
        }

        if (imageUrlInput) {
          imageUrlInput.addEventListener('input', function (e) {
            draft.imageUrl = e.target.value.trim();
            updatePreview();
          });
        }

        if (clearUrlBtn) {
          clearUrlBtn.addEventListener('click', function () {
            draft.imageUrl = '';
            imageUrlInput.value = '';
            updatePreview();
          });
        }

        if (deleteBtn && existing) {
          deleteBtn.addEventListener('click', function () {
            if (deps.audio) deps.audio.playTap();
            confirmDeleteArticle(existing.id);
          });
        }

        form.addEventListener('submit', async function (e) {
          e.preventDefault();
          var name = (nameInput.value || '').trim();
          if (!name) {
            if (deps.audio) deps.audio.playError();
            app.toast(tr('articles.nameRequired', 'Please enter an article name.', 'Veuillez saisir un nom d’article.'), 'error');
            nameInput.focus();
            return;
          }

          var rawPrice = (priceInput.value || '').trim();
          var priceCents = rawPrice === ''
            ? NaN
            : (i18n && i18n.parsePriceToCents ? i18n.parsePriceToCents(rawPrice) : NaN);

          if (!Number.isFinite(priceCents) || priceCents < 0) {
            if (deps.audio) deps.audio.playError();
            app.toast(tr('articles.priceInvalid', 'Please enter a valid price (0 or greater).', 'Veuillez saisir un prix valide (0 ou plus).'), 'error');
            priceInput.focus();
            return;
          }

          var stockQty = Math.max(0, parseInt(stockQtyInput.value, 10) || 0);
          var now = Date.now();

          var imageType = 'emoji';
          var imageValue = (draft.emoji || '🏷️').trim() || '🏷️';
          if (draft.imageTab === 'photo' && draft.imageDataUrl) {
            imageType = 'dataurl';
            imageValue = draft.imageDataUrl;
          } else if (draft.imageTab === 'url' && isValidImageUrl(draft.imageUrl)) {
            imageType = 'url';
            imageValue = draft.imageUrl.trim();
          }

          var articleRecord = {
            id: existing ? existing.id : deps.db.uid('art'),
            projectId: existing ? existing.projectId : project.id,
            name: name,
            priceCents: priceCents,
            category: (catInput.value || '').trim(),
            color: safeColor(draft.color),
            imageType: imageType,
            imageValue: imageValue,
            stockEnabled: Boolean(draft.stockEnabled),
            stockQty: draft.stockEnabled ? stockQty : null,
            sortOrder: existing && typeof existing.sortOrder === 'number' ? existing.sortOrder : undefined,
            active: true,
            createdAt: existing ? (existing.createdAt || now) : now,
            updatedAt: now
          };

          await deps.db.saveArticle(articleRecord);
          if (deps.audio) deps.audio.playSuccess();
          app.closeModal();
          await app.refreshData();
          app.toast(
            existing
              ? tr('articles.saved', 'Article updated', 'Article mis à jour')
              : tr('articles.created', 'Article added', 'Article ajouté'),
            'success'
          );
        });

        renderPhotoStatus();
        updatePreview();
        if (!existing) {
          setTimeout(function () { nameInput.focus(); }, 60);
        }
      }
    });
  }

  window.Caisse.catalog = {
    render: render,
    openArticleModal: openArticleModal,
    duplicateArticle: duplicateArticle,
    confirmDeleteArticle: confirmDeleteArticle,
    moveArticle: moveArticle
  };
})();
