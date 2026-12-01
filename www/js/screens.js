// DWR :: screens.js — DOM-экраны: меню, вступление, журнал обновлений, настройки, выбор локации, итоги.
// Контракт: DWR.Screens.redraw(), DWR.Screens.showResults(r).
"use strict";
window.DWR = window.DWR || {};

DWR.Screens = (function () {

  let resultsFilled = false;   // showResults уже заполнил экран итогов — redraw не трогает
  let selectedLocation = null;
  let welcomeImage = null;
  let prologueImage = null;

  const S = DWR.State;
  const roles = { warrior: "Защита", priest: "Лечение", ranger: "Дальний бой" };
  const welcomeText = "Добро пожаловать, глава рейда! " +
    "За годы в гильдии я принял немало отчётов. В одних последняя дверь вела к победе. В других она была просто одной дверью лишней. " +
    "Твоя задача — вести отряд в бой и вовремя решать, когда пора отступить. Доверь героям применение навыков в авторежиме или командуй сам. " +
    "Когда вернёшься, я выслушаю твой отчёт. Что в нём будет, зависит от тебя. Удачи в рейде!";

  const menuButton = (id, label, attrs = "") => `
    <button id="scr-btn-${id}" class="btn" ${attrs}>
      ${["stats", "news", "feedback"].includes(id) ? `<span class="scr-menu-icon scr-menu-${id}-icon" aria-hidden="true"></span>`
        : `<img src="${DWR.Assets.assetUrl("menu-" + id + ".png")}" alt="">`}${label}
    </button>`;

  // ---------- Экран: главное меню ----------
  function renderMenu() {
    const el = document.getElementById("screen-menu");
    if (!el) return;
    const started = S.data.started === true;
    const hasPrologue = Boolean(document.getElementById("screen-prologue"));
    const hasWelcome = hasPrologue && Boolean(document.getElementById("screen-welcome"));
    el.innerHTML = `
      <main class="scr-cover">
        <div class="scr-cover-copy">
          <h1 class="scr-title"><span>Don't Wipe</span> <span>the Raid</span></h1>
          <p class="scr-intro">Спустись во тьму. Сокруши тех, кто ждёт внизу.</p>
          <div class="scr-menu-buttons">
            ${started ? menuButton("continue", "Продолжить") : ""}
            ${menuButton("new", "Новая игра", started ? 'aria-haspopup="dialog"' : "")}
            ${started ? "" : menuButton("continue", "Продолжить", "disabled")}
            ${started ? menuButton("stats", "Статистика", 'aria-haspopup="dialog" aria-controls="scr-raid-stats"') : ""}
            ${menuButton("settings", "Настройки", 'aria-haspopup="dialog"')}
            ${menuButton("news", "Что нового", 'aria-controls="screen-news"')}
            ${menuButton("feedback", "Оставить отзыв", 'aria-haspopup="dialog" aria-controls="scr-feedback"')}
            ${menuButton("exit", "Выйти", 'aria-haspopup="dialog" aria-controls="scr-confirm-exit"')}
          </div>
        </div>
      </main>
      ${settingsDialog()}
      ${skillHotkeysDialog()}
      ${musicCreditsDialog()}
      ${feedbackDialog()}
      ${exitDialog()}
      ${started ? newGameDialog() + raidStatsDialog() : ""}`;

    const continueGame = () => {
      if (hasPrologue && S.data.prologuePending) DWR.showScreen("prologue");
      else if (hasWelcome && S.data.welcomePending) DWR.showScreen("welcome");
      else returnToCamp();
    };
    const startNew = () => {
      S.reset();
      S.data.started = true;
      S.data.welcomePending = hasWelcome;
      S.data.prologuePending = hasPrologue;
      S.save();
      continueGame();
    };

    const newButton = el.querySelector("#scr-btn-new");
    if (hasPrologue) {
      if (!started || S.data.prologuePending) preloadPrologue();
      else if (hasWelcome && S.data.welcomePending) preloadWelcome();
      if (started) newButton.addEventListener("click", preloadPrologue);
    }
    if (started) {
      el.querySelector("#scr-btn-continue").addEventListener("click", continueGame);
      bindDialog(el.querySelector("#scr-btn-stats"), el.querySelector("#scr-raid-stats"));
      const confirm = el.querySelector("#scr-confirm-new");
      bindDialog(newButton, confirm);
      confirm.querySelector("#scr-btn-confirm-yes").addEventListener("click", () => {
        confirm.close();
        startNew();
      });
    } else newButton.addEventListener("click", startNew);
    el.querySelector("#scr-btn-news").addEventListener("click", () => DWR.showScreen("news"));
    bindSettings(el);
    const feedback = el.querySelector("#scr-feedback");
    bindDialog(el.querySelector("#scr-btn-feedback"), feedback);
    feedback.querySelector("#scr-btn-feedback-open").addEventListener("click", () => feedback.close());
    bindExit(el);
  }

  function preloadWelcome() {
    if (!welcomeImage) {
      const image = new Image(1280, 720);
      image.alt = welcomeText;
      image.fetchPriority = "high";
      image.addEventListener("error", () => {
        welcomeImage = null;
        if (!image.isConnected) return;
        const message = document.createElement("p");
        message.className = "scr-comic-status";
        message.textContent = welcomeText;
        image.replaceWith(message);
      }, { once: true });
      image.src = "assets/backgrounds/guild-master-welcome.webp?v=1";
      welcomeImage = image;
    }
    return welcomeImage;
  }

  function preloadPrologue() {
    if (!prologueImage) {
      const image = new Image(1600, 1075);
      image.alt = "У доски заданий перед гильдией воин замечает объявление о награде за Лича. К нему подходят лучник и жрица. Жрица первой входит в гильдию, за ней идут лучник и воин.";
      image.fetchPriority = "high";
      image.addEventListener("error", () => { prologueImage = null; }, { once: true });
      image.src = "assets/backgrounds/guild-prologue.webp?v=7";
      prologueImage = image;
    }
    return prologueImage;
  }

  function renderIllustratedScreen(id, title, image, buttonLabel, onContinue) {
    const el = document.getElementById("screen-" + id);
    el.innerHTML = `
      <main class="scr-prologue" aria-label="${title}" tabindex="-1">
        <button class="btn btn-gold" type="button">${buttonLabel}</button>
      </main>`;
    const main = el.querySelector("main");
    if (image) {
      image.fetchPriority = "high";
      main.prepend(image);
    }
    el.querySelector("button").addEventListener("click", onContinue, { once: true });
    main.focus();
  }

  function renderWelcome() {
    renderIllustratedScreen("welcome", "Приветствие главы гильдии", preloadWelcome(), "Начать приключение", () => {
      S.data.welcomePending = false;
      S.save();
      returnToCamp();
    });
  }

  function renderPrologue() {
    const image = preloadPrologue();
    const welcomeNext = S.data.welcomePending && document.getElementById("screen-welcome");
    renderIllustratedScreen("prologue", "Вступление", image, welcomeNext ? "Далее" : "Начать приключение", () => {
      S.data.prologuePending = false;
      S.save();
      if (welcomeNext) DWR.showScreen("welcome");
      else returnToCamp();
    });
    // Приветствие подгружается сразу после комикса.
    if (welcomeNext) image.decode().then(preloadWelcome, preloadWelcome);
  }

  function renderLichBook() {
    const cached = DWR.Assets.img["lich-book-comic"];
    const image = cached?.naturalWidth ? cached : new Image();
    image.alt = "В развалинах церкви жрица поднимает книгу и открывает её. На левой странице руны, на правой — превращение мага в лича.";
    renderIllustratedScreen("lich-book", "Книга лича", image, "Далее", () => DWR.showScreen("game"));
    if (image === cached) return;
    image.addEventListener("error", () => {
      const status = document.createElement("p");
      status.className = "scr-comic-status";
      status.textContent = "Не удалось загрузить комикс.";
      image.replaceWith(status);
    }, { once: true });
    image.src = DWR.Assets.assetUrl("../backgrounds/lich-book-comic.webp");
  }

  const releaseDate = new Intl.DateTimeFormat("ru-RU", { dateStyle: "long", timeZone: "UTC" });

  function renderNews() {
    const el = document.getElementById("screen-news");
    const updates = [...DWR.RELEASE_NOTES].sort((a, b) => b.date.localeCompare(a.date));
    el.innerHTML = `
      <main class="scr-location scr-news">
        <header class="scr-statusbar">
          <h1 id="scr-news-title" class="scr-h2" tabindex="-1">Что нового</h1>
          <button type="button" id="scr-news-back" class="btn">Назад</button>
        </header>
        <ol class="scr-news-list" aria-labelledby="scr-news-title" tabindex="0">
          ${updates.map(({ date, title, changes }) => `
            <li class="scr-news-entry">
              <time datetime="${date}">${releaseDate.format(new Date(date))}</time>
              <div>
                <h2>${title}</h2>
                <ul>${changes.map(change => `<li>${change}</li>`).join("")}</ul>
              </div>
            </li>`).join("")}
        </ol>
      </main>`;
    const backToMenu = () => {
      DWR.showScreen("menu");
      document.getElementById("scr-btn-news").focus();
    };
    el.querySelector("#scr-news-back").addEventListener("click", backToMenu);
    el.querySelector(".scr-news").addEventListener("keydown", event => {
      if (event.key === "Escape") backToMenu();
    });
    el.querySelector("#scr-news-title").focus();
  }

  const raidNumbers = new Intl.NumberFormat("ru-RU");

  function raidDuration(seconds) {
    const total = Math.floor(seconds);
    const hours = Math.floor(total / 3600), minutes = Math.floor(total / 60) % 60;
    return `${hours ? `${raidNumbers.format(hours)} ч ` : ""}${hours || minutes ? `${minutes} мин ` : ""}${total % 60} с`;
  }

  function raidStatsDialog() {
    const stats = S.data.raidStats;
    const metric = (title, value, icon = "") => `
      <div><dt>${icon ? `<img src="assets/out/${icon}.png" alt="">` : ""}${title}</dt><dd>${value}</dd></div>`;
    const count = (title, value) => metric(title, raidNumbers.format(value));
    const locations = Object.entries(DWR.CONFIG.locations).filter(([id, location]) =>
      location.rooms.length && S.locationUnlocked(id));
    const rows = locations.map(([id, location]) => {
      const entry = stats.locations[id];
      const first = entry?.firstVictory != null ? `<strong>С ${raidNumbers.format(entry.firstVictory)}-й попытки</strong>`
        : S.locationCleared(id) ? 'Побеждён ранее<small>Число попыток неизвестно</small>' : 'Ещё не побеждён';
      const number = key => raidNumbers.format(entry?.[key] ?? 0);
      return `<tr>
        <th scope="row">${location.name}</th>
        <td>${number("attempts")}</td><td>${number("bossReached")}</td>
        <td class="scr-raid-first">${first}</td><td>${number("bossVictories")}</td>
        <td>${number("retreat")}</td><td>${number("wipe")}</td>
        <td>${entry?.bestBossSeconds != null ? raidDuration(entry.bestBossSeconds) : "—"}</td>
      </tr>`;
    }).join("");
    return `<dialog class="scr-dialog scr-raid-stats" id="scr-raid-stats" aria-labelledby="scr-raid-stats-title">
      <form method="dialog">
        <header class="scr-dialog-header">
          <h2 class="scr-h2" id="scr-raid-stats-title">Статистика</h2>
          <button class="btn scr-dialog-close" aria-label="Закрыть статистику" autofocus></button>
        </header>
        <dl class="scr-raid-totals">
          ${metric("Время в рейдах", raidDuration(stats.seconds))}
          ${metric("Заработано монет", raidNumbers.format(stats.coins), "coin")}
          ${metric("Заработано рун", raidNumbers.format(stats.runes), "rune")}
        </dl>
        <dl class="scr-raid-outcomes">
          ${count("Заходы", stats.starts)}${count("Завершено", stats.win)}${count("Отступления", stats.retreat)}
          ${count("Вайпы", stats.wipe)}
        </dl>
        <div class="scr-raid-table">
          <table>
            <caption>Прогресс по локациям</caption>
            <thead><tr>
              <th scope="col">Локация</th><th scope="col">Заходы</th><th scope="col">Дошли до босса</th>
              <th scope="col">Первая победа</th><th scope="col">Победы над боссом</th>
              <th scope="col">Отступления</th><th scope="col">Вайпы</th><th scope="col">Лучший бой</th>
            </tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
        ${stats.partial ? '<p class="scr-raid-note">Счётчики включают рейды с момента появления статистики.</p>' : ""}
      </form>
    </dialog>`;
  }

  function newGameDialog() {
    return `
      <dialog class="scr-dialog" id="scr-confirm-new" aria-labelledby="scr-confirm-title" aria-describedby="scr-confirm-description">
        <form method="dialog">
          <header class="scr-dialog-header">
            <h2 class="scr-h2" id="scr-confirm-title">Новая игра</h2>
            <button class="btn scr-dialog-close" aria-label="Закрыть подтверждение"></button>
          </header>
          <p class="scr-confirm-description" id="scr-confirm-description">Текущий прогресс будет перезаписан.</p>
          <footer class="scr-dialog-footer scr-confirm-actions">
            <button id="scr-btn-confirm-no" class="btn" autofocus>Отмена</button>
            <button id="scr-btn-confirm-yes" class="btn btn-gold" type="button">Начать заново</button>
          </footer>
        </form>
      </dialog>`;
  }

  function feedbackDialog() {
    return `
      <dialog class="scr-dialog" id="scr-feedback" aria-labelledby="scr-feedback-title" aria-describedby="scr-feedback-description">
        <form method="dialog">
          <header class="scr-dialog-header">
            <h2 class="scr-h2" id="scr-feedback-title">Оставить отзыв</h2>
            <button class="btn scr-dialog-close" aria-label="Закрыть окно отзыва"></button>
          </header>
          <p class="scr-confirm-description" id="scr-feedback-description">Поделитесь впечатлениями об игре. Опрос откроется в новой вкладке.</p>
          <footer class="scr-dialog-footer scr-confirm-actions">
            <button class="btn" autofocus>Отмена</button>
            <a id="scr-btn-feedback-open" class="btn btn-gold" href="https://forms.gle/oQGVLpw3C9i8bax58"
             >Перейти к опросу</a>
          </footer>
        </form>
      </dialog>`;
  }

  function exitDialog() {
    return `
      <dialog class="scr-dialog" id="scr-confirm-exit" aria-labelledby="scr-exit-title" aria-describedby="scr-exit-description">
        <form method="dialog">
          <header class="scr-dialog-header">
            <h2 class="scr-h2" id="scr-exit-title">Выход из игры</h2>
            <button class="btn scr-dialog-close" aria-label="Закрыть подтверждение выхода"></button>
          </header>
          <p class="scr-confirm-description" id="scr-exit-description" aria-live="polite">Закрыть игру?</p>
          <footer class="scr-dialog-footer scr-confirm-actions">
            <button id="scr-btn-exit-cancel" class="btn" autofocus>Отмена</button>
            <button id="scr-btn-exit-confirm" class="btn btn-gold" type="button">Выйти</button>
          </footer>
        </form>
      </dialog>`;
  }

  function settingsDialog() {
    const slider = (id, label) => {
      const value = S.data.settings[id];
      const percent = Math.round(value * 100) + "%";
      return `<div class="scr-slider-row">
        <label for="scr-${id}">${label}</label>
        <output for="scr-${id}" id="scr-${id}-val">${percent}</output>
        <input id="scr-${id}" type="range" min="0" max="1" step="0.05" value="${value}" aria-valuetext="${percent}">
      </div>`;
    };
    return `
      <dialog class="scr-dialog" id="scr-settings" aria-labelledby="scr-settings-title">
        <form method="dialog">
          <header class="scr-dialog-header">
            <h2 class="scr-h2" id="scr-settings-title">Настройки</h2>
            <button class="btn scr-dialog-close" aria-label="Закрыть настройки" autofocus></button>
          </header>
          <fieldset class="scr-volume">
            <legend>Громкость</legend>
            ${slider("music", "Музыка")}
            ${slider("sound", "Звуковые эффекты")}
          </fieldset>
          <div class="scr-settings-actions">
            <button class="btn" id="scr-btn-skill-hotkeys" type="button"
              aria-haspopup="dialog" aria-controls="scr-skill-hotkeys">Горячие клавиши</button>
            <button class="btn" id="scr-btn-music-credits" type="button"
              aria-haspopup="dialog" aria-controls="scr-music-credits">Авторы музыки</button>
          </div>
        </form>
      </dialog>`;
  }

  function skillHotkeysDialog() {
    const slots = S.data.settings.skillHotkeys.map((_, i) => `
      <li class="scr-hotkey-slot">
        <span>Слот ${i + 1}</span>
        <button class="btn scr-hotkey-key" type="button" aria-pressed="false"></button>
      </li>`).join("");
    return `
      <dialog class="scr-dialog scr-hotkeys" id="scr-skill-hotkeys" aria-labelledby="scr-hotkeys-title"
        aria-describedby="scr-hotkeys-help">
        <form method="dialog">
          <header class="scr-dialog-header">
            <h2 class="scr-h2" id="scr-hotkeys-title">Горячие клавиши</h2>
            <button class="btn scr-dialog-close" aria-label="Закрыть горячие клавиши"></button>
          </header>
          <p class="scr-hotkeys-help" id="scr-hotkeys-help">Выберите слот и нажмите клавишу.</p>
          <ol class="scr-hotkey-list">${slots}</ol>
          <div class="scr-hotkey-capture">
            <p class="scr-hotkey-status" role="status"></p>
            <button class="btn scr-hotkey-cancel" type="button" hidden>Отменить</button>
          </div>
          <footer class="scr-dialog-footer scr-hotkeys-footer">
            <button class="btn scr-hotkey-reset" type="button">Сбросить</button>
            <button class="btn btn-gold">Готово</button>
          </footer>
        </form>
      </dialog>`;
  }

  // Атрибуция из assets/out/music/CREDITS.txt доступна и при запуске игры без сервера.
  const musicCredits = [
    { title: "Medieval: Exploration", author: "RandomMind",
      url: "https://opengameart.org/content/medieval-exploration" },
    { title: "Whispers in the Fog", author: "Ruhinre",
      url: "https://opengameart.org/content/whispers-in-the-fog" },
    { title: "Cathedral in the forest (ambient loop)", author: "congusbongus",
      url: "https://opengameart.org/content/cathedral-in-the-forest-ambient-loop" },
    { title: "Forest Whisper Theme", author: "Cleyton Kauffman",
      url: "https://opengameart.org/content/forest-whisper-theme" },
    { title: "Determined Pursuit", author: "Emma_MA",
      url: "https://opengameart.org/node/70268" },
    { title: "Evening of Chaos", author: "© 2013 Kevin MacLeod (incompetech.com)",
      url: "https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1300041", license: "CC BY 4.0" }
  ];
  const musicLicenses = {
    "CC0 1.0": "https://creativecommons.org/publicdomain/zero/1.0/",
    "CC BY 4.0": "https://creativecommons.org/licenses/by/4.0/"
  };

  function musicCreditsDialog() {
    const tracks = musicCredits.map(({ title, author, url, license = "CC0 1.0" }) => `
      <li class="scr-music-track">
        <div>
          <strong>${title}</strong>
          <div class="scr-music-attribution">${author} ·
            <a href="${musicLicenses[license]}">${license}</a>
          </div>
        </div>
        <button class="btn scr-copy-track" type="button" data-url="${url}"
          aria-label="Скопировать ссылку на ${title}" title="Скопировать ссылку">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"
            stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <rect x="8" y="8" width="12" height="12" rx="2"/>
            <path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>
          </svg>
        </button>
      </li>`).join("");
    return `
      <dialog class="scr-dialog scr-music-credits" id="scr-music-credits" aria-labelledby="scr-music-credits-title"
        aria-describedby="scr-music-credits-description">
        <form method="dialog">
          <header class="scr-dialog-header">
            <h2 class="scr-h2" id="scr-music-credits-title">Авторы музыки</h2>
            <button class="btn scr-dialog-close" aria-label="Закрыть авторов музыки" autofocus></button>
          </header>
          <p class="scr-music-description" id="scr-music-credits-description">Треки из игры и ссылки на оригиналы.</p>
          <ul class="scr-music-track-list">${tracks}</ul>
          <input class="scr-music-copy-field" type="text" aria-label="Ссылка на оригинал трека" readonly hidden>
          <footer class="scr-dialog-footer scr-music-credits-footer">
            <p class="scr-music-copy-status" role="status"></p>
            <button class="btn btn-gold">Готово</button>
          </footer>
        </form>
      </dialog>`;
  }

  function bindDialog(trigger, dialog) {
    trigger.addEventListener("click", () => dialog.showModal());
    bindDialogBackdrop(dialog);
  }

  function bindExit(menu) {
    const dialog = menu.querySelector("#scr-confirm-exit");
    const confirm = dialog.querySelector("#scr-btn-exit-confirm");
    bindDialog(menu.querySelector("#scr-btn-exit"), dialog);
    confirm.addEventListener("click", async () => {
      const app = window.Capacitor?.Plugins?.RaidApp;
      if (app) {
        await app.exit();
        dialog.close();
      } else {
        window.close();
      }
    });
  }

  function bindDialogBackdrop(dialog) {
    let pressedBackdrop = false;
    dialog.addEventListener("pointerdown", e => { pressedBackdrop = e.target === dialog; });
    dialog.addEventListener("click", e => {
      if (pressedBackdrop && e.target === dialog) dialog.close();
    });
  }

  function bindSettings(menu) {
    const el = menu.querySelector("#scr-settings");
    bindDialog(menu.querySelector("#scr-btn-settings"), el);
    bindSkillHotkeys(el.querySelector("#scr-btn-skill-hotkeys"), menu.querySelector("#scr-skill-hotkeys"));
    bindMusicCredits(el.querySelector("#scr-btn-music-credits"), menu.querySelector("#scr-music-credits"));
    for (const key of ["music", "sound"]) {
      const inp = el.querySelector("#scr-" + key);
      const output = el.querySelector("#scr-" + key + "-val");
      inp.addEventListener("input", () => {
        S.data.settings[key] = inp.valueAsNumber;
        const percent = Math.round(inp.valueAsNumber * 100) + "%";
        output.value = percent;
        inp.setAttribute("aria-valuetext", percent);
        DWR.Audio.setVolumes(S.data.settings);
        S.save();
      });
      if (key === "sound") inp.addEventListener("change", () => DWR.Audio.play("ui"));
    }
  }

  function bindMusicCredits(trigger, dialog) {
    const status = dialog.querySelector(".scr-music-copy-status");
    const field = dialog.querySelector(".scr-music-copy-field");
    bindDialog(trigger, dialog);
    for (const button of dialog.querySelectorAll(".scr-copy-track")) {
      button.addEventListener("click", async () => {
        const url = button.dataset.url;
        try {
          await navigator.clipboard.writeText(url);
          field.hidden = true;
          status.textContent = "Ссылка скопирована.";
        } catch {
          field.value = url;
          field.hidden = false;
          field.focus();
          field.select();
          status.textContent = "Скопируйте выделенную ссылку вручную.";
        }
      });
    }
    dialog.addEventListener("close", () => {
      field.hidden = true;
      status.textContent = "";
    });
  }

  function bindSkillHotkeys(trigger, dialog) {
    const buttons = Array.from(dialog.querySelectorAll(".scr-hotkey-key"));
    const status = dialog.querySelector(".scr-hotkey-status");
    const cancel = dialog.querySelector(".scr-hotkey-cancel");
    let activeSlot = null;
    let capturedCode = null;

    function updateSlots(message = "") {
      const hotkeys = S.data.settings.skillHotkeys;
      buttons.forEach((button, i) => {
        const waiting = i === activeSlot;
        button.textContent = waiting ? "…" : hotkeys[i].label;
        button.title = waiting ? "Нажмите клавишу" : hotkeys[i].label;
        button.setAttribute("aria-label", `Слот ${i + 1}. ${waiting ? "Нажмите клавишу" : hotkeys[i].label}`);
        button.setAttribute("aria-pressed", String(waiting));
      });
      cancel.hidden = activeSlot === null;
      status.textContent = message;
    }

    bindDialog(trigger, dialog);
    buttons.forEach((button, i) => button.addEventListener("click", () => {
      activeSlot = activeSlot === i ? null : i;
      updateSlots(activeSlot === null ? "" : `Новая клавиша для слота ${i + 1}`);
    }));
    cancel.addEventListener("click", () => {
      buttons[activeSlot].focus();
      activeSlot = null;
      updateSlots();
    });
    dialog.querySelector(".scr-hotkey-reset").addEventListener("click", () => {
      activeSlot = null;
      S.resetSkillHotkeys();
      updateSlots("Восстановлены клавиши по умолчанию.");
    });
    dialog.addEventListener("keydown", event => {
      if (activeSlot === null && (!event.repeat || !capturedCode)) return;
      const key = DWR.Input.readSkillKey(event);
      if (activeSlot === null && key?.code !== capturedCode) return;
      event.preventDefault();
      if (event.repeat || event.isComposing || !key) return;
      capturedCode = key.code;
      const slot = activeSlot;
      const swapped = S.setSkillHotkey(slot, key);
      activeSlot = null;
      updateSlots(swapped === -1 ? `Слот ${slot + 1} использует ${key.label}.`
        : `Слоты ${slot + 1} и ${swapped + 1} поменялись клавишами.`);
    });
    dialog.addEventListener("keyup", event => {
      if (capturedCode && DWR.Input.readSkillKey(event)?.code === capturedCode) capturedCode = null;
    });
    dialog.addEventListener("close", () => {
      activeSlot = capturedCode = null;
      updateSlots();
    });
    updateSlots();
  }

  // ---------- Экран: выбор локации ----------
  function returnToCamp() {
    selectedLocation = null;
    DWR.showScreen("location");
  }

  function demoDialog() {
    return `
      <dialog class="scr-dialog scr-demo-dialog" id="scr-demo-message" aria-labelledby="scr-demo-title" aria-describedby="scr-demo-description">
        <form method="dialog">
          <header class="scr-dialog-header">
            <h2 class="scr-h2" id="scr-demo-title">Спасибо, что сыграли в демо!</h2>
            <button class="btn scr-dialog-close" aria-label="Закрыть благодарность"></button>
          </header>
          <p id="scr-demo-description">Следующая локация скоро будет готова.</p>
        </form>
      </dialog>`;
  }

  const lichDiaryRunes = [
    { image: "lich-diary-runes.webp", title: "Запись мага", alt: "Обе страницы дневника исписаны рунами." },
    { image: "lich-ritual-runes.webp", title: "Ритуал становления личом",
      alt: "Слева руны. Справа три рисунка, на которых маг с амулетом превращается в лича." }
  ];
  const lichDiaryTranslation = [
    { image: "lich-diary-translated.webp", title: "Запись мага",
      alt: "Маг заключил свою душу в амулет. Если разбить амулет, Лича снова можно убить." },
    { image: "lich-ritual-translated.webp", title: "Ритуал становления личом",
      alt: "Маг замыкает круг рун, прижимает амулет к груди и заключает в нём душу. Три рисунка показывают его превращение в лича." }
  ];
  const lichBattlePlan = { image: "lich-diary-battle-plan.webp", title: "План боя",
    alt: "На привале жрица показывает амулет в дневнике. Отряд намечает удар, когда Лич откроет портал, и собирается в путь." };
  const lichDiaryScenes = new Map([
    ["priestess", { image: "lich-diary-priestess-thoughts.webp", title: "Мысли жрицы",
      alt: "Жрица читает ритуал у костра, представляет свою руку костяной и прикрывает дневник." }],
    ["victory", lichBattlePlan],
    ["fear", lichBattlePlan]
  ]);

  function lichDiaryDialog() {
    return `
      <dialog class="scr-dialog scr-lich-diary" id="scr-lich-diary" aria-labelledby="scr-lich-diary-title">
        <form method="dialog">
          <header class="scr-dialog-header">
            <h2 class="scr-h2" id="scr-lich-diary-title">Дневник лича</h2>
            <button class="btn scr-dialog-close" aria-label="Закрыть дневник" autofocus></button>
          </header>
          <img class="scr-lich-diary-page" width="1536" height="1024" alt="">
          <footer class="scr-dialog-footer">
            <button class="btn scr-lich-diary-prev" type="button" aria-label="Предыдущая страница"><span aria-hidden="true">←</span></button>
            <span class="scr-lich-diary-caption" aria-live="polite"></span>
            <button class="btn scr-lich-diary-next" type="button" aria-label="Следующая страница"><span aria-hidden="true">→</span></button>
          </footer>
        </form>
      </dialog>`;
  }

  function bindLichDiary(el) {
    const trigger = el.querySelector(".scr-lich-diary-trigger");
    const dialog = el.querySelector("#scr-lich-diary");
    const image = dialog.querySelector(".scr-lich-diary-page");
    const caption = dialog.querySelector(".scr-lich-diary-caption");
    const prev = dialog.querySelector(".scr-lich-diary-prev");
    const next = dialog.querySelector(".scr-lich-diary-next");
    let pages = lichDiaryRunes;
    let index = 0;

    function showPage(pageIndex) {
      index = pageIndex;
      const active = document.activeElement;
      const page = pages[index];
      image.alt = page.alt;
      image.src = "assets/backgrounds/" + page.image;
      caption.textContent = page.title;
      prev.disabled = index === 0;
      next.disabled = index === pages.length - 1;
      if (active === prev && prev.disabled) next.focus();
      if (active === next && next.disabled) prev.focus();
    }

    trigger.addEventListener("click", () => {
      const { lichDiaryDeciphered, lichFinalRoute } = S.data;
      pages = lichDiaryRunes;
      if (lichDiaryDeciphered) {
        const scene = lichDiaryScenes.get(lichFinalRoute);
        pages = scene ? [...lichDiaryTranslation, scene] : lichDiaryTranslation;
      }
      showPage(0);
      dialog.showModal();
    });
    prev.addEventListener("click", () => showPage(index - 1));
    next.addEventListener("click", () => showPage(index + 1));
    dialog.addEventListener("keydown", e => {
      if (e.key === "ArrowLeft" && !prev.disabled) prev.click();
      else if (e.key === "ArrowRight" && !next.disabled) next.click();
      else return;
      e.preventDefault();
    });
    bindDialogBackdrop(dialog);
  }

  function showDemoMessage(el) {
    const dialog = el.querySelector("#scr-demo-message");
    if (!dialog) return;
    el.querySelector(".scr-carousel-prev").focus();
    dialog.showModal();
  }

  function renderLocation(direction = 0) {
    const el = document.getElementById("screen-location");
    if (!el) return;
    const locations = DWR.CONFIG.locations;
    const unlocked = Object.keys(locations).filter(S.locationUnlocked);
    const playable = unlocked.filter(id => locations[id].rooms.length);
    const diaryUnlocked = S.locationCleared("swamp");
    const id = unlocked.includes(selectedLocation) ? selectedLocation
      : playable.find(id => !S.locationCleared(id)) ?? (diaryUnlocked ? "demoPreview" : playable.at(-1));
    selectedLocation = id;
    const location = locations[id];
    const index = unlocked.indexOf(id);
    const left = index > 0, right = index + 1 < unlocked.length;
    const treasure = S.treasureAvailable(id);
    const room = DWR.CONFIG.rooms[location.rooms[0]];
    const isPreview = !!location.previewArt;
    const hasDiary = id === "demoPreview" && diaryUnlocked;
    const art = location.previewArt ?? DWR.Assets.roomUrl(room);
    const cleared = S.locationCleared(id);
    const stats = S.stats(), panel = S.data.panel;
    const potions = S.hasSkill("potion") && panel.includes("potion") ? stats.potionStock : 0;
    const bombs = panel.includes("bomb") ? S.bombStock(stats) : 0;
    const noiseBombs = panel.includes("noiseBomb") ? S.bombStock(stats, "noiseBomb") : 0;
    const arrow = (side, label, enabled) => `
      <button class="btn scr-carousel-arrow scr-carousel-${side}" aria-label="${label}" ${enabled ? "" : "disabled"}>
        <span aria-hidden="true"></span>
      </button>`;
    el.innerHTML = `
      <main class="scr-location scr-camp">
        <header class="scr-statusbar">
          <h2 class="scr-h2">Подготовка к рейду</h2>
          <div class="scr-status-info">
            <span><img src="assets/out/coin.png" alt=""> <b>${S.data.coins}</b> монет</span>
            <span class="scr-camp-runes" title="Руны навыков"><img src="assets/out/rune.png" alt="">Руны <b>${S.data.runes}</b></span>
            ${potions > 0 ? `<span class="scr-camp-potions"><img src="${DWR.Assets.iconUrl("potion")}" alt="">Зелья <b>${potions}</b></span>` : ""}
            ${bombs > 0 ? `<span><img src="${DWR.Assets.iconUrl("bomb")}" alt="">Бомбы <b>${bombs}</b></span>` : ""}
            ${noiseBombs > 0 ? `<span><img src="${DWR.Assets.iconUrl("noiseBomb")}" alt="">Шумовые бомбы <b>${noiseBombs}</b></span>` : ""}
            <button id="scr-btn-menu" class="btn">Меню</button>
          </div>
        </header>
        <div class="scr-raid-grid">
          <section class="scr-carousel" aria-label="Выбор локации">
            <div class="scr-card-location${isPreview ? " scr-card-preview" : ""}">
              <img class="scr-carousel-art${direction ? " scr-art-enter" : ""}" src="${art}" alt="${isPreview ? "Герои на привале у костра" : ""}">
              ${hasDiary ? `<div class="scr-lich-diary-hotspot">
                <button class="scr-lich-diary-trigger" type="button" aria-haspopup="dialog" aria-controls="scr-lich-diary" aria-label="Открыть дневник лича"></button>
              </div>` : ""}
              <div class="scr-carousel-info">
                <h3>${location.name}</h3>
                ${hasDiary ? "" : `<p class="scr-location-meta${cleared ? " scr-location-cleared" : ""}">${cleared ? "Пройдена" : "Не пройдена"}</p>`}
                ${isPreview ? "" : `<div class="scr-location-buttons">
                  <button class="btn btn-gold" id="scr-btn-fight">В бой</button>
                  ${treasure ? '<button class="btn" id="scr-btn-treasure">Сокровищница</button>' : ""}
                </div>`}
              </div>
              ${arrow("prev", "Предыдущая локация", left)}
              ${arrow("next", "Следующая локация", right)}
            </div>
          </section>
          <section class="scr-party" aria-label="Герои и подготовка">
            <div class="scr-party-roster">
              ${DWR.CONFIG.heroOrder.map(id => `
                <div class="scr-hero">
                  <div class="scr-portrait"><img src="${DWR.Assets.portraitUrl(id)}" alt=""></div>
                  <div><strong>${DWR.CONFIG.heroes[id].name}</strong><span>${roles[id]}</span></div>
                </div>`).join("")}
            </div>
            <div class="scr-party-actions">
              ${menuButton("upgrade", "Прокачка")}
              ${menuButton("panel", "Панель навыков")}
              ${menuButton("bestiary", "Бестиарий")}
            </div>
          </section>
        </div>
      </main>
      ${hasDiary ? lichDiaryDialog() : isPreview ? demoDialog() : ""}`;

    el.querySelector("#scr-btn-menu").addEventListener("click", () => DWR.showScreen("menu"));
    if (hasDiary) bindLichDiary(el);
    else if (isPreview) bindDialogBackdrop(el.querySelector("#scr-demo-message"));
    function select(step) {
      const target = unlocked[index + step];
      if (!target) return;
      selectedLocation = target;
      renderLocation(step);
      const button = el.querySelector(step > 0 ? ".scr-carousel-next" : ".scr-carousel-prev");
      (button.disabled ? el.querySelector(step > 0 ? ".scr-carousel-prev" : ".scr-carousel-next") : button).focus();
      showDemoMessage(el);
    }
    el.querySelector(".scr-carousel-prev").addEventListener("click", () => select(-1));
    el.querySelector(".scr-carousel-next").addEventListener("click", () => select(1));
    el.querySelector(".scr-carousel").addEventListener("keydown", e => {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      e.preventDefault();
      select(e.key === "ArrowLeft" ? -1 : 1);
    });
    el.querySelector("#scr-btn-fight")?.addEventListener("click", () => DWR.startRun(id));
    el.querySelector("#scr-btn-treasure")?.addEventListener("click", () => DWR.startRun(id, true));
    el.querySelector("#scr-btn-upgrade").addEventListener("click", () => DWR.showScreen("upgrade"));
    el.querySelector("#scr-btn-panel").addEventListener("click", () => DWR.showScreen("panel"));
    el.querySelector("#scr-btn-bestiary").addEventListener("click", () => DWR.showScreen("bestiary"));
    DWR.Assets.preloadLocation(id);
  }

  // ---------- Экран: итоги забега ----------
  const combatNumbers = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 1 });
  const heroAttacks = { sword: "Автоатака мечом", arrow: "Автовыстрел из лука" };
  const enemyAttacks = {
    melee: "Удар в ближнем бою", enemy: "Удар в ближнем бою", enemyArrow: "Выстрел из лука",
    necroticOrb: "Шар некротической энергии", necroticBeam: "Некротический луч",
    firebolt: "Огненный болт", bite: "Укус", claw: "Удар когтями", clawWave: "Волна от удара когтями",
    axe: "Удар топором", smash: "Удар по земле", hammer: "Удар молотом", stunStrike: "Оглушающий удар молотом",
    swampMark: "Печать могилы", swampVolley: "Погребальный залп", swampReflect: "Отражённый урон", swampSmash: "Сокрушающий удар",
    dryadSpore: "Бросок спор", dryadPoison: "Отравление спорами", dryadVines: "Опутывающие лианы",
    sealBeam: "Некротический луч смотрителя", sealDeathBurst: "Взрыв смотрителя", sentinelFist: "Удар кулаком",
    sentinelDischarge: "Разряд при пробитии брони", sentinelBreath: "Огненное дыхание дозорного",
    silverSentinelSword: "Удар руническим мечом", silverSentinelBeam: "Энергетический луч",
    silverSentinelDischarge: "Разряд при пробитии брони",
    riftBoulder: "Бросок валуна", riftFireball: "Огненный шар элементаля",
    dragonPaw: "Удар лапой", dragonBreath: "Огненное дыхание"
  };
  const skillName = id => DWR.CONFIG.skills[id]?.name ?? heroAttacks[id] ?? id;
  const combatNumber = value => combatNumbers.format(value);

  function combatHeroCard(id, reports, selected) {
    const damage = new Map(), healing = new Map();
    let given = 0, received = 0, potion = 0, death = null, alreadyFallen = false;
    for (const [index, report] of reports.entries()) {
      const hero = report.heroes[id];
      if (selected !== -1 && index !== selected) {
        if (index < selected && hero.death) alreadyFallen = true;
        continue;
      }
      for (const [skill, amount] of Object.entries(hero.damage)) {
        const total = damage.get(skill) ?? { health: 0, armor: 0 };
        total.health += amount.health;
        total.armor += amount.armor;
        damage.set(skill, total);
      }
      for (const [skill, amount] of Object.entries(hero.healing)) {
        given += amount;
        healing.set(skill, (healing.get(skill) ?? 0) + amount);
      }
      received += hero.healingReceived;
      potion += hero.potionHealing;
      if (hero.death) death = { ...hero.death, room: index + 1 };
    }

    const list = entries => entries.length ? `<dl class="scr-stats-list">${entries.join("")}</dl>`
      : '<p class="scr-stats-empty">—</p>';
    const row = (label, value, detail = false) => {
      const attr = detail ? ' class="scr-stats-detail"' : "";
      return `<dt${attr}>${label}</dt><dd${attr}>${value}</dd>`;
    };
    const damageRows = [...damage].sort((a, b) => (b[1].health + b[1].armor) - (a[1].health + a[1].armor))
      .map(([skill, amount]) => row(skillName(skill), `${combatNumber(amount.health)} ОЗ`) +
        (amount.armor ? row("По броне", `+ ${combatNumber(amount.armor)}`, true) : ""));
    const healingRows = [...healing]
      .map(([skill, amount]) => row(skillName(skill), `${combatNumber(amount)} ОЗ`));
    const attacker = DWR.CONFIG.enemies[death?.enemy]?.name ?? "Неизвестный источник";
    const cause = DWR.CONFIG.effects[death?.ability]?.name ?? enemyAttacks[death?.ability] ?? "Урон";
    const redirected = death?.redirectedFrom
      ? `<small>Урон перенаправлен с героя «${DWR.CONFIG.heroes[death.redirectedFrom].name}»</small>` : "";
    return `
      <section class="scr-stats-hero">
        <h3>${DWR.CONFIG.heroes[id].name}</h3>
        <h4>Нанесено урона</h4>
        ${list(damageRows)}
        <h4 class="scr-stats-summary"><span>Лечение отряда</span><b>${combatNumber(given)} ОЗ</b></h4>
        ${healingRows.length ? list(healingRows) : ""}
        <dl class="scr-stats-list scr-stats-received">
          ${row("Восстановлено герою", `<b>${combatNumber(received)} ОЗ</b>`)}
          ${potion ? row("Из зелий", `${combatNumber(potion)} ОЗ`, true) : ""}
        </dl>
        ${death
          ? `<p class="scr-stats-death"><strong>Убийца — ${attacker}</strong><small>${cause}${selected === -1 ? ` · Комната ${death.room}` : ""}</small>${redirected}</p>`
          : `<p class="scr-stats-survived">${alreadyFallen ? "Пал в предыдущей комнате" : "Остался в строю"}</p>`}
      </section>`;
  }

  function combatDialog(reports) {
    const options = reports.map(({ roomIndex }, index) => {
      const room = DWR.CONFIG.rooms[roomIndex];
      const name = room.chest ? "Сундук" : room.boss ? "Босс" : "";
      return `<option value="${index}">Комната ${index + 1}${name ? ` · ${name}` : ""}</option>`;
    }).join("");
    return `<dialog class="scr-dialog scr-stats-dialog" id="scr-combat-stats" aria-labelledby="scr-stats-title">
      <form method="dialog">
        <header class="scr-dialog-header">
          <h2 class="scr-h2" id="scr-stats-title">Статистика боя</h2>
          <button class="btn scr-dialog-close" aria-label="Закрыть статистику" autofocus></button>
        </header>
        ${reports.length > 1 ? `<label class="scr-stats-filter">Отчёт
          <select><option value="-1">Весь рейд</option>${options}</select>
        </label>` : ""}
        <div class="scr-stats-party"></div>
      </form>
    </dialog>`;
  }

  function bindCombatStats(page, reports) {
    const trigger = page.querySelector("#scr-btn-combat-stats");
    const dialog = page.querySelector("#scr-combat-stats");
    const select = dialog.querySelector("select");
    const roster = dialog.querySelector(".scr-stats-party");
    const draw = () => {
      const selected = Number(select?.value ?? -1);
      roster.innerHTML = DWR.CONFIG.heroOrder.map(id => combatHeroCard(id, reports, selected)).join("");
    };
    // Оставляем кнопку видимой под модальным окном. Второй клик по ней попадает на фон и закрывает отчёт.
    const position = () => {
      dialog.style.setProperty("--stats-bottom", (innerHeight - trigger.getBoundingClientRect().top + 10) + "px");
    };
    bindDialogBackdrop(dialog);
    trigger.addEventListener("click", () => {
      position();
      draw();
      dialog.showModal();
      trigger.setAttribute("aria-expanded", "true");
      addEventListener("resize", position);
    });
    dialog.addEventListener("close", () => {
      trigger.setAttribute("aria-expanded", "false");
      removeEventListener("resize", position);
    });
    select?.addEventListener("change", draw);
  }

  function renderResults(result) {
    const el = document.getElementById("screen-results");
    if (!el) return;
    const titles = { win: "Победа!", wipe: "Отряд пал…", retreat: "Отступление", explored: "Отряд дошёл до зала награды" };
    const reason = result?.reason || "retreat";
    const title = result?.treasureOnly && reason === "win" ? "Награда получена" : titles[result?.reason] || "Забег завершён";
    const { coins = 0, runes = 0, victoryTrophies = 0, roomsCleared = 0, roomsTotal = 0, roomId = 1, location = "dungeon",
      party = [], combatReports = [] } = result || {};
    const locations = DWR.CONFIG.locations;
    const nextId = Object.keys(locations).find(id => locations[id].unlockAfter === location);
    const showNext = reason === "win" && locations[location].continueOnWin && S.locationUnlocked(nextId);
    const room = DWR.CONFIG.rooms.find(room => room.id === roomId) ?? { id: roomId };
    const roster = party.map(({ id, hp, maxHp, alive }) => `
      <div class="scr-result-hero${alive ? "" : " scr-result-fallen"}">
        <div class="scr-portrait"><img src="${DWR.Assets.portraitUrl(id)}" alt=""></div>
        <div><strong>${DWR.CONFIG.heroes[id].name}</strong><span>${alive ? Math.ceil(hp) + " / " + maxHp + " ОЗ" : "Пал в бою"}</span></div>
      </div>`).join("");
    el.innerHTML = `
      <main class="scr-location scr-results-page">
        <header class="scr-statusbar"><h2 class="scr-h2">Итоги рейда</h2></header>
        <section class="scr-result-art">
          <img src="${DWR.Assets.roomUrl(room)}" alt="">
          <div>
            <div class="scr-location-meta">${DWR.CONFIG.locations[location].name}</div>
            <h3 class="scr-results-title scr-results-${reason}">${title}</h3>
          </div>
        </section>
        <footer class="scr-report">
          ${roomsTotal > 0 ? `<div class="scr-report-progress">
            <label for="raid-progress">Пройдено комнат</label><strong>${roomsCleared} / ${roomsTotal}</strong>
            <progress id="raid-progress" value="${roomsCleared}" max="${roomsTotal}"></progress>
          </div>` : ""}
          <div class="scr-results-rewards">
            <div><img src="assets/out/coin.png" alt=""><span><b>${coins}</b>Монеты</span></div>
            <div class="scr-result-runes"><img src="assets/out/rune.png" alt=""><span><b>${runes}</b>Руны</span></div>
            ${victoryTrophies > 0 ? `<small class="scr-result-trophies">«Трофеи победителя» +${raidNumbers.format(victoryTrophies)}</small>` : ""}
          </div>
          <div class="scr-result-roster" aria-label="Состояние отряда">${roster}</div>
          <div class="scr-result-actions">
            ${result ? '<button id="scr-btn-combat-stats" class="btn" aria-haspopup="dialog" aria-controls="scr-combat-stats" aria-expanded="false">Статистика боя</button>' : ""}
            <button id="scr-btn-to-location" class="btn btn-gold">${showNext ? "К следующей локации" : "К подготовке"}</button>
          </div>
        </footer>
      </main>
      ${result ? combatDialog(combatReports) : ""}`;
    if (result) bindCombatStats(el, combatReports);
    el.querySelector("#scr-btn-to-location").addEventListener("click", () => {
      if (!showNext) return returnToCamp();
      selectedLocation = nextId;
      DWR.showScreen("location");
      showDemoMessage(document.getElementById("screen-location"));
    });
  }

  // ---------- Публичный API ----------
  return {
    waitForIntro() {
      return (prologueImage ?? welcomeImage)?.decode().catch(() => {});
    },
    redraw() {
      switch (DWR.currentScreen()) {
        case "menu": return renderMenu();
        case "welcome": return renderWelcome();
        case "prologue": return renderPrologue();
        case "lich-book": return renderLichBook();
        case "news": return renderNews();
        case "location": return renderLocation();
        case "results": if (!resultsFilled) renderResults(null);
      }
    },
    showResults(result) {
      resultsFilled = true;
      renderResults(result);
    }
  };
})();
