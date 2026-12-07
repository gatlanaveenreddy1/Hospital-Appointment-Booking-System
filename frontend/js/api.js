function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function showAlert(elementId, message, type = 'error') {
  const el = document.getElementById(elementId);
  if (!el) return;
  el.className = `alert alert-${type}`;
  el.innerHTML = `<span>${escapeHtml(message)}</span>`;
  el.classList.remove('hidden');
  el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function hideAlert(elementId) {
  const el = document.getElementById(elementId);
  if (!el) return;
  el.classList.add('hidden');
  el.textContent = '';
}

function getStatusBadgeClass(status) {
  const normalized = String(status || '').toLowerCase().replace(/\s+/g, '-');
  return `badge badge-${normalized}`;
}

function renderStatusBadge(status) {
  return `<span class="${getStatusBadgeClass(status)}">${escapeHtml(status)}</span>`;
}

function extractErrorMessage(data, rawText, status) {
  if (data && typeof data === 'object') {
    if (typeof data.error === 'string' && data.error.trim()) {
      return data.error;
    }
    if (data.error && typeof data.error === 'object') {
      if (typeof data.error.message === 'string' && data.error.message.trim()) {
        return data.error.message;
      }
      if (typeof data.error.error === 'string' && data.error.error.trim()) {
        return data.error.error;
      }
      if (typeof data.error.code === 'string' && data.error.code.trim()) {
        return `Server error (${data.error.code}). Please try again.`;
      }
    }
    if (typeof data.message === 'string' && data.message.trim()) {
      return data.message;
    }
  }
  if (rawText && !rawText.trim().startsWith('<')) {
    return rawText.trim().slice(0, 200);
  }
  return `Request failed with status ${status}`;
}

const TOKEN_KEYS = {
  patient: 'mahacare_token_patient',
  admin: 'mahacare_token_admin',
  doctor: 'mahacare_token_doctor'
};

function saveAuthToken(role, token) {
  try {
    if (role && token && TOKEN_KEYS[role]) {
      localStorage.setItem(TOKEN_KEYS[role], token);
    }
  } catch (_err) {
    // Ignore storage errors
  }
}

function getAuthToken(role) {
  try {
    return role && TOKEN_KEYS[role] ? localStorage.getItem(TOKEN_KEYS[role]) : null;
  } catch (_err) {
    return null;
  }
}

function clearAuthToken(role) {
  try {
    if (role && TOKEN_KEYS[role]) {
      localStorage.removeItem(TOKEN_KEYS[role]);
    } else {
      Object.values(TOKEN_KEYS).forEach((k) => localStorage.removeItem(k));
    }
  } catch (_err) {
    // Ignore storage errors
  }
}

async function apiRequest(url, options = {}) {
  const { method = 'GET', body = null, authRole = 'patient', redirectOn401 = true } = options;

  const headers = {
    Accept: 'application/json'
  };

  const token = getAuthToken(authRole);
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const fetchOptions = {
    method,
    headers,
    credentials: 'include',
    cache: 'no-store'
  };

  if (body !== null && body !== undefined) {
    headers['Content-Type'] = 'application/json';
    fetchOptions.body = JSON.stringify(body);
  }

  const response = await fetch(url, fetchOptions);
  const rawText = await response.text();
  let data = {};
  try {
    data = rawText ? JSON.parse(rawText) : {};
  } catch (_err) {
    data = {};
  }

  if (!response.ok) {
    if (response.status === 401) {
      clearAuthToken(authRole);
    }
    if (response.status === 401 && redirectOn401) {
      if (authRole === 'admin') {
        window.location.href = '/admin-login.html';
      } else if (authRole === 'doctor') {
        window.location.href = '/doctor-login.html';
      } else {
        window.location.href = '/index.html';
      }
    }
    const err = new Error(extractErrorMessage(data, rawText, response.status));
    err.status = response.status;
    err.data = data;
    throw err;
  }

  return data;
}

function initMobileNav() {
  const toggleBtn = document.getElementById('navToggle');
  const navLinks = document.getElementById('navLinks');
  if (!toggleBtn || !navLinks) return;

  toggleBtn.addEventListener('click', () => {
    navLinks.classList.toggle('open');
  });
}

function initLogoutButton(buttonId, role = 'patient') {
  const btn = document.getElementById(buttonId);
  if (!btn) return;

  btn.addEventListener('click', async () => {
    btn.disabled = true;
    try {
      await apiRequest('/logout/', {
        method: 'POST',
        body: { role },
        redirectOn401: false
      });
    } catch (_err) {
      // Proceed with redirect even if session already expired
    } finally {
      clearAuthToken(role);
      if (role === 'admin') {
        window.location.href = '/admin-login.html';
      } else if (role === 'doctor') {
        window.location.href = '/doctor-login.html';
      } else {
        window.location.href = '/index.html';
      }
    }
  });
}

function formatCurrencyINR(amount) {
  const num = Number(amount || 0);
  return `₹${num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function getTodayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

window.HospitalAPI = {
  escapeHtml,
  showAlert,
  hideAlert,
  renderStatusBadge,
  apiRequest,
  initMobileNav,
  initLogoutButton,
  getTodayIso,
  formatCurrencyINR,
  saveAuthToken,
  clearAuthToken
};

// Register Progressive Web App Service Worker
if ('serviceWorker' in navigator) {
  window.addEventListener('load', async () => {
    try {
      await navigator.serviceWorker.register('/sw.js');
    } catch (_err) {
      // Ignore registration error in unsupported contexts
    }
  });
}

// Handle PWA Install Prompt (Desktop & Mobile)
let deferredInstallPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
  const navInner = document.querySelector('.navbar-inner');
  if (!navInner || document.getElementById('pwaInstallBtn')) return;

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.id = 'pwaInstallBtn';
  btn.className = 'install-app-btn';
  btn.textContent = '+ Install App';
  btn.addEventListener('click', async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    btn.remove();
  });

  const navToggle = navInner.querySelector('.nav-toggle');
  if (navToggle) {
    navInner.insertBefore(btn, navToggle);
  } else {
    navInner.appendChild(btn);
  }
});
