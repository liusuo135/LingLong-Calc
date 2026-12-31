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
    // Run before plugin listeners, then allow their first themed paint to settle.
    const channel = event.ports[0];
    const applyTheme = theme => {
      if (theme==="light" || theme==="dark") document.documentElement.dataset.theme=theme;
    };
    applyTheme(event.data.theme);
    channel.addEventListener("message",({data})=>{
      if (data?.type==="environment") applyTheme(data.theme);
    });
    requestAnimationFrame(()=>requestAnimationFrame(()=>channel.postMessage({type:"firstPaint"})));
    const n = navigator;
    const probes = {
      network:()=>window.fetch, location:()=>n.geolocation,
      microphone:()=>n.mediaDevices?.getUserMedia, camera:()=>n.mediaDevices?.getUserMedia,
      accelerometer:()=>window.Accelerometer || window.DeviceMotionEvent,
      gyroscope:()=>window.Gyroscope || window.DeviceMotionEvent,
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

// Sensor sessions belong to one installed frame, never to an ID supplied by a guest.
const sensorTypes = {
  microphone: ["麦克风","Microphone"],
  camera: ["摄像头","Camera"],
  location: ["定位","Location"],
  accelerometer: ["加速度计","Accelerometer","Accelerometer"],
  gyroscope: ["陀螺仪","Gyroscope","Gyroscope"],
  magnetometer: ["磁力计","Magnetometer","Magnetometer"],
  light: ["光线传感器","Ambient light","AmbientLightSensor"],
  barometer: ["气压计","Barometer","Barometer"]
};

function sensorAvailable(key) {
  if (!window.isSecureContext || !Object.hasOwn(sensorTypes,key)) return false;
  const ctor = sensorTypes[key][2];
  if (ctor) return typeof window[ctor] === "function" ||
    (["accelerometer","gyroscope"].includes(key) && !!window.DeviceMotionEvent);
  if (key === "location") return !!navigator.geolocation?.watchPosition;
  return !!navigator.mediaDevices?.getUserMedia &&
    (key === "camera" || !!(window.AudioContext || window.webkitAudioContext));
}

async function captureSensor(key, signal, emit, fail, rear) {
  const cleanup = fn => signal.addEventListener("abort",fn,{once:true});
  if (key === "location") {
    const watch = navigator.geolocation.watchPosition(({coords:c,timestamp})=>{
      emit({latitude:c.latitude,longitude:c.longitude,accuracy:c.accuracy,
        altitude:c.altitude,altitudeAccuracy:c.altitudeAccuracy,speed:c.speed,heading:c.heading,timestamp});
    },e=>fail(e.code===1 ? "denied" : "unavailable"),{enableHighAccuracy:true,timeout:15000});
    cleanup(()=>navigator.geolocation.clearWatch(watch));
    return;
  }

  if (key === "microphone" || key === "camera") {
    const mic = key === "microphone";
    // Resume within the host's own confirmation gesture, including on WebKit.
    const ctx = mic ? new (window.AudioContext || window.webkitAudioContext)() : null;
    if (ctx) {
      cleanup(()=>ctx.close().catch(()=>{}));
      ctx.resume().catch(()=>fail("unavailable"));
    }
    const stream = await navigator.mediaDevices.getUserMedia(mic ?
      {audio:{channelCount:1,echoCancellation:false,noiseSuppression:false,autoGainControl:false}} :
      {video:{facingMode:rear?"environment":"user",width:{ideal:640},height:{ideal:480}}});
    const release = ()=>stream.getTracks().forEach(t=>t.stop());
    if (signal.aborted) return release();
    cleanup(release);
    for (const track of stream.getTracks())
      track.addEventListener("ended",()=>fail("unavailable"),{signal});
    if (mic) {
      const source = ctx.createMediaStreamSource(stream);
      // PCM only. No monitoring, storage, calibration or network access.
      const node = ctx.createScriptProcessor(2048,1,1);
      node.onaudioprocess = e=>{
        const samples = e.inputBuffer.getChannelData(0).slice();
        emit({sampleRate:ctx.sampleRate,samples},[samples.buffer]);
      };
      cleanup(()=>{ node.onaudioprocess=null; source.disconnect(); node.disconnect(); });
      source.connect(node);
      node.connect(ctx.destination);
      return;
    }
    const video = document.createElement("video"), canvas = document.createElement("canvas");
    const draw = canvas.getContext("2d",{willReadFrequently:true});
    video.muted = video.playsInline = true;
    video.srcObject = stream;
    cleanup(()=>{ video.pause(); video.srcObject=null; });
    await video.play();
    if (signal.aborted) return;
    const timer = setInterval(()=>{
      if (video.readyState < 2) return;
      const scale = Math.min(1,640/Math.max(video.videoWidth,video.videoHeight));
      const width = Math.round(video.videoWidth*scale), height = Math.round(video.videoHeight*scale);
      if (!width || !height) return;
      if (canvas.width!==width || canvas.height!==height) {
        canvas.width=width; canvas.height=height;
      }
      try {
        draw.drawImage(video,0,0,width,height);
        const rgba = draw.getImageData(0,0,width,height).data;
        emit({width,height,rgba},[rgba.buffer]);
      } catch { fail("unavailable"); }
    },125);
    cleanup(()=>clearInterval(timer));
    return;
  }

  const motion = key==="accelerometer" || key==="gyroscope";
  const vector = (x,y,z,scale=1)=>{
    if ([x,y,z].every(Number.isFinite)) emit({x:x*scale,y:y*scale,z:z*scale});
  };
  async function legacyMotion() {
    if (!motion || !window.DeviceMotionEvent) return fail("unavailable");
    if (typeof DeviceMotionEvent.requestPermission==="function" &&
        await DeviceMotionEvent.requestPermission()!=="granted") return fail("denied");
    if (signal.aborted) return;
    let last=-Infinity;
    window.addEventListener("devicemotion",e=>{
      if (e.timeStamp-last<32) return;
      last=e.timeStamp;
      const a=e.accelerationIncludingGravity, r=e.rotationRate;
      if (key==="accelerometer" && a) vector(a.x,a.y,a.z);
      if (key==="gyroscope" && r) vector(r.beta,r.gamma,r.alpha,Math.PI/180);
    },{signal});
  }
  const Sensor = window[sensorTypes[key][2]];
  if (!Sensor) return legacyMotion();
  const sensor = new Sensor({frequency:motion ? 30 : 5});
  cleanup(()=>sensor.stop());
  sensor.addEventListener("reading",()=>{
    if (key==="light" || key==="barometer") {
      const prop = key==="light" ? "illuminance" : "pressure";
      if (Number.isFinite(sensor[prop])) emit({[prop]:sensor[prop]});
    } else vector(sensor.x,sensor.y,sensor.z);
  },{signal});
  sensor.addEventListener("error",e=>{
    if (motion && e.error?.name==="NotReadableError") {
      sensor.stop();
      legacyMotion().catch(()=>fail("unavailable"));
    } else fail(e.error?.name==="NotAllowedError" ? "denied" : "unavailable");
  },{signal,once:true});
  sensor.start();
}

function sensorBridge(frame, port, id, name) {
  const sessions = new Map();
  return function handle(key, value, requestId, foreground, reply) {
    const currentSession = sessions.get(key);
    if (value?.action==="stop") {
      currentSession?.("stopped");
      return reply({value:true});
    }
    if (value?.action!=="start") return reply({error:"invalid_value"});
    if (currentSession || document.querySelector("dialog[open]")) return reply({error:"busy"});
    const controller = new AbortController(), {signal}=controller;
    const label = L(...sensorTypes[key]);
    const ask = document.createElement("dialog");
    const stop = document.createElement("button");
    stop.className="soft sensorStop";
    stop.textContent=L("停止共享 · ","Stop sharing · ")+label;
    let started=false, timer;
    function closePrompt() {
      if (!ask.isConnected) return;
      ask.close();
      ask.remove();
      frame.inert=false;
      if (!foreground.aborted && !document.hidden && !frame.hidden && frame.isConnected)
        frame.focus({preventScroll:true});
    }
    function finish(reason) {
      if (signal.aborted) return;
      sessions.delete(key);
      clearTimeout(timer);
      controller.abort();
      closePrompt(); stop.remove();
      if (started) port.postMessage({type:"sensorEnd",key,requestId,reason});
      else reply({error:reason});
    }
    function emit(value, transfer=[]) {
      if (signal.aborted || foreground.aborted || frame.hidden || document.hidden) return;
      if (!started) {
        clearTimeout(timer);
        started=true;
        reply({value:true});
      }
      port.postMessage({type:"sensor",key,requestId,value},transfer);
    }
    sessions.set(key,finish);
    foreground.addEventListener("abort",()=>finish("inactive"),{signal,once:true});
    const timeout = ms=>{clearTimeout(timer);timer=setTimeout(()=>finish("timeout"),ms);};
    timeout(60000);
    ask.innerHTML='<h3></h3><p dir="auto"></p><p></p><div class="row"><button class="soft" autofocus></button><button class="primary"></button></div>';
    ask.querySelector("h3").textContent=L("允许本次共享？","Allow sharing this time?")+" · "+label;
    ask.querySelector("p").textContent=name+" ("+id+")";
    ask.querySelectorAll("p")[1].textContent=L("插件将收到实时原始数据。切换标签或离开页面会停止共享。","The plugin will receive live raw data. Sharing stops when you switch tabs or leave the page.");
    const [deny,allow]=ask.querySelectorAll("button");
    deny.textContent=L("拒绝","Deny");
    allow.textContent=L("允许本次","Allow once");
    const reject = e=>{
      e.preventDefault();
      finish("denied");
    };
    deny.onclick=ask.oncancel=reject;
    ask.onkeydown=e=>{
      e.stopPropagation();
      if (e.key==="Escape") reject(e);
      else if (e.key==="Tab") {
        e.preventDefault();
        (document.activeElement===deny ? allow : deny).focus({preventScroll:true});
      }
    };
    allow.onclick=e=>{
      if (!e.isTrusted || signal.aborted || foreground.aborted || document.hidden || frame.hidden) return;
      closePrompt();
      frame.before(stop);
      stop.onclick=()=>finish("stopped");
      timeout(30000);
      captureSensor(key,signal,emit,finish,value.facing==="environment").catch(err=>{
        finish(["NotAllowedError","SecurityError"].includes(err.name) ? "denied" : "unavailable");
      });
    };
    document.body.append(ask);
    // Keyboard events inside a sandbox never bubble to the host.
    frame.inert=true;
    ask.showModal();
    deny.focus({preventScroll:true});
  };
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
  // Keep layout measurable during startup without exposing an unthemed frame.
  frame.style.cssText = "border:0;width:100%;flex:1;min-height:0;background:var(--bg);color-scheme:inherit;opacity:0;pointer-events:none";
  const initialTheme=document.documentElement.dataset.theme==="dark" ? "dark" : "light";
  const stage = document.createElement("div");
  stage.className = "pluginStage";
  stage.hidden = true;
  const loading = document.createElement("div");
  loading.className = "pluginLoading";
  loading.hidden = true;
  loading.setAttribute("role","status");
  loading.innerHTML = startupLogo() + "<span></span>";
  const label = loading.lastElementChild;
  const retry = document.createElement("button");
  let revealTimer, finished = false, failed = false;
  function localizeLoading() {
    label.textContent = failed ? L("插件加载超时","Plugin loading timed out") : L("正在加载插件…","Loading plugin…");
    retry.textContent = L("重试","Retry");
  }
  const delay = setTimeout(() => { loading.hidden = false; }, 200);
  const timeout = setTimeout(() => {
    failed = true;
    localizeLoading();
    loading.replaceChildren(label,retry);
    retry.onclick = () => {
      const index = desk.indexOf(row);
      if (closed || index < 0 || current !== row) return;
      const next = openPlugin({id,name:row.name,html,source,files,capabilities},grants);
      desk.pop();
      dispose();
      desk[index] = next;
      activate(next);
    };
  }, 30000);
  function reveal() {
    if (finished || closed) return;
    clearTimeout(revealTimer);
    finished = true;
    clearTimeout(delay);
    clearTimeout(timeout);
    if (loading.hidden || pluginMotion.matches) loading.remove();
    else {
      loading.classList.add("done");
      revealTimer = setTimeout(() => loading.remove(), 180);
    }
    frame.style.removeProperty("opacity");
    frame.style.removeProperty("pointer-events");
  }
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
  frame.srcdoc = '<!doctype html><html data-theme="'+initialTheme+'"><meta http-equiv="Content-Security-Policy" content="' + policy + '">' +
    '<style>:where(html){color-scheme:light dark}</style>'+
    '<script>window.LingLong={numberFlow:('+createNumberFlow.toString()+')()};('+guestProbe.toString()+')()<\/script>' + html;

  const row = { key: String(++serial), name, packageId:id, plugin: { sync, dispose } };
  // Never assign legacy, unscoped data to an unverified new source.
  const prefix = slot + ":guest:" + JSON.stringify([source,id]) + ":";
  const { port1: port, port2 } = new MessageChannel();
  const sensors = new Set(capabilities.filter(k=>!allowed.has(k) && sensorAvailable(k)));
  const handleSensor = sensorBridge(frame,port,id,name);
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
    stage.hidden = frame.hidden;
    if (!finished) localizeLoading();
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
    clearTimeout(revealTimer);
    clearTimeout(delay);
    clearTimeout(timeout);
    lifetime.abort();
    if (connected) port.postMessage({ type: "dispose" });
    port.close();
    port2.close();
    // Removal is authoritative even when the guest ignores dispose.
    stage.remove();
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
    // Fallback for throttled frames or plugins that immediately close their port.
    revealTimer=setTimeout(reveal,1500);
    const env = environment();
    lastEnvironment = JSON.stringify(env);
    frame.contentWindow.postMessage({
      type: "init", version: 1, capabilities: [...allowed.keys(), ...sensors], declared:[...declared],
      resources:[...files.keys()], ...env,
    }, "*", [port2]);
    if (env.active) foreground = new AbortController();
  }, { signal: lifetime.signal });

  port.onmessage = async ({ data }) => {
    if (closed || !data || typeof data !== "object") return;
    if (data.type==="firstPaint") return reveal();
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
          if (sensors.has(key)) return foreground ? handleSensor(key,value,requestId,foreground.signal,reply) : reply({error:"inactive"});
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
  stage.append(frame,loading);
  page.after(stage);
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
    refreshLanguage();
  }
});
