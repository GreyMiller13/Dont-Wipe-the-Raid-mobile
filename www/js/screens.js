// DWR :: screens.js — DOM-экраны: меню, вступление, журнал обновлений, настройки, подготовка к рейду, итоги.
// Контракт: DWR.Screens.redraw(), DWR.Screens.showResults(r).
"use strict";
window.DWR = window.DWR || {};

DWR.Screens = (function () {

  let pendingResult = null;    // первый показ отрисует заглушку, затем showResults передаёт результат рейда
  let welcomeImage = null;
  let prologueImage = null;
  let menuProfileId = null;

  const S = DWR.State;
  const roles = { warrior: "Защита", priest: "Лечение", ranger: "Дальний бой" };
  const welcomeText = "Добро пожаловать, глава рейда! " +
    "За годы в гильдии я принял немало отчётов. В одних последняя дверь вела к победе. В других она была просто одной дверью лишней. " +
    "Твоя задача — вести отряд в бой и вовремя решать, когда пора отступить. Доверь героям применение навыков в авторежиме или командуй сам. " +
    "Когда вернёшься, я выслушаю твой отчёт. Что в нём будет, зависит от тебя. Удачи в рейде!";

  const menuIconUrl = id => DWR.Assets.assetUrl("menu-" + id + ".png");
  const menuButton = (id, label, attrs = "", priority = "auto") => `
    <button id="scr-btn-${id}" class="btn" ${attrs}>
      ${["stats", "news", "feedback", "profile", "trailer"].includes(id) ? `<span class="scr-menu-icon scr-menu-${id}-icon" aria-hidden="true"></span>`
        : `<img fetchpriority="${priority}" src="${menuIconUrl(id)}" alt="">`}${label}
    </button>`;

  function updateSaveIndicator() {
    const button = document.getElementById("scr-btn-profile");
    if (!button) return;
    const profile = DWR.CloudProfile;
    const mode = profile.saveMode;
    const labels = {
      guest: "Прогресс хранится только на этом устройстве",
      cloud: profile.localServer ? "Прогресс сохранён в тестовом профиле" : "Прогресс сохранён в облаке",
      pending: "Идёт синхронизация прогресса…",
      error: "Ошибка синхронизации. Откройте профиль."
    };
    button.dataset.mode = mode;
    button.querySelector("#scr-save-indicator").textContent = labels[mode];
  }

  // ---------- Экран: главное меню ----------
  function renderMenu() {
    const el = document.getElementById("screen-menu");
    if (!el) return;
    const started = S.data.started === true;
    menuProfileId = DWR.CloudProfile?.profileId ?? null;
    const cloud = menuProfileId ? DWR.CloudProfile : null;
    const confirmNew = started || Boolean(cloud);
    const hasPrologue = Boolean(document.getElementById("screen-prologue"));
    const hasWelcome = hasPrologue && Boolean(document.getElementById("screen-welcome"));
    el.innerHTML = `
      <main class="scr-cover">
        <div class="scr-cover-copy">
          <h1 class="scr-title"><span>Don't Wipe</span> <span>the Raid</span></h1>
          <p class="scr-intro">Веди отряд в бой. Вернись с победой. И снова в рейд.</p>
          <div class="scr-menu-actions">
            ${started ? menuButton("continue", "Продолжить") : ""}
            ${menuButton("new", "Новая игра", `aria-haspopup="dialog" aria-controls="${cloud ? "scr-confirm-new" : "scr-profile"}"`)}
            ${menuButton("trailer", "Трейлер", 'aria-haspopup="dialog"')}
          </div>
        </div>
        <div class="scr-menu-footer">
          <div class="scr-menu-utilities">
            ${started ? menuButton("stats", "Статистика", 'aria-haspopup="dialog" aria-controls="scr-raid-stats"') : ""}
            ${menuButton("settings", "Настройки", 'aria-haspopup="dialog"')}
            ${menuButton("profile", 'Профиль<span id="scr-save-indicator" role="tooltip"></span>',
              'aria-label="Профиль" aria-describedby="scr-save-indicator" aria-haspopup="dialog" aria-controls="scr-profile"')}
          </div>
          <div class="scr-menu-utilities">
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
      ${confirmNew ? newGameDialog(Boolean(cloud), started) : ""}
      ${started ? raidStatsDialog() : ""}`;

    const coverArt = document.getElementById("menu-cover-preload");
    if (coverArt) el.querySelector(".scr-cover").style.setProperty("--scr-cover-art", `url("${coverArt.href}")`);

    const continueGame = () => {
      if (hasPrologue && S.data.prologuePending) DWR.showScreen("prologue");
      else if (hasWelcome && S.data.welcomePending) DWR.showScreen("welcome");
      else returnToPreparation();
    };
    const flags = { started: true, welcomePending: hasWelcome, prologuePending: hasPrologue };
    const startLocalGame = () => {
      S.restore(S.newGameData(flags));
      S.save();
      continueGame();
    };

    const newButton = el.querySelector("#scr-btn-new");
    if (hasPrologue) newButton.addEventListener("click", () => preloadPrologue("low"));
    if (started) {
      el.querySelector("#scr-btn-continue").addEventListener("click", continueGame);
      bindDialog(el.querySelector("#scr-btn-stats"), el.querySelector("#scr-raid-stats"));
    }
    const confirmDialog = el.querySelector("#scr-confirm-new");
    if (confirmNew) bindNewGame(cloud ? newButton : null, confirmDialog, cloud, flags, cloud ? continueGame : startLocalGame);
    if (!cloud) newButton.addEventListener("click", () => DWR.ProfileDialog.offer({
      flags, continueGame,
      playGuest: () => started ? confirmDialog.showModal() : startLocalGame()
    }));
    el.querySelector("#scr-btn-trailer").addEventListener("click", showTrailer);
    el.querySelector("#scr-btn-news").addEventListener("click", () => DWR.showScreen("news"));
    bindSettings(el);
    DWR.ProfileDialog.bind(el.querySelector("#scr-btn-profile"));
    updateSaveIndicator();
    const feedback = el.querySelector("#scr-feedback");
    bindDialog(el.querySelector("#scr-btn-feedback"), feedback);
    feedback.querySelector("#scr-btn-feedback-open").addEventListener("click", () => feedback.close());
    bindExit(el);
  }

  document.addEventListener("cloudprofilechange", event => {
    if (DWR.currentScreen?.() !== "menu") return;
    updateSaveIndicator();
    if (!event.detail?.progressChanged && (DWR.CloudProfile?.profileId ?? null) === menuProfileId) return;
    if (document.querySelector('#scr-confirm-new[aria-busy="true"]')) return;
    renderMenu();
    preloadNextScreen();
  });

  function preloadNextScreen() {
    if (DWR.currentScreen() !== "menu") return;
    const hasPrologue = Boolean(document.getElementById("screen-prologue"));
    if (hasPrologue && (!S.data.started || S.data.prologuePending)) {
      preloadPrologue("low");
    } else if (hasPrologue && S.data.welcomePending && document.getElementById("screen-welcome")) {
      preloadWelcome("low");
    } else {
      preloadPreparation();
    }
  }

  function preloadWelcome(priority = "high") {
    if (!welcomeImage) {
      const image = new Image(1280, 720);
      image.alt = welcomeText;
      image.fetchPriority = priority;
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

  function preloadPrologue(priority = "high") {
    if (!prologueImage) {
      const image = new Image(1600, 1075);
      image.alt = "У доски заданий перед гильдией воин замечает объявление о награде за Лича. К нему подходят лучник и жрица. Жрица первой входит в гильдию, за ней идут лучник и воин.";
      image.fetchPriority = priority;
      image.addEventListener("error", () => { prologueImage = null; }, { once: true });
      image.src = "assets/backgrounds/guild-prologue.webp?v=7";
      prologueImage = image;
    }
    return prologueImage;
  }

  function renderIllustratedScreen(id, title, image, buttonLabel, onContinue, caption) {
    const el = document.getElementById("screen-" + id);
    el.innerHTML = `
      <main class="scr-prologue" aria-label="${title}" tabindex="-1">
        <button class="btn btn-gold" type="button">${buttonLabel}</button>
      </main>`;
    const main = el.querySelector("main");
    if (image) {
      image.fetchPriority = "high";
      if (caption) {
        const figure = document.createElement("figure");
        figure.className = "scr-illustration";
        figure.innerHTML = `<figcaption>${caption}</figcaption>`;
        figure.prepend(image);
        main.prepend(figure);
      } else {
        main.prepend(image);
      }
    }
    el.querySelector("button").addEventListener("click", onContinue, { once: true });
    main.focus();
  }

  function renderWelcome() {
    const image = preloadWelcome();
    renderIllustratedScreen("welcome", "Приветствие главы гильдии", image, "Начать приключение", () => {
      S.data.welcomePending = false;
      S.save();
      returnToPreparation();
    });
    afterImage(image, "welcome", preloadPreparation);
  }

  function renderPrologue() {
    const image = preloadPrologue();
    const welcomeNext = S.data.welcomePending && document.getElementById("screen-welcome");
    renderIllustratedScreen("prologue", "Вступление", image, welcomeNext ? "Далее" : "Начать приключение", () => {
      S.data.prologuePending = false;
      S.save();
      if (welcomeNext) DWR.showScreen("welcome");
      else returnToPreparation();
    });
    afterImage(image, "prologue", welcomeNext ? () => preloadWelcome("low") : preloadPreparation);
  }

  function afterImage(image, screen, action) {
    image.decode().catch(() => {}).then(() => {
      if (DWR.currentScreen() === screen) action();
    });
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
      <div><dt>${icon ? `<img src="${DWR.Assets.assetUrl(icon + ".png")}" alt="">` : ""}${title}</dt><dd>${value}</dd></div>`;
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

  function newGameDialog(cloud, started) {
    const destination = DWR.CloudProfile.localServer ? "в тестовом профиле" : "в облачном профиле";
    const description = cloud
      ? started ? `Текущий прогресс ${destination} будет перезаписан.` : `Новая игра будет сохранена ${destination}.`
      : "Гостевой прогресс на этом устройстве будет перезаписан.";
    return `
      <dialog class="scr-dialog" id="scr-confirm-new" aria-labelledby="scr-confirm-title" aria-describedby="scr-confirm-description">
        <form method="dialog">
          <header class="scr-dialog-header">
            <h2 class="scr-h2" id="scr-confirm-title">Новая игра</h2>
            <button class="btn scr-dialog-close" aria-label="Закрыть подтверждение"></button>
          </header>
          <p class="scr-confirm-description" id="scr-confirm-description">${description}</p>
          <p class="scr-dialog-error" role="alert"></p>
          <footer class="scr-dialog-footer scr-confirm-actions">
            <button id="scr-btn-confirm-no" class="btn" autofocus>Отмена</button>
            <button id="scr-btn-confirm-yes" class="btn btn-gold" type="button">${started ? "Начать заново" : "Начать игру"}</button>
          </footer>
        </form>
      </dialog>`;
  }

  function bindNewGame(trigger, dialog, cloud, flags, startGame) {
    const confirm = dialog.querySelector("#scr-btn-confirm-yes");
    const error = dialog.querySelector(".scr-dialog-error");
    const controls = dialog.querySelectorAll("button");
    let pending = false;
    const setPending = value => {
      pending = value;
      dialog.setAttribute("aria-busy", String(value));
      controls.forEach(button => { button.disabled = value; });
    };
    if (trigger) bindDialog(trigger, dialog);
    else bindDialogBackdrop(dialog);
    dialog.addEventListener("cancel", event => { if (pending) event.preventDefault(); });
    dialog.addEventListener("close", () => { error.textContent = ""; });
    confirm.addEventListener("click", async () => {
      if (pending) return;
      if (cloud) {
        error.textContent = "";
        setPending(true);
        try {
          await cloud.newGame(flags);
        } catch (failure) {
          error.textContent = failure?.message || "Не удалось начать новую игру. Попробуйте ещё раз.";
          setPending(false);
          confirm.focus();
          return;
        }
        setPending(false);
      }
      dialog.close();
      startGame();
    });
  }

  function feedbackDialog() {
    return `
      <dialog class="scr-dialog" id="scr-feedback" aria-labelledby="scr-feedback-title" aria-describedby="scr-feedback-description">
        <form method="dialog">
          <header class="scr-dialog-header">
            <h2 class="scr-h2" id="scr-feedback-title">Оставить отзыв</h2>
            <button class="btn scr-dialog-close" aria-label="Закрыть окно отзыва"></button>
          </header>
          <p class="scr-confirm-description" id="scr-feedback-description">Поделитесь впечатлениями об игре. Опрос откроется в браузере.</p>
          <footer class="scr-dialog-footer scr-confirm-actions">
            <button class="btn" autofocus>Отмена</button>
            <a id="scr-btn-feedback-open" class="btn btn-gold" href="https://forms.gle/oQGVLpw3C9i8bax58"
              target="_blank" rel="noopener">Перейти к опросу</a>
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

  const musicLicenses = {
    "CC0 1.0": "https://creativecommons.org/publicdomain/zero/1.0/",
    "CC BY 3.0": "https://creativecommons.org/licenses/by/3.0/",
    "CC BY 4.0": "https://creativecommons.org/licenses/by/4.0/"
  };

  function musicCreditsDialog() {
    const tracks = DWR.Audio.musicCredits.map(({ title, author, url, license = "CC0 1.0" }) => `
      <li class="scr-music-track">
        <div>
          <strong>${title}</strong>
          <div class="scr-music-attribution">${author}${musicLicenses[license] ? ` ·
            <a href="${musicLicenses[license]}" target="_blank" rel="noopener">${license}</a>` : ""}</div>
        </div>
        ${url ? `<button class="btn scr-copy-track" type="button" data-url="${url}"
          aria-label="Скопировать ссылку на ${title}" title="Скопировать ссылку">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"
            stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <rect x="8" y="8" width="12" height="12" rx="2"/>
            <path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>
          </svg>
        </button>` : ""}
      </li>`).join("");
    return `
      <dialog class="scr-dialog scr-music-credits" id="scr-music-credits" aria-labelledby="scr-music-credits-title"
        aria-describedby="scr-music-credits-description">
        <form method="dialog">
          <header class="scr-dialog-header">
            <h2 class="scr-h2" id="scr-music-credits-title">Авторы музыки</h2>
            <button class="btn scr-dialog-close" aria-label="Закрыть авторов музыки" autofocus></button>
          </header>
          <p class="scr-music-description" id="scr-music-credits-description">Для игры записи переведены в MP3, громкость выровнена, низкие частоты ослаблены.</p>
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

  function showTrailer() {
    // Создаём плеер только по запросу и вне меню, которое может обновить облачный профиль.
    const dialog = document.createElement("dialog");
    dialog.className = "scr-dialog scr-trailer";
    dialog.setAttribute("aria-labelledby", "scr-trailer-title");
    dialog.innerHTML = `
      <form method="dialog" class="scr-dialog-header">
        <h2 class="scr-h2" id="scr-trailer-title">Трейлер</h2>
        <button class="btn scr-dialog-close" aria-label="Закрыть трейлер"></button>
      </form>
      <div class="scr-trailer-player">
        <video controls playsinline preload="none" aria-label="Трейлер Don't Wipe the Raid" autofocus></video>
        <div class="scr-trailer-error" hidden>
          <p role="alert">Не удалось загрузить трейлер.</p>
          <button type="button" class="btn btn-gold">Попробовать снова</button>
        </div>
      </div>`;
    const video = dialog.querySelector("video");
    const error = dialog.querySelector(".scr-trailer-error");
    const retry = error.querySelector("button");
    const pauseWhenHidden = () => { if (document.hidden) video.pause(); };
    const play = () => {
      error.hidden = true;
      video.src = "assets/video/trailer-ru-720p.mp4?v=1";
      video.focus();
      // Если браузер запретил автозапуск, остаётся штатная кнопка воспроизведения.
      video.play().catch(() => {});
    };
    video.addEventListener("error", () => {
      if (!dialog.open) return;
      error.hidden = false;
      retry.focus();
    });
    retry.addEventListener("click", play);
    bindDialogBackdrop(dialog);
    dialog.addEventListener("close", () => {
      document.removeEventListener("visibilitychange", pauseWhenHidden);
      video.pause();
      video.removeAttribute("src");
      video.load();
      dialog.remove();
      DWR.Audio.setMusicPaused(false);
      document.getElementById("scr-btn-trailer")?.focus();
    });
    document.body.append(dialog);
    dialog.showModal();
    document.addEventListener("visibilitychange", pauseWhenHidden);
    DWR.Audio.setMusicPaused(true);
    video.volume = Math.max(S.data.settings.music, S.data.settings.sound);
    play();
  }

  function bindExit(menu) {
    const dialog = menu.querySelector("#scr-confirm-exit");
    const description = dialog.querySelector("#scr-exit-description");
    const question = description.textContent;
    const cancel = dialog.querySelector("#scr-btn-exit-cancel");
    const confirm = dialog.querySelector("#scr-btn-exit-confirm");
    bindDialog(menu.querySelector("#scr-btn-exit"), dialog);
    confirm.addEventListener("click", async () => {
      const app = window.Capacitor?.Plugins?.RaidApp;
      if (app) {
        try {
          await app.exit();
          dialog.close();
        } catch {
          description.textContent = "Не удалось закрыть игру. Попробуйте ещё раз.";
        }
        return;
      }
      window.close();
      if (window.closed) return;
      description.textContent = "Браузер не разрешил закрыть вкладку. Закройте её вручную.";
      cancel.textContent = "Вернуться в игру";
      cancel.focus();
      confirm.hidden = true;
    });
    dialog.addEventListener("close", () => {
      description.textContent = question;
      cancel.textContent = "Отмена";
      confirm.hidden = false;
    });
  }

  function bindDialogBackdrop(dialog) {
    let pressedBackdrop = false;
    dialog.addEventListener("pointerdown", e => { pressedBackdrop = e.target === dialog; });
    dialog.addEventListener("click", e => {
      if (pressedBackdrop && e.target === dialog && dialog.getAttribute("aria-busy") !== "true") dialog.close();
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
      if (event.key === "Escape" && activeSlot !== null) {
        event.preventDefault();
        cancel.click();
        return;
      }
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

  // ---------- Экран: подготовка к рейду ----------
  function returnToPreparation() {
    DWR.showScreen("location");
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
      // Реплика воина для отложенной концовки «Проклятие ужаса».
      // caption.textContent = page === lichBattlePlan && S.lichEndingRoute() === "fear"
      //   ? "План боя. «Только бы снова не дрогнуть», — шепчет воин." : page.title;
      caption.textContent = (index + 1) + " / " + pages.length + "  ·  " + page.title;
      prev.disabled = index === 0;
      next.disabled = index === pages.length - 1;
      if (active === prev && prev.disabled) next.focus();
      if (active === next && next.disabled) prev.focus();
    }

    image.addEventListener("load", () => {
      if (dialog.open && DWR.currentScreen() === "camp" && pages[index] === lichBattlePlan &&
          image.currentSrc.endsWith("/" + lichBattlePlan.image) && image.naturalWidth > 0) {
        S.markLichBattlePlanSeen();
        el.querySelector(".scr-diary-link").textContent = "Дневник Лича";
      }
    });
    function openDiary() {
      pages = S.data.lichDiaryDeciphered ? [...lichDiaryTranslation, lichBattlePlan] : lichDiaryRunes;
      showPage(0);
      dialog.showModal();
    }
    trigger.addEventListener("click", openDiary);
    el.querySelector(".scr-diary-link").addEventListener("click", openDiary);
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

  const playerKeys = [
    { action: "prev", label: "Предыдущий трек", path: "M4 5h3v14H4z M19 5v14L8 12z" },
    { action: "play", label: "Воспроизвести", path: "M6 4v16l14-8z" },
    { action: "pause", label: "Пауза", path: "M5 5h5v14H5z M14 5h5v14h-5z" },
    { action: "next", label: "Следующий трек", path: "M17 5h3v14h-3z M5 5l11 7-11 7z" }
  ];

  function campPlayerPanel() {
    const { tracks } = DWR.Audio.campPlayer.getState();
    const list = tracks.map(({ title, locations }, index) => `
      <li><button type="button" class="scr-player-track" data-track="${index}">
        <span class="scr-track-name">${title}</span>
        <small class="scr-track-locations">${locations.join(" · ")}</small>
      </button></li>`).join("");
    const keys = playerKeys.map(({action, label, path}) => `
      <button type="button" class="scr-player-key" data-action="${action}" aria-label="${label}" title="${label}">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="${path}"/></svg>
      </button>`).join("");
    return `
      <section class="scr-camp-player" aria-label="Музыкальный плеер">
        ${list ? `<details class="scr-player-playlist" open>
          <summary class="scr-player-title" title="Свернуть или развернуть список треков">Музыка</summary>
          <ul class="scr-player-list" aria-label="Музыка пройденных локаций">${list}</ul>
        </details>` : `<h2 class="scr-player-title">Музыка</h2>
          <p class="scr-player-empty">Музыка откроется после первой пройденной локации.</p>`}
        <div class="scr-player-controls">
          <div class="scr-player-transport">${keys}</div>
          <label class="scr-player-volume">
            <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
              <path fill="currentColor" d="M3 9h4l5-4v14l-5-4H3z"/>
              <path class="scr-volume-waves" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" d="M15 8.5a5 5 0 0 1 0 7m3-10a9 9 0 0 1 0 13"/>
            </svg>
            <input type="range" min="0" max="100" step="1" aria-label="Громкость на привале">
          </label>
        </div>
      </section>`;
  }

  function updateCampPlayer() {
    const panel = document.querySelector("#screen-camp.active .scr-camp-player");
    if (!panel) return;
    const { tracks, index, playing, pending, volume } = DWR.Audio.campPlayer.getState();
    const selected = panel.querySelector('[aria-current="true"]');
    const next = panel.querySelector(`[data-track="${index}"]`);
    if (selected !== next) {
      selected?.removeAttribute("aria-current");
      next?.setAttribute("aria-current", "true");
      if (next?.closest("details").open) next.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
    const canSkip = tracks.length > 1;
    panel.querySelector('[data-action="prev"]').disabled = !canSkip;
    panel.querySelector('[data-action="next"]').disabled = !canSkip;
    const play = panel.querySelector('[data-action="play"]');
    const pause = panel.querySelector('[data-action="pause"]');
    const focused = document.activeElement;
    play.disabled = !tracks.length || playing || pending;
    pause.disabled = !playing && !pending;
    if (focused === play && play.disabled && !pause.disabled) pause.focus();
    if (focused === pause && pause.disabled && !play.disabled) play.focus();
    const slider = panel.querySelector('input[type="range"]');
    slider.value = Math.round(volume * 100);
    slider.setAttribute("aria-valuetext", slider.value + " %");
    slider.disabled = !tracks.length;
    panel.querySelector(".scr-volume-waves").style.display = volume ? "" : "none";
  }

  function bindCampPlayer(panel) {
    const player = DWR.Audio.campPlayer;
    const playlist = panel.querySelector(".scr-player-playlist");
    playlist?.addEventListener("toggle", () => {
      if (playlist.open) playlist.querySelector('[aria-current="true"]')?.scrollIntoView({ block: "nearest", inline: "nearest" });
    });
    for (const track of panel.querySelectorAll("[data-track]")) {
      track.addEventListener("click", () => player.select(Number(track.dataset.track)));
    }
    panel.querySelector('[data-action="prev"]').addEventListener("click", () => player.step(-1));
    panel.querySelector('[data-action="play"]').addEventListener("click", () => player.play());
    panel.querySelector('[data-action="pause"]').addEventListener("click", () => player.pause());
    panel.querySelector('[data-action="next"]').addEventListener("click", () => player.step(1));
    panel.querySelector('input[type="range"]').addEventListener("input", event => player.setVolume(Number(event.target.value) / 100));
    updateCampPlayer();
  }

  document.addEventListener("campmusicchange", updateCampPlayer);

  function renderCamp() {
    const el = document.getElementById("screen-camp");
    const hasDiary = S.data.lichDiaryFound;
    const art = hasDiary ? "demo-camp.webp" : "camp-before-diary.webp";
    el.innerHTML = `
      <main class="scr-campsite" aria-label="Привал">
        <img class="scr-campsite-art" fetchpriority="high" src="assets/backgrounds/${art}" alt="${hasDiary ? "Жрица держит раскрытый дневник у костра." : "Герои отдыхают у костра."}">
        <button type="button" class="btn" id="scr-camp-back">К подготовке</button>
        ${hasDiary ? `<button type="button" class="btn scr-diary-link" aria-haspopup="dialog" aria-controls="scr-lich-diary">
          ${S.data.lichDiaryDeciphered && !S.data.lichBattlePlanSeen ? "Дневник Лича · Новый план боя" : "Дневник Лича"}</button>
        <div class="scr-lich-diary-hotspot">
          <button class="scr-lich-diary-trigger" type="button" aria-haspopup="dialog" aria-controls="scr-lich-diary" aria-label="Открыть дневник лича"></button>
        </div>` : ""}
        ${campPlayerPanel()}
      </main>
      ${hasDiary ? lichDiaryDialog() : ""}`;
    const back = el.querySelector("#scr-camp-back");
    function backToPreparation() {
      DWR.showScreen("location");
      document.getElementById("scr-btn-camp").focus();
    }
    back.addEventListener("click", backToPreparation);
    el.querySelector("main").addEventListener("keydown", event => {
      if (event.key === "Escape") backToPreparation();
    });
    if (hasDiary) bindLichDiary(el);
    bindCampPlayer(el.querySelector(".scr-camp-player"));
    back.focus();
  }

  const preparationActions = [
    ["upgrade", "Прокачка"], ["camp", "Привал", 'aria-controls="screen-camp"'],
    ["panel", "Панель навыков"], ["bestiary", "Бестиарий"]
  ];
  function campaignLocation() {
    // Если после босса игру закрыли, сначала вернём отряд за пропущенной наградой.
    const unlocked = Object.keys(DWR.CONFIG.locations).filter(S.locationUnlocked);
    return unlocked.find(S.treasureAvailable) ?? unlocked.find(id => !S.locationCleared(id)) ?? unlocked.at(-1);
  }

  function preparationView(id) {
    const assets = DWR.Assets;
    const stats = S.stats(), panel = S.data.panel;
    const potions = S.hasSkill("potion") && panel.includes("potion") ? stats.potionStock : 0;
    const bombs = panel.includes("bomb") ? S.bombStock(stats) : 0;
    const noiseBombs = panel.includes("noiseBomb") ? S.bombStock(stats, "noiseBomb") : 0;
    const location = DWR.CONFIG.locations[id];
    const roomIndex = S.treasureAvailable(id) ? location.treasure : location.rooms[0];
    return {
      roomIndex,
      art: assets.roomUrl(DWR.CONFIG.rooms[roomIndex]),
      coin: assets.assetUrl("coin.png"),
      rune: assets.assetUrl("rune.png"),
      supplies: [
        { id: "potion", name: "Зелья", value: potions, attrs: ' class="scr-camp-potions"' },
        { id: "bomb", name: "Бомбы", value: bombs },
        { id: "noiseBomb", name: "Шумовые бомбы", value: noiseBombs }
      ].filter(item => item.value > 0).map(item => ({ ...item, url: assets.iconUrl(item.id) })),
      party: DWR.CONFIG.heroOrder.map(id => ({ id, portrait: assets.portraitUrl(id) }))
    };
  }

  function preloadPreparation() {
    const screen = DWR.currentScreen();
    const { roomIndex, art, coin, rune, supplies, party } = preparationView(campaignLocation());
    const urls = [art, coin, rune, ...supplies.map(item => item.url), ...party.map(hero => hero.portrait),
      ...preparationActions.map(([id]) => menuIconUrl(id))];
    const images = urls.map(url => {
      const image = new Image();
      image.fetchPriority = "low";
      image.src = url;
      return image;
    });
    imagesReady(images).then(() => {
      if (DWR.currentScreen() === screen) DWR.Assets.preloadRoom(roomIndex, { priority: "low" }).catch(() => {});
    });
  }

  function imagesReady(images) {
    return Promise.all(Array.from(images, image => image.decode().catch(() => {})));
  }

  const tactics = {
    dungeon: "Отметьте короля «Меткой охотника». Она усиливает урон всего отряда по цели.",
    crypt: "Убейте скелета-мага до конца ритуала, иначе он вернёт павшего в бой.",
    wilds: "Если враг обошёл воина, используйте «Провокацию», чтобы защитить жрицу.",
    forge: "Приберегите сильные атаки для заряда горна. Чтобы сбить его, нанесите " +
      DWR.CONFIG.enemies.krag.furnace.interruptDamage + " урона за " + DWR.CONFIG.enemies.krag.furnace.duration + " с.",
    rift: "Примените «Рассеять заклинание» к огненному плащу. Шумовая бомба прервёт «Земляной кол».",
    dragonCity: "Бейте шамана первым. Если он успел усилить союзников, снимите усиление.",
    swamp: "Снимите печать с раненого героя и прервите залп Лича шумовой бомбой.",
    ancientMagic: "Сначала уничтожьте смотрителей. Без них дозорным некому чинить броню.",
    frostPass: "Примените «Рассеять заклинание» к замёрзшему герою. Шумовая бомба прерывает ледяное дыхание.",
    lichCastle: "Бейте по обелискам навыками. В тронном зале берегите «Меткий выстрел» для амулета."
  };
  function resultHint(id) {
    if (S.data.lichDiaryDeciphered && S.data.lichDiaryFound && !S.data.lichBattlePlanSeen)
      return "Дневник Лича расшифрован. На привале откройте третью страницу и изучите план боя.";
    if (id === "lichCastle") {
      if (!S.data.lichDiaryFound) return "Заберите дневник Лича в сокровищнице Мрачных топей.";
      if (!S.data.lichDiaryDeciphered) return "Заберите манускрипт в сокровищнице Древней магии, чтобы прочесть дневник.";
      if (!S.data.panel.some(skill => ["fireball", "preciseShot", "fireTornado", "bomb", "multishot"].includes(skill)))
        return "Добавьте на панель «Меткий выстрел» или «Фаербол». Обычные атаки не повредят обелискам.";
    }
    if (S.treasureAvailable(id)) return "Заберите награду в сокровищнице. Повторно побеждать босса не придётся.";
    if (id === "dungeon" && !S.locationCleared(id) && S.data.runes)
      return "В «Прокачке» потратьте первую руну на навык. Для начала подойдёт «Меткий выстрел».";
    if (!S.data.panel.includes("heal"))
      return "Добавьте «Лечение» на панель навыков, чтобы жрица могла помогать отряду.";
    return tactics[id];
  }
  const locationLore = {
    dungeon: "Гоблины стащили в старые темницы всё золото округи. Их король спит на куче чужих монет.",
    crypt: "По ночам под кладбищем звонит колокол. С каждым ударом в пустых доспехах просыпается ещё один страж.",
    wilds: "Лесники метили дорогу зарубками. За ручьём на стволах остались только следы когтей.",
    forge: "Мехи давно истлели, а горн всё ещё пылает. Из глубины горы доносятся удары молота.",
    rift: "Трещина расколола гору до самого сердца. Внизу над рекой огня смыкаются каменные пальцы.",
    dragonCity: "Гномы заперли ворота изнутри. Чёрный дракон вошёл через свод главного зала.",
    swamp: "В чёрной воде дрожат огни затонувшего храма. Над водой уцелел лишь алтарь.",
    ancientMagic: "Маги покинули эти залы много веков назад. Серебряный дозорный всё ещё ждёт смены.",
    frostPass: "Последний караван так и не добрался до перевала. В метель над ледником звенят его колокольчики.",
    lichCastle: "В окнах крепости горит мертвенно-синий свет. За дверями тронного зала кто-то тихо листает книгу."
  };

  function bindRaidStart(button, id, treasureOnly = false, throneOnly = false) {
    button.addEventListener("click", async () => {
      const label = button.textContent;
      const status = button.closest("main").querySelector(".scr-raid-load-status");
      button.disabled = true;
      button.textContent = "Загрузка…";
      status.hidden = true;
      try {
        await DWR.startRun(id, treasureOnly, throneOnly);
      } catch {
        status.textContent = "Не удалось загрузить рейд. Попробуйте ещё раз.";
        status.hidden = false;
      } finally {
        button.disabled = false;
        button.textContent = label;
      }
    });
  }

  function renderLocation() {
    const el = document.getElementById("screen-location");
    if (!el) return;
    const id = campaignLocation();
    const location = DWR.CONFIG.locations[id];
    const treasure = S.treasureAvailable(id);
    const { roomIndex, art, coin, rune, supplies, party } = preparationView(id);
    el.innerHTML = `
      <main class="scr-location scr-camp">
        <header class="scr-statusbar">
          <h2 class="scr-h2">Подготовка к рейду</h2>
          <div class="scr-status-info">
            <span><img fetchpriority="high" src="${coin}" alt=""> <b>${S.data.coins}</b> монет</span>
            <span class="scr-camp-runes" title="Руны навыков"><img fetchpriority="high" src="${rune}" alt="">Руны <b>${S.data.runes}</b></span>
            ${supplies.map(({ name, value, attrs = "", url }) => `<span${attrs}><img fetchpriority="high" src="${url}" alt="">${name} <b>${value}</b></span>`).join("")}
            <button id="scr-btn-menu" class="btn">Меню</button>
          </div>
        </header>
        <div class="scr-raid-grid">
          <section class="scr-card-location" aria-labelledby="scr-location-title">
            <img class="scr-location-art" fetchpriority="high" src="${art}" alt="">
            <div class="scr-location-info">
              <h3 id="scr-location-title">${location.name}</h3>
              <p>${locationLore[id]}</p>
              <button class="btn btn-gold" id="scr-btn-fight">${treasure ? "Забрать награду" : "В бой"}</button>
              <p class="scr-raid-load-status" role="status" hidden></p>
            </div>
          </section>
          <section class="scr-party" aria-label="Герои и подготовка">
            <div class="scr-party-roster">
              ${party.map(({ id, portrait }) => `
                <div class="scr-hero">
                  <div class="scr-portrait"><img fetchpriority="high" src="${portrait}" alt=""></div>
                  <div><strong>${DWR.CONFIG.heroes[id].name}</strong><span>${roles[id]}</span></div>
                </div>`).join("")}
            </div>
            <div class="scr-party-actions">
              ${preparationActions.map(([id, label, attrs]) => menuButton(id, label, attrs, "high")).join("")}
            </div>
          </section>
        </div>
      </main>`;

    el.querySelector("#scr-btn-menu").addEventListener("click", () => DWR.showScreen("menu"));
    el.querySelector("#scr-btn-camp").addEventListener("click", () => DWR.showScreen("camp"));
    const page = el.firstElementChild;
    const isCurrent = () => page.isConnected && DWR.currentScreen() === "location";
    const fight = page.querySelector("#scr-btn-fight");
    bindRaidStart(fight, id, treasure);
    el.querySelector("#scr-btn-upgrade").addEventListener("click", () => DWR.showScreen("upgrade"));
    el.querySelector("#scr-btn-panel").addEventListener("click", () => DWR.showScreen("panel"));
    el.querySelector("#scr-btn-bestiary").addEventListener("click", () => DWR.showScreen("bestiary"));

    // Даём игроку открыть соседний экран до начала боевой загрузки.
    imagesReady(page.querySelectorAll("img")).then(() => {
      if (!isCurrent()) return;
      setTimeout(() => {
        if (!isCurrent() || fight.disabled) return;
        DWR.Assets.preloadRoom(roomIndex, { priority: "low" }).catch(() => {});
        DWR.Upgrade.preloadBackground();
      }, 250);
    });
  }

  // ---------- Экран: итоги забега ----------
  const combatNumbers = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 1 });
  const heroAttacks = { sword: "Автоатака мечом", arrow: "Автовыстрел из лука", guardLoss: "Разрушение обелиска" };
  const enemyAttacks = {
    plagueAura: "Чумная аура", plagueBurst: "Чумной взрыв",
    frostBolt: "Ледяной шар", yetiSlam: "Удар о землю", iceVortex: "Ледяной вихрь",
    iceBreath: "Ледяное дыхание", frostPassCold: "Ледяная стужа",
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
    const attacker = DWR.CONFIG.enemies[death?.enemy]?.name ?? (death?.ability === "frostPassCold" ? "Снежный перевал" : "Неизвестный источник");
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

  /* Эти две сюжетные ветки отложены.
  const lichEpilogues = {
    fear: {
      title: "Проклятие ужаса", image: "lich-epilogue-fear.webp",
      alt: "Лич протягивает руку, и отряд в ужасе покидает зал. На троне вновь смыкается тьма.",
      passages: ["«Вы всегда находили дорогу назад. Найдите её и теперь». Воин первым опускает щит. Жрица хочет окликнуть его, но у неё перехватывает горло. В дверях лучник всё-таки оборачивается. Лич по-прежнему сидит на троне."]
    },
    priestess: {
      title: "Новый Лич", image: "lich-epilogue-priestess.webp",
      alt: "У поверженного Лича жрица вспоминает гибель товарища. Она повторяет ритуал и костяными пальцами поднимает корону.",
      passages: ["Лич рассыпается в прах. Рядом с треснувшим амулетом лежит корона. Жрица вспоминает, как держала на руках павшего товарища и как погас свет под её ладонью.",
        "«В следующий раз я смогу его вернуть». Она чертит в золе руны из дневника и прижимает к груди свой амулет. Корону поднимает уже костяная рука."]
    },
  };
  */

  function renderLichVictory(result) {
    const comic = new Image(1536, 1024);
    comic.alt = "Жрица разбивает амулет Лича. Корона и осколки остаются у трона. Воин, лучник и жрица возвращаются в гильдию, где их встречает глава.";
    comic.fetchPriority = "high";
    comic.src = "assets/backgrounds/lich-epilogue-victory.webp?v=2";
    const portrait = new Image(1280, 720);
    portrait.alt = "Глава гильдии поднимает кружку за вернувшийся отряд.";
    renderIllustratedScreen("results", "Истинная победа", comic, "Далее", () => {
      renderIllustratedScreen("results", "Поздравление главы гильдии", portrait, "Далее", () => {
        renderResults(result);
        document.querySelector("#screen-results main")?.focus();
      }, `
        <h2>С победой, глава рейда!</h2>
        <p>Лич уже открывал портал, и всё же ты успел заметить, что его амулет уязвим. Ты выбрал верный миг для удара, и на этот раз Личу не удалось сбежать.</p>
        <p>Ты хорошо командовал. Знал, когда воину держать удар, когда жрице поберечь силы и когда лучнику пора бить в полную силу. В разгар боя ты видел, что нужно каждому из троих. Под твоим началом они одолели врага, за которым так долго шли.</p>
        <p>За тебя, глава рейда, и за отряд, который ты привёл к победе!</p>`);
    });
    portrait.fetchPriority = "low";
    portrait.src = "assets/backgrounds/guild-master-victory.webp?v=1";
  }

  function renderResults(result) {
    const el = document.getElementById("screen-results");
    if (!el) return;
    const titles = { win: result?.treasureOnly ? "Награда получена" : "Победа!", wipe: "Отряд пал…", retreat: "Отступление",
      explored: DWR.CONFIG.locations[result?.location]?.explorationResult ?? "Отряд дошёл до зала награды" };
    const reason = result?.reason || "retreat";
    const title = result?.lichEscape ? "Группа не знает, как победить Лича…" : titles[result?.reason] || "Забег завершён";
    const { coins = 0, runes = 0, victoryTrophies = 0, roomsCleared = 0, roomsTotal = 0, roomId = 1, location = "dungeon",
      party = [], combatReports = [] } = result || {};
    const locations = DWR.CONFIG.locations;
    const nextId = Object.keys(locations).find(id => locations[id].unlockAfter === location);
    const showNext = reason === "win" && locations[location].continueOnWin && S.locationUnlocked(nextId);
    const replayThrone = location === "lichCastle" && DWR.Run.canReplayThrone(location);
    const hint = reason === "wipe" ? resultHint(location)
      : result?.lichEscape || (S.data.lichDiaryDeciphered && !S.data.lichBattlePlanSeen) ? resultHint(location)
      : reason === "retreat" ? "Собранная добыча сохранена. Перед следующим рейдом загляните в «Прокачку»."
      : location === "lichCastle" && result?.lichEnding ? "Кампания завершена. Время в рейдах за всю игру — " + raidDuration(S.data.raidStats.seconds) + "."
      : showNext ? "Дальше — «" + locations[nextId].name + "»." : "";
    const attempts = S.data.raidStats.locations[location]?.attempts;
    const room = DWR.CONFIG.rooms.find(room => room.id === roomId) ?? { id: roomId };
    const roster = party.map(({ id, hp, maxHp, alive }) => `
      <div class="scr-result-hero${alive ? "" : " scr-result-fallen"}">
        <div class="scr-portrait"><img src="${DWR.Assets.portraitUrl(id)}" alt=""></div>
        <div><strong>${DWR.CONFIG.heroes[id].name}</strong><span>${alive ? Math.ceil(hp) + " / " + maxHp + " ОЗ" : "Пал в бою"}</span></div>
      </div>`).join("");
    el.innerHTML = `
      <main class="scr-location scr-results-page" tabindex="-1" aria-labelledby="scr-results-heading">
        <header class="scr-statusbar"><h2 class="scr-h2" id="scr-results-heading">Итоги рейда</h2></header>
        <section class="scr-result-art">
          <img src="${DWR.Assets.roomUrl(room)}" alt="">
          <div>
            ${result?.lichEscape ? "" : `<div class="scr-location-meta">${locations[location].name}${attempts && !result?.treasureOnly ? " · Попытка " + attempts : ""}</div>`}
            <h3 class="scr-results-title scr-results-${reason}">${title}</h3>
            ${replayThrone ? '<p class="scr-raid-load-status" role="status" hidden></p>' : ""}
            ${hint ? `<p class="scr-tactic">${hint}</p>` : ""}
          </div>
        </section>
        <footer class="scr-report">
          ${roomsTotal > 0 ? `<div class="scr-report-progress">
            <label for="raid-progress">Пройдено комнат</label><strong>${roomsCleared} / ${roomsTotal}</strong>
            <progress id="raid-progress" value="${roomsCleared}" max="${roomsTotal}"></progress>
          </div>` : ""}
          <div class="scr-results-rewards">
            <div><img src="${DWR.Assets.assetUrl("coin.png")}" alt=""><span><b>${coins}</b>Монеты</span></div>
            <div class="scr-result-runes"><img src="${DWR.Assets.assetUrl("rune.png")}" alt=""><span><b>${runes}</b>Руны</span></div>
            ${victoryTrophies > 0 ? `<small class="scr-result-trophies">«Трофеи победителя» +${raidNumbers.format(victoryTrophies)}</small>` : ""}
          </div>
          <div class="scr-result-roster" aria-label="Состояние отряда">${roster}</div>
          <div class="scr-result-actions">
            ${result ? '<button id="scr-btn-combat-stats" class="btn" aria-haspopup="dialog" aria-controls="scr-combat-stats" aria-expanded="false">Статистика боя</button>' : ""}
            ${replayThrone ? '<button class="btn" id="scr-btn-throne">В тронный зал</button>' : ""}
            <button id="scr-btn-to-location" class="btn btn-gold">${showNext ? "К следующей локации" : "К подготовке"}</button>
          </div>
        </footer>
      </main>
      ${result ? combatDialog(combatReports) : ""}`;
    if (result) bindCombatStats(el, combatReports);
    if (replayThrone) bindRaidStart(el.querySelector("#scr-btn-throne"), location, false, true);
    el.querySelector("#scr-btn-to-location").addEventListener("click", returnToPreparation);
  }

  // ---------- Публичный API ----------
  return {
    get selectedLocation() { return campaignLocation(); },
    preloadNextScreen,
    redraw() {
      switch (DWR.currentScreen()) {
        case "menu": return renderMenu();
        case "welcome": return renderWelcome();
        case "prologue": return renderPrologue();
        case "lich-book": return renderLichBook();
        case "news": return renderNews();
        case "location": return renderLocation();
        case "camp": return renderCamp();
        case "results": {
          if (pendingResult === undefined) return;
          const result = pendingResult;
          pendingResult = undefined;
          return result?.lichEnding === "victory" ? renderLichVictory(result) : renderResults(result);
        }
      }
    },
    showResults(result) {
      pendingResult = result;
    }
  };
})();
