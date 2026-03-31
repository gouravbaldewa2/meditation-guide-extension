const SESSION_STORAGE_KEY = "mm_sessions";
const FLOW_SETTINGS_KEY = "mm_flow_settings";
const MAX_SAVED_SESSIONS = 500;

const DEFAULT_FLOW_SETTINGS = {
  enabled: false,
  gentleBlockerEnabled: false,
  nudgeMinutes: 20,
  distractionDomains: [
    "youtube.com",
    "instagram.com",
    "x.com",
    "facebook.com",
    "reddit.com"
  ]
};

const guideData = {
  breath: {
    durationMinutes: 5,
    phase: "Breathe in... Breathe out...",
    steps: [
      "Sit comfortably with your back upright and shoulders soft.",
      "Close your eyes or lower your gaze.",
      "Inhale slowly through your nose for a count of 4.",
      "Exhale gently through your mouth or nose for a count of 6.",
      "When thoughts appear, notice them kindly and return to the breath."
    ]
  },
  bodyScan: {
    durationMinutes: 8,
    phase: "Scan slowly from head to toe",
    steps: [
      "Lie down or sit in a stable, relaxed posture.",
      "Take 3 slow breaths to settle your attention.",
      "Move awareness from head to toes, noticing sensations in each area.",
      "If you find tension, breathe into that area and soften on the exhale.",
      "Finish with one whole-body breath and a moment of gratitude."
    ]
  },
  lovingKindness: {
    durationMinutes: 6,
    phase: "Offer warm wishes to yourself and others",
    steps: [
      "Place a hand over your heart and breathe naturally.",
      "Silently repeat: 'May I be safe. May I be calm. May I be healthy.'",
      "Bring to mind someone you care about and repeat the same wishes.",
      "Extend the wishes to neutral people, then all beings.",
      "Rest in the feeling of warmth and connection for a final minute."
    ]
  },
  noting: {
    durationMinutes: 5,
    phase: "Notice, label gently, return to breath",
    steps: [
      "Sit quietly and observe your present-moment experience.",
      "When a thought arises, label it softly: 'planning', 'remembering', or 'worrying'.",
      "When sensations arise, label them briefly: 'tightness', 'warmth', 'itching'.",
      "Avoid judgment—just notice, label, and let go.",
      "Return to your breath between labels to stay grounded."
    ]
  }
};

const techniqueLabels = {
  breath: "Mindful Breathing",
  bodyScan: "Body Scan",
  lovingKindness: "Loving-Kindness",
  noting: "Noting Thoughts"
};

const coachRecommendations = {
  stressed: {
    technique: "breath",
    ambience: "rain",
    theme: "night",
    durationMinutes: 5,
    message: "Slower exhale helps calm your nervous system."
  },
  scattered: {
    technique: "noting",
    ambience: "forest",
    theme: "forest",
    durationMinutes: 6,
    message: "Noting helps gather attention and reduce mental noise."
  },
  tired: {
    technique: "bodyScan",
    ambience: "ocean",
    theme: "beach",
    durationMinutes: 8,
    message: "Body scan restores awareness without over-stimulating."
  },
  calm: {
    technique: "lovingKindness",
    ambience: "forest",
    theme: "night",
    durationMinutes: 6,
    message: "Use stable energy to deepen compassion and emotional steadiness."
  }
};

const tips = [
  "Progress in meditation comes from consistency, not perfection—2 minutes daily is a great start.",
  "Treat distractions as part of practice: each return to focus is a mental 'rep'.",
  "Use a gentle posture: alert enough to stay awake, relaxed enough to stay calm.",
  "Anchor your day with one short session after waking or before sleep.",
  "If stress feels high, lengthen the exhale; it helps signal safety to your nervous system.",
  "A kind inner tone deepens mindfulness faster than self-criticism."
];

const techniqueSelect = document.getElementById("technique");
const checkInMoodSelect = document.getElementById("checkInMood");
const recommendSessionButton = document.getElementById("recommendSession");
const recommendationText = document.getElementById("recommendationText");
const ambientModeSelect = document.getElementById("ambientMode");
const sceneThemeSelect = document.getElementById("sceneTheme");
const ambientToggleButton = document.getElementById("ambientToggle");
const ambientVolumeInput = document.getElementById("ambientVolume");
const flowModeEnabledInput = document.getElementById("flowModeEnabled");
const gentleBlockerEnabledInput = document.getElementById("gentleBlockerEnabled");
const nudgeFrequencySelect = document.getElementById("nudgeFrequency");
const distractionDomainsInput = document.getElementById("distractionDomains");
const flowStatusText = document.getElementById("flowStatusText");
const insightBestTime = document.getElementById("insightBestTime");
const insightStressTrend = document.getElementById("insightStressTrend");
const insightRecovery = document.getElementById("insightRecovery");
const insightAction = document.getElementById("insightAction");
const stepsList = document.getElementById("steps");
const tipElement = document.getElementById("tip");
const newTipButton = document.getElementById("newTip");
const timerContainer = document.getElementById("timerContainer");
const pulseRing = document.getElementById("pulseRing");
const breathingCircle = document.getElementById("breathingCircle");
const timerMinutes = document.getElementById("timerMinutes");
const timerSeconds = document.getElementById("timerSeconds");
const timerLabel = document.getElementById("timerLabel");
const startBtn = document.getElementById("startBtn");
const pauseBtn = document.getElementById("pauseBtn");
const resumeBtn = document.getElementById("resumeBtn");
const stopBtn = document.getElementById("stopBtn");
const appContainer = document.querySelector(".container");

let remainingSeconds = 0;
let timerId = null;
let currentTechniqueKey = techniqueSelect.value;
let isPaused = false;
let lastBreathPhase = null;
let recommendedDurationMinutes = null;
let activeSessionStartTime = null;
let activeSessionPlannedSeconds = 0;
let activeSessionMood = "calm";

let ambientContext = null;
let ambientMasterGain = null;
let ambientIsPlaying = false;
let ambientCleanups = [];

const SESSION_PHASES = [
  { key: "inhale", seconds: 4, label: "Breathe in" },
  { key: "exhale", seconds: 6, label: "Breathe out" }
];

let sessionPhaseIndex = 0;
let sessionPhaseSecondsRemaining = SESSION_PHASES[0].seconds;

function storageGet(keys) {
  return new Promise((resolve) => chrome.storage.local.get(keys, resolve));
}

function storageSet(data) {
  return new Promise((resolve) => chrome.storage.local.set(data, resolve));
}

function renderSteps(techniqueKey) {
  const selected = guideData[techniqueKey];
  stepsList.innerHTML = "";
  selected.steps.forEach((step) => {
    const li = document.createElement("li");
    li.textContent = step;
    stepsList.appendChild(li);
  });
}

function formatTime(totalSeconds) {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  timerMinutes.textContent = String(mins);
  timerSeconds.textContent = String(secs).padStart(2, "0");
}

function setRandomTip() {
  const randomIndex = Math.floor(Math.random() * tips.length);
  tipElement.textContent = tips[randomIndex];
}

function applyTheme(themeKey) {
  document.body.classList.remove("theme-night", "theme-forest", "theme-beach");
  document.body.classList.add(`theme-${themeKey}`);
}

function clearPulseState() {
  lastBreathPhase = null;
  pulseRing.classList.remove("pulsing");
  breathingCircle.classList.remove("inhale", "exhale");
  timerContainer.classList.remove("phase-inhale", "phase-exhale");
}

function triggerHapticLikePulse() {
  appContainer.classList.remove("haptic-pulse");
  void appContainer.offsetWidth;
  appContainer.classList.add("haptic-pulse");

  if ("vibrate" in navigator) {
    navigator.vibrate(14);
  }
}

function applyBreathPhase(phase) {
  if (!phase || phase === lastBreathPhase) {
    return;
  }

  lastBreathPhase = phase;
  const isInhale = phase === "inhale";

  pulseRing.classList.add("pulsing");
  breathingCircle.classList.toggle("inhale", isInhale);
  breathingCircle.classList.toggle("exhale", !isInhale);
  timerContainer.classList.toggle("phase-inhale", isInhale);
  timerContainer.classList.toggle("phase-exhale", !isInhale);
  triggerHapticLikePulse();
}

function resetSessionPhases() {
  sessionPhaseIndex = 0;
  sessionPhaseSecondsRemaining = SESSION_PHASES[0].seconds;
}

function getCurrentSessionPhase() {
  return SESSION_PHASES[sessionPhaseIndex];
}

function setSessionBreathLabel() {
  const phase = getCurrentSessionPhase();
  timerLabel.textContent = `${phase.label} • ${sessionPhaseSecondsRemaining}s`;
}

function getCurrentDurationMinutes() {
  return recommendedDurationMinutes || guideData[currentTechniqueKey].durationMinutes;
}

function showDefaultTimerState(techniqueKey) {
  remainingSeconds = getCurrentDurationMinutes() * 60;
  resetSessionPhases();
  formatTime(remainingSeconds);
  timerLabel.textContent = guideData[techniqueKey].phase;
  timerContainer.style.display = "block";
  clearPulseState();
}

function playGentleChime() {
  const audioContext = new (window.AudioContext || window.webkitAudioContext)();
  const oscillator = audioContext.createOscillator();
  const gain = audioContext.createGain();

  oscillator.type = "sine";
  oscillator.frequency.setValueAtTime(660, audioContext.currentTime);
  oscillator.frequency.exponentialRampToValueAtTime(440, audioContext.currentTime + 1);

  gain.gain.setValueAtTime(0.0001, audioContext.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.08, audioContext.currentTime + 0.05);
  gain.gain.exponentialRampToValueAtTime(0.0001, audioContext.currentTime + 1);

  oscillator.connect(gain);
  gain.connect(audioContext.destination);
  oscillator.start();
  oscillator.stop(audioContext.currentTime + 1);
}

function createNoiseBuffer(context, color = "white") {
  const bufferSize = context.sampleRate * 2;
  const buffer = context.createBuffer(1, bufferSize, context.sampleRate);
  const output = buffer.getChannelData(0);
  let lastOut = 0;

  for (let i = 0; i < bufferSize; i += 1) {
    const white = Math.random() * 2 - 1;
    if (color === "brown") {
      const brown = (lastOut + 0.02 * white) / 1.02;
      lastOut = brown;
      output[i] = brown * 3.5;
    } else {
      output[i] = white;
    }
  }

  return buffer;
}

function registerAmbientCleanup(cleanupFn) {
  ambientCleanups.push(cleanupFn);
}

function clearAmbientLayers() {
  ambientCleanups.forEach((cleanupFn) => cleanupFn());
  ambientCleanups = [];
}

function ensureAmbientContext() {
  if (!ambientContext) {
    ambientContext = new (window.AudioContext || window.webkitAudioContext)();
    ambientMasterGain = ambientContext.createGain();
    ambientMasterGain.connect(ambientContext.destination);
  }
}

function setAmbientVolume() {
  if (!ambientContext || !ambientMasterGain) {
    return;
  }
  const volume = Number(ambientVolumeInput.value) / 100;
  const targetGain = volume * 0.42;
  ambientMasterGain.gain.setTargetAtTime(targetGain, ambientContext.currentTime, 0.08);
}

function createRainLayer() {
  const noiseSource = ambientContext.createBufferSource();
  noiseSource.buffer = createNoiseBuffer(ambientContext, "white");
  noiseSource.loop = true;

  const highPass = ambientContext.createBiquadFilter();
  highPass.type = "highpass";
  highPass.frequency.value = 650;

  const lowPass = ambientContext.createBiquadFilter();
  lowPass.type = "lowpass";
  lowPass.frequency.value = 5200;

  const rainGain = ambientContext.createGain();
  rainGain.gain.value = 0.2;

  noiseSource.connect(highPass);
  highPass.connect(lowPass);
  lowPass.connect(rainGain);
  rainGain.connect(ambientMasterGain);
  noiseSource.start();

  const dropInterval = setInterval(() => {
    if (!ambientIsPlaying) return;

    const now = ambientContext.currentTime;
    const dropOsc = ambientContext.createOscillator();
    const dropGain = ambientContext.createGain();
    dropOsc.type = "triangle";
    dropOsc.frequency.value = 900 + Math.random() * 1000;

    dropGain.gain.setValueAtTime(0.0001, now);
    dropGain.gain.exponentialRampToValueAtTime(0.013, now + 0.01);
    dropGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);

    dropOsc.connect(dropGain);
    dropGain.connect(ambientMasterGain);
    dropOsc.start(now);
    dropOsc.stop(now + 0.14);
  }, 260);

  registerAmbientCleanup(() => {
    clearInterval(dropInterval);
    try {
      noiseSource.stop();
    } catch (_) {}
    noiseSource.disconnect();
    highPass.disconnect();
    lowPass.disconnect();
    rainGain.disconnect();
  });
}

function createOceanLayer() {
  const oceanNoise = ambientContext.createBufferSource();
  oceanNoise.buffer = createNoiseBuffer(ambientContext, "brown");
  oceanNoise.loop = true;

  const lowPass = ambientContext.createBiquadFilter();
  lowPass.type = "lowpass";
  lowPass.frequency.value = 1100;

  const highPass = ambientContext.createBiquadFilter();
  highPass.type = "highpass";
  highPass.frequency.value = 45;

  const oceanGain = ambientContext.createGain();
  oceanGain.gain.value = 0.14;

  const swellLfo = ambientContext.createOscillator();
  swellLfo.type = "sine";
  swellLfo.frequency.value = 0.09;

  const swellGain = ambientContext.createGain();
  swellGain.gain.value = 0.07;

  swellLfo.connect(swellGain);
  swellGain.connect(oceanGain.gain);

  oceanNoise.connect(lowPass);
  lowPass.connect(highPass);
  highPass.connect(oceanGain);
  oceanGain.connect(ambientMasterGain);

  oceanNoise.start();
  swellLfo.start();

  registerAmbientCleanup(() => {
    try {
      oceanNoise.stop();
    } catch (_) {}
    try {
      swellLfo.stop();
    } catch (_) {}
    oceanNoise.disconnect();
    lowPass.disconnect();
    highPass.disconnect();
    oceanGain.disconnect();
    swellLfo.disconnect();
    swellGain.disconnect();
  });
}

function createForestLayer() {
  const windNoise = ambientContext.createBufferSource();
  windNoise.buffer = createNoiseBuffer(ambientContext, "white");
  windNoise.loop = true;

  const bandPass = ambientContext.createBiquadFilter();
  bandPass.type = "bandpass";
  bandPass.frequency.value = 850;
  bandPass.Q.value = 0.6;

  const lowPass = ambientContext.createBiquadFilter();
  lowPass.type = "lowpass";
  lowPass.frequency.value = 2400;

  const windGain = ambientContext.createGain();
  windGain.gain.value = 0.07;

  windNoise.connect(bandPass);
  bandPass.connect(lowPass);
  lowPass.connect(windGain);
  windGain.connect(ambientMasterGain);
  windNoise.start();

  let birdTimeoutId = null;
  const playBirds = () => {
    if (!ambientIsPlaying) {
      return;
    }

    const chirpCount = 2 + Math.floor(Math.random() * 2);
    const baseStart = ambientContext.currentTime + 0.03;

    for (let i = 0; i < chirpCount; i += 1) {
      const chirpOsc = ambientContext.createOscillator();
      const chirpGain = ambientContext.createGain();
      const start = baseStart + i * 0.08;

      chirpOsc.type = "triangle";
      chirpOsc.frequency.setValueAtTime(1800 + Math.random() * 700, start);
      chirpOsc.frequency.exponentialRampToValueAtTime(1200 + Math.random() * 250, start + 0.12);

      chirpGain.gain.setValueAtTime(0.0001, start);
      chirpGain.gain.exponentialRampToValueAtTime(0.012, start + 0.015);
      chirpGain.gain.exponentialRampToValueAtTime(0.0001, start + 0.13);

      chirpOsc.connect(chirpGain);
      chirpGain.connect(ambientMasterGain);
      chirpOsc.start(start);
      chirpOsc.stop(start + 0.14);
    }

    birdTimeoutId = setTimeout(playBirds, 2200 + Math.random() * 2800);
  };

  playBirds();

  registerAmbientCleanup(() => {
    if (birdTimeoutId) {
      clearTimeout(birdTimeoutId);
    }
    try {
      windNoise.stop();
    } catch (_) {}
    windNoise.disconnect();
    bandPass.disconnect();
    lowPass.disconnect();
    windGain.disconnect();
  });
}

function updateAmbientButtonText() {
  ambientToggleButton.textContent = ambientIsPlaying ? "⏸ Pause Ambience" : "▶ Play Ambience";
}

async function startAmbient() {
  ensureAmbientContext();

  if (ambientContext.state === "suspended") {
    await ambientContext.resume();
  }

  ambientIsPlaying = true;
  clearAmbientLayers();
  setAmbientVolume();

  const mode = ambientModeSelect.value;
  if (mode === "rain") {
    createRainLayer();
  } else if (mode === "ocean") {
    createOceanLayer();
  } else {
    createForestLayer();
  }

  updateAmbientButtonText();
}

function stopAmbient() {
  ambientIsPlaying = false;
  clearAmbientLayers();
  updateAmbientButtonText();
}

async function getSavedSessions() {
  const stored = await storageGet([SESSION_STORAGE_KEY]);
  const sessions = stored[SESSION_STORAGE_KEY];
  return Array.isArray(sessions) ? sessions : [];
}

async function saveSessions(sessions) {
  const trimmed = sessions.slice(-MAX_SAVED_SESSIONS);
  await storageSet({ [SESSION_STORAGE_KEY]: trimmed });
}

function getDayKey(dateLike) {
  const date = new Date(dateLike);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getTimeBucketFromDate(dateLike) {
  const hour = new Date(dateLike).getHours();
  if (hour < 5) return "Night";
  if (hour < 12) return "Morning";
  if (hour < 17) return "Afternoon";
  if (hour < 22) return "Evening";
  return "Night";
}

function calculateInsights(sessions) {
  const now = Date.now();
  const weekAgo = now - 7 * 24 * 60 * 60 * 1000;
  const weeklySessions = sessions.filter((session) => session.endedAt >= weekAgo);

  if (!weeklySessions.length) {
    return {
      bestTime: "Not enough data yet",
      stressTrend: "Complete a few check-ins to see patterns",
      recoveryPlan: "Start with a short 2-minute session today",
      nextAction: "Next best action: choose a mood check-in and run one guided session."
    };
  }

  const bucketCounts = {};
  weeklySessions.forEach((session) => {
    const bucket = getTimeBucketFromDate(session.startedAt || session.endedAt);
    bucketCounts[bucket] = (bucketCounts[bucket] || 0) + 1;
  });

  const bestTime = Object.entries(bucketCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || "Varied";

  const stressedSessions = weeklySessions.filter((session) => session.mood === "stressed");
  let stressTrend = "Add more stressed check-ins to reveal strongest technique match";
  if (stressedSessions.length >= 2) {
    const byTechnique = {};
    stressedSessions.forEach((session) => {
      if (!byTechnique[session.technique]) {
        byTechnique[session.technique] = { totalRatio: 0, count: 0 };
      }
      byTechnique[session.technique].totalRatio += session.completionRatio || 0;
      byTechnique[session.technique].count += 1;
    });

    const bestTechnique = Object.entries(byTechnique)
      .map(([technique, stats]) => ({
        technique,
        avg: stats.totalRatio / stats.count
      }))
      .sort((a, b) => b.avg - a.avg)[0];

    if (bestTechnique) {
      stressTrend = `When stressed, ${techniqueLabels[bestTechnique.technique]} had ${(bestTechnique.avg * 100).toFixed(0)}% completion.`;
    }
  } else if (stressedSessions.length === 1) {
    stressTrend = "One stressed session logged. Add one more to detect your strongest calming technique.";
  }

  let skippedDays = 0;
  const activeDays = new Set(weeklySessions.map((session) => getDayKey(session.endedAt)));
  for (let i = 0; i < 7; i += 1) {
    const day = new Date(now - i * 24 * 60 * 60 * 1000);
    const key = getDayKey(day);
    if (!activeDays.has(key)) {
      skippedDays += 1;
    }
  }

  let recoveryPlan = "No skipped days this week. Keep this steady rhythm.";
  if (skippedDays > 0 && skippedDays <= 2) {
    recoveryPlan = `${skippedDays} day${skippedDays > 1 ? "s" : ""} missed. Restart tonight with a 3-minute session.`;
  } else if (skippedDays > 2) {
    recoveryPlan = `${skippedDays} days missed. Try a 3-day reset: 2 minutes now, then same time for 2 more days.`;
  }

  const latestSession = weeklySessions.sort((a, b) => b.endedAt - a.endedAt)[0];
  const currentBucket = getTimeBucketFromDate(now);
  let nextAction = `Next best action: schedule your next session in the ${bestTime.toLowerCase()}.`;

  if (latestSession?.mood === "stressed") {
    nextAction = "Next best action: run 5 minutes of Mindful Breathing with rain ambience right now.";
  } else if (skippedDays > 0) {
    nextAction = "Next best action: do a 2-minute restart session now to rebuild streak momentum.";
  } else if (bestTime === currentBucket) {
    nextAction = "Next best action: this is your strongest window—run one full guided session now.";
  }

  return {
    bestTime,
    stressTrend,
    recoveryPlan,
    nextAction
  };
}

async function refreshInsightsUI() {
  const sessions = await getSavedSessions();
  const insights = calculateInsights(sessions);

  insightBestTime.textContent = insights.bestTime;
  insightStressTrend.textContent = insights.stressTrend;
  insightRecovery.textContent = insights.recoveryPlan;
  insightAction.textContent = insights.nextAction;
}

async function recordSession({ completed }) {
  if (!activeSessionStartTime || activeSessionPlannedSeconds <= 0) {
    return;
  }

  const endedAt = Date.now();
  const elapsedSeconds = Math.max(0, activeSessionPlannedSeconds - remainingSeconds);
  const completionRatio = Math.min(1, elapsedSeconds / activeSessionPlannedSeconds);

  if (elapsedSeconds < 10) {
    activeSessionStartTime = null;
    activeSessionPlannedSeconds = 0;
    return;
  }

  const sessions = await getSavedSessions();
  sessions.push({
    startedAt: activeSessionStartTime,
    endedAt,
    technique: currentTechniqueKey,
    mood: activeSessionMood,
    plannedSeconds: activeSessionPlannedSeconds,
    elapsedSeconds,
    completionRatio,
    completed
  });

  await saveSessions(sessions);
  await refreshInsightsUI();

  activeSessionStartTime = null;
  activeSessionPlannedSeconds = 0;
}

function normalizeDomain(rawValue) {
  let value = rawValue.trim().toLowerCase();
  if (!value) return null;

  value = value.replace(/^https?:\/\//, "");
  value = value.replace(/^www\./, "");
  value = value.split("/")[0];
  value = value.split(":")[0];

  if (!/^[a-z0-9.-]+$/.test(value)) return null;
  if (value.includes("..") || value.startsWith(".") || value.endsWith(".")) return null;

  const labels = value.split(".");
  if (labels.length < 2) return null;
  if (labels.some((label) => !label || label.length > 63 || label.startsWith("-") || label.endsWith("-"))) {
    return null;
  }

  const tld = labels[labels.length - 1];
  if (tld.length < 2 || /^\d+$/.test(tld)) return null;

  return value;
}

function parseDomainsInput(rawValue) {
  const uniqueDomains = new Set();
  let invalidCount = 0;

  rawValue
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean)
    .forEach((item) => {
      const normalized = normalizeDomain(item);
      if (!normalized) {
        invalidCount += 1;
        return;
      }
      uniqueDomains.add(normalized);
    });

  const domains = Array.from(uniqueDomains);
  return {
    domains: domains.length ? domains : [...DEFAULT_FLOW_SETTINGS.distractionDomains],
    invalidCount
  };
}

function updateFlowStatusMessage(settings, invalidDomainCount = 0) {
  if (!settings.enabled) {
    flowStatusText.textContent = invalidDomainCount > 0
      ? `Flow mode is off. ${invalidDomainCount} invalid domain entr${invalidDomainCount === 1 ? "y was" : "ies were"} ignored.`
      : "Flow mode is off. Enable it to get mindful nudges on active tabs.";
    return;
  }

  const blockerStatus = settings.gentleBlockerEnabled ? "with gentle blocker enabled" : "without gentle blocker";
  const validationSuffix = invalidDomainCount > 0
    ? ` ${invalidDomainCount} invalid domain entr${invalidDomainCount === 1 ? "y was" : "ies were"} ignored.`
    : "";
  flowStatusText.textContent = `Flow mode is active every ${settings.nudgeMinutes} minutes, ${blockerStatus}.${validationSuffix}`;
}

async function loadFlowSettings() {
  const stored = await storageGet([FLOW_SETTINGS_KEY]);
  const sanitizedStoredDomains = Array.isArray(stored[FLOW_SETTINGS_KEY]?.distractionDomains)
    ? stored[FLOW_SETTINGS_KEY].distractionDomains.map((value) => normalizeDomain(String(value))).filter(Boolean)
    : null;
  const settings = {
    ...DEFAULT_FLOW_SETTINGS,
    ...(stored[FLOW_SETTINGS_KEY] || {}),
    ...(sanitizedStoredDomains ? { distractionDomains: [...new Set(sanitizedStoredDomains)] } : {})
  };

  flowModeEnabledInput.checked = Boolean(settings.enabled);
  gentleBlockerEnabledInput.checked = Boolean(settings.gentleBlockerEnabled);
  nudgeFrequencySelect.value = String(settings.nudgeMinutes);
  distractionDomainsInput.value = settings.distractionDomains.join(", ");
  updateFlowStatusMessage(settings);
}

async function saveFlowSettings() {
  const { domains, invalidCount } = parseDomainsInput(distractionDomainsInput.value);
  const settings = {
    enabled: flowModeEnabledInput.checked,
    gentleBlockerEnabled: gentleBlockerEnabledInput.checked,
    nudgeMinutes: Number(nudgeFrequencySelect.value),
    distractionDomains: domains
  };

  await storageSet({ [FLOW_SETTINGS_KEY]: settings });
  distractionDomainsInput.value = settings.distractionDomains.join(", ");
  updateFlowStatusMessage(settings, invalidCount);

  try {
    chrome.runtime.sendMessage({ type: "mm_flow_settings_updated" });
  } catch (_) {}
}

async function applyRecommendation(moodKey) {
  const recommendation = coachRecommendations[moodKey];
  if (!recommendation) return;

  currentTechniqueKey = recommendation.technique;
  recommendedDurationMinutes = recommendation.durationMinutes;

  techniqueSelect.value = recommendation.technique;
  ambientModeSelect.value = recommendation.ambience;
  sceneThemeSelect.value = recommendation.theme;

  applyTheme(recommendation.theme);
  renderSteps(currentTechniqueKey);
  await stopSession(true, false);
  showDefaultTimerState(currentTechniqueKey);

  if (ambientIsPlaying) {
    await startAmbient();
  }

  recommendationText.textContent = `Recommended: ${techniqueLabels[recommendation.technique]} for ${recommendation.durationMinutes} min with ${recommendation.ambience} ambience. ${recommendation.message}`;
}

async function stopSession(resetTimer = true, persistSession = true) {
  clearInterval(timerId);
  timerId = null;
  isPaused = false;
  breathingCircle.classList.remove("animate");
  clearPulseState();

  if (persistSession && activeSessionStartTime) {
    const completed = remainingSeconds <= 0;
    await recordSession({ completed });
  } else {
    activeSessionStartTime = null;
    activeSessionPlannedSeconds = 0;
  }

  startBtn.style.display = "inline-block";
  pauseBtn.style.display = "none";
  resumeBtn.style.display = "none";
  stopBtn.style.display = "none";

  if (resetTimer) {
    showDefaultTimerState(currentTechniqueKey);
  }
}

function tickSession() {

  remainingSeconds -= 1;
  if (remainingSeconds <= 0) {
    remainingSeconds = 0;
    formatTime(remainingSeconds);
    timerLabel.textContent = "Session complete. Nice work 🌿";
    playGentleChime();
    stopSession(false, true);
    return;
  }
  formatTime(remainingSeconds);

  sessionPhaseSecondsRemaining -= 1;
  if (sessionPhaseSecondsRemaining <= 0) {
    sessionPhaseIndex = (sessionPhaseIndex + 1) % SESSION_PHASES.length;
    sessionPhaseSecondsRemaining = getCurrentSessionPhase().seconds;
    applyBreathPhase(getCurrentSessionPhase().key);
  }

  setSessionBreathLabel();
}

techniqueSelect.addEventListener("change", async (event) => {
  currentTechniqueKey = event.target.value;
  recommendedDurationMinutes = null;
  renderSteps(currentTechniqueKey);
  recommendationText.textContent = "Manual selection active. Use Adaptive coach any time for a tailored setup.";
  await stopSession(true, true);
});

recommendSessionButton.addEventListener("click", async () => {
  await applyRecommendation(checkInMoodSelect.value);
});

sceneThemeSelect.addEventListener("change", (event) => {
  applyTheme(event.target.value);
});

ambientToggleButton.addEventListener("click", async () => {
  if (ambientIsPlaying) {
    stopAmbient();
    return;
  }
  await startAmbient();
});

ambientModeSelect.addEventListener("change", async () => {
  if (ambientIsPlaying) {
    await startAmbient();
  }
});

ambientVolumeInput.addEventListener("input", setAmbientVolume);

flowModeEnabledInput.addEventListener("change", saveFlowSettings);
gentleBlockerEnabledInput.addEventListener("change", saveFlowSettings);
nudgeFrequencySelect.addEventListener("change", saveFlowSettings);
distractionDomainsInput.addEventListener("change", saveFlowSettings);

newTipButton.addEventListener("click", setRandomTip);

startBtn.addEventListener("click", () => {
  if (timerId) return;
  resetSessionPhases();

  breathingCircle.classList.add("animate");
  isPaused = false;
  applyBreathPhase(getCurrentSessionPhase().key);
  setSessionBreathLabel();

  activeSessionStartTime = Date.now();
  activeSessionPlannedSeconds = remainingSeconds;
  activeSessionMood = checkInMoodSelect.value;

  startBtn.style.display = "none";
  pauseBtn.style.display = "inline-block";
  stopBtn.style.display = "inline-block";

  timerId = setInterval(tickSession, 1000);
});

pauseBtn.addEventListener("click", () => {
  if (!timerId) return;

  clearInterval(timerId);
  timerId = null;
  isPaused = true;
  breathingCircle.classList.remove("animate");
  pulseRing.classList.remove("pulsing");
  timerLabel.textContent = "Paused. Rejoin your breath when ready.";

  pauseBtn.style.display = "none";
  resumeBtn.style.display = "inline-block";
});

resumeBtn.addEventListener("click", () => {
  if (timerId || !isPaused) return;

  isPaused = false;
  breathingCircle.classList.add("animate");
  pulseRing.classList.add("pulsing");
  const resumePhase = getCurrentSessionPhase().key;
  lastBreathPhase = null;
  applyBreathPhase(resumePhase);
  setSessionBreathLabel();

  pauseBtn.style.display = "inline-block";
  resumeBtn.style.display = "none";
  timerId = setInterval(tickSession, 1000);
});

stopBtn.addEventListener("click", async () => {
  await stopSession(true, true);
});

window.addEventListener("beforeunload", () => {
  stopAmbient();
});

async function initialize() {
  applyTheme(sceneThemeSelect.value);
  updateAmbientButtonText();
  renderSteps(currentTechniqueKey);
  showDefaultTimerState(currentTechniqueKey);
  setRandomTip();
  await loadFlowSettings();
  await refreshInsightsUI();
}

initialize();
