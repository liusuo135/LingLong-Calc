// Permissions Policy can delegate an API, never grant OS permission.
const pluginFeatures = {
  location:["geolocation"], camera:["camera"], microphone:["microphone"],
  accelerometer:["accelerometer"], gyroscope:["gyroscope"], magnetometer:["magnetometer"],
  light:["ambient-light-sensor"], bluetooth:["bluetooth"], usb:["usb"], nfc:["nfc"],
  clipboard:["clipboard-read","clipboard-write"]
};
// This runs inside the sandbox. Report exposed APIs without prompting or opening hardware.
function guestProbe() {
  function probe(event) {
    if (event.source !== parent || event.data?.type !== "init" || !event.ports.length) return;
    removeEventListener("message",probe);
    const n = navigator;
    const probes = {
      network:()=>window.fetch, location:()=>n.geolocation,
      microphone:()=>n.mediaDevices?.getUserMedia, camera:()=>n.mediaDevices?.getUserMedia,
      accelerometer:()=>window.Accelerometer || window.DeviceMotionEvent,
      gyroscope:()=>window.Gyroscope || window.DeviceOrientationEvent,
      magnetometer:()=>window.Magnetometer, light:()=>window.AmbientLightSensor,
      barometer:()=>window.Barometer, vibration:()=>n.vibrate, bluetooth:()=>n.bluetooth,
      usb:()=>n.usb, nfc:()=>window.NDEFReader, clipboard:()=>n.clipboard,
      notifications:()=>window.Notification, import:()=>window.FileReader,
      export:()=>URL.createObjectURL, template:()=>URL.createObjectURL
    };
    event.data.nativeCapabilities = event.data.declared.filter(key=>{
      try { return Object.hasOwn(probes,key) && !!probes[key](); } catch { return false; }
    });
  }
  addEventListener("message",probe);
}

// Host-only entry point. The caller supplies a verified installation identity,
// a resolved, self-contained HTML entry, and explicitly approved host functions.
// Never populate grants or the storage identity from an incoming message.
function openPlugin({ id, name, html, source = officialBase, files = new Map(), capabilities = [] }, grants = new Map()) {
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
  const declared = new Set(capabilities);
  const downloads = declared.has("export") || declared.has("template");
  frame.sandbox = downloads ? "allow-scripts allow-downloads" : "allow-scripts";
  const supported = document.featurePolicy?.features?.();
  frame.allow = Object.entries(pluginFeatures).flatMap(([key,features]) =>
    features.filter(f=>!supported || supported.includes(f))
      .map(f=>f+(declared.has(key) ? " *" : " 'none'"))).join("; ");
  frame.referrerPolicy = "no-referrer";
  const policy = "default-src 'none'; script-src 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'unsafe-inline'; " +
    (declared.has("network") ? "connect-src https:; " : "") +
    "img-src data: blob:; media-src data: blob:; font-src data:; base-uri 'none'; form-action 'none'";
  frame.srcdoc = '<!doctype html><meta http-equiv="Content-Security-Policy" content="' + policy + '">' +
    '<script>('+guestProbe.toString()+')()<\/script>' + html;

  const row = { key: String(++serial), name, packageId:id, plugin: { sync, dispose } };
  // Never assign legacy, unscoped data to an unverified new source.
  const prefix = slot + ":guest:" + JSON.stringify([source,id]) + ":";
  const { port1: port, port2 } = new MessageChannel();
  const lifetime = new AbortController();
  let foreground, lastEnvironment, connected = false, closed = false;
  function environment() {
    return {
      hostVersion: version,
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
    const snapshot = JSON.stringify(env);
    if (snapshot === lastEnvironment) return;
    lastEnvironment = snapshot;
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
    const env = environment();
    lastEnvironment = JSON.stringify(env);
    frame.contentWindow.postMessage({
      type: "init", version: 1, capabilities: [...allowed.keys()], declared:[...declared],
      resources:[...files.keys()], ...env,
    }, "*", [port2]);
    if (env.active) foreground = new AbortController();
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
        case "resource": {
          if (!files.has(key)) return reply({error:"not_found"});
          const bytes = files.get(key).slice(0);
          return port.postMessage({type:"result",requestId,value:bytes},[bytes]);
        }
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
          if (!declared.has(key)) return reply({ error:"denied" });
          if (!allowed.has(key)) return reply({ error:"unsupported" });
          if (!foreground) return reply({ error: "inactive" });
          const { signal } = foreground;
          let result;
          try { result = await allowed.get(key)(value, signal); }
          catch { return reply({error:signal.aborted ? "inactive" : "capability_failed"}); }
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
  return row;
}

const pluginMotion = matchMedia("(prefers-reduced-motion: reduce)");
let leavingPage = false;
function syncPlugins() {
  for (const t of desk) t.plugin?.sync();
}
pluginMotion.addEventListener("change", syncPlugins);
document.addEventListener("visibilitychange", syncPlugins);
window.addEventListener("pagehide", e => {
  leavingPage = true;
  syncPlugins();
  if (!e.persisted) for (const t of desk) t.plugin?.dispose();
});
window.addEventListener("pageshow", () => { leavingPage = false; syncPlugins(); });
window.addEventListener("languagechange", () => {
  if (state.language === "system") {
    applyLanguage();
    syncPlugins();
  }
});
