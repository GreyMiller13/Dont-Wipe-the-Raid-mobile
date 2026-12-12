// DWR :: cloud-profile.js — сессия профиля и фоновое сохранение прогресса.
"use strict";
window.DWR = window.DWR || {};

DWR.CloudProfile = (function () {
  const State = DWR.State;
  const serverOrigin = "https://dontwipetheraid.duckdns.org";
  const remoteClient = ["https://localhost", "http://127.0.0.1:8787", "http://localhost:8787"].includes(location.origin);
  const supported = remoteClient;
  const api = serverOrigin + "/api/remote/";
  // На локальном адресе могли остаться копии из прежней тестовой базы.
  const prefix = DWR.CONFIG.saveKey + (remoteClient ? ":cloud:vps:" : ":cloud:");
  const activeKey = prefix + "active";
  const sessionKey = prefix + "session";
  const cacheKey = id => prefix + "profile:" + id;
  let sessionInMemory;
  let available = false;
  let profile = null;
  let busy = false;
  let status = "Гостевая игра";
  let syncFailed = false;
  let initial;
  let inFlight;
  let timer;
  let checkingMenu = false;
  let checkAfterDialog = false;

  function read(key) {
    try { return JSON.parse(localStorage.getItem(key)); } catch (error) { return null; }
  }

  function write(key, value) {
    try {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (error) { return false; }
  }

  function remoteSession() {
    const stored = sessionInMemory === undefined ? read(sessionKey) : sessionInMemory;
    return typeof stored?.id === "string" && /^[a-f0-9]{64}$/.test(stored.token) ? stored : null;
  }

  function setRemoteSession(session) {
    sessionInMemory = write(sessionKey, session) ? undefined : session;
  }

  function rememberLogin(result) {
    if (!remoteClient) return;
    if (!/^[a-f0-9]{64}$/.test(result.sessionToken)) {
      throw new ApiError(0, "Сервер не подтвердил сессию профиля.");
    }
    setRemoteSession({ id: result.profile.id, token: result.sessionToken });
  }

  function notify(progressChanged = false) {
    document.dispatchEvent(new CustomEvent("cloudprofilechange", { detail: { progressChanged } }));
  }

  function setStatus(message, failed = false) {
    if (status === message && syncFailed === failed) return;
    status = message;
    syncFailed = failed;
    notify();
  }

  class ApiError extends Error {
    constructor(statusCode, message) {
      super(message);
      this.statusCode = statusCode;
    }
  }

  async function request(path, method = "GET", body, timeout = 7000) {
    const session = remoteClient ? remoteSession() : null;
    const options = {
      method, headers: {}, cache: "no-store", credentials: remoteClient ? "omit" : "same-origin",
      redirect: "error", signal: AbortSignal.timeout(timeout)
    };
    if (session) options.headers.Authorization = "Bearer " + session.token;
    if (body !== undefined) {
      options.headers["Content-Type"] = "application/json";
      options.body = JSON.stringify(body);
    }
    let response;
    try {
      response = await fetch(api + path, options);
    } catch (error) {
      throw new ApiError(0, "Сервер профилей недоступен. Проверьте подключение и повторите.");
    }
    if (!response.ok) {
      if (response.status === 401 && path === "login") throw new Error("Ключ входа не подошёл.");
      const message = {
        401: "Сессия профиля завершилась.",
        409: "Сохранение или сессия изменились на другом устройстве или в другой сессии.",
        429: "Слишком много попыток. Попробуйте позже."
      }[response.status] || "Сервер профилей не выполнил запрос. Попробуйте ещё раз.";
      throw new ApiError(response.status, message);
    }
    let result;
    try {
      result = await response.json();
    } catch (error) {
      throw new ApiError(0, "Сервер профилей вернул неполный ответ.");
    }
    if (remoteClient && (path === "session" || path === "logout")) {
      if (remoteSession()?.token !== session?.token) {
        throw new ApiError(409, "Сессия профиля изменилась в другой сессии.");
      }
      if (session && (path === "logout" || result?.profile === null)) setRemoteSession(null);
    }
    return result;
  }

  function validProfile(value) {
    return typeof value?.id === "string" && value.id.length > 0 &&
      Number.isInteger(value.revision) && value.revision >= 0 &&
      value.save && typeof value.save === "object" && !Array.isArray(value.save);
  }

  function readCache(id) {
    const value = typeof id === "string" ? read(cacheKey(id)) : null;
    return validProfile(value) && value.id === id ? value : null;
  }

  function checkCache(current) {
    const latest = readCache(current.id);
    if ((!remoteClient || remoteSession()?.id === current.id) && (latest?.stamp ?? null) === current.stamp) return true;
    markConflict(current);
    return false;
  }

  function updateCache(current) {
    if (!checkCache(current)) {
      current.onDevice = false;
      return;
    }
    // Метка отделяет локальные копии с одинаковой серверной ревизией.
    const stamp = Date.now() + ":" + Math.random();
    const { id, revision, save, dirty, uncertain } = current;
    current.onDevice = write(cacheKey(id), { id, revision, save, dirty, uncertain, stamp });
    if (current.onDevice) current.stamp = stamp;
  }

  function markConflict(current) {
    current.conflicted = true;
    clearTimeout(timer);
    timer = undefined;
    if (current === profile) setStatus("Сохранение изменилось на другом устройстве или в другой сессии. Можно загрузить серверную копию.");
  }

  function sameSave(left, right) {
    const sortKeys = (_, value) => value && typeof value === "object" && !Array.isArray(value)
      ? Object.fromEntries(Object.keys(value).sort().map(key => [key, value[key]]))
      : value;
    return JSON.stringify(left, sortKeys) === JSON.stringify(right, sortKeys);
  }

  async function getSession(timeout) {
    const result = await request("session", "GET", undefined, timeout);
    if (result?.profile !== null && !validProfile(result?.profile)) {
      throw new Error("Сервер профилей вернул неверное сохранение.");
    }
    available = true;
    return result.profile;
  }

  function activate(remote, { cache, discard = false, guest = false, preserveActive = false } = {}) {
    if (!remote && !cache) {
      profile = null;
      syncFailed = false;
      if (!preserveActive) write(activeKey, null);
      if (guest) State.load();
      status = "Гостевая игра";
      notify(guest);
      return;
    }
    const local = cache || readCache(remote.id);
    let current = {
      ...(remote || local),
      dirty: false,
      conflicted: false,
      uncertain: null,
      stamp: local?.stamp ?? null
    };
    // Пока GET был в пути, соседняя вкладка могла получить более новую ревизию.
    if (remote && local?.revision > remote.revision) {
      current = { ...local, conflicted: false };
    } else if (local?.dirty && !discard) {
      if (!remote || remote.revision === local.revision) {
        current = { ...local, conflicted: false };
      } else if (remote.revision > local.revision && !sameSave(local.save, remote.save)) {
        const accepted = remote.revision === local.revision + 1 && sameSave(local.uncertain, remote.save);
        current = { ...local, conflicted: !accepted };
        if (accepted) {
          current.revision = remote.revision;
          current.uncertain = null;
        }
      }
    }
    current.onDevice = Boolean(local);
    const interrupted = Boolean(current.save.raidStats?.active);
    State.restore(current.save);
    if (interrupted) {
      current.save = structuredClone(State.data);
      current.dirty = true;
    }
    profile = current;
    syncFailed = !remote;
    write(activeKey, current.id);
    if (discard || interrupted || !local || current.revision !== local.revision ||
        current.dirty !== local.dirty) updateCache(current);
    status = remote ? "Прогресс сохранён в профиле" : "Нет связи. Загружено сохранение с этого устройства.";
    if (current.conflicted) markConflict(current);
    else if (current.dirty && remote) status = "Сохранение ожидает синхронизации";
    notify(true);
    schedule();
  }

  async function start() {
    if (!supported) return;
    const session = remoteClient ? remoteSession() : null;
    if (remoteClient && !session) {
      available = true;
      return;
    }
    const cache = readCache(remoteClient ? session.id : read(activeKey));
    try {
      activate(await getSession(1800));
    } catch (error) {
      if (cache && (!remoteClient || remoteSession()?.id === cache.id)) {
        available = true;
        activate(null, { cache });
      } else {
        notify();
      }
    }
  }

  function init() {
    return initial ??= start();
  }

  function schedule(delay = 500) {
    if (!profile?.dirty || profile.conflicted || busy || timer !== undefined) return;
    timer = setTimeout(() => {
      timer = undefined;
      void flush();
    }, delay);
  }

  function persist(data) {
    if (!profile) return false;
    profile.save = structuredClone(data);
    profile.dirty = true;
    updateCache(profile);
    if (!profile.conflicted && !profile.onDevice) setStatus("Локальная копия недоступна. Прогресс ожидает синхронизации.");
    else if (!profile.conflicted && status === "Прогресс сохранён в профиле") setStatus("Сохранение ожидает синхронизации");
    schedule();
    return true;
  }

  async function sendSave(current, save) {
    const { id: profileId, revision } = current;
    const result = await request("save", "PUT", { profileId, revision, save });
    if (!Number.isInteger(result?.revision) || result.revision <= revision) {
      throw new ApiError(0, "Сервер профилей вернул неверную ревизию.");
    }
    return result.revision;
  }

  function acceptSave(current, revision, saved) {
    current.revision = revision;
    current.dirty = current.save !== saved;
    current.uncertain = null;
    const latest = readCache(current.id);
    if (!current.dirty && latest?.revision === revision && !latest.dirty && sameSave(latest.save, saved)) {
      current.stamp = latest.stamp;
      current.onDevice = true;
    } else {
      updateCache(current);
    }
    if (!current.conflicted) setStatus(current.dirty ? "Сохранение ожидает синхронизации" : "Прогресс сохранён в профиле");
  }

  async function sync(current) {
    if (current.conflicted || !checkCache(current)) return false;
    const sent = current.save;
    try {
      acceptSave(current, await sendSave(current, sent), sent);
      return !current.conflicted;
    } catch (error) {
      if (error.statusCode === 409) {
        try {
          const remote = await getSession();
          if (remote?.id === current.id && remote.revision > current.revision) {
            if (sameSave(remote.save, sent)) {
              acceptSave(current, remote.revision, sent);
              return !current.conflicted;
            }
            if (remote.revision === current.revision + 1 && sameSave(remote.save, current.uncertain)) {
              acceptSave(current, remote.revision, current.uncertain);
              return !current.conflicted;
            }
          }
        } catch (sessionError) { /* Сохраняем локальную копию до явного обновления. */ }
        markConflict(current);
      } else if (error.statusCode === 401) {
        markConflict(current);
      } else {
        // Если ответ потерялся, проверим этот снимок на следующем конфликте ревизии.
        if (error.statusCode === 0 || error.statusCode >= 500) current.uncertain ??= sent;
        updateCache(current);
        if (!current.conflicted) setStatus(current.onDevice
          ? "Не удалось синхронизировать. Прогресс сохранён на этом устройстве."
          : "Не удалось сохранить прогресс. Он доступен в открытой игре.", true);
      }
      return false;
    }
  }

  function syncPending() {
    if (inFlight) return inFlight;
    if (!profile?.dirty) return Promise.resolve(!profile?.conflicted);
    inFlight = sync(profile).then(saved => {
      inFlight = undefined;
      schedule(saved ? 500 : 8000);
      return saved;
    });
    return inFlight;
  }

  function flush() {
    clearTimeout(timer);
    timer = undefined;
    return busy ? (inFlight || Promise.resolve(false)) : syncPending();
  }

  async function ensureSynced() {
    if (profile?.conflicted || (profile && !checkCache(profile))) throw new Error(status);
    do {
      if (!await syncPending()) throw new Error(status);
    } while (profile?.dirty);
  }

  async function operate(action, needsServer = true) {
    if (busy) throw new Error("Дождитесь завершения операции с профилем.");
    if (needsServer && !available) throw new Error("Сервер профилей недоступен.");
    busy = true;
    notify();
    try {
      await inFlight;
      return await action();
    } catch (error) {
      if (error.statusCode === 401 || error.statusCode === 409) {
        if (profile) markConflict(profile);
      } else if (error.statusCode === 0 || error.statusCode >= 500) {
        if (!profile) available = false;
        else if (!profile.conflicted) setStatus("Не удалось связаться с сервером профилей. Повторите попытку.", true);
      }
      throw error;
    } finally {
      busy = false;
      notify();
      schedule();
    }
  }

  function create(save = State.data) {
    return operate(async () => {
      if (profile) throw new Error("В этой игре уже открыт профиль.");
      const existing = await getSession();
      if (existing) {
        activate(existing);
        throw new Error("Профиль уже создан. Если ключ потерян, выпустите новый в меню профиля.");
      }
      try {
        const result = await request("profiles", "POST", { save });
        if (!validProfile(result?.profile) || typeof result.key !== "string" || !result.key) {
          throw new ApiError(0, "Ответ о создании профиля не получен.");
        }
        rememberLogin(result);
        activate(result.profile);
        return result.key;
      } catch (error) {
        if (error.statusCode !== 0 && error.statusCode !== 409) throw error;
        try {
          const created = await getSession(1800);
          if (created) activate(created);
        } catch (sessionError) { /* Следующая попытка начнётся с проверки сессии. */ }
        throw new Error(profile
          ? "Профиль открыт. Выпустите новый ключ в меню профиля."
          : "Создание профиля не подтверждено. Повторите попытку, когда появится связь.");
      }
    });
  }

  function login(key) {
    return operate(async () => {
      await ensureSynced();
      const result = await request("login", "POST", { key: key.trim() });
      if (!validProfile(result?.profile)) throw new Error("Сервер профилей вернул неверное сохранение.");
      rememberLogin(result);
      activate(result.profile);
    });
  }

  function logout() {
    return operate(async () => {
      if (!profile) return;
      const current = profile;
      if (!current.conflicted && checkCache(current)) {
        try {
          await ensureSynced();
        } catch (error) {
          if (!current.conflicted) throw error;
        }
      }
      try {
        await request("logout", "POST", { profileId: current.id });
        activate(null, { guest: true });
      } catch (error) {
        if (error.statusCode !== 0 && error.statusCode !== 401 && error.statusCode !== 409) throw error;
        const remote = await getSession(1800);
        if (remote?.id === current.id) throw error;
        activate(null, { guest: true, preserveActive: Boolean(remote) });
      }
    });
  }

  function rotateKey() {
    return operate(async () => {
      if (!profile) throw new Error("Сначала войдите в профиль.");
      const result = await request("rotate-key", "POST", { profileId: profile.id });
      if (typeof result?.key !== "string" || !result.key) throw new Error("Ответ с ключом не получен. Выпустите новый ключ.");
      return result.key;
    });
  }

  function newGame(flags) {
    return operate(async () => {
      const save = State.newGameData(flags);
      if (profile) {
        await ensureSynced();
        const current = profile;
        let revision;
        try {
          revision = await sendSave(current, save);
        } catch (error) {
          if (error.statusCode !== 0) throw error;
          const remote = await getSession(1800).catch(() => null);
          if (remote?.id !== current.id || remote.revision <= current.revision || !sameSave(remote.save, save)) throw error;
          revision = remote.revision;
        }
        State.restore(save);
        current.save = save;
        acceptSave(current, revision, save);
      } else {
        State.restore(save);
        State.save();
      }
      notify(true);
    }, false);
  }

  function reconnect() {
    return operate(async () => {
      if (!supported) throw new Error("Сервер профилей недоступен.");
      // Повторное подключение не даёт разрешения отбросить локальные изменения.
      if (profile) await ensureSynced();
      const remote = await getSession();
      if (profile && (remote?.id !== profile.id || remote.revision !== profile.revision || !checkCache(profile))) {
        markConflict(profile);
        return;
      }
      if (profile) setStatus("Прогресс сохранён в профиле");
      else if (remote) activate(remote);
    }, false);
  }

  function refresh() {
    return operate(async () => {
      const remote = await getSession();
      activate(remote, { discard: remote?.id === profile?.id, guest: !remote });
    });
  }

  function canUpdateMenu(current) {
    if (profile !== current || busy || inFlight || current.dirty || current.conflicted ||
        document.hidden || DWR.currentScreen?.() !== "menu" || State.data.raidStats?.active) return false;
    if (document.querySelector("dialog[open]")) {
      checkAfterDialog = true;
      return false;
    }
    return true;
  }

  async function checkMenuProgress() {
    const current = profile;
    if (!current || checkingMenu || !canUpdateMenu(current)) return;
    checkingMenu = true;
    const revision = current.revision;
    try {
      const remote = await getSession();
      if (!canUpdateMenu(current) || revision !== current.revision) return;
      if (remote?.id !== current.id) {
        markConflict(current);
        return;
      }
      if (remote.revision > revision && !remote.save.raidStats?.active && !readCache(current.id)?.dirty) {
        activate(remote);
      } else if (remote.revision === revision) {
        setStatus("Прогресс сохранён в профиле");
      }
    } catch (error) {
      if (canUpdateMenu(current)) setStatus("Нет связи с сервером. Используется копия на этом устройстве.", true);
    } finally {
      checkingMenu = false;
    }
  }

  if (supported) {
    addEventListener("focus", checkMenuProgress);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) void checkMenuProgress(); });
    document.addEventListener("close", () => {
      if (checkAfterDialog) {
        checkAfterDialog = false;
        void checkMenuProgress();
      }
    }, true);
    addEventListener("online", () => {
      if (profile?.dirty) void flush();
      else if (profile) void checkMenuProgress();
      // Возврат сети не должен заменять начатую гостевую партию профилем из сессии.
      else if (!available && !busy) getSession(1800).then(() => notify()).catch(() => {});
    });
    addEventListener("storage", event => {
      if (profile && event.key === activeKey && read(activeKey) !== profile.id) markConflict(profile);
      if (profile && remoteClient && (event.key === sessionKey || event.key === null) &&
          remoteSession()?.id !== profile.id) markConflict(profile);
    });
  }

  return {
    get hostedGameUrl() { return supported ? null : serverOrigin + "/"; },
    get localServer() { return false; },
    get saveMode() {
      if (!profile) return "guest";
      if (profile.conflicted || syncFailed) return "error";
      return profile.dirty ? "pending" : "cloud";
    },
    get available() { return available; },
    get profileId() { return profile?.id ?? null; },
    get status() { return status; },
    get busy() { return busy; },
    get conflicted() { return Boolean(profile?.conflicted); },
    init, persist, flush, create, login, logout, rotateKey, newGame, reconnect, refresh
  };
})();
