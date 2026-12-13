document.addEventListener('DOMContentLoaded', function () {
  const tableBody = document.getElementById('staff-table-body');
  const table = document.getElementById('staff-datatable');
  const search = document.getElementById('staff-search');
  const status = document.getElementById('staff-status');
  const refreshButton = document.getElementById('staff-refresh');
  const createButton = document.getElementById('staff-create');
  const modal = document.getElementById('staff-member-modal');
  const form = document.getElementById('staff-member-form');
  const modalTitle = document.getElementById('staff-member-modal-title');
  const saveButton = document.getElementById('staff-save');
  const formError = document.getElementById('staff-form-error');
  const imageSelect = document.getElementById('staff-image');
  const assetsStatus = document.getElementById('staff-assets-status');
  const assetsRefreshButton = document.getElementById('staff-assets-refresh');
  const imagePreview = document.getElementById('staff-image-preview');
  const imagePreviewImage = document.getElementById('staff-image-preview-image');
  const imagePreviewName = document.getElementById('staff-image-preview-name');

  if (!tableBody || !table || !search || !status || !refreshButton || !createButton || !modal || !form ||
      !modalTitle || !saveButton || !formError || !imageSelect || !assetsStatus || !assetsRefreshButton ||
      !imagePreview || !imagePreviewImage || !imagePreviewName) {
    return;
  }

  const fields = ['name', 'role', 'description', 'email', 'linkedin', 'whatsapp', 'sort_order', 'status'];
  let members = [];
  let imageAssets = [];
  let loading = false;
  let saving = false;
  let assetsLoaded = false;
  let assetsPromise = null;

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function setStatus(message, isError) {
    status.textContent = message;
    status.className = `small mt-2 ${isError ? 'text-danger' : 'text-muted'}`;
  }

  function destroyTable() {
    if (window.jQuery && $.fn.DataTable && $.fn.dataTable.isDataTable(table)) $(table).DataTable().destroy();
  }

  function initTable() {
    if (!window.jQuery || !$.fn.DataTable) return;
    $(table).DataTable({
      pageLength: 10,
      lengthMenu: [[10, 25, 50, 100], [10, 25, 50, 100]],
      ordering: true,
      searching: false,
      info: true,
      paging: true,
      language: {
        emptyTable: 'No hay integrantes registrados.',
        lengthMenu: 'Mostrar _MENU_ entradas',
        zeroRecords: 'No se encontraron resultados',
        info: 'Mostrando _START_ a _END_ de _TOTAL_ integrantes',
        infoEmpty: 'No hay integrantes para mostrar',
        paginate: { previous: 'Anterior', next: 'Siguiente' }
      }
    });
  }

  function showModal() {
    if (window.jQuery && window.jQuery.fn.modal) {
      window.jQuery(modal).modal('show');
      return;
    }
    modal.classList.add('show');
    modal.style.display = 'block';
    modal.setAttribute('aria-modal', 'true');
    modal.removeAttribute('aria-hidden');
  }

  function closeModal() {
    if (window.jQuery && window.jQuery.fn.modal) {
      window.jQuery(modal).modal('hide');
      return;
    }
    modal.classList.remove('show');
    modal.style.display = 'none';
    modal.setAttribute('aria-hidden', 'true');
    modal.removeAttribute('aria-modal');
  }

  function openModal(member) {
    form.reset();
    form.elements.namedItem('id').value = member ? String(member.id || '') : '';
    fields.forEach((name) => {
      const field = form.elements.namedItem(name);
      if (!field) return;
      const defaultValue = name === 'sort_order' ? 0 : (name === 'status' ? 'activo' : '');
      const value = member && member[name] != null ? member[name] : defaultValue;
      field.value = String(value);
    });
    setImageValue(member ? member.image : '');
    updateImagePreview();
    formError.textContent = '';
    modalTitle.textContent = member ? 'Editar integrante' : 'Nuevo integrante';
    showModal();
  }

  function setImageValue(value) {
    const rawValue = value == null ? '' : String(value);
    const fileName = rawValue.startsWith('./images/')
      ? rawValue.slice(rawValue.lastIndexOf('/') + 1)
      : '';
    const matchingAsset = fileName && !rawValue.startsWith('./images/staff/')
      ? imageAssets.find((asset) => asset.name === fileName)
      : null;
    const selectedValue = matchingAsset ? matchingAsset.path : rawValue;
    const hasOption = Array.from(imageSelect.options).some((option) => option.value === selectedValue);
    if (selectedValue && !hasOption) {
      const option = document.createElement('option');
      option.value = selectedValue;
      option.textContent = `Imagen actual: ${selectedValue}`;
      option.dataset.currentAsset = 'true';
      imageSelect.appendChild(option);
    }
    imageSelect.value = selectedValue;
  }

  function setImageOptions(assets) {
    const selectedValue = imageSelect.value;
    imageSelect.replaceChildren();

    const emptyOption = document.createElement('option');
    emptyOption.value = '';
    emptyOption.textContent = 'Sin imagen';
    imageSelect.appendChild(emptyOption);

    assets.forEach((asset) => {
      if (!asset || typeof asset.path !== 'string' || typeof asset.name !== 'string') return;
      const option = document.createElement('option');
      option.value = asset.path;
      option.textContent = asset.name;
      imageSelect.appendChild(option);
    });

    setImageValue(selectedValue);
  }

  function updateImagePreview() {
    const selectedValue = imageSelect.value;
    const asset = imageAssets.find((item) => item.path === selectedValue);
    let previewUrl = asset && typeof asset.preview_url === 'string' ? asset.preview_url : '';

    if (!previewUrl && /^https?:\/\//i.test(selectedValue)) {
      previewUrl = selectedValue;
    }
    if (!previewUrl) {
      imagePreview.hidden = true;
      imagePreviewImage.removeAttribute('src');
      imagePreviewName.textContent = '';
      return;
    }

    imagePreview.hidden = false;
    imagePreviewImage.onerror = () => {
      imagePreview.hidden = true;
    };
    imagePreviewImage.src = previewUrl;
    imagePreviewName.textContent = asset ? asset.name : selectedValue;
  }

  function render(emptyMessage) {
    destroyTable();
    const term = search.value.trim().toLocaleLowerCase();
    const visibleMembers = members.filter((member) =>
      ['name', 'role', 'email', 'status'].some((key) =>
        String(member[key] == null ? '' : member[key]).toLocaleLowerCase().includes(term)
      )
    );

    if (visibleMembers.length === 0) {
      tableBody.innerHTML = `<tr><td class="text-center py-4" colspan="6">${escapeHtml(
        emptyMessage || (members.length ? 'No hay coincidencias con la búsqueda.' : 'No hay integrantes registrados.')
      )}</td></tr>`;
    } else {
      tableBody.innerHTML = visibleMembers.map((member) => `
        <tr>
          <td>${escapeHtml(member.name || '—')}</td>
          <td>${escapeHtml(member.role || '—')}</td>
          <td>${escapeHtml(member.email || '—')}</td>
          <td>${escapeHtml(member.sort_order == null ? '0' : member.sort_order)}</td>
          <td><span class="badge ${member.status === 'activo' ? 'badge-success' : 'badge-secondary'}">${member.status === 'activo' ? 'Activo' : 'Inactivo'}</span></td>
          <td class="text-nowrap">
            <button type="button" class="btn btn-sm btn-outline-primary mr-1" data-action="edit" data-id="${escapeHtml(member.id)}" aria-label="Editar ${escapeHtml(member.name)}">Editar</button>
            ${member.status === 'activo' ? `<button type="button" class="btn btn-sm btn-outline-danger" data-action="delete" data-id="${escapeHtml(member.id)}" aria-label="Marcar como inactivo a ${escapeHtml(member.name)}">Eliminar</button>` : ''}
          </td>
        </tr>
      `).join('');
      initTable();
    }

    setStatus(`${visibleMembers.length} de ${members.length} integrantes.`, false);
  }

  async function request(url, options) {
    const response = await fetch(url, Object.assign({
      cache: 'no-store',
      credentials: 'same-origin'
    }, options || {}));
    let result;
    try {
      result = await response.json();
    } catch (error) {
      throw new Error('La API devolvió una respuesta inválida.');
    }
    if (!response.ok) {
      throw new Error(result.error || result.message || 'No se pudo completar la operación.');
    }
    return result;
  }

  function loadImageAssets(force) {
    if (assetsLoaded && !force) return Promise.resolve(true);
    if (assetsPromise) return assetsPromise;

    assetsStatus.textContent = 'Cargando imágenes...';
    assetsRefreshButton.disabled = true;
    assetsPromise = request('./php/blog_posts_proxy.php?assets=1&folder=staff')
      .then((result) => {
        if (!result.data || !Array.isArray(result.data.images)) {
          throw new Error('La API no devolvió la lista de imágenes esperada.');
        }
        imageAssets = result.data.images.filter((asset) =>
          asset && typeof asset.path === 'string' && asset.path.startsWith('./images/staff/')
        );
        setImageOptions(imageAssets);
        updateImagePreview();
        assetsLoaded = true;
        assetsStatus.textContent = `${imageAssets.length} imágenes disponibles.`;
        return true;
      })
      .catch((error) => {
        console.error(error);
        assetsStatus.textContent = error.message || 'No se pudieron cargar las imágenes.';
        return false;
      })
      .finally(() => {
        assetsPromise = null;
        assetsRefreshButton.disabled = false;
      });

    return assetsPromise;
  }

  async function loadMembers() {
    if (loading) return false;
    loading = true;
    refreshButton.disabled = true;
    destroyTable();
    tableBody.innerHTML = '<tr><td class="text-center py-4" colspan="6">Cargando integrantes...</td></tr>';

    try {
      const loadedMembers = [];
      let offset = 0;
      let hasMore = true;
      while (hasMore) {
        const result = await request(`./php/staff_proxy.php?limit=500&offset=${offset}`);
        if (!Array.isArray(result.data)) {
          throw new Error('La API no devolvió una lista de integrantes.');
        }
        loadedMembers.push(...result.data);
        hasMore = result.has_more === true && result.data.length > 0;
        offset += result.data.length;
      }
      members = loadedMembers;
      render();
      return true;
    } catch (error) {
      console.error(error);
      members = [];
      render(error.message || 'No se pudieron cargar los integrantes.');
      setStatus(error.message || 'No se pudieron cargar los integrantes.', true);
      return false;
    } finally {
      loading = false;
      refreshButton.disabled = false;
    }
  }

  function formPayload() {
    const payload = {};
    fields.forEach((name) => {
      const field = form.elements.namedItem(name);
      payload[name] = name === 'sort_order' ? Number(field.value) : field.value.trim();
    });
    return payload;
  }

  async function saveMember(event) {
    event.preventDefault();
    if (saving || !form.reportValidity()) return;

    const id = form.elements.namedItem('id').value;
    const url = new URL('./php/staff_proxy.php', window.location.href);
    const method = id ? 'PUT' : 'POST';
    if (id) url.searchParams.set('id', id);

    saving = true;
    saveButton.disabled = true;
    formError.textContent = '';
    try {
      const result = await request(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formPayload())
      });
      document.dispatchEvent(new Event('calendify:staff-updated'));
      closeModal();
      if (await loadMembers()) {
        setStatus(result.message || 'Integrante guardado correctamente.', false);
      }
    } catch (error) {
      console.error(error);
      formError.textContent = error.message || 'No se pudo guardar el integrante.';
    } finally {
      saving = false;
      saveButton.disabled = false;
    }
  }

  async function deleteMember(member) {
    const confirmed = await new Promise((resolve) => {
      if (window.alertify && typeof alertify.confirm === 'function') {
        alertify.confirm('Desactivar integrante', `¿Deseas marcar como inactivo a "${member.name}"?`,
          () => resolve(true), () => resolve(false));
      } else {
        resolve(false);
      }
    });
    if (!confirmed) return;
    const url = new URL('./php/staff_proxy.php', window.location.href);
    url.searchParams.set('id', member.id);

    try {
      const result = await request(url, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'inactivo' })
      });
      member.status = 'inactivo';
      document.dispatchEvent(new Event('calendify:staff-updated'));
      render();
      setStatus(result.message || 'Integrante marcado como inactivo.', false);
    } catch (error) {
      console.error(error);
      setStatus(error.message || 'No se pudo eliminar el integrante.', true);
    }
  }

  search.addEventListener('input', () => render());
  refreshButton.addEventListener('click', loadMembers);
  assetsRefreshButton.addEventListener('click', () => {
    assetsLoaded = false;
    loadImageAssets(true);
  });
  imageSelect.addEventListener('change', updateImagePreview);
  createButton.addEventListener('click', () => openModal(null));
  form.addEventListener('submit', saveMember);
  tableBody.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-action]');
    if (!button) return;
    const member = members.find((item) => String(item.id) === button.dataset.id);
    if (!member) return;
    if (button.dataset.action === 'edit') openModal(member);
    if (button.dataset.action === 'delete') deleteMember(member);
  });

  loadMembers();
  loadImageAssets(false);
});
