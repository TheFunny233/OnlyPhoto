// Keep the selected filter and pagination tied to the last successful response.
(function () {
  const PM = window.PM;
  const list = document.getElementById('notification-list');
  if (!PM || !list) return;
  const errorEl = document.getElementById('notification-error');
  const filters = document.querySelectorAll('#notification-filters [data-type]');
  const actions = document.getElementById('notification-actions');
  const markAll = document.getElementById('mark-all-read');
  const clearRead = document.getElementById('clear-read');
  const moreWrap = document.getElementById('notification-more-wrap');
  const moreButton = document.getElementById('notification-more');
  let total = Number(list.dataset.total);
  let type = '';
  let pendingLoad = null;
  let saving = false;

  function updateActions(unread) {
    PM.updateNotificationBadge(unread);
    actions.hidden = !total;
    clearRead.disabled = total <= unread;
    markAll.disabled = !unread;
  }

  function selectFilter(value) {
    filters.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.type === value)));
  }

  function itemHtml(item) {
    const actor = '<a href="/u/' + encodeURIComponent(item.actorId) + '" class="font-medium hover:text-accent">' + PM.escapeHtml(item.actorName) + '</a>';
    const spot = item.spotId ? ' · <a href="/spots/' + encodeURIComponent(item.spotId) + '" class="text-accent hover:underline">查看机位</a>' : '';
    const action = item.read ? '' : '<button type="button" class="pm-text-action text-sm" data-mark-read>标为已读</button>';
    return (
      '<li data-notification-id="' + PM.escapeHtml(item.id) + '" data-read="' + (item.read ? '1' : '0') + '" class="pm-notification lg-surface rounded-panel">' +
      '<span aria-hidden="true" class="pm-notification-dot"></span>' +
      '<div class="min-w-0"><p class="text-sm text-ink">' + actor + ' ' + PM.escapeHtml(item.label) + spot + '</p>' +
      '<p class="mt-1 text-xs text-muted">' + PM.formatDate(item.createdAt) + '</p></div>' + action + '</li>'
    );
  }

  async function load(nextType, append = false) {
    pendingLoad?.abort();
    const request = new AbortController();
    pendingLoad = request;
    PM.clearError(errorEl);
    selectFilter(nextType);
    list.setAttribute('aria-busy', 'true');
    moreButton.setAttribute('aria-disabled', 'true');
    if (append) moreButton.textContent = '正在加载…';
    const offset = append ? list.querySelectorAll('[data-notification-id]').length : 0;
    const params = new URLSearchParams({ offset, limit: 30 });
    if (nextType) params.set('type', nextType);
    try {
      const data = await PM.apiFetch('/api/notifications?' + params, { signal: request.signal });
      if (request.signal.aborted) return;
      type = nextType;
      if (!type) total = data.total;
      updateActions(data.unread);
      const html = data.notifications.map(itemHtml).join('');
      if (append) {
        list.insertAdjacentHTML('beforeend', html);
        if (document.activeElement === moreButton) list.children[offset]?.querySelector('a')?.focus();
      } else {
        const empty = type ? '没有符合条件的通知。' : '还没有通知。';
        list.innerHTML = html || '<li class="pm-empty lg-surface text-sm text-muted" data-empty-notifications>' + empty + '</li>';
        PM.animatePanelEnter(list);
      }
      moreWrap.hidden = !data.hasMore;
    } catch (err) {
      if (request.signal.aborted) return;
      selectFilter(type);
      PM.showError(errorEl, err.message);
    } finally {
      if (pendingLoad === request) {
        pendingLoad = null;
        moreButton.textContent = '加载更多';
        moreButton.removeAttribute('aria-disabled');
        list.setAttribute('aria-busy', 'false');
      }
    }
  }

  function markRow(row) {
    row.dataset.read = '1';
    const action = row.querySelector('[data-mark-read]');
    if (action === document.activeElement) row.querySelector('a').focus({ preventScroll: true });
    action?.remove();
  }

  async function save(path, row) {
    if (saving || pendingLoad) return;
    const clearing = path === 'clear-read';
    if (clearing && !window.confirm('清空所有已读通知？')) return;
    saving = true;
    PM.clearError(errorEl);
    list.setAttribute('aria-busy', 'true');
    try {
      const result = await PM.postJson('/api/notifications/' + path, {});
      if (clearing) {
        total = result.unread;
        list.querySelectorAll('[data-read="1"]').forEach(item => item.remove());
        moreWrap.hidden = true;
      } else if (row) {
        markRow(row);
      } else {
        list.querySelectorAll('[data-read="0"]').forEach(markRow);
      }
      if (actions.contains(document.activeElement)) {
        document.querySelector('#notification-filters [aria-pressed="true"]').focus();
      }
      updateActions(result.unread);
      if (clearing) await load(type);
    } catch (err) {
      PM.showError(errorEl, err.message);
    } finally {
      saving = false;
      list.setAttribute('aria-busy', 'false');
    }
  }

  filters.forEach(button => button.addEventListener('click', () => {
    if (!saving) load(button.dataset.type);
  }));
  moreButton.addEventListener('click', () => {
    if (!saving && !pendingLoad) load(type, true);
  });
  list.addEventListener('click', event => {
    const row = event.target.closest('[data-read="0"]');
    if (row && !event.target.closest('a')) save(encodeURIComponent(row.dataset.notificationId) + '/read', row);
  });
  markAll.addEventListener('click', () => save('read'));
  clearRead.addEventListener('click', () => save('clear-read'));
  updateActions(Number(list.dataset.unread));
})();
