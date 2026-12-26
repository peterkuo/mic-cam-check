'use strict';

// Cam & Mic Check — 100% client-side camera, microphone & stereo audio bench.
const el = id => document.getElementById(id);
const STORAGE_KEY = 'mic-cam-check.state.v1';
const LANG_KEY = 'mic-cam-check.language';
const CANONICAL_URL = 'https://peterkuo.github.io/mic-cam-check/';
const MAX_HISTORY = 10;
const MAX_REC_SECONDS = 5;
const MAX_IMPORT_BYTES = 100 * 1024;
const VALID_STATUSES = ['pending', 'ok', 'issue'];
const VALID_PRESETS = ['auto', '1080', '720', '480'];

const languageSelect = el('language');
const dialog = document.querySelector('dialog');
const toast = el('toast');
let toastTimer = 0;

function activeLang() {
  return choice || detectLanguage(navigator.languages, navigator.language);
}

function tx(key, vars) {
  const lang = activeLang();
  const dict = appText[lang] || appText.en;
  let str = dict[key] ?? appText.en[key] ?? key;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) str = str.replaceAll('{' + k + '}', String(v));
  }
  return str;
}

function showToast(message, durationMs = 1900) {
  if (!toast) return;
  clearTimeout(toastTimer);
  toast.textContent = String(message ?? '');
  if (typeof toast.showPopover === 'function') {
    try { if (toast.matches(':popover-open')) toast.hidePopover(); } catch {}
    try { toast.showPopover(); } catch {}
  }
  toast.classList.add('show');
  toastTimer = setTimeout(() => {
    toast.classList.remove('show');
    if (typeof toast.hidePopover === 'function') {
      try { if (toast.matches(':popover-open')) toast.hidePopover(); } catch {}
    }
  }, durationMs);
}

// ---------- Safe State Persistence ----------
function defaultState() {
  return {
    demo: true,
    mirror: true,
    grid: false,
    preset: '720',
    volume: 50,
    echo: true,
    noise: true,
    gain: true,
    readiness: { cam: 'pending', mic: 'pending', spk: 'pending' },
    history: []
  };
}

function sanitizeHistoryEntry(item) {
  if (!item || typeof item !== 'object') return null;
  const ts = typeof item.ts === 'string' && !Number.isNaN(Date.parse(item.ts))
    ? item.ts
    : null;
  if (!ts) return null;
  const pickStatus = v => VALID_STATUSES.includes(v) ? v : 'pending';
  return {
    ts,
    cam: pickStatus(item.cam),
    mic: pickStatus(item.mic),
    spk: pickStatus(item.spk),
    res: typeof item.res === 'string' ? item.res.slice(0, 24) : '—',
    fps: Number.isFinite(item.fps) && item.fps >= 0 && item.fps <= 240 ? Number(item.fps.toFixed(1)) : 0,
    peakDb: Number.isFinite(item.peakDb) && item.peakDb >= -100 && item.peakDb <= 12 ? Number(item.peakDb.toFixed(1)) : -60
  };
}

function loadState() {
  const base = defaultState();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return base;
    if (typeof parsed.demo === 'boolean') base.demo = parsed.demo;
    if (typeof parsed.mirror === 'boolean') base.mirror = parsed.mirror;
    if (typeof parsed.grid === 'boolean') base.grid = parsed.grid;
    if (VALID_PRESETS.includes(parsed.preset)) base.preset = parsed.preset;
    if (Number.isFinite(parsed.volume)) base.volume = Math.max(10, Math.min(100, Math.round(parsed.volume / 5) * 5));
    if (typeof parsed.echo === 'boolean') base.echo = parsed.echo;
    if (typeof parsed.noise === 'boolean') base.noise = parsed.noise;
    if (typeof parsed.gain === 'boolean') base.gain = parsed.gain;
    if (parsed.readiness && typeof parsed.readiness === 'object') {
      for (const k of ['cam', 'mic', 'spk']) {
        if (VALID_STATUSES.includes(parsed.readiness[k])) base.readiness[k] = parsed.readiness[k];
      }
    }
    if (Array.isArray(parsed.history)) {
      base.history = parsed.history.map(sanitizeHistoryEntry).filter(Boolean).slice(0, MAX_HISTORY);
    }
  } catch {
    try { localStorage.removeItem(STORAGE_KEY); } catch {}
  }
  return base;
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {}
}

let state = loadState();
let choice = matchLanguage(new URLSearchParams(location.search).get('lang'));
try { choice ||= matchLanguage(localStorage.getItem(LANG_KEY)); } catch {}

// ---------- Runtime Media State ----------
let camStream = null;
let micStream = null;
let camBlocked = false;
let micBlocked = false;
let camDeviceId = '';
let micDeviceId = '';
let camResLabel = '—';
let camFpsValue = 0;
let camLightKey = 'lightNa';
let frameCounter = 0;
let lastFpsAt = performance.now();
let lastLumaAt = 0;
let videoFrameCbId = 0;

let audioCtx = null;
let micSource = null;
let micAnalyser = null;
let micMonitorGain = null;
let micMonitorOn = false;
let micTimeBuf = null;
let micLevelDb = -60;
let micPeakDb = -60;
let micPeakHoldAt = 0;
let micClipUntil = 0;
let micSampleRateLabel = '—';
let micChannelsCount = 0;

let isRecording = false;
let recTimer = 0;
let recTick = 0;
let recStartedAt = 0;
let recProcessor = null;
let recMuteGain = null;
let recChunks = [];
let recSampleRate = 48000;
let recBlobUrl = '';
let recDurationSec = 0;
let recIsDemo = false;

let spkTimer = 0;
let spkPlayingChannel = '';
let rafId = 0;
let simTime = 0;
let lastFrameAt = performance.now();
let lastAutoMicCheckAt = 0;

const camVideo = el('camVideo');
const camCanvas = el('camCanvas');
const camCtx = camCanvas.getContext('2d');
const micCanvas = el('micCanvas');
const micCtx = micCanvas.getContext('2d');
const recAudio = el('recAudio');

const lumaCanvas = document.createElement('canvas');
lumaCanvas.width = 48;
lumaCanvas.height = 27;
const lumaCtx = lumaCanvas.getContext('2d', { willReadFrequently: true });

// Global hook used by site.js before reloading for an installed-app update.
function isSessionBusy() {
  return Boolean(camStream || micStream || isRecording);
}

// ---------- Language ----------
el('version').textContent = RELEASE + ' · Beta';
languageSelect.add(new Option('', 'auto'));
for (const [code, text] of Object.entries(messages)) {
  languageSelect.add(new Option(text.name, code));
}

function translate() {
  const code = activeLang();
  const t = messages[code];
  document.documentElement.lang = code;
  document.documentElement.dir = code === 'ar' ? 'rtl' : 'ltr';
  document.title = tx('appTitle');
  const appleMeta = document.querySelector('meta[name="apple-mobile-web-app-title"]');
  if (appleMeta) appleMeta.setAttribute('content', tx('appTitle'));
  languageSelect.options[0].textContent = t.auto;
  languageSelect.value = choice || 'auto';
  for (const id of ['language', 'help', 'close']) el(id).setAttribute('aria-label', t[id]);
  for (const node of document.querySelectorAll('[data-text]')) {
    node.textContent = t[node.dataset.text];
  }
  for (const node of document.querySelectorAll('[data-i18n]')) {
    node.textContent = tx(node.dataset.i18n);
  }
  el('appTitle').textContent = tx('appTitle');
  const fb = el('feedback');
  if (fb) {
    const params = new URLSearchParams({ app: 'mic-cam-check', v: RELEASE, lang: code });
    fb.setAttribute('href', 'https://peterkuo.github.io/webApps/feedback/?' + params.toString());
  }
  const betaNote = el('betaNote');
  if (betaNote) betaNote.hidden = code === 'en' || code === 'zh-TW';
  syncUiText();
  renderHistory();
}

languageSelect.onchange = () => {
  choice = matchLanguage(languageSelect.value);
  try {
    if (choice) localStorage.setItem(LANG_KEY, choice);
    else localStorage.removeItem(LANG_KEY);
  } catch {}
  if (location.protocol !== 'file:') {
    const url = new URL(location.href);
    url.searchParams.delete('lang');
    history.replaceState(null, '', url);
  }
  translate();
};
window.addEventListener('languagechange', () => { if (!choice) translate(); });

// ---------- UI Sync ----------
function setBadge(node, stateName, textKey) {
  node.dataset.state = stateName;
  node.textContent = tx(textKey);
}

function setNotice(node, message, tone = 'warn') {
  if (!message) {
    node.hidden = true;
    node.textContent = '';
    return;
  }
  node.hidden = false;
  node.dataset.tone = tone;
  node.textContent = message;
}

function syncStatusPill(id, textId, status) {
  const pill = el(id);
  pill.dataset.status = status;
  const labelKey = status === 'ok' ? 'stateOk' : status === 'issue' ? 'stateIssue' : 'statePending';
  el(textId).textContent = tx(labelKey);
}

function syncUiText() {
  // Camera UI
  const camToggleLabel = el('camToggle').querySelector('span');
  if (camStream) {
    setBadge(el('camBadge'), 'live', 'badgeLive');
    el('camStageLabel').textContent = tx('liveSignal');
    camToggleLabel.textContent = tx('camStop');
    el('camToggle').dataset.active = 'true';
  } else if (state.demo) {
    setBadge(el('camBadge'), camBlocked ? 'warn' : 'demo', camBlocked ? 'badgeBlocked' : 'badgeDemo');
    el('camStageLabel').textContent = tx('demoSignal');
    camToggleLabel.textContent = tx('camStart');
    el('camToggle').dataset.active = 'false';
  } else {
    setBadge(el('camBadge'), camBlocked ? 'err' : 'off', camBlocked ? 'badgeBlocked' : 'badgeOff');
    el('camStageLabel').textContent = tx('camOffLabel');
    camToggleLabel.textContent = tx('camStart');
    el('camToggle').dataset.active = 'false';
  }

  el('camMirror').setAttribute('aria-pressed', String(state.mirror));
  el('camGrid').setAttribute('aria-pressed', String(state.grid));
  el('camGridOverlay').hidden = !state.grid;
  el('camPreset').value = state.preset;
  el('camLight').textContent = tx(camLightKey);
  el('camRes').textContent = camResLabel;
  el('camFps').textContent = camFpsValue > 0 ? camFpsValue.toFixed(1) : '—';
  el('camStagePill').textContent = camFpsValue > 0 && camResLabel !== '—'
    ? camResLabel + ' · ' + camFpsValue.toFixed(1) + ' fps'
    : '—';

  // Mic UI
  const micToggleLabel = el('micToggle').querySelector('span');
  if (micStream) {
    setBadge(el('micBadge'), 'live', 'badgeLive');
    micToggleLabel.textContent = tx('micStop');
    el('micToggle').dataset.active = 'true';
  } else if (state.demo) {
    setBadge(el('micBadge'), micBlocked ? 'warn' : 'demo', micBlocked ? 'badgeBlocked' : 'badgeDemo');
    micToggleLabel.textContent = tx('micStart');
    el('micToggle').dataset.active = 'false';
  } else {
    setBadge(el('micBadge'), micBlocked ? 'err' : 'off', micBlocked ? 'badgeBlocked' : 'badgeOff');
    micToggleLabel.textContent = tx('micStart');
    el('micToggle').dataset.active = 'false';
  }
  el('micMonitor').setAttribute('aria-pressed', String(micMonitorOn));
  el('micRate').textContent = micSampleRateLabel;
  el('optEcho').checked = state.echo;
  el('optNoise').checked = state.noise;
  el('optGain').checked = state.gain;

  // Recording UI
  el('recToggle').textContent = isRecording ? tx('recStop') : tx('recStart');
  el('recPlay').disabled = !recBlobUrl || isRecording;
  el('recPlay').textContent = !recAudio.paused && !recAudio.ended ? tx('stopClip') : tx('playClip');
  if (recBlobUrl && !isRecording) {
    el('recBar').hidden = false;
    el('recStatus').textContent = tx(recIsDemo ? 'recDemoReady' : 'recReady', { s: recDurationSec.toFixed(1) });
  } else if (!isRecording) {
    el('recBar').hidden = true;
  }

  // Speaker UI
  el('spkVolume').value = String(state.volume);
  el('spkVolVal').textContent = state.volume + '%';
  setBadge(el('spkBadge'), spkPlayingChannel ? 'live' : 'ready', spkPlayingChannel ? 'badgePlaying' : 'badgeReady');
  for (const btn of document.querySelectorAll('.chan-btn')) {
    btn.dataset.playing = String(btn.dataset.channel === spkPlayingChannel);
  }

  // Demo & Readiness
  el('demoToggle').setAttribute('aria-pressed', String(state.demo));
  syncStatusPill('statusCam', 'statusCamText', state.readiness.cam);
  syncStatusPill('statusMic', 'statusMicText', state.readiness.mic);
  syncStatusPill('statusSpk', 'statusSpkText', state.readiness.spk);
  populateDevicePlaceholder('camSelect', 'noCamDevice', !camStream);
  populateDevicePlaceholder('micSelect', 'noMicDevice', !micStream);
}

function populateDevicePlaceholder(selectId, emptyKey, allowDefault) {
  const select = el(selectId);
  if (select.options.length === 0) {
    select.add(new Option(tx(allowDefault ? 'defaultDevice' : emptyKey), ''));
  } else if (select.options.length === 1 && select.options[0].value === '') {
    select.options[0].textContent = tx('defaultDevice');
  }
}

async function refreshDevices() {
  if (!navigator.mediaDevices?.enumerateDevices) return;
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    fillSelect('camSelect', devices.filter(d => d.kind === 'videoinput'), camDeviceId, 'camTitle');
    fillSelect('micSelect', devices.filter(d => d.kind === 'audioinput'), micDeviceId, 'micTitle');
  } catch {}
}

function fillSelect(selectId, items, activeId, prefixKey) {
  const select = el(selectId);
  const currentVal = activeId || select.value;
  select.replaceChildren();
  if (!items.length) {
    select.add(new Option(tx(selectId === 'camSelect' ? 'noCamDevice' : 'noMicDevice'), ''));
    return;
  }
  items.forEach((dev, idx) => {
    const fallback = tx(prefixKey) + ' ' + (idx + 1);
    const label = dev.label ? dev.label.slice(0, 60) : fallback;
    select.add(new Option(label, dev.deviceId));
  });
  if (currentVal && [...select.options].some(o => o.value === currentVal)) {
    select.value = currentVal;
  }
}

// ---------- Audio Context Helper ----------
function ensureAudioContext() {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx || audioCtx.state === 'closed') {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

// ---------- Camera Engine ----------
function cameraConstraints() {
  const presetMap = {
    '1080': { width: { ideal: 1920 }, height: { ideal: 1080 } },
    '720': { width: { ideal: 1280 }, height: { ideal: 720 } },
    '480': { width: { ideal: 640 }, height: { ideal: 480 } },
    'auto': { width: { ideal: 1280 }, height: { ideal: 720 } }
  };
  const video = { ...(presetMap[state.preset] || presetMap['720']), frameRate: { ideal: 30 } };
  if (camDeviceId) video.deviceId = { exact: camDeviceId };
  else video.facingMode = 'user';
  return { video, audio: false };
}

function stopCamera() {
  if (videoFrameCbId && typeof camVideo.cancelVideoFrameCallback === 'function') {
    try { camVideo.cancelVideoFrameCallback(videoFrameCbId); } catch {}
    videoFrameCbId = 0;
  }
  if (camStream) {
    for (const track of camStream.getTracks()) {
      try { track.stop(); } catch {}
    }
    camStream = null;
  }
  camVideo.srcObject = null;
  frameCounter = 0;
  camFpsValue = state.demo ? 30 : 0;
  camResLabel = state.demo ? '1280 × 720' : '—';
  camLightKey = state.demo ? 'lightBalanced' : 'lightNa';
  syncUiText();
}

function trackVideoFrames() {
  if (!camStream) return;
  if (typeof camVideo.requestVideoFrameCallback === 'function') {
    const onFrame = now => {
      if (!camStream) return;
      frameCounter++;
      const dt = now - lastFpsAt;
      if (dt >= 700) {
        camFpsValue = (frameCounter * 1000) / dt;
        frameCounter = 0;
        lastFpsAt = now;
      }
      videoFrameCbId = camVideo.requestVideoFrameCallback(onFrame);
    };
    lastFpsAt = performance.now();
    frameCounter = 0;
    videoFrameCbId = camVideo.requestVideoFrameCallback(onFrame);
  }
}

async function startCamera() {
  setNotice(el('camNotice'), '');
  if (!navigator.mediaDevices?.getUserMedia) {
    camBlocked = true;
    setNotice(el('camNotice'), tx('errNoMediaApi'), 'warn');
    syncUiText();
    return;
  }
  stopCamera();
  try {
    const stream = await navigator.mediaDevices.getUserMedia(cameraConstraints());
    camStream = stream;
    camBlocked = false;
    const track = stream.getVideoTracks()[0];
    const settings = track?.getSettings?.() || {};
    if (settings.deviceId) camDeviceId = settings.deviceId;
    camVideo.srcObject = stream;
    await camVideo.play().catch(() => {});
    camResLabel = (settings.width || camVideo.videoWidth || 1280) + ' × ' + (settings.height || camVideo.videoHeight || 720);
    camFpsValue = settings.frameRate || 30;
    if (state.readiness.cam === 'pending') {
      state.readiness.cam = 'ok';
      saveState();
    }
    trackVideoFrames();
    await refreshDevices();
    syncUiText();
  } catch (err) {
    camBlocked = true;
    const name = err?.name || '';
    const msg = name === 'NotAllowedError' || name === 'SecurityError' ? tx('errCamDenied')
      : name === 'NotFoundError' || name === 'DevicesNotFoundError' ? tx('errCamNotFound')
      : name === 'NotReadableError' || name === 'TrackStartError' ? tx('errCamBusy')
      : tx('errCamGeneric');
    setNotice(el('camNotice'), msg, 'err');
    camFpsValue = state.demo ? 30 : 0;
    camResLabel = state.demo ? '1280 × 720' : '—';
    camLightKey = state.demo ? 'lightBalanced' : 'lightNa';
    syncUiText();
  }
}

function estimateBrightness(source, w, h) {
  if (!lumaCtx || w <= 0 || h <= 0) return;
  try {
    lumaCtx.drawImage(source, 0, 0, 48, 27);
    const data = lumaCtx.getImageData(0, 0, 48, 27).data;
    let sum = 0;
    const px = 48 * 27;
    for (let i = 0; i < data.length; i += 4) {
      sum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    }
    const avg = sum / px;
    camLightKey = avg < 52 ? 'lightDark' : avg < 92 ? 'lightDim' : avg > 205 ? 'lightBright' : 'lightBalanced';
  } catch {}
}

function drawDemoCamera(t) {
  const w = camCanvas.width;
  const h = camCanvas.height;
  camCtx.save();
  camCtx.clearRect(0, 0, w, h);

  // Subtle muted studio calibration bars (low saturation, calm aesthetic)
  const bars = ['#26312d', '#344740', '#4f6d63', '#8ca89d', '#d8d5c9', '#948d7a', '#4a463d'];
  const bw = w / bars.length;
  for (let i = 0; i < bars.length; i++) {
    camCtx.fillStyle = bars[i];
    camCtx.fillRect(i * bw, 0, bw + 1, h * 0.72);
  }
  camCtx.fillStyle = '#1b2421';
  camCtx.fillRect(0, h * 0.72, w, h * 0.28);

  // Center framing reticle + subtle mirror indicator motion
  const cx = w * 0.5;
  const cy = h * 0.44;
  const r = Math.min(w, h) * 0.18;
  camCtx.strokeStyle = 'rgba(246, 245, 240, 0.78)';
  camCtx.lineWidth = 2;
  camCtx.beginPath();
  camCtx.arc(cx, cy, r, 0, Math.PI * 2);
  camCtx.stroke();

  // Gentle breathing inner ring + sweeping radar tick
  const pulseR = r * (0.48 + 0.04 * Math.sin(t * 2.2));
  camCtx.strokeStyle = 'rgba(166, 212, 198, 0.7)';
  camCtx.lineWidth = 1.6;
  camCtx.beginPath();
  camCtx.arc(cx, cy, pulseR, 0, Math.PI * 2);
  camCtx.stroke();

  const angle = (t * 0.9) % (Math.PI * 2);
  const mx = state.mirror ? -Math.cos(angle) : Math.cos(angle);
  const my = Math.sin(angle);
  camCtx.fillStyle = '#e8b25c';
  camCtx.beginPath();
  camCtx.arc(cx + mx * r, cy + my * r, 5.5, 0, Math.PI * 2);
  camCtx.fill();

  // Moving sync bar along bottom panel
  const syncW = w * 0.16;
  const phase = (Math.sin(t * 1.8) * 0.5 + 0.5) * (w - syncW - 80);
  const sx = state.mirror ? (w - 40 - syncW - phase) : (40 + phase);
  camCtx.fillStyle = 'rgba(246, 245, 240, 0.16)';
  camCtx.fillRect(40, h * 0.84, w - 80, 10);
  camCtx.fillStyle = '#a6d4c6';
  camCtx.fillRect(sx, h * 0.84, syncW, 10);
  camCtx.restore();
}

function drawOffCamera() {
  const w = camCanvas.width;
  const h = camCanvas.height;
  camCtx.fillStyle = '#1b221f';
  camCtx.fillRect(0, 0, w, h);
  camCtx.strokeStyle = 'rgba(246, 245, 240, 0.25)';
  camCtx.lineWidth = 2;
  camCtx.beginPath();
  camCtx.arc(w / 2, h / 2 - 14, 34, 0, Math.PI * 2);
  camCtx.stroke();
  camCtx.fillStyle = 'rgba(246, 245, 240, 0.65)';
  camCtx.font = '500 20px system-ui, sans-serif';
  camCtx.textAlign = 'center';
  camCtx.fillText(tx('camOffLabel'), w / 2, h / 2 + 46);
}

function renderCameraFrame(now) {
  const cw = camCanvas.width;
  const ch = camCanvas.height;
  if (camStream && camVideo.readyState >= 2) {
    const vw = camVideo.videoWidth;
    const vh = camVideo.videoHeight;
    if (vw > 0 && vh > 0) {
      const nextRes = vw + ' × ' + vh;
      if (nextRes !== camResLabel) {
        camResLabel = nextRes;
        el('camRes').textContent = camResLabel;
      }
      // Cover crop cleanly into 16:9 canvas
      const srcAspect = vw / vh;
      const dstAspect = cw / ch;
      let sx = 0, sy = 0, sw = vw, sh = vh;
      if (srcAspect > dstAspect) {
        sw = vh * dstAspect;
        sx = (vw - sw) / 2;
      } else {
        sh = vw / dstAspect;
        sy = (vh - sh) / 2;
      }
      camCtx.save();
      if (state.mirror) {
        camCtx.translate(cw, 0);
        camCtx.scale(-1, 1);
      }
      camCtx.drawImage(camVideo, sx, sy, sw, sh, 0, 0, cw, ch);
      camCtx.restore();

      if (typeof camVideo.requestVideoFrameCallback !== 'function') {
        frameCounter++;
        const dt = now - lastFpsAt;
        if (dt >= 700) {
          camFpsValue = (frameCounter * 1000) / dt;
          frameCounter = 0;
          lastFpsAt = now;
        }
      }
      if (now - lastLumaAt > 480) {
        lastLumaAt = now;
        estimateBrightness(camCanvas, cw, ch);
        el('camLight').textContent = tx(camLightKey);
        el('camFps').textContent = camFpsValue.toFixed(1);
        el('camStagePill').textContent = camResLabel + ' · ' + camFpsValue.toFixed(1) + ' fps';
      }
    }
  } else if (state.demo) {
    camResLabel = '1280 × 720';
    camFpsValue = 30.0;
    camLightKey = 'lightBalanced';
    drawDemoCamera(simTime);
  } else {
    drawOffCamera();
  }
}

function saveSnapshot() {
  const link = document.createElement('a');
  const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19);
  link.download = 'cam-check-' + stamp + '.png';
  try {
    link.setAttribute('href', camCanvas.toDataURL('image/png'));
    link.click();
    showToast(tx('toastSnapshot'));
  } catch {
    showToast(tx('errCamGeneric'));
  }
}

// ---------- Microphone Engine ----------
function micConstraints() {
  const audio = {
    echoCancellation: state.echo,
    noiseSuppression: state.noise,
    autoGainControl: state.gain
  };
  if (micDeviceId) audio.deviceId = { exact: micDeviceId };
  return { audio, video: false };
}

function disconnectMicNodes() {
  if (isRecording) stopRecording(true);
  if (micSource) {
    try { micSource.disconnect(); } catch {}
    micSource = null;
  }
  if (micAnalyser) {
    try { micAnalyser.disconnect(); } catch {}
    micAnalyser = null;
  }
  if (micMonitorGain) {
    try { micMonitorGain.disconnect(); } catch {}
    micMonitorGain = null;
  }
}

function stopMic() {
  disconnectMicNodes();
  micMonitorOn = false;
  if (micStream) {
    for (const track of micStream.getTracks()) {
      try { track.stop(); } catch {}
    }
    micStream = null;
  }
  micLevelDb = -60;
  micPeakDb = state.demo ? -12.0 : -60;
  micSampleRateLabel = state.demo ? '48 kHz' : '—';
  micChannelsCount = 0;
  setNotice(el('micNotice'), '');
  syncUiText();
}

async function startMic() {
  setNotice(el('micNotice'), '');
  if (!navigator.mediaDevices?.getUserMedia) {
    micBlocked = true;
    setNotice(el('micNotice'), tx('errNoMediaApi'), 'warn');
    syncUiText();
    return;
  }
  stopMic();
  try {
    const stream = await navigator.mediaDevices.getUserMedia(micConstraints());
    const ctx = ensureAudioContext();
    if (!ctx) throw Error('AudioContext unavailable');
    micStream = stream;
    micBlocked = false;
    const track = stream.getAudioTracks()[0];
    const settings = track?.getSettings?.() || {};
    if (settings.deviceId) micDeviceId = settings.deviceId;
    micChannelsCount = settings.channelCount || 1;
    const sr = settings.sampleRate || ctx.sampleRate || 48000;
    micSampleRateLabel = (sr / 1000).toFixed(sr % 1000 === 0 ? 0 : 1) + ' kHz';

    micSource = ctx.createMediaStreamSource(stream);
    micAnalyser = ctx.createAnalyser();
    micAnalyser.fftSize = 1024;
    micAnalyser.smoothingTimeConstant = 0.72;
    micTimeBuf = new Float32Array(micAnalyser.fftSize);
    micSource.connect(micAnalyser);

    micMonitorGain = ctx.createGain();
    micMonitorGain.gain.value = 0;
    micSource.connect(micMonitorGain);
    micMonitorGain.connect(ctx.destination);

    micPeakDb = -60;
    micPeakHoldAt = performance.now();
    await refreshDevices();
    syncUiText();
  } catch (err) {
    micBlocked = true;
    const name = err?.name || '';
    const msg = name === 'NotAllowedError' || name === 'SecurityError' ? tx('errMicDenied')
      : name === 'NotFoundError' || name === 'DevicesNotFoundError' ? tx('errMicNotFound')
      : name === 'NotReadableError' || name === 'TrackStartError' ? tx('errMicBusy')
      : tx('errMicGeneric');
    setNotice(el('micNotice'), msg, 'err');
    micSampleRateLabel = state.demo ? '48 kHz' : '—';
    syncUiText();
  }
}

function toggleMonitor() {
  if (!micStream || !micMonitorGain || !audioCtx) {
    setNotice(el('micNotice'), tx('monitorDemoHint'), 'info');
    return;
  }
  micMonitorOn = !micMonitorOn;
  const now = audioCtx.currentTime;
  micMonitorGain.gain.setTargetAtTime(micMonitorOn ? 0.65 : 0, now, 0.03);
  setNotice(el('micNotice'), micMonitorOn ? tx('monitorWarn') : '', 'warn');
  syncUiText();
}

function dbToPercent(db) {
  return Math.max(0, Math.min(100, ((db + 60) / 60) * 100));
}

function renderMicFrame(now) {
  const w = micCanvas.width;
  const h = micCanvas.height;
  micCtx.clearRect(0, 0, w, h);

  // Subtle center reference hairline
  micCtx.strokeStyle = '#dfddd3';
  micCtx.lineWidth = 1;
  micCtx.beginPath();
  micCtx.moveTo(0, h / 2);
  micCtx.lineTo(w, h / 2);
  micCtx.stroke();

  let samples = null;
  let rms = 0;

  if (micStream && micAnalyser && micTimeBuf) {
    micAnalyser.getFloatTimeDomainData(micTimeBuf);
    samples = micTimeBuf;
    let sumSq = 0;
    let maxAbs = 0;
    for (let i = 0; i < samples.length; i++) {
      const s = samples[i];
      sumSq += s * s;
      const a = Math.abs(s);
      if (a > maxAbs) maxAbs = a;
    }
    rms = Math.sqrt(sumSq / samples.length);
    const db = rms > 0.00001 ? Math.max(-60, Math.min(0, 20 * Math.log10(rms))) : -60;
    micLevelDb = db;
    if (maxAbs >= 0.96) micClipUntil = now + 1200;
    if (db >= micPeakDb || now - micPeakHoldAt > 2600) {
      micPeakDb = Math.max(db, micPeakDb - 0.35);
      if (db >= micPeakDb) micPeakHoldAt = now;
    }
    if (db > -45 && state.readiness.mic === 'pending' && now - lastAutoMicCheckAt > 400) {
      lastAutoMicCheckAt = now;
      state.readiness.mic = 'ok';
      saveState();
      syncStatusPill('statusMic', 'statusMicText', 'ok');
    }
  } else if (state.demo) {
    // Realistic organic voice-cadence demo wave
    const envelope = 0.22 + 0.38 * Math.max(0, Math.sin(simTime * 1.45)) * (0.65 + 0.35 * Math.sin(simTime * 4.3));
    const len = 180;
    samples = new Float32Array(len);
    for (let i = 0; i < len; i++) {
      const u = i / len;
      const win = Math.sin(u * Math.PI);
      const val = envelope * win * (
        0.55 * Math.sin(u * 26 + simTime * 11) +
        0.3 * Math.sin(u * 53 - simTime * 7) +
        0.15 * Math.cos(u * 87 + simTime * 5)
      );
      samples[i] = val;
      rms += val * val;
    }
    rms = Math.sqrt(rms / len);
    micLevelDb = Math.max(-60, Math.min(0, 20 * Math.log10(Math.max(rms, 0.001))));
    if (micLevelDb > micPeakDb || now - micPeakHoldAt > 2400) {
      micPeakDb = Math.max(micLevelDb, micPeakDb - 0.25);
      if (micLevelDb >= micPeakDb) micPeakHoldAt = now;
    }
    micSampleRateLabel = '48 kHz';
  } else {
    micLevelDb = -60;
    micPeakDb = -60;
  }

  // Draw waveform
  if (samples) {
    micCtx.strokeStyle = micStream ? '#1f5f52' : '#58897e';
    micCtx.lineWidth = 2.4;
    micCtx.lineJoin = 'round';
    micCtx.beginPath();
    const step = w / (samples.length - 1);
    for (let i = 0; i < samples.length; i++) {
      const x = i * step;
      const y = h / 2 - samples[i] * (h * 0.44);
      if (i === 0) micCtx.moveTo(x, y);
      else micCtx.lineTo(x, y);
    }
    micCtx.stroke();
  }

  el('micMeterFill').style.width = dbToPercent(micLevelDb).toFixed(1) + '%';
  el('micMeterPeak').style.left = Math.min(99, dbToPercent(micPeakDb)).toFixed(1) + '%';
  el('micLevel').textContent = micStream || state.demo ? micLevelDb.toFixed(1) + ' dB' : '—';
  el('micPeak').textContent = micStream || state.demo ? micPeakDb.toFixed(1) + ' dB' : '—';
  el('micClipTag').hidden = now >= micClipUntil;
}

// ---------- Local 5s WAV Loopback Recorder (iOS Safari Safe) ----------
function encodeWavBlob(floatSamples, sampleRate) {
  const numSamples = floatSamples.length;
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);
  const writeStr = (offset, s) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);
  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const s = Math.max(-1, Math.min(1, floatSamples[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }
  return new Blob([buffer], { type: 'audio/wav' });
}

function clearClip() {
  try { recAudio.pause(); recAudio.currentTime = 0; } catch {}
  if (recBlobUrl) {
    try { URL.revokeObjectURL(recBlobUrl); } catch {}
    recBlobUrl = '';
  }
  recAudio.removeAttribute('src');
  recDurationSec = 0;
  recIsDemo = false;
  syncUiText();
}

function buildDemoClipBlob() {
  const sr = 22050;
  const dur = 1.8;
  const len = Math.floor(sr * dur);
  const pcm = new Float32Array(len);
  const notes = [392.0, 493.88, 587.33];
  for (let i = 0; i < len; i++) {
    const t = i / sr;
    const idx = Math.min(2, Math.floor(t / 0.6));
    const localT = t - idx * 0.6;
    const env = Math.min(1, localT / 0.03) * Math.exp(-localT * 3.8);
    pcm[i] = 0.25 * env * Math.sin(2 * Math.PI * notes[idx] * t);
  }
  return { blob: encodeWavBlob(pcm, sr), dur };
}

function stopRecording(discard = false) {
  clearTimeout(recTimer);
  clearInterval(recTick);
  if (recProcessor) {
    try { recProcessor.disconnect(); } catch {}
    recProcessor.onaudioprocess = null;
    recProcessor = null;
  }
  if (recMuteGain) {
    try { recMuteGain.disconnect(); } catch {}
    recMuteGain = null;
  }
  const wasRecording = isRecording;
  isRecording = false;
  if (!wasRecording) return;

  if (discard) {
    recChunks = [];
    syncUiText();
    return;
  }

  let total = 0;
  for (const c of recChunks) total += c.length;
  if (total === 0) {
    recChunks = [];
    syncUiText();
    return;
  }
  const merged = new Float32Array(total);
  let pos = 0;
  for (const c of recChunks) {
    merged.set(c, pos);
    pos += c.length;
  }
  recChunks = [];
  clearClip();
  const blob = encodeWavBlob(merged, recSampleRate);
  recBlobUrl = URL.createObjectURL(blob);
  recAudio.setAttribute('src', recBlobUrl);
  recDurationSec = total / recSampleRate;
  recIsDemo = false;
  syncUiText();
}

function startRecording() {
  if (isRecording) {
    stopRecording(false);
    return;
  }
  clearClip();

  // Demo mode: instantly synthesize a clean local WAV clip so full playback flow works
  if (!micStream || !micSource || !audioCtx) {
    const { blob, dur } = buildDemoClipBlob();
    recBlobUrl = URL.createObjectURL(blob);
    recAudio.setAttribute('src', recBlobUrl);
    recDurationSec = dur;
    recIsDemo = true;
    syncUiText();
    return;
  }

  try {
    ensureAudioContext();
    recSampleRate = audioCtx.sampleRate || 48000;
    recChunks = [];
    recProcessor = audioCtx.createScriptProcessor(4096, 1, 1);
    recMuteGain = audioCtx.createGain();
    recMuteGain.gain.value = 0;
    recProcessor.onaudioprocess = e => {
      if (!isRecording) return;
      const input = e.inputBuffer.getChannelData(0);
      recChunks.push(new Float32Array(input));
      const out = e.outputBuffer.getChannelData(0);
      out.fill(0);
    };
    micSource.connect(recProcessor);
    recProcessor.connect(recMuteGain);
    recMuteGain.connect(audioCtx.destination);

    isRecording = true;
    recStartedAt = performance.now();
    el('recBar').hidden = false;
    el('recStatus').textContent = tx('recRecording', { s: MAX_REC_SECONDS });
    recTick = setInterval(() => {
      const left = Math.max(0, MAX_REC_SECONDS - Math.floor((performance.now() - recStartedAt) / 1000));
      el('recStatus').textContent = tx('recRecording', { s: left });
    }, 250);
    recTimer = setTimeout(() => stopRecording(false), MAX_REC_SECONDS * 1000);
    syncUiText();
  } catch {
    setNotice(el('micNotice'), tx('recFailed'), 'err');
    isRecording = false;
    syncUiText();
  }
}

recAudio.addEventListener('ended', () => syncUiText());
recAudio.addEventListener('pause', () => syncUiText());
recAudio.addEventListener('play', () => syncUiText());

function togglePlayClip() {
  if (!recBlobUrl) return;
  if (!recAudio.paused && !recAudio.ended) {
    recAudio.pause();
    recAudio.currentTime = 0;
  } else {
    recAudio.play().catch(() => showToast(tx('spkError')));
  }
  syncUiText();
}

// ---------- Speaker / Stereo Test (Zero Permissions) ----------
function connectStereoPan(ctx, source, panValue) {
  if (typeof ctx.createStereoPanner === 'function') {
    const panner = ctx.createStereoPanner();
    panner.pan.value = panValue;
    source.connect(panner);
    panner.connect(ctx.destination);
    return;
  }
  // Fallback for older WebKit / Safari without StereoPannerNode
  const merger = ctx.createChannelMerger(2);
  const gL = ctx.createGain();
  const gR = ctx.createGain();
  gL.gain.value = panValue <= 0 ? 1 : 0;
  gR.gain.value = panValue >= 0 ? 1 : 0;
  source.connect(gL);
  source.connect(gR);
  gL.connect(merger, 0, 0);
  gR.connect(merger, 0, 1);
  merger.connect(ctx.destination);
}

function scheduleTone(ctx, freq, panValue, startOffset, duration, peakGain) {
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, ctx.currentTime + startOffset);
  const t0 = ctx.currentTime + startOffset;
  env.gain.setValueAtTime(0.0001, t0);
  env.gain.exponentialRampToValueAtTime(Math.max(0.001, peakGain), t0 + 0.025);
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  osc.connect(env);
  connectStereoPan(ctx, env, panValue);
  osc.start(t0);
  osc.stop(t0 + duration + 0.04);
}

function playSpeakerTest(channel) {
  const ctx = ensureAudioContext();
  if (!ctx) {
    showToast(tx('spkError'));
    return;
  }
  clearTimeout(spkTimer);
  const vol = (state.volume / 100) * 0.28;
  spkPlayingChannel = channel;
  const labelMap = {
    left: tx('chanLeft'),
    right: tx('chanRight'),
    both: tx('chanBoth'),
    sweep: tx('chanSweep')
  };
  el('spkHint').textContent = tx('spkPlaying', { ch: labelMap[channel] });

  let totalMs = 820;
  if (channel === 'left') {
    scheduleTone(ctx, 440, -1, 0, 0.72, vol);
  } else if (channel === 'right') {
    scheduleTone(ctx, 523.25, 1, 0, 0.72, vol);
  } else if (channel === 'both') {
    scheduleTone(ctx, 392.0, 0, 0, 0.76, vol * 0.72);
    scheduleTone(ctx, 587.33, 0, 0, 0.76, vol * 0.56);
  } else {
    scheduleTone(ctx, 440, -1, 0.0, 0.34, vol);
    scheduleTone(ctx, 554.37, 0, 0.36, 0.34, vol);
    scheduleTone(ctx, 659.25, 1, 0.72, 0.42, vol);
    totalMs = 1220;
  }

  if (state.readiness.spk === 'pending') {
    state.readiness.spk = 'ok';
    saveState();
  }
  syncUiText();

  spkTimer = setTimeout(() => {
    spkPlayingChannel = '';
    el('spkHint').textContent = tx('spkHint');
    syncUiText();
  }, totalMs);
}

// ---------- Readiness, JSON Backup & History ----------
function cycleReadiness(key) {
  const cur = state.readiness[key];
  const idx = VALID_STATUSES.indexOf(cur);
  state.readiness[key] = VALID_STATUSES[(idx + 1) % VALID_STATUSES.length];
  saveState();
  syncUiText();
}

function renderHistory() {
  const list = el('checkHistory');
  list.replaceChildren();
  if (!state.history.length) {
    const li = document.createElement('li');
    li.className = 'empty-item';
    li.textContent = tx('noLogs');
    list.append(li);
    return;
  }
  const stText = v => tx(v === 'ok' ? 'stateOk' : v === 'issue' ? 'stateIssue' : 'statePending');
  for (const item of state.history) {
    const li = document.createElement('li');
    const timeEl = document.createElement('span');
    timeEl.textContent = item.ts.replace('T', ' ').slice(0, 16);
    const metaEl = document.createElement('span');
    metaEl.dir = 'ltr';
    metaEl.textContent =
      tx('camTitle') + ': ' + stText(item.cam) + ' · ' +
      tx('micTitle') + ': ' + stText(item.mic) + ' · ' +
      tx('spkShort') + ': ' + stText(item.spk) +
      (item.res && item.res !== '—' ? ' · ' + item.res : '') +
      (item.fps ? ' @ ' + item.fps.toFixed(1) + 'fps' : '') +
      ' · ' + item.peakDb.toFixed(1) + ' dB';
    li.append(timeEl, metaEl);
    list.append(li);
  }
}

function exportJsonReport() {
  const entry = {
    ts: new Date().toISOString(),
    cam: state.readiness.cam,
    mic: state.readiness.mic,
    spk: state.readiness.spk,
    res: camResLabel,
    fps: Number(camFpsValue.toFixed(1)),
    peakDb: Number(micPeakDb.toFixed(1))
  };
  state.history = [entry, ...state.history].slice(0, MAX_HISTORY);
  saveState();
  renderHistory();

  const payload = {
    app: 'mic-cam-check',
    schemaVersion: 1,
    release: RELEASE,
    exportedAt: entry.ts,
    preferences: {
      mirror: state.mirror,
      grid: state.grid,
      preset: state.preset,
      volume: state.volume,
      echo: state.echo,
      noise: state.noise,
      gain: state.gain
    },
    readiness: state.readiness,
    latest: entry,
    history: state.history
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.download = 'mic-cam-check-report-' + entry.ts.slice(0, 10) + '.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast(tx('toastReportSaved'));
}

function importJsonFile(file) {
  if (!file || file.size > MAX_IMPORT_BYTES) {
    showToast(tx('toastReportInvalid'));
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(String(reader.result || ''));
      if (!data || data.app !== 'mic-cam-check' || !Array.isArray(data.history)) {
        throw Error('invalid');
      }
      const cleaned = data.history.map(sanitizeHistoryEntry).filter(Boolean).slice(0, MAX_HISTORY);
      state.history = cleaned;
      if (data.readiness && typeof data.readiness === 'object') {
        for (const k of ['cam', 'mic', 'spk']) {
          if (VALID_STATUSES.includes(data.readiness[k])) state.readiness[k] = data.readiness[k];
        }
      }
      if (data.preferences && typeof data.preferences === 'object') {
        const p = data.preferences;
        if (typeof p.mirror === 'boolean') state.mirror = p.mirror;
        if (typeof p.grid === 'boolean') state.grid = p.grid;
        if (VALID_PRESETS.includes(p.preset)) state.preset = p.preset;
        if (Number.isFinite(p.volume)) state.volume = Math.max(10, Math.min(100, Math.round(p.volume / 5) * 5));
      }
      saveState();
      syncUiText();
      renderHistory();
      showToast(tx('toastReportRestored', { n: cleaned.length }));
    } catch {
      showToast(tx('toastReportInvalid'));
    }
  };
  reader.readAsText(file);
}

function resetAll() {
  stopCamera();
  stopMic();
  clearClip();
  clearTimeout(spkTimer);
  spkPlayingChannel = '';
  camBlocked = false;
  micBlocked = false;
  setNotice(el('camNotice'), '');
  setNotice(el('micNotice'), '');
  state.readiness = { cam: 'pending', mic: 'pending', spk: 'pending' };
  saveState();
  syncUiText();
  showToast(tx('toastReset'));
}

// ---------- Share (Help Modal Top, R053) ----------
async function shareTool() {
  const url = location.protocol === 'file:' ? CANONICAL_URL : location.origin + location.pathname;
  const shareData = { title: tx('appTitle'), text: tx('shareText'), url };
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share(shareData);
      return;
    } catch (err) {
      if (err?.name === 'AbortError') return;
    }
  }
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(url);
      showToast(tx('toastCopied'));
      return;
    }
  } catch {}
  const ta = document.createElement('textarea');
  ta.value = url;
  ta.setAttribute('readonly', '');
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.append(ta);
  ta.select();
  try { document.execCommand('copy'); } catch {}
  ta.remove();
  showToast(tx('toastCopied'));
}

// ---------- Animation Loop ----------
function tick(now) {
  const dt = Math.min(0.1, Math.max(0, (now - lastFrameAt) / 1000));
  lastFrameAt = now;
  simTime += dt;
  if (!document.hidden) {
    renderCameraFrame(now);
    renderMicFrame(now);
  }
  rafId = requestAnimationFrame(tick);
}

// ---------- Wire Controls ----------
el('help').onclick = () => dialog.showModal();
el('shareBtn').onclick = shareTool;

el('camToggle').onclick = () => {
  if (camStream) stopCamera();
  else startCamera();
};
el('camMirror').onclick = () => { state.mirror = !state.mirror; saveState(); syncUiText(); };
el('camGrid').onclick = () => { state.grid = !state.grid; saveState(); syncUiText(); };
el('camSnap').onclick = saveSnapshot;
el('camSelect').onchange = () => {
  camDeviceId = el('camSelect').value;
  if (camStream) startCamera();
};
el('camPreset').onchange = () => {
  if (VALID_PRESETS.includes(el('camPreset').value)) {
    state.preset = el('camPreset').value;
    saveState();
    if (camStream) startCamera();
  }
};

el('micToggle').onclick = () => {
  if (micStream) stopMic();
  else startMic();
};
el('micMonitor').onclick = toggleMonitor;
el('recToggle').onclick = startRecording;
el('recPlay').onclick = togglePlayClip;
el('recClear').onclick = clearClip;
el('micSelect').onchange = () => {
  micDeviceId = el('micSelect').value;
  if (micStream) startMic();
};

for (const [id, key] of [['optEcho', 'echo'], ['optNoise', 'noise'], ['optGain', 'gain']]) {
  el(id).onchange = () => {
    state[key] = el(id).checked;
    saveState();
    if (micStream) startMic();
  };
}

el('spkLeft').onclick = () => playSpeakerTest('left');
el('spkRight').onclick = () => playSpeakerTest('right');
el('spkBoth').onclick = () => playSpeakerTest('both');
el('spkSweep').onclick = () => playSpeakerTest('sweep');
el('spkVolume').oninput = () => {
  state.volume = Math.max(10, Math.min(100, Number(el('spkVolume').value) || 50));
  el('spkVolVal').textContent = state.volume + '%';
  saveState();
};

el('statusCam').onclick = () => cycleReadiness('cam');
el('statusMic').onclick = () => cycleReadiness('mic');
el('statusSpk').onclick = () => cycleReadiness('spk');

el('demoToggle').onclick = () => {
  state.demo = !state.demo;
  saveState();
  if (!camStream) {
    camFpsValue = state.demo ? 30 : 0;
    camResLabel = state.demo ? '1280 × 720' : '—';
    camLightKey = state.demo ? 'lightBalanced' : 'lightNa';
  }
  if (!micStream) {
    micSampleRateLabel = state.demo ? '48 kHz' : '—';
    micPeakDb = state.demo ? -12.0 : -60;
  }
  syncUiText();
};

el('exportReport').onclick = exportJsonReport;
el('importReportBtn').onclick = () => el('importReport').click();
el('importReport').onchange = () => {
  const file = el('importReport').files?.[0];
  el('importReport').value = '';
  if (file) importJsonFile(file);
};
el('clearLogs').onclick = () => {
  state.history = [];
  saveState();
  renderHistory();
  showToast(tx('toastLogsCleared'));
};
el('resetAll').onclick = resetAll;

if (navigator.mediaDevices?.addEventListener) {
  navigator.mediaDevices.addEventListener('devicechange', refreshDevices);
}

window.addEventListener('pagehide', () => {
  cancelAnimationFrame(rafId);
  stopCamera();
  stopMic();
  clearClip();
  if (audioCtx && audioCtx.state !== 'closed') {
    audioCtx.close().catch(() => {});
  }
});

// Initialize
camResLabel = state.demo ? '1280 × 720' : '—';
camFpsValue = state.demo ? 30 : 0;
camLightKey = state.demo ? 'lightBalanced' : 'lightNa';
micSampleRateLabel = state.demo ? '48 kHz' : '—';
micPeakDb = state.demo ? -12.0 : -60;
translate();
refreshDevices();
lastFrameAt = performance.now();
rafId = requestAnimationFrame(tick);
