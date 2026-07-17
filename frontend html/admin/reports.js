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
  } else {
    popularEl.textContent = `${popular.package_name} (${popular.purchases} purchases)`;
  }

  const renderMiniChart = (containerId, series, valueKey, formatter = (v) => String(v)) => {
    const root = document.getElementById(containerId);
    if (!root) return;

    if (!Array.isArray(series) || !series.length) {
      root.innerHTML = '<p class="message">No chart data available.</p>';
      return;
    }

    const max = Math.max(1, ...series.map((row) => Number(row[valueKey] || 0)));
    root.innerHTML = series
      .map((row) => {
        const value = Number(row[valueKey] || 0);
        const ratio = Math.max(4, Math.round((value / max) * 100));
        const label = row.date ? row.date.slice(5) : '-';
        return `
          <div class="mini-chart-row">
            <span class="mini-chart-label">${label}</span>
            <div class="mini-chart-bar-wrap">
              <div class="mini-chart-bar" style="width:${ratio}%"></div>
            </div>
            <span class="mini-chart-value">${formatter(value)}</span>
          </div>
        `;
      })
      .join('');
  };

  renderMiniChart('revenueTrendChart', reports.revenue_trend || [], 'revenue', money);
  renderMiniChart('customerGrowthChart', reports.customer_growth || [], 'new_customers');

  const packageBody = document.getElementById('packagePopularityBody');
  const packageRows = reports.package_popularity || [];
  if (packageBody) {
    if (!packageRows.length) {
      packageBody.innerHTML = '<tr><td colspan="3">No package analytics yet.</td></tr>';
    } else {
      packageBody.innerHTML = packageRows
        .map(
          (row) => `
            <tr>
              <td>${row.package_name || '-'}</td>
              <td>${row.purchases || 0}</td>
              <td>${money(row.revenue || 0)}</td>
            </tr>
          `
        )
        .join('');
    }
  }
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
