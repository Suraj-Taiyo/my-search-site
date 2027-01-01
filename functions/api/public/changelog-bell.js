(() => {
  const STORAGE_KEY = "qf-seen-changelog-ids";

  function getSeenIds() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
      return Array.isArray(raw) ? new Set(raw) : new Set();
    } catch {
      return new Set();
    }
  }

  function saveSeenIds(idsSet) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify([...idsSet].slice(-50)));
    } catch {}
  }

  function showUpdateBanner(unseen, allItems) {
    if (document.getElementById("qf-changelog-banner")) return;

    const latest = unseen[0];
    const banner = document.createElement("div");
    banner.id = "qf-changelog-banner";
    banner.setAttribute("role", "status");
    banner.style.cssText = [
      "position:fixed",
      "right:16px",
      "bottom:16px",
      "z-index:99999",
      "max-width:340px",
      "width:calc(100vw - 32px)",
      "background:#161b22",
      "color:#f0f6fc",
      "border:1px solid rgba(110,118,129,0.45)",
      "border-radius:14px",
      "padding:14px 16px",
      "box-shadow:0 12px 32px rgba(0,0,0,0.45)",
      "font-family:system-ui,-apple-system,sans-serif",
      "font-size:13px",
      "line-height:1.45"
    ].join(";");

    const header = document.createElement("div");
    header.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;";

    const badge = document.createElement("span");
    badge.textContent = `${latest.app || "QuickFind"} • ${unseen.length} new`;
    badge.style.cssText = "font-size:11px;font-weight:700;letter-spacing:0.03em;text-transform:uppercase;color:#58a6ff;";

    const dateEl = document.createElement("span");
    dateEl.textContent = latest.date || "";
    dateEl.style.cssText = "font-size:11px;color:#8b949e;";

    header.append(badge, dateEl);

    const title = document.createElement("div");
    title.textContent = latest.title || "New update available";
    title.style.cssText = "font-weight:600;font-size:14px;margin-bottom:4px;";

    const details = document.createElement("div");
    details.textContent = latest.details || "";
    details.style.cssText = "color:#c9d1d9;font-size:12.5px;margin-bottom:10px;";

    const listBox = document.createElement("div");
    listBox.style.cssText = "display:none;max-height:180px;overflow-y:auto;margin-bottom:10px;padding-top:8px;border-top:1px solid rgba(110,118,129,0.3);";

    allItems.slice(0, 6).forEach((item) => {
      const row = document.createElement("div");
      row.style.cssText = "margin-bottom:8px;";
      const rt = document.createElement("div");
      rt.textContent = `${item.app || "QuickFind"} — ${item.title || ""}`;
      rt.style.cssText = "font-weight:600;font-size:12px;color:#f0f6fc;";
      const rd = document.createElement("div");
      rd.textContent = `${item.date || ""} • ${item.details || ""}`;
      rd.style.cssText = "font-size:11.5px;color:#8b949e;";
      row.append(rt, rd);
      listBox.appendChild(row);
    });

    const actions = document.createElement("div");
    actions.style.cssText = "display:flex;justify-content:flex-end;gap:8px;";

    const toggleBtn = document.createElement("button");
    toggleBtn.type = "button";
    toggleBtn.textContent = "All updates";
    toggleBtn.style.cssText = "background:transparent;color:#c9d1d9;border:1px solid rgba(110,118,129,0.45);border-radius:8px;padding:5px 10px;font-size:12px;cursor:pointer;";
    toggleBtn.onclick = () => {
      const open = listBox.style.display === "block";
      listBox.style.display = open ? "none" : "block";
      toggleBtn.textContent = open ? "All updates" : "Hide list";
    };

    const dismissBtn = document.createElement("button");
    dismissBtn.type = "button";
    dismissBtn.textContent = "Got it";
    dismissBtn.style.cssText = "background:#238636;color:#fff;border:none;border-radius:8px;padding:5px 12px;font-size:12px;font-weight:600;cursor:pointer;";
    dismissBtn.onclick = () => {
      const seen = getSeenIds();
      allItems.forEach((it) => { if (it && it.id) seen.add(it.id); });
      saveSeenIds(seen);
      banner.remove();
    };

    actions.append(toggleBtn, dismissBtn);
    banner.append(header, title, details, listBox, actions);
    document.body.appendChild(banner);
  }

  async function checkChangelog() {
    try {
      const res = await fetch(`/changelog.json?t=${Date.now()}`, { cache: "no-store" });
      if (!res.ok) return;
      const items = await res.json();
      if (!Array.isArray(items) || items.length === 0) return;

      const seen = getSeenIds();
      const unseen = items.filter((it) => it && it.id && !seen.has(it.id));
      if (unseen.length > 0) {
        showUpdateBanner(unseen, items);
      }
    } catch {}
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", checkChangelog);
  } else {
    checkChangelog();
  }
})();
