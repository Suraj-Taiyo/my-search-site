const form = document.getElementById("submit-site-form");
const statusEl = document.getElementById("submit-status");
const submitBtn = document.getElementById("submit-btn");

if (form && statusEl && submitBtn) {
  form.addEventListener("submit", async (e) => {
    e.preventDefault();

    const payload = {
      title: document.getElementById("site-title").value.trim(),
      url: document.getElementById("site-url").value.trim(),
      snippet: document.getElementById("site-snippet").value.trim(),
      keywords: document.getElementById("site-keywords").value.trim(),
    };

    submitBtn.disabled = true;
    statusEl.textContent = "Submitting...";

    try {
      const res = await fetch("/api/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        statusEl.textContent = data.error || "Could not submit right now.";
      } else {
        statusEl.textContent = data.message || "Thanks! Your website was submitted for review.";
        form.reset();
      }
    } catch (_) {
      statusEl.textContent = "Network error. Please try again.";
    } finally {
      submitBtn.disabled = false;
    }
  });
}
