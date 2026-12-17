// Match the visible photo list and map to the current filters.
(function () {
  const byId = (id) => document.getElementById(id);
  const map = byId('explore-map');
  if (!map) return;

  const initialQuery = new URLSearchParams(window.location.search);
  const narrow = window.matchMedia('(max-width: 1023.98px)');
  const list = byId('spot-list-wrap');
  const detail = byId('map-detail');
  const preview = byId('map-preview');
  const closeButton = byId('close-detail');
  const loadMore = byId('load-more');
  const progress = byId('result-progress');
  const resultError = byId('result-error');
  const retry = byId('retry-results');
  const notice = byId('geo-message');
  const sort = byId('filter-sort');
  const nearButton = byId('filter-near');
  const feed = byId('filter-feed');
  const rowTemplate = byId('spot-row-template');
  const state = {
    spots: window.PM_SPOTS || [],
    selectedId: null,
    hasMore: Boolean(window.PM_HAS_MORE),
    near: null,
    mapApi: null,
    view: 'list',
  };
  let pendingRequest;
  let filterTimer;
  let failedReset;

  if (initialQuery.get('near') === '1' && initialQuery.get('lat') && initialQuery.get('lng')) {
    const lat = Number(initialQuery.get('lat'));
    const lng = Number(initialQuery.get('lng'));
    if (Number.isFinite(lat) && Number.isFinite(lng)) state.near = { lat, lng };
  }

  function createRow(spot) {
    const row = rowTemplate.content.firstElementChild.cloneNode(true);
    row.dataset.spotId = spot.id;
    row.querySelector('[data-select]').dataset.select = spot.id;
    const link = row.querySelector('a');
    link.href = '/spots/' + encodeURIComponent(spot.id);
    link.setAttribute('aria-label', '查看' + spot.title + '详情');
    row.querySelector('[data-row-meta]').textContent = [
      spot.city || '未标注城市',
      spot.precision === 'approximate' ? '大致位置' : '精确位置',
      spot.isDemo ? ((spot.media && spot.media.length) ? '演示配图' : '演示机位') : '',
      typeof spot.distanceKm === 'number' ? spot.distanceKm + ' km' : '',
    ].filter(Boolean).join(' · ');
    row.querySelector('[data-row-title]').textContent = spot.title;
    row.querySelector('[data-row-summary]').textContent = (spot.subjects || []).join(' · ') || spot.description || '';
    if (spot.media && spot.media.length) {
      const image = document.createElement('img');
      image.src = spot.media[0].url;
      image.alt = '';
      image.loading = 'lazy';
      image.className = 'h-full w-full object-cover';
      row.querySelector('[data-row-media]').replaceChildren(image);
    }
    return row;
  }

  function renderList(added) {
    if (!state.spots.length) {
      list.replaceChildren(byId('spot-empty-template').content.cloneNode(true));
    } else if (added && byId('spot-list')) {
      byId('spot-list').append(...added.map(createRow));
    } else {
      const items = document.createElement('ul');
      items.id = 'spot-list';
      items.dataset.testid = 'spot-list';
      items.className = 'grid gap-3';
      items.replaceChildren(...state.spots.map(createRow));
      list.replaceChildren(items);
    }
    byId('load-more-wrap').classList.toggle('hidden', !state.hasMore);
    updateListTabStop();
    renderSelection();
  }

  function updateListTabStop() {
    list.tabIndex = !narrow.matches && list.scrollHeight > list.clientHeight ? 0 : -1;
  }

  function renderSelection() {
    list.querySelectorAll('[data-select]').forEach(function (button) {
      const active = button.dataset.select === state.selectedId;
      button.setAttribute('aria-pressed', String(active));
      button.closest('[data-selected]').dataset.selected = active ? '1' : '0';
    });
    if (state.mapApi) state.mapApi.render(state.spots, state.selectedId);
  }

  function closeDetail() {
    const selectedRow = list.querySelector('[data-select][aria-pressed="true"]');
    state.selectedId = null;
    detail.classList.add('hidden');
    renderSelection();
    const target = narrow.matches ? byId('view-map') : (selectedRow || map);
    target.focus({ preventScroll: true });
  }

  function select(id, focusDetail = false) {
    const spot = state.spots.find((item) => item.id === id);
    if (!spot) return;
    state.selectedId = id;
    renderSelection();
    const row = list.querySelector('[data-selected="1"]');
    byId('map-meta').textContent = row.querySelector('[data-row-meta]').textContent;
    byId('map-title').textContent = spot.title;
    byId('map-summary').textContent = spot.howToStand || spot.description || (spot.subjects || []).join(' · ');
    byId('map-link').href = '/spots/' + encodeURIComponent(id);
    const image = spot.media?.[0]?.url;
    preview.hidden = !image;
    if (image) preview.querySelector('img').src = image;
    window.PM.togglePanel(detail, true);
    if (narrow.matches) setView('map');
    else {
      // Reveal a pin's row without moving the page or the map.
      const bounds = list.getBoundingClientRect();
      const card = row.getBoundingClientRect();
      if (card.top < bounds.top || card.bottom > bounds.bottom) {
        const top = card.top < bounds.top ? card.top - bounds.top : card.bottom - bounds.bottom;
        list.scrollBy({ top, behavior: window.PM.prefersReducedMotion() ? 'instant' : 'smooth' });
      }
    }
    if (state.mapApi) state.mapApi.flyTo(spot);
    if (focusDetail) closeButton.focus({ preventScroll: true });
  }

  function buildParams(reset) {
    const params = new URLSearchParams({ limit: '24', offset: reset ? '0' : String(state.spots.length) });
    for (const field of ['city', 'subject', 'q', 'author', 'sort']) {
      const value = byId('filter-' + field).value.trim();
      if (value) params.set(field, value);
    }
    if (byId('filter-favorites')?.checked) params.set('favorites', '1');
    if (state.near) {
      params.set('near', '1');
      params.set('lat', String(state.near.lat));
      params.set('lng', String(state.near.lng));
    }
    if (feed?.dataset.active === '1') params.set('feed', 'following');
    return params;
  }

  function report(message) {
    notice.textContent = message;
    notice.hidden = !message;
  }

  function setLoading(reset) {
    resultError.hidden = true;
    byId('result-error-message').textContent = '';
    if (reset && progress.hidden) {
      progress.hidden = false;
      window.PM.animatePanelEnter(progress);
    }
    list.setAttribute('aria-busy', 'true');
    loadMore.disabled = true;
    loadMore.textContent = reset ? '加载更多' : '加载中…';
  }

  function refresh(delay = 0) {
    clearTimeout(filterTimer);
    if (delay) {
      pendingRequest?.abort();
      setLoading(true);
      filterTimer = setTimeout(() => load(true), delay);
    } else {
      load(true);
    }
  }

  async function load(reset, trigger) {
    pendingRequest?.abort();
    const request = new AbortController();
    pendingRequest = request;
    const restoreFocus = () => trigger && [document.body, trigger].includes(document.activeElement);
    failedReset = undefined;
    setLoading(reset);
    try {
      const data = await window.PM.apiFetch('/api/spots?' + buildParams(reset), { signal: request.signal });
      if (request.signal.aborted) return;
      const focusInList = list.contains(document.activeElement);
      const focusInDetail = detail.contains(document.activeElement);
      state.spots = reset ? data.spots : state.spots.concat(data.spots);
      state.hasMore = Boolean(data.hasMore);
      byId('result-total').textContent = String(data.total);
      if (reset) {
        state.selectedId = null;
        detail.classList.add('hidden');
      }
      renderList(reset ? null : data.spots);
      if (reset) list.scrollTop = 0;
      if (reset && (focusInList || focusInDetail || restoreFocus())) {
        list.focus({ preventScroll: true });
      } else if (!reset && restoreFocus()) {
        const firstAdded = data.spots[0];
        if (firstAdded) list.querySelector('[data-select="' + CSS.escape(firstAdded.id) + '"]')?.focus();
        else list.focus({ preventScroll: true });
      }
    } catch (error) {
      if (request.signal.aborted) return;
      failedReset = reset;
      resultError.hidden = false;
      byId('result-error-message').textContent = reset ? '更新失败，仍显示上次结果。' : '加载失败，已保留当前结果。';
      window.PM.animatePanelEnter(resultError);
      if (restoreFocus()) retry.focus();
    } finally {
      if (!request.signal.aborted) {
        pendingRequest = undefined;
        progress.hidden = true;
        list.removeAttribute('aria-busy');
        loadMore.disabled = failedReset === true;
        loadMore.textContent = '加载更多';
        updateListTabStop();
      }
    }
  }

  function setView(mode) {
    const showMap = narrow.matches && mode === 'map' && state.view === 'list';
    state.view = mode;
    byId('panel-list').classList.toggle('hidden', narrow.matches && mode === 'map');
    byId('panel-map').classList.toggle('hidden', narrow.matches && mode === 'list');
    for (const view of ['list', 'map']) {
      const button = byId('view-' + view);
      button.dataset.active = mode === view ? '1' : '0';
      button.setAttribute('aria-pressed', String(mode === view));
    }
    window.PM.syncPill(byId('view-' + mode), true);
    if (state.mapApi && (!narrow.matches || mode === 'map')) state.mapApi.resize();
    updateListTabStop();
    if (showMap) {
      byId('panel-map').scrollIntoView({ block: 'start', behavior: window.PM.prefersReducedMotion() ? 'instant' : 'smooth' });
    }
  }

  function updateNearStatus() {
    nearButton.setAttribute('aria-pressed', String(Boolean(state.near)));
    const note = byId('near-note');
    note.classList.toggle('hidden', !state.near);
    if (sort.value === 'near_hot') note.textContent = ' · 附近热门';
    else if (sort.value === 'hot' || sort.value === 'commented') note.textContent = ' · 已显示距离';
    else note.textContent = ' · 已按距离排序';
  }

  function getPosition(callback, onFailure = () => {}) {
    report('');
    if (!navigator.geolocation) {
      report('当前浏览器不支持定位，可浏览地图与列表。');
      onFailure();
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => callback(coords.latitude, coords.longitude),
      () => {
        report('定位被拒绝或暂不可用，仍可浏览地图与列表。');
        onFailure();
      },
      { timeout: 8000 },
    );
  }

  function loadNearby(lat, lng) {
    state.near = { lat, lng };
    updateNearStatus();
    if (state.mapApi) state.mapApi.recenter(lat, lng);
    refresh();
  }

  list.addEventListener('click', function (event) {
    const button = event.target.closest('[data-select]');
    if (button) select(button.dataset.select, event.detail === 0);
  });
  closeButton.addEventListener('click', closeDetail);
  preview.querySelector('img').addEventListener('error', () => { preview.hidden = true; });
  document.addEventListener('keydown', function (event) {
    if (event.key !== 'Escape' || !state.selectedId) return;
    if (event.target !== document.body && !event.target.closest('#panel-map, #panel-list')) return;
    event.preventDefault();
    closeDetail();
  });
  for (const id of ['filter-city', 'filter-subject', 'filter-favorites']) {
    byId(id)?.addEventListener('change', () => refresh());
  }
  for (const id of ['filter-q', 'filter-author']) {
    byId(id).addEventListener('input', () => refresh(300));
  }
  sort.addEventListener('change', function () {
    if (sort.value === 'near_hot' && !state.near) {
      getPosition(loadNearby, () => { sort.value = 'latest'; });
    } else {
      updateNearStatus();
      refresh();
    }
  });
  nearButton.addEventListener('click', function () {
    if (state.near) {
      state.near = null;
      if (sort.value === 'near_hot') sort.value = 'latest';
      updateNearStatus();
      refresh();
    } else {
      getPosition(loadNearby);
    }
  });
  byId('geo-button').addEventListener('click', () => getPosition((lat, lng) => {
    if (narrow.matches) setView('map');
    if (state.mapApi) state.mapApi.recenter(lat, lng);
  }));
  feed?.addEventListener('click', function () {
    const active = feed.dataset.active !== '1';
    feed.dataset.active = active ? '1' : '0';
    feed.setAttribute('aria-pressed', String(active));
    refresh();
  });
  loadMore.addEventListener('click', () => load(false, loadMore));
  retry.addEventListener('click', () => {
    if (failedReset !== undefined) load(failedReset, retry);
  });
  for (const view of ['list', 'map']) byId('view-' + view).addEventListener('click', () => setView(view));
  narrow.addEventListener('change', () => setView(state.view));
  window.addEventListener('resize', updateListTabStop);

  updateNearStatus();
  setView('list');
  window.PM.createMap({
    id: 'explore',
    container: map,
    onSelect: select,
    onReady: function (api) {
      state.mapApi = api;
      renderSelection();
      if (state.near) api.recenter(state.near.lat, state.near.lng);
      if (state.selectedId || initialQuery.has('spot')) select(state.selectedId || initialQuery.get('spot'));
    },
  });
})();
