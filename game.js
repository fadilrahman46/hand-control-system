const VISION_ESM_URL =
  "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs";
const VISION_WASM_URL =
  "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm";
const LOCAL_MODEL_URL = "./hand_landmarker.task";
const FALLBACK_MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";

const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [0, 17], [17, 18], [18, 19], [19, 20],
];

const INDEX_FINGER_TIP = 8;
const CANVAS_WIDTH = 640;
const CANVAS_HEIGHT = 480;
const FINGER_RADIUS = 25;
const MARGIN = 50;

const videoEl = document.getElementById("webcam-video");
const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");

const overlayEl = document.getElementById("stage-overlay");
const overlayHeadingEl = document.getElementById("overlay-state-label");
const overlayMessageEl = document.getElementById("overlay-message");
const overlayCameraBtn = document.getElementById("overlay-camera-btn");
const overlayPracticeBtn = document.getElementById("overlay-practice-btn");

const statusBannerEl = document.getElementById("status-banner");
const statusTextEl = document.getElementById("status-text");

const scoreEl = document.getElementById("score-value");
const bestEl = document.getElementById("best-value");
const timerEl = document.getElementById("timer-value");
const sourceEl = document.getElementById("source-value");
const coordsEl = document.getElementById("coords-value");

const startBtn = document.getElementById("start-btn");
const practiceBtn = document.getElementById("practice-btn");
const pauseBtn = document.getElementById("pause-btn");
const resetBtn = document.getElementById("reset-btn");
const stopBtn = document.getElementById("stop-btn");

const modeSelect = document.getElementById("mode-select");
const radiusSelect = document.getElementById("radius-select");
const themeToggleBtn = document.getElementById("theme-toggle");

const shortcutsBtn = document.getElementById("shortcuts-btn");
const shortcutsDialog = document.getElementById("shortcuts-dialog");
const closeDialogBtn = document.getElementById("close-dialog-btn");

const state = {
  mode: "idle", // "idle" | "loading" | "camera" | "practice" | "paused" | "ended" | "error"
  activeSource: null, // "camera" | "practice" | null
  roundFormat: "free", // "free" | "timed"
  enemyRadius: 25,
  score: 0,
  bestScore: 0,
  remainingMs: 60000,
  lastFrameTime: 0,
  lastVideoTimestampMs: 0,
  xEnemy: 320,
  yEnemy: 240,
  practiceFinger: { x: 160, y: 240 },
  handLandmarker: null,
  mediaStream: null,
  rafId: null,
};

function randomTargetCoord(maxDim) {
  return Math.floor(Math.random() * (maxDim - MARGIN * 2 + 1)) + MARGIN;
}

function respawnTarget() {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const nextX = randomTargetCoord(CANVAS_WIDTH);
    const nextY = randomTargetCoord(CANVAS_HEIGHT);
    if (Math.hypot(nextX - state.xEnemy, nextY - state.yEnemy) > 70) {
      state.xEnemy = nextX;
      state.yEnemy = nextY;
      return;
    }
  }
  state.xEnemy = randomTargetCoord(CANVAS_WIDTH);
  state.yEnemy = randomTargetCoord(CANVAS_HEIGHT);
}

function setStatus(message, tone = "normal") {
  statusTextEl.textContent = message;
  if (tone === "error") {
    statusBannerEl.dataset.tone = "error";
    statusBannerEl.setAttribute("role", "alert");
  } else {
    delete statusBannerEl.dataset.tone;
    statusBannerEl.setAttribute("role", "status");
  }
}

function showOverlay(kind, heading, message, showActions = true) {
  overlayEl.hidden = false;
  overlayEl.dataset.state = kind;
  overlayHeadingEl.textContent = heading;
  overlayMessageEl.textContent = message;
  overlayCameraBtn.hidden = !showActions;
  overlayPracticeBtn.hidden = !showActions;
  overlayEl.setAttribute("aria-busy", kind === "loading" ? "true" : "false");
}

function hideOverlay() {
  overlayEl.hidden = true;
  overlayEl.setAttribute("aria-busy", "false");
}

function updateReadout() {
  scoreEl.textContent = String(state.score);
  bestEl.textContent = String(state.bestScore);
  if (state.roundFormat === "timed") {
    const secs = Math.max(0, Math.ceil(state.remainingMs / 1000));
    timerEl.textContent = `${secs}s`;
  } else {
    timerEl.textContent = "Free";
  }

  if (state.activeSource === "camera") {
    sourceEl.textContent = state.mode === "paused" ? "Camera (Paused)" : "Webcam";
  } else if (state.activeSource === "practice") {
    sourceEl.textContent = state.mode === "paused" ? "Practice (Paused)" : "Keyboard / Pointer";
  } else {
    sourceEl.textContent = "Standby";
  }

  const isRunningOrPaused =
    state.mode === "camera" || state.mode === "practice" || state.mode === "paused";
  pauseBtn.disabled = !isRunningOrPaused;
  pauseBtn.textContent = state.mode === "paused" ? "Resume Game" : "Pause Game";
  stopBtn.disabled = !isRunningOrPaused && state.mode !== "ended";
}

function registerHit() {
  state.score += 1;
  if (state.score > state.bestScore) {
    state.bestScore = state.score;
  }
  respawnTarget();
  updateReadout();
}

function checkHit(px, py) {
  const hitDistance = state.enemyRadius + 10;
  if (Math.hypot(px - state.xEnemy, py - state.yEnemy) <= hitDistance) {
    registerHit();
  }
}

function drawCourtBackdrop() {
  ctx.fillStyle = "#16191D";
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  ctx.strokeStyle = "rgba(255, 255, 255, 0.12)";
  ctx.lineWidth = 1;
  ctx.strokeRect(24, 24, CANVAS_WIDTH - 48, CANVAS_HEIGHT - 48);
}

function drawTargetRing() {
  const x = state.xEnemy;
  const y = state.yEnemy;
  const r = state.enemyRadius;

  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.strokeStyle = "#00C800";
  ctx.lineWidth = 5;
  ctx.stroke();

  // Inner optical crosshair motif
  ctx.beginPath();
  ctx.moveTo(x - 7, y);
  ctx.lineTo(x + 7, y);
  ctx.moveTo(x, y - 7);
  ctx.lineTo(x, y + 7);
  ctx.strokeStyle = "#86EFAC";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

function drawFingertipRing(px, py) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(px, py, FINGER_RADIUS, 0, Math.PI * 2);
  ctx.strokeStyle = "#00C800";
  ctx.lineWidth = 5;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(px, py, 4, 0, Math.PI * 2);
  ctx.fillStyle = "#FFFFFF";
  ctx.fill();
  ctx.restore();
}

function drawHandSkeleton(landmarks) {
  ctx.save();
  ctx.strokeStyle = "rgb(250, 44, 250)";
  ctx.lineWidth = 2;

  for (const [startIdx, endIdx] of HAND_CONNECTIONS) {
    const a = landmarks[startIdx];
    const b = landmarks[endIdx];
    if (!a || !b) continue;
    ctx.beginPath();
    ctx.moveTo((1 - a.x) * CANVAS_WIDTH, a.y * CANVAS_HEIGHT);
    ctx.lineTo((1 - b.x) * CANVAS_WIDTH, b.y * CANVAS_HEIGHT);
    ctx.stroke();
  }

  ctx.fillStyle = "rgb(250, 44, 250)";
  for (const lm of landmarks) {
    const lx = (1 - lm.x) * CANVAS_WIDTH;
    const ly = lm.y * CANVAS_HEIGHT;
    ctx.beginPath();
    ctx.arc(lx, ly, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

async function resolveWorkingModelUrl() {
  try {
    const headRes = await fetch(LOCAL_MODEL_URL, { method: "HEAD" });
    const size = Number(headRes.headers.get("content-length") || "0");
    if (headRes.ok && (size === 0 || size > 100000)) {
      return LOCAL_MODEL_URL;
    }
  } catch {
    // Fall back to Google Storage hosted MediaPipe model bundle.
  }
  return FALLBACK_MODEL_URL;
}

async function ensureHandLandmarker() {
  if (state.handLandmarker) {
    return state.handLandmarker;
  }

  const visionModule = await import(VISION_ESM_URL);
  const { FilesetResolver, HandLandmarker } = visionModule;
  const visionFileset = await FilesetResolver.forVisionTasks(VISION_WASM_URL);
  const modelUrl = await resolveWorkingModelUrl();

  try {
    state.handLandmarker = await HandLandmarker.createFromOptions(visionFileset, {
      baseOptions: {
        modelAssetPath: modelUrl,
        delegate: "GPU",
      },
      runningMode: "VIDEO",
      numHands: 2,
      minHandDetectionConfidence: 0.8,
      minHandPresenceConfidence: 0.5,
      minTrackingConfidence: 0.5,
    });
  } catch {
    state.handLandmarker = await HandLandmarker.createFromOptions(visionFileset, {
      baseOptions: {
        modelAssetPath: modelUrl,
        delegate: "CPU",
      },
      runningMode: "VIDEO",
      numHands: 2,
      minHandDetectionConfidence: 0.8,
      minHandPresenceConfidence: 0.5,
      minTrackingConfidence: 0.5,
    });
  }

  return state.handLandmarker;
}

function stopMediaStream() {
  if (state.mediaStream) {
    for (const track of state.mediaStream.getTracks()) {
      track.stop();
    }
    state.mediaStream = null;
  }
  videoEl.srcObject = null;
}

function cancelLoop() {
  if (state.rafId !== null) {
    cancelAnimationFrame(state.rafId);
    state.rafId = null;
  }
}

function finishTimedRound() {
  cancelLoop();
  state.mode = "ended";
  updateReadout();
  setStatus(`60-second round complete. Final score: ${state.score}.`);
  showOverlay(
    "idle",
    `Round finished: ${state.score} points`,
    "Select Enable Camera & Play or Practice With Keyboard or Pointer to start a new round.",
    true
  );
}

function tickTimer(now) {
  if (state.roundFormat !== "timed") return false;
  if (state.lastFrameTime > 0) {
    const delta = Math.min(200, Math.max(0, now - state.lastFrameTime));
    state.remainingMs -= delta;
  }
  state.lastFrameTime = now;
  if (state.remainingMs <= 0) {
    state.remainingMs = 0;
    updateReadout();
    finishTimedRound();
    return true;
  }
  updateReadout();
  return false;
}

function renderCameraFrame(now) {
  if (state.mode !== "camera") return;

  if (tickTimer(now)) return;

  if (videoEl.readyState >= 2) {
    ctx.save();
    ctx.scale(-1, 1);
    ctx.drawImage(videoEl, -CANVAS_WIDTH, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    ctx.restore();

    const ts = Math.max(state.lastVideoTimestampMs + 1, Math.floor(performance.now()));
    state.lastVideoTimestampMs = ts;

    const results = state.handLandmarker.detectForVideo(videoEl, ts);
    if (results && results.landmarks && results.landmarks.length > 0) {
      let primaryTipText = "Not detected";
      for (const handLandmarks of results.landmarks) {
        drawHandSkeleton(handLandmarks);
        const tip = handLandmarks[INDEX_FINGER_TIP];
        if (tip) {
          const px = Math.round((1 - tip.x) * CANVAS_WIDTH);
          const py = Math.round(tip.y * CANVAS_HEIGHT);
          if (px >= 0 && px <= CANVAS_WIDTH && py >= 0 && py <= CANVAS_HEIGHT) {
            primaryTipText = `x=${px}, y=${py}`;
            drawFingertipRing(px, py);
            checkHit(px, py);
          }
        }
      }
      coordsEl.textContent = primaryTipText;
    } else {
      coordsEl.textContent = "No hand in frame";
    }
  } else {
    drawCourtBackdrop();
  }

  drawTargetRing();
  state.rafId = requestAnimationFrame(renderCameraFrame);
}

function renderPracticeFrame(now) {
  if (state.mode !== "practice") return;

  if (tickTimer(now)) return;

  drawCourtBackdrop();
  drawTargetRing();

  const { x, y } = state.practiceFinger;
  drawFingertipRing(x, y);
  coordsEl.textContent = `x=${Math.round(x)}, y=${Math.round(y)}`;
  checkHit(x, y);

  state.rafId = requestAnimationFrame(renderPracticeFrame);
}

function prepareRoundReset() {
  state.score = 0;
  state.remainingMs = 60000;
  state.lastFrameTime = performance.now();
  respawnTarget();
}

async function startCameraSession() {
  cancelLoop();
  stopMediaStream();

  state.mode = "loading";
  state.activeSource = null;
  updateReadout();
  showOverlay(
    "loading",
    "Starting camera and hand model...",
    "Loading MediaPipe HandLandmarker WebAssembly and requesting webcam access.",
    false
  );
  setStatus("Loading MediaPipe hand tracking model and starting webcam...");

  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    state.mode = "error";
    updateReadout();
    const msg =
      "This browser does not expose webcam access (navigator.mediaDevices.getUserMedia). Use Practice With Keyboard or Pointer instead.";
    showOverlay("error", "Webcam unavailable in this browser", msg, true);
    setStatus(msg, "error");
    return;
  }

  try {
    const [landmarker, stream] = await Promise.all([
      ensureHandLandmarker(),
      navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: "user" },
        audio: false,
      }),
    ]);

    state.handLandmarker = landmarker;
    state.mediaStream = stream;
    videoEl.srcObject = stream;
    await videoEl.play();

    prepareRoundReset();
    state.activeSource = "camera";
    state.mode = "camera";
    hideOverlay();
    updateReadout();
    setStatus("Webcam active. Touch the green target ring with your index fingertip.");
    state.rafId = requestAnimationFrame(renderCameraFrame);
  } catch (err) {
    stopMediaStream();
    state.mode = "error";
    state.activeSource = null;
    updateReadout();

    const reason =
      err && err.name === "NotAllowedError"
        ? "Camera permission was denied. Allow camera access in your browser address bar and retry, or play in Practice Mode."
        : err && err.name === "NotFoundError"
          ? "No webcam was detected on this device. Connect a camera and retry, or play in Practice Mode with keyboard or pointer."
          : `Could not start webcam hand tracking (${err && err.message ? err.message : "initialization failed"}). You can retry or switch to Practice Mode.`;

    showOverlay("error", "Could not start camera tracking", reason, true);
    setStatus(reason, "error");
  }
}

function startPracticeSession() {
  cancelLoop();
  stopMediaStream();

  prepareRoundReset();
  state.activeSource = "practice";
  state.mode = "practice";
  state.practiceFinger = { x: CANVAS_WIDTH / 2, y: CANVAS_HEIGHT / 2 };

  // Ensure initial center point does not immediately overlap target
  if (Math.hypot(state.practiceFinger.x - state.xEnemy, state.practiceFinger.y - state.yEnemy) <= 60) {
    respawnTarget();
  }

  hideOverlay();
  updateReadout();
  setStatus(
    "Practice Mode active. Move your mouse or finger on the court, or focus the court and use arrow keys."
  );
  canvas.focus();
  state.rafId = requestAnimationFrame(renderPracticeFrame);
}

function togglePause() {
  if (state.mode === "camera" || state.mode === "practice") {
    cancelLoop();
    state.mode = "paused";
    updateReadout();
    setStatus("Game paused. Press Resume Game or P to continue.");
  } else if (state.mode === "paused" && state.activeSource) {
    state.mode = state.activeSource;
    state.lastFrameTime = performance.now();
    updateReadout();
    setStatus(
      state.activeSource === "camera"
        ? "Webcam tracking resumed."
        : "Practice Mode resumed."
    );
    state.rafId = requestAnimationFrame(
      state.activeSource === "camera" ? renderCameraFrame : renderPracticeFrame
    );
  }
}

function resetScore() {
  state.score = 0;
  if (state.roundFormat === "timed") {
    state.remainingMs = 60000;
    state.lastFrameTime = performance.now();
  }
  respawnTarget();
  updateReadout();
  if (state.mode === "idle" || state.mode === "ended" || state.mode === "paused") {
    drawCourtBackdrop();
    drawTargetRing();
    if (state.activeSource === "practice") {
      drawFingertipRing(state.practiceFinger.x, state.practiceFinger.y);
    }
  }
  setStatus("Score reset to 0 and target moved to a new position.");
}

function stopSession() {
  cancelLoop();
  stopMediaStream();
  state.mode = "idle";
  state.activeSource = null;
  coordsEl.textContent = "Not detected";
  drawCourtBackdrop();
  drawTargetRing();
  updateReadout();
  showOverlay(
    "idle",
    "Session stopped",
    "Start your webcam to track your index fingertip in real time, or choose Practice Mode to play with keyboard, mouse, or touch.",
    true
  );
  setStatus("Session stopped. Ready to start a new game.");
}

function updatePracticePointerFromEvent(clientX, clientY) {
  if (state.mode !== "practice") return;
  const rect = canvas.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return;
  const scaleX = CANVAS_WIDTH / rect.width;
  const scaleY = CANVAS_HEIGHT / rect.height;
  state.practiceFinger.x = Math.min(
    CANVAS_WIDTH,
    Math.max(0, (clientX - rect.left) * scaleX)
  );
  state.practiceFinger.y = Math.min(
    CANVAS_HEIGHT,
    Math.max(0, (clientY - rect.top) * scaleY)
  );
}

canvas.addEventListener("pointermove", (event) => {
  updatePracticePointerFromEvent(event.clientX, event.clientY);
});

canvas.addEventListener("pointerdown", (event) => {
  updatePracticePointerFromEvent(event.clientX, event.clientY);
});

canvas.addEventListener("keydown", (event) => {
  if (state.mode !== "practice") return;
  const step = event.shiftKey ? 32 : 14;
  let handled = true;

  switch (event.key) {
    case "ArrowLeft":
      state.practiceFinger.x = Math.max(10, state.practiceFinger.x - step);
      break;
    case "ArrowRight":
      state.practiceFinger.x = Math.min(CANVAS_WIDTH - 10, state.practiceFinger.x + step);
      break;
    case "ArrowUp":
      state.practiceFinger.y = Math.max(10, state.practiceFinger.y - step);
      break;
    case "ArrowDown":
      state.practiceFinger.y = Math.min(CANVAS_HEIGHT - 10, state.practiceFinger.y + step);
      break;
    default:
      handled = false;
  }

  if (handled) {
    event.preventDefault();
  }
});

document.addEventListener("keydown", (event) => {
  if (shortcutsDialog.open) return;
  const tag = document.activeElement ? document.activeElement.tagName : "";
  if (tag === "SELECT" || tag === "INPUT" || tag === "TEXTAREA") return;

  if (event.key === "p" || event.key === "P") {
    if (!pauseBtn.disabled) {
      event.preventDefault();
      togglePause();
    }
  } else if (event.key === "r" || event.key === "R") {
    event.preventDefault();
    resetScore();
  }
});

startBtn.addEventListener("click", startCameraSession);
overlayCameraBtn.addEventListener("click", startCameraSession);
practiceBtn.addEventListener("click", startPracticeSession);
overlayPracticeBtn.addEventListener("click", startPracticeSession);
pauseBtn.addEventListener("click", togglePause);
resetBtn.addEventListener("click", resetScore);
stopBtn.addEventListener("click", stopSession);

modeSelect.addEventListener("change", () => {
  state.roundFormat = modeSelect.value;
  state.remainingMs = 60000;
  state.lastFrameTime = performance.now();
  updateReadout();
  setStatus(
    state.roundFormat === "timed"
      ? "Switched to 60-second timed round."
      : "Switched to free play (no time limit)."
  );
});

radiusSelect.addEventListener("change", () => {
  state.enemyRadius = Number(radiusSelect.value) || 25;
  if (state.mode !== "camera" && state.mode !== "practice") {
    drawCourtBackdrop();
    drawTargetRing();
  }
  setStatus(`Target ring radius set to ${state.enemyRadius} px.`);
});

function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  const isDark = theme === "dark";
  themeToggleBtn.setAttribute("aria-pressed", isDark ? "true" : "false");
  themeToggleBtn.textContent = isDark ? "Switch to Light Theme" : "Switch to Dark Theme";
  try {
    localStorage.setItem("hand-game-theme", theme);
  } catch {
    // Ignore storage restrictions in private browsing.
  }
}

themeToggleBtn.addEventListener("click", () => {
  const current = document.documentElement.getAttribute("data-theme") || "light";
  applyTheme(current === "dark" ? "light" : "dark");
});

let lastDialogTrigger = null;

shortcutsBtn.addEventListener("click", () => {
  lastDialogTrigger = document.activeElement;
  shortcutsDialog.showModal();
  closeDialogBtn.focus();
});

closeDialogBtn.addEventListener("click", () => {
  shortcutsDialog.close();
});

shortcutsDialog.addEventListener("close", () => {
  if (lastDialogTrigger && typeof lastDialogTrigger.focus === "function") {
    lastDialogTrigger.focus();
  }
});

// Initialize saved or system theme and draw initial idle court
try {
  const savedTheme = localStorage.getItem("hand-game-theme");
  if (savedTheme === "dark" || savedTheme === "light") {
    applyTheme(savedTheme);
  }
} catch {
  // Keep default light theme.
}

respawnTarget();
drawCourtBackdrop();
drawTargetRing();
updateReadout();
