// Shared client helpers for requests, navigation and interactive controls.
(function () {
  class ApiRequestError extends Error {
    constructor(status, code, message) {
      super(message);
      this.status = status;
      this.code = code;
    }
  }

  function prefersReducedMotion() {
    return Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  async function apiFetch(input, init) {
    const options = Object.assign({}, init);
    const headers = Object.assign({}, (init && init.headers) || {});
    if (init && init.body && !(init.body instanceof FormData)) {
      headers['content-type'] = 'application/json';
    }
    options.headers = headers;
    const response = await fetch(input, options);
    const text = await response.text();
    let data = {};
    if (text) {
      try {
        data = JSON.parse(text);
      } catch (err) {
        data = {};
      }
    }
    if (!response.ok) {
      const err = (data && data.error) || {};
      throw new ApiRequestError(response.status, err.code || 'error', err.message || `请求失败（${response.status}）`);
    }
    return data;
  }

  function postJson(url, body) {
    return apiFetch(url, { method: 'POST', body: JSON.stringify(body) });
  }
  function patchJson(url, body) {
    return apiFetch(url, { method: 'PATCH', body: JSON.stringify(body) });
  }
  function putJson(url, body) {
    return apiFetch(url, { method: 'PUT', body: JSON.stringify(body) });
  }
  function del(url) {
    return apiFetch(url, { method: 'DELETE' });
  }

  function showError(element, message) {
    if (!element) return;
    element.textContent = message;
    element.classList.remove('hidden');
    animatePanelEnter(element);
  }
  function clearError(element) {
    if (!element) return;
    element.textContent = '';
    element.classList.add('hidden');
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatDate(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleString('zh-CN');
  }

  function animatePanelEnter(el, animClass = 'pm-panel-enter') {
    if (!el || prefersReducedMotion()) return;
    el.classList.remove('pm-panel-enter', 'pm-step-enter-forward', 'pm-step-enter-back', 'pm-popover-enter');
    void el.offsetWidth;
    el.classList.add(animClass);
  }

  function togglePanel(el, show, animClass) {
    if (!el) return;
    const wasHidden = el.classList.contains('hidden');
    const willShow = show === undefined ? wasHidden : Boolean(show);
    el.classList.toggle('hidden', !willShow);
    if (willShow && wasHidden) animatePanelEnter(el, animClass);
  }

  function pulseControl(el) {
    if (!el || prefersReducedMotion()) return;
    el.classList.remove('pm-pulse');
    void el.offsetWidth;
    el.classList.add('pm-pulse');
  }

  function findActiveSegItem(track) {
    return track.querySelector(
      ".lg-seg-item[aria-selected='true'], .lg-seg-item[data-active='1'], .lg-seg-item[data-active='true'], .lg-seg-item[aria-current='page'], .lg-seg-item.is-active"
    );
  }

  function syncPill(target, animate) {
    const track = target?.closest('.lg-track');
    if (!track) return;

    let thumb = track.querySelector(':scope > .pm-pill-thumb');
    if (!thumb) {
      thumb = document.createElement('span');
      thumb.className = 'pm-pill-thumb';
      thumb.setAttribute('aria-hidden', 'true');
      track.insertBefore(thumb, track.firstChild);
    }

    const active = findActiveSegItem(track);
    if (!active) {
      thumb.style.opacity = '0';
      track.setAttribute('data-pill-mounted', '1');
      return;
    }

    const width = active.offsetWidth;
    const left = active.offsetLeft;
    if (width <= 0) {
      // Track is currently hidden (e.g. responsive breakpoint); wait for ResizeObserver.
      return;
    }

    const wasVisible = thumb.style.opacity === '1';
    const shouldAnimate = animate !== false && wasVisible && !prefersReducedMotion();
    thumb.toggleAttribute('data-ready', shouldAnimate);
    thumb.style.transform = `translate3d(${left}px, 0, 0)`;
    thumb.style.width = `${width}px`;
    thumb.style.opacity = '1';
    track.setAttribute('data-pill-mounted', '1');
  }

  function initSlidingPills() {
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(function (entries) {
      entries.forEach(({ target }) => syncPill(target, false));
    });
    document.querySelectorAll('.lg-track').forEach(function (track) {
      syncPill(track, false);
      observer?.observe(track);
    });
  }

  function updateRangeFill(input) {
    if (!input) return;
    const wrap = input.closest('.pm-range-wrap');
    if (!wrap) return;
    const fill = wrap.querySelector('.pm-range-fill');
    if (!fill) return;

    const min = Number(input.min || 0);
    const max = Number(input.max || 100);
    const val = Number(input.value || 0);
    const span = max - min;
    if (span <= 0) return;

    const pct = Math.max(0, Math.min(100, ((val - min) / span) * 100));
    if (min < 0 && max > 0) {
      const zeroPct = ((0 - min) / span) * 100;
      const left = Math.min(zeroPct, pct);
      const width = Math.abs(pct - zeroPct);
      fill.style.left = `${left}%`;
      fill.style.width = `${width}%`;
    } else {
      fill.style.left = '0%';
      fill.style.width = `${pct}%`;
    }
  }

  function syncAllRanges(root) {
    const scope = root || document;
    scope.querySelectorAll('input[type="range"].pm-range').forEach(updateRangeFill);
  }

  function initRangeSliders() {
    document.querySelectorAll('input[type="range"].pm-range').forEach(function (input) {
      updateRangeFill(input);
      input.addEventListener('input', function () {
        updateRangeFill(input);
      });
      input.addEventListener('change', function () {
        updateRangeFill(input);
      });
    });
  }

  window.PM = {
    apiFetch,
    postJson,
    patchJson,
    putJson,
    del,
    showError,
    clearError,
    escapeHtml,
    formatDate,
    ApiRequestError,
    prefersReducedMotion,
    animatePanelEnter,
    togglePanel,
    pulseControl,
    syncPill,
    syncAllRanges,
    updateNotificationBadge,
  };

  function bindHeaderScroll() {
    const header = document.querySelector('.pm-header');
    if (!header) return;
    function onScroll() {
      const scrolled = window.scrollY > 10 ? '1' : '0';
      if (header.dataset.scrolled !== scrolled) header.dataset.scrolled = scrolled;
    }
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
  }

  function bindAuthForms() {
    const form = document.querySelector('#login-form, #register-form');
    if (form) {
      const registering = form.id === 'register-form';
      const button = form.querySelector('button[type="submit"]');
      const label = button.textContent;
      const errorEl = document.getElementById('form-error');
      form.addEventListener('submit', async (event) => {
        event.preventDefault();
        if (button.getAttribute('aria-busy') === 'true') return;
        clearError(errorEl);
        button.setAttribute('aria-busy', 'true');
        button.setAttribute('aria-disabled', 'true');
        button.textContent = registering ? '正在创建账号…' : '正在登录…';
        try {
          const url = registering ? '/api/auth/register' : '/api/auth/login';
          await postJson(url, Object.fromEntries(new FormData(form)));
          window.location.href = '/studio';
        } catch (err) {
          showError(errorEl, err.message);
        } finally {
          button.textContent = label;
          button.removeAttribute('aria-busy');
          button.removeAttribute('aria-disabled');
        }
      });
    }

    const logoutButton = document.getElementById('logout-button');
    if (logoutButton) {
      logoutButton.addEventListener('click', async () => {
        try {
          await postJson('/api/auth/logout', {});
        } finally {
          window.location.href = '/';
        }
      });
    }
  }

  function updateNotificationBadge(unread) {
    const badge = document.getElementById('nav-notification-badge');
    if (!badge) return;
    badge.textContent = unread > 99 ? '99+' : String(unread);
    badge.classList.toggle('hidden', !unread);
    badge.parentElement.setAttribute('aria-label', unread ? '通知，' + unread + ' 条未读' : '通知');
  }

  async function loadNotificationBadge() {
    if (!document.getElementById('nav-notification-badge') || document.getElementById('notification-list')) return;
    try {
      const data = await apiFetch('/api/notifications?unread=1');
      updateNotificationBadge(data.unread);
    } catch (err) {
      /* not signed in or offline */
    }
  }

  function bindAccountMenu() {
    const wrap = document.getElementById('account-menu-wrap');
    const button = document.getElementById('account-menu-button');
    const menu = document.getElementById('account-menu');
    if (!wrap || !button || !menu) return;

    function close() {
      menu.hidden = true;
      button.setAttribute('aria-expanded', 'false');
    }
    const items = Array.from(menu.querySelectorAll('[role="menuitem"]'));
    function open(index) {
      menu.hidden = false;
      button.setAttribute('aria-expanded', 'true');
      animatePanelEnter(menu, 'pm-popover-enter');
      items[index].focus({ preventScroll: true });
    }

    button.addEventListener('click', function (event) {
      event.stopPropagation();
      if (menu.hidden) open(0);
      else close();
    });
    wrap.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && !menu.hidden) {
        event.preventDefault();
        close();
        button.focus();
        return;
      }
      if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      if (menu.hidden) {
        open(['ArrowUp', 'End'].includes(event.key) ? items.length - 1 : 0);
        return;
      }
      const position = items.indexOf(document.activeElement);
      const delta = event.key === 'ArrowUp' ? -1 : 1;
      let index = (position + delta + items.length) % items.length;
      if (event.key === 'Home') index = 0;
      if (event.key === 'End') index = items.length - 1;
      items[index].focus();
    });
    wrap.addEventListener('focusout', function (event) {
      if (!wrap.contains(event.relatedTarget)) close();
    });
    document.addEventListener('click', function (event) {
      if (!wrap.contains(event.target)) close();
    });
    items.forEach(function (item) {
      item.addEventListener('click', function () {
        close();
      });
    });

    const logout = document.getElementById('menu-logout');
    if (logout)
      logout.addEventListener('click', async function () {
        try {
          await postJson('/api/auth/logout', {});
        } finally {
          window.location.href = '/';
        }
      });

    const switchAccount = document.getElementById('switch-account');
    if (switchAccount)
      switchAccount.addEventListener('click', async function () {
        try {
          await postJson('/api/auth/logout', {});
        } finally {
          window.location.href = '/login?switch=1';
        }
      });
  }

  function showSwitchNotice() {
    const notice = document.getElementById('switch-notice');
    if (!notice) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('switch') === '1') {
      notice.hidden = false;
      animatePanelEnter(notice);
    }
  }

  function boot() {
    bindHeaderScroll();
    bindAuthForms();
    bindAccountMenu();
    loadNotificationBadge();
    showSwitchNotice();
    initSlidingPills();
    initRangeSliders();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
