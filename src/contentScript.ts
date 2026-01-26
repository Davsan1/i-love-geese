import "./contentScript.css";
import gooseWalkGif from "./assets/goose-walk-goose.gif";
import gooseFlyGif from "./assets/flying-goose.gif";

type Settings = {
  enabled: boolean;
  scale: number;
};

type GooseState = {
  isFlying: boolean;
  rafId: number | null;
  targetX: number;
  targetY: number;
  currentX: number;
  currentY: number;
};

const walkSrc = chrome.runtime.getURL(gooseWalkGif);
const flySrc = chrome.runtime.getURL(gooseFlyGif);
const walkWidth = 56;
const flyWidth = 110;
const flyDistance = 250;

const toBoolean = (value: unknown, fallback: boolean) =>
  typeof value === "boolean" ? value : fallback;
const toNumber = (value: unknown, fallback: number) =>
  typeof value === "number" && Number.isFinite(value) ? value : fallback;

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
  goose: HTMLImageElement,
  settings: Settings,
  state: GooseState
) => {
  chrome.storage.sync.get(
    { gooseEnabled: true, gooseScale: 1 },
    (items) => {
      settings.enabled = (items.gooseEnabled as boolean) ?? settings.enabled;
      settings.scale = (items.gooseScale as number) ?? settings.scale;
      applyVisibility(goose, settings, state);
      applySize(goose, settings, state);
    }
  );

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "sync") {
      return;
    }
    if (changes.gooseEnabled) {
      settings.enabled = toBoolean(changes.gooseEnabled.newValue, settings.enabled);
      applyVisibility(goose, settings, state);
    }
    if (changes.gooseScale) {
      settings.scale = toNumber(changes.gooseScale.newValue, settings.scale);
      applySize(goose, settings, state);
    }
  });
};

const attachMovement = (
  goose: HTMLImageElement,
  settings: Settings,
  state: GooseState
) => {
  const cursorOffsetX = 12;
  const cursorOffsetY = 12;
  const tick = () => {
    if (!settings.enabled) {
      state.rafId = null;
      return;
    }

    const dx = state.targetX - state.currentX;
    const dy = state.targetY - state.currentY;
    const distance = Math.hypot(dx, dy);
    const baseEase = Math.max(0.02, 0.1 - distance * 0.005);
    const ease = state.isFlying ? baseEase * 1.1 : baseEase;

    state.currentX += dx * ease;
    state.currentY += dy * ease;

    const facing = dx >= 0 ? 1 : -1;
    goose.style.transform = `translate(${state.currentX}px, ${state.currentY}px) scaleX(${facing})`;

    const shouldFly = distance > flyDistance;
    if (shouldFly !== state.isFlying) {
      state.isFlying = shouldFly;
      goose.src = state.isFlying ? flySrc : walkSrc;
      applySize(goose, settings, state);
    }

    if (Math.abs(dx) > 0.1 || Math.abs(dy) > 0.1) {
      state.rafId = requestAnimationFrame(tick);
    } else {
      state.rafId = null;
    }
  };

  const onMove = (event: MouseEvent) => {
    if (!settings.enabled) {
      return;
    }
    state.targetX = event.clientX + cursorOffsetX;
    state.targetY = event.clientY + cursorOffsetY;
    if (!state.rafId) {
      state.rafId = requestAnimationFrame(tick);
    }
  };

  window.addEventListener("mousemove", onMove, { passive: true });
};

(() => {
  const settings: Settings = { enabled: true, scale: 1 };
  const state: GooseState = {
    isFlying: false,
    rafId: null,
    targetX: 0,
    targetY: 0,
    currentX: 0,
    currentY: 0
  };
  const goose = createGoose();

  attachSettings(goose, settings, state);
  attachMovement(goose, settings, state);
})();
