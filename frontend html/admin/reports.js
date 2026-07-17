async function loadReports() {
  const reports = await adminFetch('/api/admin/reports');

  document.getElementById('dailyRevenue').textContent = money(reports.daily_revenue);
  document.getElementById('weeklyRevenue').textContent = money(reports.weekly_revenue);
  document.getElementById('monthlyRevenue').textContent = money(reports.monthly_revenue);
  document.getElementById('totalCustomers').textContent = String(reports.total_customers || 0);
  document.getElementById('activeCustomers').textContent = String(reports.active_customers || 0);

  const popular = reports.most_popular_package;
  const popularEl = document.getElementById('popularPackage');
  if (!popular) {
    popularEl.textContent = 'No completed payments yet.';
    return;
  }

  popularEl.textContent = `${popular.package_name} (${popular.purchases} purchases)`;
}

async function initReportsPage() {
  mountSidebar('reports');
  try {
    await loadReports();
  } catch (err) {
    document.getElementById('reportsMsg').textContent = err.message;
  }
}

initReportsPage();
