const statusEl = document.getElementById("status");
const productsEl = document.getElementById("products");
const headerShopNow = document.getElementById("header-shop-now");
const heroShopNow = document.getElementById("hero-shop-now");
const menuToggle = document.getElementById('menu-toggle');
const siteNav = document.getElementById('site-nav');

if (menuToggle && siteNav) {
  menuToggle.addEventListener('click', () => {
    const isOpen = siteNav.classList.toggle('open');
    menuToggle.setAttribute('aria-expanded', String(isOpen));
  });

  siteNav.querySelectorAll('a').forEach((link) => {
    link.addEventListener('click', () => {
      if (window.innerWidth <= 768) {
        siteNav.classList.remove('open');
        menuToggle.setAttribute('aria-expanded', 'false');
      }
    });
  });
}

const scrollToProducts = () => {
  const products = document.getElementById("products") || document.getElementById("packages");
  if (products) products.scrollIntoView({ behavior: "smooth" });
};

if (headerShopNow) headerShopNow.addEventListener("click", scrollToProducts);
if (heroShopNow) heroShopNow.addEventListener("click", scrollToProducts);

const connectButtons = document.querySelectorAll('.connect-btn, .hero button');
connectButtons.forEach((btn) => {
  btn.addEventListener('click', (e) => {
    e.preventDefault();
    scrollToProducts();
  });
});

const landingPackageButtons = document.querySelectorAll('.package-container .package-card button');
if (landingPackageButtons.length > 0) {
  landingPackageButtons.forEach((button) => {
    button.addEventListener('click', (e) => {
      e.preventDefault();

      const card = button.closest('.package-card');
      const packageName = card ? (card.querySelector('h3')?.textContent || '').trim() : '';
      const packagePrice = card ? (card.querySelector('h1')?.textContent || '').trim() : '';

      localStorage.setItem('selectedPackageName', packageName);
      localStorage.setItem('selectedPackagePrice', packagePrice);

      const token = localStorage.getItem('token');
      window.location.href = token ? 'dashboard.html' : 'login.html';
    });
  });
}

if (statusEl && productsEl) {
  statusEl.hidden = false;
  statusEl.innerText = "Loading products...";

  fetch("/api/products")
    .then(response => response.json())
    .then(products => {
      statusEl.hidden = true;

      if (!products || products.length === 0) {
        statusEl.hidden = false;
        statusEl.innerText = "No products found.";
        return;
      }

      productsEl.innerHTML = products
        .map(product => `
          <div class="card">
            <img src="${product.image}" alt="${product.name}" />
            <h2>${product.name}</h2>
            <h3>KSh ${product.price}</h3>
            <button>Buy Now</button>
          </div>
        `)
        .join("");
    })
    .catch(error => {
      statusEl.hidden = false;
      statusEl.innerText = "Could not load products.";
      console.error(error);
    });
}

// Register form handler (if present)
const registerForm = document.getElementById('registerForm');
if (registerForm) {
  registerForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fullname = document.getElementById('fullname').value.trim();
    const email = document.getElementById('email').value.trim();
    const phone = document.getElementById('phone').value.trim();
    const password = document.getElementById('password').value;

    try {
      const res = await fetch('/api/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fullname, email, phone, password })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Registration failed');
      alert('Registration successful — please login');
      window.location.href = 'login.html';
    } catch (err) {
      alert(err.message || 'Could not register');
      console.error(err);
    }
  });
}

// Login handler
const loginForm = document.getElementById('loginForm');
if (loginForm) {
  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('loginEmail').value.trim();
    const password = document.getElementById('loginPassword').value;

    try {
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Login failed');
      localStorage.setItem('token', data.token);
      localStorage.setItem('user', JSON.stringify(data.user));
      alert('Login successful');
      window.location.href = 'dashboard.html';
    } catch (err) {
      alert(err.message || 'Could not login');
      console.error(err);
    }
  });
}

const dashboardHeader = document.getElementById('welcomeMessage');
const dashboardPackages = document.getElementById('dashboardPackages');
const activePackageEl = document.getElementById('activePackage');
const logoutBtn = document.getElementById('logoutBtn');
const autoRenewToggle = document.getElementById('autoRenewToggle');
const autoRenewStatus = document.getElementById('autoRenewStatus');

if (dashboardHeader || dashboardPackages || activePackageEl) {
  const token = localStorage.getItem('token');
  const user = JSON.parse(localStorage.getItem('user') || 'null');

  if (!token || !user) {
    window.location.href = 'login.html';
  } else {
    if (dashboardHeader) {
      dashboardHeader.textContent = `Hello, ${user.fullname}`;
    }

    let paymentPollTimer = null;

    const clearPaymentPoll = () => {
      if (paymentPollTimer) {
        clearTimeout(paymentPollTimer);
        paymentPollTimer = null;
      }
    };

    const setDashboardStatus = (message, isError = false) => {
      if (!activePackageEl) return;
      const id = 'paymentStatusMessage';
      let statusBox = document.getElementById(id);
      if (!statusBox) {
        statusBox = document.createElement('div');
        statusBox.id = id;
        statusBox.style.marginTop = '12px';
        statusBox.style.padding = '10px';
        statusBox.style.borderRadius = '8px';
        statusBox.style.background = '#f3f6ff';
        activePackageEl.parentElement.appendChild(statusBox);
      }
      statusBox.style.color = isError ? '#b71c1c' : '#0b3d91';
      statusBox.textContent = message;
    };

    const pollPaymentStatus = async (checkoutRequestId) => {
      let attempts = 0;
      const maxAttempts = 8;
      const minDelayMs = 5000;
      const maxDelayMs = 20000;

      clearPaymentPoll();
      setDashboardStatus('Waiting for M-Pesa confirmation...');

      const runPoll = async () => {
        attempts += 1;
        try {
          const res = await fetch(`/api/customer/payment-status/${encodeURIComponent(checkoutRequestId)}`, {
            headers: { 'Authorization': `Bearer ${token}` }
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || 'Could not fetch payment status');

          if (data.status === 'completed') {
            clearPaymentPoll();
            setDashboardStatus(`Payment confirmed. Receipt: ${data.receipt_number || data.mpesa_receipt || 'N/A'}`);
            await loadActivePackage();
            return;
          }

          if (data.status === 'failed') {
            clearPaymentPoll();
            setDashboardStatus('Payment failed. Please try again.', true);
            return;
          }

          if (data.status === 'pending') {
            const shouldQueryMpesa = attempts === 1 || attempts % 2 === 0 || attempts === maxAttempts;

            if (shouldQueryMpesa) {
              const queryRes = await fetch('/api/mpesa/query', {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({ checkoutRequestId })
              });
              const queryData = await queryRes.json();

              if (!queryRes.ok) {
                if (queryRes.status === 429) {
                  setDashboardStatus('Waiting for confirmation. M-Pesa query is being rate-limited, retrying...');
                } else {
                  throw new Error(queryData.error || 'Could not query M-Pesa status');
                }
              } else {
                if (queryData.status === 'completed') {
                  clearPaymentPoll();
                  setDashboardStatus(`Payment confirmed. Receipt: ${queryData.payment?.receipt_number || queryData.payment?.mpesa_receipt || 'N/A'}`);
                  await loadActivePackage();
                  return;
                }

                if (queryData.status === 'failed') {
                  clearPaymentPoll();
                  setDashboardStatus('Payment failed. Please try again.', true);
                  return;
                }
              }
            }
          }

          if (attempts >= maxAttempts) {
            clearPaymentPoll();
            setDashboardStatus('Still pending after retries. Complete the STK prompt and refresh after a moment if needed.');
            return;
          }

          const nextDelayMs = Math.min(minDelayMs + (attempts * 2000), maxDelayMs);
          paymentPollTimer = setTimeout(runPoll, nextDelayMs);
        } catch (err) {
          clearPaymentPoll();
          setDashboardStatus(err.message || 'Could not poll payment status', true);
        }
      };

      paymentPollTimer = setTimeout(runPoll, minDelayMs);
    };

    const loadActivePackage = async () => {
      if (!activePackageEl) return;
      try {
        const res = await fetch('/api/customer/active-package', {
          headers: { 'Authorization': `Bearer ${token}` }
        });
        const active = await res.json();
        if (!active) {
          activePackageEl.innerHTML = '<p>No active package. Buy one above to get started.</p>';
          return;
        }
        const expires = new Date(active.expires_at);
        activePackageEl.innerHTML = `
          <h3>${active.package_name}</h3>
          <p><strong>KSh ${active.price}</strong></p>
          <p>Status: ${active.status || 'Active'}</p>
          <p>Expires: ${expires.toLocaleString()}</p>
        `;
      } catch (err) {
        activePackageEl.innerHTML = '<p>Could not load active package.</p>';
        console.error(err);
      }
    };

    const loadCustomerProfile = async () => {
      if (!autoRenewToggle) return;
      try {
        const res = await fetch('/api/customer/profile', {
          headers: { 'Authorization': `Bearer ${token}` }
        });
        const profile = await res.json();
        if (!res.ok) throw new Error(profile.error || 'Could not load profile');

        autoRenewToggle.checked = !!Number(profile.auto_renew || 0);
        if (autoRenewStatus) {
          autoRenewStatus.textContent = autoRenewToggle.checked
            ? 'Auto-renew is ON. You will get STK prompt before expiry.'
            : 'Auto-renew is OFF. You will renew manually.';
        }
      } catch (err) {
        if (autoRenewStatus) autoRenewStatus.textContent = err.message;
      }
    };

    const fetchPackages = async () => {
      if (!dashboardPackages) return;

      const normalizePhoneInput = (value) => {
        const digits = String(value || '').replace(/\D/g, '');
        if (digits.length === 10 && digits.startsWith('0')) return `254${digits.slice(1)}`;
        if (digits.length === 9 && (digits.startsWith('7') || digits.startsWith('1'))) return `254${digits}`;
        if (digits.length === 12 && digits.startsWith('254')) return digits;
        return null;
      };

      const promptForPhone = (name, price) => {
        const raw = prompt(`Enter your Safaricom number for ${name} (07..., 01..., +254..., or 254...) at KSh ${price}:`);
        if (!raw) return null;

        const normalized = normalizePhoneInput(raw);
        if (!normalized) {
          alert('Invalid phone number. Use 07XXXXXXXX, 01XXXXXXXX, or 2547XXXXXXXX.');
          return null;
        }

        return normalized;
      };

      try {
        const res = await fetch('/api/packages');
        const packages = await res.json();
        dashboardPackages.innerHTML = packages.map(pkg => `
          <div class="package-card">
            <h3>${pkg.package_name}</h3>
            <p>${pkg.description}</p>
            <p><strong>KSh ${pkg.price}</strong></p>
            <p>${pkg.duration}</p>
            <button data-id="${pkg.id}" data-price="${pkg.price}" data-name="${pkg.package_name}">Buy / Renew</button>
          </div>
        `).join('');

        dashboardPackages.querySelectorAll('button').forEach(button => {
          button.addEventListener('click', async () => {
            const packageId = button.dataset.id;
            const price = button.dataset.price;
            const name = button.dataset.name;
            const phone = promptForPhone(name, price);
            if (!phone) return;
            button.disabled = true;
            button.textContent = 'Processing...';
            try {
              const res = await fetch('/api/mpesa/stkpush', {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({ packageId, phone })
              });
              const data = await res.json();
              if (!res.ok) throw new Error(data.error || 'Payment initiation failed');
              alert(data.message);
              if (data.checkoutRequestId) {
                pollPaymentStatus(data.checkoutRequestId);
              } else {
                loadActivePackage();
              }
            } catch (err) {
              alert(err.message || 'Could not initiate payment');
              console.error(err);
            } finally {
              button.disabled = false;
              button.textContent = 'Buy / Renew';
            }
          });
        });
      } catch (err) {
        dashboardPackages.innerHTML = '<p>Could not load packages.</p>';
        console.error(err);
      }
    };

    loadActivePackage();
    fetchPackages();
    loadCustomerProfile();

    if (autoRenewToggle) {
      autoRenewToggle.addEventListener('change', async () => {
        try {
          const res = await fetch('/api/customer/auto-renew', {
            method: 'PATCH',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ auto_renew: autoRenewToggle.checked })
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || 'Could not update auto-renew');
          if (autoRenewStatus) {
            autoRenewStatus.textContent = autoRenewToggle.checked
              ? 'Auto-renew enabled successfully.'
              : 'Auto-renew disabled successfully.';
          }
        } catch (err) {
          autoRenewToggle.checked = !autoRenewToggle.checked;
          if (autoRenewStatus) autoRenewStatus.textContent = err.message;
        }
      });
    }
  }
}

if (logoutBtn) {
  logoutBtn.addEventListener('click', () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    window.location.href = 'login.html';
  });
}

