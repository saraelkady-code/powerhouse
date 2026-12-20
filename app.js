"use strict";

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const icon = name => `<svg aria-hidden="true"><use href="#i-${name}"></use></svg>`;
const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const defaults = {style:"glass",theme:"light",palette:"lavender",gauge:"rings",accent:"#7858e8",background:"#f8f8fb",panel:"#ffffff",density:"spacious",cardSize:"normal",navigation:"expanded",graph:"line",transparency:0,blur:18,radius:18,motion:25,effects:true,gaming:false,showId:false,showLast:true,hiddenCards:[],cardOrder:["welcome","status","detected","connected","battery","devices","activity","tip"]};
const cardNames = {welcome:"Welcome",status:"Bluetooth status",detected:"Detected devices",connected:"Connected devices",battery:"Battery levels",devices:"Recent devices",activity:"Recent activity",tip:"Personalization tip"};
const pages = {overview:"Overview",discover:"Discover Devices",devices:"My Devices",inspector:"Device Inspector",battery:"Battery Monitoring",signal:"Signal Monitoring",activity:"Activity",settings:"Settings"};
const devices = new Map();
const categoryLabels = {input:"Input device",sound:"Sound device",other:"Other device"};
const savedCategories = load("powerhouse.categories", []);
const categories = new Map(Array.isArray(savedCategories) ? savedCategories.filter(item => Array.isArray(item) && typeof item[0] === "string" && Object.hasOwn(categoryLabels, item[1])) : []);
let deviceTab = "other";
let selectedId = null;
let activity = [];
let settings = {...defaults};
let toastTimer;
let adapterAvailable = null;

function toast(message) {
  const el = $("#toast"); el.textContent = message; el.classList.add("visible");
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove("visible"), 5000);
}
function save(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); }
  catch { toast("Local storage is unavailable; changes may not be saved."); }
}
function load(key, fallback) {
  try { const value = localStorage.getItem(key); return value ? JSON.parse(value) : fallback; }
  catch { return fallback; }
}
function validateSettings(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("Settings must be a JSON object.");
  const result = {...defaults, cardOrder:[...defaults.cardOrder], hiddenCards:[]};
  const choices = {style:["glass","gaming","minimal","cyber","custom"],theme:["light","dark","system"],palette:["lavender","ocean","forest","dusk","custom"],gauge:["rings","solid"],density:["spacious","compact"],cardSize:["normal","large"],navigation:["expanded","compact"],graph:["line","bars"]};
  for (const [key, values] of Object.entries(choices)) if (values.includes(input[key])) result[key] = input[key];
  for (const key of ["accent","background","panel"]) if (typeof input[key] === "string" && /^#[\da-f]{6}$/i.test(input[key])) result[key] = input[key];
  for (const [key, max] of Object.entries({transparency:35,blur:30,radius:32,motion:100})) if (typeof input[key] === "number" && Number.isFinite(input[key])) result[key] = Math.max(0, Math.min(max, input[key]));
  for (const key of ["effects","gaming","showId","showLast"]) if (typeof input[key] === "boolean") result[key] = input[key];
  if (Array.isArray(input.hiddenCards)) result.hiddenCards = input.hiddenCards.filter((x, i, a) => defaults.cardOrder.includes(x) && a.indexOf(x) === i);
  if (Array.isArray(input.cardOrder)) result.cardOrder = [...new Set(input.cardOrder.filter(x => defaults.cardOrder.includes(x)).concat(defaults.cardOrder))];
  return result;
}
function isLight(hex) {
  const channels = hex.match(/[\da-f]{2}/gi).map(value => {
    const channel = parseInt(value, 16) / 255;
    return channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4;
  });
  return channels[0] * .2126 + channels[1] * .7152 + channels[2] * .0722 > .179;
}
function applySettings() {
  const dark = settings.theme === "dark" || (settings.theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  const root = document.documentElement;
  document.body.dataset.theme = dark ? "dark" : "light";
  for (const key of ["style","density","navigation","cardSize","gaming","effects","gauge"]) document.body.dataset[key] = settings[key];
  const rgb = settings.accent.match(/\w\w/g).map(x => parseInt(x, 16)).join(",");
  root.style.setProperty("--accent", settings.accent); root.style.setProperty("--accent-rgb", rgb);
  const background = dark && settings.palette !== "custom" ? "#171720" : settings.background;
  const panel = dark && settings.palette !== "custom" ? "#22222e" : settings.panel;
  const bodyStyle = document.body.style;
  bodyStyle.setProperty("--bg", background); bodyStyle.setProperty("--panel", panel);
  bodyStyle.setProperty("--text", isLight(background) ? "#242331" : "#f4f3fa");
  bodyStyle.setProperty("--muted", isLight(background) ? "#696774" : "#d0ceda");
  bodyStyle.setProperty("--line", isLight(background) ? "#e1e0e8" : "#444450");
  bodyStyle.setProperty("--panel-text", isLight(panel) ? "#242331" : "#f4f3fa");
  bodyStyle.setProperty("--panel-muted", isLight(panel) ? "#696774" : "#d0ceda");
  bodyStyle.setProperty("--panel-line", isLight(panel) ? "#e1e0e8" : "#444450");
  bodyStyle.setProperty("--accent-contrast", isLight(settings.accent) ? "#171720" : "#ffffff");
  root.style.setProperty("--transparency", `${settings.transparency}%`); root.style.setProperty("--blur", `${settings.blur}px`);
  root.style.setProperty("--radius", `${settings.radius}px`); root.style.setProperty("--motion", `${settings.motion / 100}s`);
  $$("[data-setting]").forEach(el => {
    const key = el.dataset.setting;
    if (key === "accentHex") el.value = settings.accent;
    else if (el.type === "checkbox") el.checked = settings[key];
    else el.value = settings[key];
  });
  $$("[data-value]").forEach(el => { el.textContent = settings[el.dataset.value]; });
  settings.cardOrder.forEach((key, index) => {
    const card = $(`[data-card="${key}"]`);
    card.style.order = index; card.hidden = settings.hiddenCards.includes(key);
    card.style.display = card.hidden ? "none" : "";
  });
  $("#card-settings").innerHTML = settings.cardOrder.map((key, index) => `<div class="card-setting"><label><input type="checkbox" data-card-toggle="${key}" ${settings.hiddenCards.includes(key) ? "" : "checked"}> ${cardNames[key]}</label><button data-card-move="${key}" data-direction="-1" aria-label="Move ${cardNames[key]} up" ${index === 0 ? "disabled" : ""}>↑</button><button data-card-move="${key}" data-direction="1" aria-label="Move ${cardNames[key]} down" ${index === settings.cardOrder.length - 1 ? "disabled" : ""}>↓</button></div>`).join("");
}
function updateSettings() { applySettings(); save("powerhouse.settings", settings); renderAll(); }
function customizePalette(changedKey) {
  if (settings.palette !== "custom") {
    const current = getComputedStyle(document.body);
    if (changedKey !== "background") settings.background = current.getPropertyValue("--bg").trim();
    if (changedKey !== "panel") settings.panel = current.getPropertyValue("--panel").trim();
  }
  settings.palette = "custom";
}
function log(type, text) {
  activity.unshift({type, text, time:Date.now()}); activity = activity.slice(0, 200);
  save("powerhouse.activity", activity); renderActivity();
}
function formatTime(time) { return time ? new Date(time).toLocaleString([], {dateStyle:"medium",timeStyle:"short"}) : "Not available"; }
function empty(title, detail, name = "bluetooth") { return `<div class="empty"><span class="empty-icon">${icon(name)}</span><strong>${esc(title)}</strong><p>${esc(detail)}</p></div>`; }
function go(page) { location.hash = page; route(); }
function route() {
  const page = location.hash.slice(1) in pages ? location.hash.slice(1) : "overview";
  $$(".page").forEach(el => { el.hidden = el.id !== `page-${page}`; });
  $$(".navigation a[data-page]").forEach(el => { el.classList.toggle("active", el.dataset.page === page); if (el.dataset.page === page) el.setAttribute("aria-current","page"); else el.removeAttribute("aria-current"); });
  $("#crumb").textContent = pages[page]; $(".sidebar").classList.remove("open"); $("#mobile-nav-button").setAttribute("aria-expanded","false");
}
function nameOf(entry) { return entry.device.name || "Unnamed device"; }
function connected(entry) { return Boolean(entry.device.gatt?.connected); }
function categoryOf(entry) { return categories.get(entry.device.id) || entry.detectedCategory || "unknown"; }
function categoryDescription(entry) {
  const category = categoryOf(entry);
  if (category === "unknown") return "Category unknown — please choose a category";
  return `${categoryLabels[category]}${categories.has(entry.device.id) ? " · chosen by you" : " · inferred from service"}`;
}
function keyOf(id) { return encodeURIComponent(id); }
function entryFor(key) { try { return devices.get(decodeURIComponent(key)); } catch { return null; } }
function addDevice(device, discovered) {
  let entry = devices.get(device.id);
  if (entry) {
    if (entry.device !== device) { entry.device = device; attachDevice(entry); }
    if (discovered) entry.lastSeen = Date.now();
    return entry;
  }
  entry = {device, lastSeen:discovered ? Date.now() : null, battery:null, batteryTime:null, rssi:null, signal:[], services:[], detectedCategory:null, characteristicMap:new Map(), notifications:new Map(), watcher:null};
  devices.set(device.id, entry); attachDevice(entry);
  if (discovered) log("discovery", `Selected ${nameOf(entry)}.`);
  return entry;
}
function attachDevice(entry) {
  entry.device.addEventListener("gattserverdisconnected", () => {
    for (const [key, handler] of entry.notifications) entry.characteristicMap.get(key)?.removeEventListener("characteristicvaluechanged", handler);
    entry.services = []; entry.characteristicMap.clear(); entry.notifications.clear();
    log("connection", `${nameOf(entry)} disconnected from Powerhouse.`); renderAll();
  });
}
async function updateAvailability() {
  const pill = $("#adapter-pill"), title = $("#adapter-title"), detail = $("#adapter-detail");
  if (!navigator.bluetooth) {
    pill.textContent = "UNAVAILABLE"; title.textContent = "Bluetooth unavailable";
    detail.textContent = window.isSecureContext ? "This browser does not support Web Bluetooth." : "A secure context is required for Web Bluetooth.";
    return;
  }
  if (typeof navigator.bluetooth.getAvailability !== "function") {
    pill.textContent = "SUPPORTED"; title.textContent = "Browser supported"; detail.textContent = "Adapter status is not exposed."; return;
  }
  try {
    adapterAvailable = await navigator.bluetooth.getAvailability();
    pill.textContent = adapterAvailable ? "AVAILABLE" : "UNAVAILABLE";
    title.textContent = adapterAvailable ? "Bluetooth available" : "Bluetooth unavailable";
    detail.textContent = adapterAvailable ? "Your browser can access an adapter." : "Check Bluetooth and browser permissions.";
  } catch (error) { pill.textContent = "UNKNOWN"; title.textContent = "Status unavailable"; detail.textContent = error.message || "The browser could not check the adapter."; }
}
async function restoreDevices(notify = false) {
  if (!navigator.bluetooth?.getDevices) { if (notify) toast("This browser cannot list previously authorized devices."); return; }
  try { const restored = await navigator.bluetooth.getDevices(); restored.forEach(device => addDevice(device, false)); renderAll(); if (notify) toast(`${restored.length} browser-authorized device(s) found.`); }
  catch (error) { toast(`Could not list authorized devices: ${error.message}`); }
}
async function discover() {
  if (!navigator.bluetooth?.requestDevice) { toast("Web Bluetooth is unavailable in this browser or context."); return; }
  const extra = $("#service-uuids").value.split(",").map(x => x.trim().toLowerCase()).filter(Boolean);
  if (extra.some(x => !/^(?:[0-9a-f]{4}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/.test(x))) { toast("Enter valid 16-bit or full 128-bit service UUIDs, separated by commas."); go("discover"); return; }
  const optionalServices = [...new Set(["battery_service","device_information",0x184e,...extra.map(x => x.length === 4 ? parseInt(x,16) : x)])];
  try {
    const device = await navigator.bluetooth.requestDevice({acceptAllDevices:true, optionalServices});
    const entry = addDevice(device, true); selectedId = entry.device.id; renderAll(); toast(`${nameOf(entry)} added. Connect to inspect it.`);
  } catch (error) { toast(error.name === "NotFoundError" ? "No device selected. You can try again whenever you're ready." : `Device selection failed: ${error.message}`); }
}
async function connect(entry) {
  if (!entry.device.gatt) { toast("This device does not expose a GATT connection."); return; }
  try {
    await entry.device.gatt.connect(); log("connection", `Connected to ${nameOf(entry)}.`);
    renderAll(); await refresh(entry);
  } catch (error) { toast(`Connection failed: ${error.message}`); renderAll(); }
}
function disconnect(entry) {
  if (connected(entry)) entry.device.gatt.disconnect();
}
async function refresh(entry) {
  if (!connected(entry)) { toast("Connect the device before refreshing its information."); return; }
  try {
    for (const [key, handler] of entry.notifications) {
      const characteristic = entry.characteristicMap.get(key);
      if (characteristic) { await characteristic.stopNotifications(); characteristic.removeEventListener("characteristicvaluechanged", handler); }
      entry.notifications.delete(key);
    }
    const services = await entry.device.gatt.getPrimaryServices();
    const uuids = new Set(services.map(service => service.uuid.toLowerCase()));
    const isInput = uuids.has("00001812-0000-1000-8000-00805f9b34fb");
    const isSound = uuids.has("0000184e-0000-1000-8000-00805f9b34fb");
    entry.detectedCategory = isInput === isSound ? null : isInput ? "input" : "sound";
    entry.services = []; entry.characteristicMap.clear();
    for (const service of services) {
      try {
        const chars = await service.getCharacteristics();
        entry.services.push({uuid:service.uuid, chars:chars.map((characteristic, index) => {
          const key = `${service.uuid}|${index}`; entry.characteristicMap.set(key, characteristic);
          return {key,uuid:characteristic.uuid,properties:characteristic.properties};
        })});
      } catch (error) { entry.services.push({uuid:service.uuid, chars:[], error:error.message}); }
    }
    const battery = [...entry.characteristicMap.values()].find(c => c.uuid.toLowerCase() === "00002a19-0000-1000-8000-00805f9b34fb" && c.properties.read);
    if (battery) {
      try {
        const data = await battery.readValue();
        if (data.byteLength && data.getUint8(0) <= 100) {
          entry.battery = data.getUint8(0); entry.batteryTime = Date.now();
          log("battery", `Battery updated for ${nameOf(entry)}: ${entry.battery}%.`);
        } else { entry.battery = null; entry.batteryTime = null; toast("The device returned an invalid battery value."); }
      } catch (error) { entry.battery = null; entry.batteryTime = null; toast(`Battery could not be read: ${error.message}`); }
    } else { entry.battery = null; entry.batteryTime = null; }
    log("info", `Refreshed information for ${nameOf(entry)}.`); renderAll();
  } catch (error) { toast(`Could not refresh services: ${error.message}`); renderAll(); }
}
async function forget(entry) {
  if (typeof entry.device.forget !== "function") return;
  try {
    if (entry.watcher) entry.watcher.abort();
    await entry.device.forget(); devices.delete(entry.device.id);
    if (categories.delete(entry.device.id)) save("powerhouse.categories", [...categories]);
    if (selectedId === entry.device.id) selectedId = null;
    log("info", `Browser permission removed for ${nameOf(entry)}.`); renderAll();
  } catch (error) { toast(`Could not remove permission: ${error.message}`); }
}
function formatValue(value) { return [...new Uint8Array(value.buffer, value.byteOffset, value.byteLength)].map(x => x.toString(16).padStart(2,"0")).join(" ") || "(empty)"; }
async function readCharacteristic(entry, key) {
  const characteristic = entry.characteristicMap.get(key);
  if (!characteristic?.properties.read) return;
  try { const value = await characteristic.readValue(); const output = $(`[data-output="${CSS.escape(key)}"]`); if (output) output.textContent = `HEX: ${formatValue(value)}`; }
  catch (error) { toast(`Read failed: ${error.message}`); }
}
async function toggleNotification(entry, key) {
  const characteristic = entry.characteristicMap.get(key);
  if (!characteristic || !(characteristic.properties.notify || characteristic.properties.indicate)) return;
  try {
    if (entry.notifications.has(key)) {
      await characteristic.stopNotifications();
      characteristic.removeEventListener("characteristicvaluechanged", entry.notifications.get(key)); entry.notifications.delete(key);
    } else {
      const handler = event => { const output = $(`[data-output="${CSS.escape(key)}"]`); if (output) output.textContent = `NOTIFICATION (HEX): ${formatValue(event.target.value)}`; };
      await characteristic.startNotifications(); characteristic.addEventListener("characteristicvaluechanged", handler); entry.notifications.set(key, handler);
    }
    renderInspector();
  } catch (error) { toast(`Notification change failed: ${error.message}`); }
}
async function toggleWatch(entry) {
  if (entry.watcher) { entry.watcher.abort(); entry.watcher = null; renderAll(); return; }
  if (typeof entry.device.watchAdvertisements !== "function") { toast("Advertisement monitoring is not supported by this browser."); return; }
  const controller = new AbortController();
  const handler = event => {
    if (typeof event.rssi !== "number") return;
    entry.rssi = event.rssi; entry.lastSeen = Date.now(); entry.signal.push({value:event.rssi,time:Date.now()}); entry.signal = entry.signal.slice(-60); renderDevices();
  };
  entry.device.addEventListener("advertisementreceived", handler, {signal:controller.signal});
  try { await entry.device.watchAdvertisements({signal:controller.signal}); if (document.hidden) controller.abort(); else entry.watcher = controller; renderAll(); }
  catch (error) { controller.abort(); toast(`Signal monitoring could not start: ${error.message}`); }
}
function deviceRow(entry, short = false, classify = false) {
  const key = esc(keyOf(entry.device.id));
  const details = [connected(entry) ? "Connected to Powerhouse" : "Not connected to Powerhouse"];
  if (entry.battery !== null) details.push(`Battery ${entry.battery}%`);
  else if (classify && deviceTab === "battery") details.push("Battery information unavailable");
  if (settings.showLast) details.push(entry.lastSeen ? `Last detected ${formatTime(entry.lastSeen)}` : "Last detected time unavailable");
  if (settings.showId) details.push(`ID: ${entry.device.id}`);
  const classification = classify ? `<p>${esc(categoryDescription(entry))}</p><label class="category-picker">Category <select data-device-category="${key}" aria-label="Category for ${esc(nameOf(entry))}"><option value="auto" ${categories.has(entry.device.id) ? "" : "selected"}>${entry.detectedCategory ? "Automatic (service)" : "Choose a category"}</option>${Object.entries(categoryLabels).map(([value,label]) => `<option value="${value}" ${categories.get(entry.device.id) === value ? "selected" : ""}>${label}</option>`).join("")}</select></label>` : "";
  return `<div class="device-row"><span class="device-icon">${icon("bluetooth")}</span><div class="device-info"><strong>${esc(nameOf(entry))}</strong><p>${esc(details.join(" · "))}</p>${classification}</div><div class="row-actions"><span class="connection ${connected(entry) ? "connected" : ""}">${connected(entry) ? "● CONNECTED" : "○ NOT CONNECTED"}</span><button class="button subtle" data-action="inspect" data-id="${key}">Inspect</button>${!short && entry.device.gatt ? `<button class="button ${connected(entry) ? "subtle" : "primary"}" data-action="${connected(entry) ? "disconnect" : "connect"}" data-id="${key}">${connected(entry) ? "Disconnect" : "Connect"}</button>` : ""}${!short && typeof entry.device.forget === "function" ? `<button class="button subtle" data-action="forget" data-id="${key}">Forget</button>` : ""}</div></div>`;
}
function renderDevices() {
  const list = [...devices.values()].sort((a,b) => (settings.gaming ? Number(connected(b)) - Number(connected(a)) : 0) || (b.lastSeen || 0) - (a.lastSeen || 0));
  const discovered = list.filter(entry => entry.lastSeen !== null);
  $("#nav-count").textContent = list.length;
  $("#detected-count").textContent = discovered.length;
  $("#connected-count").textContent = list.filter(connected).length;
  const withBattery = list.filter(x => x.battery !== null);
  $("#battery-count").textContent = withBattery.length || "—";
  $("#battery-summary").textContent = withBattery.length ? `${withBattery.length} device${withBattery.length === 1 ? "" : "s"} reporting` : "No battery data yet";
  $("#recent-devices").innerHTML = discovered.length ? discovered.slice(0,3).map(x => deviceRow(x,true)).join("") : empty("Nothing here just yet", "Your devices will show up here once you choose them.");
  $("#discover-list").innerHTML = discovered.length ? discovered.map(x => deviceRow(x)).join("") : empty("Ready when you are", "Choose a device above to open your browser's Bluetooth picker.", "scan");
  const tabDevices = deviceTab === "battery" ? list : list.filter(entry => deviceTab === "other" ? ["other","unknown"].includes(categoryOf(entry)) : categoryOf(entry) === deviceTab);
  $$("#page-devices [role=tab]").forEach(tab => { const selected = tab.dataset.deviceTab === deviceTab; tab.setAttribute("aria-selected", String(selected)); tab.tabIndex = selected ? 0 : -1; });
  $("#device-list").setAttribute("aria-labelledby", `tab-${deviceTab}`);
  const tabNote = deviceTab === "battery" ? '<p class="category-note">All authorized devices are shown; battery information may be unavailable.</p>' : "";
  $("#device-list").innerHTML = tabNote + (tabDevices.length ? tabDevices.map(x => deviceRow(x,false,true)).join("") : empty(list.length ? "No devices in this tab" : "Your space is looking a little empty", list.length ? "Choose a category for a device under Other devices or Battery." : "Choose a Bluetooth device to get started.", "devices"));
  $("#battery-list").innerHTML = `<div class="panel-heading"><div><div class="section-kicker">POWER AT A GLANCE</div><h2>Device batteries <span class="heading-dot">.</span></h2></div></div>` + (list.length ? list.map(entry => `<div class="device-row"><span class="device-icon">${icon("battery")}</span><div class="device-info"><strong>${esc(nameOf(entry))}</strong><p>${entry.battery === null ? "Battery information unavailable" : `Updated ${esc(formatTime(entry.batteryTime))}`}</p></div>${entry.battery === null ? '<span class="connection">NOT AVAILABLE</span>' : `<div class="battery-track" aria-label="Battery ${entry.battery}%"><span style="width:${entry.battery}%"></span></div><strong>${entry.battery}%</strong>`}<div class="row-actions">${connected(entry) ? `<button class="button subtle" data-action="refresh" data-id="${esc(keyOf(entry.device.id))}">Refresh</button>` : `<button class="button subtle" data-action="inspect" data-id="${esc(keyOf(entry.device.id))}">Inspect</button>`}</div></div>`).join("") : empty("No battery information yet", "Add and connect a compatible device to check its battery.", "battery"));
  $("#signal-list").innerHTML = `<div class="panel-heading"><div><div class="section-kicker">RADIO OBSERVATIONS</div><h2>Signal strength <span class="heading-dot">.</span></h2></div></div>` + (list.length ? list.map(entry => {
    const graph = signalGraph(entry.signal);
    const canWatch = typeof entry.device.watchAdvertisements === "function";
    return `<div class="device-row"><span class="device-icon">${icon("signal")}</span><div class="device-info"><strong>${esc(nameOf(entry))}</strong><p>${entry.rssi === null ? "Signal information unavailable" : `${entry.rssi} dBm · ${esc(formatTime(entry.lastSeen))}`}</p></div>${graph}<div class="row-actions">${canWatch ? `<button class="button subtle" data-action="watch" data-id="${esc(keyOf(entry.device.id))}">${entry.watcher ? "Stop monitoring" : "Monitor signal"}</button>` : '<span class="connection">NOT SUPPORTED</span>'}</div></div>`;
  }).join("") : empty("No signal readings yet", "Signal readings appear only if supported and explicitly enabled.", "signal"));
}
function signalGraph(points) {
  if (!points.length) return "";
  const values = points.map(p => Math.max(-100, Math.min(-20, p.value)));
  if (settings.graph === "bars") {
    const width = 150 / values.length;
    return `<svg class="signal-chart" viewBox="0 0 150 40" role="img" aria-label="Recent signal history">${values.map((v,i) => {const h = (v + 100) / 80 * 35; return `<rect x="${i*width}" y="${40-h}" width="${Math.max(1,width-1)}" height="${h}"/>`;}).join("")}</svg>`;
  }
  const coordinates = values.map((v,i) => `${values.length === 1 ? 75 : i * 150 / (values.length-1)},${38 - (v + 100)/80*35}`).join(" ");
  return `<svg class="signal-chart" viewBox="0 0 150 40" role="img" aria-label="Recent signal history"><polyline points="${coordinates}"/></svg>`;
}
function renderActivity() {
  const rows = entries => entries.map(item => `<div class="activity-row"><span class="activity-dot"></span><div class="device-info"><strong>${esc(item.text)}</strong><p>${esc(item.type)}</p></div><time datetime="${new Date(item.time).toISOString()}">${esc(formatTime(item.time))}</time></div>`).join("");
  $("#recent-activity").innerHTML = activity.length ? rows(activity.slice(0,3)) : empty("All quiet for now", "Activity will appear here as you use Powerhouse.", "activity");
  const filter = $("#activity-filter").value;
  const filtered = filter === "all" ? activity : activity.filter(item => item.type === filter);
  $("#activity-list").innerHTML = filtered.length ? rows(filtered) : empty("No activity to show", "Your local activity history will appear here.", "activity");
}
function renderInspector() {
  const entry = devices.get(selectedId);
  if (!entry) {
    $("#inspector").innerHTML = `<div class="panel">${empty("Select a device to inspect", "Choose a device from My Devices to see its available information.", "inspect")}<div class="button-row" style="justify-content:center"><a class="button subtle" href="#devices">Go to My Devices</a></div></div>`;
    return;
  }
  const id = esc(keyOf(entry.device.id));
  const services = entry.services.length ? entry.services.map(service => `<details class="service"><summary>Service <code>${esc(service.uuid)}</code> · ${service.chars.length} characteristic(s)</summary>${service.error ? `<p class="characteristic">Could not list characteristics: ${esc(service.error)}</p>` : service.chars.map(char => {
    const p = char.properties;
    const props = ["read","write","writeWithoutResponse","notify","indicate"].filter(key => p[key]).join(", ") || "No exposed properties";
    return `<div class="characteristic"><code>${esc(char.uuid)}</code><p>Properties: ${esc(props)}</p><div class="row-actions">${p.read ? `<button class="button subtle" data-action="read" data-id="${id}" data-characteristic="${esc(char.key)}">Read value</button>` : ""}${p.notify || p.indicate ? `<button class="button subtle" data-action="notify" data-id="${id}" data-characteristic="${esc(char.key)}">${entry.notifications.has(char.key) ? "Stop notifications" : "Subscribe"}</button>` : ""}</div><output class="value" data-output="${esc(char.key)}">No value read.</output></div>`;
  }).join("")}</details>`).join("") : `<p class="panel-description">${connected(entry) ? "No authorized services found. The browser only exposes services authorized during selection." : "Connect to see authorized services and characteristics."}</p>`;
  $("#inspector").innerHTML = `<div class="panel"><div class="inspector-header"><span class="device-icon">${icon("bluetooth")}</span><div class="device-info"><div class="section-kicker">DEVICE OVERVIEW</div><h2>${esc(nameOf(entry))} <span class="heading-dot">.</span></h2><p>${connected(entry) ? "Connected to Powerhouse" : "Not connected to Powerhouse"} · ${esc(categoryDescription(entry))}</p></div><div class="row-actions">${entry.device.gatt ? `<button class="button ${connected(entry) ? "subtle" : "primary"}" data-action="${connected(entry) ? "disconnect" : "connect"}" data-id="${id}">${connected(entry) ? "Disconnect" : "Connect"}</button>` : ""}${connected(entry) ? `<button class="button subtle" data-action="refresh" data-id="${id}">Refresh information</button>` : ""}</div></div><div class="technical"><h3>Device details</h3><p class="panel-description">Identifier: <code>${esc(entry.device.id)}</code><br>Last detected: ${esc(formatTime(entry.lastSeen))}<br>Battery: ${entry.battery === null ? "Not available" : `${entry.battery}% · updated ${esc(formatTime(entry.batteryTime))}`}<br>Signal: ${entry.rssi === null ? "Not available" : `${entry.rssi} dBm`}</p><h3>Authorized GATT services</h3><p class="panel-description">Only requested, browser-authorized services are visible. Writing is not performed by Powerhouse.</p>${services}</div></div>`;
}
function renderAll() { renderDevices(); renderInspector(); renderActivity(); }

document.addEventListener("click", async event => {
  const discoverButton = event.target.closest(".discover-button");
  if (discoverButton) { await discover(); return; }
  const button = event.target.closest("[data-action]");
  if (!button) return;
  const entry = entryFor(button.dataset.id); if (!entry) return;
  const action = button.dataset.action;
  if (action === "inspect") { selectedId = entry.device.id; renderInspector(); go("inspector"); return; }
  button.disabled = true;
  try {
    if (action === "connect") await connect(entry);
    else if (action === "disconnect") disconnect(entry);
    else if (action === "refresh") await refresh(entry);
    else if (action === "forget") { if (confirm(`Remove browser permission for ${nameOf(entry)}? This may not unpair it from your operating system.`)) await forget(entry); }
    else if (action === "watch") await toggleWatch(entry);
    else if (action === "read") await readCharacteristic(entry, button.dataset.characteristic);
    else if (action === "notify") await toggleNotification(entry, button.dataset.characteristic);
  } finally { button.disabled = false; }
});
document.addEventListener("change", event => {
  const el = event.target;
  if (el.matches("[data-device-category]")) {
    const entry = entryFor(el.dataset.deviceCategory);
    if (!entry || !["auto", ...Object.keys(categoryLabels)].includes(el.value)) return;
    if (el.value === "auto") categories.delete(entry.device.id); else categories.set(entry.device.id, el.value);
    save("powerhouse.categories", [...categories]); renderAll(); return;
  }
  if (el.matches("[data-setting]")) {
    let key = el.dataset.setting;
    if (key === "accentHex") { key = "accent"; if (!/^#[\da-f]{6}$/i.test(el.value)) { toast("Enter a six-digit HEX color, such as #7858e8."); el.value = settings.accent; return; } }
    if (["accent","background","panel"].includes(key)) customizePalette(key);
    settings[key] = el.type === "checkbox" ? el.checked : el.type === "range" ? Number(el.value) : el.value;
    if (key === "palette" && settings.palette !== "custom") {
      const palettes = {lavender:{accent:"#7858e8",background:"#f8f8fb",panel:"#ffffff"},ocean:{accent:"#1879bb",background:"#f3f8fb",panel:"#ffffff"},forest:{accent:"#278366",background:"#f4f9f5",panel:"#ffffff"},dusk:{accent:"#c56f55",background:"#fbf6f3",panel:"#ffffff"}};
      Object.assign(settings,palettes[settings.palette]);
    }
    if (key === "style") {
      const presets = {glass:{theme:"light",radius:18},gaming:{theme:"dark",radius:12},minimal:{theme:"light",radius:5},cyber:{theme:"dark",radius:2},custom:{}};
      Object.assign(settings,presets[settings.style]);
    }
    updateSettings();
  }
  if (el.matches("[data-card-toggle]")) {
    const key = el.dataset.cardToggle;
    settings.hiddenCards = settings.hiddenCards.filter(x => x !== key);
    if (!el.checked) settings.hiddenCards.push(key);
    updateSettings();
  }
});
$(".device-tabs").addEventListener("click", event => {
  const tab = event.target.closest("[data-device-tab]"); if (!tab) return;
  deviceTab = tab.dataset.deviceTab; renderDevices(); tab.focus();
});
$(".device-tabs").addEventListener("keydown", event => {
  if (!["ArrowLeft","ArrowRight","Home","End"].includes(event.key)) return;
  const tabs = $$(".device-tabs [role=tab]");
  const index = tabs.findIndex(tab => tab.dataset.deviceTab === deviceTab);
  const next = event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 : (index + (event.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
  event.preventDefault(); deviceTab = tabs[next].dataset.deviceTab; renderDevices(); tabs[next].focus();
});
document.addEventListener("input", event => {
  const el = event.target;
  if (!el.matches('input[type="range"][data-setting], input[type="color"][data-setting]')) return;
  if (el.type === "color") customizePalette(el.dataset.setting);
  settings[el.dataset.setting] = el.type === "range" ? Number(el.value) : el.value;
  updateSettings();
});
$("#card-settings").addEventListener("click", event => {
  const button = event.target.closest("[data-card-move]"); if (!button) return;
  const index = settings.cardOrder.indexOf(button.dataset.cardMove), next = index + Number(button.dataset.direction);
  if (next < 0 || next >= settings.cardOrder.length) return;
  [settings.cardOrder[index], settings.cardOrder[next]] = [settings.cardOrder[next], settings.cardOrder[index]]; updateSettings();
});
$("#activity-filter").addEventListener("change",renderActivity);
$("#clear-activity").addEventListener("click",() => { if (activity.length && confirm("Clear all locally stored activity?")) { activity = []; save("powerhouse.activity",activity); renderActivity(); } });
$("#restore-devices").addEventListener("click",() => restoreDevices(true));
$("#reset-settings").addEventListener("click",() => { if (confirm("Reset all appearance settings?")) { settings = validateSettings({}); updateSettings(); toast("Appearance reset."); } });
$("#export-settings").addEventListener("click",() => {
  const url = URL.createObjectURL(new Blob([JSON.stringify(settings,null,2)],{type:"application/json"}));
  const a = document.createElement("a"); a.href = url; a.download = "powerhouse-appearance.json"; a.click(); setTimeout(() => URL.revokeObjectURL(url),1000);
});
$("#import-settings").addEventListener("click",() => $("#import-file").click());
$("#import-file").addEventListener("change",async event => {
  const file = event.target.files[0]; if (!file) return;
  try { if (file.size > 100000) throw new Error("File is too large."); settings = validateSettings(JSON.parse(await file.text())); updateSettings(); toast("Appearance imported."); }
  catch (error) { toast(`Could not import appearance: ${error.message}`); }
  event.target.value = "";
});
$("#settings-shortcut").addEventListener("click",() => go("settings"));
$("#mobile-nav-button").addEventListener("click",() => { const opened = $(".sidebar").classList.toggle("open"); $("#mobile-nav-button").setAttribute("aria-expanded",String(opened)); });
document.addEventListener("click",event => { if ($(".sidebar").classList.contains("open") && !event.target.closest(".sidebar, #mobile-nav-button")) { $(".sidebar").classList.remove("open"); $("#mobile-nav-button").setAttribute("aria-expanded","false"); } });
window.addEventListener("hashchange",route);
document.addEventListener("visibilitychange",() => {
  if (document.hidden) {
    let stopped = false;
    devices.forEach(entry => { if (entry.watcher) { entry.watcher.abort(); entry.watcher = null; stopped = true; } });
    if (stopped) renderAll();
  }
});
matchMedia("(prefers-color-scheme: dark)").addEventListener("change",applySettings);
if (navigator.bluetooth?.addEventListener) navigator.bluetooth.addEventListener("availabilitychanged",updateAvailability);
settings = validateSettings(load("powerhouse.settings",{}));
const storedActivity = load("powerhouse.activity",[]);
activity = Array.isArray(storedActivity) ? storedActivity.filter(x => x && typeof x.text === "string" && ["discovery","connection","battery","info"].includes(x.type) && Number.isFinite(x.time) && !Number.isNaN(new Date(x.time).getTime())).slice(0,200) : [];
applySettings(); route(); renderAll(); updateAvailability(); restoreDevices();
if ("serviceWorker" in navigator && window.isSecureContext) navigator.serviceWorker.register("sw.js").catch(error => toast(`Offline support unavailable: ${error.message}`));
