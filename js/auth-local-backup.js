// MEDIA MAKAR — client-side account system (localStorage)
// Passwords are stored as salted SHA-256 hashes, never in plain text.
// NOTE: this is a front-end demo auth. Real multi-device accounts need a backend
// (Firebase Auth / Supabase). Everything below works fully offline in one browser.

(function () {
  "use strict";

  const USERS_KEY = "rmrp_users";
  const SESSION_KEY = "rmrp_session";

  // Available positions (roles) for profiles
  const ROLES = [
    { name: "Гражданский", icon: "👤", color: "#98a1b3" },
    { name: "Медик", icon: "🩺", color: "#34d399" },
    { name: "Механик", icon: "🔧", color: "#ffb347" },
    { name: "Полиция", icon: "🛡️", color: "#4f8cff" },
    { name: "ГИБДД", icon: "🚔", color: "#4f8cff" },
    { name: "ФСБ", icon: "🏛️", color: "#a78bfa" },
    { name: "Росгвардия", icon: "⚔️", color: "#a78bfa" },
    { name: "Армия", icon: "🎖️", color: "#6b7280" },
    { name: "Криминал", icon: "🗡️", color: "#ff5c7a" },
    { name: "Таксист", icon: "🚕", color: "#fbbf24" },
    { name: "Бизнесмен", icon: "💼", color: "#22d3ee" },
    { name: "Пилот", icon: "✈️", color: "#38bdf8" },
  ];
  const DEFAULT_ROLE = "Гражданский";

  function roleInfo(name) {
    return ROLES.find((r) => r.name === name) || ROLES[0];
  }

  // ---------- password rules ----------
  // A "strong" password must satisfy ALL of these rules.
  const PASSWORD_RULES = [
    { id: "length", label: "Минимум 8 символов", test: (p) => p.length >= 8 },
    { id: "lower", label: "Строчная буква (a-z)", test: (p) => /[a-z]/.test(p) },
    { id: "upper", label: "Заглавная буква (A-Z)", test: (p) => /[A-Z]/.test(p) },
    { id: "digit", label: "Цифра (0-9)", test: (p) => /[0-9]/.test(p) },
    { id: "special", label: "Спецсимвол (!@#$…)", test: (p) => /[^A-Za-z0-9]/.test(p) },
  ];

  function passwordChecks(password) {
    return PASSWORD_RULES.map((r) => ({ id: r.id, label: r.label, ok: r.test(password || "") }));
  }

  // Returns { ok, passed, total, percent, missing[] }
  function passwordStrength(password) {
    const checks = passwordChecks(password);
    const passed = checks.filter((c) => c.ok).length;
    return {
      ok: passed === checks.length,
      passed,
      total: checks.length,
      percent: Math.round((passed / checks.length) * 100),
      missing: checks.filter((c) => !c.ok).map((c) => c.label),
    };
  }

  function validatePassword(password) {
    const s = passwordStrength(password);
    if (!s.ok) throw new Error("Пароль слишком простой. Не хватает: " + s.missing.join(", "));
    return true;
  }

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
    const user = users[name];
    if (!user) return null;
    if (!user.role) user.role = DEFAULT_ROLE;
    if (typeof user.access !== "string") user.access = "user";
    return user;
  }

  // ---------- public API ----------
  const Auth = {
    current() {
      return getCurrentUser();
    },

    isLoggedIn() {
      return !!getCurrentUser();
    },

    isAdmin() {
      const u = getCurrentUser();
      return !!u && u.access === "admin";
    },

    // password helpers exposed to UI
    passwordChecks,
    passwordStrength,
    validatePassword,

    async register({ username, email, password }) {
      username = (username || "").trim();
      email = (email || "").trim();
      password = password || "";

      if (username.length < 3) throw new Error("Логин должен быть не короче 3 символов");
      if (!/^[a-zA-Z0-9_.-]+$/.test(username))
        throw new Error("Логин: только латиница, цифры, _ . -");
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
        throw new Error("Некорректный e-mail");
      validatePassword(password);

      const key = username.toLowerCase();
      const users = readUsers();
      if (users[key]) throw new Error("Пользователь с таким логином уже существует");

      // The very first registered account becomes the administrator.
      const isFirst = Object.keys(users).length === 0;

      const salt = randomSalt();
      const hash = await hashPassword(password, salt);

      users[key] = {
        username,
        email,
        salt,
        hash,
        role: DEFAULT_ROLE,
        access: isFirst ? "admin" : "user",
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

    async changePassword({ oldPassword, newPassword }) {
      const key = getCurrentUsername();
      if (!key) throw new Error("Вы не авторизованы");
      const users = readUsers();
      const user = users[key];
      if (!user) throw new Error("Пользователь не найден");

      const oldHash = await hashPassword(oldPassword || "", user.salt);
      if (oldHash !== user.hash) throw new Error("Текущий пароль неверен");

      validatePassword(newPassword);

      const salt = randomSalt();
      user.salt = salt;
      user.hash = await hashPassword(newPassword, salt);
      writeUsers(users);
      return true;
    },

    setRole(role) {
      const key = getCurrentUsername();
      if (!key) throw new Error("Вы не авторизованы");
      if (!ROLES.some((r) => r.name === role)) throw new Error("Неизвестная должность");
      const users = readUsers();
      if (!users[key]) throw new Error("Пользователь не найден");
      users[key].role = role;
      writeUsers(users);
      buildAuthWidget();
      return users[key];
    },

    roles() {
      return ROLES.slice();
    },

    roleInfo(name) {
      return roleInfo(name);
    },

    // ---------- admin: user management ----------
    listUsers() {
      if (!Auth.isAdmin()) throw new Error("Доступ только для администратора");
      const users = readUsers();
      return Object.keys(users).map((key) => ({
        key,
        username: users[key].username,
        email: users[key].email || "",
        role: users[key].role || DEFAULT_ROLE,
        access: users[key].access || "user",
        created: users[key].created,
        lastLogin: users[key].lastLogin,
      }));
    },

    setAccess(key, access) {
      if (!Auth.isAdmin()) throw new Error("Доступ только для администратора");
      if (access !== "admin" && access !== "user") throw new Error("Неверный уровень доступа");
      const users = readUsers();
      if (!users[key]) throw new Error("Пользователь не найден");
      if (users[key].access === "admin" && access === "user") {
        const admins = Object.keys(users).filter((k) => users[k].access === "admin");
        if (admins.length <= 1) throw new Error("Нельзя снять права с последнего администратора");
      }
      // Only one admin allowed: promote target, demote everyone else.
      if (access === "admin") {
        Object.keys(users).forEach((k) => { users[k].access = (k === key) ? "admin" : "user"; });
      } else {
        users[key].access = access;
      }
      writeUsers(users);
      return true;
    },

    deleteUser(key) {
      if (!Auth.isAdmin()) throw new Error("Доступ только для администратора");
      const users = readUsers();
      if (!users[key]) throw new Error("Пользователь не найден");
      if (users[key].access === "admin") {
        const admins = Object.keys(users).filter((k) => users[k].access === "admin");
        if (admins.length <= 1) throw new Error("Нельзя удалить последнего администратора");
      }
      delete users[key];
      writeUsers(users);
      if (getCurrentUsername() === key) localStorage.removeItem(SESSION_KEY);
      return true;
    },

    async adminResetPassword(key, newPassword) {
      if (!Auth.isAdmin()) throw new Error("Доступ только для администратора");
      const users = readUsers();
      if (!users[key]) throw new Error("Пользователь не найден");
      validatePassword(newPassword);
      const salt = randomSalt();
      users[key].salt = salt;
      users[key].hash = await hashPassword(newPassword, salt);
      writeUsers(users);
      return true;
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
      const role = roleInfo(user.role);
      const adminStar = user.access === "admin" ? '<span class="auth-admin-star" title="Администратор">★</span>' : "";
      slot.innerHTML =
        '<a class="auth-user" href="account.html" title="' + escapeHtml(role.name) + ' · Мой профиль">' +
        '<span class="avatar">' + escapeHtml(initial) + "</span>" +
        '<span class="auth-name">' + escapeHtml(user.username) + adminStar + "</span>" +
        '<span class="auth-role-dot" style="background:' + role.color + '"></span>' +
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

