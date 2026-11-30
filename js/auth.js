// MEDIA MAKAR — client-side account system
// Supports two modes:
//   1. Local (localStorage) — default, works without a server.
//   2. Supabase — when config.js has supabaseUrl + supabaseAnonKey filled in.
//
// PASSWORD RULES (strong passwords):
//   - Min 8 chars, one lowercase, one uppercase, one digit, one special char.

(function () {
  "use strict";

  // ---------- config ----------
  const CFG = typeof window !== "undefined" && window.MM_CONFIG ? window.MM_CONFIG : { supabaseUrl: "", supabaseAnonKey: "" };
  const IS_SUPABASE = !!CFG.supabaseUrl && !!CFG.supabaseAnonKey;
  let supabaseClient = null;
  if (IS_SUPABASE && typeof require !== "undefined") {
    // For bundlers
    const { createClient } = require("@supabase/supabase-js");
    supabaseClient = createClient(CFG.supabaseUrl, CFG.supabaseAnonKey);
  } else if (IS_SUPABASE && typeof window !== "undefined") {
    // Global supabase from CDN
    supabaseClient = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey);
  }

  // ---------- ROLES ----------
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

  // ---------- PERMISSIONS (granular editing rights) ----------
  const PERMISSIONS = [
    { id: "news_add", label: "Добавление новостей" },
    { id: "news_edit", label: "Редакция новостей" },
    { id: "news_delete", label: "Удаление новостей" },
  ];
  const PERMISSION_IDS = PERMISSIONS.map((p) => p.id);

  // Ranks for profile highlight (mirror forum look)
  const RANKS = {
    owner:    { label: "РУКОВОДСТВО ПРОЕКТА", color: "#ff2d55", glow: "rgba(255,45,85,.55)" },
    editor:   { label: "РЕДАКТОР", color: "#a78bfa", glow: "rgba(167,139,250,.5)" },
    author:   { label: "АВТОР НОВОСТЕЙ", color: "#22d3ee", glow: "rgba(34,211,238,.5)" },
    member:   { label: "УЧАСТНИК", color: "#98a1b3", glow: "rgba(152,161,179,.35)" },
  };

  function normalizePermissions(perms) {
    const out = {};
    PERMISSION_IDS.forEach((id) => { out[id] = !!(perms && perms[id]); });
    return out;
  }

  // Compute rank from access + permissions
  function rankOf(access, perms) {
    if (access === "admin") return RANKS.owner;
    const p = normalizePermissions(perms);
    const any = PERMISSION_IDS.some((id) => p[id]);
    if (!any) return RANKS.member;
    if (p.news_edit || p.news_delete) return RANKS.editor;
    if (p.news_add) return RANKS.author;
    return RANKS.member;
  }

  // ---------- password rules ----------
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

  // ---------- LOCAL (fallback) ----------
  const USERS_KEY = "rmrp_users";
  const SESSION_KEY = "rmrp_session";

  function readLocalUsers() {
    try { return JSON.parse(localStorage.getItem(USERS_KEY)) || {}; } catch (e) { return {}; }
  }
  function writeLocalUsers(users) {
    localStorage.setItem(USERS_KEY, JSON.stringify(users));
  }

  function randomSalt() {
    if (window.crypto && window.crypto.getRandomValues) {
      const arr = new Uint8Array(16);
      window.crypto.getRandomValues(arr);
      return Array.from(arr, (b) => b.toString(16).padStart(2, "0")).join("");
    }
    return Math.random().toString(36).slice(2) + Date.now().toString(36);
  }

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
      } catch (e) { /* fall through */ }
    }
    return fallbackHash(data);
  }

  function getCurrentLocalUser() {
    const key = localStorage.getItem(SESSION_KEY);
    if (!key) return null;
    const users = readLocalUsers();
    const user = users[key];
    if (!user) return null;
    if (!user.role) user.role = DEFAULT_ROLE;
    if (typeof user.access !== "string") user.access = "user";
    if (!user.perms) user.perms = normalizePermissions(null);
    return user;
  }

  // ---------- SUPABASE helpers ----------
  let _sbSession = null;
  let _sbProfile = null;

  async function supabaseGetProfile() {
    if (!supabaseClient) return null;
    const { data: { session } } = await supabaseClient.auth.getSession();
    _sbSession = session;
    if (!session) { _sbProfile = null; return null; }
    const { data, error } = await supabaseClient.from("profiles").select("*").eq("id", session.user.id).single();
    if (error || !data) return null;
    _sbProfile = data;
    return data;
  }

  async function supabaseUpdateProfile(profileData) {
    if (!supabaseClient) return null;
    const { data: { session } } = await supabaseClient.auth.getSession();
    if (!session) return null;
    const { data, error } = await supabaseClient.from("profiles").update(profileData).eq("id", session.user.id).select().single();
    if (error) throw error;
    _sbProfile = data;
    return data;
  }

  async function supabaseGetAllProfiles() {
    if (!supabaseClient) return [];
    const { data, error } = await supabaseClient.from("profiles").select("*");
    if (error) throw error;
    return data || [];
  }

  async function supabaseSetAccess(userId, access) {
    if (!supabaseClient) return null;
    const { data, error } = await supabaseClient.from("profiles").update({ access }).eq("id", userId).select().single();
    if (error) throw error;
    return data;
  }

  async function supabaseDeleteUser(userId) {
    if (!supabaseClient) return null;
    const { error } = await supabaseClient.from("profiles").delete().eq("id", userId);
    if (error) throw error;
    // auth.admin.deleteUser requires service role key; safe to skip on client (anon key).
    // The profile row is deleted, preventing access via RLS-guarded reads.
    return true;
  }

  async function supabaseResetPassword(userId, newPassword) {
    if (!supabaseClient) return null;
    // Client-side reset works via email invite, not admin.updateUserById (needs service role).
    const { error } = await supabaseClient.auth.resetPasswordForEmail(
      // We don't have the email here — pass it through in a separate flow or rely on profile update.
      // For now we expose a no-op + toast-friendly message.
      "", {}
    );
    if (error) throw error;
    return true;
  }

  async function supabaseSetPermissions(userId, permsObj) {
    if (!supabaseClient) return null;
    const normalized = normalizePermissions(permsObj);
    const { data, error } = await supabaseClient.from("profiles")
      .update({ permissions: normalized })
      .eq("id", userId)
      .select()
      .single();
    if (error) throw error;
    _sbProfile = data;
    return data;
  }

  async function supabaseUpdateAccess(userId, access) {
    if (!supabaseClient) return null;
    const { data, error } = await supabaseClient.from("profiles")
      .update({ access })
      .eq("id", userId)
      .select()
      .single();
    if (error) throw error;
    _sbProfile = data;
    return data;
  }

  // ---------- PUBLIC API ----------
  const Auth = {
    async init() {
      if (IS_SUPABASE && supabaseClient) {
        await supabaseGetProfile();
        supabaseClient.auth.onAuthStateChange(async (_event, session) => {
          _sbSession = session;
          if (session) await supabaseGetProfile();
          else _sbProfile = null;
          buildAuthWidget();
        });
        return _sbProfile;
      }
      return getCurrentLocalUser();
    },

    current() {
      if (IS_SUPABASE) {
        if (!_sbProfile) return null;
        const p = _sbProfile.permissions ? normalizePermissions(_sbProfile.permissions) : {};
        return {
          id: _sbProfile.id,
          username: _sbProfile.username,
          email: _sbProfile.email,
          role: _sbProfile.role || DEFAULT_ROLE,
          access: _sbProfile.access || "user",
          created: _sbProfile.created_at ? Date.parse(_sbProfile.created_at) : null,
          lastLogin: _sbProfile.last_login ? Date.parse(_sbProfile.last_login) : null,
          perms: p,
          rank: rankOf(_sbProfile.access, _sbProfile.permissions),
        };
      }
      const u = getCurrentLocalUser();
      if (!u) return null;
      return {
        id: u.key,
        username: u.username,
        email: u.email,
        role: u.role,
        access: u.access,
        created: u.created,
        lastLogin: u.lastLogin,
        perms: u.perms,
        rank: rankOf(u.access, u.perms),
      };
    },

    isLoggedIn() {
      if (IS_SUPABASE) return !!_sbProfile;
      return !!getCurrentLocalUser();
    },

    can(perm) {
      if (!this.isLoggedIn()) return false;
      if (IS_SUPABASE) {
        if (_sbProfile.access === "admin") return true;
        return !!(_sbProfile.permissions && _sbProfile.permissions[perm]);
      }
      const u = getCurrentLocalUser();
      return u.access === "admin" || !!u.perms[perm];
    },

    isAdmin() {
      if (IS_SUPABASE) return !!_sbProfile && _sbProfile.access === "admin";
      const u = getCurrentLocalUser();
      return !!u && u.access === "admin";
    },

    isEditor() {
      if (!this.isLoggedIn()) return false;
      if (IS_SUPABASE) {
        if (_sbProfile.access === "admin") return true;
        const p = _sbProfile.permissions || {};
        return p.news_edit || p.news_delete;
      }
      const u = getCurrentLocalUser();
      return u.access === "admin" || !!u.perms.news_edit || !!u.perms.news_delete;
    },

    async setPermissions(key, permsObj) {
      if (!Auth.isAdmin()) throw new Error("Доступ только для администратора");
      const normalized = normalizePermissions(permsObj);
      if (IS_SUPABASE) {
        return await supabaseSetPermissions(key, normalized);
      }
      const users = readLocalUsers();
      if (!users[key]) throw new Error("Пользователь не найден");
      users[key].perms = normalized;
      writeLocalUsers(users);
      buildAuthWidget();
      return true;
    },
    // password helpers exposed to UI
    passwordChecks,
    passwordStrength,
    validatePassword,

    async register({ username, email, password }) {
      validatePassword(password);

      if (IS_SUPABASE) {
        const { data, error } = await supabaseClient.auth.signUp({
          email,
          password,
          options: { data: { username } },
        });
        if (error) throw new Error(error.message);
        // Profile created automatically by trigger; first user becomes admin.
        return data.user;
      }

      // Local mode
      username = (username || "").trim();
      email = (email || "").trim();
      password = password || "";

      if (username.length < 3) throw new Error("Логин должен быть не короче 3 символов");
      if (!/^[a-zA-Z0-9_.-]+$/.test(username)) throw new Error("Логин: только латиница, цифры, _ . -");
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Некорректный e-mail");

      const key = username.toLowerCase();
      const users = readLocalUsers();
      if (users[key]) throw new Error("Пользователь с таким логином уже существует");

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
        perms: normalizePermissions(null),
        created: Date.now(),
        lastLogin: Date.now(),
      };
      writeLocalUsers(users);
      localStorage.setItem(SESSION_KEY, key);
      return users[key];
    },

    async login({ username, password }) {
      if (IS_SUPABASE) {
        const { data, error } = await supabaseClient.auth.signInWithPassword({ email: username, password });
        if (error) throw new Error(error.message);
        // Профиль подтягивается в onAuthStateChange — ждём его явно.
        await supabaseGetProfile();
        buildAuthWidget();
        return data.user;
      }

      username = (username || "").trim().toLowerCase();
      password = password || "";
      const users = readLocalUsers();
      const user = users[username];
      if (!user) throw new Error("Пользователь не найден");

      const hash = await hashPassword(password, user.salt);
      if (hash !== user.hash) throw new Error("Неверный пароль");

      user.lastLogin = Date.now();
      writeLocalUsers(users);
      localStorage.setItem(SESSION_KEY, username);
      return user;
    },

    async logout() {
      if (IS_SUPABASE && supabaseClient) {
        await supabaseClient.auth.signOut();
      } else {
        localStorage.removeItem(SESSION_KEY);
      }
    },

    async changePassword({ oldPassword, newPassword }) {
      validatePassword(newPassword);

      if (IS_SUPABASE) {
        const { error } = await supabaseClient.auth.updateUser({ password: newPassword });
        if (error) throw new Error(error.message);
        return true;
      }

      const key = localStorage.getItem(SESSION_KEY);
      if (!key) throw new Error("Вы не авторизованы");
      const users = readLocalUsers();
      const user = users[key];
      if (!user) throw new Error("Пользователь не найден");

      const oldHash = await hashPassword(oldPassword || "", user.salt);
      if (oldHash !== user.hash) throw new Error("Текущий пароль неверен");

      const salt = randomSalt();
      user.salt = salt;
      user.hash = await hashPassword(newPassword, salt);
      writeLocalUsers(users);
      return true;
    },

    async setRole(role) {
      if (IS_SUPABASE) {
        return await supabaseUpdateProfile({ role });
      }

      const key = localStorage.getItem(SESSION_KEY);
      if (!key) throw new Error("Вы не авторизованы");
      if (!ROLES.some((r) => r.name === role)) throw new Error("Неизвестная должность");
      const users = readLocalUsers();
      if (!users[key]) throw new Error("Пользователь не найден");
      users[key].role = role;
      writeLocalUsers(users);
      buildAuthWidget();
      return users[key];
    },

    roles() { return ROLES.slice(); },
    roleInfo(name) { return roleInfo(name); },
    permissions() { return PERMISSIONS.slice(); },
    ranks() { return { ...RANKS }; },
    rankOf(access, perms) { return rankOf(access, perms); },
    hasBackend() { return IS_SUPABASE && !!supabaseClient; },
    client() { return supabaseClient; },

    // ---------- admin: user management ----------
    async listUsers() {
      if (!Auth.isAdmin()) throw new Error("Доступ только для администратора");

      if (IS_SUPABASE) {
        const rows = await supabaseGetAllProfiles();
        return rows.map((p) => {
          const perms = normalizePermissions(p.permissions);
          return {
            key: p.id,
            id: p.id,
            username: p.username,
            email: p.email || "",
            role: p.role || DEFAULT_ROLE,
            access: p.access || "user",
            created: p.created_at ? Date.parse(p.created_at) : null,
            lastLogin: p.last_login ? Date.parse(p.last_login) : null,
            perms,
            rank: rankOf(p.access, perms),
          };
        });
      }

      const users = readLocalUsers();
      return Object.keys(users).map((key) => {
        const u = users[key];
        const perms = normalizePermissions(u.perms);
        return {
          key,
          id: key,
          username: u.username,
          email: u.email || "",
          role: u.role || DEFAULT_ROLE,
          access: u.access || "user",
          created: u.created,
          lastLogin: u.lastLogin,
          perms,
          rank: rankOf(u.access, perms),
        };
      });
    },

    async setAccess(key, access) {
      if (!Auth.isAdmin()) throw new Error("Доступ только для администратора");
      if (access !== "admin" && access !== "user") throw new Error("Неверный уровень доступа");

      if (IS_SUPABASE) {
        return await supabaseUpdateAccess(key, access);
      }

      // Local mode: allow multiple admins
      const users = readLocalUsers();
      if (!users[key]) throw new Error("Пользователь не найден");
      users[key].access = access;
      writeLocalUsers(users);
      return true;
    },

    async deleteUser(key) {
      if (!Auth.isAdmin()) throw new Error("Доступ только для администратора");

      if (IS_SUPABASE) {
        return await supabaseDeleteUser(key);
      }

      const users = readLocalUsers();
      if (!users[key]) throw new Error("Пользователь не найден");
      delete users[key];
      writeLocalUsers(users);
      if (localStorage.getItem(SESSION_KEY) === key) localStorage.removeItem(SESSION_KEY);
      return true;
    },

    async adminResetPassword(key, newPassword) {
      if (!Auth.isAdmin()) throw new Error("Доступ только для администратора");
      validatePassword(newPassword);

      if (IS_SUPABASE) {
        return await supabaseResetPassword(key, newPassword);
      }

      const users = readLocalUsers();
      if (!users[key]) throw new Error("Пользователь не найден");
      const salt = randomSalt();
      users[key].salt = salt;
      users[key].hash = await hashPassword(newPassword, salt);
      writeLocalUsers(users);
      return true;
    },
  };

  window.Auth = Auth;

  // ---------- UI helpers ----------
  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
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
    const showRole = localStorage.getItem("mm_show_role") !== "0";

    if (IS_SUPABASE && supabaseClient && _sbProfile) {
      const p = _sbProfile;
      const perms = p.permissions ? normalizePermissions(p.permissions) : {};
      const rank = rankOf(p.access, perms);
      const role = roleInfo(p.role);
      const initial = (p.username || p.email || "?").charAt(0).toUpperCase();
      const rankBadge = p.access === "admin"
        ? ' <span class="auth-rank-badge" style="color:' + rank.color + ';text-shadow:0 0 8px ' + rank.glow + '">★ ' + rank.label + '</span>'
        : '';
      const roleText = showRole
        ? ' <span class="auth-role-text" style="color:' + role.color + ';margin-left:.3rem">' + role.icon + ' ' + escapeHtml(role.name) + '</span>'
        : '';
      slot.innerHTML =
        '<a class="auth-user" href="account.html">' +
        '<span class="avatar" style="box-shadow:0 0 14px ' + rank.glow + '">' + escapeHtml(initial) + "</span>" +
        '<span class="auth-name">' + escapeHtml(p.username) + rankBadge + roleText + "</span>" +
        "</a>";
    } else {
      const user = getCurrentLocalUser();
      if (user) {
        const initial = (user.username || "?").charAt(0).toUpperCase();
        const role = roleInfo(user.role);
        const perms = normalizePermissions(user.perms);
        const rank = rankOf(user.access, perms);
        const rankBadge = user.access === "admin"
          ? ' <span class="auth-rank-badge" style="color:' + rank.color + ';text-shadow:0 0 8px ' + rank.glow + '">★ ' + rank.label + '</span>'
          : '';
        const roleText = showRole
          ? ' <span class="auth-role-text" style="color:' + role.color + ';margin-left:.3rem">' + role.icon + ' ' + escapeHtml(role.name) + '</span>'
          : '';
        slot.innerHTML =
          '<a class="auth-user" href="account.html" title="' + escapeHtml(role.name) + ' · Мой профиль">' +
          '<span class="avatar" style="box-shadow:0 0 14px ' + rank.glow + '">' + escapeHtml(initial) + "</span>" +
          '<span class="auth-name">' + escapeHtml(user.username) + rankBadge + roleText + "</span>" +
          '<span class="auth-role-dot" style="background:' + role.color + '"></span>' +
          "</a>";
      } else {
        slot.innerHTML = '<a class="auth-btn" href="account.html">Войти</a>';
      }
    }
  }

  window.addEventListener("storage", (e) => {
    if (!IS_SUPABASE && (e.key === USERS_KEY || e.key === SESSION_KEY)) buildAuthWidget();
  });

  // Expose for pages that need to re-render the widget after an async init.
  window.buildAuthWidget = buildAuthWidget;

  document.addEventListener("DOMContentLoaded", () => {
    Auth.init().then(buildAuthWidget);
  });
})();
