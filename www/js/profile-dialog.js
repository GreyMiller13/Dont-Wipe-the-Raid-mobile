// DWR :: profile-dialog.js — управление облачным профилем из главного меню.
"use strict";
window.DWR = window.DWR || {};

DWR.ProfileDialog = (function () {
  let profileDialog;
  let trigger;

  function createDialog() {
    document.body.insertAdjacentHTML("beforeend", `
      <dialog class="scr-dialog scr-profile" id="scr-profile" aria-labelledby="scr-profile-title">
        <form method="dialog" novalidate>
          <header class="scr-dialog-header">
            <h2 class="scr-h2" id="scr-profile-title">Профиль</h2>
            <button type="button" class="btn scr-dialog-close" aria-label="Закрыть профиль" autofocus></button>
          </header>

          <section data-profile-view="guest" hidden>
            <p class="scr-profile-mode">Гостевой режим</p>
            <p>Ваш прогресс хранится на этом устройстве. Создайте профиль из текущего прогресса, чтобы играть на разных устройствах.</p>
            <footer class="scr-dialog-footer scr-profile-actions">
              <button type="button" class="btn btn-gold" data-profile-action="create">Создать профиль</button>
              <button type="button" class="btn" data-profile-view-link="login">Войти по ключу</button>
            </footer>
          </section>

          <section data-profile-view="unavailable" hidden>
            <p class="scr-profile-mode">Гостевой режим</p>
            <p>Облачные профили здесь недоступны. Ваш прогресс хранится на этом устройстве.</p>
            ${DWR.CloudProfile.hostedGameUrl ? `<a class="btn btn-gold" href="${DWR.CloudProfile.hostedGameUrl}">Открыть игру с профилем</a>` : ""}
          </section>

          <section data-profile-view="login" hidden>
            <label for="scr-profile-login-key">Ключ облачного профиля</label>
            <input id="scr-profile-login-key" class="scr-profile-key" type="password" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" aria-describedby="scr-profile-login-hint" required data-profile-focus>
            <p id="scr-profile-login-hint"></p>
            <footer class="scr-dialog-footer scr-profile-actions">
              <button type="button" class="btn" data-profile-view-link="overview">Назад</button>
              <button type="submit" class="btn btn-gold" data-profile-action="login">Войти</button>
            </footer>
          </section>

          <section data-profile-view="active" hidden>
            <p class="scr-profile-mode">Облачный профиль</p>
            <p class="scr-profile-status" aria-live="polite"></p>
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
            <p>Сохраните ключ перед закрытием окна. Любой, у кого есть этот ключ, может открыть профиль и изменить прогресс.</p>
            <footer class="scr-dialog-footer scr-profile-actions">
              <button type="button" class="btn" data-profile-view-link="overview">Готово</button>
              <button type="button" class="btn btn-gold" id="scr-profile-copy" data-profile-focus>Скопировать ключ</button>
            </footer>
            <p class="scr-profile-copy-status" role="status"></p>
          </section>

          <p class="scr-dialog-error" role="alert"></p>
        </form>
      </dialog>`);

    const dialog = document.getElementById("scr-profile");
    bindDialog(dialog);
    return dialog;
  }

  function bindDialog(dialog) {
    const form = dialog.querySelector("form");
    const close = dialog.querySelector(".scr-dialog-close");
    const loginKey = dialog.querySelector("#scr-profile-login-key");
    const loginHint = dialog.querySelector("#scr-profile-login-hint");
    const issuedKey = dialog.querySelector("#scr-profile-issued-key");
    const status = dialog.querySelector(".scr-profile-status");
    const conflict = dialog.querySelector(".scr-profile-conflict");
    const error = dialog.querySelector(".scr-dialog-error");
    const copyStatus = dialog.querySelector(".scr-profile-copy-status");
    const views = dialog.querySelectorAll("[data-profile-view]");
    const actions = dialog.querySelectorAll("[data-profile-action]");
    const links = dialog.querySelectorAll("[data-profile-view-link]");
    let view = "overview";
    let pending = false;

    function sync() {
      const profile = DWR.CloudProfile;
      const overview = profile?.profileId ? "active" : profile?.available ? "guest" : "unavailable";
      const current = view === "overview" ? overview : view;
      for (const section of views) section.hidden = section.dataset.profileView !== current;
      conflict.hidden = !profile?.conflicted;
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

    async function runAction(action, button) {
      const profile = DWR.CloudProfile;
      if (pending || profile?.busy) return;
      const key = loginKey.value.trim();
      if (action === "login" && !key) {
        error.textContent = "Введите ключ облачного профиля.";
        loginKey.focus();
        return;
      }
      pending = true;
      error.textContent = "";
      sync();
      let result;
      try {
        result = await (action === "login" ? profile.login(key) : profile[action]());
      } catch (failure) {
        pending = false;
        sync();
        error.textContent = failure?.message || "Действие не выполнено. Попробуйте ещё раз.";
        (action === "login" ? loginKey : button).focus();
        return;
      }
      pending = false;
      if (action === "create" || action === "rotateKey") {
        issuedKey.value = result;
        showView("issued");
      } else {
        showView("overview");
      }
    }

    form.addEventListener("submit", event => {
      event.preventDefault();
      if (view === "login") void runAction("login");
    });
    for (const button of actions) {
      if (button.type === "submit") continue;
      button.addEventListener("click", () => runAction(button.dataset.profileAction, button));
    }
    for (const link of links) {
      link.addEventListener("click", () => showView(link.dataset.profileViewLink));
    }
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
      showView("overview");
      if (DWR.currentScreen() === "menu") trigger?.focus();
    });
    document.addEventListener("cloudprofilechange", sync);
    sync();
  }

  return {
    bind(button) {
      trigger = button;
      profileDialog ??= createDialog();
      button.addEventListener("click", () => profileDialog.showModal());
    }
  };
})();
