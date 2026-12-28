const form = document.getElementById("search-form");
const input = document.getElementById("search-input");
const statusEl = document.getElementById("status");
const resultsEl = document.getElementById("results");

function isSafeHttpUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function renderResults(query, results) {
  resultsEl.textContent = "";

  if (results.length === 0) {
    statusEl.textContent = `No results found for "${query}".`;
    return;
  }

  statusEl.textContent = `Showing ${results.length} result(s) for "${query}".`;

  for (const item of results) {
    const card = document.createElement("article");
    card.className = "result-item";

    const titleLink = document.createElement("a");
    titleLink.className = "result-title";
    titleLink.textContent = item.title;
    titleLink.href = isSafeHttpUrl(item.url) ? item.url : "#";
    titleLink.target = "_blank";
    titleLink.rel = "noopener noreferrer";

    const urlLine = document.createElement("div");
    urlLine.className = "result-url";
    urlLine.textContent = item.url;

    const snippet = document.createElement("p");
    snippet.className = "result-snippet";
    snippet.textContent = item.snippet;

    card.append(titleLink, urlLine, snippet);
    resultsEl.appendChild(card);
  }
}

async function runSearch(query) {
  const cleanQuery = query.trim();
  if (!cleanQuery) return;

  statusEl.textContent = "Searching...";
  resultsEl.textContent = "";

  try {
    const res = await fetch(`/api/search?q=${encodeURIComponent(cleanQuery)}`);
    const data = await res.json();

    if (!res.ok) {
      throw new Error(data.error || "Request failed");
    }

    renderResults(cleanQuery, data.results || []);
  } catch (err) {
    statusEl.textContent = "Something went wrong. Please try again.";
  }
}

form.addEventListener("submit", (e) => {
  e.preventDefault();
  runSearch(input.value);
});
