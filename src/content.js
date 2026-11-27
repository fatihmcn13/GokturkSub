// LinguaTube Content Script (YouTube)
// Renders interactive English + Turkish dual subtitles, word-by-word lookup popup,
// word saving, auto-pause, and keyboard navigation (A / S / D).

(() => {
  if (window.__linguaTubeContentLoaded) return;
  window.__linguaTubeContentLoaded = true;

  const t = window.GokturkI18n?.t || ((k) => k);

  const PLATFORM = window.LinguaTubePlatform || {
    id: 'youtube',
    name: 'YouTube',
    usesFloatingDock: false,
    dockPosition: 'bottom-right',
    getMediaId: () => '',
    getVideoTitle: () => document.title || '',
    getVideoElement: () => document.querySelector('video'),
    getPlayerContainer: () => document.querySelector('#movie_player') || document.body,
    getNativeCaptionText: () => ''
  };

  const state = {
    settings: {
      enabled: true,
      showOriginal: true,
      showTurkish: true,
      autoPauseOnHover: true,
      autoPauseOnClick: true,
      autoPauseAfterCue: false,
      showTranscript: false,
      dubbingEnabled: false,
      dubbingVoice: 'tr-TR-EmelNeural',
      karaokeHighlight: true,
      fontSize: 22,
      trFontSize: 17,
      bgOpacity: 82,
      bottomOffset: 66,
      colorTheme: 'default',
      targetLang: 'tr',
      sourceLang: 'auto'
    },
    savedWords: new Set(),
    videoId: '',
    cues: [], // { start, end, text, wordTimings?, translation? }
    activeCueIndex: -1,
    loopCueIndex: -1,
    lastAutoPausedCueIdx: -1,
    lastDomText: '',
    domTranslationCache: new Map(),
    translatingBatch: false,
    pausedByExtension: false,
    tooltipPinned: false,
    hoveringOverlay: false,
    hoveringTooltip: false,
    hoveringTranscript: false,
    hoverTimer: null,
    hideTimer: null,
    currentWordData: null,
    currentContextEn: '',
    currentContextTr: '',
    lastSpokenEnIdx: -1,
    lastSpokenTrIdx: -1,
    lastDubbedCueIdx: -1,
    savedOriginalVolume: null,
    dubServerOnline: false,
    panelOpen: false
  };

  let overlayEl = null;
  let enLineEl = null;
  let trLineEl = null;
  let autoPauseBadgeEl = null;
  let loopBadgeEl = null;
  let tooltipEl = null;
  let settingsPanelEl = null;
  let transcriptEl = null;
  let transcriptListEl = null;
  let transcriptSearchEl = null;
  let playerEl = null;
  let videoEl = null;
  let domObserver = null;
  let syncRaf = null;

  // ---------- Helpers ----------

  function getVideoId() {
    return PLATFORM.getMediaId() || '';
  }

  function getVideoTitle() {
    return PLATFORM.getVideoTitle() || document.title || '';
  }

  function getVideoUrlWithTimestamp() {
    try {
      const url = new URL(window.location.href);
      if (PLATFORM.id === 'youtube' && videoEl && Number.isFinite(videoEl.currentTime)) {
        const sec = Math.max(0, Math.floor(videoEl.currentTime));
        url.searchParams.set('t', `${sec}s`);
      }
      return url.toString();
    } catch {
      return window.location.href;
    }
  }

  function formatTime(sec) {
    const s = Math.max(0, Math.floor(sec || 0));
    const mins = Math.floor(s / 60);
    const rem = s % 60;
    return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  }

  function sendBg(message) {
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage(message, (response) => {
          if (chrome.runtime.lastError) {
            resolve({ ok: false, error: chrome.runtime.lastError.message });
          } else {
            resolve(response || { ok: false });
          }
        });
      } catch (e) {
        resolve({ ok: false, error: e.message });
      }
    });
  }

  const COMMON_PHRASES = new Set([
    'content creator', 'social media', 'artificial intelligence', 'machine learning',
    'real estate', 'point of view', 'side effect', 'high school', 'video game',
    'best friend', 'first time', 'long term', 'short term', 'full time', 'part time',
    'open source', 'user interface', 'mental health', 'climate change', 'credit card',
    'give up', 'figure out', 'look forward to', 'make sense', 'end up', 'come up with',
    'turn out', 'work out', 'find out', 'point out', 'set up', 'take off', 'get rid of',
    'break down', 'carry on', 'hold on', 'keep up', 'run out of', 'show up', 'wake up',
    'grow up', 'pick up', 'put off', 'put up with', 'take care of', 'hang out', 'check out',
    'go through', 'get over', 'get along', 'look after', 'look up', 'make up', 'pass out',
    'pay off', 'pull off', 'reach out', 'shut down', 'sign up', 'slow down', 'stand out',
    'start over', 'take over', 'think about', 'throw away', 'turn down', 'turn up',
    'at the end of the day', 'by the way', 'in order to', 'as a matter of fact',
    'kind of', 'sort of', 'a lot of', 'even though', 'as well as', 'in fact', 'at least',
    'so far', 'right now', 'each other', 'on purpose', 'in charge of', 'used to',
    'supposed to', 'be able to', 'no matter', 'as soon as', 'for example', 'for instance',
    'in general', 'in particular', 'on the other hand', 'of course', 'make sure',
    'take place', 'pay attention', 'keep in mind', 'change my mind', 'out of nowhere'
  ]);

  const STOP_WORDS = new Set([
    'a', 'an', 'the', 'is', 'are', 'was', 'were', 'am', 'be', 'been', 'being',
    'i', 'you', 'he', 'she', 'it', 'we', 'they', 'me', 'him', 'her', 'us', 'them',
    'my', 'your', 'his', 'its', 'our', 'their', 'this', 'that', 'these', 'those',
    'and', 'or', 'but', 'if', 'so', 'as', 'at', 'by', 'for', 'from', 'of', 'to',
    'in', 'on', 'with', 'not', 'no', 'yes', 'do', 'does', 'did', 'just', 'very',
    'really', 'actually', 'basically', 'like', 'well', 'uh', 'um', 'oh', 'hey'
  ]);

  const PHRASAL_PARTICLES = new Set([
    'up', 'out', 'off', 'down', 'over', 'away', 'back', 'through', 'into', 'on', 'in', 'for', 'about', 'after', 'along'
  ]);

  let currentWordList = []; // normalized words in current English subtitle

  function getPhraseCandidatesForIndex(wordIdx) {
    if (wordIdx < 0 || wordIdx >= currentWordList.length) return [];
    const w = currentWordList[wordIdx];
    const prev = wordIdx > 0 ? currentWordList[wordIdx - 1] : '';
    const next = wordIdx + 1 < currentWordList.length ? currentWordList[wordIdx + 1] : '';
    const prev2 = wordIdx > 1 ? currentWordList[wordIdx - 2] : '';
    const next2 = wordIdx + 2 < currentWordList.length ? currentWordList[wordIdx + 2] : '';

    const knownMatches = [];
    const dynamicMatches = [];

    const checkKnown = (phrase) => {
      if (COMMON_PHRASES.has(phrase) || state.savedWords.has(phrase)) {
        knownMatches.push(phrase);
        return true;
      }
      return false;
    };

    // Check 3-word and 2-word known/saved phrases first
    if (prev && next) checkKnown(`${prev} ${w} ${next}`);
    if (next && next2) checkKnown(`${w} ${next} ${next2}`);
    if (prev2 && prev) checkKnown(`${prev2} ${prev} ${w}`);
    if (next) checkKnown(`${w} ${next}`);
    if (prev) checkKnown(`${prev} ${w}`);

    // Dynamic 2-word collocation/compound noun or phrasal verb candidates
    if (next) {
      const pairNext = `${w} ${next}`;
      const isGoodCompound = !STOP_WORDS.has(w) && (!STOP_WORDS.has(next) || PHRASAL_PARTICLES.has(next));
      if (isGoodCompound && !knownMatches.includes(pairNext)) {
        dynamicMatches.push(pairNext);
      }
    }
    if (prev) {
      const pairPrev = `${prev} ${w}`;
      const isGoodCompound = !STOP_WORDS.has(prev) && (!STOP_WORDS.has(w) || PHRASAL_PARTICLES.has(w));
      if (isGoodCompound && !knownMatches.includes(pairPrev)) {
        dynamicMatches.push(pairPrev);
      }
    }

    return [...new Set([...knownMatches, ...dynamicMatches])].slice(0, 2);
  }

  function highlightTargetInExample(exampleEn, targetPhrase) {
    const safeEx = escapeHtml(exampleEn);
    const escapedTarget = targetPhrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    try {
      const re = new RegExp(`\\b(${escapedTarget}\\w*)\\b`, 'gi');
      return safeEx.replace(re, '<strong>$1</strong>');
    } catch {
      return safeEx;
    }
  }

  function normalizeWord(w) {
    return (w || '')
      .toLowerCase()
      .replace(/[^a-zA-Z0-9'\s-]/g, ' ')
      .replace(/\s+/g, ' ')
      .replace(/^['-]+|['-]+$/g, '')
      .trim();
  }

  function speakWord(word, audioUrl) {
    if (audioUrl) {
      const audio = new Audio(audioUrl);
      audio.play().catch(() => ttsFallback(word));
    } else {
      ttsFallback(word);
    }
  }

  function ttsFallback(text) {
    if (!window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'en-US';
    utter.rate = 0.92;
    window.speechSynthesis.speak(utter);
  }

  // ---------- Pre-Buffered Microsoft Neural Dubbing Engine (Non-Interrupting Queue + Live Speed Sync) ----------

  const dubAudioEl = new Audio();
  const dubDataCache = new Map(); // `${voice}::${text}` -> dataUrl
  const dubInFlight = new Set();
  const dubQueue = []; // queued cue indices waiting for current sentence to finish
  let dubPlayingCueIdx = -1;
  let dubBaseNeededRate = 1.0;
  let lastVideoTimeForSeek = 0;

  function updateDubStatusUI(online) {
    state.dubServerOnline = online;
    const el = settingsPanelEl?.querySelector('#lt-p-dub-status');
    if (!el) return;
    if (online) {
      el.textContent = t('dubOnline');
      el.className = 'lt-dub-status online';
    } else {
      el.textContent = t('dubOffline');
      el.className = 'lt-dub-status offline';
    }
  }

  async function refreshDubServerStatus() {
    const res = await sendBg({ type: 'DUB_HEALTH' });
    updateDubStatusUI(Boolean(res?.ok));
    return Boolean(res?.ok);
  }

  function applyDubbingVolume() {
    if (!videoEl) return;
    if (state.settings.enabled && state.settings.dubbingEnabled) {
      if (state.savedOriginalVolume === null) {
        state.savedOriginalVolume = videoEl.volume;
      }
      if (videoEl.volume > 0.16) {
        videoEl.volume = 0.12;
      }
    } else if (state.savedOriginalVolume !== null) {
      videoEl.volume = state.savedOriginalVolume;
      state.savedOriginalVolume = null;
    }
  }

  function stopNeuralDub(restoreVolume = false) {
    dubQueue.length = 0;
    dubPlayingCueIdx = -1;
    try {
      dubAudioEl.pause();
      dubAudioEl.currentTime = 0;
    } catch {}
    if (restoreVolume && videoEl && state.savedOriginalVolume !== null) {
      videoEl.volume = state.savedOriginalVolume;
      state.savedOriginalVolume = null;
    }
  }

  function computeOptimalDubRate(cue, audioDur, hasBacklog) {
    const vidRate = videoEl?.playbackRate || 1;
    const now = videoEl?.currentTime || cue.start;
    const remainingRealSec = Math.max(0.7, (cue.end - now) / vidRate);
    let target = vidRate;

    if (audioDur && Number.isFinite(audioDur) && audioDur > 0) {
      const fitRate = (audioDur / remainingRealSec) * 1.04;
      if (fitRate > target) target = fitRate;
    }

    if (hasBacklog) {
      target *= 1.15;
    }

    const maxRate = Math.min(2.6, Math.max(1.85, vidRate * 1.35));
    return Math.max(0.75, Math.min(maxRate, target));
  }

  function syncActiveDubPlaybackRate() {
    if (!videoEl || dubAudioEl.paused || dubPlayingCueIdx < 0) return;
    const cue = state.cues[dubPlayingCueIdx];
    if (!cue) return;
    const remainingAudio = Math.max(0.2, (dubAudioEl.duration || 0) - dubAudioEl.currentTime);
    const vidRate = videoEl.playbackRate || 1;
    const remainingRealSec = Math.max(0.45, (cue.end - videoEl.currentTime) / vidRate);
    let rate = Math.max(vidRate, dubBaseNeededRate * vidRate);
    if (remainingAudio > remainingRealSec) {
      rate = Math.max(rate, (remainingAudio / remainingRealSec) * 1.05);
    }
    if (dubQueue.length > 0) {
      rate *= 1.16;
    }
    const maxRate = Math.min(2.6, Math.max(1.9, vidRate * 1.35));
    dubAudioEl.preservesPitch = true;
    dubAudioEl.playbackRate = Math.max(0.75, Math.min(maxRate, rate));
  }

  dubAudioEl.addEventListener('ended', () => {
    dubPlayingCueIdx = -1;
    if (!state.settings.enabled || !state.settings.dubbingEnabled || !videoEl || videoEl.paused) {
      dubQueue.length = 0;
      return;
    }
    if (dubQueue.length > 0) {
      const nextIdx = dubQueue.shift();
      startPlayingDubCue(nextIdx);
    }
  });

  async function fetchDubDataUrl(trText) {
    const clean = (trText || '').replace(/\s+/g, ' ').trim();
    if (!clean) return null;
    const voice = state.settings.dubbingVoice || 'tr-TR-EmelNeural';
    const key = `${voice}::${clean}`;
    if (dubDataCache.has(key)) return dubDataCache.get(key);
    if (dubInFlight.has(key)) return null;

    dubInFlight.add(key);
    try {
      const res = await sendBg({ type: 'DUB_SYNTHESIZE', text: clean, voice });
      if (res?.ok && res.dataUrl) {
        if (dubDataCache.size > 80) {
          const first = dubDataCache.keys().next().value;
          dubDataCache.delete(first);
        }
        dubDataCache.set(key, res.dataUrl);
        if (!state.dubServerOnline) updateDubStatusUI(true);
        return res.dataUrl;
      }
      updateDubStatusUI(false);
      return null;
    } finally {
      dubInFlight.delete(key);
    }
  }

  function prebufferUpcomingDubs(startIdx) {
    if (!state.settings.enabled || !state.settings.dubbingEnabled) return;
    if (!state.cues.length) return;
    const from = Math.max(0, startIdx);
    const to = Math.min(state.cues.length, from + 4);
    for (let i = from; i < to; i++) {
      const c = state.cues[i];
      if (c && c.translation) {
        fetchDubDataUrl(c.translation);
      }
    }
  }

  async function startPlayingDubCue(cueIdx) {
    if (!state.settings.enabled || !state.settings.dubbingEnabled) return;
    if (!videoEl || videoEl.paused) return;
    const cue = state.cues[cueIdx];
    if (!cue || !cue.translation) return;

    dubPlayingCueIdx = cueIdx;
    prebufferUpcomingDubs(cueIdx + 1);

    const dataUrl = await fetchDubDataUrl(cue.translation);
    if (!dataUrl || !state.settings.dubbingEnabled || !videoEl || videoEl.paused) {
      if (dubPlayingCueIdx === cueIdx) dubPlayingCueIdx = -1;
      return;
    }
    // If user jumped far away while fetching, skip stale cue
    if (Math.abs(state.activeCueIndex - cueIdx) > 2) {
      if (dubPlayingCueIdx === cueIdx) dubPlayingCueIdx = -1;
      return;
    }

    applyDubbingVolume();
    dubAudioEl.pause();
    dubAudioEl.src = dataUrl;
    dubAudioEl.preservesPitch = true;

    dubAudioEl.onloadedmetadata = () => {
      if (!videoEl || !state.settings.dubbingEnabled || videoEl.paused) return;
      const vidRate = videoEl.playbackRate || 1;
      const cueDur = Math.max(0.8, cue.end - cue.start);
      dubBaseNeededRate = dubAudioEl.duration ? Math.max(1.0, dubAudioEl.duration / cueDur) : 1.0;
      dubAudioEl.playbackRate = computeOptimalDubRate(cue, dubAudioEl.duration, dubQueue.length > 0);
      dubAudioEl.play().catch(() => {});
    };
  }

  function enqueueOrPlayNeuralDub(cueIdx) {
    if (!state.settings.enabled || !state.settings.dubbingEnabled) return;
    if (!videoEl || videoEl.paused) return;
    const cue = state.cues[cueIdx];
    if (!cue || !cue.translation) return;

    state.lastDubbedCueIdx = cueIdx;
    prebufferUpcomingDubs(cueIdx + 1);

    // If a previous sentence is still finishing, DON'T cut it off!
    // Queue this cue and gently speed up the current sentence so it finishes cleanly.
    if (!dubAudioEl.paused && dubPlayingCueIdx >= 0 && dubPlayingCueIdx !== cueIdx) {
      if (!dubQueue.includes(cueIdx)) {
        dubQueue.push(cueIdx);
        // Keep queue at most 2 items so we never fall far behind
        while (dubQueue.length > 2) dubQueue.shift();
      }
      syncActiveDubPlaybackRate();
      return;
    }

    startPlayingDubCue(cueIdx);
  }

  function playNeuralDubForCue(cueIdx) {
    enqueueOrPlayNeuralDub(cueIdx);
  }

  function pauseVideoIfPlaying() {
    if (videoEl && !videoEl.paused) {
      videoEl.pause();
      state.pausedByExtension = true;
    }
  }

  function resumeVideoIfPausedByUs() {
    if (videoEl && state.pausedByExtension && !state.tooltipPinned) {
      state.pausedByExtension = false;
      videoEl.play().catch(() => {});
    }
  }

  // ---------- Storage & Settings Sync ----------

  async function loadInitialState() {
    const [settingsRes, wordsRes] = await Promise.all([
      sendBg({ type: 'GET_SETTINGS' }),
      sendBg({ type: 'GET_WORDS' })
    ]);
    if (settingsRes?.ok && settingsRes.settings) {
      state.settings = { ...state.settings, ...settingsRes.settings };
      window.GokturkI18n?.setLang(state.settings.uiLang || 'auto');
    }
    if (wordsRes?.ok && Array.isArray(wordsRes.vocab)) {
      state.savedWords = new Set(wordsRes.vocab.map((w) => w.word));
    }
    applySettingsToUI();
  }

  function rebuildLocalizedPanels() {
    if (settingsPanelEl) {
      const wasOpen = state.panelOpen;
      settingsPanelEl.remove();
      settingsPanelEl = null;
      ensureSettingsPanel();
      if (wasOpen) toggleSettingsPanel(true);
    }
    if (transcriptEl) {
      transcriptEl.remove();
      transcriptEl = null;
      transcriptListEl = null;
      transcriptSearchEl = null;
      ensureTranscriptDrawer();
      renderTranscriptList();
    }
    if (loopBadgeEl) loopBadgeEl.textContent = t('loopBadge');
    if (autoPauseBadgeEl) autoPauseBadgeEl.textContent = t('autoPauseBadge');
    applySettingsToUI();
  }

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    if (changes.settings?.newValue) {
      const prevUiLang = state.settings.uiLang || 'auto';
      state.settings = { ...state.settings, ...changes.settings.newValue };
      const nextUiLang = state.settings.uiLang || 'auto';
      if (prevUiLang !== nextUiLang) {
        window.GokturkI18n?.setLang(nextUiLang);
        rebuildLocalizedPanels();
      } else {
        applySettingsToUI();
      }
    }
    if (changes.vocab?.newValue) {
      state.savedWords = new Set(changes.vocab.newValue.map((w) => w.word));
      refreshSavedHighlights();
    }
  });

  function applySettingsToUI() {
    if (overlayEl) {
      const enSize = state.settings.fontSize || 22;
      const trSize = state.settings.trFontSize || Math.max(13, Math.round(enSize * 0.78));
      const bgAlpha = Math.max(0, Math.min(95, Number(state.settings.bgOpacity ?? 82))) / 100;
      const bottomPx = Number(state.settings.bottomOffset ?? 66);
      const theme = state.settings.colorTheme || 'default';

      overlayEl.style.setProperty('--lt-en-size', `${enSize}px`);
      overlayEl.style.setProperty('--lt-tr-size', `${trSize}px`);
      overlayEl.style.setProperty('--lt-bg-alpha', String(bgAlpha));
      overlayEl.style.setProperty('--lt-bottom-offset', `${bottomPx}px`);
      overlayEl.dataset.theme = theme;
      overlayEl.classList.toggle('lt-karaoke-on', Boolean(state.settings.karaokeHighlight));
      overlayEl.classList.toggle('lt-hidden', !state.settings.enabled);
    }
    if (enLineEl) {
      enLineEl.classList.toggle('lt-hidden', state.settings.showOriginal === false);
    }
    if (trLineEl) {
      trLineEl.classList.toggle('lt-hidden', !state.settings.showTurkish);
    }
    if (transcriptEl) {
      transcriptEl.classList.toggle('lt-hidden', !state.settings.showTranscript || !state.videoId);
      const apToggle = transcriptEl.querySelector('#lt-tr-autopause');
      if (apToggle) apToggle.checked = Boolean(state.settings.autoPauseAfterCue);
    }
    syncPanelInputs();
    applyDubbingVolume();
    if (!state.settings.dubbingEnabled || !state.settings.enabled) {
      stopNeuralDub(true);
    }
    updateNativeCaptionVisibility();
    updatePlayerToggleBtn();
  }

  function updateNativeCaptionVisibility() {
    if (!playerEl) return;
    const hasActiveSub =
      state.settings.enabled && (state.cues.length > 0 || Boolean(state.lastDomText));
    playerEl.classList.toggle('lt-hide-native-cc', hasActiveSub);
  }

  function refreshSavedHighlights() {
    if (!enLineEl) return;
    const spans = Array.from(enLineEl.querySelectorAll('.lt-word'));
    const savedIndexSet = new Set();

    // Check single words
    spans.forEach((span, idx) => {
      const norm = span.dataset.word || '';
      if (state.savedWords.has(norm)) savedIndexSet.add(idx);
    });

    // Check saved multi-word phrases
    for (const saved of state.savedWords) {
      if (!saved.includes(' ')) continue;
      const parts = saved.split(' ');
      for (let i = 0; i <= spans.length - parts.length; i++) {
        let match = true;
        for (let j = 0; j < parts.length; j++) {
          if ((spans[i + j].dataset.word || '') !== parts[j]) {
            match = false;
            break;
          }
        }
        if (match) {
          for (let j = 0; j < parts.length; j++) savedIndexSet.add(i + j);
        }
      }
    }

    spans.forEach((span, idx) => {
      span.classList.toggle('lt-word-saved', savedIndexSet.has(idx));
    });
  }

  // ---------- UI Construction ----------

  function updateSubtitleStatusUI() {
    const statusEl = settingsPanelEl?.querySelector('#lt-p-sub-status');
    if (!statusEl) return;
    if (state.cues.length > 0) {
      statusEl.textContent = t('subActive', { platform: PLATFORM.name, count: state.cues.length });
      statusEl.className = 'lt-sub-status ok';
    } else if (state.lastDomText) {
      statusEl.textContent = t('subLiveDom', { platform: PLATFORM.name });
      statusEl.className = 'lt-sub-status warn';
    } else {
      statusEl.textContent = t('subNone', { platform: PLATFORM.name });
      statusEl.className = 'lt-sub-status none';
    }
  }

  function showNoSubtitleToast() {
    if (state.cues.length > 0 || state.lastDomText) return;
    let toast = document.getElementById('lt-no-sub-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'lt-no-sub-toast';
      toast.className = 'lt-toast';
      document.body.appendChild(toast);
    }
    toast.textContent = t('noSubToast', { platform: PLATFORM.name });
    toast.classList.add('show');
    clearTimeout(toast.__t);
    toast.__t = setTimeout(() => toast.classList.remove('show'), 3800);
  }

  function ensureUI() {
    playerEl = PLATFORM.getPlayerContainer();
    videoEl = PLATFORM.getVideoElement();
    if (!playerEl || !videoEl) return false;

    const isFixedMode = playerEl === document.body;

    if (!overlayEl || !playerEl.contains(overlayEl)) {
      overlayEl = document.createElement('div');
      overlayEl.id = 'lt-subtitle-overlay';
      overlayEl.classList.toggle('lt-fixed-mode', isFixedMode);
      overlayEl.innerHTML = `
        <div class="lt-badge-row">
          <div class="lt-loop-badge lt-hidden" id="lt-loop-badge">${t('loopBadge')}</div>
          <div class="lt-autopause-badge lt-hidden" id="lt-autopause-badge">${t('autoPauseBadge')}</div>
        </div>
        <div class="lt-sub-box">
          <div class="lt-sub-en" id="lt-sub-en"></div>
          <div class="lt-sub-tr" id="lt-sub-tr"></div>
        </div>
      `;
      playerEl.appendChild(overlayEl);
      enLineEl = overlayEl.querySelector('#lt-sub-en');
      trLineEl = overlayEl.querySelector('#lt-sub-tr');
      autoPauseBadgeEl = overlayEl.querySelector('#lt-autopause-badge');
      loopBadgeEl = overlayEl.querySelector('#lt-loop-badge');

      overlayEl.addEventListener('mouseenter', () => {
        state.hoveringOverlay = true;
        clearTimeout(state.hideTimer);
        if (state.settings.autoPauseOnHover) {
          pauseVideoIfPlaying();
        }
      });

      overlayEl.addEventListener('mouseleave', () => {
        state.hoveringOverlay = false;
        scheduleHideTooltip();
      });

      // Drag-to-select multi-word phrases inside the English subtitle
      enLineEl.addEventListener('mouseup', (e) => {
        const sel = window.getSelection();
        const selectedText = (sel ? sel.toString() : '').replace(/\s+/g, ' ').trim();
        const wordCount = selectedText ? selectedText.split(/\s+/).length : 0;
        if (wordCount >= 2 && wordCount <= 7 && sel.rangeCount > 0) {
          e.stopPropagation();
          clearTimeout(state.hoverTimer);
          if (state.settings.autoPauseOnClick || state.settings.autoPauseOnHover) {
            pauseVideoIfPlaying();
          }
          const range = sel.getRangeAt(0);
          openWordTooltip(range, selectedText, true, []);
        }
      });
    }

    if (!tooltipEl || !playerEl.contains(tooltipEl)) {
      tooltipEl = document.createElement('div');
      tooltipEl.id = 'lt-word-tooltip';
      tooltipEl.className = `lt-tooltip lt-hidden${isFixedMode ? ' lt-fixed-mode' : ''}`;
      playerEl.appendChild(tooltipEl);

      tooltipEl.addEventListener('mouseenter', () => {
        state.hoveringTooltip = true;
        clearTimeout(state.hideTimer);
      });

      tooltipEl.addEventListener('mouseleave', () => {
        state.hoveringTooltip = false;
        scheduleHideTooltip();
      });

      tooltipEl.addEventListener('click', (e) => e.stopPropagation());
    }

    ensurePlayerToggleBtn();
    attachVideoRateSync();
    applySettingsToUI();
    return true;
  }

  function attachVideoRateSync() {
    if (!videoEl || videoEl.__ltRateBound) return;
    videoEl.__ltRateBound = true;

    videoEl.addEventListener('ratechange', () => {
      syncActiveDubPlaybackRate();
    });

    videoEl.addEventListener('pause', () => {
      if (!dubAudioEl.paused) dubAudioEl.pause();
    });

    videoEl.addEventListener('play', () => {
      if (state.settings.enabled && state.settings.dubbingEnabled && dubPlayingCueIdx >= 0 && dubAudioEl.paused && dubAudioEl.src) {
        syncActiveDubPlaybackRate();
        dubAudioEl.play().catch(() => {});
      }
    });
  }

  function ensurePlayerToggleBtn() {
    if (!PLATFORM.usesFloatingDock) {
      const controls = document.querySelector('.ytp-right-controls');
      if (controls) {
        if (!controls.querySelector('#lt-transcript-btn')) {
          const tBtn = document.createElement('button');
          tBtn.id = 'lt-transcript-btn';
          tBtn.className = 'ytp-button lt-player-btn';
          tBtn.title = 'GokturkSub Transkript Panelini Aç/Kapat';
          tBtn.innerHTML = `<span class="lt-btn-badge">≡</span>`;
          tBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            const next = !state.settings.showTranscript;
            state.settings.showTranscript = next;
            sendBg({ type: 'SAVE_SETTINGS', settings: { showTranscript: next } });
            applySettingsToUI();
            if (next) renderTranscriptList();
          });
          controls.insertBefore(tBtn, controls.firstChild);
        }
        if (!controls.querySelector('#lt-player-toggle')) {
          const btn = document.createElement('button');
          btn.id = 'lt-player-toggle';
          btn.className = 'ytp-button lt-player-btn';
          btn.title = 'GokturkSub Ayarları & Altyazı Stili';
          btn.innerHTML = `<span class="lt-btn-badge">GS</span>`;
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            toggleSettingsPanel();
          });
          controls.insertBefore(btn, controls.firstChild);
        }
      }
    } else {
      // Floating dock for Netflix, Prime Video, TikTok, Instagram
      let dock = document.getElementById('lt-floating-dock');
      if (!dock) {
        dock = document.createElement('div');
        dock.id = 'lt-floating-dock';
        dock.className = `lt-floating-dock lt-dock-${PLATFORM.dockPosition || 'bottom-right'}`;
        dock.innerHTML = `
          <button type="button" id="lt-player-toggle" class="lt-dock-btn" title="GokturkSub Ayarları">GS</button>
          <button type="button" id="lt-transcript-btn" class="lt-dock-btn" title="Canlı Transkript">≡</button>
        `;
        document.body.appendChild(dock);

        dock.querySelector('#lt-player-toggle').addEventListener('click', (e) => {
          e.stopPropagation();
          toggleSettingsPanel();
          if (state.panelOpen) showNoSubtitleToast();
        });
        dock.querySelector('#lt-transcript-btn').addEventListener('click', (e) => {
          e.stopPropagation();
          const next = !state.settings.showTranscript;
          state.settings.showTranscript = next;
          sendBg({ type: 'SAVE_SETTINGS', settings: { showTranscript: next } });
          applySettingsToUI();
          if (next) renderTranscriptList();
        });
      }
      dock.classList.toggle('lt-hidden', !videoEl);
    }

    ensureSettingsPanel();
    ensureTranscriptDrawer();
    updatePlayerToggleBtn();
  }

  function ensureTranscriptDrawer() {
    if (transcriptEl && document.body.contains(transcriptEl)) return;

    transcriptEl = document.createElement('aside');
    transcriptEl.id = 'lt-transcript-drawer';
    transcriptEl.className = 'lt-transcript-drawer lt-hidden';
    transcriptEl.innerHTML = `
      <div class="lt-tr-header">
        <div class="lt-tr-title">${t('transcriptTitle')}</div>
        <button type="button" class="lt-tr-close" id="lt-tr-close" title="${t('close')}">✕</button>
      </div>
      <div class="lt-tr-toolbar">
        <input type="search" id="lt-tr-search" class="lt-tr-search" placeholder="${t('transcriptSearchPlaceholder')}" />
        <label class="lt-tr-ap-pill" title="${t('transcriptAutoPauseTitle')}">
          <input type="checkbox" id="lt-tr-autopause" />
          <span>${t('transcriptAutoPause')}</span>
        </label>
      </div>
      <div class="lt-tr-list" id="lt-tr-list">
        <div class="lt-tr-empty">${t('transcriptWaiting')}</div>
      </div>
    `;
    document.body.appendChild(transcriptEl);

    transcriptListEl = transcriptEl.querySelector('#lt-tr-list');
    transcriptSearchEl = transcriptEl.querySelector('#lt-tr-search');

    transcriptEl.addEventListener('mouseenter', () => {
      state.hoveringTranscript = true;
    });
    transcriptEl.addEventListener('mouseleave', () => {
      state.hoveringTranscript = false;
    });
    transcriptEl.addEventListener('keydown', (e) => e.stopPropagation());

    transcriptEl.querySelector('#lt-tr-close')?.addEventListener('click', () => {
      state.settings.showTranscript = false;
      sendBg({ type: 'SAVE_SETTINGS', settings: { showTranscript: false } });
      applySettingsToUI();
    });

    transcriptEl.querySelector('#lt-tr-autopause')?.addEventListener('change', (e) => {
      const val = e.target.checked;
      state.settings.autoPauseAfterCue = val;
      state.lastAutoPausedCueIdx = -1;
      sendBg({ type: 'SAVE_SETTINGS', settings: { autoPauseAfterCue: val } });
      applySettingsToUI();
    });

    transcriptSearchEl?.addEventListener('input', () => {
      renderTranscriptList();
    });
  }

  function renderTranscriptList() {
    ensureTranscriptDrawer();
    if (!transcriptListEl) return;

    if (!state.cues.length) {
      transcriptListEl.innerHTML = `<div class="lt-tr-empty">${t('transcriptWaiting')}</div>`;
      return;
    }

    const q = (transcriptSearchEl?.value || '').toLowerCase().trim();
    const frag = document.createDocumentFragment();
    let count = 0;

    state.cues.forEach((cue, idx) => {
      if (q) {
        const hay = `${cue.text} ${cue.translation || ''}`.toLowerCase();
        if (!hay.includes(q)) return;
      }
      count++;
      const row = document.createElement('div');
      row.className = 'lt-tr-row';
      if (idx === state.activeCueIndex) row.classList.add('active');
      row.dataset.cueIdx = String(idx);
      row.innerHTML = `
        <span class="lt-tr-time">${formatTime(cue.start)}</span>
        <div class="lt-tr-texts">
          <div class="lt-tr-en">${escapeHtml(cue.text)}</div>
          <div class="lt-tr-tr" data-tr-idx="${idx}">${escapeHtml(cue.translation || '')}</div>
        </div>
      `;
      row.addEventListener('click', () => {
        if (!videoEl) return;
        state.lastAutoPausedCueIdx = -1;
        videoEl.currentTime = cue.start + 0.02;
        videoEl.play().catch(() => {});
        if (typeof cue.translation === 'undefined') {
          ensureBatchTranslated(idx);
        }
      });
      frag.appendChild(row);
    });

    transcriptListEl.innerHTML = '';
    if (count === 0) {
      transcriptListEl.innerHTML = `<div class="lt-tr-empty">${t('transcriptNoMatch')}</div>`;
    } else {
      transcriptListEl.appendChild(frag);
    }
  }

  function updateTranscriptActiveRow(idx) {
    if (!transcriptListEl || !state.settings.showTranscript) return;
    transcriptListEl.querySelectorAll('.lt-tr-row.active').forEach((el) => el.classList.remove('active'));
    if (idx < 0) return;
    const activeRow = transcriptListEl.querySelector(`.lt-tr-row[data-cue-idx="${idx}"]`);
    if (activeRow) {
      activeRow.classList.add('active');
      if (!state.hoveringTranscript) {
        activeRow.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
  }

  function updateTranscriptRowTranslation(cueIdx, trText) {
    if (!transcriptListEl) return;
    const trEl = transcriptListEl.querySelector(`[data-tr-idx="${cueIdx}"]`);
    if (trEl) trEl.textContent = trText || '';
  }

  function ensureSettingsPanel() {
    if (!playerEl) return;
    if (settingsPanelEl && playerEl.contains(settingsPanelEl)) return;

    settingsPanelEl = document.createElement('div');
    settingsPanelEl.id = 'lt-player-panel';
    const isFixed = playerEl === document.body;
    settingsPanelEl.className = `lt-panel lt-hidden${isFixed ? ' lt-fixed-mode' : ''}`;
    settingsPanelEl.innerHTML = `
      <div class="lt-panel-header">
        <div class="lt-panel-title">
          <span class="lt-panel-logo">G</span>
          <span>GokturkSub · ${escapeHtml(PLATFORM.name)}</span>
        </div>
        <label class="lt-switch" title="${t('toggleExtensionTitle')}">
          <input type="checkbox" id="lt-p-enabled" />
          <span class="lt-slider"></span>
        </label>
      </div>

      <div class="lt-panel-body">
        <div id="lt-p-sub-status" class="lt-sub-status none">${t('subChecking')}</div>
        <div class="lt-p-lang-row">
          <select id="lt-p-src-lang" class="lt-p-select">
            <option value="auto">${t('langAuto')}</option>
            <option value="en">${t('langEn')}</option>
            <option value="de">${t('langDe')}</option>
            <option value="es">${t('langEs')}</option>
            <option value="fr">${t('langFr')}</option>
            <option value="it">${t('langIt')}</option>
            <option value="ja">${t('langJa')}</option>
            <option value="ko">${t('langKo')}</option>
          </select>
          <span class="lt-p-arrow">→</span>
          <select id="lt-p-tgt-lang" class="lt-p-select">
            <option value="tr">${t('langTr')}</option>
            <option value="en">${t('langEn')}</option>
            <option value="de">${t('langDe')}</option>
            <option value="es">${t('langEs')}</option>
            <option value="fr">${t('langFr')}</option>
          </select>
        </div>

        <div class="lt-p-row">
          <span>${t('originalTop')}</span>
          <label class="lt-switch sm">
            <input type="checkbox" id="lt-p-original" />
            <span class="lt-slider"></span>
          </label>
        </div>

        <div class="lt-p-row">
          <span>${t('translatedBottom')}</span>
          <label class="lt-switch sm">
            <input type="checkbox" id="lt-p-turkish" />
            <span class="lt-slider"></span>
          </label>
        </div>

        <div class="lt-p-dub-box">
          <div class="lt-p-row">
            <span>${t('neuralDubbing')}</span>
            <label class="lt-switch sm">
              <input type="checkbox" id="lt-p-dubbing" />
              <span class="lt-slider"></span>
            </label>
          </div>
          <div class="lt-p-dub-meta">
            <select id="lt-p-dub-voice" class="lt-p-select">
              <option value="tr-TR-EmelNeural">👩 Emel (Neural)</option>
              <option value="tr-TR-AhmetNeural">👨 Ahmet (Neural)</option>
            </select>
            <span id="lt-p-dub-status" class="lt-dub-status">${t('dubChecking')}</span>
          </div>
        </div>

        <div class="lt-p-row">
          <span>${t('karaokeHighlight')}</span>
          <label class="lt-switch sm">
            <input type="checkbox" id="lt-p-karaoke" />
            <span class="lt-slider"></span>
          </label>
        </div>

        <div class="lt-p-row">
          <span>${t('hoverPause')}</span>
          <label class="lt-switch sm">
            <input type="checkbox" id="lt-p-autopause" />
            <span class="lt-slider"></span>
          </label>
        </div>

        <div class="lt-p-row">
          <span>${t('cueEndPause')}</span>
          <label class="lt-switch sm">
            <input type="checkbox" id="lt-p-autopause-cue" />
            <span class="lt-slider"></span>
          </label>
        </div>

        <div class="lt-p-row">
          <span>${t('rightTranscript')}</span>
          <label class="lt-switch sm">
            <input type="checkbox" id="lt-p-transcript" />
            <span class="lt-slider"></span>
          </label>
        </div>

        <div class="lt-p-divider"></div>

        <div class="lt-p-slider-group">
          <div class="lt-p-slider-head">
            <span>${t('enFontSize')}</span>
            <span id="lt-p-ensize-val" class="lt-p-val">22px</span>
          </div>
          <input type="range" id="lt-p-ensize" min="16" max="36" step="1" />
        </div>

        <div class="lt-p-slider-group">
          <div class="lt-p-slider-head">
            <span>${t('trFontSize')}</span>
            <span id="lt-p-trsize-val" class="lt-p-val">17px</span>
          </div>
          <input type="range" id="lt-p-trsize" min="12" max="30" step="1" />
        </div>

        <div class="lt-p-slider-group">
          <div class="lt-p-slider-head">
            <span>${t('bgOpacity')}</span>
            <span id="lt-p-opacity-val" class="lt-p-val">82%</span>
          </div>
          <input type="range" id="lt-p-opacity" min="0" max="95" step="5" />
        </div>

        <div class="lt-p-slider-group">
          <div class="lt-p-slider-head">
            <span>${t('verticalPos')}</span>
            <span id="lt-p-bottom-val" class="lt-p-val">66px</span>
          </div>
          <input type="range" id="lt-p-bottom" min="40" max="180" step="4" />
        </div>

        <div class="lt-p-theme-group">
          <span class="lt-p-theme-label">${t('colorTheme')}</span>
          <div class="lt-theme-swatches">
            <button type="button" class="lt-swatch" data-theme="default">
              <span style="background:#f8fafc"></span><span style="background:#38bdf8"></span>
            </button>
            <button type="button" class="lt-swatch" data-theme="amber">
              <span style="background:#f8fafc"></span><span style="background:#fbbf24"></span>
            </button>
            <button type="button" class="lt-swatch" data-theme="cinema">
              <span style="background:#fde047"></span><span style="background:#e2e8f0"></span>
            </button>
            <button type="button" class="lt-swatch" data-theme="neon">
              <span style="background:#f8fafc"></span><span style="background:#4ade80"></span>
            </button>
          </div>
        </div>

        <button type="button" id="lt-p-practice" class="lt-p-practice-btn">
          ${t('openPracticeShort')}
        </button>

        <div class="lt-p-shortcuts">
          <span><kbd>A</kbd> ${t('scPrev')}</span>
          <span><kbd>S</kbd> ${t('scRepeat')}</span>
          <span><kbd>D</kbd> ${t('scNext')}</span>
          <span><kbd>R</kbd> ${t('scLoop')}</span>
        </div>
      </div>
    `;

    playerEl.appendChild(settingsPanelEl);

    // Prevent clicks/keys inside panel from triggering YouTube player actions
    settingsPanelEl.addEventListener('click', (e) => e.stopPropagation());
    settingsPanelEl.addEventListener('mousedown', (e) => e.stopPropagation());
    settingsPanelEl.addEventListener('keydown', (e) => e.stopPropagation());

    const bindSetting = (id, eventName, getter) => {
      settingsPanelEl.querySelector(`#${id}`)?.addEventListener(eventName, (e) => {
        const patch = getter(e.target);
        state.settings = { ...state.settings, ...patch };
        applySettingsToUI();
        sendBg({ type: 'SAVE_SETTINGS', settings: patch });
      });
    };

    bindSetting('lt-p-enabled', 'change', (el) => ({ enabled: el.checked }));
    bindSetting('lt-p-original', 'change', (el) => ({ showOriginal: el.checked }));
    bindSetting('lt-p-turkish', 'change', (el) => ({ showTurkish: el.checked }));
    bindSetting('lt-p-src-lang', 'change', (el) => {
      resetCueTranslations();
      return { sourceLang: el.value };
    });
    bindSetting('lt-p-tgt-lang', 'change', (el) => {
      resetCueTranslations();
      return { targetLang: el.value };
    });
    bindSetting('lt-p-dubbing', 'change', (el) => {
      state.lastDubbedCueIdx = -1;
      if (el.checked) {
        refreshDubServerStatus();
        if (state.activeCueIndex >= 0) prebufferUpcomingDubs(state.activeCueIndex);
      } else {
        stopNeuralDub(true);
      }
      return { dubbingEnabled: el.checked };
    });
    bindSetting('lt-p-dub-voice', 'change', (el) => {
      state.lastDubbedCueIdx = -1;
      return { dubbingVoice: el.value };
    });
    bindSetting('lt-p-karaoke', 'change', (el) => ({ karaokeHighlight: el.checked }));
    bindSetting('lt-p-autopause', 'change', (el) => ({ autoPauseOnHover: el.checked }));
    bindSetting('lt-p-autopause-cue', 'change', (el) => {
      state.lastAutoPausedCueIdx = -1;
      return { autoPauseAfterCue: el.checked };
    });
    bindSetting('lt-p-transcript', 'change', (el) => {
      if (el.checked) setTimeout(renderTranscriptList, 30);
      return { showTranscript: el.checked };
    });
    bindSetting('lt-p-ensize', 'input', (el) => ({ fontSize: parseInt(el.value, 10) }));
    bindSetting('lt-p-trsize', 'input', (el) => ({ trFontSize: parseInt(el.value, 10) }));
    bindSetting('lt-p-opacity', 'input', (el) => ({ bgOpacity: parseInt(el.value, 10) }));
    bindSetting('lt-p-bottom', 'input', (el) => ({ bottomOffset: parseInt(el.value, 10) }));

    settingsPanelEl.querySelectorAll('.lt-swatch').forEach((btn) => {
      btn.addEventListener('click', () => {
        const theme = btn.dataset.theme;
        state.settings.colorTheme = theme;
        applySettingsToUI();
        sendBg({ type: 'SAVE_SETTINGS', settings: { colorTheme: theme } });
      });
    });

    settingsPanelEl.querySelector('#lt-p-practice')?.addEventListener('click', () => {
      sendBg({ type: 'OPEN_PRACTICE' });
      toggleSettingsPanel(false);
    });

    syncPanelInputs();
  }

  function syncPanelInputs() {
    if (!settingsPanelEl) return;
    const s = state.settings;
    const setChecked = (id, val) => {
      const el = settingsPanelEl.querySelector(`#${id}`);
      if (el) el.checked = Boolean(val);
    };
    const setVal = (id, valId, val, suffix) => {
      const el = settingsPanelEl.querySelector(`#${id}`);
      const lbl = settingsPanelEl.querySelector(`#${valId}`);
      if (el) el.value = String(val);
      if (lbl) lbl.textContent = `${val}${suffix}`;
    };

    setChecked('lt-p-enabled', s.enabled);
    setChecked('lt-p-original', s.showOriginal !== false);
    setChecked('lt-p-turkish', s.showTurkish);
    const srcSel = settingsPanelEl.querySelector('#lt-p-src-lang');
    if (srcSel) srcSel.value = s.sourceLang || 'auto';
    const tgtSel = settingsPanelEl.querySelector('#lt-p-tgt-lang');
    if (tgtSel) tgtSel.value = s.targetLang || 'tr';
    setChecked('lt-p-dubbing', s.dubbingEnabled);
    const voiceSel = settingsPanelEl.querySelector('#lt-p-dub-voice');
    if (voiceSel) voiceSel.value = s.dubbingVoice || 'tr-TR-EmelNeural';
    setChecked('lt-p-karaoke', s.karaokeHighlight ?? true);
    setChecked('lt-p-autopause', s.autoPauseOnHover);
    setChecked('lt-p-autopause-cue', s.autoPauseAfterCue);
    setChecked('lt-p-transcript', s.showTranscript);
    setVal('lt-p-ensize', 'lt-p-ensize-val', s.fontSize || 22, 'px');
    setVal('lt-p-trsize', 'lt-p-trsize-val', s.trFontSize || 17, 'px');
    setVal('lt-p-opacity', 'lt-p-opacity-val', s.bgOpacity ?? 82, '%');
    setVal('lt-p-bottom', 'lt-p-bottom-val', s.bottomOffset ?? 66, 'px');

    const activeTheme = s.colorTheme || 'default';
    settingsPanelEl.querySelectorAll('.lt-swatch').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.theme === activeTheme);
    });
  }

  function resetCueTranslations() {
    state.domTranslationCache.clear();
    state.cues.forEach((c) => {
      delete c.translation;
    });
    renderTranscriptList();
    if (state.activeCueIndex >= 0) {
      ensureBatchTranslated(state.activeCueIndex);
    }
  }

  function updateLoopBadge() {
    if (!loopBadgeEl) return;
    loopBadgeEl.classList.toggle('lt-hidden', state.loopCueIndex < 0);
  }

  function toggleSettingsPanel(forceState) {
    ensureSettingsPanel();
    if (!settingsPanelEl) return;
    state.panelOpen = typeof forceState === 'boolean' ? forceState : !state.panelOpen;
    settingsPanelEl.classList.toggle('lt-hidden', !state.panelOpen);
    if (state.panelOpen) {
      syncPanelInputs();
      updateSubtitleStatusUI();
      refreshDubServerStatus();
    }
  }

  function updatePlayerToggleBtn() {
    const btn = document.querySelector('#lt-player-toggle');
    if (btn) btn.classList.toggle('lt-btn-on', Boolean(state.settings.enabled));
    const tBtn = document.querySelector('#lt-transcript-btn');
    if (tBtn) tBtn.classList.toggle('lt-btn-on', Boolean(state.settings.showTranscript));
  }

  // ---------- Rendering Subtitles ----------

  function renderSubtitle(enText, trText) {
    if (!ensureUI()) return;

    const cleanEn = (enText || '').trim();
    if (!cleanEn) {
      overlayEl.classList.add('lt-empty');
      enLineEl.innerHTML = '';
      trLineEl.textContent = '';
      return;
    }

    overlayEl.classList.remove('lt-empty');
    state.currentContextEn = cleanEn;
    state.currentContextTr = trText || '';

    // Tokenize into words and non-word punctuation/spaces
    const tokens = cleanEn.split(/([a-zA-Z0-9']+)/g);
    const frag = document.createDocumentFragment();
    currentWordList = [];
    let wordIdxCounter = 0;

    for (const token of tokens) {
      if (!token) continue;
      if (/^[a-zA-Z0-9']+$/.test(token)) {
        const norm = normalizeWord(token);
        const myIdx = wordIdxCounter++;
        currentWordList.push(norm);

        const span = document.createElement('span');
        span.className = 'lt-word';
        span.dataset.word = norm;
        span.dataset.idx = String(myIdx);
        span.textContent = token;

        span.addEventListener('mouseenter', () => {
          clearTimeout(state.hoverTimer);
          clearTimeout(state.hideTimer);
          if (state.tooltipPinned) return;
          state.hoverTimer = setTimeout(() => {
            const candidates = getPhraseCandidatesForIndex(myIdx);
            openWordTooltip(span, token, false, candidates);
          }, 180);
        });

        span.addEventListener('mouseleave', () => {
          clearTimeout(state.hoverTimer);
        });

        span.addEventListener('click', (e) => {
          // If user just finished dragging a multi-word selection, let mouseup handle it
          const selText = (window.getSelection()?.toString() || '').trim();
          if (selText.includes(' ')) return;

          e.stopPropagation();
          e.preventDefault();
          clearTimeout(state.hoverTimer);
          if (state.settings.autoPauseOnClick) {
            pauseVideoIfPlaying();
          }
          const candidates = getPhraseCandidatesForIndex(myIdx);
          openWordTooltip(span, token, true, candidates);
        });

        frag.appendChild(span);
      } else {
        frag.appendChild(document.createTextNode(token));
      }
    }

    enLineEl.innerHTML = '';
    enLineEl.appendChild(frag);
    refreshSavedHighlights();
    state.lastSpokenEnIdx = -1;
    state.lastSpokenTrIdx = -1;
    renderTurkishWords(trText || '');
    updateNativeCaptionVisibility();
  }

  function renderTurkishWords(trText) {
    if (!trLineEl) return;
    state.currentContextTr = trText || '';
    const cleanTr = (trText || '').trim();
    if (!cleanTr) {
      trLineEl.innerHTML = '';
      return;
    }

    const parts = cleanTr.split(/(\s+)/);
    const frag = document.createDocumentFragment();
    for (const part of parts) {
      if (!part) continue;
      if (/^\s+$/.test(part)) {
        frag.appendChild(document.createTextNode(part));
      } else {
        const span = document.createElement('span');
        span.className = 'lt-tr-word';
        span.textContent = part;
        frag.appendChild(span);
      }
    }
    trLineEl.innerHTML = '';
    trLineEl.appendChild(frag);
    state.lastSpokenTrIdx = -1;
  }

  function updateTurkishOnly(trText) {
    renderTurkishWords(trText);
  }

  function pickWeightedWordIndex(spans, progress) {
    if (!spans.length) return -1;
    const clamped = Math.max(0, Math.min(0.9999, progress));
    let totalWeight = 0;
    const weights = spans.map((s) => {
      const w = Math.max(2, (s.textContent || '').length);
      totalWeight += w;
      return w;
    });
    let target = clamped * totalWeight;
    for (let i = 0; i < weights.length; i++) {
      target -= weights[i];
      if (target <= 0) return i;
    }
    return spans.length - 1;
  }

  function applyKaraokeClasses(spans, activeIdx) {
    for (let i = 0; i < spans.length; i++) {
      const el = spans[i];
      el.classList.toggle('lt-spoken-active', i === activeIdx);
      el.classList.toggle('lt-spoken-past', activeIdx >= 0 && i < activeIdx);
    }
  }

  function updateKaraokeHighlight(cue, currentTime) {
    if (!enLineEl || !trLineEl) return;
    if (!state.settings.karaokeHighlight) {
      if (state.lastSpokenEnIdx !== -1 || state.lastSpokenTrIdx !== -1) {
        applyKaraokeClasses(enLineEl.querySelectorAll('.lt-word'), -1);
        applyKaraokeClasses(trLineEl.querySelectorAll('.lt-tr-word'), -1);
        state.lastSpokenEnIdx = -1;
        state.lastSpokenTrIdx = -1;
      }
      return;
    }

    const enSpans = enLineEl.querySelectorAll('.lt-word');
    const trSpans = trLineEl.querySelectorAll('.lt-tr-word');
    if (!enSpans.length) return;

    const duration = Math.max(0.25, cue.end - cue.start);
    const linearProgress = Math.max(0, Math.min(1, (currentTime - cue.start) / duration));

    let enIdx = -1;
    let effectiveProgress = linearProgress;

    if (Array.isArray(cue.wordTimings) && cue.wordTimings.length === enSpans.length) {
      for (let i = 0; i < cue.wordTimings.length; i++) {
        if (currentTime >= cue.wordTimings[i] - 0.04) {
          enIdx = i;
        } else {
          break;
        }
      }
      if (enIdx < 0) enIdx = 0;
      effectiveProgress = (enIdx + 0.5) / enSpans.length;
    } else {
      enIdx = pickWeightedWordIndex(Array.from(enSpans), linearProgress);
    }

    if (enIdx !== state.lastSpokenEnIdx) {
      state.lastSpokenEnIdx = enIdx;
      applyKaraokeClasses(enSpans, enIdx);
    }

    if (trSpans.length > 0) {
      const trIdx = pickWeightedWordIndex(Array.from(trSpans), effectiveProgress);
      if (trIdx !== state.lastSpokenTrIdx) {
        state.lastSpokenTrIdx = trIdx;
        applyKaraokeClasses(trSpans, trIdx);
      }
    }
  }

  // ---------- Word Tooltip ----------

  function scheduleHideTooltip() {
    clearTimeout(state.hideTimer);
    if (state.tooltipPinned) return;
    state.hideTimer = setTimeout(() => {
      if (!state.hoveringOverlay && !state.hoveringTooltip && !state.tooltipPinned) {
        hideTooltip();
        resumeVideoIfPausedByUs();
      }
    }, 220);
  }

  function hideTooltip() {
    state.tooltipPinned = false;
    if (tooltipEl) {
      tooltipEl.classList.add('lt-hidden');
    }
    if (enLineEl) {
      enLineEl.querySelectorAll('.lt-word-active').forEach((el) => el.classList.remove('lt-word-active'));
    }
  }

  function positionTooltip(targetEl) {
    if (!tooltipEl || !playerEl || !targetEl) return;
    const playerRect = playerEl.getBoundingClientRect();
    const wordRect = targetEl.getBoundingClientRect();

    tooltipEl.classList.remove('lt-hidden');
    const tipRect = tooltipEl.getBoundingClientRect();

    let left = wordRect.left - playerRect.left + wordRect.width / 2 - tipRect.width / 2;
    left = Math.max(12, Math.min(left, playerRect.width - tipRect.width - 12));

    let top = wordRect.top - playerRect.top - tipRect.height - 12;
    if (top < 12) {
      top = wordRect.bottom - playerRect.top + 12;
    }

    tooltipEl.style.left = `${Math.round(left)}px`;
    tooltipEl.style.top = `${Math.round(top)}px`;
  }

  async function openWordTooltip(targetElOrRange, rawWord, pin, phraseCandidates = []) {
    if (!tooltipEl) return;
    state.tooltipPinned = pin;

    enLineEl?.querySelectorAll('.lt-word-active').forEach((el) => el.classList.remove('lt-word-active'));
    if (targetElOrRange instanceof Element) {
      targetElOrRange.classList.add('lt-word-active');
    }

    tooltipEl.innerHTML = `
      <div class="lt-tip-loading">
        <span class="lt-tip-word-title">${escapeHtml(rawWord)}</span>
        <span class="lt-tip-spinner">${t('translating')}</span>
      </div>
    `;
    positionTooltip(targetElOrRange);

    const res = await sendBg({
      type: 'LOOKUP_WORD',
      word: rawWord,
      targetLang: state.settings.targetLang || 'tr',
      phraseCandidates
    });

    if (!res?.ok || !res.data) {
      tooltipEl.innerHTML = `<div class="lt-tip-error">${t('translateError')}</div>`;
      positionTooltip(targetElOrRange);
      return;
    }

    const data = res.data;
    const isSaved = state.savedWords.has(data.word) || res.isSaved;
    state.currentWordData = data;

    const phrasesHtml = (data.suggestedPhrases || [])
      .map((p, i) => {
        const pSaved = state.savedWords.has(p.phrase) || p.isSaved;
        return `
          <div class="lt-phrase-chip" data-phrase-idx="${i}">
            <div class="lt-phrase-info">
              <span class="lt-phrase-en">${escapeHtml(p.phrase)}</span>
              <span class="lt-phrase-arrow">→</span>
              <span class="lt-phrase-tr">${escapeHtml(p.translation)}</span>
            </div>
            <button class="lt-phrase-quick-save ${pSaved ? 'saved' : ''}" data-phrase-save="${i}" title="${pSaved ? t('savedTitle') : t('savePhraseQuickTitle')}">
              ${pSaved ? '★' : '+'}
            </button>
          </div>
        `;
      })
      .join('');

    const defsHtml = (data.definitions || [])
      .slice(0, 3)
      .map(
        (d) => `
        <div class="lt-tip-def-row">
          <span class="lt-tip-pos">${escapeHtml(d.pos)}</span>
          <span class="lt-tip-terms">${escapeHtml(d.terms.join(', '))}</span>
        </div>`
      )
      .join('');

    const examplesHtml = (data.examples || [])
      .slice(0, 2)
      .map(
        (ex) => `
        <div class="lt-tip-ex-item">
          <div class="lt-tip-ex-en">“${highlightTargetInExample(ex.en, data.word)}”</div>
          ${ex.tr ? `<div class="lt-tip-ex-tr">${escapeHtml(ex.tr)}</div>` : ''}
        </div>`
      )
      .join('');

    tooltipEl.innerHTML = `
      <div class="lt-tip-header">
        <div class="lt-tip-title-group">
          <div class="lt-tip-title-row">
            <span class="lt-tip-word-title">${escapeHtml(data.word)}</span>
            ${data.isPhrase ? `<span class="lt-tip-phrase-badge">${t('phraseBadge')}</span>` : ''}
          </div>
          ${data.phonetic ? `<span class="lt-tip-phonetic">${escapeHtml(data.phonetic)}</span>` : ''}
        </div>
        <div class="lt-tip-actions">
          <button class="lt-tip-icon-btn" id="lt-btn-speak" title="${t('pronounceTitle')}">🔊</button>
          <button class="lt-tip-close-btn" id="lt-btn-close" title="${t('close')}">✕</button>
        </div>
      </div>

      <div class="lt-tip-translation">${escapeHtml(data.translation)}</div>

      ${
        phrasesHtml
          ? `<div class="lt-tip-section">
               <div class="lt-tip-sec-label">${t('contextPhraseLabel')}</div>
               <div class="lt-phrase-list">${phrasesHtml}</div>
             </div>`
          : ''
      }

      ${defsHtml ? `<div class="lt-tip-defs">${defsHtml}</div>` : ''}

      ${
        examplesHtml
          ? `<div class="lt-tip-section">
               <div class="lt-tip-sec-label">${t('examplesLabel')}</div>
               <div class="lt-tip-ex-list">${examplesHtml}</div>
             </div>`
          : ''
      }

      <div class="lt-tip-footer">
        <button class="lt-tip-save-btn ${isSaved ? 'saved' : ''}" id="lt-btn-save">
          ${isSaved ? t('savedBtn') : data.isPhrase ? t('savePhraseBtn') : t('saveWordBtn')}
        </button>
        ${!data.isPhrase ? `<div class="lt-tip-drag-hint">${t('dragHint')}</div>` : ''}
      </div>
    `;

    positionTooltip(targetElOrRange);

    tooltipEl.querySelector('#lt-btn-speak')?.addEventListener('click', (e) => {
      e.stopPropagation();
      speakWord(data.word, data.audio);
    });

    tooltipEl.querySelector('#lt-btn-close')?.addEventListener('click', (e) => {
      e.stopPropagation();
      hideTooltip();
      resumeVideoIfPausedByUs();
    });

    // Clicking a suggested phrase switches the tooltip to that full phrase
    tooltipEl.querySelectorAll('.lt-phrase-chip').forEach((chip) => {
      chip.addEventListener('click', (e) => {
        if (e.target.closest('.lt-phrase-quick-save')) return;
        e.stopPropagation();
        const idx = parseInt(chip.dataset.phraseIdx, 10);
        const p = data.suggestedPhrases?.[idx];
        if (p) {
          openWordTooltip(targetElOrRange, p.phrase, true, []);
        }
      });
    });

    // Quick-save button directly on a suggested phrase chip
    tooltipEl.querySelectorAll('.lt-phrase-quick-save').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const idx = parseInt(btn.dataset.phraseSave, 10);
        const p = data.suggestedPhrases?.[idx];
        if (!p) return;

        if (state.savedWords.has(p.phrase)) {
          await sendBg({ type: 'REMOVE_WORD', word: p.phrase });
          state.savedWords.delete(p.phrase);
          btn.classList.remove('saved');
          btn.textContent = '+';
        } else {
          await sendBg({
            type: 'SAVE_WORD',
            payload: {
              word: p.phrase,
              translation: p.translation,
              contextSentence: state.currentContextEn,
              contextTranslation: state.currentContextTr,
              videoTitle: getVideoTitle(),
              videoUrl: getVideoUrlWithTimestamp()
            }
          });
          state.savedWords.add(p.phrase);
          btn.classList.add('saved');
          btn.textContent = '★';
        }
        refreshSavedHighlights();
      });
    });

    const saveBtn = tooltipEl.querySelector('#lt-btn-save');
    saveBtn?.addEventListener('click', async (e) => {
      e.stopPropagation();
      const currentlySaved = state.savedWords.has(data.word);
      if (currentlySaved) {
        await sendBg({ type: 'REMOVE_WORD', word: data.word });
        state.savedWords.delete(data.word);
        saveBtn.classList.remove('saved');
        saveBtn.textContent = data.isPhrase ? t('savePhraseBtn') : t('saveWordBtn');
      } else {
        await sendBg({
          type: 'SAVE_WORD',
          payload: {
            word: data.word,
            translation: data.translation,
            definitions: data.definitions,
            examples: data.examples || [],
            phonetic: data.phonetic,
            audio: data.audio,
            englishDef: data.englishDef,
            contextSentence: state.currentContextEn,
            contextTranslation: state.currentContextTr,
            videoTitle: getVideoTitle(),
            videoUrl: getVideoUrlWithTimestamp()
          }
        });
        state.savedWords.add(data.word);
        saveBtn.classList.add('saved');
        saveBtn.textContent = t('savedBtn');
      }
      refreshSavedHighlights();
    });
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // Close pinned tooltip or settings panel if user clicks outside
  document.addEventListener('click', (e) => {
    if (state.panelOpen && settingsPanelEl && !settingsPanelEl.contains(e.target) && !e.target.closest('#lt-player-toggle')) {
      toggleSettingsPanel(false);
    }
    if (!state.tooltipPinned) return;
    if (tooltipEl && tooltipEl.contains(e.target)) return;
    if (overlayEl && overlayEl.contains(e.target)) return;
    hideTooltip();
    resumeVideoIfPausedByUs();
  });

  // ---------- Subtitle Sync (Primary: Intercepted Cues) ----------

  async function ensureBatchTranslated(startIndex) {
    if (state.translatingBatch || !state.cues.length) return;
    const windowSize = 12;
    const from = Math.max(0, startIndex);
    const to = Math.min(state.cues.length, from + windowSize);

    const indicesToTranslate = [];
    const textsToTranslate = [];
    for (let i = from; i < to; i++) {
      if (typeof state.cues[i].translation === 'undefined') {
        indicesToTranslate.push(i);
        textsToTranslate.push(state.cues[i].text);
      }
    }
    if (!indicesToTranslate.length) return;

    state.translatingBatch = true;
    try {
      const res = await sendBg({
        type: 'TRANSLATE_BATCH',
        texts: textsToTranslate,
        sourceLang: state.settings.sourceLang || 'en',
        targetLang: state.settings.targetLang || 'tr'
      });
      if (res?.ok && Array.isArray(res.translations)) {
        indicesToTranslate.forEach((cueIdx, j) => {
          if (state.cues[cueIdx]) {
            state.cues[cueIdx].translation = res.translations[j] || '';
            updateTranscriptRowTranslation(cueIdx, state.cues[cueIdx].translation);
            if (cueIdx === state.activeCueIndex) {
              updateTurkishOnly(state.cues[cueIdx].translation);
              if (state.settings.dubbingEnabled && state.lastDubbedCueIdx !== cueIdx) {
                playNeuralDubForCue(cueIdx);
              }
            }
          }
        });
        if (state.settings.dubbingEnabled && state.activeCueIndex >= 0) {
          prebufferUpcomingDubs(state.activeCueIndex);
        }
      }
    } finally {
      state.translatingBatch = false;
    }
  }

  function findCueIndexAt(timeSec) {
    const cues = state.cues;
    if (!cues.length) return -1;
    // Fast check around last active index
    if (state.activeCueIndex >= 0 && state.activeCueIndex < cues.length) {
      const curr = cues[state.activeCueIndex];
      if (timeSec >= curr.start && timeSec <= curr.end) return state.activeCueIndex;
      const next = cues[state.activeCueIndex + 1];
      if (next && timeSec >= next.start && timeSec <= next.end) return state.activeCueIndex + 1;
    }
    // Binary search
    let lo = 0;
    let hi = cues.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (timeSec < cues[mid].start) {
        hi = mid - 1;
      } else if (timeSec > cues[mid].end) {
        lo = mid + 1;
      } else {
        return mid;
      }
    }
    return -1;
  }

  function syncLoop() {
    if (state.settings.enabled && state.cues.length > 0 && videoEl) {
      const t = videoEl.currentTime;

      // Detect manual seek (> 2.2s jump) -> cancel stale dubbing queue & loop immediately
      if (Math.abs(t - lastVideoTimeForSeek) > 2.2) {
        stopNeuralDub(false);
        state.lastDubbedCueIdx = -1;
        if (state.loopCueIndex >= 0) {
          const lc = state.cues[state.loopCueIndex];
          if (!lc || t < lc.start - 0.5 || t > lc.end + 0.5) {
            state.loopCueIndex = -1;
            updateLoopBadge();
          }
        }
      }
      lastVideoTimeForSeek = t;

      // Sentence Loop Mode (R key)
      if (state.loopCueIndex >= 0 && state.cues[state.loopCueIndex] && !videoEl.paused) {
        const loopCue = state.cues[state.loopCueIndex];
        if (t >= loopCue.end - 0.06) {
          videoEl.currentTime = loopCue.start + 0.02;
          lastVideoTimeForSeek = loopCue.start + 0.02;
          state.lastDubbedCueIdx = -1;
          if (state.settings.dubbingEnabled && loopCue.translation) {
            playNeuralDubForCue(state.loopCueIndex);
          }
          syncRaf = requestAnimationFrame(syncLoop);
          return;
        }
      }

      const idx = findCueIndexAt(t);
      if (idx !== state.activeCueIndex) {
        state.activeCueIndex = idx;
        updateTranscriptActiveRow(idx);
        if (autoPauseBadgeEl) autoPauseBadgeEl.classList.add('lt-hidden');
        if (idx >= 0) {
          const cue = state.cues[idx];
          renderSubtitle(cue.text, cue.translation || '');
          if (cue.translation && state.settings.dubbingEnabled && state.lastDubbedCueIdx !== idx) {
            playNeuralDubForCue(idx);
          }
          if (typeof cue.translation === 'undefined') {
            ensureBatchTranslated(idx);
          } else if (idx + 3 < state.cues.length && typeof state.cues[idx + 3].translation === 'undefined') {
            ensureBatchTranslated(idx + 3);
          }
        } else if (!state.tooltipPinned && !state.hoveringOverlay) {
          renderSubtitle('', '');
        }
      }
      if (videoEl.paused && !dubAudioEl.paused) {
        dubAudioEl.pause();
      }
      if (state.activeCueIndex >= 0 && state.cues[state.activeCueIndex]) {
        const activeCue = state.cues[state.activeCueIndex];
        updateKaraokeHighlight(activeCue, t);

        // Auto-pause at the end of each subtitle cue (Shadowing / Waiting mode)
        if (
          state.settings.autoPauseAfterCue &&
          !videoEl.paused &&
          state.lastAutoPausedCueIdx !== state.activeCueIndex &&
          t >= activeCue.end - 0.08
        ) {
          state.lastAutoPausedCueIdx = state.activeCueIndex;
          videoEl.pause();
          if (autoPauseBadgeEl) autoPauseBadgeEl.classList.remove('lt-hidden');
        } else if (!videoEl.paused && autoPauseBadgeEl && !autoPauseBadgeEl.classList.contains('lt-hidden')) {
          autoPauseBadgeEl.classList.add('lt-hidden');
        }
      }
    }
    syncRaf = requestAnimationFrame(syncLoop);
  }

  // ---------- Fallback: Live YouTube DOM Caption Observer ----------

  function startDomCaptionObserver() {
    if (domObserver) domObserver.disconnect();
    const container = PLATFORM.getPlayerContainer() || document.body;
    if (!container) return;

    domObserver = new MutationObserver(() => {
      if (!state.settings.enabled) return;
      // Only use DOM fallback if we don't have intercepted timedtext cues
      if (state.cues.length > 0) return;

      const text = PLATFORM.getNativeCaptionText(container);

      if (text === state.lastDomText) return;
      state.lastDomText = text;
      updateSubtitleStatusUI();

      if (!text) {
        if (!state.tooltipPinned && !state.hoveringOverlay) {
          renderSubtitle('', '');
        }
        return;
      }

      const cached = state.domTranslationCache.get(text);
      renderSubtitle(text, cached || '');

      if (!cached && state.settings.showTurkish) {
        sendBg({
          type: 'TRANSLATE_SENTENCE',
          text,
          sourceLang: 'auto',
          targetLang: state.settings.targetLang || 'tr'
        }).then((res) => {
          if (res?.ok && res.translation) {
            state.domTranslationCache.set(text, res.translation);
            if (state.lastDomText === text) {
              updateTurkishOnly(res.translation);
            }
          }
        });
      }
    });

    domObserver.observe(container, {
      childList: true,
      subtree: true,
      characterData: true
    });
  }

  // ---------- Listen for Intercepted Subtitles from injected.js ----------

  window.addEventListener('message', (event) => {
    if (event.source !== window) return;
    if (event.data?.source !== 'LINGUATUBE_INJECTED') return;

    if (event.data.type === 'SUBTITLES_LOADED') {
      const currentVid = getVideoId();
      if (PLATFORM.id === 'youtube' && event.data.videoId && currentVid && `yt:${event.data.videoId}` !== currentVid) {
        return;
      }

      state.cues = event.data.cues || [];
      state.activeCueIndex = -1;
      state.lastAutoPausedCueIdx = -1;
      if (state.cues.length > 0) {
        ensureUI();
        renderTranscriptList();
        updateSubtitleStatusUI();
        const startIdx = videoEl ? Math.max(0, findCueIndexAt(videoEl.currentTime)) : 0;
        ensureBatchTranslated(startIdx);
        updateNativeCaptionVisibility();
      }
    }
  });

  // ---------- Keyboard Shortcuts (A: prev, S: repeat, D: next) ----------

  document.addEventListener('keydown', (e) => {
    if (!state.settings.enabled || !videoEl || !state.cues.length) return;
    const tag = (e.target?.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || e.target?.isContentEditable) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    const key = e.key.toLowerCase();
    if (key !== 'a' && key !== 's' && key !== 'd' && key !== 'r') return;

    const t = videoEl.currentTime;
    let idx = state.activeCueIndex;
    if (idx < 0) {
      // Find nearest cue before current time
      idx = state.cues.findIndex((c) => c.start > t) - 1;
      if (idx < 0) idx = 0;
    }

    if (key === 'a') {
      state.loopCueIndex = -1;
      updateLoopBadge();
      const prevIdx = Math.max(0, idx - 1);
      videoEl.currentTime = state.cues[prevIdx].start + 0.02;
      e.preventDefault();
    } else if (key === 's') {
      videoEl.currentTime = state.cues[idx].start + 0.02;
      e.preventDefault();
    } else if (key === 'd') {
      state.loopCueIndex = -1;
      updateLoopBadge();
      const nextIdx = Math.min(state.cues.length - 1, idx + 1);
      videoEl.currentTime = state.cues[nextIdx].start + 0.02;
      e.preventDefault();
    } else if (key === 'r') {
      state.loopCueIndex = state.loopCueIndex === idx ? -1 : idx;
      updateLoopBadge();
      if (state.loopCueIndex >= 0) {
        videoEl.currentTime = state.cues[idx].start + 0.02;
        videoEl.play().catch(() => {});
      }
      e.preventDefault();
    }
  });

  // ---------- Navigation & Lifecycle ----------

  function tryReadHtml5TextTracks() {
    if (!videoEl || state.cues.length > 0 || !videoEl.textTracks) return;
    for (const track of Array.from(videoEl.textTracks)) {
      if (track.kind !== 'captions' && track.kind !== 'subtitles') continue;
      if (track.mode === 'disabled') track.mode = 'hidden';
      if (track.cues && track.cues.length > 0) {
        const extracted = Array.from(track.cues)
          .map((c) => ({
            start: c.startTime,
            end: c.endTime,
            text: (c.text || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
          }))
          .filter((c) => c.text && c.end > c.start);
        if (extracted.length > 0) {
          state.cues = extracted;
          state.activeCueIndex = -1;
          renderTranscriptList();
          updateSubtitleStatusUI();
          ensureBatchTranslated(0);
          return;
        }
      }
    }
  }

  function onVideoNavigate() {
    const vid = getVideoId();
    if (vid !== state.videoId) {
      state.videoId = vid;
      state.cues = [];
      state.activeCueIndex = -1;
      state.lastAutoPausedCueIdx = -1;
      state.lastDomText = '';
      stopNeuralDub(false);
      hideTooltip();
      if (overlayEl) {
        overlayEl.classList.add('lt-empty');
      }
      updateSubtitleStatusUI();
    }

    if (vid) {
      setTimeout(() => {
        ensureUI();
        startDomCaptionObserver();
        tryReadHtml5TextTracks();
        updateSubtitleStatusUI();
        if (PLATFORM.id === 'youtube' && state.cues.length === 0) {
          window.postMessage({ source: 'LINGUATUBE_CONTENT', type: 'NUDGE_CAPTIONS' }, '*');
        }
      }, 900);
    }
  }

  window.addEventListener('yt-navigate-finish', onVideoNavigate);

  // SPA & feed navigation watcher for Netflix, Prime Video, TikTok, Instagram
  if (PLATFORM.id !== 'youtube') {
    setInterval(() => {
      const vid = getVideoId();
      if (vid !== state.videoId) {
        onVideoNavigate();
      } else if (vid) {
        const currentVidEl = PLATFORM.getVideoElement();
        if (currentVidEl && currentVidEl !== videoEl) {
          ensureUI();
        }
        tryReadHtml5TextTracks();
      }
    }, 1200);
  }

  // Boot
  loadInitialState().then(() => {
    onVideoNavigate();
    if (!syncRaf) syncRaf = requestAnimationFrame(syncLoop);
  });
})();
