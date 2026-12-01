(() => {
  "use strict";

  const base = String(window.SOLVELANG_ADMIN_GATEWAY_BASE || "").replace(/\/$/, "");
  let csrfToken = "";
  let customer = null;
  let accountsCursor = null;

  const $ = (id) => document.getElementById(id);
  const loginPanel = $("login-panel");
  const appPanel = $("app-panel");
  const customerPanel = $("customer");
  const loginError = $("login-error");
  const appError = $("app-error");

  async function request(path, { method = "GET", body, csrf = false } = {}) {
    const response = await fetch(`${base}${path}`, {
      method,
      credentials: "include",
      headers: {
        ...(body !== undefined ? { "content-type": "application/json" } : {}),
        ...(csrf ? { "x-solvelang-csrf": csrfToken } : {}),
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    const payload = await response.json().catch(() => ({ error: "Invalid server response." }));
    if (!response.ok) {
      const error = new Error(payload.error || `Request failed (${response.status}).`);
      error.code = payload.code;
      throw error;
    }
    return payload;
  }

  function el(tag, text, className) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function money(cents, currency) {
    const amount = (Number(cents || 0) / 100).toFixed(2);
    return currency ? `${amount} ${String(currency).toUpperCase()}` : amount;
  }

  function showSignedIn(signedIn, operator) {
    loginPanel.classList.toggle("hidden", signedIn);
    appPanel.classList.toggle("hidden", !signedIn);
    if (operator?.email) $("operator-line").textContent = `Signed in as ${operator.email}`;
    if (!signedIn) {
      customerPanel.classList.add("hidden");
      customer = null;
      csrfToken = "";
      $("operator-line").textContent = "";
    }
  }

  function identity() {
    if (!customer?.accountId) throw new Error("Load a customer first.");
    return { accountId: customer.accountId };
  }

  function fillCustomer(payload) {
    customer = payload;
    customerPanel.classList.remove("hidden");
    $("customer-json").textContent = JSON.stringify(payload, null, 2);
    const profile = payload.crm?.profile || {};
    $("crm-stage").value = profile.stage || "new";
    $("crm-priority").value = profile.priority || "normal";
    $("crm-owner").value = profile.owner || "";
    $("crm-company").value = profile.company || "";
    $("crm-summary").value = profile.summary || "";
    $("crm-next-action").value = profile.nextAction || "";
    $("termination-confirmation").placeholder = `TERMINATE ${payload.accountId}`;
    loadAccounting(payload.accountId);
  }

  async function reloadCustomer() {
    const params = new URLSearchParams({ accountId: customer.accountId });
    fillCustomer(await request(`/customers?${params}`));
  }

  async function mutate(path, body) {
    appError.textContent = "";
    await request(path, { method: "POST", body, csrf: true });
    await reloadCustomer();
  }

  // --- Accounting module -------------------------------------------------

  async function loadAccounting(accountId) {
    const box = $("accounting-results");
    box.replaceChildren(el("p", "Loading accounting…", "subtle"));
    try {
      const payload = await request(`/accounting?${new URLSearchParams({ accountId })}`);
      box.replaceChildren();
      if (!payload.hasStripeRecord) {
        box.append(el("p", "No Stripe record for this customer."));
        return;
      }
      if (payload.configured === false || !payload.accounting) {
        box.append(el("p", "Accounting is not configured."));
        return;
      }
      const { subscriptions, invoices, payments, totals } = payload.accounting;
      box.append(el("h3", "Totals"));
      if (!totals.length) box.append(el("p", "No payments recorded.", "subtle"));
      for (const total of totals) {
        box.append(el("p", `${String(total.currency).toUpperCase()}: collected ${money(total.collected, total.currency)}, refunded ${money(total.refunded, total.currency)}, open invoices ${money(total.openInvoices, total.currency)}`));
      }
      box.append(el("h3", "Subscriptions"));
      if (!subscriptions.length) box.append(el("p", "No subscriptions.", "subtle"));
      for (const subscription of subscriptions) {
        const items = (subscription.items || []).map((item) => `${item.nickname || "Item"}: ${money(item.amount, item.currency)}/${item.interval || "period"} × ${item.quantity}`).join("; ");
        box.append(el("p", `${subscription.status}${subscription.cancelAtPeriodEnd ? " (cancels at period end)" : ""} — period ends ${String(subscription.currentPeriodEnd || "").slice(0, 10) || "n/a"} — ${items}`));
      }
      box.append(el("h3", "Invoices"));
      if (!invoices.length) box.append(el("p", "No invoices.", "subtle"));
      for (const invoice of invoices) {
        box.append(el("p", `${String(invoice.createdAt || "").slice(0, 10)} — ${invoice.status} — due ${money(invoice.amountDue, invoice.currency)}, paid ${money(invoice.amountPaid, invoice.currency)}`));
      }
      box.append(el("h3", "Payments"));
      if (!payments.length) box.append(el("p", "No payments.", "subtle"));
      for (const payment of payments) {
        box.append(el("p", `${String(payment.createdAt || "").slice(0, 10)} — ${payment.status} — ${money(payment.amount, payment.currency)}${payment.amountRefunded ? ` (refunded ${money(payment.amountRefunded, payment.currency)})` : ""}`));
      }
    } catch (error) {
      box.replaceChildren(el("p", error.message, "error"));
    }
  }

  // --- Accounts module ---------------------------------------------------

  function renderAccountRow(account) {
    const row = el("button", "", "account-row");
    row.type = "button";
    const title = `${account.email || account.accountId}${account.username ? ` (${account.username})` : ""}`;
    const meta = `${account.plan || "no plan"} · ${account.subscriptionStatus || "none"} · ${account.accessState || "unknown"}${account.hasCrmProfile ? ` · CRM: ${account.crmStage || "new"}` : ""} · since ${String(account.createdAt || "").slice(0, 10)}`;
    row.append(el("span", title, "account-row-title"), el("span", meta, "account-row-meta"));
    row.addEventListener("click", async () => {
      appError.textContent = "";
      try {
        fillCustomer(await request(`/customers?${new URLSearchParams({ accountId: account.accountId })}`));
      } catch (error) {
        appError.textContent = error.message;
      }
    });
    return row;
  }

  async function loadAccounts(append) {
    const params = new URLSearchParams({ limit: "50" });
    const query = $("accounts-query").value.trim();
    const plan = $("accounts-plan").value.trim();
    const status = $("accounts-status").value;
    if (query) params.set("query", query);
    if (plan) params.set("plan", plan);
    if (status) params.set("status", status);
    if (append && accountsCursor) params.set("cursor", accountsCursor);
    const payload = await request(`/accounts?${params}`);
    const box = $("accounts-results");
    if (!append) box.replaceChildren();
    if (!payload.accounts.length && !append) box.append(el("p", "No accounts match.", "subtle"));
    for (const account of payload.accounts) box.append(renderAccountRow(account));
    accountsCursor = payload.nextCursor || null;
    $("accounts-more").classList.toggle("hidden", !accountsCursor);
  }

  $("accounts-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    appError.textContent = "";
    try { await loadAccounts(false); } catch (error) { appError.textContent = error.message; }
  });

  $("accounts-more").addEventListener("click", async () => {
    try { await loadAccounts(true); } catch (error) { appError.textContent = error.message; }
  });

  // --- Balances module ---------------------------------------------------

  $("balances-load").addEventListener("click", async () => {
    const box = $("balances-results");
    box.replaceChildren(el("p", "Loading balances…", "subtle"));
    try {
      const payload = await request("/balances");
      box.replaceChildren();
      if (!payload.configured) {
        box.append(el("p", "Runner minutes are not configured."));
        return;
      }
      if (!payload.tenants?.length) box.append(el("p", "No ledger tenants.", "subtle"));
      for (const tenant of payload.tenants || []) {
        const section = el("div", "", "tenant");
        const heading = el("h3", `${tenant.label || tenant.tenantId} `);
        if (tenant.paused) heading.append(el("span", "PAUSED", "badge"));
        section.append(heading, el("p", tenant.tenantId, "subtle"));
        for (const balance of tenant.balances || []) {
          const left = balance.minutesLeft === null || balance.minutesLeft === undefined ? "n/a" : `${balance.minutesLeft} min left`;
          const pack = balance.packMinutes ? ` of ${balance.packMinutes}` : "";
          section.append(el("p", `${balance.label || balance.kind}: ${left}${pack}${balance.rateText ? ` · ${balance.rateText}` : ""}${balance.lowBalance ? " · LOW" : ""}`));
          if (balance.note) section.append(el("p", balance.note, "subtle"));
        }
        if (tenant.cache) {
          section.append(el("p", `Cache: ${tenant.cache.gbStored ?? "n/a"} GB stored · ${tenant.cache.monthCostText || ""}`));
        }
        box.append(section);
      }
    } catch (error) {
      box.replaceChildren(el("p", error.message, "error"));
    }
  });

  // --- Sign-in -----------------------------------------------------------

  $("login-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    loginError.textContent = "";
    try {
      const totp = $("login-totp").value.trim();
      const result = await request("/session/login", {
        method: "POST",
        body: {
          email: $("login-email").value.trim(),
          password: $("password").value,
          ...(totp ? { totpCode: totp } : {}),
        },
      });
      csrfToken = result.csrfToken;
      $("password").value = "";
      $("login-totp").value = "";
      showSignedIn(true, result.operator);
    } catch (error) {
      if (error.code === "admin_totp_required") {
        $("totp-row").classList.remove("hidden");
        loginError.textContent = "Enter your authenticator code and sign in again.";
        $("login-totp").focus();
      } else {
        loginError.textContent = error.message;
      }
    }
  });

  $("logout").addEventListener("click", async () => {
    try { await request("/session/logout", { method: "POST", body: {}, csrf: true }); } catch {}
    showSignedIn(false);
  });

  $("search-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    appError.textContent = "";
    try {
      const params = new URLSearchParams({ [$("lookup-type").value]: $("lookup-value").value.trim() });
      fillCustomer(await request(`/customers?${params}`));
    } catch (error) {
      appError.textContent = error.message;
    }
  });

  for (const button of document.querySelectorAll("button[data-state]")) {
    button.addEventListener("click", async () => {
      try {
        const state = button.dataset.state;
        await mutate("/account-access", {
          accountId: identity().accountId,
          state,
          reason: $("access-reason").value.trim(),
          requestId: `admin-${state}-${Date.now()}`,
        });
      } catch (error) { appError.textContent = error.message; }
    });
  }

  $("terminate").addEventListener("click", async () => {
    try {
      await mutate("/account-access", {
        accountId: identity().accountId,
        state: "terminated",
        reason: $("access-reason").value.trim(),
        requestId: `admin-terminate-${Date.now()}`,
        confirmation: $("termination-confirmation").value.trim(),
      });
    } catch (error) { appError.textContent = error.message; }
  });

  $("profile-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    try {
      await mutate("/crm/profile", {
        identity: identity(),
        profile: {
          stage: $("crm-stage").value.trim(),
          priority: $("crm-priority").value.trim(),
          owner: $("crm-owner").value.trim(),
          company: $("crm-company").value.trim(),
          summary: $("crm-summary").value.trim(),
          nextAction: $("crm-next-action").value.trim(),
        },
      });
    } catch (error) { appError.textContent = error.message; }
  });

  $("note-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    try {
      await mutate("/crm/notes", { identity: identity(), note: { text: $("note-body").value.trim() } });
      $("note-body").value = "";
    } catch (error) { appError.textContent = error.message; }
  });

  $("task-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    try {
      const due = $("task-due").value;
      await mutate("/crm/tasks", {
        identity: identity(),
        task: { title: $("task-title").value.trim(), ...(due ? { dueAt: `${due}T23:59:59Z` } : {}) },
      });
      $("task-title").value = "";
      $("task-due").value = "";
    } catch (error) { appError.textContent = error.message; }
  });

  request("/session").then((session) => {
    csrfToken = session.csrfToken;
    showSignedIn(true, session.operator);
  }).catch(() => showSignedIn(false));
})();
