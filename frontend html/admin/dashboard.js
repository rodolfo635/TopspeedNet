async function loadDashboard() {
  mountSidebar('dashboard');

  try {
    const [customers, reports, payments] = await Promise.all([
      adminFetch('/api/admin/customers'),
      adminFetch('/api/admin/reports'),
      adminFetch('/api/admin/payments')
    ]);

    const activeCount = Number(reports.active_customers || customers.filter((c) => c.active_package_expires_at).length);

    document.getElementById('totalCustomers').textContent = String(reports.total_customers || customers.length);
    document.getElementById('activePackages').textContent = String(activeCount);
    document.getElementById('todaySales').textContent = money(reports.daily_revenue);
    document.getElementById('monthlyRevenue').textContent = money(reports.monthly_revenue);

    const recent = payments.slice(0, 8);
    const tbody = document.getElementById('recentPaymentsBody');
    tbody.innerHTML = recent
      .map(
        (p) => `
        <tr>
          <td>${p.customer_name || '-'}</td>
          <td>${p.package_name || '-'}</td>
          <td>${money(p.amount)}</td>
          <td>${statusBadge(p.status)}</td>
          <td>${p.receipt_number || p.mpesa_receipt || '-'}</td>
          <td>${fmtDate(p.created_at)}</td>
        </tr>
      `
      )
      .join('');

    if (!recent.length) {
      tbody.innerHTML = '<tr><td colspan="6">No payments yet.</td></tr>';
    }
  } catch (err) {
    document.getElementById('dashboardMsg').textContent = err.message;
  }
}

loadDashboard();
setInterval(loadDashboard, 15000);
