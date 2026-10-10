(() => {
  let currentUser = null;
  let mode = "login";

  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));

  async function request(url, options = {}) {
    const response = await fetch(url, {
      credentials: "same-origin",
      ...options,
      headers: {
        ...(options.headers || {}),
        ...(options.body ? { "Content-Type": "application/json" } : {})
      }
    });

    let data;
    try {
      data = await response.json();
    } catch {
      throw new Error("The server returned an unreadable response.");
    }

    if (!response.ok) {
      throw new Error(data.error || data.message || `Request failed (${response.status}).`);
    }
    return data;
  }

  function captureReferralCode() {
    try {
      const code = new URLSearchParams(location.search).get("ref");
      if (code && /^[A-Za-z0-9_-]{3,32}$/.test(code)) {
        sessionStorage.setItem("sociallift_referral_code", code.toUpperCase());
      }
    } catch (error) {
      console.warn("Could not save referral code:", error);
    }
  }

  function getReferralCode() {
    try {
      const code = new URLSearchParams(location.search).get("ref");
      if (code && /^[A-Za-z0-9_-]{3,32}$/.test(code)) {
        sessionStorage.setItem("sociallift_referral_code", code.toUpperCase());
      }
      return (sessionStorage.getItem("sociallift_referral_code") || "").trim().toUpperCase();
    } catch {
      return "";
    }
  }

  function refreshPill() {
    const pill = document.querySelector(".user-pill");
    if (!pill) return;

    if (currentUser) {
      const name = currentUser.username || currentUser.name || currentUser.email || "Customer";
      pill.innerHTML = `
        <span class="avatar">${esc(name.trim().charAt(0).toUpperCase() || "C")}</span>
        <span><b>${esc(name)}</b><small>Signed in</small></span>
        <button type="button" id="slAccountButton" class="sl-account-btn">Account</button>`;
    } else {
      pill.innerHTML = `
        <span class="avatar">A</span>
        <span><b>Guest</b><small>Not signed in</small></span>
        <button type="button" id="slAccountButton" class="sl-account-btn">Login / Register</button>`;
    }
  }

  function installModal() {
    if (document.getElementById("slAuthModal")) return;

    const style = document.createElement("style");
    style.textContent = `
      .user-pill{gap:10px;flex-wrap:wrap}
      .sl-account-btn{border:0;border-radius:10px;padding:9px 12px;background:#6d28d9;color:white;font-weight:700;cursor:pointer}
      .sl-overlay{position:fixed;inset:0;z-index:99999;display:none;align-items:center;justify-content:center;padding:16px;background:rgba(15,23,42,.65);overflow:auto}
      .sl-card{box-sizing:border-box;width:min(100%,440px);padding:24px;background:#fff;color:#111827;border-radius:20px;box-shadow:0 24px 70px #0003}
      .sl-card h2{margin:0 0 8px;font-size:25px}
      .sl-card p{color:#64748b;line-height:1.5}
      .sl-label{display:block;margin:14px 0 6px;font-weight:700;font-size:14px}
      .sl-input{display:block;width:100%;box-sizing:border-box;padding:12px;border:1px solid #cbd5e1;border-radius:10px;font:inherit}
      .sl-submit{width:100%;margin-top:18px;padding:13px;border:0;border-radius:11px;background:#6d28d9;color:white;font-weight:800;cursor:pointer}
      .sl-submit:disabled{opacity:.6}
      .sl-close{float:right;border:0;border-radius:9px;width:34px;height:34px;background:#f1f5f9;font-size:18px;cursor:pointer}
      .sl-switch{border:0;background:transparent;color:#6d28d9;font-weight:700;padding:10px 0;cursor:pointer}
      .sl-message{display:none;margin-top:12px;padding:10px;border-radius:9px;overflow-wrap:anywhere}
      .sl-message.error{display:block;background:#fef2f2;color:#991b1b}
      .sl-message.success{display:block;background:#f0fdf4;color:#166534}
      @media(max-width:520px){.sl-card{padding:19px}}
    `;
    document.head.appendChild(style);

    const overlay = document.createElement("div");
    overlay.id = "slAuthModal";
    overlay.className = "sl-overlay";

    overlay.innerHTML = `
      <section class="sl-card" role="dialog" aria-modal="true" aria-labelledby="slAuthTitle">
        <button type="button" id="slAuthClose" class="sl-close" aria-label="Close">×</button>
        <p style="color:#6d28d9;font-weight:800;letter-spacing:.12em">SOCIALLIFT™ ACCOUNT</p>
        <h2 id="slAuthTitle">Welcome back</h2>
        <p id="slAuthDescription">Sign in to your account.</p>

        <form id="slAuthForm">
          <div id="slNameWrap" hidden>
            <label class="sl-label" for="slName">Username</label>
            <input class="sl-input" id="slName" name="username"
              autocomplete="username" minlength="3" maxlength="24"
              pattern="[A-Za-z0-9_.-]{3,24}"
              title="3–24 characters: letters, numbers, underscore, dot, or hyphen">
          </div>

          <label class="sl-label" for="slEmail">Email address</label>
          <input class="sl-input" id="slEmail" name="email" type="email"
            autocomplete="email" maxlength="254" required>

          <label class="sl-label" for="slPassword">Password</label>
          <input class="sl-input" id="slPassword" name="password" type="password"
            minlength="10" maxlength="128" autocomplete="current-password" required>

          <div id="slAuthMessage" class="sl-message" role="status" aria-live="polite"></div>
          <button id="slAuthSubmit" class="sl-submit" type="submit">Sign in</button>
        </form>

        <button type="button" id="slAuthSwitch" class="sl-switch">Need an account? Register</button>
        <button type="button" id="slAuthLogout" class="sl-switch" hidden>Sign out</button>
        <p style="font-size:12px;margin-bottom:0">Creating an account does not add funds or enable orders.</p>
      </section>`;

    document.body.appendChild(overlay);

    document.getElementById("slAuthClose").onclick = closeModal;

    overlay.addEventListener("click", event => {
      if (event.target === overlay) closeModal();
    });

    document.getElementById("slAuthSwitch").onclick = () => {
      setMode(mode === "login" ? "register" : "login");
    };

    document.getElementById("slAuthForm").addEventListener("submit", submitForm);
    document.getElementById("slAuthLogout").onclick = logout;

    document.addEventListener("keydown", event => {
      if (event.key === "Escape") closeModal();
    });
  }

  function message(text, type = "error") {
    const box = document.getElementById("slAuthMessage");
    box.textContent = text;
    box.className = `sl-message ${type}`;
  }

  function setMode(nextMode) {
    mode = nextMode;

    const signedIn = Boolean(currentUser);
    const registering = mode === "register";

    document.getElementById("slAuthTitle").textContent =
      signedIn ? "Your account" : registering ? "Create your account" : "Welcome back";

    document.getElementById("slAuthDescription").textContent = signedIn
      ? `Signed in as ${currentUser.username || currentUser.email || "Customer"}.`
      : registering
        ? "Choose a username and create your account."
        : "Sign in to your SocialLift™ account.";

    document.getElementById("slNameWrap").hidden = !registering || signedIn;
    document.getElementById("slName").required = registering && !signedIn;
    document.getElementById("slEmail").disabled = signedIn;
    document.getElementById("slPassword").disabled = signedIn;
    document.getElementById("slAuthForm").hidden = signedIn;
    document.getElementById("slAuthSwitch").hidden = signedIn;
    document.getElementById("slAuthLogout").hidden = !signedIn;

    document.getElementById("slAuthSwitch").textContent =
      registering ? "Already have an account? Sign in" : "Need an account? Register";

    document.getElementById("slAuthSubmit").textContent =
      registering ? "Create account" : "Sign in";

    document.getElementById("slPassword").autocomplete =
      registering ? "new-password" : "current-password";

    document.getElementById("slAuthMessage").className = "sl-message";
    document.getElementById("slAuthMessage").textContent = "";

    if (!signedIn) {
      document.getElementById("slName").value = "";
      document.getElementById("slEmail").value = "";
      document.getElementById("slPassword").value = "";
    }
  }

  function openModal() {
    installModal();
    setMode(currentUser ? "account" : "login");
    document.getElementById("slAuthModal").style.display = "flex";
  }

  function closeModal() {
    const modal = document.getElementById("slAuthModal");
    if (modal) modal.style.display = "none";
  }

  async function submitForm(event) {
    event.preventDefault();

    const button = document.getElementById("slAuthSubmit");
    const registering = mode === "register";

    const payload = {
      email: document.getElementById("slEmail").value.trim(),
      password: document.getElementById("slPassword").value
    };

    if (registering) {
      payload.username = document.getElementById("slName").value.trim();
      payload.referral_code = getReferralCode();
    }

    button.disabled = true;
    button.textContent = registering ? "Creating account…" : "Signing in…";
    message("Please wait…", "success");

    try {
      const data = await request(
        registering ? "/api/auth/register" : "/api/auth/login",
        { method: "POST", body: JSON.stringify(payload) }
      );

      currentUser = data.user || null;

      if (!currentUser) {
        const session = await request("/api/auth/me");
        currentUser = session.user || null;
      }

      if (!currentUser) {
        throw new Error("Request completed, but no signed-in user was returned. Please try signing in.");
      }

      if (registering) {
        try {
          sessionStorage.removeItem("sociallift_referral_code");
        } catch {}
      }

      refreshPill();
      setMode("account");

      message(
        registering ? "Your account was created successfully." : "You are now signed in.",
        "success"
      );
    } catch (error) {
      message(error.message || "Could not complete the request. Please try again.");
    } finally {
      button.disabled = false;
      if (!currentUser) {
        button.textContent = registering ? "Create account" : "Sign in";
      }
    }
  }

  async function logout() {
    const button = document.getElementById("slAuthLogout");
    button.disabled = true;

    try {
      await request("/api/auth/logout", {
        method: "POST",
        body: JSON.stringify({})
      });

      currentUser = null;
      refreshPill();
      closeModal();
    } catch (error) {
      message(error.message || "Could not sign out. Please try again.");
    } finally {
      button.disabled = false;
    }
  }

  document.addEventListener("click", event => {
    if (event.target.closest("#slAccountButton")) openModal();
  });

  captureReferralCode();
  installModal();
  refreshPill();

  request("/api/auth/me")
    .then(data => {
      currentUser = data.user || null;
      refreshPill();
    })
    .catch(error => {
      currentUser = null;
      refreshPill();
      console.warn("Session check:", error.message);
    });
})();
