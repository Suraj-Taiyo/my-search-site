import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithCredential,
  signOut,
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail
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
window.qfSyncPinsToCloud = async (pins) => {
  const user = auth.currentUser;
  if (!user) return;
  try {
    await setDoc(
      doc(db, "users", user.uid),
      { pinnedSites: Array.isArray(pins) ? pins.slice(0, 12) : [] },
      { merge: true }
    );
  } catch {}
};
window.qfSyncUpdatesToCloud = async (dismissedIds, seenVersion) => {
  const user = auth.currentUser;
  if (!user) return;
  try {
    await setDoc(
      doc(db, "users", user.uid),
      {
        dismissedUpdates: Array.isArray(dismissedIds) ? dismissedIds : [],
        seenUpdateVersion: seenVersion || ""
      },
      { merge: true }
    );
  } catch {}
};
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
  try {
    const snapUpdates = await getDoc(doc(db, "users", user.uid));
    if (snapUpdates.exists()) {
      const uData = snapUpdates.data();
      if (Array.isArray(uData.dismissedUpdates)) {
        localStorage.setItem("qf-dismissed-updates", JSON.stringify(uData.dismissedUpdates));
      }
      if (typeof uData.seenUpdateVersion === "string" && uData.seenUpdateVersion) {
        localStorage.setItem("qf-seen-update", uData.seenUpdateVersion);
      }
      if (window.qfRenderUpdates) window.qfRenderUpdates();
    }
  } catch {}
  pendingAvatarDataUrl = null;
  updateProfileUI();
  try {
    const snapPins = await getDoc(doc(db, "users", user.uid));
    const cloudPins = snapPins.exists() && Array.isArray(snapPins.data().pinnedSites)
      ? snapPins.data().pinnedSites
      : null;
    if (cloudPins && cloudPins.length > 0) {
      localStorage.setItem("qf-pinned-sites", JSON.stringify(cloudPins.slice(0, 12)));
      if (window.qfRenderPins) window.qfRenderPins();
    } else {
      const localPins = JSON.parse(localStorage.getItem("qf-pinned-sites") || "[]");
      if (Array.isArray(localPins) && localPins.length > 0) {
        await window.qfSyncPinsToCloud(localPins);
      }
    }
  } catch {}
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

window.onNativeGoogleSignIn = async (idToken) => {
  try {
    const credential = GoogleAuthProvider.credential(idToken);
    await signInWithCredential(auth, credential);
  } catch {
    statusEl.textContent = "Native Google sign-in failed. Please try again.";
  }
};

window.onNativeGoogleSignInError = (msg) => {
  statusEl.textContent = msg || "Sign-in was cancelled or failed.";
};

signinBtn.addEventListener("click", async () => {
  if (window.QuickFindAndroidAuth && window.QuickFindAndroidAuth.isAvailable()) {
    window.QuickFindAndroidAuth.signInWithGoogle();
    return;
  }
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


// ===== QuickFind Step 1 (Upgraded): 5 Themes + Crisp SVG 9-Dot Apps Launcher =====
(function initThemeAndAppsLauncher() {
  if (document.querySelector(".qf-topbar")) return;

  const THEME_KEY = "qf-theme";
  const SVG_NS = "http://www.w3.org/2000/svg";

  function svgEl(tag, attrs = {}, children = []) {
    const el = document.createElementNS(SVG_NS, tag);
    Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
    children.forEach((c) => el.appendChild(c));
    return el;
  }

  function makeSvgIcon(size, viewBox, children) {
    return svgEl(
      "svg",
      {
        width: String(size),
        height: String(size),
        viewBox,
        fill: "none",
        class: "qf-app-svg",
        "aria-hidden": "true",
      },
      children
    );
  }

  // 5 Themes
  const THEMES = [
    { id: "light", label: "Light", swatch: "#ffffff" },
    { id: "dark", label: "Dark", swatch: "#202124" },
    { id: "ocean", label: "Ocean Blue", swatch: "linear-gradient(135deg,#0b192c,#1e3a5f)" },
    { id: "sunset", label: "Sunset Glow", swatch: "linear-gradient(135deg,#3b1d4a,#9a3412)" },
    { id: "forest", label: "Forest Teal", swatch: "linear-gradient(135deg,#0b1f1a,#19473a)" },
  ];

  // Top-right floating bar
  const topbar = document.createElement("div");
  topbar.className = "qf-topbar";

  // Palette (Theme) button
  const themeBtn = document.createElement("button");
  themeBtn.type = "button";
  themeBtn.className = "qf-icon-btn";
  themeBtn.title = "Change theme";
  themeBtn.setAttribute("aria-label", "Change theme");
  themeBtn.setAttribute("aria-expanded", "false");
  themeBtn.appendChild(
    svgEl("svg", { width: "20", height: "20", viewBox: "0 0 24 24", fill: "currentColor" }, [
      svgEl("path", {
        d: "M12 2a10 10 0 0 0 0 20c1.1 0 2-.9 2-2 0-.5-.2-.9-.5-1.3-.3-.3-.5-.8-.5-1.2 0-1.1.9-2 2-2h2.2c2.6 0 4.8-2.2 4.8-4.8C22 6 17.5 2 12 2zm-5.5 9A1.5 1.5 0 1 1 8 9.5 1.5 1.5 0 0 1 6.5 11zm3-4A1.5 1.5 0 1 1 11 5.5 1.5 1.5 0 0 1 9.5 7zm5 0A1.5 1.5 0 1 1 16 5.5 1.5 1.5 0 0 1 14.5 7zm3 4A1.5 1.5 0 1 1 19 9.5 1.5 1.5 0 0 1 17.5 11z",
      }),
    ])
  );

  // Crisp 9-Dot Apps button
  const appsBtn = document.createElement("button");
  appsBtn.type = "button";
  appsBtn.className = "qf-icon-btn";
  appsBtn.title = "Google apps";
  appsBtn.setAttribute("aria-label", "Google apps");
  appsBtn.setAttribute("aria-expanded", "false");
  const dots = [];
  [5, 12, 19].forEach((cy) => {
    [5, 12, 19].forEach((cx) => {
      dots.push(svgEl("circle", { cx: String(cx), cy: String(cy), r: "2" }));
    });
  });
  appsBtn.appendChild(
    svgEl("svg", { width: "20", height: "20", viewBox: "0 0 24 24", fill: "currentColor" }, dots)
  );

  topbar.appendChild(themeBtn);
  topbar.appendChild(appsBtn);
  document.body.appendChild(topbar);

  // Theme Picker Popup
  const themePopup = document.createElement("div");
  themePopup.className = "qf-theme-popup";
  const themeTitle = document.createElement("div");
  themeTitle.className = "qf-apps-title";
  themeTitle.textContent = "Themes";
  themePopup.appendChild(themeTitle);

  const themeBtns = {};
  function applyTheme(id) {
    document.body.classList.remove(
      "qf-dark",
      "qf-theme-ocean",
      "qf-theme-sunset",
      "qf-theme-forest"
    );
    if (id === "dark") document.body.classList.add("qf-dark");
    if (id === "ocean") document.body.classList.add("qf-theme-ocean");
    if (id === "sunset") document.body.classList.add("qf-theme-sunset");
    if (id === "forest") document.body.classList.add("qf-theme-forest");

    Object.entries(themeBtns).forEach(([k, btn]) => {
      btn.classList.toggle("active", k === id);
    });
  }

  THEMES.forEach((t) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "qf-theme-option";

    const dot = document.createElement("span");
    dot.className = "qf-theme-dot";
    dot.style.background = t.swatch;

    const lbl = document.createElement("span");
    lbl.textContent = t.label;

    b.appendChild(dot);
    b.appendChild(lbl);
    b.addEventListener("click", () => {
      applyTheme(t.id);
      try {
        localStorage.setItem(THEME_KEY, t.id);
      } catch {}
      closeAll();
    });

    themeBtns[t.id] = b;
    themePopup.appendChild(b);
  });
  document.body.appendChild(themePopup);

  // Load saved theme
  let savedTheme = "dark";
  try {
    savedTheme = localStorage.getItem(THEME_KEY) || "dark";
  } catch {}
  applyTheme(savedTheme);

  // Crisp inline SVG icons for all 15 Google apps
  const apps = [
    {
      name: "Account",
      url: "https://myaccount.google.com",
      icon: () =>
        makeSvgIcon(34, "0 0 24 24", [
          svgEl("circle", { cx: "12", cy: "12", r: "10", fill: "#1a73e8" }),
          svgEl("circle", { cx: "12", cy: "9.5", r: "3.2", fill: "#ffffff" }),
          svgEl("path", {
            d: "M6.5 18.2c1.2-2.2 3.2-3.4 5.5-3.4s4.3 1.2 5.5 3.4A9.8 9.8 0 0 1 12 20a9.8 9.8 0 0 1-5.5-1.8z",
            fill: "#ffffff",
          }),
        ]),
    },
    {
      name: "Drive",
      url: "https://drive.google.com",
      icon: () =>
        makeSvgIcon(34, "0 0 24 24", [
          svgEl("path", { d: "M8.5 3h7l6 10.5-3.5 6H12L15.5 13.5 8.5 3z", fill: "#ffba00" }),
          svgEl("path", { d: "M8.5 3L2.5 13.5 6 19.5 12 9 8.5 3z", fill: "#00ac47" }),
          svgEl("path", { d: "M6 19.5h12l3.5-6H9.5L6 19.5z", fill: "#4285f4" }),
        ]),
    },
    {
      name: "Gmail",
      url: "https://mail.google.com",
      icon: () =>
        makeSvgIcon(34, "0 0 24 24", [
          svgEl("rect", { x: "2", y: "5", width: "20", height: "14", rx: "2.5", fill: "#ffffff" }),
          svgEl("path", { d: "M2 7.5A2.5 2.5 0 0 1 4.5 5H6v14H4.5A2.5 2.5 0 0 1 2 16.5v-9z", fill: "#4285f4" }),
          svgEl("path", { d: "M22 7.5A2.5 2.5 0 0 0 19.5 5H18v14h1.5a2.5 2.5 0 0 0 2.5-2.5v-9z", fill: "#34a853" }),
          svgEl("path", { d: "M2 7l10 7 10-7v2.6L12 16.5 2 9.6V7z", fill: "#ea4335" }),
        ]),
    },
    {
      name: "YouTube",
      url: "https://www.youtube.com",
      icon: () =>
        makeSvgIcon(34, "0 0 24 24", [
          svgEl("rect", { x: "1.5", y: "5", width: "21", height: "14", rx: "4.5", fill: "#ff0000" }),
          svgEl("path", { d: "M10 8.8l5.8 3.2L10 15.2V8.8z", fill: "#ffffff" }),
        ]),
    },
    {
      name: "Gemini",
      url: "https://gemini.google.com",
      icon: () =>
        makeSvgIcon(34, "0 0 24 24", [
          svgEl("defs", {}, [
            svgEl("linearGradient", { id: "qfGemGrad", x1: "0%", y1: "0%", x2: "100%", y2: "100%" }, [
              svgEl("stop", { offset: "0%", "stop-color": "#4285f4" }),
              svgEl("stop", { offset: "50%", "stop-color": "#9b72cb" }),
              svgEl("stop", { offset: "100%", "stop-color": "#d96570" }),
            ]),
          ]),
          svgEl("path", {
            d: "M12 2c.6 5.6 4.4 9.4 10 10-5.6.6-9.4 4.4-10 10-.6-5.6-4.4-9.4-10-10 5.6-.6 9.4-4.4 10-10z",
            fill: "url(#qfGemGrad)",
          }),
        ]),
    },
    {
      name: "Maps",
      url: "https://maps.google.com",
      icon: () =>
        makeSvgIcon(34, "0 0 24 24", [
          svgEl("path", {
            d: "M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7z",
            fill: "#34a853",
          }),
          svgEl("path", { d: "M12 2a7 7 0 0 0-7 7c0 1.4.4 2.8 1.2 4.1L12 9V2z", fill: "#ea4335" }),
          svgEl("path", { d: "M12 2v7l5.8 4.1A8 8 0 0 0 19 9a7 7 0 0 0-7-7z", fill: "#4285f4" }),
          svgEl("circle", { cx: "12", cy: "9", r: "2.8", fill: "#ffffff" }),
        ]),
    },
    {
      name: "Search",
      url: "https://www.google.com",
      icon: () =>
        makeSvgIcon(34, "0 0 24 24", [
          svgEl("path", { d: "M21.6 12.2c0-.7-.1-1.4-.2-2H12v3.9h5.4a4.6 4.6 0 0 1-2 3v2.5h3.2c1.9-1.7 3-4.3 3-7.4z", fill: "#4285f4" }),
          svgEl("path", { d: "M12 22c2.7 0 5-.9 6.6-2.4l-3.2-2.5c-.9.6-2 .9-3.4.9-2.6 0-4.8-1.8-5.6-4.1H3.1v2.6A10 10 0 0 0 12 22z", fill: "#34a853" }),
          svgEl("path", { d: "M6.4 13.9a5.9 5.9 0 0 1 0-3.8V7.5H3.1a10 10 0 0 0 0 9l3.3-2.6z", fill: "#fbbc05" }),
          svgEl("path", { d: "M12 6c1.5 0 2.8.5 3.8 1.5l2.9-2.9A10 10 0 0 0 3.1 7.5l3.3 2.6C7.2 7.8 9.4 6 12 6z", fill: "#ea4335" }),
        ]),
    },
    {
      name: "Calendar",
      url: "https://calendar.google.com",
      icon: () => {
        const txt = svgEl(
          "text",
          {
            x: "12",
            y: "17",
            "text-anchor": "middle",
            fill: "#1a73e8",
            "font-size": "9.5",
            "font-weight": "700",
            "font-family": "Arial, sans-serif",
          },
          []
        );
        txt.textContent = "31";
        return makeSvgIcon(34, "0 0 24 24", [
          svgEl("rect", { x: "3", y: "4", width: "18", height: "17", rx: "3", fill: "#ffffff", stroke: "#4285f4", "stroke-width": "1.6" }),
          svgEl("rect", { x: "3", y: "4", width: "18", height: "5", rx: "2", fill: "#1a73e8" }),
          txt,
        ]);
      },
    },
    {
      name: "News",
      url: "https://news.google.com",
      icon: () =>
        makeSvgIcon(34, "0 0 24 24", [
          svgEl("rect", { x: "3", y: "5", width: "18", height: "14", rx: "2.5", fill: "#1a73e8" }),
          svgEl("rect", { x: "5.5", y: "8", width: "6", height: "4", rx: "0.8", fill: "#fbbc04" }),
          svgEl("rect", { x: "13", y: "8", width: "5.5", height: "1.6", rx: "0.8", fill: "#ffffff" }),
          svgEl("rect", { x: "13", y: "10.8", width: "5.5", height: "1.6", rx: "0.8", fill: "#ffffff" }),
          svgEl("rect", { x: "5.5", y: "14", width: "13", height: "1.8", rx: "0.8", fill: "#34a853" }),
        ]),
    },
    {
      name: "Photos",
      url: "https://photos.google.com",
      icon: () =>
        makeSvgIcon(34, "0 0 24 24", [
          svgEl("path", { d: "M12 12V3a4.5 4.5 0 0 1 0 9z", fill: "#fbbc04" }),
          svgEl("path", { d: "M12 12h9a4.5 4.5 0 0 1-9 0z", fill: "#ea4335" }),
          svgEl("path", { d: "M12 12v9a4.5 4.5 0 0 1 0-9z", fill: "#4285f4" }),
          svgEl("path", { d: "M12 12H3a4.5 4.5 0 0 1 9 0z", fill: "#34a853" }),
        ]),
    },
    {
      name: "Meet",
      url: "https://meet.google.com",
      icon: () =>
        makeSvgIcon(34, "0 0 24 24", [
          svgEl("rect", { x: "2.5", y: "6.5", width: "13", height: "11", rx: "2.2", fill: "#00ac47" }),
          svgEl("path", { d: "M2.5 14v1.3a2.2 2.2 0 0 0 2.2 2.2H9V14H2.5z", fill: "#4285f4" }),
          svgEl("path", { d: "M2.5 8.7A2.2 2.2 0 0 1 4.7 6.5H9V10H2.5V8.7z", fill: "#ffba00" }),
          svgEl("path", { d: "M15.5 10.5l5.5-3.5v10l-5.5-3.5v-3z", fill: "#00832d" }),
        ]),
    },
    {
      name: "Translate",
      url: "https://translate.google.com",
      icon: () => {
        const gTxt = svgEl(
          "text",
          { x: "7.5", y: "13.5", "text-anchor": "middle", fill: "#ffffff", "font-size": "9", "font-weight": "700", "font-family": "Arial, sans-serif" },
          []
        );
        gTxt.textContent = "G";
        const aTxt = svgEl(
          "text",
          { x: "16.5", y: "18.5", "text-anchor": "middle", fill: "#4285f4", "font-size": "8", "font-weight": "700", "font-family": "Arial, sans-serif" },
          []
        );
        aTxt.textContent = "अ";
        return makeSvgIcon(34, "0 0 24 24", [
          svgEl("rect", { x: "2", y: "4", width: "11", height: "12", rx: "2", fill: "#4285f4" }),
          svgEl("rect", { x: "11", y: "9", width: "11", height: "12", rx: "2", fill: "#e8f0fe", stroke: "#4285f4", "stroke-width": "1" }),
          gTxt,
          aTxt,
        ]);
      },
    },
    {
      name: "Sheets",
      url: "https://sheets.google.com",
      icon: () =>
        makeSvgIcon(34, "0 0 24 24", [
          svgEl("path", { d: "M6 2h9l5 5v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z", fill: "#0f9d58" }),
          svgEl("path", { d: "M15 2v5h5", fill: "#a5d6a7" }),
          svgEl("rect", { x: "7.5", y: "10.5", width: "9", height: "7", rx: "0.8", fill: "none", stroke: "#ffffff", "stroke-width": "1.3" }),
          svgEl("path", { d: "M7.5 14h9M12 10.5v7", stroke: "#ffffff", "stroke-width": "1.2" }),
        ]),
    },
    {
      name: "Docs",
      url: "https://docs.google.com",
      icon: () =>
        makeSvgIcon(34, "0 0 24 24", [
          svgEl("path", { d: "M6 2h9l5 5v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z", fill: "#4285f4" }),
          svgEl("path", { d: "M15 2v5h5", fill: "#a8c7fa" }),
          svgEl("path", { d: "M8 11.5h8M8 14.5h8M8 17.5h5.5", stroke: "#ffffff", "stroke-width": "1.5", "stroke-linecap": "round" }),
        ]),
    },
    {
      name: "Slides",
      url: "https://slides.google.com",
      icon: () =>
        makeSvgIcon(34, "0 0 24 24", [
          svgEl("path", { d: "M6 2h9l5 5v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z", fill: "#f4b400" }),
          svgEl("path", { d: "M15 2v5h5", fill: "#fde293" }),
          svgEl("rect", { x: "7.5", y: "11", width: "9", height: "6", rx: "0.8", fill: "none", stroke: "#ffffff", "stroke-width": "1.5" }),
        ]),
    },
  ];

  // Apps Launcher Popup
  const appsPopup = document.createElement("div");
  appsPopup.className = "qf-apps-popup";
  appsPopup.setAttribute("role", "menu");

  const title = document.createElement("div");
  title.className = "qf-apps-title";
  title.textContent = "Google Platforms";
  appsPopup.appendChild(title);

  const grid = document.createElement("div");
  grid.className = "qf-apps-grid";

  apps.forEach((app) => {
    const a = document.createElement("a");
    a.className = "qf-app-item";
    a.href = app.url;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.appendChild(app.icon());

    const label = document.createElement("span");
    label.textContent = app.name;
    a.appendChild(label);
    grid.appendChild(a);
  });

  appsPopup.appendChild(grid);
  document.body.appendChild(appsPopup);

  function closeAll() {
    appsPopup.classList.remove("open");
    themePopup.classList.remove("open");
    appsBtn.setAttribute("aria-expanded", "false");
    themeBtn.setAttribute("aria-expanded", "false");
  }

  themeBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    const open = themePopup.classList.contains("open");
    closeAll();
    if (!open) {
      themePopup.classList.add("open");
      themeBtn.setAttribute("aria-expanded", "true");
    }
  });

  appsBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    const open = appsPopup.classList.contains("open");
    closeAll();
    if (!open) {
      appsPopup.classList.add("open");
      appsBtn.setAttribute("aria-expanded", "true");
    }
  });

  document.addEventListener("click", (e) => {
    if (
      !appsPopup.contains(e.target) &&
      !appsBtn.contains(e.target) &&
      !themePopup.contains(e.target) &&
      !themeBtn.contains(e.target)
    ) {
      closeAll();
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeAll();
  });
})();


// ===== QuickFind Step 2: Slide-Out Left History Drawer =====
(function initHistoryDrawer() {
  if (document.querySelector(".qf-menu-btn")) return;

  const HISTORY_KEY = "qf-search-history";
  const MAX_ITEMS = 40;
  const SVG_NS = "http://www.w3.org/2000/svg";

  function loadHistory() {
    try {
      const raw = JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
      return Array.isArray(raw) ? raw : [];
    } catch {
      return [];
    }
  }

  function saveHistory(items) {
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(items.slice(0, MAX_ITEMS)));
    } catch {}
  }

  function recordSearch(query) {
    const q = (query || "").trim();
    if (!q) return;
    const items = loadHistory().filter((item) => item.q.toLowerCase() !== q.toLowerCase());
    items.unshift({ q, ts: Date.now() });
    saveHistory(items);
    renderHistory(filterInput.value);
  }

  // Top-left menu button (crisp SVG hamburger icon)
  const menuBtn = document.createElement("button");
  menuBtn.type = "button";
  menuBtn.className = "qf-menu-btn";
  menuBtn.title = "Search history & menu";
  menuBtn.setAttribute("aria-label", "Open menu");
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("width", "20");
  svg.setAttribute("height", "20");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "2.2");
  svg.setAttribute("stroke-linecap", "round");
  ["M4 6h16", "M4 12h16", "M4 18h16"].forEach((d) => {
    const p = document.createElementNS(SVG_NS, "path");
    p.setAttribute("d", d);
    svg.appendChild(p);
  });
  menuBtn.appendChild(svg);
  document.body.appendChild(menuBtn);

  // Backdrop
  const backdrop = document.createElement("div");
  backdrop.className = "qf-drawer-backdrop";
  document.body.appendChild(backdrop);

  // Drawer panel
  const drawer = document.createElement("aside");
  drawer.className = "qf-drawer";
  drawer.setAttribute("aria-label", "QuickFind Menu");

  const header = document.createElement("div");
  header.className = "qf-drawer-header";
  const brand = document.createElement("span");
  brand.textContent = "QuickFind";
  const closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.className = "qf-drawer-close";
  closeBtn.setAttribute("aria-label", "Close menu");
  closeBtn.textContent = "×";
  header.appendChild(brand);
  header.appendChild(closeBtn);
  drawer.appendChild(header);

  // Filter input
  const filterInput = document.createElement("input");
  filterInput.type = "text";
  filterInput.className = "qf-drawer-search";
  filterInput.placeholder = "Search history...";
  drawer.appendChild(filterInput);

  // Quick actions
  const actions = document.createElement("div");
  actions.className = "qf-drawer-actions";

  const homeBtn = document.createElement("button");
  homeBtn.type = "button";
  homeBtn.className = "qf-drawer-action-btn";
  homeBtn.textContent = "⌂  QuickFind Home";

  const newThreadBtn = document.createElement("button");
  newThreadBtn.type = "button";
  newThreadBtn.className = "qf-drawer-action-btn";
  newThreadBtn.textContent = "✎  New thread";

  actions.appendChild(homeBtn);
  actions.appendChild(newThreadBtn);
  drawer.appendChild(actions);

  const label = document.createElement("div");
  label.className = "qf-drawer-label";
  label.textContent = "Recent Searches";
  drawer.appendChild(label);

  const historyList = document.createElement("div");
  historyList.className = "qf-history-list";
  drawer.appendChild(historyList);

  // Footer cleanup buttons
  const footer = document.createElement("div");
  footer.className = "qf-drawer-footer";

  const del30Btn = document.createElement("button");
  del30Btn.type = "button";
  del30Btn.className = "qf-drawer-danger-btn";
  del30Btn.textContent = "Delete last 30 min";

  const clearAllBtn = document.createElement("button");
  clearAllBtn.type = "button";
  clearAllBtn.className = "qf-drawer-danger-btn";
  clearAllBtn.textContent = "Clear all";

  footer.appendChild(del30Btn);
  footer.appendChild(clearAllBtn);
  drawer.appendChild(footer);

  document.body.appendChild(drawer);

  function getSearchInput() {
    return (
      document.getElementById("search-input") ||
      document.querySelector('input[type="search"], form input[type="text"]')
    );
  }

  function runSearchQuery(q) {
    const input = getSearchInput();
    if (!input) return;
    input.value = q;
    closeDrawer();
    const form = input.closest("form");
    if (form && typeof form.requestSubmit === "function") {
      form.requestSubmit();
    } else if (form) {
      form.dispatchEvent(new Event("submit", { cancelable: true, bubbles: true }));
    } else {
      input.focus();
    }
  }

  function renderHistory(filterText = "") {
    historyList.textContent = "";
    const term = (filterText || "").trim().toLowerCase();
    const items = loadHistory().filter((item) =>
      term ? item.q.toLowerCase().includes(term) : true
    );

    if (!items.length) {
      const empty = document.createElement("div");
      empty.className = "qf-history-empty";
      empty.textContent = term ? "No matching searches." : "Your recent searches will appear here.";
      historyList.appendChild(empty);
      return;
    }

    items.forEach((item) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "qf-history-item";
      btn.textContent = item.q;
      btn.title = item.q;
      btn.addEventListener("click", () => runSearchQuery(item.q));
      historyList.appendChild(btn);
    });
  }

  function openDrawer() {
    renderHistory(filterInput.value);
    drawer.classList.add("open");
    backdrop.classList.add("open");
  }

  function closeDrawer() {
    drawer.classList.remove("open");
    backdrop.classList.remove("open");
  }

  menuBtn.addEventListener("click", openDrawer);
  closeBtn.addEventListener("click", closeDrawer);
  backdrop.addEventListener("click", closeDrawer);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeDrawer();
  });

  filterInput.addEventListener("input", () => renderHistory(filterInput.value));

  homeBtn.addEventListener("click", () => {
    closeDrawer();
    window.location.href = "/";
  });

  newThreadBtn.addEventListener("click", () => {
    closeDrawer();
    const clearChatBtn = document.querySelector(".qf-clear-chat, #clear-chat-btn");
    if (clearChatBtn) clearChatBtn.click();
    const input = getSearchInput();
    if (input) {
      input.value = "";
      input.focus();
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  del30Btn.addEventListener("click", () => {
    const cutoff = Date.now() - 30 * 60 * 1000;
    saveHistory(loadHistory().filter((item) => (item.ts || 0) < cutoff));
    renderHistory(filterInput.value);
  });

  clearAllBtn.addEventListener("click", () => {
    saveHistory([]);
    renderHistory("");
  });

  // Automatically save every search submitted on QuickFind
  document.addEventListener(
    "submit",
    () => {
      const input = getSearchInput();
      if (input && input.value.trim()) {
        recordSearch(input.value.trim());
      }
    },
    true
  );

  renderHistory("");
})();


// ===== QuickFind Step 3: Festival & World-Event Logo ("QuickFind Doodles") =====
(function initFestivalLogo() {
  const logo = document.querySelector(".logo");
  if (!logo || document.querySelector(".qf-doodle-badge")) return;

  const now = new Date();
  const key = `${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

  // Add or edit festival/event dates anytime (MM-DD format)
  const EVENTS = {
    "01-01": { emoji: "🎆", text: "Happy New Year!", color: "#f59e0b" },
    "01-26": { emoji: "🇮🇳", text: "Happy Republic Day", color: "#ff9933" },
    "02-28": { emoji: "🔬", text: "National Science Day", color: "#38bdf8" },
    "03-04": { emoji: "🎨", text: "Happy Holi!", color: "#ec4899" },
    "04-22": { emoji: "🌍", text: "Happy Earth Day", color: "#22c55e" },
    "06-21": { emoji: "🧘", text: "International Yoga Day", color: "#14b8a6" },
    "08-15": { emoji: "🇮🇳", text: "Happy Independence Day", color: "#138808" },
    "10-02": { emoji: "🕊️", text: "Gandhi Jayanti", color: "#60a5fa" },
    "11-08": { emoji: "🪔", text: "Happy Diwali!", color: "#fbbf24" },
    "11-14": { emoji: "🎈", text: "Happy Children's Day", color: "#f472b6" },
    "12-25": { emoji: "🎄", text: "Merry Christmas!", color: "#ef4444" },
    "12-31": { emoji: "✨", text: "New Year's Eve", color: "#a78bfa" },
  };

  // Optional: set ?doodle=11-08 in the URL to preview Diwali anytime!
  const preview = new URLSearchParams(window.location.search).get("doodle");
  const event = EVENTS[preview] || EVENTS[key];
  if (!event) return;

  const badge = document.createElement("div");
  badge.className = "qf-doodle-badge";
  badge.textContent = `${event.emoji} ${event.text}`;
  badge.style.cssText = [
    "display:inline-flex",
    "align-items:center",
    "gap:6px",
    "margin:-8px auto 14px",
    "padding:4px 12px",
    "border-radius:999px",
    "font-size:12px",
    "font-weight:600",
    "letter-spacing:0.02em",
    `color:${event.color}`,
    `border:1px solid ${event.color}55`,
    `background:${event.color}18`,
  ].join(";");

  const wrap = document.createElement("div");
  wrap.style.textAlign = "center";
  wrap.appendChild(badge);
  logo.insertAdjacentElement("afterend", wrap);
})();


// ===== QuickFind Step 4: Language Switcher + Trending Searches =====
(function initLanguageAndTrending() {
  if (document.querySelector(".qf-lang-row")) return;

  const LANG_KEY = "qf-lang";
  const LANGS = [
    { code: "en", label: "English", placeholder: "Search pages (try: cloudflare, sql, web)...", btn: "Search", trending: "Trending searches", offered: "QuickFind offered in:" },
    { code: "hi", label: "हिन्दी", placeholder: "कुछ भी खोजें (जैसे: AI, भारत, कोडिंग)...", btn: "खोजें", trending: "ट्रेंडिंग खोजें", offered: "QuickFind उपलब्ध है:" },
    { code: "bn", label: "বাংলা", placeholder: "যেকোনো কিছু খুঁজুন (যেমন: AI, ভারত, কোডিং)...", btn: "খুঁজুন", trending: "ট্রেন্ডিং সার্চ", offered: "QuickFind উপলব্ধ:" },
    { code: "te", label: "తెలుగు", placeholder: "ఏదైనా వెతకండి (ఉదా: AI, భారత్, కోడింగ్)...", btn: "వెతకండి", trending: "ట్రెండింగ్ సెర్చ్‌లు", offered: "QuickFind భాషలు:" },
    { code: "mr", label: "मराठी", placeholder: "काहीही शोधा (उदा: AI, भारत, कोडिंग)...", btn: "शोधा", trending: "ट्रेंडिंग शोध", offered: "QuickFind उपलब्ध:" },
    { code: "ta", label: "தமிழ்", placeholder: "எதையும் தேடுங்கள் (எ.கா: AI, இந்தியா)...", btn: "தேடு", trending: "பிரபல தேடல்கள்", offered: "QuickFind மொழிகள்:" },
    { code: "gu", label: "ગુજરાતી", placeholder: "કંઈપણ શોધો (દા.ત. AI, ભારત, કોડિંગ)...", btn: "શોધો", trending: "ટ્રેન્ડિંગ શોધ", offered: "QuickFind ભાષાઓ:" },
  ];

  const TRENDING = [
    "ISRO upcoming missions",
    "Best free AI tools",
    "Cloudflare Workers tutorial",
    "Latest tech news India",
    "Python roadmap for beginners",
    "Healthy quick breakfast ideas",
  ];

  const chipRow = document.querySelector(".chip-row");
  if (!chipRow) return;

  // Language switcher row
  const langRow = document.createElement("div");
  langRow.className = "qf-lang-row";
  langRow.style.cssText =
    "text-align:center;font-size:12.5px;margin:14px auto 8px;opacity:0.9;line-height:1.8;";

  const offeredSpan = document.createElement("span");
  offeredSpan.style.marginRight = "6px";
  langRow.appendChild(offeredSpan);

  const langButtons = {};

  function applyLang(code) {
    const lang = LANGS.find((l) => l.code === code) || LANGS[0];
    document.documentElement.lang = lang.code;
    offeredSpan.textContent = lang.offered;
    trendTitle.textContent = lang.trending;

    const input = document.getElementById("search-input");
    if (input) input.placeholder = lang.placeholder;

    const submitBtn = document.querySelector('#search-form button[type="submit"]');
    if (submitBtn) submitBtn.textContent = lang.btn;

    Object.entries(langButtons).forEach(([k, btn]) => {
      btn.style.fontWeight = k === lang.code ? "700" : "400";
      btn.style.textDecoration = k === lang.code ? "underline" : "none";
    });
  }

  LANGS.forEach((lang, idx) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = lang.label;
    btn.style.cssText =
      "background:none;border:none;color:inherit;cursor:pointer;font-size:12.5px;padding:0 4px;opacity:0.92;";
    btn.addEventListener("click", () => {
      applyLang(lang.code);
      try {
        localStorage.setItem(LANG_KEY, lang.code);
      } catch {}
    });
    langButtons[lang.code] = btn;
    langRow.appendChild(btn);
    if (idx < LANGS.length - 1) {
      const dot = document.createElement("span");
      dot.textContent = "·";
      dot.style.opacity = "0.45";
      langRow.appendChild(dot);
    }
  });

  // Trending searches box (matches screenshot 6)
  const trendBox = document.createElement("section");
  trendBox.className = "qf-trending-box";
  trendBox.style.cssText =
    "max-width:560px;margin:18px auto 10px;padding:12px 16px;border-radius:16px;border:1px solid rgba(128,128,128,0.22);background:rgba(128,128,128,0.06);";

  const trendTitle = document.createElement("div");
  trendTitle.style.cssText =
    "font-size:15px;font-weight:700;margin-bottom:8px;opacity:0.95;";
  trendBox.appendChild(trendTitle);

  TRENDING.forEach((topic) => {
    const row = document.createElement("button");
    row.type = "button";
    row.style.cssText =
      "width:100%;display:flex;align-items:center;gap:12px;padding:10px 6px;border:none;border-top:1px solid rgba(128,128,128,0.16);background:transparent;color:inherit;font-size:14px;text-align:left;cursor:pointer;";

    const arrow = document.createElement("span");
    arrow.textContent = "↗";
    arrow.style.cssText = "opacity:0.65;font-size:15px;flex-shrink:0;";

    const text = document.createElement("span");
    text.textContent = topic;

    row.appendChild(arrow);
    row.appendChild(text);
    row.addEventListener("click", () => {
      const input = document.getElementById("search-input");
      const form = document.getElementById("search-form");
      if (!input || !form) return;
      input.value = topic;
      if (typeof form.requestSubmit === "function") {
        form.requestSubmit();
      } else {
        form.dispatchEvent(new Event("submit", { cancelable: true, bubbles: true }));
      }
    });
    trendBox.appendChild(row);
  });

  chipRow.insertAdjacentElement("afterend", langRow);
  langRow.insertAdjacentElement("afterend", trendBox);

  // Load saved language
  let savedLang = "en";
  try {
    savedLang = localStorage.getItem(LANG_KEY) || "en";
  } catch {}
  applyLang(savedLang);

  // Hide Trending box automatically once search results appear
  const resultsEl = document.getElementById("results");
  if (resultsEl) {
    const obs = new MutationObserver(() => {
      trendBox.style.display = resultsEl.children.length > 0 ? "none" : "block";
    });
    obs.observe(resultsEl, { childList: true });
  }
})();


// ===== QuickFind Step 4B: Live Trending Searches by Country =====
(function initLiveTrendingByCountry() {
  const trendBox = document.querySelector(".qf-trending-box");
  if (!trendBox || trendBox.querySelector(".qf-country-bar")) return;

  const COUNTRY_KEY = "qf-country";
  const QUICK_COUNTRIES = [
    { code: "IN", label: "India" },
    { code: "US", label: "USA" },
    { code: "GB", label: "UK" },
  ];
  const ALL_COUNTRIES = [
    { code: "IN", label: "India" },
    { code: "US", label: "United States" },
    { code: "GB", label: "United Kingdom" },
    { code: "WORLD", label: "World" },
    { code: "CA", label: "Canada" },
    { code: "AU", label: "Australia" },
    { code: "SG", label: "Singapore" },
    { code: "AE", label: "UAE" },
    { code: "JP", label: "Japan" },
    { code: "DE", label: "Germany" },
    { code: "FR", label: "France" },
    { code: "BR", label: "Brazil" },
    { code: "ZA", label: "South Africa" },
  ];

  // Clear old static rows while preserving the title
  const titleEl = trendBox.firstElementChild;
  trendBox.textContent = "";
  if (titleEl) trendBox.appendChild(titleEl);

  // Country bar (3 quick pills + dropdown)
  const bar = document.createElement("div");
  bar.className = "qf-country-bar";
  bar.style.cssText =
    "display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:8px 0 10px;";

  const pillMap = {};
  QUICK_COUNTRIES.forEach((c) => {
    const pill = document.createElement("button");
    pill.type = "button";
    pill.textContent = c.label;
    pill.style.cssText =
      "padding:4px 10px;border-radius:999px;font-size:12px;font-weight:600;border:1px solid rgba(128,128,128,0.35);background:transparent;color:inherit;cursor:pointer;";
    pill.addEventListener("click", () => selectCountry(c.code));
    pillMap[c.code] = pill;
    bar.appendChild(pill);
  });

  const select = document.createElement("select");
  select.setAttribute("aria-label", "Select country for trending searches");
  select.style.cssText =
    "margin-left:auto;padding:4px 8px;border-radius:8px;font-size:12px;border:1px solid rgba(128,128,128,0.35);background:rgba(128,128,128,0.12);color:inherit;cursor:pointer;";

  ALL_COUNTRIES.forEach((c) => {
    const opt = document.createElement("option");
    opt.value = c.code;
    opt.textContent = c.label;
    opt.style.color = "#111827";
    select.appendChild(opt);
  });
  select.addEventListener("change", () => selectCountry(select.value));
  bar.appendChild(select);
  trendBox.appendChild(bar);

  const listWrap = document.createElement("div");
  trendBox.appendChild(listWrap);

  function renderItems(items, message) {
    listWrap.textContent = "";
    if (message) {
      const note = document.createElement("div");
      note.textContent = message;
      note.style.cssText = "font-size:13px;opacity:0.7;padding:10px 4px;";
      listWrap.appendChild(note);
      return;
    }

    items.forEach((topic) => {
      const row = document.createElement("button");
      row.type = "button";
      row.style.cssText =
        "width:100%;display:flex;align-items:center;gap:12px;padding:10px 6px;border:none;border-top:1px solid rgba(128,128,128,0.16);background:transparent;color:inherit;font-size:14px;text-align:left;cursor:pointer;";

      const arrow = document.createElement("span");
      arrow.textContent = "↗";
      arrow.style.cssText = "opacity:0.65;font-size:15px;flex-shrink:0;";

      const text = document.createElement("span");
      text.textContent = topic;

      row.appendChild(arrow);
      row.appendChild(text);
      row.addEventListener("click", () => {
        const input = document.getElementById("search-input");
        const form = document.getElementById("search-form");
        if (!input || !form) return;
        input.value = topic;
        if (typeof form.requestSubmit === "function") {
          form.requestSubmit();
        } else {
          form.dispatchEvent(new Event("submit", { cancelable: true, bubbles: true }));
        }
      });
      listWrap.appendChild(row);
    });
  }

  function updateActiveUI(code) {
    select.value = code;
    Object.entries(pillMap).forEach(([k, btn]) => {
      const active = k === code;
      btn.style.background = active ? "#1a73e8" : "transparent";
      btn.style.color = active ? "#ffffff" : "inherit";
      btn.style.borderColor = active ? "#1a73e8" : "rgba(128,128,128,0.35)";
    });
  }

  async function selectCountry(code) {
    updateActiveUI(code);
    try {
      localStorage.setItem(COUNTRY_KEY, code);
    } catch {}
    renderItems([], "Loading live trends...");
    try {
      const res = await fetch(`/api/trending?country=${encodeURIComponent(code)}`);
      if (!res.ok) throw new Error("fetch failed");
      const data = await res.json();
      if (Array.isArray(data.items) && data.items.length > 0) {
        renderItems(data.items);
      } else {
        renderItems([], "No live trends available right now.");
      }
    } catch {
      renderItems([], "Could not load live trends right now.");
    }
  }

  // Default to India (or user's saved country)
  let savedCountry = "IN";
  try {
    savedCountry = localStorage.getItem(COUNTRY_KEY) || "IN";
  } catch {}
  if (!ALL_COUNTRIES.some((c) => c.code === savedCountry)) savedCountry = "IN";
  selectCountry(savedCountry);
})();


// ===== QuickFind Step 4C: ALL Countries in the World Dropdown =====
(function expandTrendingToAllCountries() {
  const select = document.querySelector('.qf-country-bar select');
  if (!select || select.dataset.qfAllCountries === "1") return;
  select.dataset.qfAllCountries = "1";

  const ALL_CODES = [
    "AF","AL","DZ","AD","AO","AG","AR","AM","AU","AT","AZ","BS","BH","BD","BB","BY","BE","BZ","BJ","BT",
    "BO","BA","BW","BR","BN","BG","BF","BI","CV","KH","CM","CA","CF","TD","CL","CN","CO","KM","CG","CD",
    "CR","CI","HR","CU","CY","CZ","DK","DJ","DM","DO","EC","EG","SV","GQ","ER","EE","SZ","ET","FJ","FI",
    "FR","GA","GM","GE","DE","GH","GR","GD","GT","GN","GW","GY","HT","HN","HU","IS","IN","ID","IR","IQ",
    "IE","IL","IT","JM","JP","JO","KZ","KE","KI","KP","KR","KW","KG","LA","LV","LB","LS","LR","LY","LI",
    "LT","LU","MG","MW","MY","MV","ML","MT","MH","MR","MU","MX","FM","MD","MC","MN","ME","MA","MZ","MM",
    "NA","NR","NP","NL","NZ","NI","NE","NG","MK","NO","OM","PK","PW","PA","PG","PY","PE","PH","PL","PT",
    "QA","RO","RU","RW","KN","LC","VC","WS","SM","ST","SA","SN","RS","SC","SL","SG","SK","SI","SB","SO",
    "ZA","SS","ES","LK","SD","SR","SE","CH","SY","TW","TJ","TZ","TH","TL","TG","TO","TT","TN","TR","TM",
    "TV","UG","UA","AE","GB","US","UY","UZ","VU","VA","VE","VN","YE","ZM","ZW"
  ];

  const displayNames =
    typeof Intl !== "undefined" && typeof Intl.DisplayNames === "function"
      ? new Intl.DisplayNames(["en"], { type: "region" })
      : null;

  const countries = ALL_CODES.map((code) => ({
    code,
    label: displayNames ? displayNames.of(code) || code : code,
  })).sort((a, b) => a.label.localeCompare(b.label));

  const currentVal = select.value || "IN";
  select.textContent = "";

  // Put World & India right at the top for quick access
  [
    { code: "WORLD", label: "🌍 World" },
    { code: "IN", label: "🇮🇳 India (Default)" },
  ].forEach((c) => {
    const opt = document.createElement("option");
    opt.value = c.code;
    opt.textContent = c.label;
    opt.style.color = "#111827";
    select.appendChild(opt);
  });

  const sep = document.createElement("option");
  sep.disabled = true;
  sep.textContent = "──────────";
  select.appendChild(sep);

  countries.forEach((c) => {
    if (c.code === "IN") return;
    const opt = document.createElement("option");
    opt.value = c.code;
    opt.textContent = c.label;
    opt.style.color = "#111827";
    select.appendChild(opt);
  });

  select.value = currentVal;
})();


// ===== QuickFind Step 5: Installable App (PWA) =====
(function initPwaInstall() {
  // Attach manifest + theme-color dynamically
  if (!document.querySelector('link[rel="manifest"]')) {
    const link = document.createElement("link");
    link.rel = "manifest";
    link.href = "/manifest.json";
    document.head.appendChild(link);
  }
  if (!document.querySelector('meta[name="theme-color"]')) {
    const meta = document.createElement("meta");
    meta.name = "theme-color";
    meta.content = "#1a73e8";
    document.head.appendChild(meta);
  }

  // Register lightweight service worker
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    });
  }

  // Add "Install QuickFind" button inside the left slide-out drawer
  let deferredPrompt = null;
  const actions = document.querySelector(".qf-drawer-actions");
  let installBtn = null;

  if (actions && !document.querySelector(".qf-install-btn")) {
    installBtn = document.createElement("button");
    installBtn.type = "button";
    installBtn.className = "qf-drawer-action-btn qf-install-btn";
    installBtn.textContent = "📲  Install QuickFind App";
    installBtn.style.display = "none";
    actions.appendChild(installBtn);

    installBtn.addEventListener("click", async () => {
      if (!deferredPrompt) return;
      deferredPrompt.prompt();
      try {
        await deferredPrompt.userChoice;
      } catch {}
      deferredPrompt = null;
      installBtn.style.display = "none";
    });
  }

  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredPrompt = e;
    if (installBtn) installBtn.style.display = "block";
  });

  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    if (installBtn) installBtn.style.display = "none";
  });
})();


// ===== QuickFind Step 6: Camera & File Upload to Gemini AI =====
(function initCameraAndFileUpload() {
  const form = document.getElementById("search-form");
  const submitBtn = form ? form.querySelector('button[type="submit"]') : null;
  if (!form || !submitBtn || document.querySelector(".qf-cam-btn")) return;

  const SVG_NS = "http://www.w3.org/2000/svg";
  function makeSvg(paths) {
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("width", "18");
    svg.setAttribute("height", "18");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "2");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    paths.forEach((spec) => {
      const el = document.createElementNS(SVG_NS, spec.tag || "path");
      Object.entries(spec).forEach(([k, v]) => {
        if (k !== "tag") el.setAttribute(k, v);
      });
      svg.appendChild(el);
    });
    return svg;
  }

  function makeIconBtn(cls, title, iconPaths) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = cls;
    b.title = title;
    b.setAttribute("aria-label", title);
    b.style.cssText =
      "display:inline-flex;align-items:center;justify-content:center;width:36px;height:36px;border-radius:999px;border:none;background:transparent;color:inherit;cursor:pointer;flex-shrink:0;opacity:0.85;";
    b.appendChild(makeSvg(iconPaths));
    return b;
  }

  const uploadBtn = makeIconBtn("qf-upload-btn", "Upload image or text file", [
    { d: "M12 5v14M5 12h14" },
  ]);

  const camBtn = makeIconBtn("qf-cam-btn", "Ask AI with camera", [
    { d: "M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" },
    { tag: "circle", cx: "12", cy: "13", r: "4" },
  ]);

  const fileInput = document.createElement("input");
  fileInput.type = "file";
  fileInput.accept = "image/*,.txt,.md,.csv,.json,.js,.py,.html,.css";
  fileInput.style.display = "none";

  const camInput = document.createElement("input");
  camInput.type = "file";
  camInput.accept = "image/*";
  camInput.setAttribute("capture", "environment");
  camInput.style.display = "none";

  form.insertBefore(uploadBtn, submitBtn);
  form.insertBefore(camBtn, submitBtn);
  document.body.appendChild(fileInput);
  document.body.appendChild(camInput);

  uploadBtn.addEventListener("click", () => fileInput.click());
  camBtn.addEventListener("click", () => camInput.click());

  function compressImage(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("Could not read image."));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error("Invalid image file."));
        img.onload = () => {
          const maxDim = 1280;
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            const scale = maxDim / Math.max(width, height);
            width = Math.round(width * scale);
            height = Math.round(height * scale);
          }
          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0, width, height);
          const dataUrl = canvas.toDataURL("image/jpeg", 0.82);
          resolve({
            mimeType: "image/jpeg",
            data: dataUrl.split(",")[1],
            previewUrl: dataUrl,
          });
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  async function handleFile(file) {
    if (!file) return;
    const aiBox = document.getElementById("ai-box");
    const aiText = document.getElementById("ai-text");
    const searchInput = document.getElementById("search-input");
    if (!aiBox || !aiText) return;

    const userPrompt =
      (searchInput && searchInput.value.trim()) ||
      "Explain this clearly and concisely. If it has text or a question, solve or summarize it.";

    aiBox.classList.remove("hidden");
    aiText.textContent = `Analyzing "${file.name}" with QuickFind AI...`;
    aiBox.scrollIntoView({ behavior: "smooth", block: "nearest" });

    try {
      let payload;
      if (file.type.startsWith("image/")) {
        const compressed = await compressImage(file);
        payload = {
          prompt: userPrompt,
          mimeType: compressed.mimeType,
          data: compressed.data,
        };
      } else {
        const textContent = await file.text();
        payload = {
          prompt: userPrompt,
          textContent: textContent.slice(0, 12000),
        };
      }

      const res = await fetch("/api/vision", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        aiText.textContent = data.error || "Could not analyze that file right now.";
        return;
      }
      aiText.textContent = data.answer || "No answer returned.";
    } catch {
      aiText.textContent = "Could not process that file. Try a smaller image or text file.";
    } finally {
      fileInput.value = "";
      camInput.value = "";
    }
  }

  fileInput.addEventListener("change", () => handleFile(fileInput.files?.[0]));
  camInput.addEventListener("change", () => handleFile(camInput.files?.[0]));
})();


// ===== QuickFind Fix: Auto-Clear Old Follow-Up Chat on New Search =====
(function initAutoClearFollowUp() {
  const form = document.getElementById("search-form");
  if (!form || form.dataset.qfAutoClear === "1") return;
  form.dataset.qfAutoClear = "1";

  form.addEventListener("submit", () => {
    const clearBtn = document.querySelector(".qf-clear-chat, #clear-chat-btn");
    if (clearBtn) {
      clearBtn.click();
    } else {
      const thread = document.querySelector(".qf-thread");
      if (thread) thread.textContent = "";
    }
  });
})();


// ===== QuickFind Fix: Pretty Markdown Formatting + Vision Context for Follow-Ups =====
// ===== QuickFind Fix: Pretty Markdown Formatting + Clean LaTeX + Vision Context =====
(function initPrettyAiAndVisionContext() {
  if (window.__qfPrettyAiInstalled) return;
  window.__qfPrettyAiInstalled = true;

  let lastVisionAnswer = "";

  const origFetch = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const urlStr = typeof input === "string" ? input : input?.url || "";

    if (urlStr.includes("/api/ask") && init && init.method === "POST" && lastVisionAnswer) {
      try {
        const body = JSON.parse(init.body || "{}");
        body.history = [
          {
            role: "user",
            text:
              "For context, here is the already-extracted analysis of my uploaded image/file. " +
              "Answer my follow-up directly based on this analysis (do not ask me to re-upload):\n\n" +
              lastVisionAnswer.slice(0, 2200),
          },
          { role: "model", text: "Understood! I will answer your follow-up directly using that analysis." },
          ...(Array.isArray(body.history) ? body.history : []),
        ].slice(-6);
        init = { ...init, body: JSON.stringify(body) };
      } catch {}
    }

    const res = await origFetch(input, init);

    if (urlStr.includes("/api/vision")) {
      res.clone().json().then((d) => {
        if (d && d.answer) lastVisionAnswer = d.answer;
      }).catch(() => {});
    }

    return res;
  };

  const searchForm = document.getElementById("search-form");
  if (searchForm) {
    searchForm.addEventListener("submit", () => {
      lastVisionAnswer = "";
    });
  }

  function cleanLatex(str) {
    return str
      .replace(/\$\\rightarrow\$/g, "→")
      .replace(/\\rightarrow/g, "→")
      .replace(/\$\\leftarrow\$/g, "←")
      .replace(/\\leftarrow/g, "←")
      .replace(/\\times/g, "×")
      .replace(/\\div/g, "÷")
      .replace(/\\%/g, "%")
      .replace(/\$([^$\n]{1,40})\$/g, "$1");
  }

  function appendFormattedInline(parent, text) {
    const cleaned = cleanLatex(text);
    const regex = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g;
    let lastIndex = 0;
    let match;
    while ((match = regex.exec(cleaned)) !== null) {
      if (match.index > lastIndex) {
        parent.appendChild(document.createTextNode(cleaned.slice(lastIndex, match.index)));
      }
      const token = match[0];
      if (token.startsWith("**") && token.endsWith("**")) {
        const strong = document.createElement("strong");
        strong.textContent = token.slice(2, -2);
        parent.appendChild(strong);
      } else if (token.startsWith("`") && token.endsWith("`")) {
        const code = document.createElement("code");
        code.textContent = token.slice(1, -1);
        code.style.cssText =
          "padding:1px 5px;border-radius:5px;background:rgba(128,128,128,0.22);font-family:monospace;font-size:0.92em;";
        parent.appendChild(code);
      } else if (token.startsWith("*") && token.endsWith("*")) {
        const em = document.createElement("em");
        em.textContent = token.slice(1, -1);
        parent.appendChild(em);
      }
      lastIndex = regex.lastIndex;
    }
    if (lastIndex < cleaned.length) {
      parent.appendChild(document.createTextNode(cleaned.slice(lastIndex)));
    }
  }

  function formatElement(el) {
    if (!el || el.dataset.qfFormatted === "1") return;
    if (el.querySelector(".code-block-wrap, pre")) return;
    const raw = (el.textContent || "").trim();
    if (!raw || raw.startsWith("Analyzing ") || raw.startsWith("Thinking")) return;
    if (!/(^|\n)#{1,4}\s|\*\*|`|\n-\s|\n\*\s|\n\d+\.\s|---|\\rightarrow|\\times/.test(raw)) return;

    el.dataset.qfFormatted = "1";
    el.textContent = "";

    const lines = raw.split(/\r?\n/);
    let listEl = null;
    let listType = null;

    function flushList() {
      if (listEl) {
        el.appendChild(listEl);
        listEl = null;
        listType = null;
      }
    }

    lines.forEach((rawLine) => {
      const line = rawLine.trim();
      if (!line) {
        flushList();
        return;
      }
      if (/^---+$/.test(line)) {
        flushList();
        const hr = document.createElement("hr");
        hr.style.cssText = "border:none;border-top:1px solid rgba(128,128,128,0.3);margin:10px 0;";
        el.appendChild(hr);
        return;
      }
      const hMatch = line.match(/^(#{1,4})\s+(.*)$/);
      if (hMatch) {
        flushList();
        const h = document.createElement("div");
        h.style.cssText = "font-weight:700;font-size:1.06em;margin:10px 0 4px;";
        appendFormattedInline(h, hMatch[2].replace(/\*\*/g, ""));
        el.appendChild(h);
        return;
      }
      const ulMatch = line.match(/^[-*]\s+(.*)$/);
      if (ulMatch) {
        if (listType !== "ul") {
          flushList();
          listEl = document.createElement("ul");
          listEl.style.cssText = "margin:4px 0 8px 18px;padding:0;line-height:1.55;";
          listType = "ul";
        }
        const li = document.createElement("li");
        li.style.marginBottom = "3px";
        appendFormattedInline(li, ulMatch[1]);
        listEl.appendChild(li);
        return;
      }
      const olMatch = line.match(/^\d+\.\s+(.*)$/);
      if (olMatch) {
        if (listType !== "ol") {
          flushList();
          listEl = document.createElement("ol");
          listEl.style.cssText = "margin:4px 0 8px 18px;padding:0;line-height:1.55;";
          listType = "ol";
        }
        const li = document.createElement("li");
        li.style.marginBottom = "3px";
        appendFormattedInline(li, olMatch[1]);
        listEl.appendChild(li);
        return;
      }
      flushList();
      const p = document.createElement("p");
      p.style.cssText = "margin:4px 0;line-height:1.58;";
      appendFormattedInline(p, line);
      el.appendChild(p);
    });
    flushList();
  }

  const aiBox = document.getElementById("ai-box");
  if (aiBox) {
    const obs = new MutationObserver(() => {
      const aiText = document.getElementById("ai-text");
      if (aiText && aiText.dataset.qfFormatted !== "1") formatElement(aiText);
      document.querySelectorAll(".qf-msg-ai").forEach((bubble) => formatElement(bubble));
    });
    obs.observe(aiBox, { childList: true, subtree: true, characterData: true });
  }
})();

// ===== QuickFind Step 6C: Collapsible Trending Box + Stronger Markdown/Context Fix =====
(function initCollapsibleTrendingAndFix() {
  const trendBox = document.querySelector(".qf-trending-box");
  if (trendBox && !document.querySelector(".qf-trend-toggle")) {
    const toggleBtn = document.createElement("button");
    toggleBtn.type = "button";
    toggleBtn.className = "qf-trend-toggle";
    toggleBtn.style.cssText =
      "display:inline-flex;align-items:center;gap:6px;margin:10px auto 6px;padding:6px 14px;border-radius:999px;border:1px solid rgba(128,128,128,0.32);background:rgba(128,128,128,0.12);color:inherit;font-size:12.5px;font-weight:600;cursor:pointer;";

    const wrap = document.createElement("div");
    wrap.style.textAlign = "center";
    wrap.appendChild(toggleBtn);
    trendBox.insertAdjacentElement("beforebegin", wrap);

    function setTrendOpen(isOpen) {
      trendBox.style.display = isOpen ? "block" : "none";
      toggleBtn.textContent = isOpen ? "Trending searches ▴" : "Trending searches ▾";
    }

    // Open on fresh home screen, auto-collapse on search or file upload
    setTrendOpen(true);

    toggleBtn.addEventListener("click", () => {
      const currentlyOpen = trendBox.style.display !== "none";
      setTrendOpen(!currentlyOpen);
    });

    const form = document.getElementById("search-form");
    if (form) {
      form.addEventListener("submit", () => setTrendOpen(false));
    }
    const aiBox = document.getElementById("ai-box");
    if (aiBox) {
      const obs = new MutationObserver(() => {
        if (!aiBox.classList.contains("hidden")) setTrendOpen(false);
      });
      obs.observe(aiBox, { attributes: true, attributeFilter: ["class"] });
    }
  }

  // Always reset formatter flag when new "Analyzing..." text appears
  const aiText = document.getElementById("ai-text");
  if (aiText && !aiText.dataset.qfResetHook) {
    aiText.dataset.qfResetHook = "1";
    const resetObs = new MutationObserver(() => {
      const txt = (aiText.textContent || "").trim();
      if (txt.startsWith("Analyzing ") || txt.startsWith("Thinking") || txt === "") {
        delete aiText.dataset.qfFormatted;
      }
    });
    resetObs.observe(aiText, { childList: true, characterData: true, subtree: true });
  }
})();


// ===== QuickFind Step 7: Clickable Logo + Top-Left Home Button =====
(function initHomeNavigation() {
  function goHome() {
    window.location.href = "/";
  }

  const logo = document.querySelector(".logo");
  if (logo) {
    logo.style.cursor = "default";
  }
  

  // 2. Add a crisp Home button right beside the top-left ☰ menu button
  if (!document.querySelector(".qf-home-btn")) {
    const homeBtn = document.createElement("button");
    homeBtn.type = "button";
    homeBtn.className = "qf-menu-btn qf-home-btn";
    homeBtn.style.left = "62px";
    homeBtn.title = "QuickFind Home";
    homeBtn.setAttribute("aria-label", "Go to QuickFind Home");

    const SVG_NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("width", "19");
    svg.setAttribute("height", "19");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "2.1");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");

    const roof = document.createElementNS(SVG_NS, "path");
    roof.setAttribute("d", "M3 10.5L12 3l9 7.5");
    const body = document.createElementNS(SVG_NS, "path");
    body.setAttribute("d", "M5 9.5V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9.5");
    const door = document.createElementNS(SVG_NS, "path");
    door.setAttribute("d", "M9.5 21v-6h5v6");

    svg.appendChild(roof);
    svg.appendChild(body);
    svg.appendChild(door);
    homeBtn.appendChild(svg);
    homeBtn.addEventListener("click", goHome);
    document.body.appendChild(homeBtn);
  }
})();


// ===== QuickFind Step 8: Export AI Answers (PDF, Word .doc, .md, .txt) =====
(function initExportDocuments() {
  const aiBox = document.getElementById("ai-box");
  if (!aiBox || document.querySelector(".qf-export-bar")) return;

  const bar = document.createElement("div");
  bar.className = "qf-export-bar";
  bar.style.cssText =
    "display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:10px 0 6px;";

  const label = document.createElement("span");
  label.textContent = "Export:";
  label.style.cssText = "font-size:12px;font-weight:600;opacity:0.75;margin-right:2px;";
  bar.appendChild(label);

  function collectContent() {
    const query = (document.getElementById("search-input")?.value || "QuickFind Answer").trim();
    const mainText = (document.getElementById("ai-text")?.innerText || "").trim();
    const threadMsgs = [...document.querySelectorAll(".qf-thread .qf-msg")].map((el) => ({
      role: el.classList.contains("qf-msg-user") ? "You" : "QuickFind AI",
      text: (el.innerText || "").trim(),
    }));
    return { query, mainText, threadMsgs };
  }

  function makeSafeFilename(title, ext) {
    const slug = (title || "quickfind-answer")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "quickfind-answer";
    return `${slug}.${ext}`;
  }

  function triggerDownload(content, filename, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function buildPlainText(data) {
    const lines = [
      `QuickFind AI Answer: ${data.query}`,
      `Date: ${new Date().toLocaleString()}`,
      "=".repeat(50),
      "",
      data.mainText,
    ];
    data.threadMsgs.forEach((m) => {
      lines.push("", `--- ${m.role} ---`, m.text);
    });
    return lines.join("\n");
  }

  function buildMarkdown(data) {
    const lines = [
      `# ${data.query}`,
      `*Generated by QuickFind on ${new Date().toLocaleString()}*`,
      "",
      data.mainText,
    ];
    data.threadMsgs.forEach((m) => {
      lines.push("", `### ${m.role}`, m.text);
    });
    return lines.join("\n");
  }

  function buildPrintableHtml(data) {
    const followUps = data.threadMsgs
      .map(
        (m) =>
          `<div style="margin-top:16px;padding:10px 14px;border-left:3px solid ${
            m.role === "You" ? "#1a73e8" : "#64748b"
          };background:#f8fafc;">` +
          `<strong>${escapeHtml(m.role)}</strong>` +
          `<div style="white-space:pre-wrap;margin-top:4px;">${escapeHtml(m.text)}</div>` +
          `</div>`
      )
      .join("");

    return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<title>${escapeHtml(data.query)} - QuickFind</title>
<style>
  body { font-family: Calibri, Arial, sans-serif; color: #111827; max-width: 780px; margin: 32px auto; padding: 0 20px; line-height: 1.6; }
  h1 { color: #1a56db; border-bottom: 2px solid #e5e7eb; padding-bottom: 8px; margin-bottom: 6px; }
  .meta { font-size: 12px; color: #6b7280; margin-bottom: 20px; }
  .body { white-space: pre-wrap; font-size: 14px; }
  @media print { body { margin: 16px; } }
</style>
</head>
<body>
  <h1>${escapeHtml(data.query)}</h1>
  <div class="meta">Generated by QuickFind · ${escapeHtml(new Date().toLocaleString())}</div>
  <div class="body">${escapeHtml(data.mainText)}</div>
  ${followUps}
</body>
</html>`;
  }

  function makeBtn(text, onClick) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = text;
    b.style.cssText =
      "padding:5px 11px;border-radius:999px;border:1px solid rgba(128,128,128,0.35);background:rgba(128,128,128,0.12);color:inherit;font-size:12px;font-weight:600;cursor:pointer;";
    b.addEventListener("click", onClick);
    return b;
  }

  bar.appendChild(
    makeBtn("PDF", () => {
      const data = collectContent();
      if (!data.mainText) return;
      const win = window.open("", "_blank");
      if (!win) return;
      win.document.open();
      win.document.write(buildPrintableHtml(data));
      win.document.close();
      win.focus();
      setTimeout(() => win.print(), 250);
    })
  );

  bar.appendChild(
    makeBtn("Word (.doc)", () => {
      const data = collectContent();
      if (!data.mainText) return;
      const html = buildPrintableHtml(data);
      triggerDownload(html, makeSafeFilename(data.query, "doc"), "application/msword");
    })
  );

  bar.appendChild(
    makeBtn("Markdown (.md)", () => {
      const data = collectContent();
      if (!data.mainText) return;
      triggerDownload(buildMarkdown(data), makeSafeFilename(data.query, "md"), "text/markdown;charset=utf-8");
    })
  );

  bar.appendChild(
    makeBtn("Text (.txt)", () => {
      const data = collectContent();
      if (!data.mainText) return;
      triggerDownload(buildPlainText(data), makeSafeFilename(data.query, "txt"), "text/plain;charset=utf-8");
    })
  );

  const aiNote = aiBox.querySelector(".ai-note");
  if (aiNote) {
    aiBox.insertBefore(bar, aiNote);
  } else {
    aiBox.appendChild(bar);
  }
})();


// ===== QuickFind Step 8B (Upgraded): Zero-Warning Excel CSV, Slides & Full-List Generator =====
(function initMoreExportsAndGenerator() {
  const bar = document.querySelector(".qf-export-bar");
  if (!bar || bar.dataset.qfExtended === "1") return;
  bar.dataset.qfExtended = "1";

  function collectData() {
    const query = (document.getElementById("search-input")?.value || "QuickFind Document").trim();
    const text = (document.getElementById("ai-text")?.innerText || "").trim();
    const extra = [...document.querySelectorAll(".qf-thread .qf-msg-ai")]
      .map((el) => (el.innerText || "").trim())
      .join("\n\n");
    return { query, text: [text, extra].filter(Boolean).join("\n\n") };
  }

  function safeName(title, ext) {
    const slug =
      (title || "quickfind-doc")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 40) || "quickfind-doc";
    return `${slug}.${ext}`;
  }

  function downloadBlob(content, filename, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function esc(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function extractRows(text) {
    const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const tableLines = lines.filter((l) => l.includes("|") && !/^\|?[\s:-]+\|[\s:|-]*$/.test(l));
    if (tableLines.length >= 2) {
      return tableLines.map((l) =>
        l.replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.replace(/\*\*/g, "").trim())
      );
    }
    const rows = [["#", "Item / Heading", "Details"]];
    lines.forEach((l, idx) => {
      const clean = l.replace(/^[-*•#]+\s*/, "").replace(/\*\*/g, "");
      if (clean.includes(":")) {
        const parts = clean.split(":");
        rows.push([String(idx + 1), parts[0].trim(), parts.slice(1).join(":").trim()]);
      } else {
        rows.push([String(idx + 1), clean, ""]);
      }
    });
    return rows;
  }

  // UTF-8 BOM CSV opens natively in Excel, Google Sheets & WPS with ZERO corruption warnings
  function exportExcelCsv(title, text) {
    const rows = extractRows(text);
    const csv =
      "\uFEFF" +
      rows
        .map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(","))
        .join("\r\n");
    downloadBlob(csv, safeName(title, "csv"), "text/csv;charset=utf-8");
  }

  function exportSlides(title, text) {
    const sections = text
      .split(/\n(?=#{1,3}\s|Slide\s+\d+)/i)
      .map((s) => s.trim())
      .filter(Boolean);
    const slides = sections.length > 1 ? sections : text.split(/\n\n+/).filter(Boolean);

    const slideHtml = slides
      .slice(0, 25)
      .map((block, idx) => {
        const lines = block.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
        const heading = (lines[0] || `Slide ${idx + 1}`).replace(/^#+\s*/, "").replace(/\*\*/g, "");
        const body = lines
          .slice(1)
          .map((l) => `<li>${esc(l.replace(/^[-*•]\s*/, "").replace(/\*\*/g, ""))}</li>`)
          .join("");
        return (
          `<section class="slide">` +
          `<div class="slide-num">${idx + 1} / ${Math.min(slides.length, 25)}</div>` +
          `<h2>${esc(heading)}</h2>` +
          (body ? `<ul>${body}</ul>` : `<p>${esc(heading)}</p>`) +
          `</section>`
        );
      })
      .join("");

    const deck = `<!DOCTYPE html>
<html><head><meta charset="utf-8" /><title>${esc(title)} — QuickFind Slides</title>
<style>
  body { margin:0; font-family:Calibri,Arial,sans-serif; background:#0f172a; color:#f8fafc; }
  .slide { min-height:92vh; padding:60px 8vw; display:flex; flex-direction:column; justify-content:center; border-bottom:4px solid #1a56db; page-break-after:always; box-sizing:border-box; }
  .slide-num { font-size:13px; color:#93c5fd; margin-bottom:14px; font-weight:600; }
  h1 { font-size:44px; color:#60a5fa; margin:0 0 12px; }
  h2 { font-size:32px; color:#93c5fd; margin:0 0 18px; }
  ul { font-size:21px; line-height:1.7; max-width:900px; }
  li { margin-bottom:8px; }
  p { font-size:21px; color:#cbd5e1; }
  .hint { position:fixed; bottom:12px; right:16px; font-size:12px; color:#94a3b8; }
  @media print { .hint { display:none; } body { background:#fff; color:#111; } .slide { border-color:#ddd; min-height:auto; } h1,h2,.slide-num { color:#1a56db; } }
</style></head><body>
<section class="slide"><div class="slide-num">Cover</div><h1>${esc(title)}</h1><p>Generated by QuickFind AI</p></section>
${slideHtml}
<div class="hint">Scroll or press Ctrl+P → Save as PDF</div>
</body></html>`;
    downloadBlob(deck, safeName(title, "html"), "text/html;charset=utf-8");
  }

  function makeBtn(label, onClick) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = label;
    b.style.cssText =
      "padding:5px 11px;border-radius:999px;border:1px solid rgba(128,128,128,0.35);background:rgba(128,128,128,0.12);color:inherit;font-size:12px;font-weight:600;cursor:pointer;";
    b.addEventListener("click", onClick);
    return b;
  }

  bar.appendChild(
    makeBtn("Excel / CSV", () => {
      const d = collectData();
      if (d.text) exportExcelCsv(d.query, d.text);
    })
  );
  bar.appendChild(
    makeBtn("Slides Deck", () => {
      const d = collectData();
      if (d.text) exportSlides(d.query, d.text);
    })
  );

  const genBtn = makeBtn("✨ Generate File", () => {
    panel.style.display = panel.style.display === "none" ? "flex" : "none";
  });
  genBtn.style.background = "rgba(26,115,232,0.22)";
  genBtn.style.borderColor = "rgba(26,115,232,0.55)";
  bar.appendChild(genBtn);

  const panel = document.createElement("div");
  panel.style.cssText =
    "display:none;flex-wrap:wrap;gap:6px;margin:8px 0 6px;padding:10px;border-radius:12px;border:1px solid rgba(128,128,128,0.28);background:rgba(128,128,128,0.08);";

  const topicInput = document.createElement("input");
  topicInput.type = "text";
  topicInput.placeholder = "Topic (e.g., 50 isekai animes list, Monthly budget...)";
  topicInput.style.cssText =
    "flex:1;min-width:180px;padding:7px 10px;border-radius:8px;border:1px solid rgba(128,128,128,0.35);background:transparent;color:inherit;font-size:13px;";

  const fmtSelect = document.createElement("select");
  fmtSelect.style.cssText =
    "padding:7px 8px;border-radius:8px;border:1px solid rgba(128,128,128,0.35);background:rgba(128,128,128,0.14);color:inherit;font-size:12.5px;";
  [
    ["csv", "Excel / Sheets (.csv)"],
    ["slides", "Slides Deck (.html)"],
    ["md", "Markdown (.md)"],
    ["txt", "Text (.txt)"],
  ].forEach(([val, lbl]) => {
    const o = document.createElement("option");
    o.value = val;
    o.textContent = lbl;
    o.style.color = "#111827";
    fmtSelect.appendChild(o);
  });

  const goBtn = makeBtn("Create & Download", async () => {
    const topic = topicInput.value.trim();
    if (!topic) return;
    const fmt = fmtSelect.value;
    goBtn.disabled = true;
    goBtn.textContent = "Generating...";

    let prompt = topic;
    if (fmt === "csv") {
      prompt = `Generate a COMPLETE Markdown table for: ${topic}. IMPORTANT: Include EVERY single item/row requested (if a number like 50 is asked, include all 50 numbered rows — do NOT shorten or stop early). Use | column | headers with concise cells. No intro or outro text.`;
    } else if (fmt === "slides") {
      prompt = `Create a complete presentation on: ${topic}. Start each slide with ## Slide N: Title followed by 3-4 concise bullet points. Do not stop early.`;
    } else {
      prompt = `Write a complete, well-structured guide on: ${topic}. Include every requested item in full without shortening.`;
    }

    try {
      const res = await fetch(`/api/ask?q=${encodeURIComponent(prompt)}`);
      const data = await res.json();
      const out = (data.answer || "").trim();
      if (!out) throw new Error("Empty response");

      if (fmt === "csv") exportExcelCsv(topic, out);
      else if (fmt === "slides") exportSlides(topic, out);
      else if (fmt === "md") downloadBlob(`# ${topic}\n\n${out}`, safeName(topic, "md"), "text/markdown;charset=utf-8");
      else downloadBlob(`${topic}\n\n${out}`, safeName(topic, "txt"), "text/plain;charset=utf-8");

      goBtn.textContent = "Downloaded!";
      setTimeout(() => { goBtn.textContent = "Create & Download"; }, 2000);
    } catch {
      goBtn.textContent = "Try again";
      setTimeout(() => { goBtn.textContent = "Create & Download"; }, 2000);
    } finally {
      goBtn.disabled = false;
    }
  });
  goBtn.style.background = "#1a73e8";
  goBtn.style.color = "#ffffff";
  goBtn.style.borderColor = "#1a73e8";

  panel.appendChild(topicInput);
  panel.appendChild(fmtSelect);
  panel.appendChild(goBtn);
  bar.insertAdjacentElement("afterend", panel);
})();
  // Convert text/markdown into rows (handles Markdown tables, CSV, or bullet lines)
  function extractRows(text) {
    const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const tableLines = lines.filter((l) => l.includes("|") && !/^\|?[\s:-]+\|[\s:|-]*$/.test(l));
    if (tableLines.length >= 2) {
      return tableLines.map((l) =>
        l
          .replace(/^\|/, "")
          .replace(/\|$/, "")
          .split("|")
          .map((c) => c.trim())
      );
    }
    const rows = [["Section / Point", "Details"]];
    lines.forEach((l, idx) => {
      const clean = l.replace(/^[-*•#]+\s*/, "");
      if (clean.includes(":")) {
        const parts = clean.split(":");
        rows.push([parts[0].trim(), parts.slice(1).join(":").trim()]);
      } else {
        rows.push([`Point ${idx + 1}`, clean]);
      }
    });
    return rows;
  }

  function exportCsv(title, text) {
    const rows = extractRows(text);
    const csv = rows
      .map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(","))
      .join("\r\n");
    downloadBlob(csv, safeName(title, "csv"), "text/csv;charset=utf-8");
  }

  function exportExcel(title, text) {
    const rows = extractRows(text);
    const htmlRows = rows
      .map(
        (r, i) =>
          "<tr>" +
          r
            .map((c) =>
              i === 0
                ? `<th style="background:#1a56db;color:#fff;font-weight:bold;border:1px solid #cbd5e1;padding:6px 10px;">${esc(c)}</th>`
                : `<td style="border:1px solid #cbd5e1;padding:6px 10px;">${esc(c)}</td>`
            )
            .join("") +
          "</tr>"
      )
      .join("");
    const xls =
      `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel">` +
      `<head><meta charset="utf-8" /></head><body><table>${htmlRows}</table></body></html>`;
    downloadBlob(xls, safeName(title, "xls"), "application/vnd.ms-excel");
  }

  function exportSlides(title, text) {
    const sections = text
      .split(/\n(?=#{1,3}\s|Slide\s+\d+)/i)
      .map((s) => s.trim())
      .filter(Boolean);
    const slides = sections.length > 1 ? sections : text.split(/\n\n+/).filter(Boolean);

    const slideHtml = slides
      .slice(0, 20)
      .map((block, idx) => {
        const lines = block.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
        const heading = (lines[0] || `Slide ${idx + 1}`).replace(/^#+\s*/, "").replace(/\*\*/g, "");
        const body = lines
          .slice(1)
          .map((l) => `<li>${esc(l.replace(/^[-*•]\s*/, "").replace(/\*\*/g, ""))}</li>`)
          .join("");
        return (
          `<section class="slide">` +
          `<div class="slide-num">${idx + 1} / ${Math.min(slides.length, 20)}</div>` +
          `<h2>${esc(heading)}</h2>` +
          (body ? `<ul>${body}</ul>` : `<p>${esc(heading)}</p>`) +
          `</section>`
        );
      })
      .join("");

    const deck = `<!DOCTYPE html>
<html><head><meta charset="utf-8" /><title>${esc(title)} — QuickFind Slides</title>
<style>
  body { margin:0; font-family:Calibri,Arial,sans-serif; background:#0f172a; color:#f8fafc; }
  .slide { min-height:92vh; padding:60px 8vw; display:flex; flex-direction:column; justify-content:center; border-bottom:4px solid #1a56db; page-break-after:always; box-sizing:border-box; }
  .slide-num { font-size:13px; color:#93c5fd; margin-bottom:14px; font-weight:600; }
  h1 { font-size:44px; color:#60a5fa; margin:0 0 12px; }
  h2 { font-size:32px; color:#93c5fd; margin:0 0 18px; }
  ul { font-size:21px; line-height:1.7; max-width:900px; }
  li { margin-bottom:8px; }
  p { font-size:21px; color:#cbd5e1; }
  .hint { position:fixed; bottom:12px; right:16px; font-size:12px; color:#94a3b8; }
  @media print { .hint { display:none; } body { background:#fff; color:#111; } .slide { border-color:#ddd; min-height:auto; } h1,h2,.slide-num { color:#1a56db; } }
</style></head><body>
<section class="slide"><div class="slide-num">Cover</div><h1>${esc(title)}</h1><p>Generated by QuickFind AI</p></section>
${slideHtml}
<div class="hint">Scroll or press Ctrl+P → Save as PDF</div>
</body></html>`;
    downloadBlob(deck, safeName(title, "html"), "text/html;charset=utf-8");
  }

  function makeBtn(label, onClick) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = label;
    b.style.cssText =
      "padding:5px 11px;border-radius:999px;border:1px solid rgba(128,128,128,0.35);background:rgba(128,128,128,0.12);color:inherit;font-size:12px;font-weight:600;cursor:pointer;";
    b.addEventListener("click", onClick);
    return b;
  }
const bar = document.querySelector(".qf-export-bar");
if (bar) {
  bar.appendChild(
    makeBtn("Excel (.xls)", () => {
      const d = collectData();
      if (d.text) exportExcel(d.query, d.text);
    })
  );
  bar.appendChild(
    makeBtn("CSV", () => {
      const d = collectData();
      if (d.text) exportCsv(d.query, d.text);
    })
  );
  bar.appendChild(
    makeBtn("Slides Deck", () => {
      const d = collectData();
      if (d.text) exportSlides(d.query, d.text);
    })
  );

  // Add "Generate File" button on any topic
  const genBtn = makeBtn("✨ Generate File", () => {
    panel.style.display = panel.style.display === "none" ? "flex" : "none";
  });
  genBtn.style.background = "rgba(26,115,232,0.22)";
  genBtn.style.borderColor = "rgba(26,115,232,0.55)";
  bar.appendChild(genBtn);

  const panel = document.createElement("div");
  panel.style.cssText =
    "display:none;flex-wrap:wrap;gap:6px;margin:8px 0 6px;padding:10px;border-radius:12px;border:1px solid rgba(128,128,128,0.28);background:rgba(128,128,128,0.08);";

  const topicInput = document.createElement("input");
  topicInput.type = "text";
  topicInput.placeholder = "Topic (e.g., Monthly budget, Solar System...)";
  topicInput.style.cssText =
    "flex:1;min-width:180px;padding:7px 10px;border-radius:8px;border:1px solid rgba(128,128,128,0.35);background:transparent;color:inherit;font-size:13px;";

  const fmtSelect = document.createElement("select");
  fmtSelect.style.cssText =
    "padding:7px 8px;border-radius:8px;border:1px solid rgba(128,128,128,0.35);background:rgba(128,128,128,0.14);color:inherit;font-size:12.5px;";
  [
    ["xls", "Excel (.xls)"],
    ["csv", "CSV (.csv)"],
    ["slides", "Slides Deck (.html)"],
    ["doc", "Word (.doc)"],
    ["md", "Markdown (.md)"],
    ["txt", "Text (.txt)"],
  ].forEach(([val, lbl]) => {
    const o = document.createElement("option");
    o.value = val;
    o.textContent = lbl;
    o.style.color = "#111827";
    fmtSelect.appendChild(o);
  });

  const goBtn = makeBtn("Create & Download", async () => {
    const topic = topicInput.value.trim();
    if (!topic) return;
    const fmt = fmtSelect.value;
    goBtn.disabled = true;
    goBtn.textContent = "Generating...";

    let prompt = topic;
    if (fmt === "xls" || fmt === "csv") {
      prompt = `Create a clean Markdown table for: ${topic}. Use | column | headers and at least 8 realistic rows. No intro text.`;
    } else if (fmt === "slides") {
      prompt = `Create a 6-slide presentation on: ${topic}. Start each slide with ## Slide N: Title followed by 3-4 concise bullet points.`;
    } else if (fmt === "doc" || fmt === "md") {
      prompt = `Write a well-structured guide on: ${topic} with clear headings and bullet points.`;
    }

    try {
      const res = await fetch(`/api/ask?q=${encodeURIComponent(prompt)}`);
      const data = await res.json();
      const out = (data.answer || "").trim();
      if (!out) throw new Error("Empty response");

      if (fmt === "xls") exportExcel(topic, out);
      else if (fmt === "csv") exportCsv(topic, out);
      else if (fmt === "slides") exportSlides(topic, out);
      else if (fmt === "md") downloadBlob(`# ${topic}\n\n${out}`, safeName(topic, "md"), "text/markdown;charset=utf-8");
      else if (fmt === "txt") downloadBlob(`${topic}\n\n${out}`, safeName(topic, "txt"), "text/plain;charset=utf-8");
      else if (fmt === "doc") {
        const docHtml = `<!DOCTYPE html><html><head><meta charset="utf-8" /></head><body style="font-family:Calibri,Arial,sans-serif;line-height:1.6;"><h1>${esc(topic)}</h1><div style="white-space:pre-wrap;">${esc(out)}</div></body></html>`;
        downloadBlob(docHtml, safeName(topic, "doc"), "application/msword");
      }
      goBtn.textContent = "Downloaded!";
      setTimeout(() => { goBtn.textContent = "Create & Download"; }, 2000);
    } catch {
      goBtn.textContent = "Try again";
      setTimeout(() => { goBtn.textContent = "Create & Download"; }, 2000);
    } finally {
      goBtn.disabled = false;
    }
  });
  goBtn.style.background = "#1a73e8";
  goBtn.style.color = "#ffffff";
  goBtn.style.borderColor = "#1a73e8";

  panel.appendChild(topicInput);
  panel.appendChild(fmtSelect);
  panel.appendChild(goBtn);
  bar.insertAdjacentElement("afterend", panel);}
// ===== QuickFind Step 9: Compact Gemini-Style "+" Menu & Sparkle Search Icon =====
(function initCompactSearchBar() {
  const form = document.getElementById("search-form");
  const uploadBtn = document.querySelector(".qf-upload-btn");
  const camBtn = document.querySelector(".qf-cam-btn");
  const submitBtn = form ? form.querySelector('button[type="submit"]') : null;
  if (!form || !uploadBtn || !submitBtn || form.dataset.qfCompact === "1") return;
  form.dataset.qfCompact = "1";

  const SVG_NS = "http://www.w3.org/2000/svg";
  function svgEl(tag, attrs = {}) {
    const el = document.createElementNS(SVG_NS, tag);
    Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
    return el;
  }

  // 1. Hide standalone Camera button inside search bar (moved into "+" popup)
  if (camBtn) camBtn.style.setProperty("display", "none", "important");

  // 2. Replace wide "Search" text with crisp Magnifying Glass + tiny Gemini sparkle SVG
  submitBtn.textContent = "";
  submitBtn.title = "Search";
  submitBtn.setAttribute("aria-label", "Search");
  submitBtn.style.cssText +=
    ";width:42px;min-width:42px;height:40px;padding:0;display:inline-flex;align-items:center;justify-content:center;border-radius:999px;flex-shrink:0;";

  const searchSvg = svgEl("svg", {
    width: "21",
    height: "21",
    viewBox: "0 0 24 24",
    fill: "none",
    "aria-hidden": "true",
  });
  // Magnifying glass circle + handle
  searchSvg.appendChild(svgEl("circle", { cx: "10.5", cy: "10.5", r: "6.5", stroke: "currentColor", "stroke-width": "2.1" }));
  searchSvg.appendChild(svgEl("path", { d: "M15.6 15.6L20.5 20.5", stroke: "currentColor", "stroke-width": "2.2", "stroke-linecap": "round" }));
  // Tiny 4-point Gemini sparkle embedded at top-right of the glass
  searchSvg.appendChild(svgEl("path", {
    d: "M18.5 2c.25 1.9 1.6 3.25 3.5 3.5-1.9.25-3.25 1.6-3.5 3.5-.25-1.9-1.6-3.25-3.5-3.5 1.9-.25 3.25-1.6 3.5-3.5z",
    fill: "currentColor",
  }));
  submitBtn.appendChild(searchSvg);

  // 3. Build sleek "+" Popup Menu (Camera + Upload File + Generate File)
  const plusMenu = document.createElement("div");
  plusMenu.className = "qf-plus-menu";
  plusMenu.style.cssText =
    "position:fixed;z-index:990;min-width:205px;padding:8px;border-radius:16px;border:1px solid rgba(128,128,128,0.3);background:#28292c;color:#f1f3f4;box-shadow:0 10px 28px rgba(0,0,0,0.42);display:none;flex-direction:column;gap:4px;";

  function applyMenuTheme() {
    const isLight =
      !document.body.classList.contains("qf-dark") &&
      !document.body.classList.contains("qf-theme-ocean") &&
      !document.body.classList.contains("qf-theme-sunset") &&
      !document.body.classList.contains("qf-theme-forest");
    plusMenu.style.background = isLight ? "#ffffff" : "#28292c";
    plusMenu.style.color = isLight ? "#202124" : "#f1f3f4";
  }

  function makeMenuItem(label, onClick) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = label;
    b.style.cssText =
      "width:100%;text-align:left;padding:10px 12px;border:none;border-radius:10px;background:transparent;color:inherit;font-size:13.5px;font-weight:500;cursor:pointer;";
    b.addEventListener("mouseenter", () => { b.style.background = "rgba(128,128,128,0.18)"; });
    b.addEventListener("mouseleave", () => { b.style.background = "transparent"; });
    b.addEventListener("click", (e) => {
      e.stopPropagation();
      plusMenu.style.display = "none";
      onClick();
    });
    return b;
  }

  // Trigger the hidden file input directly (capture original click handler via clone-free trigger)
  const fileInputs = [...document.querySelectorAll('input[type="file"]')];
  const camInput = fileInputs.find((i) => i.hasAttribute("capture"));
  const generalInput = fileInputs.find((i) => !i.hasAttribute("capture") && i.id !== "avatar-upload");

  plusMenu.appendChild(
    makeMenuItem("📷  Take photo (Camera)", () => {
      if (camInput) camInput.click();
    })
  );
  plusMenu.appendChild(
    makeMenuItem("📎  Upload image or file", () => {
      if (generalInput) generalInput.click();
    })
  );
  plusMenu.appendChild(
    makeMenuItem("✨  Generate document / sheet", () => {
      const aiBox = document.getElementById("ai-box");
      if (aiBox) aiBox.classList.remove("hidden");
      const genBtn = [...document.querySelectorAll(".qf-export-bar button")].find((b) =>
        b.textContent.includes("Generate File")
      );
      if (genBtn) genBtn.click();
      if (aiBox) aiBox.scrollIntoView({ behavior: "smooth", block: "nearest" });
    })
  );

  document.body.appendChild(plusMenu);

  // Move "+" button cleanly to the LEFT side of the search bar (like Gemini/Google)
  const searchInput = document.getElementById("search-input");
  if (searchInput) {
    form.insertBefore(uploadBtn, searchInput);
    searchInput.style.minWidth = "0";
    searchInput.style.flex = "1";
  }

  // Override "+" button click to open the menu instead of jumping straight to files
  uploadBtn.addEventListener(
    "click",
    (e) => {
      e.preventDefault();
      e.stopImmediatePropagation();
      applyMenuTheme();
      const open = plusMenu.style.display === "flex";
      if (open) {
        plusMenu.style.display = "none";
        return;
      }
      const rect = uploadBtn.getBoundingClientRect();
      plusMenu.style.top = `${Math.min(rect.bottom + 8, window.innerHeight - 170)}px`;
      plusMenu.style.left = `${Math.max(12, Math.min(rect.left, window.innerWidth - 220))}px`;
      plusMenu.style.display = "flex";
    },
    true
  );

  document.addEventListener("click", (e) => {
    if (!plusMenu.contains(e.target) && !uploadBtn.contains(e.target)) {
      plusMenu.style.display = "none";
    }
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") plusMenu.style.display = "none";
  });
})();


// ===== QuickFind Step 10: Gemini-Style Unlimited Copy + Top-Right Toast =====
(function initGeminiStyleCopyToast() {
  if (window.__qfCopyToastInstalled) return;
  window.__qfCopyToastInstalled = true;

  let toastTimer = null;
  function showToast(msg) {
    let toast = document.querySelector(".qf-copy-toast");
    if (!toast) {
      toast = document.createElement("div");
      toast.className = "qf-copy-toast";
      toast.style.cssText = [
        "position:fixed",
        "top:62px",
        "right:16px",
        "z-index:1100",
        "padding:10px 16px",
        "border-radius:12px",
        "background:#1e293b",
        "color:#f8fafc",
        "font-size:13px",
        "font-weight:600",
        "border:1px solid rgba(148,163,184,0.35)",
        "box-shadow:0 8px 24px rgba(0,0,0,0.35)",
        "opacity:0",
        "transform:translateY(-8px)",
        "transition:opacity 0.18s ease, transform 0.18s ease",
        "pointer-events:none",
      ].join(";");
      document.body.appendChild(toast);
    }
    toast.textContent = msg;
    // Trigger smooth fade-in
    requestAnimationFrame(() => {
      toast.style.opacity = "1";
      toast.style.transform = "translateY(0)";
    });
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.style.opacity = "0";
      toast.style.transform = "translateY(-8px)";
    }, 2000);
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).catch(() => fallbackCopy(text));
    }
    return fallbackCopy(text);
  }

  function fallbackCopy(text) {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand("copy");
    } catch {}
    document.body.removeChild(ta);
    return Promise.resolve();
  }

  // Intercept every code block Copy button so it always re-copies reliably
  document.addEventListener(
    "click",
    (e) => {
      const btn = e.target.closest(".copy-code-btn");
      if (!btn) return;
      const wrap = btn.closest(".code-block-wrap");
      const codeEl = wrap ? wrap.querySelector("pre code, code") : null;
      if (!codeEl) return;

      e.preventDefault();
      e.stopImmediatePropagation();

      const codeText = codeEl.textContent || "";
      copyText(codeText).then(() => {
        btn.disabled = false;
        btn.textContent = "Copy";
        showToast("✓ Code copied to clipboard");
      });
    },
    true
  );
})();


// ===== QuickFind Cleanup: Remove Duplicate "Generate File" Buttons from Export Bar =====
(function hideDuplicateGenerateButtons() {
  document.querySelectorAll(".qf-export-bar button").forEach((btn) => {
    if ((btn.textContent || "").includes("Generate File")) {
      btn.style.display = "none";
    }
  });
})();


// ===== QuickFind Step 11: Live Notification Bell (Screenshot 3 Style) =====
(function initNotificationBell() {
  const topbar = document.querySelector(".qf-topbar");
  if (!topbar || document.querySelector(".qf-bell-btn")) return;

  const SVG_NS = "http://www.w3.org/2000/svg";
  const bellBtn = document.createElement("button");
  bellBtn.type = "button";
  bellBtn.className = "qf-icon-btn qf-bell-btn";
  bellBtn.title = "Live News & Notifications";
  bellBtn.setAttribute("aria-label", "Notifications");
  bellBtn.style.position = "relative";

  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("width", "19");
  svg.setAttribute("height", "19");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "2");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  [
    "M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9",
    "M13.73 21a2 2 0 0 1-3.46 0",
  ].forEach((d) => {
    const p = document.createElementNS(SVG_NS, "path");
    p.setAttribute("d", d);
    svg.appendChild(p);
  });
  bellBtn.appendChild(svg);

  // Red unread dot
  const dot = document.createElement("span");
  dot.className = "qf-bell-dot";
  dot.style.cssText =
    "position:absolute;top:7px;right:8px;width:8px;height:8px;border-radius:999px;background:#ef4444;border:1.5px solid #202124;";
  bellBtn.appendChild(dot);

  // Insert bell right before Theme button in top-right bar
  topbar.insertBefore(bellBtn, topbar.firstChild);

  // Popup panel
  const popup = document.createElement("div");
  popup.className = "qf-bell-popup";
  popup.style.cssText =
    "position:fixed;top:62px;right:14px;width:330px;max-width:calc(100vw - 28px);max-height:74vh;overflow-y:auto;z-index:965;border-radius:20px;padding:14px;box-shadow:0 12px 34px rgba(0,0,0,0.45);display:none;border:1px solid rgba(128,128,128,0.28);background:#28292c;color:#f1f3f4;";

  function syncTheme() {
    const isLight =
      !document.body.classList.contains("qf-dark") &&
      !document.body.classList.contains("qf-theme-ocean") &&
      !document.body.classList.contains("qf-theme-sunset") &&
      !document.body.classList.contains("qf-theme-forest");
    popup.style.background = isLight ? "#ffffff" : "#28292c";
    popup.style.color = isLight ? "#202124" : "#f1f3f4";
  }

  const header = document.createElement("div");
  header.style.cssText =
    "display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;";
  const title = document.createElement("span");
  title.textContent = "Notifications";
  title.style.cssText = "font-size:15px;font-weight:700;";

  const tabRow = document.createElement("div");
  tabRow.style.cssText = "display:flex;gap:6px;";
  const listEl = document.createElement("div");
  listEl.style.cssText = "display:flex;flex-direction:column;gap:6px;";

  let activeFeed = "IN";
  const feedBtns = {};

  async function loadFeed(code) {
    activeFeed = code;
    Object.entries(feedBtns).forEach(([k, b]) => {
      b.style.background = k === code ? "#1a73e8" : "rgba(128,128,128,0.18)";
      b.style.color = k === code ? "#ffffff" : "inherit";
    });
    listEl.textContent = "";
    const loading = document.createElement("div");
    loading.textContent = "Loading live headlines...";
    loading.style.cssText = "font-size:13px;opacity:0.7;padding:12px 4px;";
    listEl.appendChild(loading);

    try {
      const res = await fetch(`/api/trending?country=${encodeURIComponent(code)}`);
      const data = await res.json();
      listEl.textContent = "";
      const items = Array.isArray(data.items) ? data.items : [];
      if (!items.length) {
        const empty = document.createElement("div");
        empty.textContent = "No live updates right now.";
        empty.style.cssText = "font-size:13px;opacity:0.7;padding:12px 4px;";
        listEl.appendChild(empty);
        return;
      }

      items.forEach((headline) => {
        const itemBtn = document.createElement("button");
        itemBtn.type = "button";
        itemBtn.style.cssText =
          "width:100%;text-align:left;padding:10px 10px;border-radius:12px;border:1px solid rgba(128,128,128,0.18);background:rgba(128,128,128,0.08);color:inherit;cursor:pointer;display:flex;flex-direction:column;gap:3px;";
        const top = document.createElement("span");
        top.textContent = headline;
        top.style.cssText = "font-size:13.5px;font-weight:600;line-height:1.35;";
        const sub = document.createElement("span");
        sub.textContent = `${code === "IN" ? "India" : "World"} · Tap to search`;
        sub.style.cssText = "font-size:11.5px;opacity:0.65;";
        itemBtn.appendChild(top);
        itemBtn.appendChild(sub);
        itemBtn.addEventListener("click", () => {
          popup.style.display = "none";
          const input = document.getElementById("search-input");
          const form = document.getElementById("search-form");
          if (!input || !form) return;
          input.value = headline;
          if (form.requestSubmit) form.requestSubmit();
          else form.dispatchEvent(new Event("submit", { cancelable: true, bubbles: true }));
        });
        listEl.appendChild(itemBtn);
      });
    } catch {
      listEl.textContent = "Could not load headlines.";
    }
  }

  [
    ["IN", "India"],
    ["WORLD", "World"],
  ].forEach(([code, label]) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = label;
    b.style.cssText =
      "padding:4px 10px;border-radius:999px;border:none;font-size:12px;font-weight:600;cursor:pointer;";
    b.addEventListener("click", () => loadFeed(code));
    feedBtns[code] = b;
    tabRow.appendChild(b);
  });

  header.appendChild(title);
  header.appendChild(tabRow);
  popup.appendChild(header);
  popup.appendChild(listEl);
  document.body.appendChild(popup);

  bellBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    syncTheme();
    const isOpen = popup.style.display === "block";
    document.querySelectorAll(".qf-apps-popup, .qf-theme-popup").forEach((p) => p.classList.remove("open"));
    popup.style.display = isOpen ? "none" : "block";
    if (!isOpen) {
      dot.style.display = "none";
      loadFeed(activeFeed);
    }
  });

  document.addEventListener("click", (e) => {
    if (!popup.contains(e.target) && !bellBtn.contains(e.target)) {
      popup.style.display = "none";
    }
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") popup.style.display = "none";
  });
})();


/* Google-style website favicons & clean domain header on search results */
(function initResultFavicons() {
  function formatPath(u) {
    const cleanHost = u.hostname.replace(/^www\./i, "");
    const rawPath = (u.pathname || "").replace(/\/+$/, "");
    if (!rawPath || rawPath === "/") return "https://" + cleanHost;
    const trimmed = rawPath.length > 42 ? rawPath.slice(0, 42) + "..." : rawPath;
    return "https://" + cleanHost + trimmed;
  }

  function decorateCard(card) {
    if (!card || card.nodeType !== 1 || card.dataset.qfFaviconDone === "1") return;
    if (card.querySelector(".qf-site-head")) {
      card.dataset.qfFaviconDone = "1";
      return;
    }

    const link = card.querySelector('a[href^="http://"], a[href^="https://"]');
    if (!link) return;

    let parsed;
    try {
      parsed = new URL(link.href);
    } catch {
      return;
    }

    const host = parsed.hostname;
    const cleanDomain = host.replace(/^www\./i, "");
    const fallbackLetter = (cleanDomain[0] || "W").toUpperCase();

    const head = document.createElement("div");
    head.className = "qf-site-head";

    const iconWrap = document.createElement("div");
    iconWrap.className = "qf-site-icon-wrap";

    const img = document.createElement("img");
    img.className = "qf-site-icon";
    img.alt = "";
    img.loading = "lazy";
    img.decoding = "async";
    img.referrerPolicy = "no-referrer";
    img.src =
      "https://www.google.com/s2/favicons?domain=" +
      encodeURIComponent(host) +
      "&sz=64";

    let triedBackup = false;
    img.addEventListener("error", () => {
      if (!triedBackup) {
        triedBackup = true;
        img.src =
          "https://icons.duckduckgo.com/ip3/" +
          encodeURIComponent(host) +
          ".ico";
      } else {
        iconWrap.textContent = fallbackLetter;
      }
    });

    iconWrap.appendChild(img);

    const meta = document.createElement("div");
    meta.className = "qf-site-meta";

    const domainEl = document.createElement("span");
    domainEl.className = "qf-site-domain";
    domainEl.textContent = cleanDomain;

    const urlEl = document.createElement("span");
    urlEl.className = "qf-site-url";
    urlEl.textContent = formatPath(parsed);

    meta.appendChild(domainEl);
    meta.appendChild(urlEl);

    head.appendChild(iconWrap);
    head.appendChild(meta);

    card.insertBefore(head, card.firstChild);
    card.dataset.qfFaviconDone = "1";
  }

  function scanResults() {
    const container = document.getElementById("results");
    if (!container) return;
    Array.from(container.children).forEach(decorateCard);
  }

  function start() {
    const container = document.getElementById("results");
    if (!container) return;
    scanResults();
    const observer = new MutationObserver(scanResults);
    observer.observe(container, { childList: true });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})();


/* Roadmap #2 + #3: Original QuickFind Brand Emblem with 20 Time/Mood Expressions */
(function initQuickFindBrandMoods() {
  const SVG_NS = "http://www.w3.org/2000/svg";

  // 20 original minimalist geometric expressions (eyes + mouth SVG paths)
  const MOODS = [
    { name: "Sleepy Midnight", eyes: "M8 12h4M16 12h4", mouth: "M12 19a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3" },
    { name: "Starry Night", eyes: "M10 11.5l1.2 1.2M11.2 11.5l-1.2 1.2M17 11.5l1.2 1.2M18.2 11.5l-1.2 1.2", mouth: "M11 18c1.5 1 3.5 1 5 0" },
    { name: "Quiet Focus", eyes: "M9.5 12h2M16.5 12h2", mouth: "M11 17.5h6" },
    { name: "Early Bird", eyes: "M10 12.5a1 1 0 1 0 0-2 1 1 0 0 0 0 2M18 12.5a1 1 0 1 0 0-2 1 1 0 0 0 0 2", mouth: "M10.5 17.5c1.5 1.5 5.5 1.5 7 0" },
    { name: "Sunrise Spark", eyes: "M8.5 12.5c1-1.5 2-1.5 3 0M16.5 12.5c1-1.5 2-1.5 3 0", mouth: "M10 17c2 2.5 6 2.5 8 0" },
    { name: "Morning Smile", eyes: "M10 12.2a1.2 1.2 0 1 0 0-2.4 1.2 1.2 0 0 0 0 2.4M18 12.2a1.2 1.2 0 1 0 0-2.4 1.2 1.2 0 0 0 0 2.4", mouth: "M10 17c1.8 2 6.2 2 8 0" },
    { name: "Ready to Learn", eyes: "M9.5 11.5v2M18.5 11.5v2", mouth: "M11 17.5c2 1 4 1 6 0" },
    { name: "Curious Wink", eyes: "M9.5 12a1.1 1.1 0 1 0 0-2.2 1.1 1.1 0 0 0 0 2.2M16.5 12c1-1.2 2-1.2 3 0", mouth: "M11 18c1.5 1.2 4.5 1.2 6 0" },
    { name: "Bright Energy", eyes: "M9 12.5l1.5-2 1.5 2M16 12.5l1.5-2 1.5 2", mouth: "M9.5 16.8c2.2 3 6.8 3 9 0" },
    { name: "Sharp Mind", eyes: "M9 11l3 1M19 11l-3 1", mouth: "M11.5 17.5h5" },
    { name: "Happy Search", eyes: "M9.5 11.5c.8-1 1.7-1 2.5 0M16 11.5c.8-1 1.7-1 2.5 0", mouth: "M10 17.2c2 2.2 6 2.2 8 0" },
    { name: "Sunny Vibe", eyes: "M10 12a1.2 1.2 0 1 0 0-2.4 1.2 1.2 0 0 0 0 2.4M18 12a1.2 1.2 0 1 0 0-2.4 1.2 1.2 0 0 0 0 2.4", mouth: "M9.5 16.8c2 2.8 7 2.8 9 0" },
    { name: "Deep Thinker", eyes: "M9.5 12.2a1 1 0 1 0 0-2 1 1 0 0 0 0 2M18 11.2a1 1 0 1 0 0-2 1 1 0 0 0 0 2", mouth: "M11.5 18c1-1 3.5-1 5 0" },
    { name: "Cool Shade", eyes: "M8 11h4v2.5H8zM16 11h4v2.5h-4zM12 12h4", mouth: "M11 17.5c2 1.2 4 1.2 6 0" },
    { name: "Playful Grin", eyes: "M9.5 12c.8-1.4 1.8-1.4 2.6 0M17.5 12a1.1 1.1 0 1 0 0-2.2 1.1 1.1 0 0 0 0 2.2", mouth: "M10 17.5c1.8 2 6.2 1.2 8-.5" },
    { name: "Golden Hour", eyes: "M9 12h2.5M16.5 12H19", mouth: "M10.5 17.2c2 1.8 5 1.8 7 0" },
    { name: "Evening Chill", eyes: "M9 12.3c.9.8 1.9.8 2.8 0M16.2 12.3c.9.8 1.9.8 2.8 0", mouth: "M11 17.5c1.6 1 4.4 1 6 0" },
    { name: "Cozy Reader", eyes: "M8.8 11.8h3M16.2 11.8h3", mouth: "M11.5 17.2c1.4.9 3.6.9 5 0" },
    { name: "Wonder Mode", eyes: "M10 12.4a1.3 1.3 0 1 0 0-2.6 1.3 1.3 0 0 0 0 2.6M18 12.4a1.3 1.3 0 1 0 0-2.6 1.3 1.3 0 0 0 0 2.6", mouth: "M14 19a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6" },
    { name: "Dreamy Rest", eyes: "M9 12.5c.8-1 1.8-1 2.6 0M16.4 12.5c.8-1 1.8-1 2.6 0", mouth: "M11.8 17.8c1.4.8 3 .8 4.4 0" },
  ];

  function pickMoodIndex() {
    const params = new URLSearchParams(window.location.search);
    const forced = params.get("mood");
    if (forced !== null) {
      const n = Number(forced);
      if (Number.isInteger(n) && n >= 0 && n < MOODS.length) return n;
    }
    const now = new Date();
    const hour = now.getHours();
    const day = now.getDate();
    return (hour + day) % MOODS.length;
  }

  function svgEl(tag, attrs) {
    const el = document.createElementNS(SVG_NS, tag);
    Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
    return el;
  }

  function buildBrandMark(mood) {
    const wrap = document.createElement("span");
    wrap.className = "qf-brand-mark";
    wrap.title = "QuickFind Mood: " + mood.name;
    const animMap = {
      "Sleepy Midnight": "daze", "Dreamy Rest": "daze", "Evening Chill": "daze", "Cozy Reader": "daze",
      "Happy Search": "bounce", "Bright Energy": "bounce", "Sunny Vibe": "bounce", "Playful Grin": "bounce", "Morning Smile": "bounce",
      "Curious Wink": "tilt", "Deep Thinker": "tilt", "Wonder Mode": "tilt", "Starry Night": "tilt",
      "Sunrise Spark": "pulse", "Early Bird": "pulse", "Ready to Learn": "pulse", "Golden Hour": "pulse",
    };
    wrap.dataset.anim = animMap[mood.name] || "float";
    wrap.setAttribute("aria-hidden", "true");

    const svg = svgEl("svg", { viewBox: "0 0 28 28", fill: "none" });
    // Tiny top-right diamond spark (original QuickFind symbol)
    svg.appendChild(
      svgEl("path", {
        d: "M22 3l.9 2.1L25 6l-2.1.9L22 9l-.9-2.1L19 6l2.1-.9L22 3z",
        fill: "#FEF08A",
      })
    );
    // Clean geometric face inside lens
    svg.appendChild(
      svgEl("path", {
        d: mood.eyes,
        stroke: "#FFFFFF",
        "stroke-width": "2.1",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
      })
    );
    svg.appendChild(
      svgEl("path", {
        d: mood.mouth,
        stroke: "#FFFFFF",
        "stroke-width": "2.1",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
      })
    );

    wrap.appendChild(svg);
    return wrap;
  }

  function apply() {
    const logo = document.querySelector(".logo");
    if (!logo || logo.querySelector(".qf-brand-mark")) return;
    const mood = MOODS[pickMoodIndex()];
    logo.classList.add("qf-branded");
    logo.insertBefore(buildBrandMark(mood), logo.firstChild);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", apply);
  } else {
    apply();
  }
})();


/* Roadmap #2 + #3: Original QuickFind Brand Emblem with 20 Time/Mood Expressions */
(function initQuickFindBrandMoods() {
  const SVG_NS = "http://www.w3.org/2000/svg";

  // 20 original minimalist geometric expressions (eyes + mouth SVG paths)
  const MOODS = [
    { name: "Sleepy Midnight", eyes: "M8 12h4M16 12h4", mouth: "M12 19a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3" },
    { name: "Starry Night", eyes: "M10 11.5l1.2 1.2M11.2 11.5l-1.2 1.2M17 11.5l1.2 1.2M18.2 11.5l-1.2 1.2", mouth: "M11 18c1.5 1 3.5 1 5 0" },
    { name: "Quiet Focus", eyes: "M9.5 12h2M16.5 12h2", mouth: "M11 17.5h6" },
    { name: "Early Bird", eyes: "M10 12.5a1 1 0 1 0 0-2 1 1 0 0 0 0 2M18 12.5a1 1 0 1 0 0-2 1 1 0 0 0 0 2", mouth: "M10.5 17.5c1.5 1.5 5.5 1.5 7 0" },
    { name: "Sunrise Spark", eyes: "M8.5 12.5c1-1.5 2-1.5 3 0M16.5 12.5c1-1.5 2-1.5 3 0", mouth: "M10 17c2 2.5 6 2.5 8 0" },
    { name: "Morning Smile", eyes: "M10 12.2a1.2 1.2 0 1 0 0-2.4 1.2 1.2 0 0 0 0 2.4M18 12.2a1.2 1.2 0 1 0 0-2.4 1.2 1.2 0 0 0 0 2.4", mouth: "M10 17c1.8 2 6.2 2 8 0" },
    { name: "Ready to Learn", eyes: "M9.5 11.5v2M18.5 11.5v2", mouth: "M11 17.5c2 1 4 1 6 0" },
    { name: "Curious Wink", eyes: "M9.5 12a1.1 1.1 0 1 0 0-2.2 1.1 1.1 0 0 0 0 2.2M16.5 12c1-1.2 2-1.2 3 0", mouth: "M11 18c1.5 1.2 4.5 1.2 6 0" },
    { name: "Bright Energy", eyes: "M9 12.5l1.5-2 1.5 2M16 12.5l1.5-2 1.5 2", mouth: "M9.5 16.8c2.2 3 6.8 3 9 0" },
    { name: "Sharp Mind", eyes: "M9 11l3 1M19 11l-3 1", mouth: "M11.5 17.5h5" },
    { name: "Happy Search", eyes: "M9.5 11.5c.8-1 1.7-1 2.5 0M16 11.5c.8-1 1.7-1 2.5 0", mouth: "M10 17.2c2 2.2 6 2.2 8 0" },
    { name: "Sunny Vibe", eyes: "M10 12a1.2 1.2 0 1 0 0-2.4 1.2 1.2 0 0 0 0 2.4M18 12a1.2 1.2 0 1 0 0-2.4 1.2 1.2 0 0 0 0 2.4", mouth: "M9.5 16.8c2 2.8 7 2.8 9 0" },
    { name: "Deep Thinker", eyes: "M9.5 12.2a1 1 0 1 0 0-2 1 1 0 0 0 0 2M18 11.2a1 1 0 1 0 0-2 1 1 0 0 0 0 2", mouth: "M11.5 18c1-1 3.5-1 5 0" },
    { name: "Cool Shade", eyes: "M8 11h4v2.5H8zM16 11h4v2.5h-4zM12 12h4", mouth: "M11 17.5c2 1.2 4 1.2 6 0" },
    { name: "Playful Grin", eyes: "M9.5 12c.8-1.4 1.8-1.4 2.6 0M17.5 12a1.1 1.1 0 1 0 0-2.2 1.1 1.1 0 0 0 0 2.2", mouth: "M10 17.5c1.8 2 6.2 1.2 8-.5" },
    { name: "Golden Hour", eyes: "M9 12h2.5M16.5 12H19", mouth: "M10.5 17.2c2 1.8 5 1.8 7 0" },
    { name: "Evening Chill", eyes: "M9 12.3c.9.8 1.9.8 2.8 0M16.2 12.3c.9.8 1.9.8 2.8 0", mouth: "M11 17.5c1.6 1 4.4 1 6 0" },
    { name: "Cozy Reader", eyes: "M8.8 11.8h3M16.2 11.8h3", mouth: "M11.5 17.2c1.4.9 3.6.9 5 0" },
    { name: "Wonder Mode", eyes: "M10 12.4a1.3 1.3 0 1 0 0-2.6 1.3 1.3 0 0 0 0 2.6M18 12.4a1.3 1.3 0 1 0 0-2.6 1.3 1.3 0 0 0 0 2.6", mouth: "M14 19a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6" },
    { name: "Dreamy Rest", eyes: "M9 12.5c.8-1 1.8-1 2.6 0M16.4 12.5c.8-1 1.8-1 2.6 0", mouth: "M11.8 17.8c1.4.8 3 .8 4.4 0" },
  ];

  function pickMoodIndex() {
    const params = new URLSearchParams(window.location.search);
    const forced = params.get("mood");
    if (forced !== null) {
      const n = Number(forced);
      if (Number.isInteger(n) && n >= 0 && n < MOODS.length) return n;
    }
    const now = new Date();
    return (now.getHours() + now.getDate()) % MOODS.length;
  }

  function svgEl(tag, attrs) {
    const el = document.createElementNS(SVG_NS, tag);
    Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
    return el;
  }

  function buildBrandMark(mood) {
    const wrap = document.createElement("span");
    wrap.className = "qf-brand-mark";
    wrap.title = "QuickFind Mood: " + mood.name;
    const animMap = {
      "Sleepy Midnight": "daze", "Dreamy Rest": "daze", "Evening Chill": "daze", "Cozy Reader": "daze",
      "Happy Search": "bounce", "Bright Energy": "bounce", "Sunny Vibe": "bounce", "Playful Grin": "bounce", "Morning Smile": "bounce",
      "Curious Wink": "tilt", "Deep Thinker": "tilt", "Wonder Mode": "tilt", "Starry Night": "tilt",
      "Sunrise Spark": "pulse", "Early Bird": "pulse", "Ready to Learn": "pulse", "Golden Hour": "pulse",
    };
    wrap.dataset.anim = animMap[mood.name] || "float";
    wrap.setAttribute("aria-hidden", "true");

    const svg = svgEl("svg", { viewBox: "0 0 28 28", fill: "none" });
    svg.appendChild(
      svgEl("path", {
        d: "M22 3l.9 2.1L25 6l-2.1.9L22 9l-.9-2.1L19 6l2.1-.9L22 3z",
        fill: "#FEF08A",
      })
    );
    svg.appendChild(
      svgEl("path", {
        d: mood.eyes,
        stroke: "#FFFFFF",
        "stroke-width": "2.1",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
      })
    );
    svg.appendChild(
      svgEl("path", {
        d: mood.mouth,
        stroke: "#FFFFFF",
        "stroke-width": "2.1",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
      })
    );

    wrap.appendChild(svg);
    return wrap;
  }

  function apply() {
    const logo = document.querySelector(".logo");
    if (!logo || logo.querySelector(".qf-brand-mark")) return;
    const mood = MOODS[pickMoodIndex()];
    logo.classList.add("qf-branded");
    logo.insertBefore(buildBrandMark(mood), logo.firstChild);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", apply);
  } else {
    apply();
  }
})();


/* Roadmap #10+: 5 Extra QuickFind Themes (Purple, Sakura, Cyber, Amber, Frost) */
(function initExtraThemes() {
  const EXTRA = [
    { id: "purple", label: "Midnight Purple", dot: "linear-gradient(135deg,#7c3aed,#f472b6)" },
    { id: "sakura", label: "Cherry Blossom", dot: "linear-gradient(135deg,#ec4899,#fde047)" },
    { id: "cyber", label: "Cyber Neon", dot: "linear-gradient(135deg,#06b6d4,#a855f7)" },
    { id: "amber", label: "Golden Amber", dot: "linear-gradient(135deg,#d97706,#fde047)" },
    { id: "frost", label: "Slate Frost", dot: "linear-gradient(135deg,#38bdf8,#e2e8f0)" },
  ];

  const STORAGE_KEY = "qf-extra-theme";
  const EXTRA_CLASSES = EXTRA.map((t) => "qf-theme-" + t.id);

  function clearAllThemes() {
    Array.from(document.body.classList).forEach((cls) => {
      if (cls.startsWith("qf-theme-")) document.body.classList.remove(cls);
    });
  }

  function applyExtra(id) {
    clearAllThemes();
    document.body.classList.add("qf-theme-" + id);
    localStorage.setItem(STORAGE_KEY, id);
  }

  // Restore saved extra theme on load
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved && EXTRA.some((t) => t.id === saved)) {
    applyExtra(saved);
  }

  // Clear saved extra theme whenever a built-in theme button is clicked
  document.addEventListener("click", (e) => {
    const btn = e.target.closest("button");
    if (!btn || btn.dataset.qfExtraTheme) return;
    const text = (btn.textContent || "").toLowerCase();
    if (["light", "dark", "ocean", "sunset", "forest"].some((k) => text.includes(k))) {
      EXTRA_CLASSES.forEach((cls) => document.body.classList.remove(cls));
      localStorage.removeItem(STORAGE_KEY);
    }
  });

  function injectButtons() {
    // Find the existing theme menu popup (contains "Ocean" or "Sunset")
    const candidates = Array.from(document.querySelectorAll("div"));
    const menu = candidates.find(
      (d) =>
        d.children.length >= 3 &&
        d.children.length <= 12 &&
        !d.dataset.qfExtrasAdded &&
        /ocean/i.test(d.textContent || "") &&
        /sunset/i.test(d.textContent || "") &&
        d.offsetHeight > 40 &&
        d.offsetHeight < 520
    );
    if (!menu) return;

    menu.dataset.qfExtrasAdded = "1";
    const divider = document.createElement("div");
    divider.style.cssText =
      "height:1px;background:rgba(128,128,128,0.28);margin:6px 0;";
    menu.appendChild(divider);

    EXTRA.forEach((t) => {
      const b = document.createElement("button");
      b.type = "button";
      b.dataset.qfExtraTheme = t.id;
      b.style.cssText =
        "display:flex;align-items:center;gap:8px;width:100%;padding:7px 10px;border:none;border-radius:8px;background:transparent;color:inherit;font-size:13px;cursor:pointer;text-align:left;";

      const dot = document.createElement("span");
      dot.style.cssText =
        "width:14px;height:14px;border-radius:50%;flex-shrink:0;border:1px solid rgba(255,255,255,0.4);background:" +
        t.dot +
        ";";

      const label = document.createElement("span");
      label.textContent = t.label;

      b.appendChild(dot);
      b.appendChild(label);
      b.addEventListener("click", (ev) => {
        ev.stopPropagation();
        applyExtra(t.id);
      });
      menu.appendChild(b);
    });
  }

  const obs = new MutationObserver(injectButtons);
  obs.observe(document.body, { childList: true, subtree: true, attributes: true });
  setTimeout(injectButtons, 500);
})();

/* Roadmap #5: Fun Slow-Internet Loading Indicator for /api/ requests */
(function initSlowNetLoader() {
  const MESSAGES = [
    "Zooming through 1,012+ websites...",
    "Slow net spotted — hang tight!",
    "Gathering the best matches for you...",
    "Almost there — waking up the pixels...",
  ];

  const box = document.createElement("div");
  box.className = "qf-slow-loader";
  box.setAttribute("role", "status");
  box.setAttribute("aria-live", "polite");

  const dots = document.createElement("span");
  dots.className = "qf-loader-dots";
  for (let i = 0; i < 3; i++) dots.appendChild(document.createElement("span"));

  const msgEl = document.createElement("span");
  msgEl.textContent = MESSAGES[0];

  box.appendChild(dots);
  box.appendChild(msgEl);

  function mount() {
    if (!box.parentNode && document.body) document.body.appendChild(box);
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mount);
  } else {
    mount();
  }

  let active = 0;
  let showTimer = null;
  let msgTimer = null;
  let msgIdx = 0;

  function isSlowNet() {
    const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    if (!conn || !conn.effectiveType) return false;
    return ["slow-2g", "2g", "3g"].includes(conn.effectiveType);
  }

  function startLoader() {
    active += 1;
    if (active > 1) return;
    const delay = isSlowNet() ? 200 : 700;
    clearTimeout(showTimer);
    showTimer = setTimeout(() => {
      if (active <= 0) return;
      mount();
      msgIdx = 0;
      msgEl.textContent = MESSAGES[0];
      box.classList.add("show");
      clearInterval(msgTimer);
      msgTimer = setInterval(() => {
        msgIdx = (msgIdx + 1) % MESSAGES.length;
        msgEl.textContent = MESSAGES[msgIdx];
      }, 2200);
    }, delay);
  }

  function stopLoader() {
    active = Math.max(0, active - 1);
    if (active > 0) return;
    clearTimeout(showTimer);
    clearInterval(msgTimer);
    box.classList.remove("show");
  }

  const origFetch = window.fetch.bind(window);
  window.fetch = function (input, init) {
    const urlStr = typeof input === "string" ? input : input?.url || "";
    const isApi = urlStr.startsWith("/api/") || urlStr.includes(location.origin + "/api/");
    if (!isApi) return origFetch(input, init);
    startLoader();
    return origFetch(input, init).finally(stopLoader);
  };
})();

/* Roadmap #6: Auto-show relevant image strip inside AI answers box */
(function initAiAnswerImages() {
  let lastQuery = "";
  let reqCounter = 0;

  function removeStrip() {
    const old = document.querySelector(".qf-ai-img-strip");
    if (old) old.remove();
  }

  async function loadImagesFor(query) {
    const q = (query || "").trim();
    if (!q || q.length < 2 || q === lastQuery) return;
    lastQuery = q;

    const myReq = ++reqCounter;
    const aiBox = document.getElementById("ai-box");
    const aiText = document.getElementById("ai-text");
    if (!aiBox || !aiText) return;

    removeStrip();

    try {
      const res = await fetch("/api/images?q=" + encodeURIComponent(q));
      if (!res.ok) return;
      const data = await res.json();
      if (myReq !== reqCounter) return;

      const list = Array.isArray(data.images) ? data.images.slice(0, 6) : [];
      if (list.length === 0) return;

      const strip = document.createElement("div");
      strip.className = "qf-ai-img-strip";

      list.forEach((item) => {
        if (!item || !item.url) return;
        const a = document.createElement("a");
        a.className = "qf-ai-img-card";
        a.href = item.pageUrl || item.url;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        a.title = item.title || q;

        const img = document.createElement("img");
        img.src = item.thumb || item.url;
        img.alt = item.title || q;
        img.loading = "lazy";
        img.decoding = "async";
        img.referrerPolicy = "no-referrer";
        img.addEventListener("error", () => {
          a.remove();
          if (strip.children.length === 0) strip.remove();
        });

        a.appendChild(img);
        strip.appendChild(a);
      });

      if (strip.children.length > 0) {
        aiBox.insertBefore(strip, aiText);
      }
    } catch {
      // Silently skip if image fetch fails
    }
  }

  function start() {
    const form = document.getElementById("search-form");
    const input = document.getElementById("search-input");
    const aiText = document.getElementById("ai-text");

    if (form && input) {
      form.addEventListener("submit", () => {
        lastQuery = "";
        setTimeout(() => loadImagesFor(input.value), 120);
      });
    }

    if (aiText && input) {
      const obs = new MutationObserver(() => {
        const val = (input.value || "").trim();
        if (val && aiText.textContent.trim().length > 10) {
          loadImagesFor(val);
        }
      });
      obs.observe(aiText, { childList: true, subtree: true });
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})();

/* Google-style exclusive popup manager: opening one closes any other open popup */
(function initGoogleStylePopups() {
  const CLOSE_CLASS = ['.qf-apps-popup', '.qf-theme-popup', '.qf-drawer', '.qf-drawer-backdrop'];
  const CLOSE_DISPLAY = ['.qf-bell-popup', '.qf-plus-menu'];

  function closeAllExcept(keepSel) {
    CLOSE_CLASS.forEach((sel) => {
      if (sel === keepSel) return;
      document.querySelectorAll(sel).forEach((el) => el.classList.remove('open'));
    });
    CLOSE_DISPLAY.forEach((sel) => {
      if (sel === keepSel) return;
      document.querySelectorAll(sel).forEach((el) => {
        el.style.display = 'none';
      });
    });
  }

  // Capture phase runs BEFORE button stopPropagation() handlers
  document.addEventListener(
    'click',
    (e) => {
      const target = e.target;
      if (target.closest('.qf-bell-btn')) {
        closeAllExcept('.qf-bell-popup');
      } else if (target.closest('[aria-label="Google apps"]')) {
        closeAllExcept('.qf-apps-popup');
      } else if (target.closest('[aria-label="Change theme"]')) {
        closeAllExcept('.qf-theme-popup');
      } else if (target.closest('#upload-btn, .upload-btn, .qf-plus-btn')) {
        closeAllExcept('.qf-plus-menu');
      } else if (target.closest('.qf-menu-btn, [aria-label*="Menu"], [aria-label*="menu"]')) {
        closeAllExcept('.qf-drawer');
      } else if (
        !target.closest(
          '.qf-bell-popup, .qf-apps-popup, .qf-theme-popup, .qf-plus-menu, .qf-drawer'
        )
      ) {
        closeAllExcept(null);
      }
    },
    true
  );

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeAllExcept(null);
  });
})();

(function initAiActionBar() {
  function svgIcon(paths) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    paths.forEach((d) => {
      const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
      p.setAttribute("d", d);
      svg.appendChild(p);
    });
    return svg;
  }

  function makeBtn(label, title, paths) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "qf-ai-act-btn";
    btn.title = title;
    btn.setAttribute("aria-label", title);
    btn.appendChild(svgIcon(paths));
    if (label) {
      const span = document.createElement("span");
      span.textContent = label;
      btn.appendChild(span);
    }
    return btn;
  }

  function getAnswerText(aiBox) {
    const clone = aiBox.cloneNode(true);
    clone.querySelectorAll(".qf-ai-actions, .qf-ai-img-strip, .qf-ai-more-menu").forEach((el) => el.remove());
    return (clone.innerText || clone.textContent || "").trim();
  }

  function attachBar(aiBox) {
    const text = getAnswerText(aiBox);
    if (!text || text.length < 12 || /^thinking|^loading|^searching/i.test(text)) return;
    if (aiBox.querySelector(".qf-ai-actions")) return;

    const bar = document.createElement("div");
    bar.className = "qf-ai-actions";

    // Copy button
    const copyBtn = makeBtn("Copy", "Copy answer", [
      "M9 9h11v11H9z",
      "M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1",
    ]);
    copyBtn.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(getAnswerText(aiBox));
        const label = copyBtn.querySelector("span");
        if (label) label.textContent = "Copied!";
        setTimeout(() => { if (label) label.textContent = "Copy"; }, 1600);
      } catch {}
    });

    // Share button
    const shareBtn = makeBtn("Share", "Share answer", [
      "M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7",
      "M16 6l-4-4-4 4",
      "M12 2v13",
    ]);
    shareBtn.addEventListener("click", async () => {
      const shareText = getAnswerText(aiBox);
      if (navigator.share) {
        try {
          await navigator.share({ title: "QuickFind AI Answer", text: shareText });
          return;
        } catch {}
      }
      try {
        await navigator.clipboard.writeText(shareText);
        const label = shareBtn.querySelector("span");
        if (label) label.textContent = "Copied!";
        setTimeout(() => { if (label) label.textContent = "Share"; }, 1600);
      } catch {}
    });

    // Thumbs up / down
    const upBtn = makeBtn("", "Helpful", [
      "M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3H14z",
      "M7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3",
    ]);
    const downBtn = makeBtn("", "Not helpful", [
      "M10 15v4a3 3 0 0 0 3 3l4-9V2H5.72a2 2 0 0 0-2 1.7l-1.38 9a2 2 0 0 0 2 2.3H10z",
      "M17 2h3a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-3",
    ]);

    upBtn.addEventListener("click", () => {
      const on = upBtn.classList.toggle("active");
      if (on) downBtn.classList.remove("active");
      try { localStorage.setItem("qf-last-ai-feedback", on ? "up" : ""); } catch {}
    });
    downBtn.addEventListener("click", () => {
      const on = downBtn.classList.toggle("active");
      if (on) upBtn.classList.remove("active");
      try { localStorage.setItem("qf-last-ai-feedback", on ? "down" : ""); } catch {}
    });

    // More (⋮) button + menu
    const moreBtn = makeBtn("", "More options", [
      "M12 5h.01",
      "M12 12h.01",
      "M12 19h.01",
    ]);
    const menu = document.createElement("div");
    menu.className = "qf-ai-more-menu";

    const speakItem = document.createElement("button");
    speakItem.type = "button";
    speakItem.className = "qf-ai-more-item";
    speakItem.textContent = "Speak aloud";
    speakItem.addEventListener("click", () => {
      menu.classList.remove("open");
      if (!("speechSynthesis" in window)) return;
      if (window.speechSynthesis.speaking) {
        window.speechSynthesis.cancel();
        speakItem.textContent = "Speak aloud";
        return;
      }
      const utter = new SpeechSynthesisUtterance(getAnswerText(aiBox));
      utter.onend = () => { speakItem.textContent = "Speak aloud"; };
      utter.onerror = () => { speakItem.textContent = "Speak aloud"; };
      speakItem.textContent = "Stop speaking";
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(utter);
    });

    const dlItem = document.createElement("button");
    dlItem.type = "button";
    dlItem.className = "qf-ai-more-item";
    dlItem.textContent = "Download as .txt";
    dlItem.addEventListener("click", () => {
      menu.classList.remove("open");
      const blob = new Blob([getAnswerText(aiBox)], { type: "text/plain;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "quickfind-answer.txt";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    });

    const regenItem = document.createElement("button");
    regenItem.type = "button";
    regenItem.className = "qf-ai-more-item";
    regenItem.textContent = "Regenerate answer";
    regenItem.addEventListener("click", () => {
      menu.classList.remove("open");
      const form = document.querySelector("#search-form, form");
      if (form) form.requestSubmit ? form.requestSubmit() : form.submit();
    });

    menu.append(speakItem, dlItem, regenItem);

    moreBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      menu.classList.toggle("open");
    });

    document.addEventListener("click", (e) => {
      if (!menu.contains(e.target) && e.target !== moreBtn) {
        menu.classList.remove("open");
      }
    });

    bar.append(copyBtn, shareBtn, upBtn, downBtn, moreBtn, menu);
    aiBox.appendChild(bar);
  }

  function startObserver() {
    const aiBox = document.getElementById("ai-box") || document.querySelector(".ai-box");
    if (!aiBox) return;
    attachBar(aiBox);
    const observer = new MutationObserver(() => {
      attachBar(aiBox);
    });
    observer.observe(aiBox, { childList: true, subtree: true, characterData: true });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", startObserver);
  } else {
    startObserver();
  }
})();

(function initAskAnythingDock() {
  function getAnswerText(aiBox) {
    const clone = aiBox.cloneNode(true);
    clone.querySelectorAll(".qf-ai-actions, .qf-ai-img-strip, .qf-ai-more-menu, .qf-ask-dock").forEach((el) => el.remove());
    return (clone.innerText || clone.textContent || "").trim();
  }

  function submitQuery(q) {
    const query = String(q || "").trim();
    if (!query) return;
    const mainInput = document.querySelector("#search-input, #q, input[name='q'], .search-bar input");
    const mainForm = document.querySelector("#search-form, form.search-bar, form");
    if (mainInput) {
      mainInput.value = query;
      mainInput.dispatchEvent(new Event("input", { bubbles: true }));
    }
    if (mainForm) {
      mainForm.requestSubmit ? mainForm.requestSubmit() : mainForm.submit();
    }
  }

  function attachDock(aiBox) {
    const text = getAnswerText(aiBox);
    if (!text || text.length < 12 || /^thinking|^loading|^searching/i.test(text)) return;
    if (aiBox.querySelector(".qf-ask-dock")) return;

    const dock = document.createElement("form");
    dock.className = "qf-ask-dock";
    dock.setAttribute("aria-label", "Ask follow-up question");

    const input = document.createElement("input");
    input.type = "text";
    input.placeholder = "Ask anything...";
    input.autocomplete = "off";

    const sendBtn = document.createElement("button");
    sendBtn.type = "submit";
    sendBtn.className = "qf-ask-dock-btn";
    sendBtn.title = "Send";
    sendBtn.setAttribute("aria-label", "Send question");
    sendBtn.textContent = "↑";
    sendBtn.style.fontSize = "18px";
    sendBtn.style.fontWeight = "700";

    const waveBtn = document.createElement("button");
    waveBtn.type = "button";
    waveBtn.className = "qf-ask-dock-btn qf-wave-btn";
    waveBtn.title = "Talk & listen mode";
    waveBtn.setAttribute("aria-label", "Voice waveform mode");

    const bars = document.createElement("span");
    bars.className = "qf-wave-bars";
    for (let i = 0; i < 4; i++) bars.appendChild(document.createElement("i"));
    waveBtn.appendChild(bars);

    dock.append(input, sendBtn, waveBtn);
    aiBox.appendChild(dock);

    dock.addEventListener("submit", (e) => {
      e.preventDefault();
      submitQuery(input.value);
      input.value = "";
    });

    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    let rec = null;
    let active = false;

    function stopListening() {
      active = false;
      waveBtn.classList.remove("listening");
      input.placeholder = "Ask anything...";
      if (rec) {
        try { rec.stop(); } catch {}
      }
    }

    waveBtn.addEventListener("click", () => {
      if (!SpeechRec) {
        input.placeholder = "Voice mode works in Chrome / Edge";
        setTimeout(() => { input.placeholder = "Ask anything..."; }, 2600);
        return;
      }

      if (active) {
        stopListening();
        if ("speechSynthesis" in window) window.speechSynthesis.cancel();
        return;
      }

      rec = new SpeechRec();
      rec.lang = document.documentElement.lang || "en-IN";
      rec.interimResults = true;
      rec.continuous = false;

      active = true;
      waveBtn.classList.add("listening");
      input.placeholder = "Listening...";

      let finalText = "";
      rec.onresult = (event) => {
        let interim = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const piece = event.results[i][0].transcript;
          if (event.results[i].isFinal) finalText += piece;
          else interim += piece;
        }
        input.value = (finalText + interim).trim();
      };

      rec.onerror = () => stopListening();
      rec.onend = () => {
        const spoken = input.value.trim();
        stopListening();
        if (spoken) {
          submitQuery(spoken);
          input.value = "";
        }
      };

      try {
        rec.start();
      } catch {
        stopListening();
      }
    });
  }

  function startObserver() {
    const aiBox = document.getElementById("ai-box") || document.querySelector(".ai-box");
    if (!aiBox) return;
    attachDock(aiBox);
    const observer = new MutationObserver(() => attachDock(aiBox));
    observer.observe(aiBox, { childList: true, subtree: true, characterData: true });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", startObserver);
  } else {
    startObserver();
  }
})();

(function initAiToneLang() {
  const TONE_KEY = "qf-ai-tone";
  const LANG_KEY = "qf-ai-lang";

  const getTone = () => localStorage.getItem(TONE_KEY) || "balanced";
  const getLang = () => localStorage.getItem(LANG_KEY) || "English";

  // Automatically pass tone & lang to every /api/ask request
  if (!window.__qfAskPrefsWrapped) {
    window.__qfAskPrefsWrapped = true;
    const origFetch = window.fetch.bind(window);
    window.fetch = function (input, init) {
      try {
        const urlStr = typeof input === "string" ? input : input?.url || "";
        const u = new URL(urlStr, window.location.origin);
        if (u.origin === window.location.origin && u.pathname === "/api/ask") {
          const method = (init?.method || (input instanceof Request ? input.method : "GET")).toUpperCase();
          if (method === "GET") {
            u.searchParams.set("tone", getTone());
            u.searchParams.set("lang", getLang());
            return origFetch(u.toString(), init);
          }
          if (method === "POST" && typeof init?.body === "string") {
            const parsed = JSON.parse(init.body);
            parsed.tone = getTone();
            parsed.lang = getLang();
            return origFetch(input, { ...init, body: JSON.stringify(parsed) });
          }
        }
      } catch {}
      return origFetch(input, init);
    };
  }

  function makeSelect(options, current, title) {
    const sel = document.createElement("select");
    sel.title = title;
    sel.setAttribute("aria-label", title);
    options.forEach(([val, label]) => {
      const opt = document.createElement("option");
      opt.value = val;
      opt.textContent = label;
      if (val === current) opt.selected = true;
      sel.appendChild(opt);
    });
    return sel;
  }

  function rerunSearch() {
    const form = document.querySelector("#search-form, form.search-bar, form");
    if (form) form.requestSubmit ? form.requestSubmit() : form.submit();
  }

  function attachPrefs(aiBox) {
    if (aiBox.querySelector(".qf-ai-prefs")) return;
    const text = (aiBox.innerText || "").trim();
    if (!text || text.length < 12) return;

    const bar = document.createElement("div");
    bar.className = "qf-ai-prefs";

    const toneSel = makeSelect(
      [
        ["balanced", "Tone: Balanced"],
        ["friendly", "Tone: Friendly"],
        ["concise", "Tone: Short"],
      ],
      getTone(),
      "AI answer tone"
    );

    const langSel = makeSelect(
      [
        ["English", "Lang: English"],
        ["Hindi", "Lang: Hindi"],
        ["Hinglish", "Lang: Hinglish"],
        ["Bengali", "Lang: Bengali"],
        ["Tamil", "Lang: Tamil"],
        ["Spanish", "Lang: Spanish"],
      ],
      getLang(),
      "AI answer language"
    );

    toneSel.addEventListener("change", () => {
      localStorage.setItem(TONE_KEY, toneSel.value);
      rerunSearch();
    });

    langSel.addEventListener("change", () => {
      localStorage.setItem(LANG_KEY, langSel.value);
      rerunSearch();
    });

    bar.append(toneSel, langSel);
    aiBox.prepend(bar);
  }

  function startObserver() {
    const aiBox = document.getElementById("ai-box") || document.querySelector(".ai-box");
    if (!aiBox) return;
    attachPrefs(aiBox);
    new MutationObserver(() => attachPrefs(aiBox)).observe(aiBox, { childList: true, subtree: true });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", startObserver);
  } else {
    startObserver();
  }
})();

(function initAiSpeakButton() {
  const VOICE_KEY = "qf-ai-voice";
  const LANG_TO_BCP47 = {
    English: "en-IN",
    Hindi: "hi-IN",
    Hinglish: "en-IN",
    Bengali: "bn-IN",
    Tamil: "ta-IN",
    Spanish: "es-ES",
  };

  function getAnswerText(aiBox) {
    const clone = aiBox.cloneNode(true);
    clone
      .querySelectorAll(".qf-ai-prefs, .qf-ai-actions, .qf-ai-img-strip, .qf-ai-more-menu, .qf-ask-dock")
      .forEach((el) => el.remove());
    return (clone.innerText || clone.textContent || "").trim();
  }

  function populateVoices(sel) {
    if (!("speechSynthesis" in window)) return;
    const voices = window.speechSynthesis.getVoices() || [];
    if (!voices.length) return;

    const saved = localStorage.getItem(VOICE_KEY) || "";
    const savedLang = localStorage.getItem("qf-ai-lang") || "English";
    const langPrefix = (LANG_TO_BCP47[savedLang] || "en-IN").split("-")[0].toLowerCase();

    // Show matching language voices first, then the rest
    const sorted = [...voices].sort((a, b) => {
      const aMatch = a.lang.toLowerCase().startsWith(langPrefix) ? 0 : 1;
      const bMatch = b.lang.toLowerCase().startsWith(langPrefix) ? 0 : 1;
      return aMatch - bMatch || a.name.localeCompare(b.name);
    });

    sel.innerHTML = "";
    const autoOpt = document.createElement("option");
    autoOpt.value = "";
    autoOpt.textContent = "Voice: Auto";
    sel.appendChild(autoOpt);

    sorted.slice(0, 25).forEach((v) => {
      const opt = document.createElement("option");
      opt.value = v.name;
      opt.textContent = `${v.name.replace(/Microsoft |Google /g, "")} (${v.lang})`;
      if (v.name === saved) opt.selected = true;
      sel.appendChild(opt);
    });
  }

  function attachSpeak(aiBox) {
    const prefs = aiBox.querySelector(".qf-ai-prefs");
    if (!prefs || prefs.querySelector(".qf-tts-btn")) return;

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "qf-tts-btn";
    btn.title = "Listen to this answer";
    btn.setAttribute("aria-label", "Speak answer aloud");
    btn.textContent = "🔊 Listen";

    const voiceSel = document.createElement("select");
    voiceSel.title = "Choose reading voice";
    voiceSel.setAttribute("aria-label", "Choose reading voice");
    voiceSel.style.maxWidth = "165px";
    populateVoices(voiceSel);

    voiceSel.addEventListener("change", () => {
      localStorage.setItem(VOICE_KEY, voiceSel.value);
    });

    if ("speechSynthesis" in window) {
      window.speechSynthesis.addEventListener("voiceschanged", () => populateVoices(voiceSel));
    }

    const resetBtn = () => {
      btn.classList.remove("speaking");
      btn.textContent = "🔊 Listen";
    };

    btn.addEventListener("click", () => {
      if (!("speechSynthesis" in window)) {
        btn.textContent = "Not supported";
        setTimeout(resetBtn, 2000);
        return;
      }

      if (btn.classList.contains("speaking") || window.speechSynthesis.speaking) {
        window.speechSynthesis.cancel();
        if (btn.classList.contains("speaking")) {
          resetBtn();
          return;
        }
      }

      const text = getAnswerText(aiBox);
      if (!text) return;

      const savedLang = localStorage.getItem("qf-ai-lang") || "English";
      const targetCode = LANG_TO_BCP47[savedLang] || "en-IN";
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = targetCode;

      const voices = window.speechSynthesis.getVoices() || [];
      const chosenName = localStorage.getItem(VOICE_KEY) || "";
      const chosen = chosenName ? voices.find((v) => v.name === chosenName) : null;
      const exact = voices.find((v) => v.lang.toLowerCase() === targetCode.toLowerCase());
      const prefix = voices.find((v) => v.lang.toLowerCase().startsWith(targetCode.split("-")[0].toLowerCase()));
      if (chosen || exact || prefix) utter.voice = chosen || exact || prefix;

      utter.onend = resetBtn;
      utter.onerror = resetBtn;

      btn.classList.add("speaking");
      btn.textContent = "⏹ Stop";
      window.speechSynthesis.speak(utter);
    });

    prefs.prepend(voiceSel);
    prefs.prepend(btn);
  }

  function startObserver() {
    const aiBox = document.getElementById("ai-box") || document.querySelector(".ai-box");
    if (!aiBox) return;
    attachSpeak(aiBox);
    new MutationObserver(() => attachSpeak(aiBox)).observe(aiBox, { childList: true, subtree: true });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", startObserver);
  } else {
    startObserver();
  }
})();

(function initPinnedSites() {
  const STORAGE_KEY = "qf-pinned-sites";
  const MAX_PINS = 12;

  function loadPins() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
      return Array.isArray(raw) ? raw.filter((p) => p && p.name && p.url).slice(0, MAX_PINS) : [];
    } catch {
      return [];
    }
  }

  function savePins(pins) {
    function savePins(pins) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(pins.slice(0, MAX_PINS)));
    } catch {}
    if (window.qfSyncPinsToCloud) window.qfSyncPinsToCloud(pins);
  }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(pins.slice(0, MAX_PINS)));
    } catch {}
  }

  function safeUrl(input) {
    const raw = String(input || "").trim();
    if (!raw) return null;
    try {
      const u = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
      if (u.protocol !== "https:" && u.protocol !== "http:") return null;
      return u;
    } catch {
      return null;
    }
  }

  function setup() {
    if (document.querySelector(".qf-pins-row")) return;
    const anchor =
      document.querySelector(".chip-row") ||
      document.querySelector("#search-form") ||
      document.querySelector(".search-bar");
    if (!anchor || !anchor.parentNode) return;

    const row = document.createElement("div");
    row.className = "qf-pins-row";
    row.setAttribute("aria-label", "Pinned favorite websites");
    anchor.parentNode.insertBefore(row, anchor.nextSibling);

    // Build modal once
    const bg = document.createElement("div");
    bg.className = "qf-pin-modal-bg";
    const modal = document.createElement("form");
    modal.className = "qf-pin-modal";

    const title = document.createElement("strong");
    title.textContent = "Pin a Website";

    const nameIn = document.createElement("input");
    nameIn.type = "text";
    nameIn.placeholder = "Name (e.g. GitHub)";
    nameIn.maxLength = 24;
    nameIn.required = true;

    const urlIn = document.createElement("input");
    urlIn.type = "text";
    urlIn.placeholder = "URL (e.g. https://github.com)";
    urlIn.required = true;

    const err = document.createElement("small");
    err.style.color = "#f87171";

    const actions = document.createElement("div");
    actions.className = "qf-pin-modal-actions";

    const cancelBtn = document.createElement("button");
    cancelBtn.type = "button";
    cancelBtn.textContent = "Cancel";
    cancelBtn.style.padding = "7px 12px";

    const saveBtn = document.createElement("button");
    saveBtn.type = "submit";
    saveBtn.textContent = "Pin";
    saveBtn.style.padding = "7px 14px";

    actions.append(cancelBtn, saveBtn);
    modal.append(title, nameIn, urlIn, err, actions);
    bg.appendChild(modal);
    document.body.appendChild(bg);

    function closeModal() {
      bg.classList.remove("open");
      err.textContent = "";
      modal.reset();
    }

    cancelBtn.addEventListener("click", closeModal);
    bg.addEventListener("click", (e) => {
      if (e.target === bg) closeModal();
    });

    function render() {
      row.innerHTML = "";
      const pins = loadPins();

      pins.forEach((pin, idx) => {
        const parsed = safeUrl(pin.url);
        if (!parsed) return;

        const a = document.createElement("a");
        a.className = "qf-pin-item";
        a.href = parsed.toString();
        a.target = "_blank";
        a.rel = "noopener noreferrer";

        const circle = document.createElement("div");
        circle.className = "qf-pin-circle";

        const img = document.createElement("img");
        img.alt = "";
        img.src = `https://www.google.com/s2/favicons?sz=64&domain=${encodeURIComponent(parsed.hostname)}`;
        img.addEventListener("error", () => {
          if (!img.dataset.triedDdg) {
            img.dataset.triedDdg = "1";
            img.src = `https://icons.duckduckgo.com/ip3/${encodeURIComponent(parsed.hostname)}.ico`;
          } else {
            circle.textContent = pin.name.charAt(0).toUpperCase();
          }
        });
        circle.appendChild(img);

        const span = document.createElement("span");
        span.textContent = pin.name;

        const rm = document.createElement("button");
        rm.type = "button";
        rm.className = "qf-pin-remove";
        rm.title = `Unpin ${pin.name}`;
        rm.setAttribute("aria-label", `Unpin ${pin.name}`);
        rm.textContent = "×";
        rm.addEventListener("click", (e) => {
          e.preventDefault();
          e.stopPropagation();
          const next = loadPins().filter((_, i) => i !== idx);
          savePins(next);
          render();
        });

        a.append(circle, span, rm);
        row.appendChild(a);
      });

      if (pins.length < MAX_PINS) {
        const addBtn = document.createElement("button");
        addBtn.type = "button";
        addBtn.className = "qf-pin-add-btn";
        addBtn.textContent = "Pin site";
        addBtn.addEventListener("click", () => {
          bg.classList.add("open");
          nameIn.focus();
        });
        row.appendChild(addBtn);
      }
    }

    modal.addEventListener("submit", (e) => {
      e.preventDefault();
      const name = nameIn.value.trim();
      const parsed = safeUrl(urlIn.value);
      if (!name || !parsed) {
        err.textContent = "Enter a name and a valid https:// URL.";
        return;
      }
      const pins = loadPins();
      if (pins.length >= MAX_PINS) {
        err.textContent = `Maximum ${MAX_PINS} pinned sites reached.`;
        return;
      }
      pins.push({ name, url: parsed.toString() });
      savePins(pins);
      closeModal();
      render();
    });
window.qfRenderPins = render;
    render();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", setup);
  } else {
    setup();
  }
})();

(function initMultiTabs() {
  const KEY = "qf-workspace-tabs";
  const ACTIVE_KEY = "qf-workspace-active-tab";
  const MAX_TABS = 8;

  // In-memory snapshots of each tab's rendered AI answer & results
  const snapshots = new Map();

  function loadTabs() {
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) || "[]");
      if (Array.isArray(raw) && raw.length > 0) return raw.slice(0, MAX_TABS);
    } catch {}
    return [{ id: "t1", title: "New tab", query: "" }];
  }

  function saveTabs(tabs, activeId) {
    try {
      localStorage.setItem(KEY, JSON.stringify(tabs.slice(0, MAX_TABS)));
      localStorage.setItem(ACTIVE_KEY, activeId);
    } catch {}
  }

  function getSearchInput() {
    return document.querySelector("#search-input, #q, input[name='q'], .search-bar input");
  }

  function getSearchForm() {
    return document.querySelector("#search-form, form.search-bar, form");
  }

  function getAiBox() {
    return document.getElementById("ai-box") || document.querySelector(".ai-box");
  }

  function getResultsBox() {
    return document.getElementById("results") || document.querySelector(".results");
  }

  function saveCurrentSnapshot(tabId) {
    const aiBox = getAiBox();
    const resBox = getResultsBox();
    snapshots.set(tabId, {
      aiHtml: aiBox ? aiBox.innerHTML : "",
      aiHidden: aiBox ? aiBox.classList.contains("hidden") : true,
      aiDisplay: aiBox ? aiBox.style.display : "",
      resHtml: resBox ? resBox.innerHTML : "",
      resDisplay: resBox ? resBox.style.display : "",
    });
  }

  function applySnapshotOrClear(tab) {
    const aiBox = getAiBox();
    const resBox = getResultsBox();
    const snap = snapshots.get(tab.id);

    if (snap) {
      if (aiBox) {
        aiBox.innerHTML = snap.aiHtml;
        aiBox.classList.toggle("hidden", snap.aiHidden);
        aiBox.style.display = snap.aiDisplay;
      }
      if (resBox) {
        resBox.innerHTML = snap.resHtml;
        resBox.style.display = snap.resDisplay;
      }
      return true;
    }

    // Truly blank new tab
    if (aiBox) {
      aiBox.innerHTML = "";
      aiBox.classList.add("hidden");
      aiBox.style.display = "none";
    }
    if (resBox) {
      resBox.innerHTML = "";
    }
    return false;
  }

  function setup() {
    if (document.querySelector(".qf-tabs-bar")) return;
    const anchor = document.querySelector(".search-bar, #search-form");
    if (!anchor || !anchor.parentNode) return;

    let tabs = loadTabs();
    let activeId = localStorage.getItem(ACTIVE_KEY) || tabs[0].id;
    if (!tabs.some((t) => t.id === activeId)) activeId = tabs[0].id;

    const bar = document.createElement("div");
    bar.className = "qf-tabs-bar";
    bar.setAttribute("role", "tablist");
    bar.setAttribute("aria-label", "QuickFind search tabs");
    anchor.parentNode.insertBefore(bar, anchor);

    function syncActiveQuery(q) {
      const query = String(q || "").trim();
      const tab = tabs.find((t) => t.id === activeId);
      if (!tab) return;
      tab.query = query;
      tab.title = query ? query.slice(0, 22) : "New tab";
      saveTabs(tabs, activeId);
      render();
    }

    function activateTab(id, isClosing = false) {
      if (!isClosing && activeId && activeId !== id) {
        saveCurrentSnapshot(activeId);
      }

      activeId = id;
      saveTabs(tabs, activeId);

      const tab = tabs.find((t) => t.id === id);
      const input = getSearchInput();
      const form = getSearchForm();

      if (input && tab) {
        input.value = tab.query || "";
      }

      const restored = tab ? applySnapshotOrClear(tab) : false;
      if (!restored && tab && tab.query && form) {
        form.requestSubmit ? form.requestSubmit() : form.submit();
      }
      render();
    }

    function render() {
      bar.innerHTML = "";
      tabs.forEach((tab) => {
        const pill = document.createElement("div");
        pill.className = "qf-tab-pill" + (tab.id === activeId ? " active" : "");
        pill.setAttribute("role", "tab");
        pill.setAttribute("aria-selected", tab.id === activeId ? "true" : "false");

        const title = document.createElement("span");
        title.className = "qf-tab-title";
        title.textContent = tab.title || "New tab";
        pill.appendChild(title);

        if (tabs.length > 1) {
          const closeBtn = document.createElement("button");
          closeBtn.type = "button";
          closeBtn.className = "qf-tab-close";
          closeBtn.title = "Close tab";
          closeBtn.setAttribute("aria-label", "Close tab");
          closeBtn.textContent = "×";
          closeBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            const idx = tabs.findIndex((t) => t.id === tab.id);
            tabs = tabs.filter((t) => t.id !== tab.id);
            snapshots.delete(tab.id);
            if (activeId === tab.id) {
              const next = tabs[Math.max(0, idx - 1)] || tabs[0];
              activateTab(next.id, true);
              return;
            }
            saveTabs(tabs, activeId);
            render();
          });
          pill.appendChild(closeBtn);
        }

        pill.addEventListener("click", () => {
          if (tab.id !== activeId) activateTab(tab.id, false);
        });
        bar.appendChild(pill);
      });

      if (tabs.length < MAX_TABS) {
        const addBtn = document.createElement("button");
        addBtn.type = "button";
        addBtn.className = "qf-tab-add";
        addBtn.title = "New tab";
        addBtn.setAttribute("aria-label", "Open new tab");
        addBtn.textContent = "+";
        addBtn.addEventListener("click", () => {
          saveCurrentSnapshot(activeId);
          const id = "t" + Date.now();
          tabs.push({ id, title: "New tab", query: "" });
          activateTab(id, true);
          const input = getSearchInput();
          if (input) input.focus();
        });
        bar.appendChild(addBtn);
      }
    }

    const form = getSearchForm();
    if (form) {
      form.addEventListener("submit", () => {
        const input = getSearchInput();
        const aiBox = getAiBox();
        if (aiBox) {
          aiBox.classList.remove("hidden");
          aiBox.style.display = "";
        }
        if (input) syncActiveQuery(input.value);
      });
    }

    render();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", setup);
  } else {
    setup();
  }
})();

(function initIncognitoMode() {
  let incognito = false;

  // Block writing search history or workspace tabs to localStorage while in Incognito
  if (!window.__qfIncogStorageWrapped) {
    window.__qfIncogStorageWrapped = true;
    const origSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (
        incognito &&
        this === window.localStorage &&
        /history|recent|workspace-tab|last-ai-feedback/i.test(String(key))
      ) {
        return;
      }
      return origSetItem.call(this, key, value);
    };
  }

  function setup() {
    const bar = document.querySelector(".qf-tabs-bar");
    if (!bar || bar.querySelector(".qf-incog-btn")) return;

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "qf-incog-btn";
    btn.title = "Toggle Incognito mode";
    btn.setAttribute("aria-pressed", "false");
    btn.textContent = "🕶 Incognito";
    bar.appendChild(btn);

    const banner = document.createElement("div");
    banner.className = "qf-incog-banner";
    banner.hidden = true;
    banner.textContent =
      "🕶 You're in Incognito — QuickFind won't save your search history or tabs on this device.";
    bar.parentNode.insertBefore(banner, bar.nextSibling);

    function toggle(forceState) {
      incognito = typeof forceState === "boolean" ? forceState : !incognito;
      document.body.classList.toggle("qf-incognito", incognito);
      btn.classList.toggle("active", incognito);
      btn.setAttribute("aria-pressed", incognito ? "true" : "false");
      btn.textContent = incognito ? "🕶 Exit Incognito" : "🕶 Incognito";
      banner.hidden = !incognito;

      // Clear on-screen AI/results when entering or exiting Incognito (like closing a private window)
      const aiBox = document.getElementById("ai-box") || document.querySelector(".ai-box");
      const resBox = document.getElementById("results") || document.querySelector(".results");
      const input = document.querySelector("#search-input, #q, input[name='q'], .search-bar input");
      if (input) input.value = "";
      if (aiBox) {
        aiBox.innerHTML = "";
        aiBox.classList.add("hidden");
        aiBox.style.display = "none";
      }
      if (resBox) resBox.innerHTML = "";
    }

    btn.addEventListener("click", () => toggle());
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", setup);
  } else {
    setup();
  }
})();

(function initCustomWallpaper() {
  const WALL_KEY = "qf-custom-wallpaper";

  function applyWallpaper(src) {
    if (!src) {
      document.documentElement.style.removeProperty("--qf-wallpaper-url");
      document.body.classList.remove("qf-has-wallpaper");
      return;
    }
    const safeSrc = String(src).replace(/["'()\\]/g, "");
    document.documentElement.style.setProperty("--qf-wallpaper-url", `url("${safeSrc}")`);
    document.body.classList.add("qf-has-wallpaper");
  }

  function validHttpsUrl(raw) {
    try {
      const u = new URL(String(raw || "").trim());
      return u.protocol === "https:" ? u.toString() : null;
    } catch {
      return null;
    }
  }

  function compressImage(file, maxW = 1600, quality = 0.78) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("Could not read file."));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error("Invalid image file."));
        img.onload = () => {
          const scale = img.width > maxW ? maxW / img.width : 1;
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL("image/jpeg", quality));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function setup() {
    // Re-apply saved wallpaper immediately
    try {
      const saved = localStorage.getItem(WALL_KEY);
      if (saved) applyWallpaper(saved);
    } catch {}

    const bar = document.querySelector(".qf-tabs-bar");
    if (!bar || bar.querySelector(".qf-wall-btn")) return;

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "qf-wall-btn";
    btn.title = "Custom wallpaper";
    btn.textContent = "🖼 Wallpaper";
    bar.appendChild(btn);

    const bg = document.createElement("div");
    bg.className = "qf-wall-modal-bg";
    const modal = document.createElement("div");
    modal.className = "qf-wall-modal";

    const heading = document.createElement("strong");
    heading.textContent = "Custom Wallpaper";

    const fileLabel = document.createElement("label");
    fileLabel.textContent = "Choose from device gallery:";
    fileLabel.style.fontSize = "13px";

    const fileInput = document.createElement("input");
    fileInput.type = "file";
    fileInput.accept = "image/*";

    const urlLabel = document.createElement("label");
    urlLabel.textContent = "Or paste an https:// image URL:";
    urlLabel.style.fontSize = "13px";

    const urlInput = document.createElement("input");
    urlInput.type = "text";
    urlInput.placeholder = "https://example.com/wallpaper.jpg";

    const msg = document.createElement("small");
    msg.style.color = "#f87171";

    const actions = document.createElement("div");
    actions.className = "qf-wall-actions";

    const resetBtn = document.createElement("button");
    resetBtn.type = "button";
    resetBtn.textContent = "Reset";

    const rightWrap = document.createElement("div");
    rightWrap.style.display = "flex";
    rightWrap.style.gap = "8px";

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.textContent = "Close";

    const applyUrlBtn = document.createElement("button");
    applyUrlBtn.type = "button";
    applyUrlBtn.textContent = "Apply URL";
    applyUrlBtn.style.background = "#6366f1";
    applyUrlBtn.style.color = "#fff";
    applyUrlBtn.style.border = "none";

    rightWrap.append(closeBtn, applyUrlBtn);
    actions.append(resetBtn, rightWrap);
    modal.append(heading, fileLabel, fileInput, urlLabel, urlInput, msg, actions);
    bg.appendChild(modal);
    document.body.appendChild(bg);

    const closeModal = () => {
      bg.classList.remove("open");
      msg.textContent = "";
    };

    btn.addEventListener("click", () => bg.classList.add("open"));
    closeBtn.addEventListener("click", closeModal);
    bg.addEventListener("click", (e) => {
      if (e.target === bg) closeModal();
    });

    fileInput.addEventListener("change", async () => {
      const file = fileInput.files?.[0];
      if (!file) return;
      msg.textContent = "";
      try {
        const dataUrl = await compressImage(file);
        try {
          localStorage.setItem(WALL_KEY, dataUrl);
        } catch {
          msg.textContent = "Image is too large to save — try a smaller photo.";
          return;
        }
        applyWallpaper(dataUrl);
        closeModal();
      } catch (err) {
        msg.textContent = err.message || "Could not load image.";
      }
    });

    applyUrlBtn.addEventListener("click", () => {
      const safe = validHttpsUrl(urlInput.value);
      if (!safe) {
        msg.textContent = "Please enter a valid https:// image URL.";
        return;
      }
      try {
        localStorage.setItem(WALL_KEY, safe);
      } catch {}
      applyWallpaper(safe);
      closeModal();
    });

    resetBtn.addEventListener("click", () => {
      try {
        localStorage.removeItem(WALL_KEY);
      } catch {}
      applyWallpaper("");
      urlInput.value = "";
      fileInput.value = "";
      closeModal();
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", setup);
  } else {
    setup();
  }
})();

(function initSplashScreen() {
  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  try {
    if (sessionStorage.getItem("qf-splash-seen") === "1") return;
    sessionStorage.setItem("qf-splash-seen", "1");
  } catch {}

  const splash = document.createElement("div");
  splash.className = "qf-splash";
  splash.setAttribute("aria-hidden", "true");

  const logo = document.createElement("div");
  logo.className = "qf-splash-logo";
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", "36");
  svg.setAttribute("height", "36");
  const circle = document.createElementNS("http://www.w3.org/2000/svg", "circle");
  circle.setAttribute("cx", "11");
  circle.setAttribute("cy", "11");
  circle.setAttribute("r", "6");
  circle.setAttribute("fill", "none");
  circle.setAttribute("stroke", "#ffffff");
  circle.setAttribute("stroke-width", "2.4");
  const spark = document.createElementNS("http://www.w3.org/2000/svg", "path");
  spark.setAttribute("d", "M16.2 16.2L20 20");
  spark.setAttribute("stroke", "#ffffff");
  spark.setAttribute("stroke-width", "2.4");
  spark.setAttribute("stroke-linecap", "round");
  svg.append(circle, spark);
  logo.appendChild(svg);

  const title = document.createElement("div");
  title.className = "qf-splash-title";
  title.textContent = "QuickFind";

  splash.append(logo, title);
  document.body.appendChild(splash);

  setTimeout(() => {
    splash.classList.add("hide");
    setTimeout(() => splash.remove(), 450);
  }, 950);
})();

(function initReminders() {
  const REM_KEY = "qf-reminders";

  function loadRems() {
    try {
      const raw = JSON.parse(localStorage.getItem(REM_KEY) || "[]");
      return Array.isArray(raw) ? raw : [];
    } catch {
      return [];
    }
  }

  function saveRems(list) {
    try {
      localStorage.setItem(REM_KEY, JSON.stringify(list));
    } catch {}
  }

  function showToast(text) {
    const toast = document.createElement("div");
    toast.className = "qf-rem-toast";
    toast.textContent = `⏰ Reminder: ${text}`;
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 7000);

    if ("Notification" in window && Notification.permission === "granted") {
      try {
        new Notification("QuickFind Reminder", { body: text });
      } catch {}
    }
  }

  function checkDue() {
    const now = Date.now();
    const list = loadRems();
    let changed = false;
    list.forEach((r) => {
      if (!r.fired && r.timeMs <= now) {
        r.fired = true;
        changed = true;
        showToast(r.text);
      }
    });
    if (changed) saveRems(list);
  }

  function setup() {
    const bar = document.querySelector(".qf-tabs-bar");
    if (!bar || bar.querySelector(".qf-rem-btn")) return;

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "qf-rem-btn";
    btn.title = "Reminders";
    btn.textContent = "⏰ Reminders";
    bar.appendChild(btn);

    const bg = document.createElement("div");
    bg.className = "qf-rem-modal-bg";
    const modal = document.createElement("div");
    modal.className = "qf-rem-modal";

    const heading = document.createElement("strong");
    heading.textContent = "QuickFind Reminders";

    const form = document.createElement("form");
    form.style.display = "flex";
    form.style.flexDirection = "column";
    form.style.gap = "8px";

    const textIn = document.createElement("input");
    textIn.type = "text";
    textIn.placeholder = "What should I remind you?";
    textIn.maxLength = 120;
    textIn.required = true;

    const timeIn = document.createElement("input");
    timeIn.type = "datetime-local";
    timeIn.required = true;

    const addBtn = document.createElement("button");
    addBtn.type = "submit";
    addBtn.textContent = "Add Reminder";
    addBtn.style.padding = "8px 12px";
    addBtn.style.borderRadius = "8px";
    addBtn.style.background = "#6366f1";
    addBtn.style.color = "#fff";
    addBtn.style.border = "none";
    addBtn.style.cursor = "pointer";

    form.append(textIn, timeIn, addBtn);

    const listEl = document.createElement("div");
    listEl.className = "qf-rem-list";

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.textContent = "Close";
    closeBtn.style.alignSelf = "flex-end";
    closeBtn.style.padding = "6px 12px";
    closeBtn.style.borderRadius = "8px";
    closeBtn.style.cursor = "pointer";

    modal.append(heading, form, listEl, closeBtn);
    bg.appendChild(modal);
    document.body.appendChild(bg);

    function render() {
      listEl.innerHTML = "";
      const list = loadRems().sort((a, b) => a.timeMs - b.timeMs);
      if (!list.length) {
        const empty = document.createElement("small");
        empty.style.opacity = "0.75";
        empty.textContent = "No reminders yet.";
        listEl.appendChild(empty);
        return;
      }

      list.forEach((r) => {
        const row = document.createElement("div");
        row.className = "qf-rem-item";

        const info = document.createElement("div");
        const name = document.createElement("div");
        name.textContent = (r.fired ? "✓ " : "") + r.text;
        const when = document.createElement("small");
        when.style.opacity = "0.7";
        when.textContent = new Date(r.timeMs).toLocaleString();
        info.append(name, when);

        const rm = document.createElement("button");
        rm.type = "button";
        rm.textContent = "×";
        rm.style.background = "transparent";
        rm.style.border = "none";
        rm.style.color = "inherit";
        rm.style.fontSize = "16px";
        rm.style.cursor = "pointer";
        rm.addEventListener("click", () => {
          saveRems(loadRems().filter((x) => x.id !== r.id));
          render();
        });

        row.append(info, rm);
        listEl.appendChild(row);
      });
    }

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const text = textIn.value.trim();
      const timeMs = Date.parse(timeIn.value);
      if (!text || Number.isNaN(timeMs)) return;

      if ("Notification" in window && Notification.permission === "default") {
        Notification.requestPermission().catch(() => {});
      }

      const list = loadRems();
      list.push({ id: "r" + Date.now(), text, timeMs, fired: false });
      saveRems(list);
      form.reset();
      render();
    });

    btn.addEventListener("click", () => {
      render();
      bg.classList.add("open");
    });
    closeBtn.addEventListener("click", () => bg.classList.remove("open"));
    bg.addEventListener("click", (e) => {
      if (e.target === bg) bg.classList.remove("open");
    });

    checkDue();
    setInterval(checkDue, 15000);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", setup);
  } else {
    setup();
  }
})();

(function initOfflineSparkCatcher() {
  const BEST_KEY = "qf-spark-best";
  let overlay = null;
  let rafId = null;
  let playing = false;

  function buildOverlay() {
    if (overlay) return overlay;
    overlay = document.createElement("div");
    overlay.className = "qf-offline-overlay";

    const title = document.createElement("h2");
    title.textContent = "You're Offline";
    title.style.margin = "0";

    const sub = document.createElement("p");
    sub.textContent = "Slide anywhere on screen (or use ← → keys) to catch sparks!";
    sub.style.margin = "0";
    sub.style.fontSize = "13.5px";
    sub.style.opacity = "0.82";

    const hud = document.createElement("div");
    hud.className = "qf-offline-hud";
    const scoreEl = document.createElement("span");
    const bestEl = document.createElement("span");
    hud.append(scoreEl, bestEl);

    const canvas = document.createElement("canvas");
    canvas.className = "qf-offline-canvas";
    canvas.width = 360;
    canvas.height = 240;
    const ctx = canvas.getContext("2d");

    const btnRow = document.createElement("div");
    btnRow.style.display = "flex";
    btnRow.style.gap = "10px";

    const startBtn = document.createElement("button");
    startBtn.type = "button";
    startBtn.textContent = "Start Game";
    startBtn.style.padding = "9px 18px";
    startBtn.style.borderRadius = "999px";
    startBtn.style.background = "#22d3ee";
    startBtn.style.color = "#0f172a";
    startBtn.style.fontWeight = "700";
    startBtn.style.border = "none";
    startBtn.style.cursor = "pointer";

    const retryBtn = document.createElement("button");
    retryBtn.type = "button";
    retryBtn.textContent = "Try Reconnect";
    retryBtn.style.padding = "9px 16px";
    retryBtn.style.borderRadius = "999px";
    retryBtn.style.background = "#6366f1";
    retryBtn.style.color = "#ffffff";
    retryBtn.style.border = "none";
    retryBtn.style.cursor = "pointer";
    retryBtn.addEventListener("click", () => {
      if (navigator.onLine) closeOffline();
      else window.location.reload();
    });

    btnRow.append(startBtn, retryBtn);
    overlay.append(title, sub, hud, canvas, btnRow);
    document.body.appendChild(overlay);

    let paddleX = 180;
    let score = 0;
    let best = Number(localStorage.getItem(BEST_KEY) || 0);
    let sparks = [];
    let spawnTimer = 0;

    function updateHud() {
      scoreEl.textContent = `Score: ${score}`;
      bestEl.textContent = `Best: ${best}`;
    }

    function drawIdle() {
      ctx.clearRect(0, 0, 360, 240);
      ctx.fillStyle = "#a78bfa";
      ctx.beginPath();
      ctx.roundRect(paddleX - 28, 212, 56, 10, 5);
      ctx.fill();
      ctx.fillStyle = "rgba(248, 250, 252, 0.78)";
      ctx.font = "600 15px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("Tap Start Game to play!", 180, 120);
    }

    function moveToClientX(clientX) {
      const rect = canvas.getBoundingClientRect();
      const rel = (clientX - rect.left) / rect.width;
      paddleX = Math.max(30, Math.min(330, rel * 360));
      if (!playing) drawIdle();
    }

    // Works anywhere on the overlay screen (even outside the canvas box)
    overlay.addEventListener("pointermove", (e) => {
      if (overlay.classList.contains("open")) moveToClientX(e.clientX);
    });
    overlay.addEventListener("pointerdown", (e) => {
      if (overlay.classList.contains("open") && e.target.tagName !== "BUTTON") {
        moveToClientX(e.clientX);
      }
    });
    window.addEventListener("keydown", (e) => {
      if (!overlay.classList.contains("open")) return;
      if (e.key === "ArrowLeft") paddleX = Math.max(30, paddleX - 22);
      if (e.key === "ArrowRight") paddleX = Math.min(330, paddleX + 22);
      if (!playing) drawIdle();
    });

    function loop() {
      if (!overlay.classList.contains("open") || !playing) return;
      ctx.clearRect(0, 0, 360, 240);

      spawnTimer++;
      if (spawnTimer > 38) {
        spawnTimer = 0;
        sparks.push({
          x: 20 + Math.random() * 320,
          y: -10,
          vy: 2.1 + Math.random() * 1.4,
          r: 7,
        });
      }

      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.y += s.vy;

        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fillStyle = "#22d3ee";
        ctx.fill();

        if (s.y >= 204 && s.y <= 226 && Math.abs(s.x - paddleX) < 34) {
          score++;
          if (score > best) {
            best = score;
            try { localStorage.setItem(BEST_KEY, String(best)); } catch {}
          }
          updateHud();
          sparks.splice(i, 1);
        } else if (s.y > 250) {
          sparks.splice(i, 1);
        }
      }

      ctx.fillStyle = "#a78bfa";
      ctx.beginPath();
      ctx.roundRect(paddleX - 28, 212, 56, 10, 5);
      ctx.fill();

      rafId = requestAnimationFrame(loop);
    }

    startBtn.addEventListener("click", () => {
      playing = true;
      score = 0;
      sparks = [];
      spawnTimer = 0;
      updateHud();
      startBtn.textContent = "Restart";
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(loop);
    });

    overlay._prepare = () => {
      playing = false;
      score = 0;
      sparks = [];
      startBtn.textContent = "Start Game";
      updateHud();
      if (rafId) cancelAnimationFrame(rafId);
      drawIdle();
    };

    return overlay;
  }

  function openOffline() {
    const el = buildOverlay();
    el.classList.add("open");
    el._prepare();
  }

  function closeOffline() {
    playing = false;
    if (overlay) overlay.classList.remove("open");
    if (rafId) cancelAnimationFrame(rafId);
  }

  window.addEventListener("offline", openOffline);
  window.addEventListener("online", closeOffline);
  if (!navigator.onLine) {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", openOffline);
    } else {
      openOffline();
    }
  }
})();
(function initUpdateBell() {
  const SEEN_KEY = "qf-seen-update";
  const DISMISSED_KEY = "qf-dismissed-updates";
  const LATEST_VERSION = "2026-12-31.2";
{
      id: "2026-12-31-sync-bell",
      title: "Cloud-Synced Notifications 🔔",
      text: "Cleared updates now stay synced across your laptop and phone via your Google account.",
    },
  const UPDATES = [
    {
      id: "2026-12-31-cleaner-app",
      title: "Cleaner QuickFind Browser View ✨",
      text: "Duplicate web New Tab and Incognito buttons now hide automatically inside the Android app.",
    },
    {
      id: "2026-12-31-pin-sync",
      title: "Cloud-Synced Pinned Sites ☁️",
      text: "Your circular pinned websites now sync across your laptop and phone via your Google account.",
    },
    {
      id: "2026-12-31-google-signin",
      title: "One-Tap Android Google Sign-In 🔐",
      text: "QuickFind Browser now uses Android's native Google account picker with no password prompt.",
    },
    {
      id: "2026-12-31-android-apk",
      title: "QuickFind Browser Android App 📱",
      text: "Dedicated Android APK with live multi-tabs, real Incognito mode, history, bookmarks, downloads, and custom launcher icons.",
    },
    {
      id: "2026-12-30-offline",
      title: "Offline Mode + Spark Catcher 🎮",
      text: "QuickFind now launches offline with a playable mini-game and saved high score.",
    },
    {
      id: "2026-12-30-ai-bar",
      title: "AI Action Bar, Tone & Voices 🔊",
      text: "Copy, Share, Like, switch Tone/Language, and pick a reading voice right inside AI answers.",
    },
    {
      id: "2026-12-30-workspace",
      title: "Tabs, Pins, Incognito & Wallpapers ✨",
      text: "Multi-tab workspace, Chrome-style pinned shortcuts, Incognito mode, and custom wallpapers.",
    },
    {
      id: "2026-12-30-safesearch",
      title: "Always-On SafeSearch Shield 🛡",
      text: "Explicit/NSFW queries and image categories are now filtered automatically.",
    },
  ];

  function getDismissed() {
    try {
      const raw = JSON.parse(localStorage.getItem(DISMISSED_KEY) || "[]");
      return Array.isArray(raw) ? raw : [];
    } catch {
      return [];
    }
  }

  function saveDismissed(ids) {
    function saveDismissed(ids) {
    try {
      localStorage.setItem(DISMISSED_KEY, JSON.stringify(ids));
    } catch {}
    if (window.qfSyncUpdatesToCloud) {
      window.qfSyncUpdatesToCloud(ids, localStorage.getItem(SEEN_KEY) || LATEST_VERSION);
    }
  }
    try {
      localStorage.setItem(DISMISSED_KEY, JSON.stringify(ids));
    } catch {}
  }

  function setup() {
    const bellBtn = document.querySelector(".qf-bell-btn");
    const bellPopup = document.querySelector(".qf-bell-popup");
    if (!bellBtn || !bellPopup) return;

    function renderUpdates() {
      let box = bellPopup.querySelector(".qf-updates-box");
      if (!box) {
        box = document.createElement("div");
        box.className = "qf-updates-box";
        bellPopup.appendChild(box);
      }
      box.innerHTML = "";

      const dismissed = new Set(getDismissed());
      const visible = UPDATES.filter((u) => !dismissed.has(u.id));

      const headerRow = document.createElement("div");
      headerRow.style.display = "flex";
      headerRow.style.alignItems = "center";
      headerRow.style.justifyContent = "space-between";
      headerRow.style.gap = "8px";
      headerRow.style.marginBottom = "6px";

      const heading = document.createElement("small");
      heading.style.opacity = "0.75";
      heading.style.fontWeight = "700";
      heading.textContent = `WHAT'S NEW · ${LATEST_VERSION}`;
      headerRow.appendChild(heading);

      if (visible.length > 0) {
        const clearBtn = document.createElement("button");
        clearBtn.type = "button";
        clearBtn.textContent = "Clear all";
        clearBtn.style.background = "transparent";
        clearBtn.style.border = "none";
        clearBtn.style.color = "inherit";
        clearBtn.style.opacity = "0.75";
        clearBtn.style.fontSize = "12px";
        clearBtn.style.fontWeight = "600";
        clearBtn.style.cursor = "pointer";
        clearBtn.style.padding = "2px 4px";
        clearBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          saveDismissed(UPDATES.map((u) => u.id));
          bellBtn.classList.remove("has-update");
          try {
            localStorage.setItem(SEEN_KEY, LATEST_VERSION);
          } catch {}
          renderUpdates();
        });
        headerRow.appendChild(clearBtn);
      }

      box.appendChild(headerRow);

      if (visible.length === 0) {
        const empty = document.createElement("small");
        empty.style.opacity = "0.7";
        empty.style.display = "block";
        empty.style.padding = "6px 0";
        empty.textContent = "All caught up — no new updates.";
        box.appendChild(empty);
        return;
      }

      visible.forEach((item) => {
        const card = document.createElement("div");
        card.className = "qf-update-item";
        const t = document.createElement("strong");
        t.textContent = item.title;
        const p = document.createElement("span");
        p.textContent = item.text;
        card.append(t, p);
        box.appendChild(card);
      });
    }

    try {
      const dismissed = new Set(getDismissed());
      const hasVisible = UPDATES.some((u) => !dismissed.has(u.id));
      if (hasVisible && localStorage.getItem(SEEN_KEY) !== LATEST_VERSION) {
        bellBtn.classList.add("has-update");
      }
    } catch {}
window.qfRenderUpdates = renderUpdates;
    renderUpdates();

    bellBtn.addEventListener("click", () => {
      bellBtn.classList.remove("has-update");
      try {
        localStorage.setItem(SEEN_KEY, LATEST_VERSION);
      } catch {}
      renderUpdates();
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", setup);
  } else {
    setup();
  }
})();

(function initEmailAuth() {
  function friendlyError(code) {
    if (code === "auth/email-already-in-use") return "An account with this email already exists.";
    if (code === "auth/invalid-credential" || code === "auth/wrong-password") return "Wrong email or password.";
    if (code === "auth/invalid-email") return "Please enter a valid email address.";
    if (code === "auth/weak-password") return "Password must be at least 6 characters.";
    if (code === "auth/too-many-requests") return "Too many attempts. Please wait a minute.";
    return "Could not complete request. Please try again.";
  }

  function setup() {
    const bar = document.querySelector(".qf-tabs-bar");
    if (!bar || bar.querySelector(".qf-email-auth-btn")) return;

    const trigger = document.createElement("button");
    trigger.type = "button";
    trigger.className = "qf-wall-btn qf-email-auth-btn";
    trigger.textContent = "✉ Email Login";
    bar.appendChild(trigger);

    const bg = document.createElement("div");
    bg.className = "qf-wall-modal-bg";
    const modal = document.createElement("form");
    modal.className = "qf-wall-modal";

    let isSignup = false;

    const heading = document.createElement("strong");
    heading.textContent = "Sign in with Email";

    const emailIn = document.createElement("input");
    emailIn.type = "text";
    emailIn.placeholder = "you@example.com";
    emailIn.autocomplete = "email";
    emailIn.required = true;

    const passIn = document.createElement("input");
    passIn.type = "password";
    passIn.placeholder = "Password (min 6 chars)";
    passIn.autocomplete = "current-password";
    passIn.style.width = "100%";
    passIn.style.boxSizing = "border-box";
    passIn.style.padding = "8px 10px";
    passIn.style.borderRadius = "8px";
    passIn.style.border = "1px solid rgba(255,255,255,0.22)";
    passIn.style.background = "#252742";
    passIn.style.color = "#f9fafb";
    passIn.required = true;

    const msg = document.createElement("small");
    msg.style.minHeight = "16px";

    const submitBtn = document.createElement("button");
    submitBtn.type = "submit";
    submitBtn.textContent = "Sign In";
    submitBtn.style.padding = "8px 14px";
    submitBtn.style.borderRadius = "8px";
    submitBtn.style.background = "#6366f1";
    submitBtn.style.color = "#ffffff";
    submitBtn.style.border = "none";
    submitBtn.style.cursor = "pointer";

    const links = document.createElement("div");
    links.style.display = "flex";
    links.style.justifyContent = "space-between";
    links.style.fontSize = "12px";

    const switchBtn = document.createElement("button");
    switchBtn.type = "button";
    switchBtn.textContent = "Create account";
    switchBtn.style.background = "transparent";
    switchBtn.style.border = "none";
    switchBtn.style.color = "#a5b4fc";
    switchBtn.style.cursor = "pointer";

    const forgotBtn = document.createElement("button");
    forgotBtn.type = "button";
    forgotBtn.textContent = "Forgot password?";
    forgotBtn.style.background = "transparent";
    forgotBtn.style.border = "none";
    forgotBtn.style.color = "#a5b4fc";
    forgotBtn.style.cursor = "pointer";

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.textContent = "Close";
    closeBtn.style.alignSelf = "flex-end";
    closeBtn.style.padding = "5px 12px";
    closeBtn.style.borderRadius = "8px";
    closeBtn.style.cursor = "pointer";

    links.append(switchBtn, forgotBtn);
    modal.append(heading, emailIn, passIn, msg, submitBtn, links, closeBtn);
    bg.appendChild(modal);
    document.body.appendChild(bg);

    switchBtn.addEventListener("click", () => {
      isSignup = !isSignup;
      heading.textContent = isSignup ? "Create QuickFind Account" : "Sign in with Email";
      submitBtn.textContent = isSignup ? "Create Account" : "Sign In";
      switchBtn.textContent = isSignup ? "Already have an account?" : "Create account";
      msg.textContent = "";
    });

    forgotBtn.addEventListener("click", async () => {
      const email = emailIn.value.trim();
      if (!email) {
        msg.style.color = "#fbbf24";
        msg.textContent = "Enter your email above first.";
        return;
      }
      try {
        await sendPasswordResetEmail(auth, email);
        msg.style.color = "#34d399";
        msg.textContent = "Password reset link sent to your email!";
      } catch (err) {
        msg.style.color = "#f87171";
        msg.textContent = friendlyError(err.code);
      }
    });

    modal.addEventListener("submit", async (e) => {
      e.preventDefault();
      const email = emailIn.value.trim();
      const pass = passIn.value;
      msg.textContent = "";
      submitBtn.disabled = true;

      try {
        if (isSignup) {
          const cred = await createUserWithEmailAndPassword(auth, email, pass);
          await sendEmailVerification(cred.user);
          msg.style.color = "#34d399";
          msg.textContent = "Account created! Check your inbox to verify your email.";
        } else {
          const cred = await signInWithEmailAndPassword(auth, email, pass);
          if (!cred.user.emailVerified) {
            msg.style.color = "#fbbf24";
            msg.textContent = "Signed in — please verify your email from your inbox.";
          } else {
            bg.classList.remove("open");
            modal.reset();
          }
        }
      } catch (err) {
        msg.style.color = "#f87171";
        msg.textContent = friendlyError(err.code);
      } finally {
        submitBtn.disabled = false;
      }
    });

    trigger.addEventListener("click", () => {
      msg.textContent = "";
      bg.classList.add("open");
      emailIn.focus();
    });
    closeBtn.addEventListener("click", () => bg.classList.remove("open"));
    bg.addEventListener("click", (e) => {
      if (e.target === bg) bg.classList.remove("open");
    });

    // Hide Email Login button when already signed in
    onAuthStateChanged(auth, (user) => {
      trigger.style.display = user ? "none" : "inline-flex";
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", setup);
  } else {
    setup();
  }
})();
(function initHomeResetsActiveTab() {
  document.addEventListener("click", (e) => {
    const homeBtn = e.target.closest('button[aria-label*="Home"], a[aria-label*="Home"], #home-btn, .home-btn');
    if (!homeBtn) return;

    try {
      const tabs = JSON.parse(localStorage.getItem("qf-workspace-tabs") || "[]");
      const activeId = localStorage.getItem("qf-workspace-active-tab");
      const active = tabs.find((t) => t.id === activeId);
      if (active) {
        active.title = "New tab";
        active.query = "";
        localStorage.setItem("qf-workspace-tabs", JSON.stringify(tabs));
      }
    } catch {}

    const activePillTitle = document.querySelector(".qf-tab-pill.active .qf-tab-title");
    if (activePillTitle) activePillTitle.textContent = "New tab";
  });
})();

if (window.QuickFindAndroidAuth && typeof window.QuickFindAndroidAuth.isAvailable === "function") {
  document.documentElement.classList.add("qf-in-android-app");
}
