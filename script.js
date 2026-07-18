// Wait for DOM to be ready before setting up listeners
function initializeApp() {
  // Menu Toggle
  const menuToggle = document.getElementById('menu-toggle');
  const siteNav = document.getElementById('site-nav');

  if (menuToggle && siteNav) {
    menuToggle.addEventListener('click', () => {
      const isOpen = siteNav.classList.toggle('open');
      menuToggle.setAttribute('aria-expanded', String(isOpen));
    });

    siteNav.querySelectorAll('a').forEach((link) => {
      link.addEventListener('click', () => {
        if (window.innerWidth <= 1024) {
          siteNav.classList.remove('open');
          menuToggle.setAttribute('aria-expanded', 'false');
        }
      });
    });
  }

  // API Configuration
  const statusEl = document.getElementById("status");
  const productsEl = document.getElementById("products");

  const API_BASE_URL =
    window.__CONFIG__?.API_BASE_URL ||
    (window.location.hostname.includes('github.io')
      ? 'https://topspeednet-api.onrender.com'
      : 'http://localhost:3000');

  const API_BASE = String(API_BASE_URL).replace(/\/$/, '');

  function apiUrl(path) {
    const normalized = path.startsWith('/') ? path : `/${path}`;
    return `${API_BASE}${normalized}`;
  }

  // Smooth Scroll to Products
  const scrollToProducts = () => {
    const products = document.getElementById("products") || document.getElementById("packages");
    if (products) products.scrollIntoView({ behavior: "smooth" });
  };

  const connectButtons = document.querySelectorAll('.connect-btn, .hero button');
  connectButtons.forEach((btn) => {
    if (btn.textContent.includes('Connected')) {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        scrollToProducts();
      });
    }
  });

  // Animated Counter
  function animateCounter(element) {
    const target = parseInt(element.getAttribute('data-count'));
    const duration = 2000;
    const increment = target / (duration / 50);
    let current = 0;

    const updateCounter = () => {
      current += increment;
      if (current < target) {
        element.textContent = Math.floor(current).toLocaleString();
        requestAnimationFrame(updateCounter);
      } else {
        element.textContent = target.toLocaleString();
      }
    };

    updateCounter();
  }

  // Intersection Observer for counters
  const counterObserver = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting && !entry.target.dataset.animated) {
        entry.target.dataset.animated = 'true';
        animateCounter(entry.target);
      }
    });
  }, { threshold: 0.5 });

  document.querySelectorAll('.stat-number').forEach(el => {
    counterObserver.observe(el);
  });

  // FAQ Accordion with event delegation
  const faqContainer = document.querySelector('.faq-container');
  if (faqContainer) {
    faqContainer.addEventListener('click', function(e) {
      const faqQuestion = e.target.closest('.faq-question');
      if (!faqQuestion) return;
      
      e.preventDefault();
      e.stopPropagation();
      
      const faqItem = faqQuestion.closest('.faq-item');
      if (!faqItem) return;

      // Close all other items
      document.querySelectorAll('.faq-item.active').forEach(item => {
        if (item !== faqItem) {
          item.classList.remove('active');
        }
      });

      // Toggle current item
      faqItem.classList.toggle('active');
    });
  }

  // Scroll Animation for Services
  const cards = document.querySelectorAll('.service-card, .testimonial-card, .package-card');
  
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.style.animation = 'fadeInUp 0.8s ease-out';
      }
    });
  }, { threshold: 0.1 });

  cards.forEach(card => observer.observe(card));

  // Package Selection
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

  // Load Products from API
  if (statusEl && productsEl) {
    statusEl.hidden = false;
    statusEl.innerText = "Loading products...";

    fetch(apiUrl('/api/products'))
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
              <img src="${product.image}" alt="${product.name}" loading="lazy" />
              <h2>${product.name}</h2>
              <h3>KSh ${product.price}</h3>
              <button class="btn btn-primary">Buy Now</button>
            </div>
          `)
          .join("");
          
        // Add click handlers to product buttons
        document.querySelectorAll('#products .card button').forEach(btn => {
          btn.addEventListener('click', (e) => {
            e.preventDefault();
            const card = btn.closest('.card');
            const packageName = card ? (card.querySelector('h2')?.textContent || '').trim() : '';
            const packagePrice = card ? (card.querySelector('h3')?.textContent || '').trim() : '';

            localStorage.setItem('selectedPackageName', packageName);
            localStorage.setItem('selectedPackagePrice', packagePrice);

            const token = localStorage.getItem('token');
            window.location.href = token ? 'dashboard.html' : 'login.html';
          });
        });
      })
      .catch(error => {
        statusEl.hidden = false;
        statusEl.innerText = "Could not load products.";
        console.error('Error loading products:', error);
      });
  }

  // Contact Form Submission
  const contactForm = document.querySelector('.contact-form');
  if (contactForm) {
    contactForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      
      const formData = new FormData(contactForm);
      const data = {
        name: formData.get('name') || '',
        email: formData.get('email') || '',
        phone: formData.get('phone') || '',
        message: formData.get('message') || ''
      };

      try {
        const response = await fetch(apiUrl('/api/contact'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data)
        });

        if (response.ok) {
          alert('Thank you for your message! We will get back to you soon.');
          contactForm.reset();
        } else {
          alert('Error sending message. Please try again.');
        }
      } catch (error) {
        console.error('Error:', error);
        alert('Error sending message. Please try again.');
      }
    });
  }

  // Lazy load images
  if ('IntersectionObserver' in window) {
    const imageObserver = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          const img = entry.target;
          if (img.dataset.src) {
            img.src = img.dataset.src;
            img.removeAttribute('data-src');
          }
          imageObserver.unobserve(img);
        }
      });
    });

    document.querySelectorAll('img[data-src]').forEach(img => imageObserver.observe(img));
  }
}

// Initialize when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initializeApp);
} else {
  initializeApp();
}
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
      const res = await fetch(apiUrl('/api/register'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fullname, email, phone, password })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Registration failed');
      alert(data.message || 'Registration successful. Please verify your email before using all features.');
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
      const res = await fetch(apiUrl('/api/login'), {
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
const customerProfileForm = document.getElementById('customerProfileForm');
const profileFullname = document.getElementById('profileFullname');
const profileEmail = document.getElementById('profileEmail');
const profilePhone = document.getElementById('profilePhone');
const profileStatus = document.getElementById('profileStatus');
const changePasswordForm = document.getElementById('changePasswordForm');
const currentPasswordInput = document.getElementById('currentPassword');
const newPasswordInput = document.getElementById('newPassword');
const confirmPasswordInput = document.getElementById('confirmPassword');
const passwordStatus = document.getElementById('passwordStatus');
const paymentHistoryEl = document.getElementById('paymentHistory');
const emailVerificationBanner = document.getElementById('emailVerificationBanner');
const emailVerificationText = document.getElementById('emailVerificationText');
const sendVerificationBtn = document.getElementById('sendVerificationBtn');
const resendVerificationBtn = document.getElementById('resendVerificationBtn');
const verifyEmailStatus = document.getElementById('verifyEmailStatus');
const goToLoginBtn = document.getElementById('goToLoginBtn');
const goToDashboardBtn = document.getElementById('goToDashboardBtn');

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
          const res = await fetch(apiUrl(`/api/customer/payment-status/${encodeURIComponent(checkoutRequestId)}`), {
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
              const queryRes = await fetch(apiUrl('/api/mpesa/query'), {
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
        const res = await fetch(apiUrl('/api/customer/active-package'), {
          headers: { 'Authorization': `Bearer ${token}` }
        });
        const active = await res.json();
        if (!active) {
          activePackageEl.innerHTML = '<p>No active package. Buy one above to get started.</p>';
          return;
        }

        const expires = new Date(active.expires_at);
        const now = Date.now();
        const msRemaining = Math.max(0, expires.getTime() - now);
        const totalHours = Math.floor(msRemaining / (1000 * 60 * 60));
        const days = Math.floor(totalHours / 24);
        const hours = totalHours % 24;
        const remainingLabel = days > 0 ? `${days} day(s) ${hours} hour(s)` : `${hours} hour(s)`;

        activePackageEl.innerHTML = `
          <h3>${active.package_name}</h3>
          <p><strong>KSh ${active.price}</strong></p>
          <p>Status: ${active.status || 'Active'}</p>
          <p>Remaining: ${remainingLabel}</p>
          <p>Expires: ${expires.toLocaleString()}</p>
        `;
      } catch (err) {
        activePackageEl.innerHTML = '<p>Could not load active package.</p>';
        console.error(err);
      }
    };

    const loadPaymentHistory = async () => {
      if (!paymentHistoryEl) return;

      try {
        const res = await fetch(apiUrl('/api/customer/payments?limit=10'), {
          headers: { 'Authorization': `Bearer ${token}` }
        });
        const payments = await res.json();
        if (!res.ok) throw new Error(payments.error || 'Could not load payment history');

        if (!Array.isArray(payments) || payments.length === 0) {
          paymentHistoryEl.innerHTML = '<p>No payment history yet.</p>';
          return;
        }

        paymentHistoryEl.innerHTML = `
          <ul class="payment-history-list">
            ${payments.map((payment) => {
              const receipt = payment.receipt_number || payment.mpesa_receipt || 'Pending';
              const dateLabel = new Date(payment.created_at).toLocaleString();
              return `
                <li class="payment-history-item">
                  <strong>${payment.package_name || 'Package'} - KSh ${payment.amount}</strong>
                  <div class="payment-history-meta">Status: ${payment.status} | Receipt: ${receipt}</div>
                  <div class="payment-history-meta">Date: ${dateLabel}</div>
                </li>
              `;
            }).join('')}
          </ul>
        `;
      } catch (err) {
        paymentHistoryEl.innerHTML = `<p>${err.message || 'Could not load payment history.'}</p>`;
      }
    };

    const loadCustomerProfile = async () => {
      if (!autoRenewToggle && !customerProfileForm) return;
      try {
        const res = await fetch(apiUrl('/api/customer/profile'), {
          headers: { 'Authorization': `Bearer ${token}` }
        });
        const profile = await res.json();
        if (!res.ok) throw new Error(profile.error || 'Could not load profile');

        if (autoRenewToggle) autoRenewToggle.checked = !!Number(profile.auto_renew || 0);
        if (profileFullname) profileFullname.value = profile.fullname || '';
        if (profileEmail) profileEmail.value = profile.email || '';
        if (profilePhone) profilePhone.value = profile.phone || '';

        localStorage.setItem('user', JSON.stringify({
          ...(JSON.parse(localStorage.getItem('user') || '{}')),
          fullname: profile.fullname,
          email: profile.email,
          email_verified: !!Number(profile.email_verified || 0)
        }));
        if (dashboardHeader) dashboardHeader.textContent = `Hello, ${profile.fullname || user.fullname}`;

        if (emailVerificationBanner && emailVerificationText) {
          const verified = !!Number(profile.email_verified || 0);
          emailVerificationBanner.hidden = false;
          if (verified) {
            emailVerificationText.textContent = 'Email Verified';
            if (sendVerificationBtn) sendVerificationBtn.hidden = true;
            if (resendVerificationBtn) resendVerificationBtn.hidden = true;
          } else {
            emailVerificationText.textContent = 'Your email is not verified.';
            if (sendVerificationBtn) sendVerificationBtn.hidden = false;
            if (resendVerificationBtn) resendVerificationBtn.hidden = false;
          }
        }

        if (autoRenewStatus) {
          autoRenewStatus.textContent = autoRenewToggle.checked
            ? 'Auto-renew is ON. You will get STK prompt before expiry.'
            : 'Auto-renew is OFF. You will renew manually.';
        }
        if (profileStatus) profileStatus.textContent = 'Profile loaded.';
      } catch (err) {
        if (autoRenewStatus) autoRenewStatus.textContent = err.message;
        if (profileStatus) profileStatus.textContent = err.message;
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
        const res = await fetch(apiUrl('/api/packages'));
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
              const res = await fetch(apiUrl('/api/mpesa/stkpush'), {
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
                loadPaymentHistory();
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
    loadPaymentHistory();
    fetchPackages();
    loadCustomerProfile();

    if (customerProfileForm) {
      customerProfileForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!profileFullname || !profileEmail || !profilePhone) return;

        try {
          const res = await fetch(apiUrl('/api/customer/profile'), {
            method: 'PATCH',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({
              fullname: profileFullname.value.trim(),
              email: profileEmail.value.trim(),
              phone: profilePhone.value.trim()
            })
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || 'Could not update profile');

          if (profileStatus) profileStatus.textContent = data.message || 'Profile updated.';
          await loadCustomerProfile();
        } catch (err) {
          if (profileStatus) profileStatus.textContent = err.message || 'Could not update profile';
        }
      });
    }

    if (changePasswordForm) {
      changePasswordForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!currentPasswordInput || !newPasswordInput || !confirmPasswordInput) return;

        if (newPasswordInput.value.length < 8) {
          if (passwordStatus) passwordStatus.textContent = 'New password must be at least 8 characters.';
          return;
        }

        if (newPasswordInput.value !== confirmPasswordInput.value) {
          if (passwordStatus) passwordStatus.textContent = 'New password and confirmation do not match.';
          return;
        }

        try {
          const res = await fetch(apiUrl('/api/customer/change-password'), {
            method: 'PATCH',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({
              currentPassword: currentPasswordInput.value,
              newPassword: newPasswordInput.value,
              confirmPassword: confirmPasswordInput.value
            })
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || 'Could not change password');

          changePasswordForm.reset();
          if (passwordStatus) passwordStatus.textContent = data.message || 'Password updated.';
        } catch (err) {
          if (passwordStatus) passwordStatus.textContent = err.message || 'Could not change password';
        }
      });
    }

    if (autoRenewToggle) {
      autoRenewToggle.addEventListener('change', async () => {
        try {
          const res = await fetch(apiUrl('/api/customer/auto-renew'), {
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

    if (sendVerificationBtn) {
      sendVerificationBtn.addEventListener('click', async () => {
        try {
          const res = await fetch(apiUrl('/api/email/send-verification'), {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${token}`
            }
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || 'Could not send verification email');
          if (emailVerificationText) emailVerificationText.textContent = data.message || 'Verification email sent.';
        } catch (err) {
          if (emailVerificationText) emailVerificationText.textContent = err.message || 'Could not send verification email';
        }
      });
    }

    if (resendVerificationBtn) {
      resendVerificationBtn.addEventListener('click', async () => {
        try {
          const res = await fetch(apiUrl('/api/email/resend'), {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${token}`
            }
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || 'Could not resend verification email');
          if (emailVerificationText) emailVerificationText.textContent = data.message || 'Verification email resent.';
        } catch (err) {
          if (emailVerificationText) emailVerificationText.textContent = err.message || 'Could not resend verification email';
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

if (verifyEmailStatus) {
  const params = new URLSearchParams(window.location.search);
  const token = params.get('token');

  const runVerification = async () => {
    if (!token) {
      verifyEmailStatus.textContent = 'Missing verification token. Open the link from your email.';
      return;
    }

    try {
      const res = await fetch(apiUrl(`/api/email/verify/${encodeURIComponent(token)}`));
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Verification failed');

      const user = JSON.parse(localStorage.getItem('user') || '{}');
      localStorage.setItem('user', JSON.stringify({ ...user, email_verified: true }));
      verifyEmailStatus.textContent = data.message || 'Email verified successfully.';
    } catch (err) {
      verifyEmailStatus.textContent = err.message || 'Could not verify email.';
    }
  };

  runVerification();
}

if (goToLoginBtn) {
  goToLoginBtn.addEventListener('click', () => {
    window.location.href = 'login.html';
  });
}

if (goToDashboardBtn) {
  goToDashboardBtn.addEventListener('click', () => {
    window.location.href = 'dashboard.html';
  });
}

