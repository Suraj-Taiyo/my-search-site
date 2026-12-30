let currentAdminKey = "";

const loginBox = document.getElementById("admin-login-box");
const loginForm = document.getElementById("admin-login-form");
const keyInput = document.getElementById("admin-key-input");
const loginBtn = document.getElementById("admin-login-btn");
const loginStatus = document.getElementById("admin-login-status");

const dashboard = document.getElementById("admin-dashboard");
const statsEl = document.getElementById("admin-stats");
const actionStatus = document.getElementById("admin-action-status");
const pendingList = document.getElementById("admin-pending-list");
const activityList = document.getElementById("admin-activity-list");
const refreshBtn = document.getElementById("admin-refresh-btn");
const logoutBtn = document.getElementById("admin-logout-btn");

function isSafeHttpUrl(raw) {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch (_) {
    return false;
  }
}

function renderPending(items) {
  pendingList.textContent = "";
  if (!items || items.length === 0) {
    const empty = document.createElement("p");
    empty.className = "ai-note";
    empty.textContent = "No pending website submissions right now.";
    pendingList.appendChild(empty);
    return;
  }

  for (const item of items) {
    const card = document.createElement("div");
    card.className = "result-card";

    const title = document.createElement("h3");
    title.textContent = item.title || "(No title)";
    card.appendChild(title);

    if (isSafeHttpUrl(item.url)) {
      const link = document.createElement("a");
      link.href = item.url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = item.url;
      card.appendChild(link);
    }

    const desc = document.createElement("p");
    desc.textContent = item.snippet || "";
    card.appendChild(desc);

    const meta = document.createElement("p");
    meta.className = "ai-note";
    const kw = item.keywords ? ` · Keywords: ${item.keywords}` : "";
    const when = item.created_at ? new Date(item.created_at).toLocaleString() : "";
    meta.textContent = `ID #${item.id} · IP: ${item.submitter_ip || "unknown"}${kw}${when ? ` · ${when}` : ""}`;
    card.appendChild(meta);

    const approveBtn = document.createElement("button");
    approveBtn.type = "button";
    approveBtn.className = "chip";
    approveBtn.textContent = "Approve";
    approveBtn.addEventListener("click", () => handleDecision(item.id, "approve"));

    const rejectBtn = document.createElement("button");
    rejectBtn.type = "button";
    rejectBtn.className = "chip";
    rejectBtn.textContent = "Reject";
    rejectBtn.addEventListener("click", () => handleDecision(item.id, "reject"));

    card.appendChild(approveBtn);
    card.appendChild(rejectBtn);
    pendingList.appendChild(card);
  }
}

function renderActivity(rows) {
  activityList.textContent = "";
  if (!rows || rows.length === 0) {
    const empty = document.createElement("p");
    empty.className = "ai-note";
    empty.textContent = "No AI rate-limit activity recorded yet.";
    activityList.appendChild(empty);
    return;
  }

  for (const row of rows) {
    const p = document.createElement("p");
    p.className = "ai-note";
    const when = row.window_start ? new Date(row.window_start).toLocaleString() : "";
    const flag = row.count >= 5 ? " [HIT LIMIT]" : "";
    p.textContent = `IP: ${row.ip} · Calls in window: ${row.count}/5${flag}${when ? ` · ${when}` : ""}`;
    activityList.appendChild(p);
  }
}

async function loadDashboard() {
  actionStatus.textContent = "Loading...";
  const res = await fetch("/api/admin", {
    headers: { "x-admin-key": currentAdminKey },
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || "Could not unlock dashboard.");
  }

  const s = data.stats || {};
  statsEl.textContent =
    `Indexed Websites: ${s.pagesCount ?? 0} · ` +
    `Cached AI Answers: ${s.cacheCount ?? 0} · ` +
    `Pending Submissions: ${s.pendingCount ?? 0}`;

  renderPending(data.pending || []);
  renderActivity(data.activity || []);
  actionStatus.textContent = "";
}

async function handleDecision(id, action) {
  actionStatus.textContent = action === "approve" ? "Approving..." : "Rejecting...";
  try {
    const res = await fetch("/api/admin", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-admin-key": currentAdminKey,
      },
      body: JSON.stringify({ id, action }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      actionStatus.textContent = data.error || "Action failed.";
      return;
    }

    await loadDashboard();
    actionStatus.textContent = data.message || "Done!";
  } catch (_) {
    actionStatus.textContent = "Network error. Please try again.";
  }
}

if (loginForm) {
  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const entered = keyInput.value.trim();
    if (!entered) return;

    loginBtn.disabled = true;
    loginStatus.textContent = "Checking key...";
    currentAdminKey = entered;

    try {
      await loadDashboard();
      loginBox.classList.add("hidden");
      dashboard.classList.remove("hidden");
      keyInput.value = "";
      loginStatus.textContent = "";
    } catch (err) {
      currentAdminKey = "";
      loginStatus.textContent = err.message || "Invalid admin key.";
    } finally {
      loginBtn.disabled = false;
    }
  });
}

if (refreshBtn) {
  refreshBtn.addEventListener("click", () => {
    loadDashboard().catch((err) => {
      actionStatus.textContent = err.message || "Could not refresh.";
    });
  });
}

if (logoutBtn) {
  logoutBtn.addEventListener("click", () => {
    currentAdminKey = "";
    pendingList.textContent = "";
    activityList.textContent = "";
    statsEl.textContent = "";
    actionStatus.textContent = "";
    dashboard.classList.add("hidden");
    loginBox.classList.remove("hidden");
  });
}

(function initAdminTabs() {
  function setup() {
    const dash = document.getElementById("admin-dashboard");
    if (!dash || dash.querySelector(".qf-admin-tabs")) return;

    const sections = Array.from(dash.querySelectorAll(":scope > section.ai-box"));
    if (sections.length < 2) return;

    const labels = ["Stats", "Submissions", "Activity"];
    const bar = document.createElement("div");
    bar.className = "qf-admin-tabs";
    bar.setAttribute("role", "tablist");

    function showTab(activeIdx) {
      sections.forEach((sec, i) => {
        sec.style.display = i === activeIdx ? "" : "none";
      });
      Array.from(bar.children).forEach((btn, i) => {
        btn.classList.toggle("active", i === activeIdx);
      });
    }

    sections.forEach((_, i) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "qf-admin-tab-btn";
      btn.textContent = labels[i] || `Tab ${i + 1}`;
      btn.addEventListener("click", () => showTab(i));
      bar.appendChild(btn);
    });

    dash.prepend(bar);
    showTab(0);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", setup);
  } else {
    setup();
  }
})();
