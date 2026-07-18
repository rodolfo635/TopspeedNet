let customersCache = [];

async function loadCustomers(search = '') {
  const query = search ? `?search=${encodeURIComponent(search)}` : '';
  customersCache = await adminFetch(`/api/admin/customers${query}`);

  const tbody = document.getElementById('customersBody');
  tbody.innerHTML = customersCache
    .map(
      (c) => `
      <tr>
        <td>${c.fullname}</td>
        <td>${c.email}</td>
        <td>${c.phone}</td>
        <td>${statusBadge(c.status)}</td>
        <td>${c.active_package_name || '-'}</td>
        <td>${fmtDate(c.active_package_expires_at)}</td>
        <td>
          <button class="${c.status === 'active' ? 'warn' : 'primary'}" data-toggle="${c.id}" data-status="${c.status}">
            ${c.status === 'active' ? 'Suspend' : 'Reactivate'}
          </button>
        </td>
      </tr>
    `
    )
    .join('');

  if (!customersCache.length) {
    tbody.innerHTML = '<tr><td colspan="7">No customers found.</td></tr>';
  }
}

function bindCustomerActions() {
  document.getElementById('searchForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    const term = document.getElementById('searchTerm').value.trim();
    try {
      await loadCustomers(term);
      document.getElementById('customersMsg').textContent = `Showing results for: ${term || 'all'}`;
    } catch (err) {
      document.getElementById('customersMsg').textContent = err.message;
    }
  });

  document.getElementById('customersBody').addEventListener('click', async (event) => {
    const id = event.target.getAttribute('data-toggle');
    if (!id) return;

    const current = event.target.getAttribute('data-status');
    const nextStatus = current === 'active' ? 'suspended' : 'active';

    try {
      await adminFetch(`/api/admin/customers/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus })
      });
      await loadCustomers(document.getElementById('searchTerm').value.trim());
    } catch (err) {
      document.getElementById('customersMsg').textContent = err.message;
    }
  });
}

async function initCustomersPage() {
  mountSidebar('customers');
  bindCustomerActions();
  await loadCustomers('');
}

initCustomersPage();
