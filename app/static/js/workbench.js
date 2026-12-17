// Workbench: tabs, analysis, edit preview/export.
(function () {
  const photo = window.PM_PHOTO;
  const workspace = document.querySelector('.workbench-grid');
  if (!photo || !workspace || !window.PM || !window.PM.edit) return;

  let resizeFrame = 0;
  function sizeWorkspace() {
    resizeFrame = 0;
    const top = Math.max(80, workspace.getBoundingClientRect().top);
    workspace.style.setProperty('--workspace-height', Math.max(240, window.innerHeight - top - 16) + 'px');
  }
  function scheduleWorkspaceSize() {
    if (!resizeFrame) resizeFrame = requestAnimationFrame(sizeWorkspace);
  }
  window.addEventListener('scroll', scheduleWorkspaceSize, { passive: true });
  window.addEventListener('resize', scheduleWorkspaceSize);
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(scheduleWorkspaceSize).observe(workspace);
  sizeWorkspace();

  const edit = window.PM.edit;
  const errorEl = document.getElementById('wb-error');
  let recipe = edit.normalizeRecipe(window.PM_RECIPE || {});
  let savedRecipe = JSON.parse(JSON.stringify(recipe));
  let editMode = false;

  function setError(message) {
    if (message) window.PM.showError(errorEl, message);
    else window.PM.clearError(errorEl);
  }

  // ---- tabs ----
  const tabs = Array.from(document.querySelectorAll('.tab-button'));
  function activateTab(key) {
    tabs.forEach(function (button) {
      const active = button.dataset.tab === key;
      button.setAttribute('aria-selected', String(active));
      button.tabIndex = active ? 0 : -1;
    });
    window.PM.syncPill(tabs[0]);
    document.querySelectorAll('[data-tab-panel]').forEach(function (panel) {
      const selected = panel.dataset.tabPanel === key;
      panel.classList.toggle('flex', selected);
      window.PM.togglePanel(panel, selected);
    });
  }

  tabs.forEach(function (button, index) {
    button.addEventListener('click', function () {
      activateTab(button.dataset.tab);
    });
    button.addEventListener('keydown', function (event) {
      const next = {
        ArrowRight: (index + 1) % tabs.length,
        ArrowLeft: (index + tabs.length - 1) % tabs.length,
        Home: 0,
        End: tabs.length - 1,
      }[event.key];
      if (next === undefined) return;
      event.preventDefault();
      activateTab(tabs[next].dataset.tab);
      tabs[next].focus();
    });
  });

  function focusAndScroll(target) {
    target.focus({ preventScroll: true });
    target.scrollIntoView({ behavior: window.PM.prefersReducedMotion() ? 'instant' : 'smooth', block: 'center' });
  }

  function highlightFinding(id) {
    document.querySelectorAll('[data-finding]').forEach(function (row) {
      row.dataset.selected = String(row.dataset.finding === id);
    });
  }

  document.querySelectorAll('[data-focus-region]').forEach(function (button) {
    button.addEventListener('click', function () {
      const id = button.getAttribute('data-focus-region');
      const box = document.querySelector('[data-region="' + CSS.escape(id) + '"]');
      if (!box) return;
      if (editMode) toggleButton.click();
      showRegionDetail(box, findingById(id));
      focusAndScroll(box);
    });
  });

  // ---- annotation detail: click a highlighted box to read that comment below the photo ----
  // Deliberately NOT a floating overlay: an overlay covered the photo and the very region
  // being discussed. The card sits directly under the image instead.
  const regionDetail = document.getElementById('region-detail');
  const regionHint = document.getElementById('region-hint');
  const PRIORITY_DOT = { high: '#d70015', medium: '#946200', low: '#6e6e73' };
  const PRIORITY_TEXT = { high: '优先级高', medium: '优先级中', low: '优先级低' };
  const CATEGORY_TEXT = {
    composition: '构图',
    light: '光线',
    color: '色彩',
    subject: '主体',
    background: '背景',
    other: '其他',
  };

  function hideRegionDetail() {
    if (!regionDetail) return;
    regionDetail.classList.add('hidden');
    if (regionHint) regionHint.classList.remove('hidden');
    highlightFinding(null);
    document.querySelectorAll('.region-box').forEach(function (box) {
      box.classList.remove('region-box-active');
      box.setAttribute('aria-pressed', 'false');
    });
  }

  function findingById(id) {
    return (window.PM_FINDINGS || []).find(function (item) {
      return item.id === id;
    });
  }

  function showRegionDetail(box, finding) {
    if (!regionDetail || !finding) return;
    const priority = finding.priority || 'medium';
    regionDetail.innerHTML =
      '<div class="flex items-start justify-between gap-3">' +
      '<div class="flex flex-wrap items-center gap-2">' +
      '<span class="inline-flex items-center rounded-full border border-line bg-page px-2 py-0.5 text-xs text-body">' +
      window.PM.escapeHtml(CATEGORY_TEXT[finding.category] || '其他') +
      '</span>' +
      '<span class="inline-flex items-center gap-1.5 text-xs text-body">' +
      '<span class="h-1.5 w-1.5 rounded-full" style="background:' +
      (PRIORITY_DOT[priority] || PRIORITY_DOT.medium) +
      '"></span>' +
      window.PM.escapeHtml(PRIORITY_TEXT[priority] || PRIORITY_TEXT.medium) +
      '</span>' +
      (finding.requiresReshoot ? '<span class="text-xs text-muted">· 需要重拍</span>' : '') +
      '</div>' +
      '<button type="button" id="region-detail-close" class="shrink-0 rounded-full px-2 text-lg leading-none text-muted hover:bg-page hover:text-ink" aria-label="关闭点评">×</button>' +
      '</div>' +
      '<h4 class="mt-2 text-base font-semibold tracking-tight text-ink">' +
      window.PM.escapeHtml(finding.title) +
      '</h4>' +
      (finding.observation
        ? '<p class="mt-1 text-sm text-body">' + window.PM.escapeHtml(finding.observation) + '</p>'
        : '') +
      (finding.action
        ? '<div class="mt-3 border-l-2 border-accent pl-3"><p class="text-sm text-ink">' +
          window.PM.escapeHtml(finding.action) +
          '</p></div>'
        : '') +
      '<button type="button" id="region-detail-more" class="mt-3 text-xs text-accent hover:underline">查看完整点评 →</button>';
    regionDetail.classList.remove('hidden');
    window.PM.animatePanelEnter(regionDetail);
    highlightFinding(finding.id);
    if (regionHint) regionHint.classList.add('hidden');

    document.querySelectorAll('.region-box').forEach(function (item) {
      const active = item === box;
      item.classList.toggle('region-box-active', active);
      item.setAttribute('aria-pressed', String(active));
    });

    const close = regionDetail.querySelector('#region-detail-close');
    if (close) close.addEventListener('click', function () {
      hideRegionDetail();
      box.focus();
    });
    const more = regionDetail.querySelector('#region-detail-more');
    if (more)
      more.addEventListener('click', function () {
        focusFinding(finding.id);
      });
  }

  function focusFinding(id) {
    const row = document.querySelector('[data-finding="' + CSS.escape(id) + '"]');
    if (!row) return;
    const panel = row.closest('[data-tab-panel]');
    if (panel) {
      // Switch tabs directly: a synthetic .click() would bubble to the document-level
      // "click outside" handler and immediately close the annotation popover.
      activateTab(panel.getAttribute('data-tab-panel'));
    }
    highlightFinding(id);
    focusAndScroll(row);
  }
  window.PM_focusFinding = focusFinding;

  document.querySelectorAll('.region-box').forEach(function (box) {
    box.addEventListener('click', function () {
      const id = box.getAttribute('data-region');
      const finding = findingById(id);
      if (finding) showRegionDetail(box, finding);
    });
  });

  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape') hideRegionDetail();
  });

  // ---- analysis ----
  const goals = [];
  document.querySelectorAll('[data-goal]').forEach(function (button) {
    button.addEventListener('click', function () {
      const value = button.getAttribute('data-goal');
      const index = goals.indexOf(value);
      if (index >= 0) goals.splice(index, 1);
      else goals.push(value);
      const active = goals.indexOf(value) >= 0;
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  });

  async function runAnalysis(force) {
    const sceneEl = document.getElementById('scene-select');
    const scene = sceneEl ? sceneEl.value : 'auto';
    setError(null);
    const button = force ? document.getElementById('reanalyze') : document.getElementById('start-analysis');
    const label = button && button.textContent;
    if (button && button.getAttribute('aria-busy') === 'true') return;
    if (button) {
      button.setAttribute('aria-disabled', 'true');
      button.setAttribute('aria-busy', 'true');
      button.textContent = force ? '重新分析中…' : '正在分析…';
    }
    try {
      const result = await window.PM.postJson('/api/photos/' + photo.id + '/analysis', {
        scene: scene,
        goals: goals,
        force: !!force,
      });
      if (result.status === 'succeeded' || result.status === 'processing') {
        window.scrollTo({ top: 0, behavior: 'instant' });
        window.location.reload();
        return;
      }
      setError((result.error && result.error.message) || '分析失败');
    } catch (err) {
      setError(err.message);
    }
    if (button) {
      button.removeAttribute('aria-disabled');
      button.removeAttribute('aria-busy');
      button.textContent = label;
    }
  }
  const startButton = document.getElementById('start-analysis');
  if (startButton) startButton.addEventListener('click', function () { runAnalysis(false); });
  const reanalyze = document.getElementById('reanalyze');
  if (reanalyze) reanalyze.addEventListener('click', function () { runAnalysis(true); });

  // ---- editing ----
  const viewPanel = document.getElementById('view-panel');
  const editPanel = document.getElementById('edit-panel');
  const viewer = editPanel.closest('.wb-viewer');
  const sourceRatio = Number(viewer.style.getPropertyValue('--image-width-ratio'));
  const editControls = document.getElementById('edit-controls');
  const inspector = document.getElementById('workbench-inspector');
  const analysisControls = document.getElementById('analysis-controls');
  const canvas = document.getElementById('edit-canvas');
  const originalImage = document.getElementById('original-image');
  const compareButton = document.getElementById('toggle-compare');
  const toggleButton = document.getElementById('toggle-edit');
  const toggleLabel = document.getElementById('toggle-edit-label');
  const saveStatus = document.getElementById('unsaved-hint');
  const exportStatus = document.getElementById('export-status');
  let showOriginal = false;
  let saving = false;
  let exporting = false;

  function updateStatus(element, message, state) {
    element.dataset.state = state;
    element.textContent = message;
  }

  function updateSaveStatus() {
    if (saving) return;
    const changed = JSON.stringify(recipe) !== JSON.stringify(savedRecipe);
    if (changed) updateStatus(saveStatus, '有未保存的调整', 'dirty');
    else if (saveStatus.dataset.state === 'dirty') updateStatus(saveStatus, '', '');
  }

  function syncSliders() {
    const crop = recipe.crop;
    const frameRatio = crop ? Math.min(sourceRatio, sourceRatio * crop.width / crop.height) : sourceRatio;
    viewer.style.setProperty('--edit-frame-ratio', frameRatio);
    document.querySelectorAll('[data-slider]').forEach(function (input) {
      const key = input.getAttribute('data-slider');
      const value = recipe[key];
      input.value = value;
      const label = document.querySelector('[data-value="' + key + '"]');
      if (label) label.textContent = (value > 0 ? '+' : '') + value + (key === 'exposureEv' ? ' EV' : '');
    });
    const sliders = document.getElementById('crop-sliders');
    if (sliders && recipe.crop) {
      sliders.classList.remove('hidden');
      sliders.querySelectorAll('[data-crop]').forEach(function (input) {
        const key = input.getAttribute('data-crop');
        const percent = Math.round(recipe.crop[key] * 100);
        input.value = percent;
        const label = document.querySelector('[data-crop-value="' + key + '"]');
        if (label) label.textContent = percent + '%';
      });
    } else if (sliders) {
      sliders.classList.add('hidden');
    }
    window.PM.syncAllRanges(editControls);
    updateSaveStatus();
  }

  let previewFrame = 0;
  let previewDirty = false;
  function redraw() {
    previewDirty = true;
    if (previewFrame) return;
    previewFrame = requestAnimationFrame(async function () {
      previewDirty = false;
      try {
        if (editMode) await edit.renderToCanvas(canvas, photo.mediaUrl, recipe, 1440);
      } catch (err) {
        setError(err.message);
      } finally {
        previewFrame = 0;
        if (previewDirty) redraw();
      }
    });
  }

  document.querySelectorAll('[data-slider]').forEach(function (input) {
    input.addEventListener('input', function () {
      recipe[input.getAttribute('data-slider')] = Number(input.value);
      syncSliders();
      redraw();
    });
  });

  document.querySelectorAll('[data-crop]').forEach(function (input) {
    input.addEventListener('input', function () {
      if (!recipe.crop) recipe.crop = { x: 0, y: 0, width: 1, height: 1 };
      const key = input.getAttribute('data-crop');
      const percent = Number(input.value) / 100;
      recipe.crop[key] = percent;
      recipe.crop = edit.normalizeCrop(recipe.crop) || recipe.crop;
      syncSliders();
      redraw();
    });
  });

  const cropNone = document.getElementById('crop-none');
  if (cropNone) cropNone.addEventListener('click', function () { recipe.crop = null; syncSliders(); redraw(); });
  const cropSuggest = document.getElementById('crop-suggest');
  if (cropSuggest)
    cropSuggest.addEventListener('click', function () {
      recipe.crop = edit.normalizeCrop(window.PM_RECOMMENDED_CROP);
      syncSliders();
      redraw();
    });

  const applyRecommended = document.getElementById('apply-recommended');
  if (applyRecommended)
    applyRecommended.addEventListener('click', function () {
      if (!window.PM_RECOMMENDED_RECIPE) return;
      recipe = edit.normalizeRecipe(window.PM_RECOMMENDED_RECIPE);
      syncSliders();
      redraw();
    });

  // ---- score radar chart (pure SVG, no dependency) ----
  function drawRadar() {
    const svg = document.getElementById('score-radar');
    const score = window.PM_SCORE;
    if (!svg) return;
    const dims = score && Array.isArray(score.dimensions) ? score.dimensions : [];
    if (dims.length < 3) {
      svg.style.display = 'none';
      return;
    }
    const size = 220;
    const cx = size / 2;
    const cy = size / 2;
    const radius = 78;
    const angle = function (i) {
      return -Math.PI / 2 + (2 * Math.PI * i) / dims.length;
    };
    const point = function (i, r) {
      return [cx + Math.cos(angle(i)) * r, cy + Math.sin(angle(i)) * r];
    };
    const desc = dims
      .map(function (d) {
        return d.label + ' ' + d.score + ' 分';
      })
      .join('，');
    const parts = [
      '<title>分维度评分雷达图</title>',
      '<desc>' + window.PM.escapeHtml('五个维度的参考评分：' + desc) + '</desc>',
    ];
    [0.25, 0.5, 0.75, 1].forEach(function (level) {
      const pts = dims
        .map(function (_, i) {
          const p = point(i, radius * level);
          return p[0].toFixed(1) + ',' + p[1].toFixed(1);
        })
        .join(' ');
      parts.push('<polygon points="' + pts + '" fill="none" stroke="#d2d2d7" stroke-width="1"/>');
    });
    dims.forEach(function (_, i) {
      const p = point(i, radius);
      parts.push(
        '<line x1="' + cx + '" y1="' + cy + '" x2="' + p[0].toFixed(1) + '" y2="' + p[1].toFixed(1) + '" stroke="#d2d2d7" stroke-width="1"/>',
      );
    });
    const ratio = function (value) {
      return Math.max(0, Math.min(100, Number(value) || 0)) / 100;
    };
    const dataPoints = dims
      .map(function (d, i) {
        const p = point(i, radius * ratio(d.score));
        return p[0].toFixed(1) + ',' + p[1].toFixed(1);
      })
      .join(' ');
    parts.push('<polygon points="' + dataPoints + '" fill="rgba(0,113,227,0.16)" stroke="#0071e3" stroke-width="2"/>');
    dims.forEach(function (d, i) {
      const p = point(i, radius * ratio(d.score));
      parts.push('<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="3" fill="#0071e3"/>');
    });
    dims.forEach(function (d, i) {
      const p = point(i, radius + 16);
      parts.push(
        '<text x="' + p[0].toFixed(1) + '" y="' + p[1].toFixed(1) + '" text-anchor="middle" dominant-baseline="middle" font-size="11" fill="#515154">' +
          window.PM.escapeHtml(d.label) +
          '</text>',
      );
    });
    svg.innerHTML = parts.join('');
  }
  drawRadar();

  // ---- practice suggestion: turn the weakest dimension into concrete next steps ----
  (function renderPractice() {
    const card = document.getElementById('practice-card');
    const body = document.getElementById('practice-body');
    const score = window.PM_SCORE;
    if (!card || !body || !score || !Array.isArray(score.dimensions) || score.dimensions.length === 0) return;

    const weakest = score.dimensions.slice().sort(function (a, b) {
      return a.score - b.score;
    })[0];
    const findings = (window.PM_FINDINGS || []).filter(function (finding) {
      return finding.category === weakest.key;
    });

    const steps = [];
    findings.slice(0, 2).forEach(function (finding) {
      if (finding.action) steps.push(finding.action);
    });
    if (steps.length === 0) {
      // Fall back to the dimension's own reasoning (still AI-authored, not invented here).
      steps.push(
        weakest.reason
          ? '针对「' + weakest.label + '」的评分依据：' + weakest.reason
          : '针对「' + weakest.label + '」做一次专门练习。',
      );
    }

    const balanced = score.dimensions.every(function (dim) {
      return dim.score >= 80;
    });

    body.innerHTML =
      '<p>最低分维度：<span class="font-medium text-ink">' +
      window.PM.escapeHtml(weakest.label) +
      '（' +
      weakest.score +
      ' 分）</span></p>' +
      '<ul class="mt-2 flex list-disc flex-col gap-1 pl-5">' +
      steps.map(function (step) {
        return '<li>' + window.PM.escapeHtml(step) + '</li>';
      }).join('') +
      '</ul>' +
      (balanced
        ? '<p class="mt-2 text-xs text-muted">各维度都在 80 分以上，可以尝试更有挑战的题材或构图。</p>'
        : '');
    card.classList.remove('hidden');
  })();

  // ---- before/after comparison (from ?compare=<photoId>) ----
  (function () {
    const box = document.querySelector('[data-testid="score-comparison"]');
    const deltaEl = document.getElementById('score-delta');
    if (!box || !deltaEl) return;
    const before = Number(box.getAttribute('data-before'));
    const after = Number(box.getAttribute('data-after'));
    if (!Number.isFinite(before) || !Number.isFinite(after)) return;
    const diff = after - before;
    if (diff > 0) {
      deltaEl.textContent = '（提升 +' + diff + ' 分）';
      deltaEl.className = 'font-semibold text-success';
    } else if (diff < 0) {
      deltaEl.textContent = '（下降 ' + diff + ' 分）';
      deltaEl.className = 'font-semibold text-danger';
    } else {
      deltaEl.textContent = '（分数持平）';
      deltaEl.className = 'font-semibold text-muted';
    }
  })();

  // ---- score preference: re-weight the overall score to match the user's priorities ----
  const PREFERENCE_WEIGHTS = {
    balanced: { composition: 0.25, light: 0.25, color: 0.15, subject: 0.2, background: 0.15 },
    composition: { composition: 0.4, light: 0.2, color: 0.1, subject: 0.2, background: 0.1 },
    light: { composition: 0.2, light: 0.4, color: 0.1, subject: 0.2, background: 0.1 },
    color: { composition: 0.2, light: 0.2, color: 0.4, subject: 0.1, background: 0.1 },
    subject: { composition: 0.2, light: 0.15, color: 0.1, subject: 0.45, background: 0.1 },
  };
  const PREFERENCE_KEY = 'pm-score-preference';
  let activePreference = 'balanced';
  // Account preference wins (syncs across devices); localStorage is the offline fallback.
  if (window.PM_PREFERENCE && PREFERENCE_WEIGHTS[window.PM_PREFERENCE]) {
    activePreference = window.PM_PREFERENCE;
  } else {
    try {
      const saved = window.localStorage.getItem(PREFERENCE_KEY);
      if (saved && PREFERENCE_WEIGHTS[saved]) activePreference = saved;
    } catch (err) {
      /* storage unavailable */
    }
  }

  function recomputeOverall() {
    const score = window.PM_SCORE;
    if (!score || !Array.isArray(score.dimensions) || score.dimensions.length === 0) return;
    const weights = PREFERENCE_WEIGHTS[activePreference] || PREFERENCE_WEIGHTS.balanced;
    let weighted = 0;
    let total = 0;
    score.dimensions.forEach(function (dim) {
      const weight = weights[dim.key] === undefined ? dim.weight : weights[dim.key];
      weighted += Number(dim.score) * weight;
      total += weight;
    });
    const overall = document.querySelector('[data-testid="score-overall"]');
    if (overall && total > 0) overall.textContent = String(Math.round(weighted / total));
    document.querySelectorAll('[data-dimension-weight]').forEach(function (node) {
      const key = node.closest('[data-dimension]') ? node.closest('[data-dimension]').getAttribute('data-dimension') : null;
      const dimScore = Number(node.getAttribute('data-score'));
      const weight = weights[key] === undefined ? Number(node.getAttribute('data-default-weight')) : weights[key];
      node.textContent = '× ' + weight + ' = ' + (dimScore * weight).toFixed(1);
    });
  }

  function applyPreference(key) {
    if (!PREFERENCE_WEIGHTS[key]) key = 'balanced';
    activePreference = key;
    try {
      window.localStorage.setItem(PREFERENCE_KEY, key);
    } catch (err) {
      /* ignore */
    }
    // Persist to the account so the choice follows the user across devices.
    window.PM.putJson('/api/me/preferences', { scorePreference: key }).catch(function () {});
    document.querySelectorAll('[data-preference]').forEach(function (button) {
      const active = button.getAttribute('data-preference') === key;
      button.setAttribute('aria-pressed', String(active));
    });
    recomputeOverall();
  }

  document.querySelectorAll('[data-preference]').forEach(function (button) {
    button.addEventListener('click', function () {
      applyPreference(button.getAttribute('data-preference'));
    });
  });
  applyPreference(activePreference);

  // ---- score history + trend ----
  async function loadHistory() {
    const wrap = document.getElementById('score-history');
    if (!wrap) return;
    let items = [];
    try {
      const data = await window.PM.apiFetch('/api/photos/' + photo.id + '/history');
      items = (data.history || []).filter(function (item) {
        return item.status === 'succeeded';
      });
    } catch (err) {
      return;
    }
    if (items.length < 2) return;
    wrap.classList.remove('hidden');

    // trend line (oldest -> newest, only points that actually have a score)
    const withScore = items
      .slice()
      .reverse()
      .filter(function (item) {
        return typeof item.overall === 'number';
      });
    const trend = document.getElementById('score-history-trend');
    if (trend && withScore.length >= 2) {
      const W = 560;
      const H = 120;
      const pad = 16;
      const step = withScore.length > 1 ? (W - pad * 2) / (withScore.length - 1) : 0;
      const yFor = function (value) {
        return pad + (H - pad * 2) * (1 - Math.max(0, Math.min(100, value)) / 100);
      };
      const points = withScore
        .map(function (item, index) {
          return (pad + index * step).toFixed(1) + ',' + yFor(item.overall).toFixed(1);
        })
        .join(' ');
      const circles = withScore
        .map(function (item, index) {
          return (
            '<circle cx="' + (pad + index * step).toFixed(1) + '" cy="' + yFor(item.overall).toFixed(1) + '" r="4" fill="#0071e3"/>' +
            '<text x="' + (pad + index * step).toFixed(1) + '" y="' + (yFor(item.overall) - 10).toFixed(1) + '" text-anchor="middle" font-size="11" fill="#515154">' + item.overall + '</text>'
          );
        })
        .join('');
      trend.innerHTML =
        '<svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="分数趋势" class="max-w-full">' +
        '<line x1="' + pad + '" y1="' + yFor(0) + '" x2="' + (W - pad) + '" y2="' + yFor(0) + '" stroke="#d2d2d7"/>' +
        '<line x1="' + pad + '" y1="' + yFor(100) + '" x2="' + (W - pad) + '" y2="' + yFor(100) + '" stroke="#d2d2d7"/>' +
        '<polyline points="' + points + '" fill="none" stroke="#0071e3" stroke-width="2"/>' +
        circles +
        '</svg>';
    }

    const list = document.getElementById('score-history-list');
    if (list) {
      list.innerHTML = items
        .slice(0, 10)
        .map(function (item) {
          const scoreText = typeof item.overall === 'number' ? item.overall + ' 分' : '未评分';
          const modeText = item.mode === 'live' ? '真实' : '演示';
          return (
            '<li class="rounded-card border border-line bg-surface p-3 text-sm">' +
            '<div class="flex items-center justify-between gap-3">' +
            '<span class="text-ink">' + scoreText + '</span>' +
            '<span class="text-xs text-muted">' + window.PM.formatDate(item.createdAt) + ' · ' + modeText + '</span>' +
            '</div>' +
            (item.summary ? '<p class="mt-1 text-xs text-muted line-clamp-2">' + window.PM.escapeHtml(item.summary) + '</p>' : '') +
            '</li>'
          );
        })
        .join('');
    }
  }
  void loadHistory();

  // ---- export score card as PNG (canvas, no external dependency) ----
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function wrapText(ctx, text, maxWidth, maxLines) {
    const lines = [];
    let current = '';
    for (const char of String(text || '')) {
      const candidate = current + char;
      if (ctx.measureText(candidate).width > maxWidth && current) {
        lines.push(current);
        current = char;
        if (lines.length >= maxLines) break;
      } else {
        current = candidate;
      }
    }
    if (lines.length < maxLines && current) lines.push(current);
    if (lines.length === maxLines) {
      const last = lines[maxLines - 1];
      if (ctx.measureText(last + '…').width <= maxWidth) lines[maxLines - 1] = last + '…';
    }
    return lines;
  }

  function exportScoreCard() {
    const score = window.PM_SCORE;
    if (!score) return;
    const W = 900;
    const H = 960;
    const dpr = 2;
    const canvas = document.createElement('canvas');
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);

    const fontFamily = '-apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillStyle = '#f5f5f7';
    ctx.fillRect(0, 0, W, H);
    roundRect(ctx, 24, 24, W - 48, H - 48, 16);
    ctx.fillStyle = '#ffffff';
    ctx.fill();

    const left = 64;
    let y = 96;

    ctx.fillStyle = '#1d1d1f';
    ctx.font = '600 26px ' + fontFamily;
    ctx.fillText('OnlyPhoto · AI 参考评分', left, y);
    y += 30;
    ctx.fillStyle = '#6e6e73';
    ctx.font = '14px ' + fontFamily;
    ctx.fillText(score.scale || '0-100（主观参考分）', left, y);
    y += 48;

    // overall
    const exportOverall = (function () {
      const dims0 = Array.isArray(score.dimensions) ? score.dimensions : [];
      if (!dims0.length) return score.overall === undefined ? null : score.overall;
      const activeWeights = PREFERENCE_WEIGHTS[activePreference] || PREFERENCE_WEIGHTS.balanced;
      let weighted = 0;
      let total = 0;
      dims0.forEach(function (d) {
        const weight = activeWeights[d.key] === undefined ? Number(d.weight) : activeWeights[d.key];
        weighted += Number(d.score) * weight;
        total += weight;
      });
      return total > 0 ? Math.round(weighted / total) : (score.overall === undefined ? null : score.overall);
    })();
    ctx.fillStyle = '#1d1d1f';
    ctx.font = '700 64px ' + fontFamily;
    ctx.fillText(String(exportOverall === null || exportOverall === undefined ? '—' : exportOverall), left, y);
    const overallWidth = ctx.measureText(String(exportOverall ?? '—')).width;
    ctx.fillStyle = '#6e6e73';
    ctx.font = '18px ' + fontFamily;
    ctx.fillText('/ 100', left + overallWidth + 12, y);
    y += 26;

    if (score.summary) {
      ctx.fillStyle = '#515154';
      ctx.font = '15px ' + fontFamily;
      for (const line of wrapText(ctx, score.summary, W - left * 2, 2)) {
        ctx.fillText(line, left, y);
        y += 22;
      }
    }
    y += 12;

    // radar
    const dims = Array.isArray(score.dimensions) ? score.dimensions : [];
    if (dims.length >= 3) {
      const cx = left + 130;
      const cy = y + 130;
      const radius = 108;
      const angle = (i) => -Math.PI / 2 + (2 * Math.PI * i) / dims.length;
      const point = (i, r) => [cx + Math.cos(angle(i)) * r, cy + Math.sin(angle(i)) * r];
      ctx.strokeStyle = '#d2d2d7';
      ctx.lineWidth = 1;
      [0.25, 0.5, 0.75, 1].forEach((level) => {
        ctx.beginPath();
        dims.forEach((_, i) => {
          const p = point(i, radius * level);
          if (i === 0) ctx.moveTo(p[0], p[1]);
          else ctx.lineTo(p[0], p[1]);
        });
        ctx.closePath();
        ctx.stroke();
      });
      dims.forEach((_, i) => {
        const p = point(i, radius);
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(p[0], p[1]);
        ctx.stroke();
      });
      ctx.beginPath();
      dims.forEach((d, i) => {
        const p = point(i, radius * (Math.max(0, Math.min(100, Number(d.score) || 0)) / 100));
        if (i === 0) ctx.moveTo(p[0], p[1]);
        else ctx.lineTo(p[0], p[1]);
      });
      ctx.closePath();
      ctx.fillStyle = 'rgba(0,113,227,0.16)';
      ctx.fill();
      ctx.strokeStyle = '#0071e3';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#515154';
      ctx.font = '13px ' + fontFamily;
      dims.forEach((d, i) => {
        const p = point(i, radius + 18);
        ctx.textAlign = 'center';
        ctx.fillText(String(d.label), p[0], p[1] + 4);
        ctx.textAlign = 'left';
      });
      // dimension values to the right of the radar
      let dy = y + 24;
      const activeWeights = PREFERENCE_WEIGHTS[activePreference] || PREFERENCE_WEIGHTS.balanced;
      dims.forEach((d) => {
        const weight = activeWeights[d.key] === undefined ? Number(d.weight) : activeWeights[d.key];
        ctx.fillStyle = '#1d1d1f';
        ctx.font = '15px ' + fontFamily;
        ctx.fillText(d.label, left + 300, dy);
        ctx.textAlign = 'right';
        ctx.fillStyle = '#1d1d1f';
        ctx.font = '600 15px ' + fontFamily;
        ctx.fillText(String(d.score), W - left, dy);
        ctx.textAlign = 'left';
        ctx.fillStyle = '#0071e3';
        ctx.fillRect(left + 300, dy + 8, (W - left - 60 - 300) * (Math.max(0, Math.min(100, Number(d.score) || 0)) / 100), 6);
        ctx.fillStyle = '#f5f5f7';
        ctx.fillRect(left + 300 + (W - left - 60 - 300) * (Math.max(0, Math.min(100, Number(d.score) || 0)) / 100), dy + 8, (W - left - 60 - 300) * (1 - Math.max(0, Math.min(100, Number(d.score) || 0)) / 100), 6);
        ctx.fillStyle = '#6e6e73';
        ctx.font = '12px ' + fontFamily;
        ctx.fillText('× ' + weight + ' = ' + (Number(d.score) * weight).toFixed(1), left + 300, dy + 30);
        dy += 54;
      });
      y = Math.max(cy + radius + 40, dy + 10);
    }

    // pros / cons
    const drawList = (title, items, color, sign) => {
      ctx.fillStyle = color;
      ctx.font = '600 17px ' + fontFamily;
      ctx.fillText(title, left, y);
      y += 24;
      if (!items.length) {
        ctx.fillStyle = '#6e6e73';
        ctx.font = '14px ' + fontFamily;
        ctx.fillText('无', left, y);
        y += 26;
        return;
      }
      items.slice(0, 4).forEach((item) => {
        ctx.fillStyle = '#1d1d1f';
        ctx.font = '15px ' + fontFamily;
        ctx.fillText(item.label, left, y);
        ctx.textAlign = 'right';
        ctx.fillStyle = color;
        ctx.font = '600 15px ' + fontFamily;
        ctx.fillText((item.delta > 0 ? '+' : '') + item.delta, W - left, y);
        ctx.textAlign = 'left';
        y += 20;
        if (item.reason) {
          ctx.fillStyle = '#6e6e73';
          ctx.font = '13px ' + fontFamily;
          for (const line of wrapText(ctx, item.reason, W - left * 2, 2)) {
            ctx.fillText(line, left, y);
            y += 18;
          }
        }
        y += 10;
      });
    };

    drawList('加分项', score.pros || [], '#248a3d', '+');
    y += 8;
    drawList('扣分项', score.cons || [], '#d70015', '−');

    // disclaimer
    y = H - 84;
    ctx.fillStyle = '#6e6e73';
    ctx.font = '12px ' + fontFamily;
    const preferenceLabel =
      { balanced: '均衡', composition: '更看重构图', light: '更看重光线', color: '更看重色彩', subject: '更看重主体' }[activePreference] || '均衡';
    ctx.fillStyle = '#6e6e73';
    ctx.font = '12px ' + fontFamily;
    ctx.fillText('评分偏好：' + preferenceLabel, left, 60);
    const note =
      '评分为主观参考建议，不是专业认证或客观总分；分数会随所选目标与偏好变化，不同模型可能给出不同结果。';
    for (const line of wrapText(ctx, note, W - left * 2, 2)) {
      ctx.fillText(line, left, y);
      y += 18;
    }

    canvas.toBlob(function (blob) {
      if (blob) window.PM.edit.downloadBlob(blob, 'onlyphoto-score-' + (window.PM_PHOTO?.id || 'card').slice(0, 8) + '.png');
    }, 'image/png');
  }

  const exportScoreButton = document.getElementById('export-score-card');
  if (exportScoreButton) exportScoreButton.addEventListener('click', exportScoreCard);

  // ---- copy a plain-text summary of the score for quick sharing ----
  function buildScoreText() {
    const score = window.PM_SCORE;
    if (!score) return '';
    const weights = PREFERENCE_WEIGHTS[activePreference] || PREFERENCE_WEIGHTS.balanced;
    let weighted = 0;
    let total = 0;
    (score.dimensions || []).forEach(function (dim) {
      const weight = weights[dim.key] === undefined ? Number(dim.weight) : weights[dim.key];
      weighted += Number(dim.score) * weight;
      total += weight;
    });
    const overall = total > 0 ? Math.round(weighted / total) : (score.overall ?? '—');
    const preferenceLabel =
      { balanced: '均衡', composition: '更看重构图', light: '更看重光线', color: '更看重色彩', subject: '更看重主体' }[activePreference] || '均衡';
    const lines = [];
    lines.push('【OnlyPhoto · AI 参考评分】' + (window.PM_PHOTO && window.PM_PHOTO.originalName ? '' : ''));
    lines.push('总分 ' + overall + '/100（' + preferenceLabel + '，主观参考分，非专业认证）');
    if (score.dimensions && score.dimensions.length) {
      lines.push(score.dimensions.map(function (d) { return d.label + ' ' + d.score; }).join(' · '));
    }
    if ((score.pros || []).length) {
      lines.push('加分项：' + score.pros.slice(0, 3).map(function (p) { return p.label + ' +' + p.delta; }).join('；'));
    }
    if ((score.cons || []).length) {
      lines.push('扣分项：' + score.cons.slice(0, 3).map(function (c) { return c.label + ' ' + c.delta; }).join('；'));
    }
    if (window.location && window.location.href) lines.push('链接：' + window.location.href);
    return lines.join('\n');
  }

  const copyScoreButton = document.getElementById('copy-score-text');
  if (copyScoreButton)
    copyScoreButton.addEventListener('click', async function () {
      const text = buildScoreText();
      if (!text) return;
      const original = copyScoreButton.textContent;
      try {
        await navigator.clipboard.writeText(text);
        copyScoreButton.textContent = '已复制';
      } catch (err) {
        setError('复制失败，请手动选择文本');
      }
      setTimeout(function () {
        copyScoreButton.textContent = original;
      }, 2000);
    });

  // ---- dimension -> related advice jump ----
  document.querySelectorAll('[data-jump-category]').forEach(function (button) {
    button.addEventListener('click', function () {
      const category = button.getAttribute('data-jump-category');
      const findings = window.PM_FINDINGS || [];
      const target = findings.find(function (item) {
        return item.category === category;
      });
      if (!target) return;
      hideRegionDetail();
      focusFinding(target.id);
    });
  });

  const resetButton = document.getElementById('reset-recipe');
  if (resetButton)
    resetButton.addEventListener('click', function () {
      recipe = JSON.parse(JSON.stringify(edit.DEFAULT_RECIPE));
      syncSliders();
      redraw();
    });

  const saveButton = document.getElementById('save-recipe');
  if (saveButton)
    saveButton.addEventListener('click', async function () {
      if (saving) return;
      saving = true;
      saveButton.setAttribute('aria-disabled', 'true');
      saveButton.setAttribute('aria-busy', 'true');
      updateStatus(saveStatus, '正在保存…', 'pending');
      try {
        const submitted = edit.normalizeRecipe(recipe);
        await window.PM.putJson('/api/photos/' + photo.id + '/recipe', submitted);
        savedRecipe = submitted;
        saving = false;
        updateStatus(saveStatus, '方案已保存', 'success');
        updateSaveStatus();
      } catch (err) {
        updateStatus(saveStatus, err.message, 'error');
      } finally {
        saving = false;
        saveButton.removeAttribute('aria-disabled');
        saveButton.removeAttribute('aria-busy');
      }
    });

  async function renderExport(type, settings = edit.normalizeRecipe(recipe)) {
    const output = document.createElement('canvas');
    try {
      await edit.renderToCanvas(output, photo.mediaUrl, settings);
      return await edit.exportCanvas(output, type);
    } finally {
      output.width = 0;
      output.height = 0;
    }
  }

  const jpegButton = document.getElementById('export-jpeg');
  const webpButton = document.getElementById('export-webp');
  const reanalyzeEdited = document.getElementById('reanalyze-edited');
  const exportActions = [jpegButton, webpButton, reanalyzeEdited].filter(Boolean);
  let uploadedComparison;

  function setExporting(active) {
    exporting = active;
    exportActions.forEach(function (button) {
      if (active) button.setAttribute('aria-disabled', 'true');
      else button.removeAttribute('aria-disabled');
    });
  }

  async function doExport(type, label) {
    if (exporting) return;
    setExporting(true);
    updateStatus(exportStatus, '正在导出 ' + label + '…', 'pending');
    try {
      const blob = await renderExport(type);
      const ext = type === 'image/jpeg' ? 'jpg' : 'webp';
      edit.downloadBlob(blob, 'onlyphoto-' + photo.id.slice(0, 8) + '.' + ext);
      updateStatus(exportStatus, '已生成 ' + label + ' 下载', 'success');
    } catch (err) {
      updateStatus(exportStatus, '导出失败，请重试', 'error');
    } finally {
      setExporting(false);
    }
  }
  // ---- export the edited image, analyse it, and compare scores side by side ----
  if (reanalyzeEdited)
    reanalyzeEdited.addEventListener('click', async function () {
      if (exporting || !window.confirm('将保存一份修改后的照片并再次分析，继续吗？')) return;
      setExporting(true);
      try {
        const settings = edit.normalizeRecipe(recipe);
        const signature = JSON.stringify(settings);
        if (!uploadedComparison || uploadedComparison.signature !== signature) {
          updateStatus(exportStatus, '正在准备修改后的照片…', 'pending');
          const blob = await renderExport('image/jpeg', settings);
          const form = new FormData();
          form.append('file', new File([blob], 'edited-' + Date.now() + '.jpg', { type: 'image/jpeg' }));
          const response = await window.PM.apiFetch('/api/photos', { method: 'POST', body: form });
          uploadedComparison = { id: response.photo.id, signature };
        }
        const meta = window.PM_ANALYSIS_META || {};
        updateStatus(exportStatus, '正在分析修改后的照片…', 'pending');
        const result = await window.PM.postJson('/api/photos/' + uploadedComparison.id + '/analysis', {
          scene: meta.scene || 'auto',
          goals: meta.goals || [],
          force: false,
        });
        if (result.status !== 'succeeded' && result.status !== 'processing') {
          const message = (result.error && result.error.message) || '分析失败';
          updateStatus(exportStatus, '修改后的照片已保存。' + message, 'error');
          return;
        }
        window.location.href = '/studio/' + uploadedComparison.id + '?compare=' + photo.id;
      } catch (err) {
        updateStatus(exportStatus, err.message, 'error');
      } finally {
        setExporting(false);
      }
    });

  if (jpegButton) jpegButton.addEventListener('click', function () { doExport('image/jpeg', 'JPEG'); });
  if (webpButton) webpButton.addEventListener('click', function () { doExport('image/webp', 'WebP'); });

  if (compareButton)
    compareButton.addEventListener('click', function () {
      showOriginal = !showOriginal;
      compareButton.setAttribute('aria-pressed', String(showOriginal));
      compareButton.textContent = showOriginal ? '查看修改预览' : '对比原图';
      const label = document.getElementById('edit-mode-label');
      if (label) label.textContent = showOriginal ? '原图' : '修改预览';
      canvas.classList.toggle('hidden', showOriginal);
      originalImage.classList.toggle('hidden', !showOriginal);
    });

  if (toggleButton)
    toggleButton.addEventListener('click', function (event) {
      editMode = !editMode;
      if (editMode) hideRegionDetail();
      workspace.dataset.mode = editMode ? 'edit' : 'review';
      inspector.classList.toggle('lg-surface', editMode);
      sizeWorkspace();
      toggleButton.setAttribute('aria-expanded', String(editMode));
      window.PM.togglePanel(viewPanel, !editMode);
      window.PM.togglePanel(editPanel, editMode);
      window.PM.togglePanel(editControls, editMode);
      window.PM.togglePanel(analysisControls, !editMode);
      toggleLabel.textContent = editMode ? (window.PM_HAS_ANALYSIS ? '返回点评' : '返回分析') : '编辑预览';
      if (editMode) {
        inspector.scrollTop = 0;
        syncSliders();
        redraw();
      }
      if (event.detail === 0 && event.isTrusted) {
        const heading = editMode ? document.getElementById('edit-controls-heading') : analysisControls.querySelector('h2');
        if (heading) heading.focus({ preventScroll: true });
      }
    });

  const deleteButton = document.getElementById('delete-photo');
  if (deleteButton)
    deleteButton.addEventListener('click', async function () {
      if (!window.confirm('确定删除这张照片吗？相关分析记录也会一并删除。')) return;
      try {
        await window.PM.del('/api/photos/' + photo.id);
        window.location.href = '/studio';
      } catch (err) {
        setError(err.message);
      }
    });
})();
