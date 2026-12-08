document.addEventListener('DOMContentLoaded', function () {
  const body = document.getElementById('meetings-table-body');
  const table = document.getElementById('meetings-table');
  const form = document.getElementById('meeting-form');
  const modal = document.getElementById('meeting-modal');
  const search = document.getElementById('meetings-search');
  const typeFilter = document.getElementById('meetings-type-filter');
  const typeInput = document.getElementById('meeting-type');
  const statusInput = document.getElementById('meeting-status');
  const assetsStatus = document.getElementById('meeting-assets-status');
  const assetsRefreshButton = document.getElementById('meeting-assets-refresh');

  if (!body || !table || !form || !modal || !search || !typeFilter || !typeInput || !statusInput ||
      !assetsStatus || !assetsRefreshButton) return;

  const fields = {
    id: document.getElementById('meeting-id'),
    title: document.getElementById('meeting-title'),
    description: document.getElementById('meeting-description'),
    start_at: document.getElementById('meeting-start'),
    end_at: document.getElementById('meeting-end'),
    location: document.getElementById('meeting-location'),
    organizer: document.getElementById('meeting-organizer'),
    contact_name: document.getElementById('meeting-contact-name'),
    contact_email: document.getElementById('meeting-contact-email'),
    contact_phone: document.getElementById('meeting-contact-phone'),
    image: document.getElementById('meeting-image'),
    thumbnail: document.getElementById('meeting-thumbnail'),
    photos: document.getElementById('meeting-photos'),
    videos: document.getElementById('meeting-videos')
  };
  const meetingStatuses = [
    { value: 'pendiente', label: 'Pendiente' },
    { value: 'confirmado', label: 'Confirmado' },
    { value: 'cancelado', label: 'Cancelado' }
  ];
  const eventStatuses = [
    { value: 'borrador', label: 'Borrador' },
    { value: 'publicado', label: 'Publicado' },
    { value: 'cancelado', label: 'Cancelado' }
  ];
  const statusLabels = {
    pendiente: 'Pendiente',
    confirmado: 'Confirmado',
    cancelado: 'Cancelado',
    borrador: 'Borrador',
    publicado: 'Publicado'
  };
  const statusBadgeClasses = {
    pendiente: 'badge-warning',
    confirmado: 'badge-success',
    cancelado: 'badge-danger',
    borrador: 'badge-secondary',
    publicado: 'badge-primary'
  };
  let records = [];
  let eventImageAssets = [];
  let reunionImageAssets = [];
  let imageAssetsLoaded = false;
  let imageAssetsPromise = null;

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>'"]/g, (character) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#039;', '"': '&quot;'
    }[character]));
  }

  function setMessage(message) {
    destroyTable();
    body.innerHTML = `<tr><td class="text-center py-4" colspan="7">${escapeHtml(message)}</td></tr>`;
  }

  function destroyTable() {
    if (window.jQuery && $.fn.DataTable && $.fn.dataTable.isDataTable(table)) {
      $(table).DataTable().destroy();
    }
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
      language: tableLanguage('reuniones y eventos')
    });
  }

  function tableLanguage(label) {
    return {
      emptyTable: `No hay ${label} registrados.`,
      lengthMenu: 'Mostrar _MENU_ entradas',
      zeroRecords: 'No se encontraron resultados',
      info: 'Mostrando _START_ a _END_ de _TOTAL_ registros',
      infoEmpty: 'No hay registros para mostrar',
      paginate: { previous: 'Anterior', next: 'Siguiente' }
    };
  }

  function formatDate(value) {
    if (!value) return '-';
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? value : date.toLocaleString('es-PE');
  }

  function renderStatus(status) {
    const value = String(status || '').trim();
    const normalized = value.toLowerCase();
    const label = statusLabels[normalized] || value || '-';
    const badgeClass = statusBadgeClasses[normalized] || 'badge-secondary';
    return `<span class="badge ${badgeClass}">${escapeHtml(label)}</span>`;
  }

  function isCancelled(status) {
    return String(status || '').trim().toLowerCase() === 'cancelado';
  }

  function setImageValue(select, value) {
    const rawValue = value || '';
    const assets = typeInput.value === 'reunion' ? reunionImageAssets : eventImageAssets;
    const fileName = rawValue.startsWith('./images/')
      ? rawValue.slice(rawValue.lastIndexOf('/') + 1)
      : '';
    const matchingAsset = fileName
      ? assets.find((asset) => asset.name === fileName)
      : null;
    const selectedValue = matchingAsset ? matchingAsset.path : rawValue;
    const hasOption = Array.from(select.options).some((option) => option.value === selectedValue);
    if (selectedValue && !hasOption) {
      const option = document.createElement('option');
      option.value = selectedValue;
      option.textContent = `Imagen existente: ${selectedValue}`;
      option.dataset.currentImage = 'true';
      select.appendChild(option);
    }
    select.value = selectedValue;
  }

  function setImageOptions(select, assets, emptyLabel, selectedValue) {
    const currentValue = selectedValue == null ? select.value : selectedValue;
    const fileName = currentValue.startsWith('./images/')
      ? currentValue.slice(currentValue.lastIndexOf('/') + 1)
      : '';
    const matchingAsset = fileName
      ? assets.find((asset) => asset.name === fileName)
      : null;
    const selected = matchingAsset ? matchingAsset.path : currentValue;
    const emptyOption = document.createElement('option');
    emptyOption.value = '';
    emptyOption.textContent = emptyLabel;
    select.replaceChildren(emptyOption);

    assets.forEach((asset) => {
      const option = document.createElement('option');
      option.value = asset.path;
      option.textContent = asset.name || asset.path;
      select.appendChild(option);
    });

    if (selected && !assets.some((asset) => asset.path === selected)) {
      const option = document.createElement('option');
      option.value = selected;
      option.textContent = `Imagen existente: ${selected}`;
      option.dataset.currentImage = 'true';
      select.appendChild(option);
    }
    select.value = selected;
  }

  function populateImageOptions(clearInvalidSelection) {
    const assets = typeInput.value === 'reunion' ? reunionImageAssets : eventImageAssets;
    [fields.image, fields.thumbnail].forEach((select) => {
      let selected = select.value;
      if (clearInvalidSelection && selected && !assets.some((asset) => asset.path === selected)) {
        selected = '';
      }
      setImageOptions(
        select,
        assets,
        select === fields.image ? 'Sin imagen' : 'Sin miniatura',
        selected
      );
    });
  }

  async function requestImageAssets(folder) {
    const url = new URL('./php/blog_posts_proxy.php', window.location.href);
    url.searchParams.set('assets', '1');
    url.searchParams.set('folder', folder);
    const response = await fetch(url, {
      method: 'GET',
      cache: 'no-store',
      credentials: 'same-origin',
      headers: { Accept: 'application/json' }
    });
    let result;
    try {
      result = await response.json();
    } catch (error) {
      throw new Error('El catálogo de imágenes devolvió una respuesta inválida.');
    }
    if (!response.ok) {
      throw new Error(result.error || result.message || 'No se pudieron cargar las imágenes.');
    }
    if (!result.data || !Array.isArray(result.data.images)) {
      throw new Error('La API no devolvió la lista de imágenes esperada.');
    }
    return result.data.images.filter((asset) =>
      asset && typeof asset.path === 'string' && asset.path.startsWith(`./images/${folder}/`)
    );
  }

  function loadImageAssets(force) {
    if (imageAssetsLoaded && !force) return Promise.resolve(true);
    if (imageAssetsPromise) return imageAssetsPromise;

    assetsStatus.textContent = 'Cargando imágenes...';
    assetsRefreshButton.disabled = true;
    imageAssetsPromise = Promise.all([
      requestImageAssets('meet'),
      requestImageAssets('reuniones')
    ]).then(([eventAssets, reunionAssets]) => {
      eventImageAssets = eventAssets;
      reunionImageAssets = reunionAssets;
      imageAssetsLoaded = true;
      populateImageOptions(false);
      assetsStatus.textContent =
        `${eventImageAssets.length} imágenes de eventos y ${reunionImageAssets.length} de reuniones disponibles.`;
      return true;
    }).catch((error) => {
      console.error(error);
      assetsStatus.textContent = error.message || 'No se pudieron cargar las imágenes.';
      alertify.error(error.message || 'No se pudieron cargar las imágenes.');
      return false;
    }).finally(() => {
      imageAssetsPromise = null;
      assetsRefreshButton.disabled = false;
    });
    return imageAssetsPromise;
  }

  function filteredRecords() {
    const query = search.value.trim().toLocaleLowerCase();
    const selectedType = typeFilter.value;
    return records.filter((record) => {
      if (selectedType && record.type !== selectedType) return false;
      const text = [record.title, record.location, record.organizer, record.status]
        .join(' ').toLocaleLowerCase();
      return !query || text.includes(query);
    });
  }

  function render() {
    const rows = filteredRecords();
    destroyTable();
    if (!rows.length) {
      setMessage(records.length ? 'No hay registros que coincidan con la búsqueda.' : 'No hay reuniones ni eventos registrados.');
      return;
    }

    body.innerHTML = rows.map((record) => {
      const cancelled = isCancelled(record.status);
      return `
        <tr>
          <td>${escapeHtml(formatDate(record.start_at))}</td>
          <td>${record.type === 'evento' ? 'Evento' : 'Reunión'}</td>
          <td>${escapeHtml(record.title || '-')}</td>
          <td>${escapeHtml(record.location || '-')}</td>
          <td>${escapeHtml(record.organizer || '-')}</td>
          <td>${renderStatus(record.status)}</td>
          <td class="text-nowrap">
            <button type="button" class="btn btn-sm btn-outline-primary mr-1" data-action="edit" data-id="${escapeHtml(record.id)}" aria-label="Editar ${escapeHtml(record.title)}">
              <i class="ri-pencil-line" aria-hidden="true"></i>
            </button>
            <button type="button" class="btn btn-sm btn-outline-danger" data-action="cancel" data-id="${escapeHtml(record.id)}" aria-label="Cancelar ${escapeHtml(record.title)}" title="${cancelled ? 'Ya cancelado' : 'Cancelar registro'}" ${cancelled ? 'disabled' : ''}>
              <i class="ri-close-line" aria-hidden="true"></i>
            </button>
          </td>
        </tr>
      `;
    }).join('');
    initTable();
  }

  async function request(method, data, id) {
    const url = new URL('./php/meetings_events_proxy.php', window.location.href);
    if (id) url.searchParams.set('id', id);
    const options = { method, cache: 'no-store', credentials: 'same-origin', headers: {} };
    if (data) {
      options.headers['Content-Type'] = 'application/json';
      options.body = JSON.stringify(data);
    }

    const response = await fetch(url, options);
    let result;
    try {
      result = await response.json();
    } catch (error) {
      throw new Error('El servidor devolvió una respuesta inválida.');
    }
    if (!response.ok) throw new Error(result.error || result.message || 'No se pudo completar la operación.');
    return result;
  }

  async function loadRecords() {
    setMessage('Cargando registros...');
    try {
      const result = await request('GET');
      if (!Array.isArray(result.data)) throw new Error('La respuesta del servidor no contiene una lista de registros.');
      records = result.data;
      render();
    } catch (error) {
      console.error(error);
      setMessage(error.message || 'No se pudieron cargar los registros.');
      alertify.error(error.message || 'No se pudieron cargar los registros.');
    }
  }

  function updateStatuses(selected) {
    const statuses = typeInput.value === 'evento' ? eventStatuses : meetingStatuses;
    statusInput.innerHTML = statuses.map((status) =>
      `<option value="${status.value}">${status.label}</option>`
    ).join('');
    if (selected && statuses.some((status) => status.value === selected)) {
      statusInput.value = selected;
    }
  }

  function openForm(record) {
    form.reset();
    fields.id.value = record ? record.id : '';
    typeInput.value = record ? record.type : 'reunion';
    populateImageOptions(false);
    Object.keys(fields).forEach((key) => {
      if (key === 'id' || !record) return;
      if (key === 'image' || key === 'thumbnail') {
        setImageValue(fields[key], record[key] == null ? '' : String(record[key]));
      } else {
        fields[key].value = record[key] == null ? '' : record[key];
      }
    });
    updateStatuses(record ? record.status : '');
    document.getElementById('meeting-modal-title').textContent = record ? 'Editar registro' : 'Nuevo registro';
    window.jQuery(modal).modal('show');
  }

  function buildPayload() {
    const payload = {
      type: typeInput.value,
      status: statusInput.value
    };
    Object.keys(fields).forEach((key) => {
      if (key === 'id') return;
      const value = fields[key].value.trim();
      payload[key] = ['photos', 'videos'].includes(key) ? Number(value || 0) : value;
    });
    return payload;
  }

  document.getElementById('meeting-create').addEventListener('click', () => openForm(null));
  document.getElementById('meetings-refresh').addEventListener('click', loadRecords);
  search.addEventListener('input', render);
  typeFilter.addEventListener('change', render);
  typeInput.addEventListener('change', () => {
    updateStatuses('');
    populateImageOptions(true);
  });
  assetsRefreshButton.addEventListener('click', () => {
    imageAssetsLoaded = false;
    loadImageAssets(true);
  });

  form.addEventListener('submit', async function (event) {
    event.preventDefault();
    const id = fields.id.value;
    const saveButton = document.getElementById('meeting-save');
    saveButton.disabled = true;
    try {
      const result = await request(id ? 'PUT' : 'POST', buildPayload(), id);
      window.jQuery(modal).modal('hide');
      alertify.success(result.message || 'Registro guardado correctamente.');
      await loadRecords();
    } catch (error) {
      console.error(error);
      alertify.error(error.message || 'No se pudo guardar el registro.');
    } finally {
      saveButton.disabled = false;
    }
  });

  body.addEventListener('click', async function (event) {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    const record = records.find((item) => String(item.id) === button.dataset.id);
    if (!record) return;

    if (button.dataset.action === 'edit') {
      openForm(record);
      return;
    }

    if (button.dataset.action !== 'cancel' || isCancelled(record.status)) return;

    alertify.confirm(
      'Cancelar registro',
      `¿Deseas cancelar "${record.title}"? El registro se conservará en el archivo.`,
      async function () {
        button.disabled = true;
        try {
          const result = await request('PATCH', { status: 'cancelado' }, record.id);
          alertify.success(result.message || 'Registro cancelado correctamente.');
          await loadRecords();
        } catch (error) {
          console.error(error);
          alertify.error(error.message || 'No se pudo cancelar el registro.');
          button.disabled = false;
        }
      },
      function () {}
    );
  });

  loadRecords();
  loadImageAssets(false);
});
