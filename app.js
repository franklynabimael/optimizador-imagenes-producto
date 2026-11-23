/* Optimizador de imágenes de producto — 100% en el navegador */
"use strict";

const $ = (sel) => document.querySelector(sel);

const els = {
  dropzone: $("#dropzone"),
  fileInput: $("#fileInput"),
  grid: $("#grid"),
  summary: $("#summary"),
  progress: $("#progress"),
  progressFill: $("#progressFill"),
  progressText: $("#progressText"),
  statCount: $("#statCount"),
  statBefore: $("#statBefore"),
  statAfter: $("#statAfter"),
  statSaved: $("#statSaved"),
  downloadZip: $("#downloadZip"),
  clearAll: $("#clearAll"),
  reprocess: $("#reprocess"),
  cardTemplate: $("#cardTemplate"),
  preset: $("#preset"),
  customSize: $("#customSize"),
  format: $("#format"),
  quality: $("#quality"),
  qualityValue: $("#qualityValue"),
  qualityField: $("#qualityField"),
  shape: $("#shape"),
  background: $("#background"),
  bgColor: $("#bgColor"),
  prefix: $("#prefix"),
  numbered: $("#numbered"),
  removeBg: $("#removeBg"),
  removeBgHint: $("#removeBgHint"),
};

/** @type {Map<string, object>} id -> item */
const items = new Map();
let nextId = 1;
let runToken = 0; // invalida procesamientos en curso cuando cambian los ajustes

/* ================= Utilidades ================= */

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function slugify(text) {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "") // quita acentos
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "imagen";
}

function debounce(fn, ms) {
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), ms);
  };
}

function readSettings() {
  const maxSize =
    els.preset.value === "custom"
      ? Math.max(100, Math.min(8000, Number(els.customSize.value) || 1600))
      : Number(els.preset.value);
  const format = els.format.value;
  let bg = els.background.value;
  if (bg === "custom") bg = els.bgColor.value;
  // JPEG no soporta transparencia
  if (format === "image/jpeg" && bg === "transparent") bg = "white";
  return {
    maxSize,
    format,
    quality: Number(els.quality.value) / 100,
    shape: els.shape.value,
    bg,
    prefix: els.prefix.value.trim() ? slugify(els.prefix.value.trim()) : "",
    numbered: els.numbered.checked,
    removeBg: els.removeBg.checked,
  };
}

function outputName(item, index, settings) {
  const ext = { "image/webp": "webp", "image/jpeg": "jpg", "image/png": "png" }[settings.format];
  const parts = [];
  if (settings.prefix) parts.push(settings.prefix);
  parts.push(slugify(item.file.name.replace(/\.[^.]+$/, "")));
  if (settings.numbered) parts.push(String(index + 1).padStart(2, "0"));
  return `${parts.join("-")}.${ext}`;
}

async function decodeImage(file) {
  if ("createImageBitmap" in window) {
    try {
      return await createImageBitmap(file);
    } catch (_) { /* fallback abajo */ }
  }
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("No se pudo leer la imagen")); };
    img.src = url;
  });
}

/* ---------- Eliminación de fondo con IA (bajo demanda) ---------- */

const REMOVE_BG_CDN = "https://cdn.jsdelivr.net/npm/@imgly/background-removal@1.7.0/+esm";
let removeBgFnPromise = null;

function loadRemoveBg() {
  if (!removeBgFnPromise) {
    els.progressText.textContent = "Cargando motor de IA…";
    removeBgFnPromise = import(REMOVE_BG_CDN)
      .then((m) => m.default || m.removeBackground)
      .catch((err) => {
        removeBgFnPromise = null; // permitir reintento
        throw new Error("No se pudo cargar la IA (se necesita internet la primera vez)");
      });
  }
  return removeBgFnPromise;
}

async function getCutout(item) {
  if (item.cutout) return item.cutout; // caché: no repetir la IA al cambiar otros ajustes
  const removeBackground = await loadRemoveBg();
  item.cutout = await removeBackground(item.file, {
    device: "cpu",
    model: "isnet_fp16",
    output: { format: "image/png" },
    progress: (key, current, total) => {
      if (key.startsWith("fetch") && total) {
        const pct = Math.round((current / total) * 100);
        els.progressText.textContent = `Descargando modelo IA (solo la primera vez)… ${pct}%`;
      } else {
        els.progressText.textContent = "Quitando fondo con IA…";
      }
    },
  });
  return item.cutout;
}

/* ================= Procesamiento ================= */

async function processItem(item, index, settings) {
  const source = settings.removeBg ? await getCutout(item) : item.file;
  const bitmap = await decodeImage(source);
  const sw = bitmap.width;
  const sh = bitmap.height;

  let sx = 0, sy = 0, scw = sw, sch = sh; // recorte de origen
  let cw, ch;                             // tamaño del canvas
  let dx = 0, dy = 0, dw, dh;             // destino dentro del canvas

  const S = settings.maxSize;

  if (settings.shape === "crop") {
    // Cuadrado recortado al centro (sin ampliar)
    const side = Math.min(sw, sh);
    sx = (sw - side) / 2;
    sy = (sh - side) / 2;
    scw = sch = side;
    cw = ch = Math.min(S, side);
    dw = dh = cw;
  } else if (settings.shape === "pad") {
    // Cuadrado con fondo, imagen completa centrada (sin ampliar)
    const side = Math.min(S, Math.max(sw, sh));
    cw = ch = side;
    const scale = Math.min(side / sw, side / sh);
    dw = Math.round(sw * scale);
    dh = Math.round(sh * scale);
    dx = Math.round((side - dw) / 2);
    dy = Math.round((side - dh) / 2);
  } else {
    // Proporción original, ajustada al lado máximo (sin ampliar)
    const scale = Math.min(1, S / Math.max(sw, sh));
    cw = Math.max(1, Math.round(sw * scale));
    ch = Math.max(1, Math.round(sh * scale));
    dw = cw;
    dh = ch;
  }

  const canvas = document.createElement("canvas");
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  if (settings.bg !== "transparent") {
    ctx.fillStyle = settings.bg === "white" ? "#ffffff" : settings.bg;
    ctx.fillRect(0, 0, cw, ch);
  }
  ctx.drawImage(bitmap, sx, sy, scw, sch, dx, dy, dw, dh);
  if (bitmap.close) bitmap.close();

  const blob = await new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Formato no soportado por el navegador"))),
      settings.format,
      settings.quality
    );
  });

  // Si el navegador no soporta WebP, toBlob devuelve PNG silenciosamente
  const realExt = { "image/webp": "webp", "image/jpeg": "jpg", "image/png": "png" }[blob.type] || "png";

  item.origWidth = sw;
  item.origHeight = sh;
  item.outWidth = cw;
  item.outHeight = ch;
  item.blob = blob;
  item.name = outputName(item, index, settings).replace(/\.[^.]+$/, `.${realExt}`);
  if (item.outURL) URL.revokeObjectURL(item.outURL);
  item.outURL = URL.createObjectURL(blob);
  item.status = "ok";
}

async function processAll() {
  const token = ++runToken;
  const settings = readSettings();
  const list = [...items.values()];
  if (!list.length) return;

  els.progress.hidden = false;
  els.downloadZip.disabled = true;
  let done = 0;

  for (let i = 0; i < list.length; i++) {
    if (token !== runToken) return; // llegó una nueva pasada
    const item = list[i];
    item.status = "working";
    renderCard(item);
    try {
      await processItem(item, i, settings);
    } catch (err) {
      item.status = "error";
      item.error = err.message || "Error al procesar";
    }
    done++;
    els.progressFill.style.width = `${(done / list.length) * 100}%`;
    els.progressText.textContent = `Procesando ${done} de ${list.length}…`;
    renderCard(item);
  }

  if (token !== runToken) return;
  els.progress.hidden = true;
  els.downloadZip.disabled = false;
  updateSummary();
}

const scheduleReprocess = debounce(() => processAll(), 250);

/* ================= Render ================= */

function renderCard(item) {
  let card = els.grid.querySelector(`[data-id="${item.id}"]`);
  if (!card) {
    card = els.cardTemplate.content.firstElementChild.cloneNode(true);
    card.dataset.id = item.id;
    card.querySelector(".download").addEventListener("click", () => downloadItem(item));
    card.querySelector(".remove").addEventListener("click", () => removeItem(item.id));
    els.grid.appendChild(card);
  }

  const badge = card.querySelector(".badge");
  const thumb = card.querySelector(".thumb");
  const thumbWrap = card.querySelector(".thumb-wrap");
  const filename = card.querySelector(".filename");
  const original = card.querySelector(".meta.original");
  const result = card.querySelector(".meta.result");
  const saving = card.querySelector(".saving");
  const downloadBtn = card.querySelector(".download");

  badge.className = "badge status";
  // El cuadriculado solo se muestra si la salida es transparente o aún no se procesa
  thumbWrap.classList.toggle(
    "checker",
    item.status !== "ok" || readSettings().bg === "transparent"
  );
  if (item.status === "ok") {
    badge.classList.add("ok");
    badge.textContent = "Lista ✓";
    thumb.src = item.outURL;
    filename.textContent = item.name;
    filename.title = item.name;
    original.textContent = `Original: ${item.origWidth}×${item.origHeight} · ${formatBytes(item.file.size)}`;
    result.textContent = `Optimizada: ${item.outWidth}×${item.outHeight} · ${formatBytes(item.blob.size)}`;
    const diff = 1 - item.blob.size / item.file.size;
    if (diff >= 0) {
      saving.textContent = `▼ ${Math.round(diff * 100)}% más ligera`;
      saving.classList.remove("up");
    } else {
      saving.textContent = `▲ ${Math.round(-diff * 100)}% más pesada`;
      saving.classList.add("up");
      badge.classList.remove("ok");
      badge.classList.add("warn");
      badge.textContent = "Revisar";
    }
    downloadBtn.disabled = false;
  } else if (item.status === "error") {
    badge.classList.add("err");
    badge.textContent = "Error";
    thumb.src = item.origURL;
    filename.textContent = item.file.name;
    filename.title = item.file.name;
    original.textContent = item.error;
    result.textContent = "";
    saving.textContent = "";
    downloadBtn.disabled = true;
  } else {
    badge.textContent = "Procesando…";
    thumb.src = item.outURL || item.origURL;
    filename.textContent = item.file.name;
    filename.title = item.file.name;
    original.textContent = `Original: ${formatBytes(item.file.size)}`;
    result.textContent = "";
    saving.textContent = "";
    downloadBtn.disabled = true;
  }
}

function updateSummary() {
  const list = [...items.values()].filter((i) => i.status === "ok");
  els.summary.hidden = items.size === 0;
  const before = list.reduce((s, i) => s + i.file.size, 0);
  const after = list.reduce((s, i) => s + i.blob.size, 0);
  els.statCount.textContent = items.size;
  els.statBefore.textContent = formatBytes(before);
  els.statAfter.textContent = formatBytes(after);
  els.statSaved.textContent = before ? `${Math.max(0, Math.round((1 - after / before) * 100))}%` : "—";
}

/* ================= Acciones ================= */

function addFiles(fileList) {
  const files = [...fileList].filter((f) => f.type.startsWith("image/") || /\.(jpe?g|png|webp|gif|bmp|avif)$/i.test(f.name));
  if (!files.length) return;
  for (const file of files) {
    const id = String(nextId++);
    const item = {
      id,
      file,
      origURL: URL.createObjectURL(file),
      outURL: null,
      blob: null,
      status: "pending",
    };
    items.set(id, item);
    renderCard(item);
  }
  updateSummary();
  processAll();
}

function removeItem(id) {
  const item = items.get(id);
  if (!item) return;
  URL.revokeObjectURL(item.origURL);
  if (item.outURL) URL.revokeObjectURL(item.outURL);
  items.delete(id);
  els.grid.querySelector(`[data-id="${id}"]`)?.remove();
  updateSummary();
}

function clearAll() {
  [...items.keys()].forEach(removeItem);
  els.progress.hidden = true;
}

function triggerDownload(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

function downloadItem(item) {
  if (item.blob) triggerDownload(item.blob, item.name);
}

async function downloadZip() {
  const list = [...items.values()].filter((i) => i.status === "ok" && i.blob);
  if (!list.length) return;
  if (typeof JSZip === "undefined") {
    alert("No se pudo cargar la librería ZIP (¿sin internet?). Descarga las imágenes individualmente.");
    return;
  }
  els.downloadZip.disabled = true;
  els.downloadZip.textContent = "Comprimiendo…";
  try {
    const zip = new JSZip();
    const used = new Set();
    for (const item of list) {
      let name = item.name;
      let n = 2;
      while (used.has(name)) {
        name = item.name.replace(/(\.[^.]+)$/, `-${n++}$1`);
      }
      used.add(name);
      zip.file(name, item.blob);
    }
    const blob = await zip.generateAsync({ type: "blob" });
    const stamp = new Date().toISOString().slice(0, 10);
    triggerDownload(blob, `imagenes-optimizadas-${stamp}.zip`);
  } finally {
    els.downloadZip.disabled = false;
    els.downloadZip.textContent = "⬇ Descargar todo (ZIP)";
  }
}

/* ================= Eventos ================= */

els.dropzone.addEventListener("click", () => els.fileInput.click());
els.dropzone.addEventListener("keydown", (e) => {
  if (e.key === "Enter" || e.key === " ") { e.preventDefault(); els.fileInput.click(); }
});
els.fileInput.addEventListener("change", () => {
  addFiles(els.fileInput.files);
  els.fileInput.value = "";
});

["dragenter", "dragover"].forEach((ev) =>
  els.dropzone.addEventListener(ev, (e) => { e.preventDefault(); els.dropzone.classList.add("dragover"); })
);
["dragleave", "drop"].forEach((ev) =>
  els.dropzone.addEventListener(ev, (e) => { e.preventDefault(); els.dropzone.classList.remove("dragover"); })
);
els.dropzone.addEventListener("drop", (e) => addFiles(e.dataTransfer.files));

// Pegar imágenes desde el portapapeles
document.addEventListener("paste", (e) => {
  if (e.clipboardData?.files?.length) addFiles(e.clipboardData.files);
});

// Ajustes → reprocesar
[els.preset, els.format, els.shape, els.background, els.numbered, els.removeBg].forEach((el) =>
  el.addEventListener("change", () => { syncSettingsUI(); scheduleReprocess(); })
);
[els.quality, els.customSize, els.bgColor, els.prefix].forEach((el) =>
  el.addEventListener("input", () => { syncSettingsUI(); scheduleReprocess(); })
);
els.reprocess.addEventListener("click", () => processAll());
els.downloadZip.addEventListener("click", downloadZip);
els.clearAll.addEventListener("click", clearAll);

function syncSettingsUI() {
  els.customSize.hidden = els.preset.value !== "custom";
  els.bgColor.hidden = els.background.value !== "custom";
  els.removeBgHint.hidden = !els.removeBg.checked;
  els.qualityValue.textContent = els.quality.value;
  els.quality.disabled = els.format.value === "image/png";
  els.qualityField.style.opacity = els.quality.disabled ? ".45" : "1";
  // Transparencia solo disponible en WebP/PNG
  const transparentOpt = els.background.querySelector('option[value="transparent"]');
  transparentOpt.disabled = els.format.value === "image/jpeg";
  if (transparentOpt.disabled && els.background.value === "transparent") {
    els.background.value = "white";
  }
}

syncSettingsUI();
