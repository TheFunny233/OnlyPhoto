// Collections: create/delete on the list page; add/remove spots on the detail page.
(function () {
  if (!window.PM) return;
  const errorEl = document.getElementById('collection-error');

  function setError(message) {
    if (!errorEl) return;
    errorEl.textContent = message || '';
    errorEl.classList.toggle('hidden', !message);
  }

  // ----- list page -----
  const form = document.getElementById('collection-form');
  if (form) {
    form.addEventListener('submit', async function (event) {
      event.preventDefault();
      const input = document.getElementById('collection-name');
      const name = input.value.trim();
      if (!name) return;
      setError(null);
      const submit = form.querySelector('button[type="submit"]');
      submit.disabled = true;
      try {
        await window.PM.postJson('/api/collections', { name: name });
        window.location.reload();
      } catch (err) {
        setError(err.message);
        submit.disabled = false;
      }
    });
  }

  document.querySelectorAll('[data-delete-collection]').forEach(function (button) {
    button.addEventListener('click', async function () {
      if (!window.confirm('删除这个收藏夹？（不会取消机位本身的收藏）')) return;
      try {
        await window.PM.del('/api/collections/' + button.getAttribute('data-delete-collection'));
        const card = button.closest('[data-collection-id]');
        if (card) card.remove();
        const grid = document.getElementById('collection-grid');
        if (grid && !grid.querySelector('[data-collection-id]')) document.getElementById('collection-empty').hidden = false;
      } catch (err) {
        setError(err.message);
      }
    });
  });

  // ----- detail page -----
  const collectionId = window.PM_COLLECTION_ID;
  if (!collectionId) return;

  const toggle = document.getElementById('toggle-picker');
  const picker = document.getElementById('favorites-picker');
  if (toggle && picker) {
    toggle.addEventListener('click', function () {
      window.PM.togglePanel(picker);
      const expanded = !picker.classList.contains('hidden');
      toggle.setAttribute('aria-expanded', String(expanded));
      if (expanded) document.getElementById('favorites-picker-label').focus({ preventScroll: true });
    });
  }

  document.querySelectorAll('[data-add-spot]').forEach(function (button) {
    button.addEventListener('click', async function () {
      button.disabled = true;
      try {
        await window.PM.postJson('/api/collections/' + collectionId + '/spots', {
          spotId: button.getAttribute('data-add-spot'),
        });
        window.location.reload();
      } catch (err) {
        setError(err.message);
        button.disabled = false;
      }
    });
  });

  document.querySelectorAll('[data-remove-spot]').forEach(function (button) {
    button.addEventListener('click', async function () {
      button.disabled = true;
      try {
        const spotId = button.dataset.removeSpot;
        await window.PM.del('/api/collections/' + collectionId + '/spots/' + spotId);
        button.closest('[data-collection-spot]').remove();
        const remaining = document.querySelectorAll('[data-collection-spot]').length;
        document.getElementById('collection-count').textContent = String(remaining);
        document.getElementById('collection-spots-empty').hidden = remaining !== 0;
        const option = picker.querySelector('[data-add-spot="' + CSS.escape(spotId) + '"]');
        if (option) {
          option.hidden = false;
          document.getElementById('favorites-picker-empty').hidden = true;
        }
      } catch (err) {
        setError(err.message);
        button.disabled = false;
      }
    });
  });
})();
