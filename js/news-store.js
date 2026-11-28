// MEDIA MAKAR — editable news store.
// Base news live in js/news-data.js (NEWS). Editors can override the whole
// list from the admin panel; the override is stored in localStorage.
(function () {
  "use strict";
  const NEWS_KEY = "mm_news_override";

  function readOverride() {
    try {
      const raw = localStorage.getItem(NEWS_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function writeOverride(list) {
    localStorage.setItem(NEWS_KEY, JSON.stringify(list));
  }

  const NewsStore = {
    // Current news: override if present, otherwise the built-in base list.
    all() {
      const override = readOverride();
      if (Array.isArray(override)) return override.slice();
      return (typeof NEWS !== "undefined" ? NEWS : []).slice();
    },

    save(list) {
      writeOverride(list);
      window.dispatchEvent(new CustomEvent("news:changed"));
      return true;
    },

    add(item) {
      const list = this.all();
      list.unshift(item);
      this.save(list);
      return item;
    },

    update(index, item) {
      const list = this.all();
      if (index < 0 || index >= list.length) throw new Error("Новость не найдена");
      list[index] = item;
      this.save(list);
      return item;
    },

    remove(index) {
      const list = this.all();
      if (index < 0 || index >= list.length) throw new Error("Новость не найдена");
      list.splice(index, 1);
      this.save(list);
      return true;
    },

    reset() {
      localStorage.removeItem(NEWS_KEY);
      window.dispatchEvent(new CustomEvent("news:changed"));
      return true;
    },
  };

  window.NewsStore = NewsStore;
})();
