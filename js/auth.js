// RMRP WIKI — client-side account system (localStorage)
// Passwords are stored as salted SHA-256 hashes, never in plain text.
// NOTE: this is a front-end demo auth. Real multi-device accounts need a backend
// (Firebase Auth / Supabase). Everything below works fully offline in one browser.

(function () {
  "use strict";

  const USERS_KEY = "rmrp_users";
  const SESSION_KEY = "rmrp_session";

  // ---------- storage helpers ----------
  function readUsers() {
    try {
      return JSON.parse(localStorage.getItem(USERS_KEY)) || {};
    } catch (e) {
      return {};
    }
  }

  function writeUsers(users) {
    localStorage.setItem(USERS_KEY, JSON.stringify(users));
  }

  // ---------- crypto helpers ----------
  function randomSalt() {
    if (window.crypto && window.crypto.getRandomValues) {
      const arr = new Uint8Array(16);
      window.crypto.getRandomValues(arr);
      return Array.from(arr, (b) => b.toString(16).padStart(2, "0")).join("");
    }
    return Math.random().toString(36).slice(2) + Date.now().toString(36);
  }

  // Fallback hash for non-secure contexts where crypto.subtle is unavailable (file://).
  function fallbackHash(str) {
    let h1 = 0xdeadbeef ^ str.length;
    let h2 = 0x41c6ce57 ^ str.length;
    for (let i = 0; i < str.length; i++) {
      const ch = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (h2 >>> 0).toString(16).padStart(8, "0") + (h1 >>> 0).toString(16).padStart(8, "0");
  }

  async function hashPassword(password, salt) {
    const data = salt + ":" + password;
    if (window.crypto && window.crypto.subtle && window.isSecureContext) {
      try {
        const buf = await window.crypto.subtle.digest("SHA-256", new TextEncoder().encode(data));
        return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
      } catch (e) {
        /* fall through */
      }
    }
    return fallbackHash(data);
  }

  // ---------- session ----------
  function getCurrentUsername() {
    return localStorage.getItem(SESSION_KEY);
  }

  function getCurrentUser() {
    const name = getCurrentUsername();
    if (!name) return null;
    const users = readUsers();
    return users[name] || null;
  }

  // ---------- public API ----------
  const Auth = {
    current() {
      return getCurrentUser();
    },

    isLoggedIn() {
      return !!getCurrentUser();
    },

    async register({ username, email, password }) {
      username = (username || "").trim();
      email = (email || "").trim();
      password = password || "";

      if (username.length < 3) throw new Error("Логин должен быть не короче 3 символов");
      if (!/^[a-zA-Z0-9_.-]+$/.test(username))
        throw new Error("Логин: только латиница, цифры, _ . -");
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
        throw new Error("Некорректный e-mail");
      if (password.length < 6) throw new Error("Пароль должен быть не короче 6 символов");

      const key = username.toLowerCase();
      const users = readUsers();
      if (users[key]) throw new Error("Пользователь с таким логином уже существует");

      const salt = randomSalt();
      const hash = await hashPassword(password, salt);

      users[key] = {
        username,
        email,
        salt,
        hash,
        created: Date.now(),
        lastLogin: Date.now(),
      };
      writeUsers(users);
      localStorage.setItem(SESSION_KEY, key);
      return users[key];
    },

    async login({ username, password }) {
      username = (username || "").trim().toLowerCase();
      password = password || "";
      const users = readUsers();
      const user = users[username];
      if (!user) throw new Error("Пользователь не найден");

      const hash = await hashPassword(password, user.salt);
      if (hash !== user.hash) throw new Error("Неверный пароль");

      user.lastLogin = Date.now();
      writeUsers(users);
      localStorage.setItem(SESSION_KEY, username);
      return user;
    },

    logout() {
      localStorage.removeItem(SESSION_KEY);
    },
  };

  window.Auth = Auth;

  // ---------- UI helpers ----------
  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (c) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    }[c]));
  }

  window.showToast = function (message) {
    let toast = document.querySelector(".toast");
    if (!toast) {
      toast = document.createElement("div");
      toast.className = "toast";
      document.body.appendChild(toast);
    }
    toast.textContent = message;
    requestAnimationFrame(() => toast.classList.add("show"));
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => toast.classList.remove("show"), 2600);
  };

  function buildAuthWidget() {
    const slot = document.getElementById("authSlot");
    if (!slot) return;

    const user = Auth.current();
    if (user) {
      const initial = (user.username || "?").charAt(0).toUpperCase();
      slot.innerHTML =
        '<a class="auth-user" href="account.html" title="Мой профиль">' +
        '<span class="avatar">' + escapeHtml(initial) + "</span>" +
        '<span class="auth-name">' + escapeHtml(user.username) + "</span>" +
        "</a>";
    } else {
      slot.innerHTML =
        '<a class="auth-btn" href="account.html">Войти</a>';
    }
  }

  // Re-render widget when localStorage changes in other tabs.
  window.addEventListener("storage", (e) => {
    if (e.key === USERS_KEY || e.key === SESSION_KEY) buildAuthWidget();
  });

  document.addEventListener("DOMContentLoaded", buildAuthWidget);
})();
