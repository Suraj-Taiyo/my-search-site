/* Syncs the user's active QuickFind theme across every subpage */
(function syncQuickFindTheme() {
  const KEYS = ["qf-extra-theme", "qf-theme", "qf_theme"];
  let saved = "";
  for (const k of KEYS) {
    const v = localStorage.getItem(k);
    if (v) {
      saved = v.replace(/^qf-theme-/, "");
      break;
    }
  }
  if (!saved || saved === "light") return;

  function apply() {
    if (!document.body) return;
    Array.from(document.body.classList).forEach((c) => {
      if (c.startsWith("qf-theme-")) document.body.classList.remove(c);
    });
    document.body.classList.add("qf-theme-" + saved);
  }

  if (document.body) apply();
  else document.addEventListener("DOMContentLoaded", apply);
})();
