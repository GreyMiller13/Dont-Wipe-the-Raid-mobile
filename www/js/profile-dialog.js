// DWR :: profile-dialog.js — управление облачным профилем из главного меню.
"use strict";
window.DWR = window.DWR || {};

DWR.ProfileDialog = (function () {
  let openDialog;
  let trigger;

  function createDialog() {
    const local = DWR.CloudProfile.localServer;
    document.body.insertAdjacentHTML("beforeend", `
      <dialog class="scr-dialog scr-profile" id="scr-profile" aria-labelledby="scr-profile-title">
        <form method="dialog" novalidate>
          <header class="scr-dialog-header">
            <h2 class="scr-h2" id="scr-profile-title">Профиль</h2>
            <button type="button" class="btn scr-dialog-close" aria-label="Закрыть профиль" autofocus></button>
          </header>

          <section data-profile-view="offer" hidden>
            <p class="scr-profile-intro">${local
              ? "Создайте профиль, чтобы сохранить прогресс на локальном сервере и вернуться к игре по ключу."
              : "Сохраните прогресс в облаке, чтобы продолжить игру на любом устройстве."}</p>
            <p class="scr-profile-key-hint"><span class="scr-menu-icon scr-menu-profile-icon" aria-hidden="true"></span>Для входа нужен только ключ. Без почты и пароля.</p>
            <p class="scr-profile-existing" hidden>Гостевая партия останется на этом устройстве. Чтобы перенести её в профиль, выберите «Профиль» в главном меню.</p>
            <div class="scr-profile-choices">
              <button type="button" class="btn btn-gold" data-profile-action="create" data-profile-focus>Создать профиль</button>
              <button type="button" class="btn" data-profile-view-link="login">Войти по ключу</button>
            </div>
          </section>

          <section data-profile-view="guest" hidden>
            <p class="scr-profile-mode">Гостевой режим</p>
            <p>Ваш прогресс хранится на этом устройстве. Создайте профиль из текущего прогресса, чтобы играть на разных устройствах.</p>
            <footer class="scr-dialog-footer scr-profile-actions">
              <button type="button" class="btn btn-gold" data-profile-action="create">Создать профиль</button>
              <button type="button" class="btn" data-profile-view-link="login">Войти по ключу</button>
            </footer>
          </section>

          <section data-profile-view="unavailable" hidden>
            <p class="scr-profile-mode">Сервер профилей недоступен</p>
            ${DWR.CloudProfile.hostedGameUrl
              ? `<a class="btn btn-gold" href="${DWR.CloudProfile.hostedGameUrl}">Открыть игру с профилем</a>`
              : '<button type="button" class="btn btn-gold" data-profile-action="reconnect" data-profile-focus>Повторить подключение</button>'}
          </section>

          <section data-profile-view="login" hidden>
            <label for="scr-profile-login-key">Ключ профиля</label>
            <input id="scr-profile-login-key" class="scr-profile-key" type="password" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" aria-describedby="scr-profile-login-hint" required data-profile-focus>
            <p id="scr-profile-login-hint"></p>
            <footer class="scr-dialog-footer scr-profile-actions">
              <button type="button" class="btn" data-profile-view-link="overview">Назад</button>
              <button type="submit" class="btn btn-gold" data-profile-action="login">Войти</button>
            </footer>
          </section>

          <section data-profile-view="active" hidden>
            <p class="scr-profile-mode">${local ? "Тестовый профиль" : "Облачный профиль"}</p>
            <p class="scr-profile-status" aria-live="polite"></p>
            <div class="scr-profile-retry" hidden>
              <button type="button" class="btn btn-gold" data-profile-action="reconnect">Повторить подключение</button>
            </div>
            <div class="scr-profile-conflict" hidden>
              <p>При загрузке облачной копии несинхронизированные изменения на этом устройстве будут потеряны.</p>
              <button type="button" class="btn btn-gold" data-profile-action="refresh">Загрузить облачную копию</button>
            </div>
            <footer class="scr-dialog-footer scr-profile-actions">
              <button type="button" class="btn btn-gold scr-profile-switch" data-profile-view-link="login">Войти по другому ключу</button>
              <button type="button" class="btn" data-profile-view-link="rotate">Перевыпустить ключ</button>
              <button type="button" class="btn" data-profile-action="logout">Выйти в гостевой режим</button>
            </footer>
          </section>

          <section data-profile-view="rotate" hidden>
            <p>Выпустить новый ключ для текущего профиля? Сохранение останется прежним. Старый ключ перестанет действовать, а на других устройствах придётся войти по новому ключу.</p>
            <footer class="scr-dialog-footer scr-profile-actions">
              <button type="button" class="btn" data-profile-view-link="overview" data-profile-focus>Отмена</button>
              <button type="button" class="btn btn-gold" data-profile-action="rotateKey">Выпустить новый ключ</button>
            </footer>
          </section>

          <section data-profile-view="issued" hidden>
            <label for="scr-profile-issued-key">Ваш ключ профиля</label>
            <input id="scr-profile-issued-key" class="scr-profile-key" type="text" autocomplete="off" spellcheck="false" readonly>
            <p>Сохраните ключ для входа в профиль. Не передавайте его другим игрокам. Ключ даёт полный доступ к вашему прогрессу.</p>
            <footer class="scr-dialog-footer scr-profile-actions">
              <button type="button" class="btn" id="scr-profile-copy" data-profile-focus>Скопировать ключ</button>
              <button type="button" class="btn btn-gold" id="scr-profile-done">Готово</button>
            </footer>
            <p class="scr-profile-copy-status" role="status"></p>
          </section>

          <p class="scr-dialog-error" role="alert"></p>
          <div class="scr-guest-choice" hidden>
            <button type="button" class="btn" id="scr-play-guest" aria-describedby="scr-guest-note">Играть без профиля</button>
            <p id="scr-guest-note">Игра сохранится только на этом устройстве. Если очистить данные приложения, прогресс будет потерян.</p>
          </div>
          ${local ? '<p class="scr-profile-local">Тестовая версия. Здесь действуют только ключи локального сервера.</p>' : ""}
        </form>
      </dialog>`);

    const dialog = document.getElementById("scr-profile");
    return bindDialog(dialog);
  }

  function bindDialog(dialog) {
    const form = dialog.querySelector("form");
    const title = dialog.querySelector("#scr-profile-title");
    const close = dialog.querySelector(".scr-dialog-close");
    const guest = dialog.querySelector("#scr-play-guest");
    const guestChoice = dialog.querySelector(".scr-guest-choice");
    const done = dialog.querySelector("#scr-profile-done");
    const loginKey = dialog.querySelector("#scr-profile-login-key");
    const loginHint = dialog.querySelector("#scr-profile-login-hint");
    const issuedKey = dialog.querySelector("#scr-profile-issued-key");
    const status = dialog.querySelector(".scr-profile-status");
    const conflict = dialog.querySelector(".scr-profile-conflict");
    const retry = dialog.querySelector(".scr-profile-retry");
    const error = dialog.querySelector(".scr-dialog-error");
    const copyStatus = dialog.querySelector(".scr-profile-copy-status");
    const existing = dialog.querySelector(".scr-profile-existing");
    const views = dialog.querySelectorAll("[data-profile-view]");
    const actions = dialog.querySelectorAll("[data-profile-action]");
    const links = dialog.querySelectorAll("[data-profile-view-link]");
    let view = "overview";
    let pending = false;
    let newGame = null;

    function sync() {
      const profile = DWR.CloudProfile;
      const overview = profile.profileId ? "active" : !profile.available ? "unavailable" : newGame ? "offer" : "guest";
      const current = view === "overview" ? overview : view;
      const choosing = newGame && (current === "offer" || current === "unavailable");
      const issued = newGame && current === "issued";
      title.textContent = choosing ? "Сохранение прогресса"
        : issued ? (profile.localServer ? "Профиль создан" : "Облачный профиль создан")
        : current === "login" ? "Вход по ключу" : "Профиль";
      close.setAttribute("aria-label", newGame ? "Вернуться в меню" : "Закрыть профиль");
      guestChoice.hidden = !choosing;
      guest.disabled = pending || profile.busy;
      done.textContent = issued ? "Начать игру" : "Готово";
      done.disabled = pending || profile.busy;
      existing.hidden = !DWR.State.data.started;
      for (const section of views) section.hidden = section.dataset.profileView !== current;
      conflict.hidden = !profile?.conflicted;
      retry.hidden = profile.saveMode !== "error" || profile.conflicted;
      const message = profile?.status || "";
      if (status.textContent !== message) status.textContent = message;
      close.disabled = pending;
      form.setAttribute("aria-busy", String(pending));
      loginKey.readOnly = pending;
      for (const action of actions) action.disabled = pending || Boolean(profile?.busy);
      for (const link of links) link.disabled = pending;
    }

    function showView(next) {
      view = next;
      error.textContent = "";
      copyStatus.textContent = "";
      loginKey.value = "";
      if (view === "login") {
        loginHint.textContent = DWR.CloudProfile.profileId
          ? "Вставьте ключ с другого устройства, чтобы продолжить с его сохранения. Вернуться к текущему профилю можно по его ключу."
          : "Введите ключ, чтобы загрузить сохранение профиля. Гостевой прогресс останется на этом устройстве.";
      }
      if (view !== "issued") issuedKey.value = "";
      sync();
      if (dialog.open) {
        const focus = dialog.querySelector("[data-profile-view]:not([hidden]) [data-profile-focus]");
        (focus || close).focus();
      }
    }

    async function runAction(action, focusTarget) {
      const profile = DWR.CloudProfile;
      if (pending || profile?.busy) return;
      const key = loginKey.value.trim();
      if (action === "login" && !key) {
        error.textContent = "Введите ключ профиля.";
        loginKey.focus();
        return;
      }
      pending = true;
      error.textContent = "";
      sync();
      let result;
      try {
        // Из «Новой игры» отправляем чистую кампанию, из «Профиля» — гостевой прогресс.
        if (action === "create" && newGame) result = await profile.create(DWR.State.newGameData(newGame.flags));
        else if (action === "login") await profile.login(key);
        else result = await profile[action]();
      } catch (failure) {
        pending = false;
        if (!profile.available || (newGame && profile.profileId)) showView("overview");
        else sync();
        error.textContent = failure?.message || "Действие не выполнено. Попробуйте ещё раз.";
        if (!focusTarget.closest("[hidden]")) focusTarget.focus();
        return;
      }
      pending = false;
      if (action === "create" || action === "rotateKey") {
        issuedKey.value = result;
        showView("issued");
      } else if (newGame && profile.profileId) {
        // После входа игрок сам выбирает «Продолжить» или подтверждает новую игру.
        dialog.close();
      } else {
        showView("overview");
      }
    }

    form.addEventListener("submit", event => {
      event.preventDefault();
      if (view === "login") void runAction("login", loginKey);
    });
    for (const button of actions) {
      if (button.type === "submit") continue;
      button.addEventListener("click", () => runAction(button.dataset.profileAction, button));
    }
    for (const link of links) {
      link.addEventListener("click", () => showView(link.dataset.profileViewLink));
    }
    guest.addEventListener("click", () => {
      if (!newGame || DWR.CloudProfile.profileId || pending || DWR.CloudProfile.busy) return;
      dialog.close();
      newGame.playGuest();
    });
    done.addEventListener("click", () => {
      if (!newGame) return showView("overview");
      dialog.close();
      newGame.continueGame();
    });
    dialog.querySelector("#scr-profile-copy").addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(issuedKey.value);
        if (dialog.open && view === "issued") copyStatus.textContent = "Ключ скопирован.";
      } catch {
        if (!dialog.open || view !== "issued") return;
        issuedKey.focus();
        issuedKey.select();
        copyStatus.textContent = "Скопируйте выделенный ключ вручную.";
      }
    });
    close.addEventListener("click", () => dialog.close());
    dialog.addEventListener("cancel", event => { if (pending) event.preventDefault(); });
    dialog.addEventListener("close", () => {
      const fromNewGame = Boolean(newGame);
      newGame = null;
      showView("overview");
      if (DWR.currentScreen() !== "menu" || document.querySelector("dialog[open]")) return;
      if (fromNewGame) {
        const resume = DWR.CloudProfile.profileId && document.getElementById("scr-btn-continue");
        (resume || document.getElementById("scr-btn-new"))?.focus();
      } else trigger?.focus();
    });
    document.addEventListener("cloudprofilechange", sync);
    return options => {
      newGame = options || null;
      showView("overview");
      dialog.showModal();
      if (newGame) dialog.querySelector("[data-profile-view]:not([hidden]) [data-profile-focus]")?.focus();
    };
  }

  return {
    bind(button) {
      trigger = button;
      openDialog ??= createDialog();
      button.addEventListener("click", () => openDialog());
    },
    offer(options) {
      openDialog(options);
    }
  };
})();
