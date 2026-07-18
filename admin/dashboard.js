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

    const topPackagesBody = document.getElementById('topPackagesBody');
    if (topPackagesBody) {
      const topPackages = (reports.package_popularity || []).slice(0, 5);
      if (!topPackages.length) {
        topPackagesBody.innerHTML = '<tr><td colspan="3">No package analytics yet.</td></tr>';
      } else {
        topPackagesBody.innerHTML = topPackages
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

    const paymentMixList = document.getElementById('paymentMixList');
    if (paymentMixList) {
      const mix = payments.reduce(
        (acc, payment) => {
          const status = String(payment.status || '').toLowerCase();
          if (status === 'completed' || status === 'paid') acc.completed += 1;
          else if (status === 'failed') acc.failed += 1;
          else acc.pending += 1;
          return acc;
        },
        { completed: 0, pending: 0, failed: 0 }
      );

      paymentMixList.innerHTML = `
        <li class="rank-item"><span>Completed</span><strong>${mix.completed}</strong></li>
        <li class="rank-item"><span>Pending</span><strong>${mix.pending}</strong></li>
        <li class="rank-item"><span>Failed</span><strong>${mix.failed}</strong></li>
      `;
    }
  } catch (err) {
    document.getElementById('dashboardMsg').textContent = err.message;
  }
}

loadDashboard();
setInterval(loadDashboard, 15000);
