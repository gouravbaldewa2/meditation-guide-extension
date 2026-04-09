const FLOW_SETTINGS_KEY = "mm_flow_settings";
const BLOCKER_COOLDOWNS_KEY = "mm_blocker_cooldowns";
const BLOCKER_TIMING_STATE_KEY = "mm_blocker_timing_state";

const BLOCKER_COOLDOWN_MS = 2 * 60 * 1000;
const BLOCKER_COOLDOWN_TTL_MS = 24 * 60 * 60 * 1000;
const BLOCKER_RANDOM_WINDOW_MIN_FACTOR = 0.7;
const BLOCKER_RANDOM_WINDOW_MAX_FACTOR = 1.3;

const DEFAULT_FLOW_SETTINGS = {
  enabled: false,
  gentleBlockerEnabled: false,
  nudgeMinutes: 20,
  distractionDomains: [
    "youtube.com",
    "instagram.com",
    "x.com",
    "facebook.com",
    "reddit.com",
    "tiktok.com"
  ]
};

const NUDGE_ALARM_NAME = "mindful_minutes_nudge";

function getLocalStorage(keys) {
  return new Promise((resolve) => chrome.storage.local.get(keys, resolve));
}

function setLocalStorage(data) {
  return new Promise((resolve) => chrome.storage.local.set(data, resolve));
}

function getSessionStorage(keys) {
  return new Promise((resolve) => chrome.storage.session.get(keys, resolve));
}

function setSessionStorage(data) {
  return new Promise((resolve) => chrome.storage.session.set(data, resolve));
}

async function getFlowSettings() {
  const stored = await getLocalStorage([FLOW_SETTINGS_KEY]);
  return {
    ...DEFAULT_FLOW_SETTINGS,
    ...(stored[FLOW_SETTINGS_KEY] || {})
  };
}

async function ensureFlowSettings() {
  const merged = await getFlowSettings();
  await setLocalStorage({ [FLOW_SETTINGS_KEY]: merged });
  return merged;
}

function getClampedNudgeMinutes(rawMinutes) {
  return Math.max(5, Math.min(Number(rawMinutes) || 20, 120));
}

function getRandomIntInclusive(min, max) {
  const roundedMin = Math.ceil(min);
  const roundedMax = Math.floor(max);
  return Math.floor(Math.random() * (roundedMax - roundedMin + 1)) + roundedMin;
}

function getRandomizedBlockerDelayMs(settings) {
  const baseDelayMs = getClampedNudgeMinutes(settings.nudgeMinutes) * 60 * 1000;
  const minDelayMs = Math.round(baseDelayMs * BLOCKER_RANDOM_WINDOW_MIN_FACTOR);
  const maxDelayMs = Math.round(baseDelayMs * BLOCKER_RANDOM_WINDOW_MAX_FACTOR);
  return getRandomIntInclusive(minDelayMs, maxDelayMs);
}

async function configureNudgeAlarm() {
  const settings = await ensureFlowSettings();
  await chrome.alarms.clear(NUDGE_ALARM_NAME);

  if (!settings.enabled) {
    await setSessionStorage({ [BLOCKER_TIMING_STATE_KEY]: { nextEligibleAt: 0 } });
    return;
  }
  const periodInMinutes = getClampedNudgeMinutes(settings.nudgeMinutes);
  chrome.alarms.create(NUDGE_ALARM_NAME, { periodInMinutes });
}

function isInjectableUrl(url) {
  return typeof url === "string" && /^https?:\/\//.test(url);
}

function getNormalizedHostname(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, "").toLowerCase();
  } catch (_) {
    return "";
  }
}

function matchesDistractionDomain(url, settings) {
  const hostname = getNormalizedHostname(url);
  if (!hostname) return false;

  return settings.distractionDomains.some((domain) => {
    const normalizedDomain = String(domain || "").trim().toLowerCase();
    if (!normalizedDomain) return false;
    return hostname === normalizedDomain || hostname.endsWith(`.${normalizedDomain}`);
  });
}

async function canShowGentleBlocker(url, settings) {
  const hostname = getNormalizedHostname(url);
  if (!hostname) {
    return false;
  }

  const now = Date.now();
  const stored = await getSessionStorage([BLOCKER_COOLDOWNS_KEY, BLOCKER_TIMING_STATE_KEY]);
  const cooldowns = stored[BLOCKER_COOLDOWNS_KEY] || {};
  const timingState = stored[BLOCKER_TIMING_STATE_KEY] || {};
  let nextEligibleAt = Number(timingState.nextEligibleAt) || 0;

  Object.keys(cooldowns).forEach((key) => {
    if (now - cooldowns[key] > BLOCKER_COOLDOWN_TTL_MS) {
      delete cooldowns[key];
    }
  });

  if (nextEligibleAt <= 0) {
    nextEligibleAt = now + getRandomizedBlockerDelayMs(settings);
    await setSessionStorage({
      [BLOCKER_COOLDOWNS_KEY]: cooldowns,
      [BLOCKER_TIMING_STATE_KEY]: { nextEligibleAt }
    });
    return false;
  }

  if (now < nextEligibleAt) {
    await setSessionStorage({ [BLOCKER_COOLDOWNS_KEY]: cooldowns });
    return false;
  }

  const lastShown = cooldowns[hostname] || 0;
  if (now - lastShown < BLOCKER_COOLDOWN_MS) {
    await setSessionStorage({ [BLOCKER_COOLDOWNS_KEY]: cooldowns });
    return false;
  }

  cooldowns[hostname] = now;
  nextEligibleAt = now + getRandomizedBlockerDelayMs(settings);
  await setSessionStorage({
    [BLOCKER_COOLDOWNS_KEY]: cooldowns,
    [BLOCKER_TIMING_STATE_KEY]: { nextEligibleAt }
  });
  return true;
}

async function injectMindfulNudge(tabId) {
  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      func: () => {
        const nudgeId = "mindful-minutes-nudge";
        const existing = document.getElementById(nudgeId);
        if (existing) {
          existing.remove();
        }

        const nudge = document.createElement("div");
        nudge.id = nudgeId;
        nudge.style.position = "fixed";
        nudge.style.right = "20px";
        nudge.style.bottom = "20px";
        nudge.style.zIndex = "2147483647";
        nudge.style.maxWidth = "320px";
        nudge.style.padding = "12px 14px";
        nudge.style.borderRadius = "14px";
        nudge.style.background = "linear-gradient(135deg, rgba(44,78,158,0.96), rgba(61,129,193,0.95))";
        nudge.style.color = "#f5f9ff";
        nudge.style.fontFamily = "system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif";
        nudge.style.boxShadow = "0 14px 32px rgba(18, 36, 77, 0.35)";
        nudge.style.backdropFilter = "blur(3px)";
        nudge.style.border = "1px solid rgba(165, 203, 255, 0.38)";

        const title = document.createElement("div");
        title.textContent = "🧘 Mindful check-in";
        title.style.fontWeight = "700";
        title.style.fontSize = "13px";
        title.style.marginBottom = "4px";

        const text = document.createElement("div");
        text.textContent = "Pause for one breath: inhale for 4, exhale for 6.";
        text.style.fontSize = "12px";
        text.style.lineHeight = "1.35";
        text.style.opacity = "0.95";

        const dismiss = document.createElement("button");
        dismiss.textContent = "Dismiss";
        dismiss.style.marginTop = "8px";
        dismiss.style.border = "0";
        dismiss.style.borderRadius = "10px";
        dismiss.style.padding = "6px 10px";
        dismiss.style.fontSize = "11px";
        dismiss.style.cursor = "pointer";
        dismiss.style.color = "#1b345f";
        dismiss.style.background = "rgba(239, 247, 255, 0.92)";
        dismiss.addEventListener("click", () => nudge.remove());

        nudge.appendChild(title);
        nudge.appendChild(text);
        nudge.appendChild(dismiss);
        document.documentElement.appendChild(nudge);

        setTimeout(() => nudge.remove(), 14000);
      }
    });
  } catch (_) {}
}

async function injectGentleBlocker(tabId) {
  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      func: () => {
        const overlayId = "mindful-minutes-gentle-blocker";
        const existing = document.getElementById(overlayId);
        if (existing) {
          existing.remove();
        }

        const overlay = document.createElement("div");
        overlay.id = overlayId;
        overlay.style.position = "fixed";
        overlay.style.inset = "0";
        overlay.style.zIndex = "2147483647";
        overlay.style.display = "grid";
        overlay.style.placeItems = "center";
        overlay.style.background = "rgba(7, 16, 30, 0.58)";
        overlay.style.backdropFilter = "blur(2px)";

        const card = document.createElement("div");
        card.style.width = "min(420px, 88vw)";
        card.style.padding = "20px";
        card.style.borderRadius = "16px";
        card.style.background = "linear-gradient(145deg, rgba(20,45,87,0.98), rgba(35,76,128,0.97))";
        card.style.color = "#f0f6ff";
        card.style.boxShadow = "0 14px 38px rgba(6, 14, 30, 0.45)";
        card.style.border = "1px solid rgba(130, 177, 250, 0.35)";
        card.style.fontFamily = "system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif";

        const heading = document.createElement("h2");
        heading.textContent = "Take 3 mindful breaths";
        heading.style.margin = "0";
        heading.style.fontSize = "20px";
        heading.style.lineHeight = "1.2";

        const sub = document.createElement("p");
        sub.textContent = "Quick pause before continuing. Inhale 4 seconds, exhale 6 seconds.";
        sub.style.margin = "8px 0 0";
        sub.style.fontSize = "14px";
        sub.style.opacity = "0.95";
        sub.style.lineHeight = "1.4";

        const breathingVisual = document.createElement("div");
        breathingVisual.style.marginTop = "12px";
        breathingVisual.style.marginBottom = "2px";
        breathingVisual.style.display = "grid";
        breathingVisual.style.placeItems = "center";
        breathingVisual.style.gap = "8px";

        const breathingRing = document.createElement("div");
        breathingRing.style.width = "74px";
        breathingRing.style.height = "74px";
        breathingRing.style.borderRadius = "50%";
        breathingRing.style.border = "2px solid rgba(186, 219, 255, 0.55)";
        breathingRing.style.display = "grid";
        breathingRing.style.placeItems = "center";
        breathingRing.style.transition = "transform 1s linear, opacity 0.35s ease";
        breathingRing.style.opacity = "0.24";
        breathingRing.style.transform = "scale(0.98)";

        const breathingOrb = document.createElement("div");
        breathingOrb.style.width = "42px";
        breathingOrb.style.height = "42px";
        breathingOrb.style.borderRadius = "50%";
        breathingOrb.style.background = "radial-gradient(circle at 30% 30%, #d4ecff, #8fc2ff)";
        breathingOrb.style.boxShadow = "0 8px 18px rgba(137, 191, 255, 0.42)";
        breathingOrb.style.transition = "transform 1s linear, box-shadow 0.35s ease";
        breathingOrb.style.transform = "scale(1)";

        const breathingHint = document.createElement("div");
        breathingHint.textContent = "Follow the orb with your breath";
        breathingHint.style.fontSize = "12px";
        breathingHint.style.opacity = "0.88";
        breathingHint.style.letterSpacing = "0.15px";

        breathingRing.appendChild(breathingOrb);
        breathingVisual.appendChild(breathingRing);
        breathingVisual.appendChild(breathingHint);

        const countdown = document.createElement("div");
        countdown.textContent = "Ready";
        countdown.style.marginTop = "12px";
        countdown.style.fontWeight = "700";
        countdown.style.fontSize = "18px";
        countdown.style.letterSpacing = "0.3px";

        const actions = document.createElement("div");
        actions.style.display = "flex";
        actions.style.gap = "10px";
        actions.style.marginTop = "14px";

        const breatheButton = document.createElement("button");
        breatheButton.textContent = "Begin 3 breaths";
        breatheButton.style.flex = "1";
        breatheButton.style.padding = "10px 12px";
        breatheButton.style.border = "0";
        breatheButton.style.borderRadius = "10px";
        breatheButton.style.cursor = "pointer";
        breatheButton.style.fontWeight = "700";
        breatheButton.style.color = "#143663";
        breatheButton.style.background = "rgba(221, 241, 255, 0.95)";

        const continueButton = document.createElement("button");
        continueButton.textContent = "Continue mindfully";
        continueButton.style.flex = "1";
        continueButton.style.padding = "10px 12px";
        continueButton.style.border = "1px solid rgba(175, 211, 255, 0.6)";
        continueButton.style.borderRadius = "10px";
        continueButton.style.cursor = "pointer";
        continueButton.style.fontWeight = "600";
        continueButton.style.color = "#e9f3ff";
        continueButton.style.background = "rgba(71, 113, 168, 0.4)";

        const phaseTimings = {
          inhale: {
            label: "Inhale",
            seconds: 4,
            orbScale: "scale(1.28)",
            orbShadow: "0 12px 24px rgba(137, 191, 255, 0.55)",
            ringScale: "scale(1.18)",
            ringOpacity: "0.52",
            hint: "Inhale as the orb expands"
          },
          exhale: {
            label: "Exhale",
            seconds: 6,
            orbScale: "scale(0.92)",
            orbShadow: "0 6px 14px rgba(137, 191, 255, 0.32)",
            ringScale: "scale(0.98)",
            ringOpacity: "0.24",
            hint: "Exhale as the orb softens"
          }
        };

        let phaseTickInterval = null;
        let phaseEndTimeout = null;
        let overlayClosed = false;

        const clearPhaseTimers = () => {
          if (phaseTickInterval) {
            clearInterval(phaseTickInterval);
            phaseTickInterval = null;
          }
          if (phaseEndTimeout) {
            clearTimeout(phaseEndTimeout);
            phaseEndTimeout = null;
          }
        };

        const removeOverlay = () => {
          if (overlayClosed) return;
          overlayClosed = true;
          clearPhaseTimers();
          overlay.remove();
        };

        const applyPhaseVisual = (phaseKey) => {
          const phase = phaseTimings[phaseKey];
          breathingOrb.style.transition = `transform ${phase.seconds}s linear, box-shadow 0.35s ease`;
          breathingRing.style.transition = `transform ${phase.seconds}s linear, opacity 0.35s ease`;
          breathingOrb.style.transform = phase.orbScale;
          breathingOrb.style.boxShadow = phase.orbShadow;
          breathingRing.style.transform = phase.ringScale;
          breathingRing.style.opacity = phase.ringOpacity;
          breathingHint.textContent = phase.hint;
        };

        const startPhase = (phaseKey, onPhaseDone) => {
          const phase = phaseTimings[phaseKey];
          let secondsLeft = phase.seconds;

          countdown.textContent = `${phase.label} • ${secondsLeft}s`;
          applyPhaseVisual(phaseKey);
          clearPhaseTimers();

          phaseTickInterval = setInterval(() => {
            secondsLeft -= 1;
            if (secondsLeft > 0) {
              countdown.textContent = `${phase.label} • ${secondsLeft}s`;
            }
          }, 1000);

          phaseEndTimeout = setTimeout(() => {
            clearPhaseTimers();
            if (!overlayClosed) {
              onPhaseDone();
            }
          }, phase.seconds * 1000);
        };

        continueButton.addEventListener("click", removeOverlay);

        breatheButton.addEventListener("click", () => {
          if (overlayClosed || breatheButton.disabled) {
            return;
          }

          breatheButton.disabled = true;
          continueButton.textContent = "Skip for now";
          let completedBreaths = 0;

          const runBreathCycle = () => {
            if (completedBreaths >= 3) {
              countdown.textContent = "Well done. Continue mindfully 🌿";
              breathingHint.textContent = "Nice reset. Carry this calm forward.";
              setTimeout(removeOverlay, 1000);
              return;
            }

            startPhase("inhale", () => {
              startPhase("exhale", () => {
                completedBreaths += 1;
                runBreathCycle();
              });
            });
          };

          runBreathCycle();
        });

        actions.appendChild(breatheButton);
        actions.appendChild(continueButton);
        card.appendChild(heading);
        card.appendChild(sub);
        card.appendChild(breathingVisual);
        card.appendChild(countdown);
        card.appendChild(actions);
        overlay.appendChild(card);
        document.documentElement.appendChild(overlay);
      }
    });
  } catch (_) {}
}

chrome.runtime.onInstalled.addListener(() => {
  configureNudgeAlarm();
});

chrome.runtime.onStartup.addListener(() => {
  configureNudgeAlarm();
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "mm_flow_settings_updated") {
    configureNudgeAlarm()
      .then(() => sendResponse({ ok: true }))
      .catch(() => sendResponse({ ok: false }));
    return true;
  }
  return false;
});

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name !== NUDGE_ALARM_NAME) {
    return;
  }

  const settings = await getFlowSettings();
  if (!settings.enabled) {
    return;
  }

  const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!activeTab?.id || !isInjectableUrl(activeTab.url)) {
    return;
  }

  injectMindfulNudge(activeTab.id);
});

chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  if (changeInfo.status !== "complete" || !isInjectableUrl(tab.url)) {
    return;
  }

  const settings = await getFlowSettings();
  if (!settings.enabled || !settings.gentleBlockerEnabled) {
    return;
  }

  if (!matchesDistractionDomain(tab.url, settings)) {
    return;
  }

  const shouldShow = await canShowGentleBlocker(tab.url, settings);
  if (!shouldShow) {
    return;
  }

  injectGentleBlocker(tabId);
});
