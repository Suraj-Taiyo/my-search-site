import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js";
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  deleteDoc,
  collection,
  addDoc,
  getDocs,
  query as fsQuery,
  orderBy,
  limit,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js";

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
const db = getFirestore(firebaseApp);
const provider = new GoogleAuthProvider();

// UI references
const signinBtn = document.getElementById("signin-btn");
const profileBtn = document.getElementById("profile-btn");
const userAvatar = document.getElementById("user-avatar");
const userName = document.getElementById("user-name");

const modalOverlay = document.getElementById("modal-overlay");
const modalClose = document.getElementById("modal-close");
const tabButtons = document.querySelectorAll(".tab-btn");
const tabPanels = {
  profile: document.getElementById("tab-profile"),
  saved: document.getElementById("tab-saved"),
  history: document.getElementById("tab-history"),
  settings: document.getElementById("tab-settings")
};

const previewAvatar = document.getElementById("preview-avatar");
const avatarUpload = document.getElementById("avatar-upload");
const resetAvatarBtn = document.getElementById("reset-avatar-btn");
const nicknameInput = document.getElementById("nickname-input");
const emailDisplay = document.getElementById("email-display");
const saveProfileBtn = document.getElementById("save-profile-btn");
const profileMsg = document.getElementById("profile-msg");

const clearSavedBtn = document.getElementById("clear-saved-btn");
const savedList = document.getElementById("saved-list");

const saveHistoryToggle = document.getElementById("save-history-toggle");
const clearHistoryBtn = document.getElementById("clear-history-btn");
const historyList = document.getElementById("history-list");

const themeSelect = document.getElementById("theme-select");
const newtabToggle = document.getElementById("newtab-toggle");
const limitSelect = document.getElementById("limit-select");
const saveSettingsBtn = document.getElementById("save-settings-btn");
const settingsMsg = document.getElementById("settings-msg");
const deleteDataBtn = document.getElementById("delete-data-btn");
const signoutBtn = document.getElementById("signout-btn");

const form = document.getElementById("search-form");
const input = document.getElementById("search-input");
const statusEl = document.getElementById("status");
const resultsEl = document.getElementById("results");
const chips = document.querySelectorAll(".chip");

let currentUser = null;
let pendingAvatarDataUrl = null;
let userFeedback = {};
let userBookmarks = {};
let userPrefs = {
  nickname: "",
  avatarUrl: "",
  theme: "system",
  saveHistory: true,
  openInNewTab: true,
  resultsLimit: 20
};

function isSafeHttpUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function isSafeAvatarSrc(src) {
  if (!src) return false;
  if (src.startsWith("data:image/jpeg;base64,") || src.startsWith("data:image/png;base64,")) {
    return true;
  }
  return isSafeHttpUrl(src);
}

function applyTheme(theme) {
  if (theme === "light" || theme === "dark") {
    document.documentElement.setAttribute("data-theme", theme);
  } else {
    document.documentElement.removeAttribute("data-theme");
  }
}

function updateProfileUI() {
  if (!currentUser) return;
  const display = userPrefs.nickname || currentUser.displayName || currentUser.email || "Account";
  const avatar = userPrefs.avatarUrl || currentUser.photoURL || "";

  userName.textContent = display;
  nicknameInput.value = userPrefs.nickname || currentUser.displayName || "";
  emailDisplay.value = currentUser.email || "";

  if (isSafeAvatarSrc(avatar)) {
    userAvatar.src = avatar;
    userAvatar.classList.remove("hidden");
    previewAvatar.src = avatar;
    previewAvatar.classList.remove("hidden");
  } else {
    userAvatar.classList.add("hidden");
    previewAvatar.classList.add("hidden");
  }

  themeSelect.value = userPrefs.theme;
  saveHistoryToggle.checked = userPrefs.saveHistory;
  newtabToggle.checked = userPrefs.openInNewTab;
  limitSelect.value = String(userPrefs.resultsLimit);
  applyTheme(userPrefs.theme);
}

async function loadUserFeedback(user) {
  userFeedback = {};
  if (!user) return;
  try {
    const snap = await getDocs(collection(db, "users", user.uid, "feedback"));
    snap.forEach((entry) => {
      const val = entry.data()?.rating;
      if (val === "up" || val === "down") {
        userFeedback[entry.id] = val;
      }
    });
  } catch {
    // Non-blocking
  }
}

async function loadUserBookmarks(user) {
  userBookmarks = {};
  if (!user) return;
  try {
    const snap = await getDocs(collection(db, "users", user.uid, "bookmarks"));
    snap.forEach((entry) => {
      userBookmarks[entry.id] = entry.data();
    });
  } catch {
    // Non-blocking
  }
}

async function loadUserProfile(user) {
  try {
    const snap = await getDoc(doc(db, "users", user.uid));
    if (snap.exists()) {
      const data = snap.data();
      userPrefs = {
        nickname: data.nickname || "",
        avatarUrl: data.avatarUrl || "",
        theme: data.theme || "system",
        saveHistory: data.saveHistory !== false,
        openInNewTab: data.openInNewTab !== false,
        resultsLimit: Number(data.resultsLimit) || 20
      };
    } else {
      userPrefs = {
        nickname: user.displayName || "",
        avatarUrl: user.photoURL || "",
        theme: "system",
        saveHistory: true,
        openInNewTab: true,
        resultsLimit: 20
      };
    }
  } catch {
    userPrefs = {
      nickname: user.displayName || "",
      avatarUrl: user.photoURL || "",
      theme: "system",
      saveHistory: true,
      openInNewTab: true,
      resultsLimit: 20
    };
  }
  pendingAvatarDataUrl = null;
  updateProfileUI();
  await Promise.all([loadUserFeedback(user), loadUserBookmarks(user)]);
}

function renderSavedList() {
  savedList.textContent = "";
  const entries = Object.entries(userBookmarks);

  if (entries.length === 0) {
    const empty = document.createElement("p");
    empty.className = "status";
    empty.textContent = "No saved bookmarks yet. Click ☆ Save on any result!";
    savedList.appendChild(empty);
    return;
  }

  for (const [pageKey, data] of entries) {
    const row = document.createElement("div");
    row.className = "history-item";

    const link = document.createElement("a");
    link.className = "saved-link";
    link.textContent = data.title || data.url;
    link.href = isSafeHttpUrl(data.url) ? data.url : "#";
    if (userPrefs.openInNewTab) {
      link.target = "_blank";
      link.rel = "noopener noreferrer";
    }

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "history-del";
    delBtn.setAttribute("aria-label", "Remove bookmark");
    delBtn.textContent = "×";
    delBtn.addEventListener("click", async () => {
      if (!currentUser) return;
      await deleteDoc(doc(db, "users", currentUser.uid, "bookmarks", pageKey));
      delete userBookmarks[pageKey];
      renderSavedList();
    });

    row.append(link, delBtn);
    savedList.appendChild(row);
  }
}

async function toggleBookmark(item, saveBtn, noteEl) {
  if (!currentUser) {
    noteEl.textContent = "Sign in to save bookmarks";
    return;
  }

  const pageKey = String(item.id);
  const ref = doc(db, "users", currentUser.uid, "bookmarks", pageKey);

  try {
    if (userBookmarks[pageKey]) {
      await deleteDoc(ref);
      delete userBookmarks[pageKey];
      saveBtn.classList.remove("active-save");
      saveBtn.textContent = "☆ Save";
      noteEl.textContent = "Removed from Saved";
    } else {
      const payload = {
        title: item.title,
        url: item.url,
        snippet: item.snippet,
        savedAt: serverTimestamp()
      };
      await setDoc(ref, payload);
      userBookmarks[pageKey] = payload;
      saveBtn.classList.add("active-save");
      saveBtn.textContent = "★ Saved";
      noteEl.textContent = "Saved to bookmarks!";
    }
  } catch {
    noteEl.textContent = "Could not update bookmark";
  }
}

async function loadHistory() {
  historyList.textContent = "";
  if (!currentUser) return;

  try {
    const q = fsQuery(
      collection(db, "users", currentUser.uid, "history"),
      orderBy("createdAt", "desc"),
      limit(30)
    );
    const snap = await getDocs(q);

    if (snap.empty) {
      const empty = document.createElement("p");
      empty.className = "status";
      empty.textContent = "No saved searches yet.";
      historyList.appendChild(empty);
      return;
    }

    snap.forEach((entry) => {
      const data = entry.data();
      const row = document.createElement("div");
      row.className = "history-item";

      const queryBtn = document.createElement("button");
      queryBtn.type = "button";
      queryBtn.className = "history-query";
      queryBtn.textContent = data.query;
      queryBtn.addEventListener("click", () => {
        input.value = data.query;
        closeModal();
        runSearch(data.query);
      });

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "history-del";
      delBtn.setAttribute("aria-label", "Delete search");
      delBtn.textContent = "×";
      delBtn.addEventListener("click", async () => {
        await deleteDoc(doc(db, "users", currentUser.uid, "history", entry.id));
        loadHistory();
      });

      row.append(queryBtn, delBtn);
      historyList.appendChild(row);
    });
  } catch {
    const err = document.createElement("p");
    err.className = "status";
    err.textContent = "Could not load search history.";
    historyList.appendChild(err);
  }
}

async function saveSearchToHistory(searchText) {
  if (!currentUser || !userPrefs.saveHistory) return;
  try {
    await addDoc(collection(db, "users", currentUser.uid, "history"), {
      query: searchText,
      createdAt: serverTimestamp()
    });
  } catch {
    // Non-blocking if offline
  }
}

async function setResultFeedback(item, rating, upBtn, downBtn, noteEl, searchText) {
  if (!currentUser) {
    noteEl.textContent = "Sign in to save feedback";
    return;
  }

  const pageKey = String(item.id);
  const current = userFeedback[pageKey];
  const ref = doc(db, "users", currentUser.uid, "feedback", pageKey);

  try {
    if (current === rating) {
      await deleteDoc(ref);
      delete userFeedback[pageKey];
      upBtn.classList.remove("active-up");
      downBtn.classList.remove("active-down");
      noteEl.textContent = "Feedback removed";
    } else {
      await setDoc(ref, {
        rating,
        title: item.title,
        url: item.url,
        query: searchText,
        updatedAt: serverTimestamp()
      });
      userFeedback[pageKey] = rating;
      upBtn.classList.toggle("active-up", rating === "up");
      downBtn.classList.toggle("active-down", rating === "down");
      noteEl.textContent = "Thanks for the feedback!";
    }
  } catch {
    noteEl.textContent = "Could not save feedback";
  }
}

function resizeImageToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 128;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        resolve(canvas.toDataURL("image/jpeg", 0.78));
      };
      img.onerror = reject;
      img.src = reader.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function openModal() {
  profileMsg.textContent = "";
  settingsMsg.textContent = "";
  modalOverlay.classList.remove("hidden");
  loadHistory();
  renderSavedList();
}

function closeModal() {
  modalOverlay.classList.add("hidden");
}

// Quick suggestion chips
chips.forEach((chip) => {
  chip.addEventListener("click", () => {
    const q = chip.dataset.query || "";
    input.value = q;
    runSearch(q);
  });
});

// Modal tabs & controls
profileBtn.addEventListener("click", openModal);
modalClose.addEventListener("click", closeModal);
modalOverlay.addEventListener("click", (e) => {
  if (e.target === modalOverlay) closeModal();
});

tabButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    const target = btn.dataset.tab;
    tabButtons.forEach((b) => b.classList.toggle("active", b === btn));
    Object.entries(tabPanels).forEach(([key, panel]) => {
      panel.classList.toggle("hidden", key !== target);
    });
    if (target === "history") loadHistory();
    if (target === "saved") renderSavedList();
  });
});

avatarUpload.addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const dataUrl = await resizeImageToDataUrl(file);
    pendingAvatarDataUrl = dataUrl;
    previewAvatar.src = dataUrl;
    previewAvatar.classList.remove("hidden");
    profileMsg.textContent = "Photo ready—click Save profile to keep it.";
  } catch {
    profileMsg.textContent = "Could not load that image.";
  }
});

resetAvatarBtn.addEventListener("click", () => {
  pendingAvatarDataUrl = currentUser?.photoURL || "";
  if (pendingAvatarDataUrl) {
    previewAvatar.src = pendingAvatarDataUrl;
    previewAvatar.classList.remove("hidden");
  }
  profileMsg.textContent = "Reset to Google photo—click Save profile.";
});

saveProfileBtn.addEventListener("click", async () => {
  if (!currentUser) return;
  const nickname = nicknameInput.value.trim().slice(0, 40);
  const avatarUrl = pendingAvatarDataUrl !== null ? pendingAvatarDataUrl : userPrefs.avatarUrl;
  try {
    await setDoc(
      doc(db, "users", currentUser.uid),
      { nickname, avatarUrl, updatedAt: serverTimestamp() },
      { merge: true }
    );
    userPrefs.nickname = nickname;
    userPrefs.avatarUrl = avatarUrl;
    pendingAvatarDataUrl = null;
    updateProfileUI();
    profileMsg.textContent = "Profile saved!";
  } catch {
    profileMsg.textContent = "Could not save profile.";
  }
});

clearSavedBtn.addEventListener("click", async () => {
  if (!currentUser) return;
  if (!confirm("Remove all saved bookmarks?")) return;
  const snap = await getDocs(collection(db, "users", currentUser.uid, "bookmarks"));
  await Promise.all(
    snap.docs.map((entry) => deleteDoc(doc(db, "users", currentUser.uid, "bookmarks", entry.id)))
  );
  userBookmarks = {};
  renderSavedList();
});

saveHistoryToggle.addEventListener("change", async () => {
  if (!currentUser) return;
  userPrefs.saveHistory = saveHistoryToggle.checked;
  await setDoc(
    doc(db, "users", currentUser.uid),
    { saveHistory: userPrefs.saveHistory },
    { merge: true }
  );
});

clearHistoryBtn.addEventListener("click", async () => {
  if (!currentUser) return;
  if (!confirm("Delete all saved search history?")) return;
  const snap = await getDocs(collection(db, "users", currentUser.uid, "history"));
  await Promise.all(
    snap.docs.map((entry) => deleteDoc(doc(db, "users", currentUser.uid, "history", entry.id)))
  );
  loadHistory();
});

themeSelect.addEventListener("change", () => applyTheme(themeSelect.value));

saveSettingsBtn.addEventListener("click", async () => {
  if (!currentUser) return;
  const theme = themeSelect.value;
  const openInNewTab = newtabToggle.checked;
  const resultsLimit = Number(limitSelect.value) || 20;
  try {
    await setDoc(
      doc(db, "users", currentUser.uid),
      { theme, openInNewTab, resultsLimit, updatedAt: serverTimestamp() },
      { merge: true }
    );
    userPrefs.theme = theme;
    userPrefs.openInNewTab = openInNewTab;
    userPrefs.resultsLimit = resultsLimit;
    applyTheme(theme);
    settingsMsg.textContent = "Settings saved!";
  } catch {
    settingsMsg.textContent = "Could not save settings.";
  }
});

deleteDataBtn.addEventListener("click", async () => {
  if (!currentUser) return;
  if (!confirm("Delete your saved profile, photo, bookmarks, settings, feedback, and search history?")) return;
  const [historySnap, feedbackSnap, bookmarksSnap] = await Promise.all([
    getDocs(collection(db, "users", currentUser.uid, "history")),
    getDocs(collection(db, "users", currentUser.uid, "feedback")),
    getDocs(collection(db, "users", currentUser.uid, "bookmarks"))
  ]);
  await Promise.all([
    ...historySnap.docs.map((entry) => deleteDoc(doc(db, "users", currentUser.uid, "history", entry.id))),
    ...feedbackSnap.docs.map((entry) => deleteDoc(doc(db, "users", currentUser.uid, "feedback", entry.id))),
    ...bookmarksSnap.docs.map((entry) => deleteDoc(doc(db, "users", currentUser.uid, "bookmarks", entry.id)))
  ]);
  await deleteDoc(doc(db, "users", currentUser.uid));
  userFeedback = {};
  userBookmarks = {};
  await loadUserProfile(currentUser);
  loadHistory();
  renderSavedList();
  settingsMsg.textContent = "All saved data deleted.";
});

// Auth listeners
onAuthStateChanged(auth, async (user) => {
  currentUser = user;
  if (user) {
    signinBtn.classList.add("hidden");
    profileBtn.classList.remove("hidden");
    await loadUserProfile(user);
  } else {
    signinBtn.classList.remove("hidden");
    profileBtn.classList.add("hidden");
    closeModal();
    userFeedback = {};
    userBookmarks = {};
    userPrefs.theme = "system";
    applyTheme("system");
  }
});

signinBtn.addEventListener("click", async () => {
  try {
    await signInWithPopup(auth, provider);
  } catch {
    statusEl.textContent = "Sign-in was cancelled or blocked. Please try again.";
  }
});

signoutBtn.addEventListener("click", async () => {
  closeModal();
  await signOut(auth);
});

// Search logic
function renderResults(searchText, results) {
  resultsEl.textContent = "";
  const shown = results.slice(0, userPrefs.resultsLimit);

  if (shown.length === 0) {
    statusEl.textContent = `No results found for "${searchText}".`;
    return;
  }

  statusEl.textContent = `Showing ${shown.length} result(s) for "${searchText}".`;

  for (const item of shown) {
    const card = document.createElement("article");
    card.className = "result-item";

    const titleLink = document.createElement("a");
    titleLink.className = "result-title";
    titleLink.textContent = item.title;
    titleLink.href = isSafeHttpUrl(item.url) ? item.url : "#";
    if (userPrefs.openInNewTab) {
      titleLink.target = "_blank";
      titleLink.rel = "noopener noreferrer";
    }

    const urlLine = document.createElement("div");
    urlLine.className = "result-url";
    urlLine.textContent = item.url;

    const snippet = document.createElement("p");
    snippet.className = "result-snippet";
    snippet.textContent = item.snippet;

    const feedbackRow = document.createElement("div");
    feedbackRow.className = "feedback-row";

    const pageKey = String(item.id);
    const saveBtn = document.createElement("button");
    saveBtn.type = "button";
    saveBtn.className = "feedback-btn";
    if (userBookmarks[pageKey]) {
      saveBtn.classList.add("active-save");
      saveBtn.textContent = "★ Saved";
    } else {
      saveBtn.textContent = "☆ Save";
    }

    const upBtn = document.createElement("button");
    upBtn.type = "button";
    upBtn.className = "feedback-btn";
    upBtn.textContent = "👍 Helpful";

    const downBtn = document.createElement("button");
    downBtn.type = "button";
    downBtn.className = "feedback-btn";
    downBtn.textContent = "👎 Not helpful";

    const noteEl = document.createElement("span");
    noteEl.className = "feedback-note";

    const savedRating = userFeedback[pageKey];
    if (savedRating === "up") upBtn.classList.add("active-up");
    if (savedRating === "down") downBtn.classList.add("active-down");

    saveBtn.addEventListener("click", () => toggleBookmark(item, saveBtn, noteEl));
    upBtn.addEventListener("click", () =>
      setResultFeedback(item, "up", upBtn, downBtn, noteEl, searchText)
    );
    downBtn.addEventListener("click", () =>
      setResultFeedback(item, "down", upBtn, downBtn, noteEl, searchText)
    );

    feedbackRow.append(saveBtn, upBtn, downBtn, noteEl);
    card.append(titleLink, urlLine, snippet, feedbackRow);
    resultsEl.appendChild(card);
  }
}

const aiBox = document.getElementById("ai-box");
const aiText = document.getElementById("ai-text");

async function fetchAiAnswer(cleanQuery) {
  aiBox.classList.remove("hidden");
  aiText.textContent = "Thinking...";

  try {
    const res = await fetch(`/api/ask?q=${encodeURIComponent(cleanQuery)}`);
    const data = await res.json();

    if (!res.ok || !data.answer) {
      aiText.textContent = data.error || "Could not generate an AI answer right now.";
      return;
    }

    aiText.textContent = data.answer;
  } catch {
    aiText.textContent = "AI answer unavailable right now.";
  }
}

async function runSearch(rawQuery) {
  const cleanQuery = rawQuery.trim();
  if (!cleanQuery) return;

  statusEl.textContent = "Searching...";
  resultsEl.textContent = "";
  saveSearchToHistory(cleanQuery);
  fetchAiAnswer(cleanQuery);

  try {
    const res = await fetch(`/api/search?q=${encodeURIComponent(cleanQuery)}`);
    const data = await res.json();

    if (!res.ok) {
      throw new Error(data.error || "Request failed");
    }

    renderResults(cleanQuery, data.results || []);
  } catch {
    statusEl.textContent = "Something went wrong. Please try again.";
  }
}

form.addEventListener("submit", (e) => {
  e.preventDefault();
  runSearch(input.value);
});

// --- Live Weather Card (Open-Meteo) ---
(function initLiveWeather() {
  const weatherBox = document.getElementById("weather-box");
  const weatherTitle = document.getElementById("weather-title");
  const weatherText = document.getElementById("weather-text");
  if (!weatherBox || !weatherTitle || !weatherText) return;

  function extractWeatherCity(raw) {
    const q = String(raw || "")
      .trim()
      .replace(/[?.!]+$/g, "")
      .trim();
    if (!/\bweather\b/i.test(q)) return null;

    const city = q
      .replace(/\b(current|today'?s?|live|now|forecast|report|temperature)\b/gi, " ")
      .replace(/\bweather\b/gi, " ")
      .replace(/\b(in|at|for|of)\b/gi, " ")
      .replace(/\s+/g, " ")
      .trim();

    if (!city || city.length < 2 || city.length > 60) return null;
    return city;
  }

  async function updateWeatherCard(rawQuery) {
    const city = extractWeatherCity(rawQuery);
    if (!city) {
      weatherBox.classList.add("hidden");
      return;
    }

    weatherTitle.textContent = `🌤️ Checking weather in ${city}...`;
    weatherText.textContent = "";
    weatherBox.classList.remove("hidden");

    try {
      const res = await fetch(`/api/weather?city=${encodeURIComponent(city)}`);
      if (!res.ok) {
        weatherBox.classList.add("hidden");
        return;
      }
      const data = await res.json();
      const place = data.country ? `${data.city}, ${data.country}` : data.city;
      weatherTitle.textContent = `🌤️ Live Weather — ${place}`;
      weatherText.textContent =
        `${data.temperature}°C · ${data.condition} ` +
        `(Feels like ${data.feelsLike}°C · Humidity ${data.humidity}% · Wind ${data.windSpeed} km/h)`;
    } catch (_) {
      weatherBox.classList.add("hidden");
    }
  }

  const form = document.querySelector("form");
  if (form) {
    form.addEventListener("submit", () => {
      const input = form.querySelector("input");
      if (input) updateWeatherCard(input.value);
    });
  }

  document.querySelectorAll(".chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      updateWeatherCard(chip.dataset.query || chip.textContent || "");
    });
  });

  const initialQuery = new URLSearchParams(window.location.search).get("q");
  if (initialQuery) updateWeatherCard(initialQuery);
})();

// --- Structured AI Code Blocks + Copy Button ---
(function initAiCodeBlocks() {
  const aiText = document.getElementById("ai-text");
  if (!aiText) return;

  function copyToClipboard(text, btn) {
    const done = () => {
      btn.textContent = "Copied!";
      setTimeout(() => {
        btn.textContent = "Copy";
      }, 1800);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(() => {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        try {
          document.execCommand("copy");
          done();
        } catch (_) {}
        document.body.removeChild(ta);
      });
    }
  }

  function formatAiText() {
    if (aiText.querySelector(".code-block-wrap")) return;
    const raw = aiText.textContent || "";
    if (!raw.includes("```")) return;

    const regex = /```([a-zA-Z0-9_+#.-]*)\r?\n([\s\S]*?)```/g;
    const frag = document.createDocumentFragment();
    let lastIndex = 0;
    let found = false;
    let match;

    while ((match = regex.exec(raw)) !== null) {
      found = true;
      if (match.index > lastIndex) {
        const before = raw.slice(lastIndex, match.index).trim();
        if (before) {
          const p = document.createElement("p");
          p.textContent = before;
          frag.appendChild(p);
        }
      }

      const lang = match[1] || "code";
      const code = match[2].replace(/\r\n/g, "\n").replace(/\n$/, "");

      const wrap = document.createElement("div");
      wrap.className = "code-block-wrap";

      const header = document.createElement("div");
      header.className = "code-block-header";

      const langEl = document.createElement("span");
      langEl.className = "code-lang";
      langEl.textContent = lang;

      const copyBtn = document.createElement("button");
      copyBtn.type = "button";
      copyBtn.className = "copy-code-btn";
      copyBtn.textContent = "Copy";
      copyBtn.addEventListener("click", () => copyToClipboard(code, copyBtn));

      header.appendChild(langEl);
      header.appendChild(copyBtn);

      const pre = document.createElement("pre");
      const codeEl = document.createElement("code");
      codeEl.textContent = code;
      pre.appendChild(codeEl);

      wrap.appendChild(header);
      wrap.appendChild(pre);
      frag.appendChild(wrap);

      lastIndex = regex.lastIndex;
    }

    if (!found) return;

    if (lastIndex < raw.length) {
      const after = raw.slice(lastIndex).trim();
      if (after) {
        const p = document.createElement("p");
        p.textContent = after;
        frag.appendChild(p);
      }
    }

    observer.disconnect();
    aiText.textContent = "";
    aiText.appendChild(frag);
    observer.observe(aiText, { childList: true, characterData: true, subtree: true });
  }

  const observer = new MutationObserver(formatAiText);
  observer.observe(aiText, { childList: true, characterData: true, subtree: true });
  formatAiText();
})();

// --- Voice Search Mic Button + "/" Keyboard Shortcut ---
(function initVoiceAndShortcut() {
  const form = document.querySelector("form");
  const input = form ? form.querySelector('input[type="search"], input[type="text"], input') : null;
  if (!form || !input) return;

  // Press "/" anywhere outside an input to focus the search box
  document.addEventListener("keydown", (e) => {
    const tag = (document.activeElement?.tagName || "").toLowerCase();
    if (e.key === "/" && tag !== "input" && tag !== "textarea" && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      input.focus();
      input.select();
    }
  });

  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) return; // Hide mic on browsers without voice support

  const micBtn = document.createElement("button");
  micBtn.type = "button";
  micBtn.className = "voice-btn";
  micBtn.title = "Voice search";
  micBtn.setAttribute("aria-label", "Voice search");
  micBtn.textContent = "🎤";

  const submitBtn = form.querySelector('button[type="submit"], input[type="submit"]');
  if (submitBtn && submitBtn.parentNode === form) {
    form.insertBefore(micBtn, submitBtn);
  } else {
    input.insertAdjacentElement("afterend", micBtn);
  }

  let recognition = null;
  let listening = false;

  micBtn.addEventListener("click", () => {
    if (listening && recognition) {
      recognition.stop();
      return;
    }

    recognition = new SpeechRecognition();
    recognition.lang = "en-IN";
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      listening = true;
      micBtn.classList.add("listening");
      input.placeholder = "Listening...";
    };

    recognition.onresult = (event) => {
      const transcript = event?.results?.[0]?.[0]?.transcript?.trim() || "";
      if (!transcript) return;
      input.value = transcript;
      if (form.requestSubmit) {
        form.requestSubmit();
      } else {
        form.dispatchEvent(new Event("submit", { cancelable: true, bubbles: true }));
      }
    };

    recognition.onerror = () => {
      listening = false;
      micBtn.classList.remove("listening");
      input.placeholder = "Search QuickFind...";
    };

    recognition.onend = () => {
      listening = false;
      micBtn.classList.remove("listening");
      input.placeholder = "Search QuickFind...";
    };

    recognition.start();
  });
})();
// --- Live Autocomplete Suggestions ---
(function initAutocomplete() {
  const form = document.querySelector("form");
  const input = form ? form.querySelector('input[type="search"], input[type="text"], input') : null;
  if (!form || !input) return;

  input.setAttribute("autocomplete", "off");

  const box = document.createElement("div");
  box.className = "qf-suggest-box hidden";
  form.insertAdjacentElement("afterend", box);

  let timer = null;
  let lastQuery = "";

  function hideBox() {
    box.classList.add("hidden");
    box.textContent = "";
  }

  function renderSuggestions(items) {
    box.textContent = "";
    if (!items || items.length === 0) {
      hideBox();
      return;
    }
    for (const text of items) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "qf-suggest-item";
      btn.textContent = text;
      btn.addEventListener("mousedown", (e) => {
        e.preventDefault();
        input.value = text;
        hideBox();
        if (form.requestSubmit) {
          form.requestSubmit();
        } else {
          form.dispatchEvent(new Event("submit", { cancelable: true, bubbles: true }));
        }
      });
      box.appendChild(btn);
    }
    box.classList.remove("hidden");
  }

  input.addEventListener("input", () => {
    const q = input.value.trim();
    clearTimeout(timer);
    if (q.length < 2) {
      hideBox();
      return;
    }
    timer = setTimeout(async () => {
      lastQuery = q;
      try {
        const res = await fetch(`/api/suggest?q=${encodeURIComponent(q)}`);
        if (!res.ok) return;
        const data = await res.json();
        if (input.value.trim() === lastQuery) {
          renderSuggestions(data.suggestions || []);
        }
      } catch (_) {
        hideBox();
      }
    }, 180);
  });

  form.addEventListener("submit", hideBox);
  input.addEventListener("blur", () => setTimeout(hideBox, 150));
})();

// --- Follow-up Chat Memory inside AI Box (Full Thread View) ---
(function initFollowUpChat() {
  const aiBox = document.getElementById("ai-box");
  const aiText = document.getElementById("ai-text");
  const mainForm = document.querySelector("form");
  const mainInput = mainForm ? mainForm.querySelector('input[type="search"], input[type="text"], input') : null;
  if (!aiBox || !aiText) return;

  let chatHistory = [];
  let lastMainQuery = "";

  // Helper: render text + copyable code blocks safely inside any bubble
  function renderRichContent(container, raw) {
    container.textContent = "";
    const text = String(raw || "");
    if (!text.includes("```")) {
      container.textContent = text;
      return;
    }

    const regex = /```([a-zA-Z0-9_+#.-]*)\r?\n([\s\S]*?)```/g;
    let lastIndex = 0;
    let match;

    while ((match = regex.exec(text)) !== null) {
      if (match.index > lastIndex) {
        const before = text.slice(lastIndex, match.index).trim();
        if (before) {
          const p = document.createElement("p");
          p.textContent = before;
          container.appendChild(p);
        }
      }

      const lang = match[1] || "code";
      const code = match[2].replace(/\r\n/g, "\n").replace(/\n$/, "");

      const wrap = document.createElement("div");
      wrap.className = "code-block-wrap";

      const header = document.createElement("div");
      header.className = "code-block-header";

      const langEl = document.createElement("span");
      langEl.className = "code-lang";
      langEl.textContent = lang;

      const copyBtn = document.createElement("button");
      copyBtn.type = "button";
      copyBtn.className = "copy-code-btn";
      copyBtn.textContent = "Copy";
      copyBtn.addEventListener("click", () => {
        const done = () => {
          copyBtn.textContent = "Copied!";
          setTimeout(() => { copyBtn.textContent = "Copy"; }, 1800);
        };
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(code).then(done).catch(() => {});
        }
      });

      header.appendChild(langEl);
      header.appendChild(copyBtn);

      const pre = document.createElement("pre");
      const codeEl = document.createElement("code");
      codeEl.textContent = code;
      pre.appendChild(codeEl);

      wrap.appendChild(header);
      wrap.appendChild(pre);
      container.appendChild(wrap);

      lastIndex = regex.lastIndex;
    }

    if (lastIndex < text.length) {
      const after = text.slice(lastIndex).trim();
      if (after) {
        const p = document.createElement("p");
        p.textContent = after;
        container.appendChild(p);
      }
    }
  }

  // Scrollable thread container + follow-up bar
  const thread = document.createElement("div");
  thread.className = "qf-thread hidden";

  const wrap = document.createElement("div");
  wrap.className = "qf-followup-wrap";

  const fForm = document.createElement("form");
  fForm.className = "qf-followup-form";

  const fInput = document.createElement("input");
  fInput.type = "text";
  fInput.className = "qf-followup-input";
  fInput.maxLength = 300;
  fInput.placeholder = "Ask a follow-up question...";

  const fBtn = document.createElement("button");
  fBtn.type = "submit";
  fBtn.className = "chip";
  fBtn.textContent = "Ask";

  fForm.appendChild(fInput);
  fForm.appendChild(fBtn);

  const meta = document.createElement("div");
  meta.className = "qf-followup-meta";

  const statusText = document.createElement("span");
  statusText.textContent = "Memory ready (up to 3 Q&A turns)";

  const resetBtn = document.createElement("button");
  resetBtn.type = "button";
  resetBtn.className = "chip";
  resetBtn.textContent = "Clear chat";
  resetBtn.addEventListener("click", () => {
    chatHistory = [];
    thread.textContent = "";
    thread.classList.add("hidden");
    statusText.textContent = "Chat thread cleared";
    fInput.value = "";
  });

  meta.appendChild(statusText);
  meta.appendChild(resetBtn);
  wrap.appendChild(fForm);
  wrap.appendChild(meta);

  const aiNote = aiBox.querySelector(".ai-note");
  if (aiNote) {
    aiBox.insertBefore(thread, aiNote);
    aiBox.insertBefore(wrap, aiNote);
  } else {
    aiBox.appendChild(thread);
    aiBox.appendChild(wrap);
  }

  function resetForNewSearch(q) {
    lastMainQuery = q;
    chatHistory = [];
    thread.textContent = "";
    thread.classList.add("hidden");
    statusText.textContent = "Memory ready (up to 3 Q&A turns)";
  }

  if (mainForm && mainInput) {
    mainForm.addEventListener("submit", () => {
      const q = mainInput.value.trim();
      if (q) resetForNewSearch(q);
    });
  }

  document.querySelectorAll(".chip").forEach((chip) => {
    if (chip.closest(".qf-followup-wrap")) return;
    chip.addEventListener("click", () => {
      const q = (chip.dataset.query || chip.textContent || "").trim();
      if (q) resetForNewSearch(q);
    });
  });

  const histObserver = new MutationObserver(() => {
    if (aiText.querySelector(".code-block-wrap")) return;
    const raw = (aiText.textContent || "").trim();
    if (
      raw &&
      lastMainQuery &&
      chatHistory.length === 0 &&
      !/^(thinking|generating|loading|checking|searching)/i.test(raw) &&
      !/unavailable|limit reached|too many|error/i.test(raw)
    ) {
      chatHistory = [
        { role: "user", text: lastMainQuery },
        { role: "model", text: raw.slice(0, 1200) },
      ];
      statusText.textContent = "Remembering 1 Q&A turn";
    }
  });
  histObserver.observe(aiText, { childList: true, characterData: true, subtree: true });

  fForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const q = fInput.value.trim();
    if (!q) return;

    fBtn.disabled = true;
    fInput.disabled = true;
    statusText.textContent = "Thinking with memory...";

    // Append user bubble right away
    thread.classList.remove("hidden");
    const userBubble = document.createElement("div");
    userBubble.className = "qf-msg qf-msg-user";
    userBubble.textContent = q;
    thread.appendChild(userBubble);
    thread.scrollTop = thread.scrollHeight;
    fInput.value = "";

    try {
      const res = await fetch("/api/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: q, history: chatHistory }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.answer) {
        const errBubble = document.createElement("div");
        errBubble.className = "qf-msg qf-msg-ai";
        errBubble.textContent = data.error || "Could not answer follow-up.";
        thread.appendChild(errBubble);
        statusText.textContent = data.error || "Could not answer follow-up.";
        return;
      }

      const aiBubble = document.createElement("div");
      aiBubble.className = "qf-msg qf-msg-ai";
      renderRichContent(aiBubble, data.answer);
      thread.appendChild(aiBubble);
      thread.scrollTop = thread.scrollHeight;

      chatHistory.push({ role: "user", text: q });
      chatHistory.push({ role: "model", text: String(data.answer).slice(0, 1200) });
      if (chatHistory.length > 6) chatHistory = chatHistory.slice(-6);

      const turns = Math.floor(chatHistory.length / 2);
      statusText.textContent = `Remembering ${turns} Q&A turn${turns === 1 ? "" : "s"}`;
    } catch (_) {
      statusText.textContent = "Network error. Please try again.";
    } finally {
      fBtn.disabled = false;
      fInput.disabled = false;
      fInput.focus();
    }
  });
})();

// --- Google-Style Search Tabs (All | Images | Videos | News | Maps) + Live Photos ---
(function initSearchTabsAndImages() {
  const aiBox = document.getElementById("ai-box");
  const weatherBox = document.getElementById("weather-box");
  const resultsEl = document.getElementById("results");
  const statusEl = document.getElementById("status");
  const mainForm = document.querySelector("form");
  const mainInput = mainForm ? mainForm.querySelector('input[type="search"], input[type="text"], input') : null;
  if (!aiBox || !mainForm || !mainInput) return;

  const anchor = weatherBox || aiBox;
  let currentQuery = "";
  let activeTab = "all";
  let cachedImages = [];

  // 1. Build Tabs bar
  const tabsBar = document.createElement("nav");
  tabsBar.className = "qf-tabs hidden";
  tabsBar.setAttribute("aria-label", "Search categories");

  const tabDefs = [
    { id: "all", label: "All" },
    { id: "images", label: "Images" },
    { id: "videos", label: "Videos" },
    { id: "news", label: "News" },
    { id: "maps", label: "Maps" },
  ];

  const tabButtons = {};
  for (const def of tabDefs) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = def.id === "all" ? "qf-tab active" : "qf-tab";
    btn.textContent = def.label;
    btn.addEventListener("click", () => switchTab(def.id));
    tabsBar.appendChild(btn);
    tabButtons[def.id] = btn;
  }

  // 2. Inline photo strip box (shown in "All" view)
  const imgStripBox = document.createElement("section");
  imgStripBox.className = "ai-box hidden";
  const imgStripHeader = document.createElement("div");
  imgStripHeader.className = "ai-header";
  imgStripHeader.textContent = "🖼️ Related Images";
  const imgStrip = document.createElement("div");
  imgStrip.className = "qf-img-strip";
  const seeAllBtn = document.createElement("button");
  seeAllBtn.type = "button";
  seeAllBtn.className = "chip";
  seeAllBtn.textContent = "View all images →";
  seeAllBtn.style.marginTop = "10px";
  seeAllBtn.addEventListener("click", () => switchTab("images"));
  imgStripBox.appendChild(imgStripHeader);
  imgStripBox.appendChild(imgStrip);
  imgStripBox.appendChild(seeAllBtn);

  // 3. Dedicated tab panel (used for Images / Videos / News / Maps)
  const tabPanel = document.createElement("section");
  tabPanel.className = "ai-box hidden";

  anchor.insertAdjacentElement("beforebegin", tabsBar);
  aiBox.insertAdjacentElement("beforebegin", imgStripBox);
  tabsBar.insertAdjacentElement("afterend", tabPanel);

  function buildImageCard(img) {
    const a = document.createElement("a");
    a.className = "qf-img-card";
    a.href = img.url.startsWith("https://") ? img.url : "#";
    a.target = "_blank";
    a.rel = "noopener noreferrer";

    const el = document.createElement("img");
    el.src = img.thumb;
    el.alt = img.title || "Search image";
    el.loading = "lazy";

    const cap = document.createElement("span");
    cap.className = "qf-img-caption";
    cap.textContent = img.title || "Image";

    a.appendChild(el);
    a.appendChild(cap);
    return a;
  }

  function makeExtLink(label, href) {
    const a = document.createElement("a");
    a.className = "chip";
    a.href = href;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.textContent = label;
    a.style.textDecoration = "none";
    return a;
  }

  function renderStrip() {
    imgStrip.textContent = "";
    if (!cachedImages.length) {
      imgStripBox.classList.add("hidden");
      return;
    }
    for (const img of cachedImages.slice(0, 4)) {
      imgStrip.appendChild(buildImageCard(img));
    }
    if (activeTab === "all") imgStripBox.classList.remove("hidden");
  }

  function renderTabPanel() {
    tabPanel.textContent = "";
    if (activeTab === "all" || !currentQuery) {
      tabPanel.classList.add("hidden");
      return;
    }

    const encoded = encodeURIComponent(currentQuery);
    const header = document.createElement("div");
    header.className = "ai-header";
    tabPanel.appendChild(header);

    if (activeTab === "images") {
      header.textContent = `🖼️ Images for "${currentQuery}"`;
      if (!cachedImages.length) {
        const msg = document.createElement("p");
        msg.className = "ai-text";
        msg.textContent = "No free Wikimedia photos found for this query.";
        tabPanel.appendChild(msg);
      } else {
        const grid = document.createElement("div");
        grid.className = "qf-img-grid";
        for (const img of cachedImages) {
          grid.appendChild(buildImageCard(img));
        }
        tabPanel.appendChild(grid);
      }
    } else if (activeTab === "videos") {
      header.textContent = `🎬 Videos for "${currentQuery}"`;
      const p = document.createElement("p");
      p.className = "ai-text";
      p.textContent = "Open video search results for this topic:";
      const links = document.createElement("div");
      links.className = "qf-tab-panel-links";
      links.appendChild(makeExtLink("Search on YouTube →", `https://www.youtube.com/results?search_query=${encoded}`));
      links.appendChild(makeExtLink("Tutorials on YouTube →", `https://www.youtube.com/results?search_query=${encodeURIComponent(currentQuery + " tutorial")}`));
      tabPanel.appendChild(p);
      tabPanel.appendChild(links);
    } else if (activeTab === "news") {
      header.textContent = `📰 News for "${currentQuery}"`;
      const p = document.createElement("p");
      p.className = "ai-text";
      p.textContent = "Open live headlines and recent coverage:";
      const links = document.createElement("div");
      links.className = "qf-tab-panel-links";
      links.appendChild(makeExtLink("Google News →", `https://news.google.com/search?q=${encoded}&hl=en-IN&gl=IN&ceid=IN:en`));
      links.appendChild(makeExtLink("The Hindu →", `https://www.thehindu.com/search/?q=${encoded}`));
      links.appendChild(makeExtLink("BBC News →", `https://www.bbc.co.uk/search?q=${encoded}`));
      tabPanel.appendChild(p);
      tabPanel.appendChild(links);
    } else if (activeTab === "maps") {
      header.textContent = `🗺️ Maps for "${currentQuery}"`;
      const p = document.createElement("p");
      p.className = "ai-text";
      p.textContent = "Open this location on interactive maps:";
      const links = document.createElement("div");
      links.className = "qf-tab-panel-links";
      links.appendChild(makeExtLink("Open in Google Maps →", `https://www.google.com/maps/search/?api=1&query=${encoded}`));
      links.appendChild(makeExtLink("Open in OpenStreetMap →", `https://www.openstreetmap.org/search?query=${encoded}`));
      tabPanel.appendChild(p);
      tabPanel.appendChild(links);
    }

    tabPanel.classList.remove("hidden");
  }

  function switchTab(id) {
    activeTab = id;
    for (const def of tabDefs) {
      tabButtons[def.id].classList.toggle("active", def.id === id);
    }

    const showAll = id === "all";
    aiBox.classList.toggle("hidden", !showAll);
    if (resultsEl) resultsEl.classList.toggle("hidden", !showAll);
    if (statusEl) statusEl.classList.toggle("hidden", !showAll);
    if (weatherBox && !showAll) weatherBox.classList.add("hidden");
    imgStripBox.classList.toggle("hidden", !showAll || !cachedImages.length);
    renderTabPanel();
  }

  async function runImageSearch(q) {
    currentQuery = String(q || "").trim();
    if (!currentQuery) return;

    tabsBar.classList.remove("hidden");
    cachedImages = [];
    imgStripBox.classList.add("hidden");
    switchTab("all");

    try {
      const res = await fetch(`/api/images?q=${encodeURIComponent(currentQuery)}`);
      if (!res.ok) return;
      const data = await res.json();
      if (currentQuery !== q.trim()) return;
      cachedImages = Array.isArray(data.images) ? data.images : [];
      renderStrip();
      if (activeTab === "images") renderTabPanel();
    } catch (_) {}
  }

  mainForm.addEventListener("submit", () => {
    const q = mainInput.value.trim();
    if (q) runImageSearch(q);
  });

  document.querySelectorAll(".chip").forEach((chip) => {
    if (chip.closest(".qf-followup-wrap")) return;
    chip.addEventListener("click", () => {
      const q = (chip.dataset.query || chip.textContent || "").trim();
      if (q) runImageSearch(q);
    });
  });

  const initialQuery = new URLSearchParams(window.location.search).get("q");
  if (initialQuery) runImageSearch(initialQuery);
})();


// ===== QuickFind Step 1: Dark/Light Theme + 9-Dot Apps Launcher =====
(function initThemeAndAppsLauncher() {
  if (document.querySelector(".qf-topbar")) return;

  const THEME_KEY = "qf-theme";

  function applyTheme(theme) {
    const isDark = theme === "dark";
    document.body.classList.toggle("qf-dark", isDark);
    themeBtn.textContent = isDark ? "☀️" : "🌙";
    themeBtn.setAttribute(
      "aria-label",
      isDark ? "Switch to light mode" : "Switch to dark mode"
    );
    themeBtn.title = isDark ? "Light mode" : "Dark mode";
  }

  // Top-right floating controls
  const topbar = document.createElement("div");
  topbar.className = "qf-topbar";

  const themeBtn = document.createElement("button");
  themeBtn.type = "button";
  themeBtn.className = "qf-icon-btn";

  const appsBtn = document.createElement("button");
  appsBtn.type = "button";
  appsBtn.className = "qf-icon-btn";
  appsBtn.setAttribute("aria-label", "Google apps");
  appsBtn.setAttribute("aria-expanded", "false");
  appsBtn.title = "Apps";
  appsBtn.textContent = "⋮⋮⋮";
  appsBtn.style.letterSpacing = "1px";
  appsBtn.style.fontSize = "15px";
  appsBtn.style.fontWeight = "700";

  topbar.appendChild(themeBtn);
  topbar.appendChild(appsBtn);
  document.body.appendChild(topbar);

  // Saved theme (defaults to light until toggled)
  let savedTheme = "light";
  try {
    savedTheme = localStorage.getItem(THEME_KEY) || "light";
  } catch {}
  applyTheme(savedTheme);

  themeBtn.addEventListener("click", () => {
    const next = document.body.classList.contains("qf-dark") ? "light" : "dark";
    applyTheme(next);
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {}
  });

  // 9-Dot Apps Launcher Popup
  const appsPopup = document.createElement("div");
  appsPopup.className = "qf-apps-popup";
  appsPopup.setAttribute("role", "menu");

  const title = document.createElement("div");
  title.className = "qf-apps-title";
  title.textContent = "Google Platforms";
  appsPopup.appendChild(title);

  const grid = document.createElement("div");
  grid.className = "qf-apps-grid";

  const apps = [
    { name: "Account", url: "https://myaccount.google.com", icon: "A", bg: "#1a73e8" },
    { name: "Drive", url: "https://drive.google.com", icon: "D", bg: "#0f9d58" },
    { name: "Gmail", url: "https://mail.google.com", icon: "M", bg: "#ea4335" },
    { name: "YouTube", url: "https://www.youtube.com", icon: "▶", bg: "#ff0000" },
    { name: "Gemini", url: "https://gemini.google.com", icon: "✦", bg: "#4285f4" },
    { name: "Maps", url: "https://maps.google.com", icon: "📍", bg: "#34a853" },
    { name: "Search", url: "https://www.google.com", icon: "G", bg: "#4285f4" },
    { name: "Calendar", url: "https://calendar.google.com", icon: "31", bg: "#1a73e8" },
    { name: "News", url: "https://news.google.com", icon: "N", bg: "#fbbc04" },
    { name: "Photos", url: "https://photos.google.com", icon: "❀", bg: "#ea4335" },
    { name: "Meet", url: "https://meet.google.com", icon: "📹", bg: "#00ac47" },
    { name: "Translate", url: "https://translate.google.com", icon: "文", bg: "#4285f4" },
    { name: "Sheets", url: "https://sheets.google.com", icon: "▤", bg: "#0f9d58" },
    { name: "Docs", url: "https://docs.google.com", icon: "☰", bg: "#4285f4" },
    { name: "Slides", url: "https://slides.google.com", icon: "▢", bg: "#f4b400" },
  ];

  apps.forEach((app) => {
    const a = document.createElement("a");
    a.className = "qf-app-item";
    a.href = app.url;
    a.target = "_blank";
    a.rel = "noopener noreferrer";

    const badge = document.createElement("span");
    badge.className = "qf-app-badge";
    badge.style.background = app.bg;
    badge.textContent = app.icon;

    const label = document.createElement("span");
    label.textContent = app.name;

    a.appendChild(badge);
    a.appendChild(label);
    grid.appendChild(a);
  });

  appsPopup.appendChild(grid);
  document.body.appendChild(appsPopup);

  function closePopup() {
    appsPopup.classList.remove("open");
    appsBtn.setAttribute("aria-expanded", "false");
  }

  appsBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    const isOpen = appsPopup.classList.toggle("open");
    appsBtn.setAttribute("aria-expanded", String(isOpen));
  });

  document.addEventListener("click", (e) => {
    if (!appsPopup.contains(e.target) && !appsBtn.contains(e.target)) {
      closePopup();
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closePopup();
  });
})();
