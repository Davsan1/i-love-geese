import "./contentScript.css";
import gooseWalkGif from "./assets/goose-walk-goose.gif";
import gooseFlyGif from "./assets/flying-goose.gif";

type Settings = {
  enabled: boolean;
  scale: number;
  mode: "single" | "flock";
};

type GooseState = {
  isFlying: boolean;
  rafId: number | null;
  desiredX: number;
  desiredY: number;
  targetX: number;
  targetY: number;
  currentX: number;
  currentY: number;
  offsetX: number;
  offsetY: number;
  followStrength: number;
  maxSpeed: number;
  jitterRadius: number;
  targetLag: number;
};

const walkSrc = chrome.runtime.getURL(gooseWalkGif);
const flySrc = chrome.runtime.getURL(gooseFlyGif);
const walkWidth = 56;
const flyWidth = 110;
const flyDistance = 250;
const flockSize = 30;

const toBoolean = (value: unknown, fallback: boolean) =>
  typeof value === "boolean" ? value : fallback;

const toNumber = (value: unknown, fallback: number) =>
  typeof value === "number" ? value : fallback;

const createGoose = () => {
  const goose = document.createElement("img");
  goose.className = "goose-chaser";
  goose.src = walkSrc;
  goose.style.width = `${walkWidth}px`;
  goose.alt = "Goose";
  goose.draggable = false;
  document.documentElement.appendChild(goose);
  return goose;
};

const randomRange = (min: number, max: number) =>
  Math.random() * (max - min) + min;

const createGooseState = (offsetX: number, offsetY: number): GooseState => {
  const startX = Math.max(0, window.innerWidth * 0.5 + offsetX);
  const startY = Math.max(0, window.innerHeight * 0.5 + offsetY);
  return {
    isFlying: false,
    rafId: null,
    desiredX: startX,
    desiredY: startY,
    targetX: startX,
    targetY: startY,
    currentX: startX,
    currentY: startY,
    offsetX,
    offsetY,
    followStrength: randomRange(0.02, 0.055),
    maxSpeed: randomRange(4, 9),
    jitterRadius: randomRange(0.05, 0.35),
    targetLag: randomRange(0.015, 0.05)
  };
};

const applyVisibility = (
  goose: HTMLImageElement,
  settings: Settings,
  state: GooseState
) => {
  goose.style.display = settings.enabled ? "block" : "none";
  if (!settings.enabled && state.rafId) {
    cancelAnimationFrame(state.rafId);
    state.rafId = null;
  }
};

const applySize = (goose: HTMLImageElement, settings: Settings, state: GooseState) => {
  const baseWidth = state.isFlying ? flyWidth : walkWidth;
  goose.style.width = `${baseWidth * settings.scale}px`;
};

const attachSettings = (
  geese: Array<{ goose: HTMLImageElement; state: GooseState }>,
  settings: Settings,
  rebuildGeese: () => void
) => {
  chrome.storage.sync.get(
    { gooseEnabled: true, gooseScale: 1, gooseMode: "single" },
    (items) => {
      settings.enabled = (items.gooseEnabled as boolean) ?? settings.enabled;
      settings.scale = (items.gooseScale as number) ?? settings.scale;
      settings.mode = (items.gooseMode as Settings["mode"]) ?? settings.mode;
      rebuildGeese();
    }
  );

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "sync") {
      return;
    }
    if (changes.gooseEnabled) {
      settings.enabled = toBoolean(changes.gooseEnabled.newValue, settings.enabled);
      geese.forEach(({ goose, state }) => applyVisibility(goose, settings, state));
    }
    if (changes.gooseScale) {
      settings.scale = toNumber(changes.gooseScale.newValue, settings.scale);
      geese.forEach(({ goose, state }) => applySize(goose, settings, state));
    }
    if (changes.gooseMode) {
      settings.mode = (changes.gooseMode.newValue as Settings["mode"]) ?? settings.mode;
      rebuildGeese();
    }
  });
};

const attachMovement = (
  geese: Array<{ goose: HTMLImageElement; state: GooseState }>,
  settings: Settings
) => {
  const cursorOffsetX = 12;
  const cursorOffsetY = 12;
  const tick = (entry: { goose: HTMLImageElement; state: GooseState }) => {
    const { goose, state } = entry;
    if (!settings.enabled) {
      state.rafId = null;
      return;
    }

    if (settings.mode === "flock") {
      state.targetX += (state.desiredX - state.targetX) * state.targetLag;
      state.targetY += (state.desiredY - state.targetY) * state.targetLag;
    }

    const dx = state.targetX - state.currentX;
    const dy = state.targetY - state.currentY;
    const distance = Math.hypot(dx, dy);

    if (settings.mode === "single") {
      const baseEase = Math.max(0.02, 0.1 - distance * 0.005);
      const ease = state.isFlying ? baseEase * 1.1 : baseEase;
      state.currentX += dx * ease;
      state.currentY += dy * ease;
    } else {
      const easeBase = state.isFlying ? state.followStrength * 1.05 : state.followStrength;
      const ease = Math.max(0.008, Math.min(0.08, easeBase + distance * 0.00035));
      const stepX = dx * ease;
      const stepY = dy * ease;
      const stepDistance = Math.hypot(stepX, stepY);
      const maxStep = state.isFlying ? state.maxSpeed * 1.35 : state.maxSpeed;
      const speedScale = stepDistance > maxStep ? maxStep / stepDistance : 1;

      state.currentX += stepX * speedScale;
      state.currentY += stepY * speedScale;

      state.currentX += randomRange(-state.jitterRadius, state.jitterRadius);
      state.currentY += randomRange(-state.jitterRadius, state.jitterRadius);
    }

    const facing = dx >= 0 ? 1 : -1;
    goose.style.transform = `translate(${state.currentX}px, ${state.currentY}px) scaleX(${facing})`;

    const shouldFly = distance > flyDistance;
    if (shouldFly !== state.isFlying) {
      state.isFlying = shouldFly;
      goose.src = state.isFlying ? flySrc : walkSrc;
      applySize(goose, settings, state);
    }

    if (Math.abs(dx) > 0.1 || Math.abs(dy) > 0.1) {
      state.rafId = requestAnimationFrame(() => tick(entry));
    } else {
      state.rafId = null;
    }
  };

  const onMove = (event: MouseEvent) => {
    if (!settings.enabled) {
      return;
    }
    const baseX = event.clientX + cursorOffsetX;
    const baseY = event.clientY + cursorOffsetY;
    geese.forEach((entry) => {
      const nextX = baseX + entry.state.offsetX;
      const nextY = baseY + entry.state.offsetY;
      if (settings.mode === "single") {
        entry.state.targetX = nextX;
        entry.state.targetY = nextY;
      } else {
        entry.state.desiredX = nextX;
        entry.state.desiredY = nextY;
      }
      if (!entry.state.rafId) {
        entry.state.rafId = requestAnimationFrame(() => tick(entry));
      }
    });
  };

  window.addEventListener("mousemove", onMove, { passive: true });
};

(() => {
  const settings: Settings = { enabled: true, scale: 1, mode: "single" };
  const geese: Array<{ goose: HTMLImageElement; state: GooseState }> = [];

  const rebuildGeese = () => {
    const count = settings.mode === "flock" ? flockSize : 1;

    while (geese.length > count) {
      const entry = geese.pop();
      if (!entry) {
        continue;
      }
      if (entry.state.rafId) {
        cancelAnimationFrame(entry.state.rafId);
      }
      entry.goose.remove();
    }

    while (geese.length < count) {
      const isFlock = settings.mode === "flock";
      const offsetX = isFlock ? randomRange(-60, 60) : 0;
      const offsetY = isFlock ? randomRange(-40, 40) : 0;
      const state = createGooseState(offsetX, offsetY);
      const goose = createGoose();
      geese.push({ goose, state });
    }

    geese.forEach(({ goose, state }) => {
      applyVisibility(goose, settings, state);
      applySize(goose, settings, state);
    });
  };

  rebuildGeese();
  attachSettings(geese, settings, rebuildGeese);
  attachMovement(geese, settings);
})();
