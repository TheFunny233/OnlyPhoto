// Studio: pick file, consent, upload.
(function () {
  const input = document.getElementById('file-input');
  if (!input) return;
  const consentPanel = document.getElementById('consent-panel');
  const consentName = document.getElementById('consent-name');
  const consentCheckbox = document.getElementById('consent-checkbox');
  const confirmButton = document.getElementById('confirm-upload');
  const cancelButton = document.getElementById('cancel-upload');
  const pickButton = document.getElementById('pick-file');
  const dropZone = document.getElementById('drop-zone');
  const errorEl = document.getElementById('upload-error');
  let pending = null;

  function setError(message) {
    if (message) window.PM.showError(errorEl, message);
    else window.PM.clearError(errorEl);
  }

  function resetChoice() {
    pending = null;
    delete dropZone.dataset.pendingFile;
    pickButton.textContent = '选择图片';
    input.value = '';
    consentCheckbox.checked = false;
    confirmButton.disabled = true;
    consentPanel.classList.add('hidden');
  }

  function choose(file) {
    setError(null);
    if (!file || input.disabled) return;
    resetChoice();
    if (file.size > 15 * 1024 * 1024) {
      setError('文件超过 15MB 限制');
      return;
    }
    pending = file;
    dropZone.dataset.pendingFile = 'true';
    pickButton.textContent = '换一张';
    consentName.textContent = file.name;
    window.PM.togglePanel(consentPanel, true);
    document.getElementById('consent-heading').focus({ preventScroll: true });
    consentPanel.scrollIntoView({ behavior: window.PM.prefersReducedMotion() ? 'instant' : 'smooth', block: 'nearest' });
  }

  pickButton.addEventListener('click', function () {
    input.click();
  });
  input.addEventListener('change', function () {
    choose(input.files && input.files[0]);
  });

  dropZone.addEventListener('dragover', function (event) {
    event.preventDefault();
    if (!input.disabled) dropZone.dataset.dragover = '1';
  });
  dropZone.addEventListener('dragleave', function (event) {
    if (!dropZone.contains(event.relatedTarget)) delete dropZone.dataset.dragover;
  });
  dropZone.addEventListener('drop', function (event) {
    event.preventDefault();
    delete dropZone.dataset.dragover;
    const file = event.dataTransfer.files && event.dataTransfer.files[0];
    choose(file);
  });

  consentCheckbox.addEventListener('change', function () {
    confirmButton.disabled = !consentCheckbox.checked;
  });
  cancelButton.addEventListener('click', function () {
    setError(null);
    resetChoice();
    pickButton.focus();
  });

  function setUploading(uploading) {
    confirmButton.setAttribute('aria-busy', String(uploading));
    input.disabled = uploading;
    pickButton.disabled = uploading;
    cancelButton.disabled = uploading;
    consentCheckbox.disabled = uploading;
    confirmButton.disabled = !consentCheckbox.checked;
    if (uploading) confirmButton.setAttribute('aria-disabled', 'true');
    else confirmButton.removeAttribute('aria-disabled');
    confirmButton.textContent = uploading ? '正在上传…' : '上传并继续';
  }

  confirmButton.addEventListener('click', async function () {
    if (!pending || !consentCheckbox.checked || input.disabled) return;
    setError(null);
    setUploading(true);
    try {
      const form = new FormData();
      form.append('file', pending);
      const data = await window.PM.apiFetch('/api/photos', { method: 'POST', body: form });
      window.location.href = '/studio/' + data.photo.id;
    } catch (err) {
      setUploading(false);
      setError(err.message);
      if (document.activeElement === document.body) {
        confirmButton.focus({ preventScroll: true });
      }
    }
  });
})();
