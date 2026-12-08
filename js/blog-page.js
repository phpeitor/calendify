document.addEventListener('DOMContentLoaded', function () {
  const tableBody = document.getElementById('blog-table-body');
  const table = document.getElementById('blog-datatable');
  const search = document.getElementById('blog-search');
  const status = document.getElementById('blog-status');
  const refreshButton = document.getElementById('blog-refresh');
  const createButton = document.getElementById('blog-create');
  const modal = document.getElementById('blog-post-modal');
  const form = document.getElementById('blog-post-form');
  const saveButton = document.getElementById('blog-save');
  const modalTitle = document.getElementById('blog-post-modal-title');
  const typeInput = document.getElementById('blog-type');
  const imageGroup = document.getElementById('blog-image-group');
  const videoGroup = document.getElementById('blog-video-group');
  const assetsStatus = document.getElementById('blog-assets-status');
  const assetsRefreshButton = document.getElementById('blog-assets-refresh');
  const imageSelect = document.getElementById('blog-image');
  const imagePreview = document.getElementById('blog-image-preview');
  const imagePreviewImage = document.getElementById('blog-image-preview-image');
  const imagePreviewName = document.getElementById('blog-image-preview-name');
  const videoSelect = document.getElementById('blog-video');
  const videoPreview = document.getElementById('blog-video-preview');
  const videoPreviewPlayer = document.getElementById('blog-video-preview-player');
  const videoPreviewName = document.getElementById('blog-video-preview-name');
  const authorImageSelect = document.getElementById('blog-author-image');
  const authorImagePreview = document.getElementById('blog-author-image-preview');
  const authorImagePreviewImage = document.getElementById('blog-author-image-preview-image');
  const authorImagePreviewName = document.getElementById('blog-author-image-preview-name');

  if (!tableBody || !table || !search || !status || !refreshButton || !createButton || !modal || !form || !saveButton || !modalTitle ||
      !typeInput || !imageGroup || !videoGroup || !assetsStatus || !assetsRefreshButton ||
      !imageSelect || !imagePreview || !imagePreviewImage || !imagePreviewName || !videoSelect || !videoPreview ||
      !videoPreviewPlayer || !videoPreviewName || !authorImageSelect || !authorImagePreview ||
      !authorImagePreviewImage || !authorImagePreviewName) {
    return;
  }

  let posts = [];
  let loading = false;
  let saving = false;
  let assetsLoaded = false;
  let assetsPromise = null;
  let imageAssets = [];
  let authorImageAssets = [];
  let videoAssets = [];

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function setStatus(message, type) {
    status.textContent = message;
    status.className = `small mt-2 ${type === 'error' ? 'text-danger' : 'text-muted'}`;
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
        emptyTable: 'No hay publicaciones registradas.',
        lengthMenu: 'Mostrar _MENU_ entradas',
        zeroRecords: 'No se encontraron resultados',
        info: 'Mostrando _START_ a _END_ de _TOTAL_ publicaciones',
        infoEmpty: 'No hay publicaciones para mostrar',
        paginate: { previous: 'Anterior', next: 'Siguiente' }
      }
    });
  }

  function formatDate(value) {
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? '—'
      : new Intl.DateTimeFormat('es-PE', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
  }

  function toDateTimeInput(value) {
    const date = value ? new Date(value) : new Date();
    if (Number.isNaN(date.getTime())) return '';
    const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
    return localDate.toISOString().slice(0, 16);
  }

  function setAssetValue(select, value, assets) {
    const rawValue = value == null ? '' : String(value);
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
      option.textContent = `Recurso actual: ${selectedValue}`;
      option.dataset.currentAsset = 'true';
      select.appendChild(option);
    }
    select.value = selectedValue;
  }

  function setAssetOptions(select, assets, emptyLabel) {
    const selectedValue = select.value;
    select.replaceChildren();

    const emptyOption = document.createElement('option');
    emptyOption.value = '';
    emptyOption.textContent = emptyLabel;
    select.appendChild(emptyOption);

    assets.forEach((asset) => {
      if (!asset || typeof asset.path !== 'string' || typeof asset.name !== 'string') return;
      const option = document.createElement('option');
      option.value = asset.path;
      option.textContent = asset.name;
      select.appendChild(option);
    });

    setAssetValue(select, selectedValue, assets);
  }

  function updateAssetVisibility() {
    const isVideo = typeInput.value === 'video';
    imageGroup.classList.toggle('d-none', isVideo);
    videoGroup.classList.toggle('d-none', !isVideo);
    updateAssetPreviews();
  }

  function findAsset(assets, path) {
    return assets.find((asset) => asset.path === path);
  }

  function updateImagePreview(asset, container, image, name) {
    if (!asset || typeof asset.preview_url !== 'string') {
      container.hidden = true;
      image.removeAttribute('src');
      name.textContent = '';
      return;
    }

    name.textContent = asset.name;
    container.hidden = false;
    image.onerror = () => {
      container.hidden = true;
    };
    image.src = asset.preview_url;
  }

  function updateAssetPreviews() {
    const imageAsset = imageGroup.classList.contains('d-none') ? null : findAsset(imageAssets, imageSelect.value);
    updateImagePreview(imageAsset, imagePreview, imagePreviewImage, imagePreviewName);

    const authorImageAsset = findAsset(authorImageAssets, authorImageSelect.value);
    updateImagePreview(authorImageAsset, authorImagePreview, authorImagePreviewImage, authorImagePreviewName);

    const selectedVideo = videoGroup.classList.contains('d-none') ? null : findAsset(videoAssets, videoSelect.value);
    if (!selectedVideo || typeof selectedVideo.preview_url !== 'string') {
      videoPreview.hidden = true;
      videoPreviewName.textContent = '';
      videoPreviewPlayer.pause();
      videoPreviewPlayer.removeAttribute('src');
      videoPreviewPlayer.load();
      return;
    }

    videoPreviewName.textContent = selectedVideo.name;
    videoPreview.hidden = false;
    videoPreviewPlayer.onerror = () => {
      videoPreview.hidden = true;
    };
    videoPreviewPlayer.src = selectedVideo.preview_url;
    videoPreviewPlayer.load();
  }

  function setFormValues(post) {
    const values = {
      id: post ? post.id : '',
      title: post ? post.title : '',
      type: post ? post.type : 'article',
      category: post ? post.category : '',
      category_class: post ? post.category_class : 'c1',
      description: post ? post.description : '',
      published_at: toDateTimeInput(post ? post.published_at : ''),
      comments: post ? post.comments : 0,
      image: post ? post.image : '',
      video: post ? post.video : '',
      author: post ? post.author : '',
      author_image: post ? post.author_image : '',
      status: post ? post.status : 'borrador'
    };

    Object.keys(values).forEach((key) => {
      const field = form.elements.namedItem(key);
      if (!field) return;
      if (['image', 'video', 'author_image'].includes(key)) {
        const assets = key === 'image' ? imageAssets
          : key === 'author_image' ? authorImageAssets
            : videoAssets;
        setAssetValue(field, values[key], assets);
      } else {
        field.value = values[key] == null ? '' : String(values[key]);
      }
    });
    updateAssetVisibility();
  }

  function openModal(post) {
    setFormValues(post);
    modalTitle.textContent = post ? 'Editar publicación' : 'Nueva publicación';
    if (window.jQuery && window.jQuery.fn.modal) {
      window.jQuery(modal).modal('show');
    } else {
      modal.classList.add('show');
      modal.style.display = 'block';
      modal.setAttribute('aria-modal', 'true');
      modal.removeAttribute('aria-hidden');
    }
  }

  function closeModal() {
    if (window.jQuery && window.jQuery.fn.modal) {
      window.jQuery(modal).modal('hide');
    } else {
      modal.classList.remove('show');
      modal.style.display = 'none';
      modal.setAttribute('aria-hidden', 'true');
      modal.removeAttribute('aria-modal');
    }
  }

  function render(message) {
    destroyTable();
    const term = search.value.trim().toLocaleLowerCase();
    const visiblePosts = posts.filter((post) =>
      ['title', 'type', 'category', 'author', 'status'].some((key) =>
        String(post[key] == null ? '' : post[key]).toLocaleLowerCase().includes(term)
      )
    );

    if (visiblePosts.length === 0) {
      tableBody.innerHTML = `<tr><td class="text-center py-4" colspan="6">${escapeHtml(
        message || (posts.length ? 'No hay coincidencias con la búsqueda.' : 'No hay publicaciones.')
      )}</td></tr>`;
    } else {
      tableBody.innerHTML = visiblePosts.map((post) => `
        <tr>
          <td>${escapeHtml(post.title || '—')}</td>
          <td>${post.type === 'video' ? 'Video' : 'Artículo'}</td>
          <td>${escapeHtml(post.category || '—')}</td>
          <td>${escapeHtml(formatDate(post.published_at))}</td>
          <td><span class="badge ${post.status === 'publicado' ? 'badge-success' : 'badge-secondary'}">${escapeHtml(post.status || '—')}</span></td>
          <td class="text-nowrap">
            <button type="button" class="btn btn-sm btn-outline-primary mr-1" data-action="edit" data-id="${escapeHtml(post.id)}" aria-label="Editar ${escapeHtml(post.title)}">Editar</button>
            ${post.status !== 'inactivo' ? `<button type="button" class="btn btn-sm btn-outline-danger" data-action="delete" data-id="${escapeHtml(post.id)}" aria-label="Marcar como inactiva ${escapeHtml(post.title)}">Eliminar</button>` : ''}
          </td>
        </tr>
      `).join('');
      initTable();
    }

    setStatus(`${visiblePosts.length} de ${posts.length} publicaciones.`, '');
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
      throw new Error(result.error || 'No se pudo completar la operación.');
    }
    return result;
  }

  function loadAssets(force) {
    if (assetsLoaded && !force) return Promise.resolve(true);
    if (assetsPromise) return assetsPromise;

    assetsStatus.textContent = 'Cargando imágenes y videos...';
    assetsRefreshButton.disabled = true;
    assetsPromise = Promise.all([
      request('./php/blog_posts_proxy.php?assets=1&folder=blog'),
      request('./php/blog_posts_proxy.php?assets=1&folder=staff')
    ])
      .then(([blogAssets, staffAssets]) => {
        if (!blogAssets.data || !Array.isArray(blogAssets.data.images) || !Array.isArray(blogAssets.data.videos) ||
            !staffAssets.data || !Array.isArray(staffAssets.data.images)) {
          throw new Error('La API no devolvió las listas de recursos esperadas.');
        }

        imageAssets = blogAssets.data.images.filter((asset) =>
          asset && typeof asset.path === 'string' && asset.path.startsWith('./images/blog/')
        );
        authorImageAssets = staffAssets.data.images.filter((asset) =>
          asset && typeof asset.path === 'string' && asset.path.startsWith('./images/staff/')
        );
        videoAssets = blogAssets.data.videos;
        setAssetOptions(form.elements.namedItem('image'), imageAssets, 'Sin imagen');
        setAssetOptions(form.elements.namedItem('author_image'), authorImageAssets, 'Sin imagen');
        setAssetOptions(form.elements.namedItem('video'), videoAssets, 'Sin video');
        updateAssetPreviews();
        assetsLoaded = true;
        assetsStatus.textContent = `${imageAssets.length} imágenes de blog, ${authorImageAssets.length} retratos y ${videoAssets.length} videos disponibles.`;
        return true;
      })
      .catch((error) => {
        console.error(error);
        assetsStatus.textContent = error.message || 'No se pudieron cargar los recursos.';
        return false;
      })
      .finally(() => {
        assetsPromise = null;
        assetsRefreshButton.disabled = false;
      });

    return assetsPromise;
  }

  async function loadPosts() {
    if (loading) return false;
    loading = true;
    refreshButton.disabled = true;
    destroyTable();
    tableBody.innerHTML = '<tr><td class="text-center py-4" colspan="6">Cargando publicaciones...</td></tr>';

    try {
      const result = await request('./php/blog_posts_proxy.php?limit=500');
      if (!Array.isArray(result.data)) {
        throw new Error('La API no devolvió una lista de publicaciones.');
      }
      posts = result.data;
      render();
      return true;
    } catch (error) {
      console.error(error);
      posts = [];
      render(error.message || 'No se pudieron cargar las publicaciones.');
      setStatus(error.message || 'No se pudieron cargar las publicaciones.', 'error');
      return false;
    } finally {
      loading = false;
      refreshButton.disabled = false;
    }
  }

  function formPayload() {
    const payload = {};
    new FormData(form).forEach((value, key) => {
      payload[key] = value;
    });
    return payload;
  }

  async function savePost(event) {
    event.preventDefault();
    if (saving || !form.reportValidity()) return;

    const payload = formPayload();
    const isEditing = Boolean(payload.id);
    const url = new URL('./php/blog_posts_proxy.php', window.location.href);
    const method = isEditing ? 'PUT' : 'POST';
    if (isEditing) url.searchParams.set('id', payload.id);

    saving = true;
    saveButton.disabled = true;
    try {
      const result = await request(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      closeModal();
      await loadPosts();
      setStatus(result.message || 'Publicación guardada correctamente.', '');
    } catch (error) {
      console.error(error);
      setStatus(error.message || 'No se pudo guardar la publicación.', 'error');
    } finally {
      saving = false;
      saveButton.disabled = false;
    }
  }

  async function deletePost(post) {
    const confirmed = await new Promise((resolve) => {
      if (window.alertify && typeof alertify.confirm === 'function') {
        alertify.confirm('Desactivar publicación', `¿Deseas marcar como inactiva la publicación "${post.title}"?`,
          () => resolve(true), () => resolve(false));
      } else {
        resolve(false);
      }
    });
    if (!confirmed) return;
    const url = new URL('./php/blog_posts_proxy.php', window.location.href);
    url.searchParams.set('id', post.id);

    try {
      const result = await request(url, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'inactivo' })
      });
      post.status = 'inactivo';
      render();
      setStatus(result.message || 'Publicación marcada como inactiva.', '');
    } catch (error) {
      console.error(error);
      setStatus(error.message || 'No se pudo eliminar la publicación.', 'error');
    }
  }

  search.addEventListener('input', () => render());
  refreshButton.addEventListener('click', loadPosts);
  createButton.addEventListener('click', () => openModal(null));
  typeInput.addEventListener('change', updateAssetVisibility);
  imageSelect.addEventListener('change', updateAssetPreviews);
  videoSelect.addEventListener('change', updateAssetPreviews);
  authorImageSelect.addEventListener('change', updateAssetPreviews);
  assetsRefreshButton.addEventListener('click', () => {
    assetsLoaded = false;
    loadAssets(true);
  });
  form.addEventListener('submit', savePost);
  tableBody.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-action]');
    if (!button) return;
    const post = posts.find((item) => String(item.id) === button.dataset.id);
    if (!post) return;
    if (button.dataset.action === 'edit') openModal(post);
    if (button.dataset.action === 'delete') deletePost(post);
  });

  loadPosts();
  loadAssets(false);
});
