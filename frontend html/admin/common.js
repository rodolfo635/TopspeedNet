function getAdminToken() {
  return localStorage.getItem('adminToken');
}

function logoutAdmin() {
  localStorage.removeItem('adminToken');
  window.location.href = 'login.html';
}

function requireAdminAuth() {
  const token = getAdminToken();
  if (!token) {
    window.location.href = 'login.html';
    return null;
  }
  return token;
}

async function adminFetch(path, options = {}) {
  const token = requireAdminAuth();
  if (!token) throw new Error('No admin token');

  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
    ...(options.headers || {})
  };

  const res = await fetch(path, { ...options, headers });
  if (res.status === 401) {
    logoutAdmin();
    throw new Error('Session expired');
  }

  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }

  if (!res.ok) {
    const message = data && data.error ? data.error : 'Request failed';
    throw new Error(message);
  }

  return data;
}

function money(value) {
  return `KSh ${Number(value || 0).toLocaleString()}`;
}

function fmtDate(value) {
  if (!value) return '-';
  return new Date(value).toLocaleString();
}

function statusBadge(status) {
  const s = String(status || '').toLowerCase();
  if (s === 'completed' || s === 'paid' || s === 'active') return '<span class="badge ok">' + status + '</span>';
  if (s === 'failed' || s === 'suspended') return '<span class="badge fail">' + status + '</span>';
  return '<span class="badge warn">' + status + '</span>';
}

function mountSidebar(page) {
  const links = document.querySelectorAll('[data-nav]');
  links.forEach((link) => {
    if (link.getAttribute('data-nav') === page) link.classList.add('active');
  });

  const logoutBtn = document.getElementById('logoutBtn');
  if (logoutBtn) logoutBtn.addEventListener('click', logoutAdmin);
}
