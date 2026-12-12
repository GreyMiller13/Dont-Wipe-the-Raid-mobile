// DWR :: input.js — мобильный ввод: pointer events (тач и мышь), долгое нажатие вместо ПКМ,
// преобразование координат canvas и передача ввода в Run. Клавиатура оставлена для отладки на десктопе.
"use strict";
window.DWR = window.DWR || {};

// Платформа без точного указателя (палец) — тач-режим подсказок и скрытия хоткеев.
DWR.PLATFORM = { touch: window.matchMedia("(pointer: coarse)").matches };

DWR.Input = (function () {
  const KEY_LABELS = {
    " ": "Space", Escape: "Esc", Control: "Ctrl", CapsLock: "Caps", NumLock: "Num Lock",
    ScrollLock: "ScrLk", Backspace: "Bksp", PageUp: "PgUp", PageDown: "PgDn",
    Insert: "Ins", Delete: "Del", PrintScreen: "PrtSc", ContextMenu: "Menu",
    ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→"
  };
  const NUMPAD_LABELS = { Add: "+", Subtract: "−", Multiply: "*", Divide: "/", Decimal: ".", Comma: ",", Equal: "=" };
  const LONG_PRESS_MS = 450, LONG_PRESS_SLIP = 12;
  const api = { x: -1, y: -1, readSkillKey, touch: DWR.PLATFORM.touch };

  function skillKeyCode(event) {
    if (event.code && event.code !== "Unidentified") return event.code;
    if (event.key && event.key !== "Unidentified") return "key:" + event.key;
    return null;
  }

  function readSkillKey(event) {
    const code = skillKeyCode(event);
    if (!code) return null;
    const { key } = event;
    let label = Object.hasOwn(KEY_LABELS, key) ? KEY_LABELS[key] : key;
    if (code.startsWith("Numpad")) {
      const suffix = code.slice(6);
      label = "Num " + (Object.hasOwn(NUMPAD_LABELS, suffix) ? NUMPAD_LABELS[suffix] : suffix);
    } else {
      const modifier = /^(Control|Shift|Alt|Meta)(Left|Right)$/.exec(code);
      if (modifier) label = (KEY_LABELS[modifier[1]] ?? modifier[1]) + " " + (modifier[2] === "Left" ? "L" : "R");
      else if (!label || label === "Unidentified" || label === "Dead") label = code;
      else if (label.length === 1) label = label.toUpperCase();
    }
    return { code, label };
  }

  function isSingleKey(event) {
    if (event.key === "AltGraph") return !event.metaKey && !event.shiftKey;
    return (!event.ctrlKey || event.key === "Control") &&
      (!event.altKey || event.key === "Alt") &&
      (!event.metaKey || event.key === "Meta") &&
      (!event.shiftKey || event.key === "Shift");
  }

  function init() {
    const cv = document.getElementById("game-canvas");
    let suppressClick = false;
    let activePointer = null;
    const inGame = () => DWR.currentScreen() === "game" && DWR.Run;
    const toCanvas = (e) => {
      const r = cv.getBoundingClientRect();
      const { h } = DWR.CONFIG.canvas;
      api.x = (e.clientX - r.left) * (cv.width / r.width);
      api.y = (e.clientY - r.top) * (cv.height / r.height) - (cv.height - h) / 2;
    };

    let longPressTimer;
    let pressX, pressY;

    cv.addEventListener("pointerdown", e => {
      if (!inGame() || !e.isPrimary || e.button !== 0 || activePointer !== null) return;
      activePointer = e.pointerId;
      suppressClick = false;
      toCanvas(e);
      if (e.pointerType === "touch") {
        pressX = api.x;
        pressY = api.y;
        longPressTimer = setTimeout(() => {
          if (!inGame() || !DWR.Run.onContextMenu(pressX, pressY)) return;
          suppressClick = true;
          DWR.Run.cancelAim(pressX, pressY);
          navigator.vibrate?.(20);
        }, LONG_PRESS_MS);
      }
      DWR.Run.onDown(api.x, api.y);
    });

    cv.addEventListener("pointermove", e => {
      if (!e.isPrimary || (e.pointerType === "touch" && e.pointerId !== activePointer)) return;
      toCanvas(e);
      if (e.pointerType === "touch" && Math.hypot(api.x - pressX, api.y - pressY) > LONG_PRESS_SLIP) {
        clearTimeout(longPressTimer);
      }
      if (inGame()) DWR.Run.onMouseMove(api.x, api.y, e.pointerType === "touch");
    });

    window.addEventListener("pointerup", e => {
      if (e.pointerId !== activePointer) return;
      clearTimeout(longPressTimer);
      activePointer = null;
      if (!inGame()) return;
      toCanvas(e);
      suppressClick = DWR.Run.onUp(api.x, api.y, e.pointerType === "touch") || suppressClick;
    });

    window.addEventListener("pointercancel", e => {
      if (e.pointerId !== activePointer) return;
      clearTimeout(longPressTimer);
      activePointer = null;
      if (inGame()) DWR.Run.cancelAim(api.x, api.y);
    });

    cv.addEventListener("pointerleave", e => {
      if (e.pointerType === "touch") return; // тач-указатель покидает canvas только после отпускания
      api.x = api.y = -1;
      if (inGame()) DWR.Run.onMouseMove(api.x, api.y);
    });

    cv.addEventListener("click", e => {
      if (!inGame()) return;
      if (suppressClick) { suppressClick = false; return; }
      toCanvas(e);
      DWR.Run.onClick(api.x, api.y, e.pointerType === "touch");
    });

    document.getElementById("stage").addEventListener("contextmenu", e => {
      e.preventDefault();
      if (e.target !== cv || !inGame() || e.button !== 2) return;
      toCanvas(e);
      DWR.Run.onContextMenu(api.x, api.y);
    });

    window.addEventListener("blur", () => {
      clearTimeout(longPressTimer);
      activePointer = null;
      api.x = api.y = -1;
      if (inGame() && DWR.Run.cancelAim(api.x, api.y)) suppressClick = true;
    });

    window.addEventListener("keydown", e => {
      if (!inGame() || e.defaultPrevented || e.isComposing) return;
      if (e.key === "Escape" && !e.repeat && DWR.Run.cancelAim(api.x, api.y)) {
        suppressClick = true;
        e.preventDefault();
        return;
      }
      if (!isSingleKey(e)) return;
      const code = skillKeyCode(e);
      if (!code) return;
      const slot = DWR.State.data.settings.skillHotkeys.findIndex(binding => binding.code === code);
      if (slot !== -1 && !DWR.Run.state?.menu) {
        if (e.repeat || DWR.Run.onSkillKey(slot, api.x, api.y)) e.preventDefault();
        return;
      }
      if (e.repeat) return;
      if ((e.key === "Escape" && DWR.Run.togglePause(api.x, api.y)) ||
          (e.key === "ArrowLeft" && DWR.Run.openRetreat(api.x, api.y)) ||
          (e.key === "ArrowRight" && DWR.Run.advance())) {
        e.preventDefault();
      }
    });
  }
  if (document.readyState !== "loading") init();
  else document.addEventListener("DOMContentLoaded", init);
  return api;
})();
