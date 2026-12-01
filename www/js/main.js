// DWR :: main.js — точка входа: переключение экранов, игровой цикл, масштаб сцены.
"use strict";
window.DWR = window.DWR || {};

(function () {
  let current = null;      // активный экран
  let pendingRun = null;
  let lastTs = 0;
  const isRaidScreen = id => id === "game" || id === "lich-book";

  // Показ экрана: скрывает все .screen, включает нужный; 'game' — все скрыты, виден canvas.
  DWR.showScreen = function (id) {
    current = id;
    pendingRun = null;
    document.querySelectorAll(".screen").forEach(el => el.classList.remove("active"));
    if (id !== "game") {
      const el = document.getElementById("screen-" + id);
      if (el) el.classList.add("active");
      // Экраны сами перерисовывают содержимое при показе (хук redraw, если есть)
      const mod = { menu: "Screens", welcome: "Screens", prologue: "Screens", "lich-book": "Screens", news: "Screens", location: "Screens", bestiary: "Bestiary",
                    upgrade: "Upgrade", panel: "PanelEditor", results: "Screens" }[id];
      if (mod && DWR[mod] && typeof DWR[mod].redraw === "function") DWR[mod].redraw();
    } else if (DWR.Run && DWR.Run.onEnter) DWR.Run.onEnter();
    DWR.Audio.setTheme(isRaidScreen(id) ? DWR.Run?.state?.location : "menu");
  };
  DWR.currentScreen = () => current;

  // Старт забега (кнопка «В бой»); ждём готовности ассетов, реальную логику даёт run.js
  DWR.startRun = function (location = "dungeon", treasureOnly = false) {
    if (pendingRun || !DWR.CONFIG.locations[location]?.rooms.length || !DWR.State.locationUnlocked(location)) return;
    if (treasureOnly && !DWR.State.treasureAvailable(location)) return;
    const go = () => {
      if (pendingRun !== go) return;
      DWR.Run.start(location, treasureOnly);
      DWR.showScreen("game");
    };
    pendingRun = go;
    DWR.Assets.onReady(go, location);
  };

  // Завершение забега — экран итогов (вызывает run.js)
  DWR.showResults = function (result) {
    if (DWR.Screens && DWR.Screens.showResults) DWR.Screens.showResults(result);
    DWR.showScreen("results");
    if (result.reason === "win" || result.reason === "wipe") DWR.Audio.play(result.reason === "win" ? "victory" : "defeat");
  };

  const viewport = document.getElementById("app-viewport");
  const stage = document.getElementById("stage");
  const canvas = document.getElementById("game-canvas");
  function fit() {
    const { w, h } = DWR.CONFIG.canvas;
    const { clientWidth, clientHeight } = viewport;
    const scale = Math.min(clientWidth / w, clientHeight / h);
    if (!scale) return;
    // Интерфейс занимает всё окно. Бой сохраняет исходные пропорции и систему координат.
    const width = Math.round(clientWidth / scale);
    const height = Math.round(clientHeight / scale);
    stage.style.setProperty("--stage-scale", scale);
    stage.style.setProperty("--stage-width", width + "px");
    stage.style.setProperty("--stage-height", height + "px");
    if (canvas.width !== width) canvas.width = width;
    DWR.Run.resize(width);
    if (canvas.height !== height) canvas.height = height;
  }
  new ResizeObserver(fit).observe(viewport);

  async function applyCutout() {
    // Старые WebView не передают вырезы через CSS safe-area.
    const app = window.Capacitor?.Plugins?.RaidApp;
    if (!app) return;
    const cutout = await app.getCutout();
    for (const edge of ["top", "right", "bottom", "left"]) {
      viewport.style.setProperty("--cutout-" + edge, cutout[edge] + "px");
    }
  }
  addEventListener("load", applyCutout);
  addEventListener("resize", applyCutout);

  DWR.onBackButton = function () {
    const dialog = Array.from(document.querySelectorAll("dialog[open]")).pop();
    if (dialog) { dialog.close(); return true; }
    if (current === "game") return DWR.Run.onBackButton();
    if (current === "lich-book") { DWR.showScreen("game"); return true; }
    return false;
  };
  function saveActiveRaid() {
    if (isRaidScreen(current)) DWR.State.save();
  }
  addEventListener("pagehide", saveActiveRaid);
  document.addEventListener("visibilitychange", () => {
    lastTs = 0;
    if (document.hidden) saveActiveRaid();
  });

  // Игровой цикл
  function loop(ts) {
    const elapsed = lastTs ? (ts - lastTs) / 1000 : 0;
    lastTs = ts;
    if (current === "game" && DWR.Run && DWR.Run.frame) DWR.Run.frame(Math.min(0.05, elapsed), elapsed);
    requestAnimationFrame(loop);
  }

  // Инициализация
  DWR.State.load();
  DWR.Audio.init(DWR.State.data.settings);
  fit();
  DWR.showScreen("menu");
  requestAnimationFrame(loop);

  const cover = new Image();
  cover.fetchPriority = "high";
  cover.src = document.getElementById("menu-cover-preload").href;
  async function preloadAfterCover() {
    // Фоновая загрузка игровых ресурсов начинается после загрузки первого экрана вступления.
    await DWR.Screens.waitForIntro();
    DWR.Upgrade.preloadBackground();
    DWR.Assets.preload();
  }
  cover.decode().then(preloadAfterCover, preloadAfterCover);
})();
