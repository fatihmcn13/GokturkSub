// GokturkSub Popup Script
const { t, setLang, applyDomTranslations } = window.GokturkI18n;

function sendBg(msg) {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage(msg, (res) => resolve(res || { ok: false }));
  });
}

function speakWord(word, audioUrl) {
  if (audioUrl) {
    new Audio(audioUrl).play().catch(() => tts(word));
  } else {
    tts(word);
  }
}

function tts(text) {
  if (!window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'en-US';
  u.rate = 0.92;
  window.speechSynthesis.speak(u);
}

async function init() {
  const toggleEnabled = document.getElementById('toggle-enabled');
  const selectUiLang = document.getElementById('select-uilang');
  const toggleOriginal = document.getElementById('toggle-original');
  const toggleTurkish = document.getElementById('toggle-turkish');
  const toggleAutopause = document.getElementById('toggle-autopause');
  const toggleAutopauseCue = document.getElementById('toggle-autopause-cue');
  const toggleTranscript = document.getElementById('toggle-transcript');
  const rangeFontSize = document.getElementById('range-fontsize');
  const fontSizeVal = document.getElementById('font-size-val');
  const btnOpenPractice = document.getElementById('btn-open-practice');

  const [settingsRes, wordsRes, statsRes] = await Promise.all([
    sendBg({ type: 'GET_SETTINGS' }),
    sendBg({ type: 'GET_WORDS' }),
    sendBg({ type: 'GET_STATS' })
  ]);

  if (settingsRes?.ok && settingsRes.settings) {
    const s = settingsRes.settings;
    setLang(s.uiLang || 'auto');
    applyDomTranslations(document);
    selectUiLang.value = s.uiLang || 'auto';
    toggleEnabled.checked = Boolean(s.enabled);
    toggleOriginal.checked = s.showOriginal !== false;
    toggleTurkish.checked = Boolean(s.showTurkish);
    toggleAutopause.checked = Boolean(s.autoPauseOnHover);
    toggleAutopauseCue.checked = Boolean(s.autoPauseAfterCue);
    toggleTranscript.checked = Boolean(s.showTranscript);
    rangeFontSize.value = s.fontSize || 22;
    fontSizeVal.textContent = `${s.fontSize || 22}px`;
  } else {
    applyDomTranslations(document);
  }

  const vocab = wordsRes?.ok && Array.isArray(wordsRes.vocab) ? wordsRes.vocab : [];
  const stats = statsRes?.ok && statsRes.stats ? statsRes.stats : { streakDays: 0 };
  renderStats(vocab, stats);
  renderRecent(vocab);

  selectUiLang.addEventListener('change', () => {
    const val = selectUiLang.value;
    setLang(val);
    applyDomTranslations(document);
    sendBg({ type: 'SAVE_SETTINGS', settings: { uiLang: val } });
  });

  toggleEnabled.addEventListener('change', () => {
    sendBg({ type: 'SAVE_SETTINGS', settings: { enabled: toggleEnabled.checked } });
  });

  toggleOriginal.addEventListener('change', () => {
    sendBg({ type: 'SAVE_SETTINGS', settings: { showOriginal: toggleOriginal.checked } });
  });

  toggleTurkish.addEventListener('change', () => {
    sendBg({ type: 'SAVE_SETTINGS', settings: { showTurkish: toggleTurkish.checked } });
  });

  toggleAutopause.addEventListener('change', () => {
    sendBg({ type: 'SAVE_SETTINGS', settings: { autoPauseOnHover: toggleAutopause.checked } });
  });

  toggleAutopauseCue.addEventListener('change', () => {
    sendBg({ type: 'SAVE_SETTINGS', settings: { autoPauseAfterCue: toggleAutopauseCue.checked } });
  });

  toggleTranscript.addEventListener('change', () => {
    sendBg({ type: 'SAVE_SETTINGS', settings: { showTranscript: toggleTranscript.checked } });
  });

  rangeFontSize.addEventListener('input', () => {
    const val = parseInt(rangeFontSize.value, 10);
    fontSizeVal.textContent = `${val}px`;
    sendBg({ type: 'SAVE_SETTINGS', settings: { fontSize: val } });
  });

  btnOpenPractice.addEventListener('click', () => {
    sendBg({ type: 'OPEN_PRACTICE' });
  });
}

function renderStats(vocab, stats) {
  const now = Date.now();
  const total = vocab.length;
  const due = vocab.filter((w) => !w.nextReviewAt || w.nextReviewAt <= now).length;

  document.getElementById('stat-total').textContent = total;
  document.getElementById('stat-due').textContent = due;
  document.getElementById('stat-streak').textContent = `🔥 ${stats.streakDays || 0}`;
}

function renderRecent(vocab) {
  const listEl = document.getElementById('recent-list');
  if (!vocab.length) return;

  listEl.innerHTML = '';
  vocab.slice(0, 4).forEach((item) => {
    const row = document.createElement('div');
    row.className = 'recent-item';

    const left = document.createElement('div');
    left.className = 'recent-left';

    const w = document.createElement('div');
    w.className = 'recent-word';
    w.textContent = item.word;

    const tr = document.createElement('div');
    tr.className = 'recent-tr';
    tr.textContent = item.translation || '—';

    left.appendChild(w);
    left.appendChild(tr);

    const btn = document.createElement('button');
    btn.className = 'speak-mini';
    btn.title = t('listen');
    btn.textContent = '🔊';
    btn.addEventListener('click', () => speakWord(item.word, item.audio));

    row.appendChild(left);
    row.appendChild(btn);
    listEl.appendChild(row);
  });
}

document.addEventListener('DOMContentLoaded', init);
