(() => {
  const css = `
    .sl-care-fab{position:fixed;right:20px;bottom:20px;z-index:100000;border:0;border-radius:999px;padding:14px 18px;background:#6d28d9;color:#fff;font-weight:800;box-shadow:0 12px 32px #4c1d953d;cursor:pointer;display:flex;align-items:center;gap:9px}
    .sl-care-fab .sl-care-dot{width:9px;height:9px;border-radius:50%;background:#86efac;display:inline-block}
    .sl-care-panel{position:fixed;right:20px;bottom:82px;width:min(360px,calc(100vw - 28px));max-height:min(520px,calc(100vh - 120px));overflow:auto;background:#fff;color:#111827;border:1px solid #e5e7eb;border-radius:18px;box-shadow:0 24px 70px #11182735;z-index:100001;display:none}
    .sl-care-head{padding:17px 18px;background:#6d28d9;color:#fff;border-radius:17px 17px 0 0;display:flex;align-items:center;justify-content:space-between}
    .sl-care-head b{font-size:16px}.sl-care-head small{display:block;opacity:.85;margin-top:3px}
    .sl-care-close{border:0;background:#ffffff25;color:#fff;border-radius:8px;width:32px;height:32px;font-size:21px;cursor:pointer}
    .sl-care-body{padding:16px}.sl-care-body p{line-height:1.5;color:#475569;margin:0 0 12px}
    .sl-care-option{display:block;width:100%;text-align:left;margin:8px 0;padding:12px;border:1px solid #e2e8f0;border-radius:11px;background:#f8fafc;color:#111827;font-weight:700;cursor:pointer}
    .sl-care-answer{display:none;margin-top:12px;padding:12px;border-radius:11px;background:#f5f3ff;color:#4c1d95;line-height:1.5;white-space:pre-wrap}
    .sl-care-note{font-size:12px;color:#64748b;margin-top:12px}
    .sl-drawer-backdrop{position:fixed;inset:0;background:#0f172a66;z-index:9990;display:none}
    @media(max-width:640px){.sl-care-fab{right:14px;bottom:14px;padding:13px 15px}.sl-care-panel{right:14px;bottom:76px}}
  `;
  const style = document.createElement("style");
  style.textContent = css;
  document.head.appendChild(style);

  function cleanDashboard() {
    document.querySelectorAll(".panel.provider").forEach(el => el.remove());
  }
  cleanDashboard();
  new MutationObserver(cleanDashboard).observe(document.body, { childList: true, subtree: true });

  const fab = document.createElement("button");
  fab.className = "sl-care-fab";
  fab.type = "button";
  fab.setAttribute("aria-label", "Open SocialLift customer care");
  fab.innerHTML = '<span class="sl-care-dot"></span><span>Customer care</span><span aria-hidden="true">💬</span>';

  const panel = document.createElement("section");
  panel.className = "sl-care-panel";
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-label", "SocialLift customer care");
  panel.innerHTML = `
    <div class="sl-care-head"><div><b>SocialLift™ Customer Care</b><small>Quick help • usually instant</small></div><button class="sl-care-close" type="button" aria-label="Close customer care">×</button></div>
    <div class="sl-care-body">
      <p>Hi! 👋 What do you need help with?</p>
      <button class="sl-care-option" data-answer="account">🔐 Login or registration</button>
      <button class="sl-care-option" data-answer="orders">📦 Orders and tracking</button>
      <button class="sl-care-option" data-answer="wallet">💳 Wallet and payments</button>
      <button class="sl-care-option" data-answer="referrals">🎁 Referrals</button>
      <button class="sl-care-option" data-answer="support">✉ Contact support</button>
      <div class="sl-care-answer" id="slCareAnswer"></div>
      <div class="sl-care-note">This is an automated help menu, not a live agent.</div>
    </div>`;
  document.body.append(fab, panel);

  const answers = {
    account: "Tap Login / Register at the top of the page. Choose Register to create an account, or Sign in if you already have one. Never share your password with anyone.",
    orders: "Open Orders from the menu to check the available tools. Order placement and tracking must be tested securely before real orders are accepted.",
    wallet: "Open Wallet from the menu to view wallet options. Only confirmed transactions should affect your balance.",
    referrals: "Open Referrals from the menu. Referral tracking and rewards may still be under development.",
    support: "Open Support from the menu to see available support options. This helper is not connected to a live support agent yet."
  };
  fab.addEventListener("click", () => { panel.style.display = panel.style.display === "block" ? "none" : "block"; });
  panel.querySelector(".sl-care-close").addEventListener("click", () => { panel.style.display = "none"; });
  panel.querySelectorAll("[data-answer]").forEach(button => button.addEventListener("click", () => {
    const box = panel.querySelector("#slCareAnswer");
    box.textContent = answers[button.dataset.answer];
    box.style.display = "block";
  }));

  const sidebar = document.getElementById("sidebar");
  const menuBtn = document.getElementById("menuBtn");
  if (sidebar && menuBtn) {
    const backdrop = document.createElement("div");
    backdrop.className = "sl-drawer-backdrop";
    document.body.appendChild(backdrop);

    function drawerIsOpen() {
      return sidebar.classList.contains("open") ||
        sidebar.classList.contains("show") ||
        sidebar.classList.contains("visible") ||
        sidebar.getAttribute("aria-expanded") === "true";
    }
    function closeDrawer() {
      ["open", "show", "visible"].forEach(c => sidebar.classList.remove(c));
      sidebar.setAttribute("aria-expanded", "false");
      backdrop.style.display = "none";
      document.body.classList.remove("sl-drawer-open");
    }
    backdrop.addEventListener("click", closeDrawer);
    menuBtn.addEventListener("click", () => {
      setTimeout(() => {
        if (drawerIsOpen()) {
          backdrop.style.display = "block";
          document.body.classList.add("sl-drawer-open");
        } else closeDrawer();
      }, 0);
    });
    document.addEventListener("click", event => {
      if (!drawerIsOpen()) return;
      if (sidebar.contains(event.target) || menuBtn.contains(event.target)) return;
      closeDrawer();
    });
    sidebar.querySelectorAll(".nav").forEach(button => button.addEventListener("click", () => setTimeout(closeDrawer, 0)));
  }
})();