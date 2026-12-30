// Host-only entry point. The caller supplies a verified installation identity,
// a resolved, self-contained HTML entry, and explicitly approved host functions.
// Never populate grants or the storage identity from an incoming message.
function openPlugin({ id, name, html, capabilities = [] }, grants = new Map()) {
  if (typeof id !== "string" || !/^[a-z0-9][a-z0-9._-]*$/.test(id) ||
      typeof name !== "string" || !name.trim() || typeof html !== "string" || !html.trim() ||
      !Array.isArray(capabilities) || !capabilities.every(k => typeof k === "string"))
    throw Error("Invalid plugin entry");

  const allowed = new Map();
  for (const key of capabilities)
    if (typeof grants.get(key) === "function") allowed.set(key, grants.get(key));

  const frame = document.createElement("iframe");
  frame.title = name;
  frame.hidden = true;
  frame.style.cssText = "border:0;width:100%;flex:1;min-height:0";
  frame.sandbox = "allow-scripts";
  frame.referrerPolicy = "no-referrer";
  const policy = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; " +
    "img-src data: blob:; media-src data: blob:; font-src data:; base-uri 'none'; form-action 'none'";
  frame.srcdoc = '<!doctype html><meta http-equiv="Content-Security-Policy" content="' + policy + '">' + html;

  const row = { key: String(++serial), name, plugin: { sync, dispose } };
  const prefix = slot + ":plugin:" + id + ":";
  const { port1: port, port2 } = new MessageChannel();
  const lifetime = new AbortController();
  let foreground, connected = false, closed = false;
  function environment() {
    return {
      language: L("zh-CN", "en"),
      theme: document.documentElement.dataset.theme,
      density: state.density,
      reducedMotion: pluginMotion.matches,
      active: !frame.hidden && !document.hidden && !leavingPage,
    };
  }
  function sync() {
    frame.hidden = current !== row || route !== "plugin";
    frame.title = row.name;
    if (!connected || closed) return;
    const env = environment();
    if (foreground && !env.active) foreground.abort();
    if (env.active && !foreground) foreground = new AbortController();
    if (!env.active) foreground = null;
    port.postMessage({ type: "environment", ...env });
  }
  function dispose() {
    if (closed) return;
    closed = true;
    foreground?.abort();
    lifetime.abort();
    if (connected) port.postMessage({ type: "dispose" });
    port.close();
    port2.close();
    // Removal is authoritative even when the guest ignores dispose.
    frame.remove();
  }

  // The port belongs to this frame alone. No global window message dispatcher.
  frame.addEventListener("load", () => {
    if (closed) return;
    if (connected) {
      // Do not give a navigated document a fresh channel.
      prune(t => t !== row);
      return;
    }
    connected = true;
    frame.contentWindow.postMessage({
      type: "init", version: 1, capabilities: [...allowed.keys()], ...environment(),
    }, "*", [port2]);
    if (environment().active) foreground = new AbortController();
  }, { signal: lifetime.signal });

  port.onmessage = async ({ data }) => {
    if (closed || !data || typeof data !== "object") return;
    const { requestId, type, key, value } = data;
    if (!Number.isSafeInteger(requestId)) return;
    function reply(result) {
      if (!closed) port.postMessage({ type: "result", requestId, ...result });
    }
    try {
      if (typeof key !== "string" || !key) return reply({ error: "invalid_key" });
      const storageKey = prefix + key;
      switch (type) {
        case "get":
          return reply({ value: JSON.parse(localStorage.getItem(storageKey)) });
        case "set": {
          const json = JSON.stringify(value);
          if (json === undefined) return reply({ error: "invalid_value" });
          localStorage.setItem(storageKey, json);
          return reply({ value: true });
        }
        case "delete":
          localStorage.removeItem(storageKey);
          return reply({ value: true });
        case "capability": {
          if (!allowed.has(key)) return reply({ error: "denied" });
          if (!foreground) return reply({ error: "inactive" });
          const { signal } = foreground;
          const result = await allowed.get(key)(value, signal);
          return reply(signal.aborted ? { error: "inactive" } : { value: result });
        }
        default:
          reply({ error: "unknown_request" });
      }
    } catch {
      reply({ error: type === "capability" ? "capability_failed" : "storage_failed" });
    }
  };
  desk.push(row);
  page.after(frame);
  activate(row);
  return row;
}

const pluginMotion = matchMedia("(prefers-reduced-motion: reduce)");
let leavingPage = false;
function syncPlugins() {
  for (const t of desk) t.plugin?.sync();
}
pluginMotion.addEventListener("change", syncPlugins);
document.addEventListener("visibilitychange", syncPlugins);
window.addEventListener("pagehide", () => { leavingPage = true; syncPlugins(); });
window.addEventListener("pageshow", () => { leavingPage = false; syncPlugins(); });
window.addEventListener("languagechange", () => {
  if (state.language === "system") {
    applyLanguage();
    syncPlugins();
  }
});
