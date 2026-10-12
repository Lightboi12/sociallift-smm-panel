(() => {
  const content = document.getElementById('content');
  const title = document.getElementById('pageTitle');
  const crumb = document.getElementById('crumbTitle');
  const sidebar = document.getElementById('sidebar');
  const backdrop = document.getElementById('drawerBackdrop');

  let services = [];
  let selectedService = null;

  const MIN_TOPUP = 100;
  const MAX_TOPUP = 1000000;

  const esc = value => String(value ?? '').replace(
    /[&<>"']/g,
    c => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[c])
  );

  const money = value => '₦' +
    (Number(value || 0) / 1).toLocaleString('en-NG', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });

  const CUSTOMER_PRICE_FACTOR = 0.70;

  const customerRate = service =>
    Number(service?.rate || 0) * CUSTOMER_PRICE_FACTOR;

  async function api(url, options = {}) {
    const response = await fetch(url, {
      credentials: 'same-origin',
      ...options,
      headers: {
        ...(options.headers || {})
      }
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || 'Request failed.');
    }

    return data;
  }

  function closeDrawer() {
    sidebar?.classList.remove('open');
    backdrop?.classList.remove('visible');
    document.body.classList.remove('drawer-open');
  }

  function openDrawer() {
    sidebar?.classList.add('open');
    backdrop?.classList.add('visible');
    document.body.classList.add('drawer-open');
  }

  document.getElementById('menuBtn')?.addEventListener(
    'click',
    () => sidebar?.classList.contains('open')
      ? closeDrawer()
      : openDrawer()
  );

  document.getElementById('sidebarClose')
    ?.addEventListener('click', closeDrawer);

  backdrop?.addEventListener('click', closeDrawer);

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') closeDrawer();
  });

  async function loadServices() {
    try {
      const data = await api('/api/services');

      services = Array.isArray(data.services)
        ? data.services
        : [];

      refreshServiceControls();

      const count = document.getElementById('serviceCount');

      if (count) {
        count.textContent =
          `${services.length.toLocaleString()} services available`;
      }

      renderServices();
    } catch (error) {
      const box = document.getElementById('serviceTable');

      if (box) {
        box.innerHTML =
          '<div class="empty">Services temporarily unavailable.</div>';
      }
    }
  }

  function platformOf(service) {
    const text =
      `${service.category || ''} ${service.name || ''}`.toLowerCase();

    const platforms = [
      'Instagram', 'TikTok', 'YouTube', 'Facebook',
      'Telegram', 'X / Twitter', 'Spotify', 'Twitch',
      'Discord', 'Threads', 'LinkedIn', 'Snapchat'
    ];

    return platforms.find(platform =>
      text.includes(platform.toLowerCase().split(' / ')[0])
    ) || service.category || 'Other';
  }

  function refreshServiceControls() {
    const platform = document.getElementById('orderPlatform');
    const select = document.getElementById('orderService');

    if (!platform || !select) return;

    const previousPlatform = platform.value || 'All platforms';

    const platforms = [
      ...new Set(services.map(platformOf))
    ].sort();

    platform.innerHTML =
      '<option>All platforms</option>' +
      platforms.map(p => `<option>${esc(p)}</option>`).join('');

    if (platforms.includes(previousPlatform)) {
      platform.value = previousPlatform;
    }

    const filtered = services.filter(service =>
      platform.value === 'All platforms' ||
      platformOf(service) === platform.value
    );

    const previousService = select.value;

    select.innerHTML =
      '<option value="">Select a service</option>' +
      filtered.map(service =>
        `<option value="${esc(service.service)}">` +
        `${esc(service.name)} · ${money(customerRate(service))} / 1,000` +
        '</option>'
      ).join('');

    if (filtered.some(s => String(s.service) === previousService)) {
      select.value = previousService;
    }

    updateOrderSummary();
  }

  function getSelected() {
    return services.find(service =>
      String(service.service) ===
      String(document.getElementById('orderService')?.value)
    ) || null;
  }

  function updateOrderSummary() {
    const service = getSelected();

    const quantity = Number(
      document.getElementById('orderQuantity')?.value || 0
    );

    selectedService = service;

    const rate = customerRate(service);

    const total = quantity > 0
      ? rate * quantity / 1000
      : 0;

    const setText = (id, value) => {
      const element = document.getElementById(id);
      if (element) element.textContent = value;
    };

    setText('summaryService', service?.name || '—');

    setText(
      'summaryQuantity',
      quantity > 0 ? quantity.toLocaleString('en-NG') : '1,000'
    );

    setText('summaryRate', money(rate));
    setText('estimatedCharge', money(total));
    setText('summaryTotal', money(total));

    const input = document.getElementById('orderQuantity');

    if (input && service) {
      input.min = String(service.min || 1);
      input.max = String(service.max || 100000000);
    }
  }

  function dashboardPage() {
    content.innerHTML = `
      <section class="overview-intro">
        <p class="page-kicker">YOUR BUSINESS AT A GLANCE</p>
        <h2 class="overview-welcome">Welcome aboard ✦</h2>
        <p class="overview-subtitle">
          Manage your orders, wallet and social promotion services.
        </p>
      </section>

      <section class="overview-hero">
        <p class="overview-hero-kicker">YOUR GROWTH WORKSPACE</p>
        <h2>Grow smarter.<br><span>Manage everything.</span></h2>
        <p>
          Explore services, manage wallet activity and track orders.
        </p>
        <button class="primary-btn" data-goto="wallet">
          Open wallet →
        </button>
      </section>

      <section class="overview-stats">
        <article class="overview-stat">
          <div><small>Available balance</small>
          <strong id="dashboardBalance">₦0.00</strong></div>
        </article>

        <article class="overview-stat">
          <div><small>Total orders</small>
          <strong>0</strong></div>
        </article>

        <article class="overview-stat">
          <div><small>In progress</small>
          <strong>0</strong></div>
        </article>
      </section>

      <section class="overview-quick card">
        <h3>Quick actions</h3>
        <div class="overview-quick-grid">
          <button data-goto="neworder">＋ New order</button>
          <button data-goto="services">Browse services</button>
          <button data-goto="wallet">₦ Add funds</button>
          <button data-goto="support">Customer support</button>
        </div>
      </section>
    `;

    loadServices();
    loadWalletData();
      }
    function renderServices() {
    const box = document.getElementById('serviceTable');
    if (!box) return;

    if (!services.length) {
      box.innerHTML = '<div class="empty">No services available yet.</div>';
      return;
    }

    box.innerHTML = `
      <div class="service-list">
        ${services.map(service => `
          <article class="service-item">
            <div class="service-item-info">
              <h3>${esc(service.name || 'Social media service')}</h3>
              <p>${esc(service.category || 'Social media')}</p>
              <small>
                Min: ${esc(service.min ?? '—')} ·
                Max: ${esc(service.max ?? '—')}
              </small>
            </div>
            <div class="service-item-price">
              <strong>${money(customerRate(service))}</strong>
              <small>per 1,000</small>
              <button
                class="primary-btn"
                data-order-service="${esc(service.service)}"
              >Order</button>
            </div>
          </article>
        `).join('')}
      </div>
    `;
  }

  function servicesPage() {
    content.innerHTML = `
      <section class="page-heading">
        <h2>Services</h2>
        <p>Browse available social media services.</p>
      </section>

      <section class="card">
        <p id="serviceCount">Loading services...</p>

        <input
          id="serviceSearch"
          type="search"
          placeholder="Search services..."
        >

        <div id="serviceTable">
          <div class="empty">Loading services...</div>
        </div>
      </section>
    `;

    loadServices();

    document.getElementById('serviceSearch')
      ?.addEventListener('input', event => {
        const query = event.target.value.toLowerCase();

        const filtered = services.filter(service =>
          `${service.name || ''} ${service.category || ''}`
            .toLowerCase()
            .includes(query)
        );

        const box = document.getElementById('serviceTable');
        if (!box) return;

        const previous = services;
        services = filtered;
        renderServices();
        services = previous;
      });
  }

  async function ordersPage() {
    content.innerHTML = `
      <section class="page-heading">
        <h2>My orders</h2>
        <p>Review your order history and statuses.</p>
      </section>

      <section class="card">
        <button id="refreshOrders" class="primary-btn">
          Refresh orders
        </button>
        <div id="ordersList">Loading orders...</div>
      </section>
    `;

    async function loadOrders() {
      const box = document.getElementById('ordersList');
      if (!box) return;

      box.textContent = 'Loading orders...';

      try {
        const data = await api('/api/orders');

        const orders = Array.isArray(data.orders)
          ? data.orders
          : [];

        if (!orders.length) {
          box.innerHTML =
            '<div class="empty">No orders found yet.</div>';
          return;
        }

        box.innerHTML = `
          <div class="table-responsive">
            <table>
              <thead>
                <tr>
                  <th>Order</th>
                  <th>Service</th>
                  <th>Quantity</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                ${orders.map(order => `
                  <tr>
                    <td>${esc(order.id ?? order.order_id ?? '—')}</td>
                    <td>${esc(order.service_name ?? order.service ?? '—')}</td>
                    <td>${esc(order.quantity ?? '—')}</td>
                    <td>${esc(order.status ?? 'Pending')}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        `;
      } catch (error) {
        box.textContent =
          error.message || 'Unable to load orders.';
      }
    }

    document.getElementById('refreshOrders')
      ?.addEventListener('click', loadOrders);

    await loadOrders();
  }

  async function loadWalletData() {
    try {
      const data = await api('/api/wallet');

      const balance = Number(
        data.balance_naira ??
        (Number(data.balance_kobo || 0) / 100)
      );

      const formatted = money(balance);

      const walletBalance =
        document.getElementById('walletBalance');

      const dashboardBalance =
        document.getElementById('dashboardBalance');

      if (walletBalance) walletBalance.textContent = formatted;
      if (dashboardBalance) dashboardBalance.textContent = formatted;
    } catch (error) {
      const balance = document.getElementById('walletBalance');

      if (balance) {
        balance.textContent = 'Log in to view';
      }
    }
  }

  function walletPage() {
    content.innerHTML = `
      <section class="page-heading">
        <h2>My wallet</h2>
        <p>Manage your SocialLift wallet.</p>
      </section>

      <section class="card wallet-balance-card">
        <p>Available balance</p>
        <h2 id="walletBalance">Loading...</h2>
        <p>Currency: Nigerian Naira (NGN)</p>
      </section>

      <section class="card">
        <h3>Add funds</h3>
        <p>Minimum: ₦100 · Maximum: ₦1,000,000</p>

        <form id="walletTopupForm">
          <div class="field">
            <label for="walletAmount">Amount (NGN)</label>
            <input
              id="walletAmount"
              type="number"
              min="100"
              max="1000000"
              step="100"
              placeholder="e.g. 1000"
              required
            >
          </div>

          <div class="field">
            <label for="walletMethod">Payment method</label>
            <select id="walletMethod" required>
              <option value="paystack">Paystack</option>
            </select>
          </div>

          <button
            type="submit"
            id="walletTopupButton"
            class="primary-btn"
          >Continue to payment</button>

          <p id="walletTopupMessage" role="status"></p>
        </form>
      </section>

      <section class="card">
        <h3>Payment history</h3>
        <p>
          Your payment history section will be connected
          after the history endpoint is added.
        </p>
      </section>
    `;

    loadWalletData();

    document.getElementById('walletTopupForm')
      ?.addEventListener('submit', async event => {
        event.preventDefault();

        const amount = Number(
          document.getElementById('walletAmount')?.value
        );

        const message =
          document.getElementById('walletTopupMessage');

        const button =
          document.getElementById('walletTopupButton');

        if (!Number.isSafeInteger(amount) ||
            amount < MIN_TOPUP ||
            amount > MAX_TOPUP) {
          if (message) {
            message.textContent =
              'Enter an amount between ₦100 and ₦1,000,000.';
          }
          return;
        }

        if (message) {
          message.textContent = 'Preparing your payment...';
        }

        if (button) button.disabled = true;

        try {
          const data = await api('/api/wallet/topup', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({ amount })
          });

          if (!data.authorization_url) {
            throw new Error(
              'Payment link was not returned. Please try again.'
            );
          }

          const paymentUrl = new URL(data.authorization_url);

          if (paymentUrl.protocol !== 'https:') {
            throw new Error('Invalid payment link.');
          }

          if (message) {
            message.textContent =
              'Redirecting to secure payment...';
          }

          window.location.assign(paymentUrl.href);
        } catch (error) {
          if (message) {
            message.textContent =
              error.message || 'Unable to start payment.';
          }

          if (button) button.disabled = false;
        }
      });
            }
    function newOrderPage() {
    content.innerHTML = `
      <section class="page-heading">
        <h2>New order</h2>
        <p>Select a service and calculate your estimated cost.</p>
      </section>

      <section class="card">
        <form id="newOrderForm">
          <div class="field">
            <label for="orderPlatform">Platform</label>
            <select id="orderPlatform">
              <option>All platforms</option>
            </select>
          </div>

          <div class="field">
            <label for="orderService">Service</label>
            <select id="orderService" required>
              <option value="">Select a service</option>
            </select>
          </div>

          <div class="field">
            <label for="orderLink">Post or profile link</label>
            <input
              id="orderLink"
              type="url"
              placeholder="https://..."
              required
            >
          </div>

          <div class="field">
            <label for="orderQuantity">Quantity</label>
            <input
              id="orderQuantity"
              type="number"
              min="1"
              step="1"
              placeholder="1000"
              required
            >
          </div>

          <div class="order-summary">
            <p>Selected service: <strong id="summaryService">—</strong></p>
            <p>Quantity: <strong id="summaryQuantity">1,000</strong></p>
            <p>Rate per 1,000: <strong id="summaryRate">₦0.00</strong></p>
            <p>Estimated total: <strong id="estimatedCharge">₦0.00</strong></p>
          </div>

          <p id="orderMessage" role="status"></p>

          <button type="submit" class="primary-btn">
            Submit order
          </button>
        </form>
      </section>
    `;

    loadServices();

    document.getElementById('orderPlatform')
      ?.addEventListener('change', refreshServiceControls);

    document.getElementById('orderService')
      ?.addEventListener('change', updateOrderSummary);

    document.getElementById('orderQuantity')
      ?.addEventListener('input', updateOrderSummary);

    document.getElementById('newOrderForm')
      ?.addEventListener('submit', event => {
        event.preventDefault();

        const message = document.getElementById('orderMessage');

        if (message) {
          message.textContent =
            'Order submission is not connected in this version. ' +
            'Your wallet has not been charged.';
        }
      });
  }

  function placeholderPage(page) {
    const pages = {
      support: {
        title: 'Customer support',
        text: 'Contact the SocialLift support team for assistance.'
      },
      referrals: {
        title: 'Referrals',
        text: 'View your referral information here.'
      },
      transactions: {
        title: 'Transactions',
        text: 'Your transaction history will appear here.'
      },
      settings: {
        title: 'Settings',
        text: 'Account settings will be available here.'
      }
    };

    const item = pages[page] || {
      title: 'Coming soon',
      text: 'This section is being prepared.'
    };

    content.innerHTML = `
      <section class="page-heading">
        <h2>${esc(item.title)}</h2>
        <p>${esc(item.text)}</p>
      </section>
    `;
  }

  function showPage(page) {
    closeDrawer();

    const names = {
      dashboard: 'Dashboard',
      neworder: 'New order',
      services: 'Services',
      orders: 'Orders',
      wallet: 'Wallet',
      referrals: 'Referrals',
      transactions: 'Transactions',
      support: 'Customer support',
      settings: 'Settings'
    };

    const pageName = names[page] ? page : 'dashboard';

    if (title) title.textContent = names[pageName];
    if (crumb) crumb.textContent = names[pageName];

    document.querySelectorAll('[data-page]').forEach(item => {
      item.classList.toggle(
        'active',
        item.dataset.page === pageName
      );
    });

    switch (pageName) {
      case 'dashboard':
        dashboardPage();
        break;

      case 'neworder':
        newOrderPage();
        break;

      case 'services':
        servicesPage();
        break;

      case 'orders':
        ordersPage();
        break;

      case 'wallet':
        walletPage();
        break;

      default:
        placeholderPage(pageName);
    }

    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  document.addEventListener('click', event => {
    const navigation = event.target.closest('[data-page], [data-goto]');

    if (navigation) {
      const page =
        navigation.dataset.page || navigation.dataset.goto;

      if (page) {
        event.preventDefault();
        showPage(page);
      }

      return;
    }

    const orderButton = event.target.closest('[data-order-service]');

    if (orderButton) {
      showPage('neworder');

      setTimeout(() => {
        const select = document.getElementById('orderService');

        if (select) {
          select.value = orderButton.dataset.orderService;
          updateOrderSummary();
        }
      }, 300);
    }
  });

  async function handlePaymentReturn() {
    const params = new URLSearchParams(window.location.search);
    const reference = params.get('reference');

    if (!reference || !/^SL_[a-f0-9]{32}$/i.test(reference)) {
      return;
    }

    showPage('wallet');

    const message =
      document.getElementById('walletTopupMessage');

    if (message) {
      message.textContent = 'Verifying your payment...';
    }

    try {
      const data = await api('/api/wallet/verify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ reference })
      });

      if (message) {
        message.textContent = data.already_processed
          ? 'This payment was already verified.'
          : 'Payment verified successfully!';
      }

      await loadWalletData();
    } catch (error) {
      if (message) {
        message.textContent =
          error.message ||
          'Payment verification failed. Please contact support.';
      }
    } finally {
      params.delete('reference');
      params.delete('trxref');

      const query = params.toString();

      history.replaceState(
        {},
        '',
        window.location.pathname + (query ? '?' + query : '')
      );
    }
  }

  async function startApp() {
    document.querySelectorAll('[data-page]').forEach(item => {
      item.addEventListener('click', closeDrawer);
    });

    await handlePaymentReturn();

    if (!new URLSearchParams(window.location.search).has('reference')) {
      showPage('dashboard');
    }
  }

  startApp();
})();
