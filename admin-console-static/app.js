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
    if (signedIn) {
      selectTab("business");
    }
    if (!signedIn) {
      customerPanel.classList.add("hidden");
      customer = null;
      csrfToken = "";
      businessAutoLoaded = false;
      governanceAutoLoaded = false;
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

  // --- Business module ---------------------------------------------------
  //
  // Reads the daily metrics snapshot through the gateway
  // (GET /metrics -> /internal/admin/metrics). The page never
  // queries Stripe or the ledger at render time. Before the first
  // snapshot the read answers 404 metrics_not_ready and the section
  // renders the pending state instead of figures.

  // Curated sales-pipeline record (build brief, Dec 5 2026): the
  // outreach state is NOT in AWS today, so v1 shows the wave-3
  // batch state from this record. The desk updates these entries
  // by hand as the sales motion moves; nothing here is computed.
  const SALES_PIPELINE = [
    { name: "InflectAI", meta: "Outreach sent Dec 5, 2026", due: "Follow-up due Dec 9" },
    { name: "Aeon Karaoke", meta: "Outreach sent Dec 5, 2026", due: "Follow-up due Dec 9" },
    { name: "Ostorlab", meta: "Outreach sent Dec 5, 2026", due: "Follow-up due Dec 9" },
  ];
  const SALES_PIPELINE_HINT = "Wave 3 · Batch 1";

  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  function usd(cents) {
    const value = Number(cents || 0) / 100;
    const rendered = Number.isInteger(value) ? String(value) : value.toFixed(2);
    return `$${rendered}`;
  }

  function dayLabel(value) {
    const text = String(value || "").slice(0, 10);
    const parts = text.split("-").map(Number);
    if (parts.length !== 3 || parts.some(Number.isNaN)) return text;
    return `${MONTHS[parts[1] - 1]} ${parts[2]}, ${parts[0]}`;
  }

  function bizPill(text, kind) {
    return el("span", text, `biz-pill biz-pill-${kind}`);
  }

  function bizKpi(label, value, unit, note) {
    const card = el("div", "", "biz-kpi");
    card.append(el("p", label, "biz-kpi-label"));
    const rendered = el("p", "", "biz-kpi-value");
    rendered.append(document.createTextNode(String(value)));
    if (unit) rendered.append(el("span", ` ${unit}`, "biz-kpi-unit"));
    card.append(rendered, el("p", note, "biz-kpi-note"));
    return card;
  }

  function bizPanel(title, hint) {
    const panel = el("section", "", "biz-panel");
    const head = el("div", "", "biz-panel-head");
    head.append(el("h3", title));
    if (hint) head.append(el("span", hint, "biz-hint"));
    panel.append(head);
    return panel;
  }

  function bizPendingState() {
    const block = el("div", "", "biz-history-empty");
    block.append(
      el("p", "First snapshot pending", "biz-history-title"),
      el("p", "The daily snapshot job has not run yet. When it does, this page fills with the current snapshot and one history row per day — no backfilled or estimated numbers.", "biz-history-text"),
    );
    return block;
  }

  function bizCustomers(metrics) {
    const panel = bizPanel("Customers", `${metrics.customersTotal} on file · ${metrics.activeCustomersExternal} external`);
    const customers = Array.isArray(metrics.customers) ? metrics.customers : [];
    if (!customers.length) {
      const body = el("div", "", "biz-panel-body");
      body.append(el("p", "No customers on file.", "subtle"));
      panel.append(body);
      return panel;
    }
    const table = el("table", "", "biz-table");
    const thead = el("thead");
    const headRow = el("tr");
    for (const label of ["Customer", "Type", "Status", "On file since"]) headRow.append(el("th", label));
    thead.append(headRow);
    const tbody = el("tbody");
    for (const customer of customers) {
      const row = el("tr");
      const who = el("td");
      who.append(el("span", customer.email || "", "biz-who"));
      const type = el("td");
      const kind = customer.kind === "owner" ? "owner" : customer.kind === "canary" ? "canary" : "external";
      type.append(bizPill(kind === "owner" ? "Owner" : kind === "canary" ? "Canary" : "External", kind));
      const status = el("td");
      status.append(customer.hasActiveSubscription ? bizPill("Subscribed", "on") : bizPill("No subscription", "paused"));
      row.append(who, type, status, el("td", dayLabel(customer.createdAt)));
      tbody.append(row);
    }
    table.append(thead, tbody);
    panel.append(table);
    return panel;
  }

  function bizRunners(metrics) {
    const totals = metrics.tenantTotals || { total: 0, paused: 0, totalMinuteBalance: 0 };
    const panel = bizPanel("Runner balances", "Ledger");
    const rows = el("div", "", "biz-stat-rows");
    const statusRow = el("div", "", "biz-stat-row");
    statusRow.append(el("span", "Tenant status", "biz-stat-k"));
    const statusValue = el("span", "", "biz-stat-v");
    if (!totals.total) statusValue.append(document.createTextNode("No tenants"));
    else if (totals.paused === totals.total) statusValue.append(bizPill("All paused", "paused"));
    else if (!totals.paused) statusValue.append(bizPill("None paused", "on"));
    else statusValue.append(document.createTextNode(`${totals.paused} of ${totals.total} paused`));
    statusRow.append(statusValue);
    const balanceRow = el("div", "", "biz-stat-row");
    balanceRow.append(el("span", "Total balance", "biz-stat-k"), el("span", `${totals.totalMinuteBalance} min`, "biz-stat-v"));
    const tenantsRow = el("div", "", "biz-stat-row");
    tenantsRow.append(el("span", "Tenants", "biz-stat-k"), el("span", String(totals.total), "biz-stat-v"));
    rows.append(statusRow, balanceRow, tenantsRow);
    panel.append(rows);
    // Per-tenant rows: id, balance, paused mark. Purchased/used
    // minutes are not rendered — the snapshot stores 0 for both
    // (the ledger read exposes balances + pause state only).
    for (const tenant of metrics.tenants || []) {
      const section = el("div", "", "tenant");
      const heading = el("h3", `${tenant.tenant || tenant.accountId} `);
      if (tenant.paused) heading.append(el("span", "PAUSED", "badge"));
      section.append(heading, el("p", `${tenant.minuteBalance} min balance`, "subtle"));
      panel.append(section);
    }
    return panel;
  }

  function bizPipeline() {
    const panel = bizPanel("Sales pipeline", SALES_PIPELINE_HINT);
    const list = el("ul", "", "biz-pipeline-list");
    for (const item of SALES_PIPELINE) {
      const entry = el("li", "", "biz-pipe-item");
      entry.append(
        el("span", item.name, "biz-pipe-name"),
        el("span", item.meta, "biz-pipe-meta"),
        el("span", item.due, "biz-pipe-due"),
      );
      list.append(entry);
    }
    panel.append(list);
    return panel;
  }

  function bizHistory(days) {
    const panel = bizPanel("Daily history", "Snapshots");
    if (!days.length) {
      const block = el("div", "", "biz-history-empty");
      block.append(
        el("p", "Not ready yet", "biz-history-title"),
        el("p", "History begins the day the daily snapshot job runs for the first time. Each run adds one row per day — no backfilled or estimated numbers.", "biz-history-text"),
      );
      panel.append(block);
      return panel;
    }
    const table = el("table", "", "biz-table");
    const thead = el("thead");
    const headRow = el("tr");
    for (const label of ["Date", "Customers", "MRR", "Sales", "Balances"]) headRow.append(el("th", label));
    thead.append(headRow);
    const tbody = el("tbody");
    for (const day of days) {
      const m = day.metrics || {};
      const row = el("tr");
      row.append(
        el("td", dayLabel(day.date)),
        el("td", String(m.activeCustomersExternal ?? 0)),
        el("td", usd(m.mrrExternalUsdCents)),
        el("td", usd(m.salesAllTime?.netCents)),
        el("td", `${m.tenantTotals?.totalMinuteBalance ?? 0} min`),
      );
      tbody.append(row);
    }
    table.append(thead, tbody);
    panel.append(table);
    return panel;
  }

  function renderBusiness(payload) {
    const box = $("business-results");
    box.replaceChildren();
    const { current, days } = payload;
    const metrics = current.metrics || {};

    box.append(el("p", `Snapshot ${dayLabel(current.date)} · computed ${String(current.computedAt || "").replace("T", " ").slice(0, 19)} UTC`, "subtle"));

    const byStatus = metrics.subscriptionsByStatus || {};
    const byProduct = metrics.subscriptionsByProduct || {};
    const productNote = Object.entries(byProduct).map(([name, count]) => `${name}: ${count}`).join(" · ");
    const kpis = el("section", "", "biz-kpis");
    kpis.append(
      bizKpi(
        "Active customers",
        metrics.activeCustomersExternal ?? 0,
        "external",
        metrics.activeCustomersExternal
          ? `${metrics.customersTotal} on file · ${metrics.activeCustomersTotal} with active subscriptions.`
          : `${metrics.customersTotal} on file — all owner and canary accounts.`,
      ),
      bizKpi(
        "MRR — external",
        usd(metrics.mrrExternalUsdCents),
        "",
        metrics.mrrExternalUsdCents
          ? `All-customer MRR ${usd(metrics.mrrUsdCents)}.`
          : "No external customer is paying a subscription yet.",
      ),
      bizKpi(
        "Sales — all time",
        usd(metrics.salesAllTime?.netCents),
        "",
        `Last 30 days ${usd(metrics.salesLast30d?.netCents)}.${metrics.salesAllTime?.refundedCents ? ` Refunded ${usd(metrics.salesAllTime.refundedCents)} all time.` : ""}`,
      ),
      bizKpi(
        "Active subscriptions",
        byStatus.active ?? 0,
        "",
        productNote || "No subscriptions.",
      ),
    );
    box.append(kpis);

    const gridA = el("div", "", "biz-grid");
    gridA.append(bizCustomers(metrics), bizRunners(metrics));
    box.append(gridA);

    const gridB = el("div", "", "biz-grid");
    gridB.append(bizPipeline(), bizHistory(Array.isArray(days) ? days : []));
    box.append(gridB);
  }

  $("business-load").addEventListener("click", async () => {
    const box = $("business-results");
    box.replaceChildren(el("p", "Loading business…", "subtle"));
    try {
      renderBusiness(await request("/metrics?limit=30"));
    } catch (error) {
      if (error.code === "metrics_not_ready") {
        box.replaceChildren(bizPendingState());
      } else {
        box.replaceChildren(el("p", error.message, "error"));
      }
    }
  });

  // --- Merge Governance module ------------------------------------------
  //
  // Phase 1 (Dec 16, 2026): queue dashboard, statistics, and the
  // activity log, read through the gateway (GET /governance/board ->
  // the Merge Governance service's board aggregate for the tenant of
  // record). The gateway route is dark until its MGOV parameters are
  // set; a 404 renders the not-wired state instead of figures. Every
  // figure comes from the service's own records — empty states are
  // honest, never backfilled.

  const GOV_REPO = { owner: "saiidz", repo: "upcomingsounds-private" };

  const GOV_STAGES = {
    ready: { label: "Ready", dot: "gov-dot-ready", pill: "on" },
    checking: { label: "Checks running", dot: "gov-dot-checking", pill: "owner" },
    failing: { label: "Checks failing", dot: "gov-dot-failing", pill: "paused" },
    queue: { label: "In queue", dot: "gov-dot-queue", pill: "paused" },
  };

  function govStage(stage) {
    return GOV_STAGES[stage] || { label: stage ? String(stage) : "In queue", dot: "gov-dot-queue", pill: "paused" };
  }

  function durationLabel(ms) {
    if (typeof ms !== "number" || !Number.isFinite(ms) || ms < 0) return "—";
    const seconds = Math.round(ms / 1000);
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const rest = seconds % 60;
    if (hours) return `${hours}h ${minutes}m`;
    if (minutes) return `${minutes}m ${rest}s`;
    return `${rest}s`;
  }

  function timeLabel(value) {
    const text = String(value || "");
    const day = dayLabel(text.slice(0, 10));
    const time = text.slice(11, 16);
    return time ? `${day} · ${time}` : day;
  }

  function govPendingState() {
    const block = el("div", "", "biz-history-empty");
    block.append(
      el("p", "Merge Governance is not wired yet", "biz-history-title"),
      el("p", "The console's governance route lights up when the gateway's Merge Governance settings are in place. Until then there are no figures to show — nothing here is estimated.", "biz-history-text"),
    );
    return block;
  }

  function govQueuePanel(board) {
    const queue = Array.isArray(board.queue) ? board.queue : [];
    const counts = board.stageCounts || {};
    const hint = queue.length
      ? `${counts.ready || 0} ready · ${counts.checking || 0} checking · ${counts.failing || 0} failing`
      : "Pilot repository";
    const panel = bizPanel("Queue", hint);
    const body = el("div", "", "biz-panel-body");
    if (!queue.length) {
      body.append(el("p", "The queue is empty — no pull requests are waiting to land.", "subtle"));
      panel.append(body);
      return panel;
    }
    const list = el("div", "", "gov-queue");
    for (const entry of queue) {
      const stage = govStage(entry.stage);
      const summary = (board.checks || {})[String(entry.number)] || {};
      const row = el("div", "", "gov-row");
      const dot = el("span", "", `gov-dot ${stage.dot}`);
      dot.setAttribute("aria-hidden", "true");
      const main = el("div", "", "gov-row-main");
      const titleLine = el("p", "", "gov-row-title");
      titleLine.append(el("span", `#${entry.number} `, "gov-row-number"), document.createTextNode(entry.title || ""));
      main.append(titleLine);
      const meta = [];
      if (entry.author) meta.push(`by ${entry.author}`);
      if (entry.draft) meta.push("draft");
      if (typeof summary.total === "number" && summary.total) {
        meta.push(`checks ${summary.passed || 0}/${summary.total} passed`);
      }
      if (Array.isArray(summary.failing) && summary.failing.length) {
        meta.push(`failing: ${summary.failing.join(", ")}`);
      }
      if (entry.review?.state) meta.push(`review: ${String(entry.review.state).replace(/_/g, " ")}`);
      if (meta.length) main.append(el("p", meta.join(" · "), "gov-row-meta"));
      row.append(dot, main, bizPill(stage.label, stage.pill));
      list.append(row);
    }
    body.append(list);
    panel.append(body);
    return panel;
  }

  function govStatsPanel(board) {
    const history = board.history || {};
    const days = Array.isArray(history.daily) ? history.daily : [];
    const period = history.period || {};
    const panel = bizPanel("Statistics", `Last ${period.days || 14} days`);
    if (!days.length || !period.entered) {
      const body = el("div", "", "biz-panel-body");
      body.append(el("p", "No queue history yet — statistics begin with the first pull request that enters the queue.", "subtle"));
      panel.append(body);
      return panel;
    }
    const table = el("table", "", "biz-table");
    const thead = el("thead");
    const headRow = el("tr");
    for (const label of ["Date", "Entered", "Merged", "Dequeued", "Median queue time"]) headRow.append(el("th", label));
    thead.append(headRow);
    const tbody = el("tbody");
    for (const day of [...days].reverse()) {
      if (!day.entered && !day.merged && !day.removed) continue;
      const row = el("tr");
      row.append(
        el("td", dayLabel(day.day)),
        el("td", String(day.entered ?? 0)),
        el("td", String(day.merged ?? 0)),
        el("td", String(day.removed ?? 0)),
        el("td", durationLabel(day.queueTimeMedianMs)),
      );
      tbody.append(row);
    }
    table.append(thead, tbody);
    panel.append(table);
    return panel;
  }

  function govActivityPanel(board) {
    const history = board.history || {};
    const events = [
      ...(Array.isArray(history.merged) ? history.merged : []).map((event) => ({ ...event, kind: "merged" })),
      ...(Array.isArray(history.removed) ? history.removed : []).map((event) => ({ ...event, kind: "removed" })),
    ].sort((a, b) => String(b.at || "").localeCompare(String(a.at || "")));
    const panel = bizPanel("Activity log", "From the governance records");
    if (!events.length) {
      const body = el("div", "", "biz-panel-body");
      body.append(el("p", "Nothing has landed or left the queue yet — the log fills as the governor works.", "subtle"));
      panel.append(body);
      return panel;
    }
    const list = el("ul", "", "biz-pipeline-list");
    for (const event of events) {
      const item = el("li", "", "biz-pipe-item");
      const detail = event.kind === "merged"
        ? `queue time ${durationLabel(event.queueTimeMs)}`
        : (event.reason || "removed");
      item.append(
        event.kind === "merged" ? bizPill("Merged", "on") : bizPill("Dequeued", "paused"),
        el("span", `#${event.pr} ${event.title || ""}`, "biz-pipe-name"),
        el("span", detail, "biz-pipe-meta"),
        el("span", timeLabel(event.at), "biz-pipe-due"),
      );
      list.append(item);
    }
    panel.append(list);
    return panel;
  }

  function renderGovernance(board) {
    const box = $("governance-results");
    box.replaceChildren();
    const history = board.history || {};
    const period = history.period || {};
    const queue = Array.isArray(board.queue) ? board.queue : [];
    const counts = board.stageCounts || {};
    const entered = period.entered || 0;
    const merged = period.merged || 0;

    const repoLine = board.repoMeta?.fullName || board.repo || `${GOV_REPO.owner}/${GOV_REPO.repo}`;
    const line = el("p", "", "subtle");
    line.textContent = `${repoLine} · default branch ${board.repoMeta?.defaultBranch || "main"}`;
    if (board.automation?.paused) line.append(" · ", bizPill("Queue paused", "paused"));
    if (typeof board.automation?.rulesVersion === "string" && board.automation.rulesVersion) {
      line.append(document.createTextNode(` · rules ${board.automation.rulesVersion}`));
    }
    box.append(line);

    const kpis = el("section", "", "biz-kpis");
    kpis.append(
      bizKpi("In queue now", queue.length, "", counts.failing ? `${counts.failing} with failing checks.` : "Waiting to land."),
      bizKpi("Merged", merged, `of ${entered}`, entered ? `${Math.round((merged / entered) * 100) / 1}% of PRs that entered in the period landed.` : "No PRs entered in the period."),
      bizKpi("Dequeued", period.removed || 0, "", "Left the queue without landing — reasons in the activity log."),
      bizKpi("Ready now", counts.ready || 0, "", "Gate passed on the exact head — cleared to land."),
    );
    box.append(kpis);

    const grid = el("div", "", "biz-grid");
    grid.append(govQueuePanel(board), govStatsPanel(board));
    box.append(grid);
    box.append(govActivityPanel(board));

    if (board.fleet?.available) {
      box.append(el("p", `Runner fleet: ${board.fleet.online} of ${board.fleet.total} runners online · ${board.fleet.busy} busy.`, "subtle"));
    }
  }

  $("governance-load").addEventListener("click", async () => {
    const box = $("governance-results");
    box.replaceChildren(el("p", "Loading governance…", "subtle"));
    try {
      const params = new URLSearchParams(GOV_REPO);
      renderGovernance(await request(`/governance/board?${params}`));
    } catch (error) {
      if (error.message && /not found/i.test(error.message)) {
        box.replaceChildren(govPendingState());
      } else {
        box.replaceChildren(el("p", error.message, "error"));
      }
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
      } else if (error.code === "admin_totp_enrollment_required") {
        loginError.textContent = "Admin accounts must enroll an authenticator first. Set one up on your account page, then sign in again: ";
        const enrollLink = document.createElement("a");
        enrollLink.href = "https://www.solve-lang.com/account/api-keys/";
        enrollLink.textContent = "Set up authenticator";
        enrollLink.target = "_blank";
        enrollLink.rel = "noopener";
        loginError.append(enrollLink);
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

  // --- Console tabs ---------------------------------------------------------
  // The console frame: five tabs over the existing sections. Business is
  // the landing tab (the designed console opens on the business page) and
  // its figures load once per sign-in; the button stays for refreshes.
  const tabButtons = Array.from(document.querySelectorAll("[data-tab]"));
  const tabPanels = Array.from(document.querySelectorAll("[data-panel]"));
  let businessAutoLoaded = false;
  let governanceAutoLoaded = false;

  function selectTab(name) {
    for (const button of tabButtons) {
      button.setAttribute("aria-selected", button.dataset.tab === name ? "true" : "false");
    }
    for (const panel of tabPanels) {
      panel.classList.toggle("hidden", panel.dataset.panel !== name);
    }
    if (name === "business" && !businessAutoLoaded && !appPanel.classList.contains("hidden")) {
      businessAutoLoaded = true;
      $("business-load").click();
    }
    if (name === "governance" && !governanceAutoLoaded && !appPanel.classList.contains("hidden")) {
      governanceAutoLoaded = true;
      $("governance-load").click();
    }
  }

  for (const button of tabButtons) {
    button.addEventListener("click", () => selectTab(button.dataset.tab));
  }

  // Authentik SSO (Dec 14, 2026): a plain navigation to the
  // gateway's OIDC start. The gateway returns here with the
  // session cookie set, or with ?sso_error=1 when the sign-in
  // did not complete - the password + authenticator form above
  // stays as the break-glass path either way.
  const ssoLink = $("sso-login");
  if (ssoLink) ssoLink.href = `${window.SOLVELANG_ADMIN_GATEWAY_BASE}/auth/login`;
  if (new URLSearchParams(window.location.search).get("sso_error")) {
    loginError.textContent = "Authentik sign-in did not complete. Try again, or use your password and authenticator code.";
  }

  request("/session").then((session) => {
    csrfToken = session.csrfToken;
    showSignedIn(true, session.operator);
  }).catch(() => showSignedIn(false));
})();
