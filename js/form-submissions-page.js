document.addEventListener('DOMContentLoaded', function () {
  const pageType = document.body.dataset.submissionType;
  const configs = {
    'contact-inquiries': {
      columns: [
        { key: 'name', label: 'Nombre' },
        { key: 'email', label: 'Correo' },
        { key: 'subject', label: 'Asunto' },
        { key: 'message', label: 'Mensaje' },
        { key: 'created_at', label: 'Fecha' }
      ],
      empty: 'No hay consultas de contacto registradas.'
    },
    'newsletter-subscribers': {
      columns: [
        { key: 'name', label: 'Nombre' },
        { key: 'email', label: 'Correo' },
        { key: 'created_at', label: 'Fecha de suscripción' }
      ],
      empty: 'No hay suscriptores registrados.'
    }
  };
  const config = configs[pageType];
  const tableHead = document.getElementById('submissions-table-head');
  const tableBody = document.getElementById('submissions-table-body');
  const search = document.getElementById('submissions-search');
  const status = document.getElementById('submissions-status');
  const refreshButton = document.getElementById('submissions-refresh');
  const moreButton = document.getElementById('submissions-more');

  if (!config || !tableHead || !tableBody || !search || !status || !refreshButton || !moreButton) {
    return;
  }

  const PAGE_SIZE = 100;
  let records = [];
  let offset = 0;
  let total = 0;
  let hasMore = false;
  let loading = false;

  config.columns.forEach((column) => {
    const th = document.createElement('th');
    th.textContent = column.label;
    tableHead.appendChild(th);
  });

  function formatValue(key, value) {
    if (value == null || value === '') return '—';
    const text = typeof value === 'string' ? value : String(value);
    if (key !== 'created_at') return text;

    const date = new Date(text);
    return Number.isNaN(date.getTime())
      ? text
      : new Intl.DateTimeFormat('es-PE', { dateStyle: 'short', timeStyle: 'short' }).format(date);
  }

  function render(message) {
    const term = search.value.trim().toLocaleLowerCase();
    const visibleRecords = records.filter((record) =>
      config.columns.some((column) => String(record[column.key] ?? '').toLocaleLowerCase().includes(term))
    );

    tableBody.replaceChildren();
    if (visibleRecords.length === 0) {
      const row = document.createElement('tr');
      const cell = document.createElement('td');
      cell.className = 'text-center py-4';
      cell.colSpan = config.columns.length;
      cell.textContent = message || (records.length ? 'No hay coincidencias con la búsqueda.' : config.empty);
      row.appendChild(cell);
      tableBody.appendChild(row);
    } else {
      visibleRecords.forEach((record) => {
        const row = document.createElement('tr');
        config.columns.forEach((column) => {
          const cell = document.createElement('td');
          cell.textContent = formatValue(column.key, record[column.key]);
          if (column.key === 'message') {
            cell.style.whiteSpace = 'pre-wrap';
            cell.style.minWidth = '260px';
          }
          row.appendChild(cell);
        });
        tableBody.appendChild(row);
      });
    }

    status.textContent = records.length
      ? `Mostrando ${records.length} de ${total} registros${term ? ' cargados' : ''}.`
      : '';
    moreButton.hidden = !hasMore;
  }

  async function loadRecords(reset) {
    if (loading) return;
    if (reset) {
      records = [];
      offset = 0;
      total = 0;
      hasMore = false;
      render('Cargando registros...');
    }

    loading = true;
    refreshButton.disabled = true;
    moreButton.disabled = true;

    try {
      const url = new URL('./php/form_submissions_proxy.php', window.location.href);
      url.searchParams.set('type', pageType);
      url.searchParams.set('limit', String(PAGE_SIZE));
      url.searchParams.set('offset', String(offset));
      const response = await fetch(url, {
        cache: 'no-store',
        credentials: 'same-origin'
      });
      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || 'No se pudieron cargar los registros.');
      }
      if (!Array.isArray(result.data)) {
        throw new Error('La API no devolvió una lista de registros.');
      }

      records = records.concat(result.data);
      offset += result.data.length;
      total = Number.isFinite(Number(result.total)) ? Number(result.total) : records.length;
      hasMore = Boolean(result.has_more);
      render();
    } catch (error) {
      console.error(error);
      if (records.length) {
        status.textContent = `No se pudieron cargar más registros: ${error.message || 'Error desconocido.'}`;
      } else {
        render(error.message || 'No se pudieron cargar los registros.');
      }
    } finally {
      loading = false;
      refreshButton.disabled = false;
      moreButton.disabled = false;
    }
  }

  search.addEventListener('input', () => render());
  refreshButton.addEventListener('click', () => loadRecords(true));
  moreButton.addEventListener('click', () => loadRecords(false));
  render('Cargando registros...');
  loadRecords(true);
});
