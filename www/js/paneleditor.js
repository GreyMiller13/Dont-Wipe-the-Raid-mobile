// DWR :: paneleditor.js — редактор панели навыков. Контракт: DWR.PanelEditor.redraw().
"use strict";
window.DWR = window.DWR || {};

DWR.PanelEditor = (function () {
  const RESOURCES = { rage: "ярости", focus: "фокуса", mana: "маны" };

  function esc(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function savePanel() { DWR.State.save(); redraw(); }

  // Клик по занятому слоту возвращает элемент в список доступных.
  function _remove(i) {
    DWR.State.data.panel[i] = null;
    savePanel();
  }

  // По клику заполняем первый свободный слот. Перетаскивание задаёт слот явно.
  function _place(id, slot) {
    const S = DWR.State;
    const panel = S.data.panel;
    if (!S.hasSkill(id) || panel.includes(id)) return;
    const i = slot ?? panel.indexOf(null);
    if (i < 0 || i >= panel.length) return;
    panel[i] = id;
    savePanel();
  }

  function _clear() {
    DWR.State.data.panel.fill(null);
    savePanel();
  }

  function bindSelection(page) {
    let selected = null;
    const hint = page.querySelector(".pe-loadout .pe-hint");
    const initial = hint.textContent;
    const slots = page.querySelectorAll(".pe-slot-filled");
    function select(option) {
      selected?.setAttribute("aria-pressed", "false");
      selected = option;
      selected?.setAttribute("aria-pressed", "true");
      const name = selected && DWR.CONFIG.skills[selected.dataset.dragSkill].name;
      page.classList.toggle("pe-replacing", !!selected);
      hint.textContent = selected ? `«${name}» · Выберите слот для замены. Повторное нажатие отменяет выбор.` : initial;
      for (const slot of slots) {
        const action = selected ? `Заменить на «${name}»` : "Убрать с панели";
        slot.setAttribute("aria-label", `${slot.dataset.label}. ${action}`);
        slot.title = `${slot.dataset.label}\n${slot.dataset.detail}\n${action}`;
      }
    }
    select(null);
    page.addEventListener("click", event => {
      const card = event.target.closest("[data-drag-skill]");
      if (!card) return;
      const panel = DWR.State.data.panel;
      const id = card.dataset.dragSkill;
      if (card.hasAttribute("data-slot")) {
        const slot = Number(card.dataset.slot);
        if (selected) _place(selected.dataset.dragSkill, slot);
        else _remove(slot);
      } else if (panel.includes(null)) _place(id);
      else {
        select(selected === card ? null : card);
        if (selected && event.detail === 0) slots[0].focus();
      }
    });
    page.addEventListener("keydown", event => {
      if (selected && event.key === "Escape") {
        event.preventDefault();
        selected.focus();
        select(null);
      }
    });
    page.addEventListener("dragstart", () => { if (selected) select(null); });
  }

  function bindSkillDrag(page) {
    let drag = null, highlight = null, touch = null, suppressClick = false;

    function showTarget(target) {
      if (highlight === target) return;
      highlight?.classList.remove("pe-drop-active");
      highlight = target;
      highlight?.classList.add("pe-drop-active");
    }
    function endDrag() {
      drag?.element.classList.remove("pe-dragging");
      drag = null;
      showTarget(null);
    }
    function dropTarget(element) {
      if (!drag) return null;
      const slot = element?.closest("[data-slot]");
      if (slot) return Number(slot.dataset.slot) === drag.slot ? null : slot;
      return drag.slot === null ? null : element?.closest(".pe-available");
    }

    function startDrag(element) {
      endDrag();
      drag = { element, id: element.dataset.dragSkill, slot: element.hasAttribute("data-slot") ? Number(element.dataset.slot) : null };
      element.classList.add("pe-dragging");
    }

    function applyDrop(target) {
      const { id, slot } = drag;
      endDrag();
      if (!target.hasAttribute("data-slot")) {
        _remove(slot);
        return;
      }
      const destination = Number(target.dataset.slot);
      if (slot === null) _place(id, destination);
      else {
        const panel = DWR.State.data.panel;
        [panel[slot], panel[destination]] = [panel[destination], panel[slot]];
        savePanel();
      }
    }

    page.addEventListener("dragstart", e => {
      const element = e.target.closest("[data-drag-skill]");
      if (!element) return;
      if (touch) { e.preventDefault(); return; }
      startDrag(element);
      e.dataTransfer.setData("text/plain", drag.id);
      e.dataTransfer.effectAllowed = "move";
    });
    page.addEventListener("dragover", e => {
      const target = dropTarget(e.target);
      showTarget(target);
      if (!target) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
    });
    page.addEventListener("dragleave", e => {
      if (highlight && (!e.relatedTarget || !highlight.contains(e.relatedTarget))) showTarget(null);
    });
    page.addEventListener("drop", e => {
      const target = dropTarget(e.target);
      if (!target) return;
      e.preventDefault();
      applyDrop(target);
    });
    page.addEventListener("dragend", endDrag);

    // Карточки прокручиваются обычным свайпом. Знак «+» можно потянуть прямо в нужный слот.
    page.addEventListener("pointerdown", e => {
      if (e.pointerType !== "touch" || !e.isPrimary) return;
      suppressClick = false;
      const element = e.target.closest(".pe-slot-filled") ?? e.target.closest(".pe-add")?.closest(".pe-option");
      if (element) touch = { element, id: e.pointerId, x: e.clientX, y: e.clientY };
    });
    page.addEventListener("pointermove", e => {
      if (touch?.id !== e.pointerId) return;
      if (!drag) {
        if (Math.hypot(e.clientX - touch.x, e.clientY - touch.y) < 8) return;
        startDrag(touch.element);
        suppressClick = true;
      }
      showTarget(dropTarget(document.elementFromPoint(e.clientX, e.clientY)));
    });
    page.addEventListener("pointerup", e => {
      if (touch?.id !== e.pointerId) return;
      touch = null;
      const target = dropTarget(document.elementFromPoint(e.clientX, e.clientY));
      if (target) applyDrop(target);
      else endDrag();
    });
    page.addEventListener("pointercancel", e => {
      if (touch?.id !== e.pointerId) return;
      touch = null;
      endDrag();
    });
    page.addEventListener("click", e => {
      if (!suppressClick || e.detail === 0) return;
      e.stopPropagation();
      e.preventDefault();
      suppressClick = false;
    }, true);
  }

  function redraw() {
    const S = DWR.State;
    const data = S.data;
    const preview = DWR.Sim.createRun();
    const stats = preview.stats;
    const full = !data.panel.includes(null);
    const filledCount = data.panel.filter(Boolean).length;
    const stocks = { potion: stats.potionStock, bomb: S.bombStock(stats), noiseBomb: S.bombStock(stats, "noiseBomb") };
    const icon = id => `<img class="pe-skill-icon" src="${DWR.Assets.iconUrl(id)}" alt="" draggable="false">`;
    function describe(id) {
      const sk = DWR.CONFIG.skills[id];
      const auto = S.autoEnabled(id);
      const action = DWR.Panel.actionHint(sk, auto);
      if (Object.hasOwn(stocks, id)) {
        return `${stocks[id] ? `На старте ×${stocks[id]}` : "Подбирается в бою"} · ${action}`;
      }
      const { cost, duration } = DWR.Sim.skillStatus(preview, id);
      const resource = cost ? `${cost} ${RESOURCES[sk.res]}` : "Без затрат";
      const timing = sk.type === "auto" ? "С автоатакой" : `Перезарядка ${duration.toLocaleString("ru-RU")} с`;
      const mode = sk.auto ? ` · Авто ${auto ? "вкл." : "выкл."}` : "";
      return `${resource} · ${timing}${mode} · ${action}`;
    }

    const slots = data.panel.map((item, i) => {
      const hotkey = esc(data.settings.skillHotkeys[i].label);
      const keycap = DWR.PLATFORM.touch ? "" : `<kbd class="pe-slot-hotkey" title="${hotkey}">${hotkey}</kbd>`;
      if (item === null) {
        return `<div class="pe-slot pe-slot-empty" data-slot="${i}">${keycap}<span>Свободно</span></div>`;
      }
      const sk = DWR.CONFIG.skills[item];
      return `<button class="pe-slot pe-slot-filled" draggable="true" data-slot="${i}" data-drag-skill="${item}"
        data-label="${esc(sk.name)}${DWR.PLATFORM.touch ? "" : " · клавиша " + hotkey}" data-detail="${esc(describe(item))}">
        ${keycap}
        ${icon(item)}
        <span class="pe-slot-name">${esc(sk.name)}</span>
        ${Object.hasOwn(stocks, item) ? (stocks[item] ? `<span class="pe-slot-badge">×${stocks[item]}</span>` : '<span class="pe-slot-owner">Подбирается в бою</span>')
          : `<span class="pe-slot-owner">${DWR.CONFIG.heroes[sk.owner].name}</span>`}
      </button>`;
    }).join("");

    const available = Object.keys(DWR.CONFIG.skills)
      .filter(id => S.hasSkill(id) && !data.panel.includes(id))
      .map(id => {
        const sk = DWR.CONFIG.skills[id];
        return `<button class="pe-option" draggable="true" data-drag-skill="${id}" ${full ? 'aria-pressed="false"' : ""}>
          ${icon(id)} <span><strong>${esc(sk.name)}</strong><small>${esc(describe(id))}</small></span>
          <span class="pe-add" aria-hidden="true">${full ? "⇄" : "+"}</span>
        </button>`;
      });

    const el = document.getElementById("screen-panel");
    const scrollTop = el.querySelector(".pe-available")?.scrollTop ?? 0;
    el.innerHTML = `
      <main class="up-page pe-page">
        <header class="up-header">
          <h2 class="scr-h2">Панель навыков</h2>
          <button class="btn pe-back" type="button">Назад</button>
        </header>
        <div class="pe-layout">
          <section class="pe-loadout" aria-labelledby="pe-slots-title">
            <div class="pe-section-head">
              <h3 id="pe-slots-title">Слоты панели <small aria-label="Занято ${filledCount} из ${data.panel.length}">${filledCount} / ${data.panel.length}</small></h3>
              <button class="btn pe-clear" type="button"${filledCount ? "" : " disabled"}>Очистить панель</button>
            </div>
            <div class="pe-slots" style="--slot-count:${data.panel.length}">${slots}</div>
            <p class="pe-hint" role="status">Перетащите карточку, чтобы поменять её место. Нажмите на занятый слот, чтобы освободить его.</p>
          </section>
          <section class="pe-available" aria-labelledby="pe-available-title">
            <div class="pe-section-head">
              <h3 id="pe-available-title">Доступные навыки и предметы</h3>
              ${available.length ? `<p class="pe-hint">${full ? "Панель полна. Нажмите на карточку, затем на слот для замены." : DWR.PLATFORM.touch ? "Коснитесь карточки или перетащите её за «+» в нужный слот." : "Нажмите на карточку или перетащите её в нужный слот."}</p>` : ""}
            </div>
            ${available.length ? `<div class="pe-options">${available.join("")}</div>`
              : '<p class="pe-hint pe-empty">Все доступные навыки и предметы уже на панели.</p>'}
          </section>
        </div>
      </main>`;
    el.querySelector(".pe-available").scrollTop = scrollTop;
    const page = el.querySelector(".pe-page");
    page.querySelector(".pe-back").addEventListener("click", () => DWR.showScreen("location"));
    page.querySelector(".pe-clear").addEventListener("click", _clear);
    bindSelection(page);
    bindSkillDrag(page);
  }

  return { redraw, _remove, _place, _clear };
})();
