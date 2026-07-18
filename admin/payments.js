async function loadPayments() {
  const status = document.getElementById('statusFilter').value;
  const customer = document.getElementById('customerFilter').value.trim();
  const query = new URLSearchParams();
  if (status) query.set('status', status);
  if (customer) query.set('customer_id', customer);

  const path = `/api/admin/payments${query.toString() ? `?${query.toString()}` : ''}`;
  const payments = await adminFetch(path);

  const tbody = document.getElementById('paymentsBody');
  tbody.innerHTML = payments
    .map(
      (p) => `
      <tr>
        <td>${p.id}</td>
        <td>${p.customer_name || '-'}</td>
        <td>${p.package_name || '-'}</td>
        <td>${money(p.amount)}</td>
        <td>${statusBadge(p.status)}</td>
        <td>${p.phone || '-'}</td>
        <td>${p.receipt_number || p.mpesa_receipt || '-'}</td>
        <td>${fmtDate(p.created_at)}</td>
      </tr>
    `
    )
    .join('');

  if (!payments.length) {
    tbody.innerHTML = '<tr><td colspan="8">No payments found.</td></tr>';
  }
}

function bindPaymentFilters() {
  document.getElementById('paymentsFilterForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    try {
      await loadPayments();
    } catch (err) {
      document.getElementById('paymentsMsg').textContent = err.message;
    }
  });
}

async function initPaymentsPage() {
  mountSidebar('payments');
  bindPaymentFilters();
  await loadPayments();
  setInterval(loadPayments, 15000);
}

initPaymentsPage();
