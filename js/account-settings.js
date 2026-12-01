(function () {
  const form = document.getElementById('account-profile-form');
  const displayNameInput = document.getElementById('account-display-name');
  const emailInput = document.getElementById('account-email');
  const phoneInput = document.getElementById('account-phone');
  const statusNode = document.getElementById('account-profile-status');

  if (!form || !displayNameInput || !emailInput || !phoneInput || !statusNode) return;

  let username = '';

  function setStatus(message, isError) {
    statusNode.textContent = message;
    statusNode.classList.toggle('text-danger', isError);
    statusNode.classList.toggle('text-success', !isError);
  }

  function profileStorageKey() {
    return `calendify.profile.${encodeURIComponent(username)}`;
  }

  function updateHeaderDisplayName() {
    const userNode = document.querySelector('.nom_user');
    const displayName = displayNameInput.value.trim() || username;
    if (userNode && username) {
      userNode.innerHTML = `${escapeHtml(displayName)}<i class="las la-angle-down ml-3"></i>`;
    }
  }

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  async function loadProfile() {
    const response = await fetch('./php/auth_check.php', {
      cache: 'no-store',
      credentials: 'same-origin'
    });
    if (!response.ok) {
      throw new Error(`No se pudo verificar la sesión (${response.status}).`);
    }

    const result = await response.json();
    if (!result.authenticated || !result.user) {
      throw new Error('La sesión no está autenticada.');
    }

    username = String(result.user);
    const storedProfile = localStorage.getItem(profileStorageKey());
    const profile = storedProfile ? JSON.parse(storedProfile) : {};
    if (profile !== null && (typeof profile !== 'object' || Array.isArray(profile))) {
      throw new Error('Los datos guardados del perfil no tienen un formato válido.');
    }

    const savedProfile = profile || {};
    displayNameInput.value = typeof savedProfile.displayName === 'string' && savedProfile.displayName
      ? savedProfile.displayName
      : username;
    emailInput.value = typeof savedProfile.email === 'string' ? savedProfile.email : '';
    phoneInput.value = typeof savedProfile.phone === 'string' ? savedProfile.phone : '';
    updateHeaderDisplayName();
  }

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    if (!form.reportValidity()) return;

    const profile = {
      displayName: displayNameInput.value.trim(),
      email: emailInput.value.trim(),
      phone: phoneInput.value.trim()
    };

    if (!profile.displayName) {
      displayNameInput.focus();
      setStatus('Ingresa un nombre para mostrar.', true);
      return;
    }

    try {
      localStorage.setItem(profileStorageKey(), JSON.stringify(profile));
      updateHeaderDisplayName();
      setStatus('Perfil guardado en este navegador.', false);
    } catch (error) {
      console.error('No se pudo guardar el perfil:', error);
      setStatus('No se pudo guardar el perfil en este navegador.', true);
    }
  });

  document.addEventListener('calendify:layout-ready', updateHeaderDisplayName);
  loadProfile().catch(function (error) {
    console.error('No se pudo cargar el perfil:', error);
    form.querySelectorAll('input, button').forEach(function (control) {
      control.disabled = true;
    });
    setStatus(error.message || 'No se pudo cargar el perfil.', true);
  });
})();
