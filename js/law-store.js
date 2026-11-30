// MEDIA MAKAR — editable laws store.
// Base laws live in js/zakon-data.js (window.ZAKON: uk / koap / upk).
// Editors can override the whole dataset from the admin panel; the override
// is stored in localStorage as a full clone with edits applied.
(function () {
  "use strict";
  var KEY = "mm_laws_override";

  var CODES = [
    { id: "uk", label: "УК РФ", desc: "Уголовный кодекс" },
    { id: "koap", label: "КоАП РФ", desc: "Административный кодекс" },
    { id: "upk", label: "УПК РФ", desc: "Уголовно-процессуальный кодекс" },
  ];

  function base() {
    var z = window.ZAKON || { uk: [], koap: [], upk: [] };
    return JSON.parse(JSON.stringify(z));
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
    codes: function () { return CODES.slice(); },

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

  window.LawStore = LawStore;
})();
