// MEDIA MAKAR — editable laws store.
// Base laws live in js/zakon-data.js (window.ZAKON: uk / koap / upk).
// Editors can override the whole dataset from the admin panel; the override
// is stored in localStorage as a full clone with edits applied.
(function () {
  "use strict";
  var KEY = "mm_laws_override";
  var KEY_CODES = "mm_law_codes_custom";

  var CODES = [
    { id: "uk", label: "УК РФ", desc: "Уголовный кодекс", icon: "\u2696\ufe0f" },
    { id: "koap", label: "КоАП РФ", desc: "Административный кодекс", icon: "\ud83d\udea8" },
    { id: "upk", label: "УПК РФ", desc: "Уголовно-процессуальный кодекс", icon: "\ud83d\udccb" },
  ];

  // Custom codes created by admins (Constitution, federal laws, etc.)
  function readCustomCodes() {
    try { return JSON.parse(localStorage.getItem(KEY_CODES)) || []; } catch (e) { return []; }
  }
  function writeCustomCodes(list) {
    localStorage.setItem(KEY_CODES, JSON.stringify(list));
  }

  // Generate a safe internal id from the label ("ФЗ о связи" -> "fz_o_svyazi_1234").
  function makeCodeId(label) {
    var map = { "а":"a","б":"b","в":"v","г":"g","д":"d","е":"e","ё":"e","ж":"zh","з":"z","и":"i","й":"y","к":"k","л":"l","м":"m","н":"n","о":"o","п":"p","р":"r","с":"s","т":"t","у":"u","ф":"f","х":"h","ц":"c","ч":"ch","ш":"sh","щ":"sch","ъ":"","ы":"y","ь":"","э":"e","ю":"yu","я":"ya" };
    var slug = String(label || "").toLowerCase().split("").map(function (ch) {
      return map[ch] !== undefined ? map[ch] : ch;
    }).join("").replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 28);
    if (!slug) slug = "code";
    var id = slug;
    var n = 1;
    while (allCodes().some(function (c) { return c.id === id; })) { id = slug + "_" + (++n); }
    return id;
  }

  function allCodes() {
    return CODES.concat(readCustomCodes());
  }

  function base() {
    var z = window.ZAKON || { uk: [], koap: [], upk: [] };
    var clone = JSON.parse(JSON.stringify(z));
    readCustomCodes().forEach(function (c) {
      if (!clone[c.id]) clone[c.id] = [];
    });
    return clone;
  }

  function readOverride() {
    try {
      var raw = localStorage.getItem(KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function writeOverride(data) {
    localStorage.setItem(KEY, JSON.stringify(data));
  }

  var LawStore = {
    codes: function () { return allCodes(); },
    baseIds: ["uk", "koap", "upk"],

    isCustomCode: function (id) {
      return readCustomCodes().some(function (c) { return c.id === id; });
    },

    // Create a custom code (Constitution, federal law, departmental order...).
    createCode: function (label, desc, icon) {
      label = String(label || "").trim();
      if (label.length < 2) throw new Error("Название слишком короткое");
      if (allCodes().some(function (c) { return c.label.toLowerCase() === label.toLowerCase(); })) {
        throw new Error("Кодекс с таким названием уже есть");
      }
      var code = {
        id: makeCodeId(label),
        label: label,
        desc: String(desc || "").trim(),
        icon: String(icon || "").trim() || "📕",
      };
      var custom = readCustomCodes();
      custom.push(code);
      writeCustomCodes(custom);

      // Make sure the dataset has a slot for this code.
      var data = this.all();
      if (!Array.isArray(data[code.id])) data[code.id] = [];
      writeOverride(data);

      window.dispatchEvent(new CustomEvent("laws:codes"));
      window.dispatchEvent(new CustomEvent("laws:changed"));
      return code;
    },

    // Remove a custom code and all its articles.
    removeCode: function (id) {
      if (!this.isCustomCode(id)) throw new Error("Нельзя удалить базовый кодекс");
      writeCustomCodes(readCustomCodes().filter(function (c) { return c.id !== id; }));
      var data = this.all();
      delete data[id];
      writeOverride(data);
      window.dispatchEvent(new CustomEvent("laws:codes"));
      window.dispatchEvent(new CustomEvent("laws:changed"));
      return true;
    },

    // Current dataset: override if present, otherwise the built-in base.
    all: function () {
      var ov = readOverride();
      return ov || base();
    },

    save: function (data) {
      writeOverride(data);
      window.dispatchEvent(new CustomEvent("laws:changed"));
      return true;
    },

    isEdited: function () { return !!readOverride(); },

    // All chapters names for a code (for the datalist in the editor).
    chapters: function (code) {
      var d = this.all();
      return (d[code] || []).map(function (c) { return c.chapter; });
    },

    // Flat list of articles for a code: [{chapter, article}, ...].
    listArticles: function (code) {
      var d = this.all();
      var out = [];
      (d[code] || []).forEach(function (c) {
        (c.articles || []).forEach(function (a) {
          out.push({ chapter: c.chapter, article: a });
        });
      });
      return out;
    },

    findArticle: function (code, num) {
      var list = this.listArticles(code);
      for (var i = 0; i < list.length; i++) {
        if (String(list[i].article.num) === String(num)) return list[i];
      }
      return null;
    },

    // Create or update an article. oldNum = previous number when editing.
    upsertArticle: function (code, chapterTitle, article, oldNum) {
      var data = this.all();
      if (!data[code]) data[code] = [];
      var chapters = data[code];
      var targetNum = (oldNum != null && oldNum !== "") ? oldNum : article.num;

      // Remove the existing occurrence from whichever chapter it lives in.
      chapters.forEach(function (c) {
        var k = c.articles.findIndex(function (a) { return String(a.num) === String(targetNum); });
        if (k >= 0) c.articles.splice(k, 1);
      });

      // Find or create the target chapter.
      var ch = chapters.find(function (c) { return c.chapter === chapterTitle; });
      if (!ch) {
        ch = { chapter: chapterTitle, articles: [] };
        chapters.push(ch);
      }
      ch.articles.push(article);

      // Drop chapters left empty by a removal.
      data[code] = chapters.filter(function (c) { return (c.articles || []).length; });

      this.save(data);
      return article;
    },

    removeArticle: function (code, num) {
      var data = this.all();
      var chapters = data[code] || [];
      var removed = false;
      chapters.forEach(function (c) {
        var k = c.articles.findIndex(function (a) { return String(a.num) === String(num); });
        if (k >= 0) { c.articles.splice(k, 1); removed = true; }
      });
      if (!removed) throw new Error("Статья не найдена");
      data[code] = chapters.filter(function (c) { return (c.articles || []).length; });
      this.save(data);
      return true;
    },

    reset: function () {
      localStorage.removeItem(KEY);
      window.dispatchEvent(new CustomEvent("laws:changed"));
      return true;
    },
  };

  // ---------- user suggestions (law proposals, moderated by the team) ----------
  var SUG_KEY = "mm_law_suggestions";

  function readSugs() {
    try { return JSON.parse(localStorage.getItem(SUG_KEY)) || []; } catch (e) { return []; }
  }
  function writeSugs(list) {
    localStorage.setItem(SUG_KEY, JSON.stringify(list));
    window.dispatchEvent(new CustomEvent("laws:suggestions"));
  }

  // Supabase client via Auth (falls back to localStorage when no backend).
  function backend() {
    return (window.Auth && window.Auth.hasBackend && window.Auth.hasBackend()) ? window.Auth.client() : null;
  }

  var Suggestions = {
    // status: undefined = all, or "pending" / "approved" / "rejected"
    list: async function (status) {
      var c = backend();
      if (c) {
        var q = c.from("law_suggestions").select("*").order("created_at", { ascending: false });
        if (status) q = q.eq("status", status);
        var res = await q;
        if (res.error) throw new Error(res.error.message);
        return res.data || [];
      }
      var all = readSugs();
      return status ? all.filter(function (s) { return s.status === status; }) : all;
    },

    add: async function (item) {
      if (!window.Auth || !window.Auth.isLoggedIn()) {
        throw new Error("Войдите в аккаунт, чтобы предложить закон");
      }
      var user = window.Auth.current() || {};
      var c = backend();
      if (c) {
        var res = await c.from("law_suggestions").insert([{
          user_id: user.id,
          username: user.username || "user",
          code: item.code,
          num: item.num,
          title: item.title,
          tags: item.tags || "",
          chapter: item.chapter,
          description: item.description,
          penalty: item.penalty || "",
          status: "pending",
        }]).select();
        if (res.error) throw new Error(res.error.message);
        return res.data[0];
      }
      var sug = Object.assign({
        id: "loc_" + Date.now() + "_" + Math.floor(Math.random() * 1e4),
        username: user.username || "user",
        status: "pending",
        created_at: new Date().toISOString(),
      }, item);
      var list = readSugs();
      list.unshift(sug);
      writeSugs(list);
      return sug;
    },

    setStatus: async function (id, status) {
      var c = backend();
      if (c) {
        var res = await c.from("law_suggestions").update({ status: status }).eq("id", id);
        if (res.error) throw new Error(res.error.message);
        return true;
      }
      var s = readSugs();
      var k = s.findIndex(function (x) { return x.id === id; });
      if (k >= 0) { s[k].status = status; writeSugs(s); }
      return true;
    },

    remove: async function (id) {
      var c = backend();
      if (c) {
        var res = await c.from("law_suggestions").delete().eq("id", id);
        if (res.error) throw new Error(res.error.message);
        return true;
      }
      writeSugs(readSugs().filter(function (x) { return x.id !== id; }));
      return true;
    },
  };

  LawStore.suggestions = Suggestions;

  window.LawStore = LawStore;
})();
