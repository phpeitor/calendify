function bindDialogTriggers() {
  document.querySelectorAll('[data-open]').forEach((el) => {
    el.onclick = function (e) {
      e.preventDefault();
      const dlg = document.getElementById(el.getAttribute('data-open'));
      if (dlg) dlg.showModal();
    };
  });

  document.querySelectorAll('[data-close]').forEach((btn) => {
    btn.onclick = function () {
      const dlg = btn.closest('dialog');
      if (dlg) dlg.close();
    };
  });
}

function bindLogout() {
  document.querySelectorAll('.btn_logout').forEach((btn) => {
    btn.onclick = async function (e) {
      e.preventDefault();

      try {
        await fetch('./php/auth_logout.php', {
          method: 'POST',
          cache: 'no-store',
          credentials: 'same-origin'
        });
      } catch (error) {
        console.error('No se pudo cerrar sesion:', error);
      }

      window.location.replace('./login.html');
    };
  });
}

function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

async function loadWiesseStaffConfig() {
  const response = await fetch('./php/app_config.php', { cache: 'no-store' });
  if (!response.ok) {
    throw new Error(`No se pudo cargar la configuración pública (${response.status}).`);
  }

  const config = await response.json();
  const pageUrlValue = String(config.WIESSE_STAFF_PAGE_URL || '').trim();
  const imageBaseUrlValue = String(config.WIESSE_STAFF_IMAGE_BASE_URL || '').trim();
  const logoUrlValue = String(config.WIESSE_STAFF_LOGO_URL || '').trim();
  if (!pageUrlValue || !imageBaseUrlValue || (document.querySelector('[data-wiesse-logo]') && !logoUrlValue)) {
    throw new Error('Configura WIESSE_STAFF_PAGE_URL, WIESSE_STAFF_IMAGE_BASE_URL y WIESSE_STAFF_LOGO_URL en .env.');
  }

  const pageUrl = new URL(pageUrlValue, window.location.href);
  const imageBaseUrl = new URL(imageBaseUrlValue, window.location.href);
  const logoUrl = logoUrlValue ? new URL(logoUrlValue, window.location.href) : null;
  if (!['http:', 'https:'].includes(pageUrl.protocol) || !['http:', 'https:'].includes(imageBaseUrl.protocol) ||
      (logoUrl && !['http:', 'https:'].includes(logoUrl.protocol))) {
    throw new Error('Las URLs públicas del staff deben usar HTTP o HTTPS.');
  }
  if (!imageBaseUrl.pathname.endsWith('/')) imageBaseUrl.pathname += '/';

  document.querySelectorAll('[data-wiesse-staff-link]').forEach((link) => {
    link.href = pageUrl.href;
  });
  document.querySelectorAll('[data-wiesse-staff-image]').forEach((image) => {
    image.src = new URL(image.dataset.wiesseStaffImage, imageBaseUrl).href;
    image.hidden = false;
  });
  if (logoUrl) {
    document.querySelectorAll('[data-wiesse-logo]').forEach((image) => {
      image.src = logoUrl.href;
      const frame = image.closest('.wiesse-image-frame');
      if (frame) {
        frame.style.setProperty('--wiesse-logo-mask', `url("${logoUrl.href}")`);
        frame.classList.add('has-logo-mask');
      }
      image.hidden = false;
    });
  }
}

function isPublicIndexPage() {
  const page = window.location.pathname.split('/').pop() || 'index.html';
  return page === '' || page === 'index.html';
}

function markActiveMenuItem() {
  const current = (window.location.pathname.split('/').pop() || 'index.html').split('?')[0].split('#')[0].toLowerCase();

  document.querySelectorAll('#iq-sidebar-toggle > li').forEach((item) => {
    const link = item.querySelector('a[href]');
    const target = link ? (link.getAttribute('href') || '').split('?')[0].split('#')[0].split('/').pop().toLowerCase() : '';
    const isActive = !!target && (target === current || (!current && target === 'index.html'));

    item.classList.toggle('active', isActive);
    item.classList.toggle('active-menu', isActive);
  });
}

function hideSessionMenuOnPublicPage() {
  if (!isPublicIndexPage()) return;

  document.querySelectorAll('.caption-content').forEach((node) => {
    node.remove();
  });
}

async function loadSessionUser() {
  const userNode = document.querySelector('.nom_user');
  if (!userNode) return;

  try {
    const response = await fetch('./php/auth_check.php', {
      cache: 'no-store',
      credentials: 'same-origin'
    });
    const result = await response.json();
    if (!result.authenticated || !result.user) return;

    const storedProfile = localStorage.getItem(`calendify.profile.${encodeURIComponent(result.user)}`);
    const profile = storedProfile ? JSON.parse(storedProfile) : {};
    const displayName = profile && typeof profile.displayName === 'string' && profile.displayName.trim()
      ? profile.displayName.trim()
      : result.user;
    userNode.innerHTML = `${escapeHtml(displayName)}<i class="las la-angle-down ml-3"></i>`;
  } catch (error) {
    console.error('No se pudo cargar el usuario de sesion:', error);
  }
}

async function loadLayoutFragments() {
  try {
    const [headerHtml, footerHtml, dialogsHtml] = await Promise.all([
      fetch('./layout/header.html', { cache: 'no-store' }).then((r) => r.text()),
      fetch('./layout/footer.html').then((r) => r.text()),
      fetch('./layout/dialog.html').then((r) => r.text())
    ]);

    const headerContainer = document.getElementById('header-container');
    const footerContainer = document.getElementById('footer-container');
    const dialogsContainer = document.getElementById('dialogs-container');

    if (headerContainer) headerContainer.innerHTML = headerHtml;
    if (footerContainer) footerContainer.innerHTML = footerHtml;
    if (dialogsContainer) dialogsContainer.innerHTML = dialogsHtml;
    document.dispatchEvent(new CustomEvent('calendify:layout-ready'));

    const yearNode = document.querySelector('[data-current-year]');
    if (yearNode) {
      yearNode.textContent = new Date().getFullYear();
    }

    bindDialogTriggers();
    markActiveMenuItem();
    hideSessionMenuOnPublicPage();
    bindLogout();
    loadSessionUser();
    loadWiesseStaffConfig().catch((error) => {
      console.error('No se pudo configurar el enlace o las imágenes del staff:', error);
    });
  } catch (error) {
    console.error('No se pudieron cargar los fragmentos de layout:', error);
  }
}

document.addEventListener('DOMContentLoaded', loadLayoutFragments);
