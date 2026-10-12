(() => {
  const content = document.getElementById('content');
  const title = document.getElementById('pageTitle');
  const crumb = document.getElementById('crumbTitle');
  const sidebar = document.getElementById('sidebar');
  const backdrop = document.getElementById('drawerBackdrop');
  let services = [];
  let selectedService = null;
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const money = value => '₦' + Number(value || 0).toLocaleString('en-NG', {minimumFractionDigits:2, maximumFractionDigits:2});
  // Temporary customer-facing discount: shows prices 30% lower than provider rates.
  // Change to 1.00 to show the raw provider rate, or set your own multiplier.
  const CUSTOMER_PRICE_FACTOR = 0.70;
  const customerRate = service => Number(service?.rate || 0) * CUSTOMER_PRICE_FACTOR;

  function closeDrawer(){sidebar.classList.remove('open');backdrop.classList.remove('visible');document.body.classList.remove('drawer-open');}
  function openDrawer(){sidebar.classList.add('open');backdrop.classList.add('visible');document.body.classList.add('drawer-open');}
  document.getElementById('menuBtn')?.addEventListener('click', () => sidebar.classList.contains('open') ? closeDrawer() : openDrawer());
  document.getElementById('sidebarClose')?.addEventListener('click', closeDrawer);
  backdrop?.addEventListener('click', closeDrawer);
  document.addEventListener('keydown', e => { if(e.key === 'Escape') closeDrawer(); });

  async function loadServices(){
    try {
      const response = await fetch('/api/services');
      const data = await response.json();
      if(!response.ok) throw new Error(data.error || 'Could not load services');
      services = Array.isArray(data.services) ? data.services : [];
      refreshServiceControls();
      const count = document.getElementById('serviceCount');
      if(count) count.textContent = `${services.length.toLocaleString()} services available`;
      const table = document.getElementById('serviceTable');
      if(table) renderServices();
    } catch(error) {
      const box = document.getElementById('serviceTable');
      if(box) box.innerHTML = '<div class="empty">Service catalogue could not load. Please try again later.</div>';
      const count = document.getElementById('serviceCount');
      if(count) count.textContent = 'Catalogue temporarily unavailable';
    }
  }

  function platformOf(service){
    const text = `${service.category || ''} ${service.name || ''}`.toLowerCase();
    const platforms = ['Instagram','TikTok','YouTube','Facebook','Telegram','X / Twitter','Spotify','Twitch','Discord','Threads','LinkedIn','Snapchat'];
    return platforms.find(p => text.includes(p.toLowerCase().split(' / ')[0])) || (service.category || 'Other');
  }
  function refreshServiceControls(){
    const platform = document.getElementById('orderPlatform');
    const service = document.getElementById('orderService');
    if(!platform || !service) return;
    const currentPlatform = platform.value || 'All platforms';
    const allPlatforms = [...new Set(services.map(platformOf))].sort((a,b)=>a.localeCompare(b));
    platform.innerHTML = '<option>All platforms</option>' + allPlatforms.map(p=>`<option>${esc(p)}</option>`).join('');
    if(allPlatforms.includes(currentPlatform)) platform.value = currentPlatform;
    const filtered = services.filter(s => platform.value === 'All platforms' || platformOf(s) === platform.value);
    const current = service.value;
    service.innerHTML = '<option value="">Select a service</option>' + filtered.map(s=>`<option value="${esc(s.service)}">${esc(s.name)} · ${money(customerRate(s))} / 1,000</option>`).join('');
    if(filtered.some(s=>String(s.service)===current)) service.value = current;
    updateOrderSummary();
  }
  function getSelected(){return services.find(s=>String(s.service)===String(document.getElementById('orderService')?.value)) || null;}
  function updateOrderSummary(){
    const s=getSelected(); const qty=Number(document.getElementById('orderQuantity')?.value || 0); selectedService=s;
    const rate=customerRate(s); const total=qty>0 && rate>=0 ? rate*qty/1000 : 0;
    const serviceName=document.getElementById('summaryService'); if(serviceName) serviceName.textContent=s?.name || '—';
    const summaryQty=document.getElementById('summaryQuantity'); if(summaryQty) summaryQty.textContent=qty>0?qty.toLocaleString('en-NG'):'1,000';
    const summaryRate=document.getElementById('summaryRate'); if(summaryRate) summaryRate.textContent=s?money(rate):money(0);
    const estimate=document.getElementById('estimatedCharge'); if(estimate) estimate.textContent=money(total);
    const totalBox=document.getElementById('summaryTotal'); if(totalBox) totalBox.textContent=money(total);
    const min=document.getElementById('orderQuantity'); if(min && s){min.min=String(s.min||1);min.max=String(s.max||100000000);min.placeholder=`Min ${s.min||1} · Max ${s.max||'—'}`;}
  }
  function orderPage(){
    content.innerHTML = `
      <p class="page-kicker">ORDER CENTER</p><h2 class="page-heading">Create a new order</h2><p class="page-subtitle">Choose a service, add your public content link and submit your order.</p>
      <div class="order-layout">
        <section class="card"><form class="order-form" id="orderForm">
          <div class="field"><label for="orderPlatform">Platform</label><select id="orderPlatform"><option>All platforms</option></select></div>
          <div class="field"><label for="orderService">Service</label><select id="orderService" required><option value="">Select a service</option></select></div>
          <div class="field"><label for="orderLink">Public post / profile URL</label><input id="orderLink" type="url" placeholder="https://..." required></div>
          <div class="field"><label for="orderQuantity">Quantity</label><input id="orderQuantity" type="number" min="1" step="1" value="1000" required></div>
          <div class="field"><label>Estimated charge</label><div class="estimate" id="estimatedCharge">₦0.00</div></div>
          <div class="order-notice"><strong>ⓘ</strong><span>Only submit links you own or have permission to promote. Delivery depends on provider availability and platform rules.</span></div>
          <button class="submit-order" type="submit">Submit order <span>→</span></button>
          <p class="form-message" id="orderMessage">Sign in to place an order.</p>
        </form></section>
        <aside class="card summary-card"><div class="summary-icon">♧</div><h2>Order summary</h2><p>Review your selection before submitting.</p>
          <div class="summary-row"><span>Service</span><strong id="summaryService">—</strong></div>
          <div class="summary-row"><span>Quantity</span><strong id="summaryQuantity">1,000</strong></div>
          <div class="summary-row"><span>Rate / 1,000</span><strong id="summaryRate">₦0.00</strong></div>
          <div class="summary-total"><span>Estimated total</span><strong id="summaryTotal">₦0.00</strong></div>
        </aside>
      </div>`;
    document.getElementById('orderPlatform').addEventListener('change', refreshServiceControls);
    document.getElementById('orderService').addEventListener('change', updateOrderSummary);
    document.getElementById('orderQuantity').addEventListener('input', updateOrderSummary);
    document.getElementById('orderForm').addEventListener('submit', e=>{
      e.preventDefault();
      const message=document.getElementById('orderMessage');
      message.textContent='Please sign in before placing an order. Order submission stays locked until customer account and payment protections are fully enabled.';
      const accountButton=document.getElementById('slAccountButton');
      if(accountButton) accountButton.click();
    });
    refreshServiceControls();
  }
  function dashboardPage(){
    content.innerHTML=`
      <section class="overview-intro">
        <p class="page-kicker">YOUR BUSINESS AT A GLANCE</p>
        <h2 class="overview-welcome">Welcome aboard <span>✦</span></h2>
        <p class="overview-subtitle">Manage social promotion orders, wallet activity and reseller tools from one workspace.</p>
      </section>
      <section class="overview-hero">
        <p class="overview-hero-kicker">YOUR GROWTH WORKSPACE</p>
        <h2>Grow smarter.<br><span>Manage everything.</span></h2>
        <p>A clean workspace for social media services, order tracking, wallet activity and reseller tools.</p>
        <button class="primary-btn overview-cta" data-goto="neworder"><span class="cta-icon">⇥</span> Create account / Sign in <span class="cta-arrow">→</span></button>
        <div class="overview-trust"><span>♢</span> Secure sign-in <i>•</i> Live order records</div>
        <div class="overview-hero-mark">ϟ</div>
      </section>
      <section class="overview-stats" aria-label="Business statistics">
        <article class="overview-stat"><div class="overview-stat-icon wallet-icon">▱</div><div><small>Available balance</small><strong>₦0.00</strong><span>Your wallet</span></div></article>
        <article class="overview-stat"><div class="overview-stat-icon orders-icon">▣</div><div><small>Total orders</small><strong>0</strong><span>All-time orders</span></div></article>
        <article class="overview-stat"><div class="overview-stat-icon progress-icon">⟳</div><div><small>In progress</small><strong>0</strong><span>Awaiting completion</span></div></article>
        <article class="overview-stat"><div class="overview-stat-icon spent-icon">↗</div><div><small>Total spent</small><strong>₦0.00</strong><span>All-time purchases</span></div></article>
      </section>
      <section class="overview-recent card">
        <div class="overview-section-head"><div><h3>Recent orders</h3><p>Your latest service activity</p></div><button class="overview-view-all" data-goto="orders">View all <span>→</span></button></div>
        <div class="overview-empty"><div class="overview-empty-icon">▤</div><strong>No orders yet</strong><p>Orders you place will appear here.</p></div>
      </section>
      <section class="overview-quick card">
        <h3>Quick actions</h3><div class="overview-quick-grid">
          <button class="overview-quick-action" data-goto="neworder"><span>＋</span><b>New order</b><small>Start a campaign</small><i>→</i></button>
          <button class="overview-quick-action" data-goto="services"><span>⬡</span><b>Browse services</b><small>Explore the catalogue</small><i>→</i></button>
          <button class="overview-quick-action" data-goto="wallet"><span>▱</span><b>Wallet</b><small>Balance and payments</small><i>→</i></button>
          <button class="overview-quick-action" data-goto="support"><span>♧</span><b>Customer support</b><small>Get help when needed</small><i>→</i></button>
        </div>
      </section>`;
    loadServices();
  }

  function servicesPage(){
    content.innerHTML=`<p class="page-kicker">SERVICE DIRECTORY</p><h2 class="page-heading">Browse services</h2><p class="page-subtitle">Search the live catalogue connected to the provider.</p><div class="catalog"><div class="catalog-head"><div><h3>Available services</h3><p id="serviceCount">Loading catalogue…</p></div><input class="search" id="serviceSearch" placeholder="Search services…" aria-label="Search services"></div><div id="serviceTable"><div class="empty">Loading services…</div></div></div>`;
    document.getElementById('serviceSearch').addEventListener('input',renderServices);renderServices();loadServices();
  }
  function renderServices(){
    const box=document.getElementById('serviceTable');if(!box)return;
    const q=(document.getElementById('serviceSearch')?.value||'').toLowerCase();
    const rows=services.filter(s=>`${s.name} ${s.category} ${s.service} ${s.type}`.toLowerCase().includes(q));
    if(!rows.length){box.innerHTML=`<div class="empty">${services.length?'No matching services found.':'No services loaded. Please check the provider connection.'}</div>`;return;}
    box.innerHTML=`<div class="table-wrap"><table><thead><tr><th>ID</th><th>Service</th><th>Category</th><th>Rate / 1,000</th><th>Min</th><th>Max</th><th>Action</th></tr></thead><tbody>${rows.map(s=>`<tr><td>${esc(s.service)}</td><td><b>${esc(s.name)}</b></td><td>${esc(s.category)}</td><td>${esc(money(customerRate(s)))}</td><td>${esc(s.min)}</td><td>${esc(s.max)}</td><td><button class="primary-btn" data-order-service="${esc(s.service)}">Select</button></td></tr>`).join('')}</tbody></table></div>`;
  }
  async function ordersPage(){
    content.innerHTML=`<p class="page-kicker">ORDER HISTORY</p><h2 class="page-heading">Track an order</h2><p class="page-subtitle">Check the current status of a provider order using its order ID.</p><div class="catalog"><form id="trackForm" style="display:flex;gap:12px;flex-wrap:wrap"><input class="search" id="trackOrderId" inputmode="numeric" placeholder="Provider order ID" required><button class="primary-btn" type="submit">Check status</button></form><div id="trackResult" style="margin-top:18px"></div><p class="muted">Saved customer order history is not yet available.</p></div>`;
    document.getElementById('trackForm').addEventListener('submit',async e=>{e.preventDefault();const out=document.getElementById('trackResult');out.textContent='Checking status…';try{const r=await fetch('/api/order-status',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({order:document.getElementById('trackOrderId').value.trim()})});const d=await r.json();if(!r.ok)throw Error(d.error||'Could not retrieve status');const s=d.status||{};out.innerHTML=`<div class="empty"><b>Order ${esc(document.getElementById('trackOrderId').value)}</b><br>Status: ${esc(s.status||'Unknown')}<br>Charge: ${esc(s.charge??'—')}<br>Start count: ${esc(s.start_count??'—')}<br>Remains: ${esc(s.remains??'—')}</div>`;}catch(err){out.textContent=err.message||'Could not retrieve status.';}});
  }
  async function walletPage(){
    content.innerHTML=`<p class="page-kicker">WALLET & PAYMENTS</p><h2 class="page-heading">Your wallet</h2><p class="page-subtitle">Manage your SocialLift balance and review deposit requests.</p>
      <section class="wallet-balance-card"><div><span>AVAILABLE BALANCE</span><strong id="walletBalance">₦0.00</strong><small id="walletAccountHint">Sign in to view your personal balance.</small></div><div class="wallet-balance-symbol">₦</div></section>
      <div class="wallet-columns"><section class="card wallet-add-card"><h3>Add funds</h3><p>Choose a payment method and enter the amount you want to add.</p>
        <form id="walletTopupForm">
  <div class="field">
    <label for="walletAmount">Amount (NGN)</label>
    <input
      id="walletAmount"
      type="number"
      min="100"
      max="1000000"
      step="100"
      placeholder="e.g. 5000"
      required
    >
  </div>
</form>
        <div class="field"><label for="walletMethod">Payment method</label><select id="walletMethod" required><option value="paystack">Paystack — card / supported methods</option><option value="flutterwave">Flutterwave — supported methods</option><option value="korapay">KoraPay — card / bank transfer</option><option value="bank_transfer">Bank transfer — manual review</option></select></div>
        <div class="wallet-method-note" id="walletMethodNote">Paystack checkout will be available after the payment keys and server-side verification are configured.</div>
        <button class="submit-order" type="submit">Create deposit request <span>→</span></button><div class="wallet-message" id="walletMessage" role="status"></div></form>
      </section><section class="card wallet-safety-card"><div class="wallet-safe-icon">♢</div><h3>Secure deposits</h3><p>Funds are added only after a payment is verified or a bank transfer is manually confirmed. Never share your PIN or banking password.</p><div class="wallet-method-row"><b>Paystack</b><span>Needs setup</span></div><div class="wallet-method-row"><b>Flutterwave</b><span>Needs setup</span></div><div class="wallet-method-row"><b>KoraPay</b><span>Needs setup</span></div><div class="wallet-method-row"><b>Bank transfer</b><span>Manual review</span></div></section></div>
      <section class="card wallet-history-card"><div class="wallet-history-head"><div><h3>Deposit history</h3><p>Your latest deposit requests and their statuses.</p></div><button class="wallet-refresh" id="walletRefresh" type="button">Refresh ↻</button></div><div id="walletHistory" class="wallet-history-list"><div class="empty">Sign in to view your deposit history.</div></div></section>`;
    const method=document.getElementById('walletMethod'),note=document.getElementById('walletMethodNote');
    const notes={paystack:'Paystack checkout is not live until your secret key and verified callback/webhook are configured.',flutterwave:'Flutterwave checkout is not live until your secret key and verified callback/webhook are configured.',korapay:'KoraPay checkout is not live yet. Configure server-side KoraPay checkout and verify the transaction before crediting funds.',bank_transfer:'Bank transfer requests stay pending until your team verifies the transfer. Add your bank details after configuring them securely.'};
    method.addEventListener('change',()=>note.textContent=notes[method.value]);
    document.getElementById('walletTopupForm').addEventListener('submit',async e=>{e.preventDefault();const out=document.getElementById('walletMessage');out.textContent='Creating request…';try{const res=await fetch('/api/wallet/topup',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({amount:Number(document.getElementById('walletAmount').value),method:method.value})});const data=await res.json();if(!res.ok)throw Error(data.error||'Could not create request. Please sign in.');out.textContent=data.message||'Deposit request created and is pending verification.';await loadWalletData();}catch(err){out.textContent=err.message||'Could not create deposit request.';}});
    document.getElementById('walletRefresh').addEventListener('click',loadWalletData);await loadWalletData();
  }
  async function loadWalletData(){
    const balance=document.getElementById('walletBalance'),hint=document.getElementById('walletAccountHint'),history=document.getElementById('walletHistory');if(!balance)return;
    try{const res=await fetch('/api/wallet');const data=await res.json();if(!res.ok)throw Error(data.error||'Sign in to view wallet.');balance.textContent=money(data.balance);hint.textContent='Your personal SocialLift wallet';const rows=Array.isArray(data.topups)?data.topups:[];history.innerHTML=rows.length?rows.map(x=>`<div class="wallet-history-item"><div class="wallet-history-icon">↗</div><div class="wallet-history-details"><b>Wallet deposit · ${esc(x.method_label||x.method)}</b><small>${esc(new Date(x.created_at).toLocaleString())} · Ref: ${esc(x.reference)}</small></div><strong>${money(x.amount)}</strong><span class="wallet-status status-${esc(x.status)}">${esc(x.status)}</span></div>`).join(''):'<div class="empty">No deposit requests yet.</div>';
    }catch(err){balance.textContent='—';hint.textContent='Please sign in to access your wallet.';history.innerHTML='<div class="empty">Sign in to view your personal balance and deposit history.</div>';}
  }
  function placeholderPage(page){const info={referrals:['Referrals','Referral links and reward tracking will appear here after the referral system is connected.'],support:['Support center','Use the customer care chat at the bottom-right for quick answers. Live support tickets are not connected yet.'],reseller:['Reseller API','Reseller API access is not enabled yet. API keys must be secured before this feature goes live.']};const [heading,desc]=info[page]||['Overview','Welcome to SocialLift™.'];content.innerHTML=`<p class="page-kicker">WORKSPACE</p><h2 class="page-heading">${heading}</h2><p class="page-subtitle">${desc}</p><div class="catalog"><h3>${heading}</h3><p>${desc}</p><div class="empty">This section is currently in preview mode.</div></div>`;}
  function showPage(page){
    const labels={dashboard:'Overview',neworder:'New order',services:'Services',orders:'Orders',wallet:'Wallet',referrals:'Referrals',support:'Support',reseller:'Reseller API'};
    document.querySelectorAll('.nav').forEach(b=>b.classList.toggle('active',b.dataset.page===page));
    title.textContent=labels[page]||'Overview';crumb.textContent=labels[page]||'Overview';closeDrawer();
    if(page==='dashboard')dashboardPage();else if(page==='neworder')orderPage();else if(page==='services')servicesPage();else if(page==='orders')ordersPage();else if(page==='wallet')walletPage();else placeholderPage(page);
  }
  document.addEventListener('click',e=>{
    const nav=e.target.closest('[data-page]');if(nav){e.preventDefault();showPage(nav.dataset.page);return;}
    const go=e.target.closest('[data-goto]');if(go){e.preventDefault();showPage(go.dataset.goto);return;}
    const order=e.target.closest('[data-order-service]');if(order){showPage('dashboard');setTimeout(()=>{const select=document.getElementById('orderService');if(select){select.value=order.dataset.orderService;updateOrderSummary();}},0);}
  });
  showPage('dashboard');
})();
