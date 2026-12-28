import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js";

const firebaseConfig = {
  apiKey: "AIzaSyBzwjJ2_SXSahguMnxXYnTo7c-eT4M31vk",
  authDomain: "quickfind-auth.firebaseapp.com",
  projectId: "quickfind-auth",
  storageBucket: "quickfind-auth.firebasestorage.app",
  messagingSenderId: "441088286113",
  appId: "1:441088286113:web:d0c9c9956da2b568e97fe0",
  measurementId: "G-C92DWJWFKP"
};

const firebaseApp = initializeApp(firebaseConfig);
const auth = getAuth(firebaseApp);
const provider = new GoogleAuthProvider();

const signinBtn = document.getElementById("signin-btn");
const signoutBtn = document.getElementById("signout-btn");
const userChip = document.getElementById("user-chip");
const userAvatar = document.getElementById("user-avatar");
const userName = document.getElementById("user-name");

onAuthStateChanged(auth, (user) => {
  if (user) {
    signinBtn.classList.add("hidden");
    userChip.classList.remove("hidden");
    userName.textContent = user.displayName || user.email || "Account";
    if (user.photoURL) {
      userAvatar.src = user.photoURL;
      userAvatar.classList.remove("hidden");
    } else {
      userAvatar.classList.add("hidden");
    }
  } else {
    signinBtn.classList.remove("hidden");
    userChip.classList.add("hidden");
    userAvatar.removeAttribute("src");
  }
});

signinBtn.addEventListener("click", async () => {
  try {
    await signInWithPopup(auth, provider);
  } catch (err) {
    statusEl.textContent = "Sign-in was cancelled or blocked. Please try again.";
  }
});

signoutBtn.addEventListener("click", async () => {
  await signOut(auth);
});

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
