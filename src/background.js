// LinguaTube Background Service Worker
// Handles Google Translate (free GTX endpoint), Free Dictionary API, caching, and vocabulary storage.

function detectDefaultTargetLang() {
  try {
    const ui = (chrome.i18n?.getUILanguage?.() || 'tr').toLowerCase().split('-')[0];
    if (['tr', 'en', 'de', 'es', 'fr', 'it', 'pt', 'ru', 'ja', 'ko'].includes(ui)) return ui;
  } catch {}
  return 'tr';
}

const DEFAULT_SETTINGS = {
  enabled: true,
  uiLang: 'auto', // auto | tr | en
  showOriginal: true,
  showTurkish: true,
  autoPauseOnHover: true,
  autoPauseOnClick: true,
  autoPauseAfterCue: false,
  showTranscript: false,
  dubbingEnabled: false,
  dubbingVoice: 'tr-TR-EmelNeural',
  karaokeHighlight: true,
  fontSize: 22, // px for original subtitle
  trFontSize: 17, // px for translated subtitle
  bgOpacity: 82, // 0..95 percent
  bottomOffset: 66, // px from bottom
  colorTheme: 'default', // default | amber | cinema | neon
  targetLang: detectDefaultTargetLang(),
  sourceLang: 'auto'
};

const DEFAULT_STATS = {
  dailyGoal: 10,
  todayDate: '',
  todayReviewed: 0,
  streakDays: 0,
  lastActiveDate: '',
  history: {} // { 'YYYY-MM-DD': count }
};

const SRS_INTERVALS_DAYS = [0, 1, 3, 7, 14, 30];

function getTodayStr() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getYesterdayStr() {
  const d = new Date(Date.now() - 86400000);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

const sentenceCache = new Map();
const wordCache = new Map();
const MAX_CACHE_SIZE = 2000;

function cacheSet(map, key, value) {
  if (map.size >= MAX_CACHE_SIZE) {
    const firstKey = map.keys().next().value;
    map.delete(firstKey);
  }
  map.set(key, value);
}

// Initialize default settings on install
chrome.runtime.onInstalled.addListener(async () => {
  const existing = await chrome.storage.local.get(['settings', 'vocab']);
  if (!existing.settings) {
    await chrome.storage.local.set({ settings: DEFAULT_SETTINGS });
  }
  if (!existing.vocab) {
    await chrome.storage.local.set({ vocab: [] });
  }
});

// Translate a single text string via free Google Translate endpoint
async function translateText(text, sourceLang = 'auto', targetLang = 'tr') {
  const cleaned = (text || '').replace(/\s+/g, ' ').trim();
  if (!cleaned) return '';

  const cacheKey = `${sourceLang}:${targetLang}:${cleaned}`;
  if (sentenceCache.has(cacheKey)) {
    return sentenceCache.get(cacheKey);
  }

  const url =
    `https://translate.googleapis.com/translate_a/single?client=gtx` +
    `&sl=${encodeURIComponent(sourceLang)}&tl=${encodeURIComponent(targetLang)}` +
    `&dt=t&q=${encodeURIComponent(cleaned)}`;

  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Translate HTTP ${res.status}`);
  }
  const data = await res.json();
  const translated = Array.isArray(data?.[0])
    ? data[0].map((chunk) => (chunk && chunk[0] ? chunk[0] : '')).join('')
    : '';

  cacheSet(sentenceCache, cacheKey, translated);
  return translated;
}

// Translate a batch of short subtitle lines in a single request
async function translateBatch(texts, sourceLang = 'auto', targetLang = 'tr') {
  const results = new Array(texts.length).fill('');
  const uncachedIndices = [];
  const uncachedTexts = [];

  for (let i = 0; i < texts.length; i++) {
    const cleaned = (texts[i] || '').replace(/\s+/g, ' ').trim();
    if (!cleaned) continue;
    const cacheKey = `${sourceLang}:${targetLang}:${cleaned}`;
    if (sentenceCache.has(cacheKey)) {
      results[i] = sentenceCache.get(cacheKey);
    } else {
      uncachedIndices.push(i);
      uncachedTexts.push(cleaned);
    }
  }

  if (uncachedTexts.length === 0) return results;

  // Join with newline; Google Translate preserves newlines well
  const joined = uncachedTexts.join('\n');
  const url =
    `https://translate.googleapis.com/translate_a/single?client=gtx` +
    `&sl=${encodeURIComponent(sourceLang)}&tl=${encodeURIComponent(targetLang)}` +
    `&dt=t&q=${encodeURIComponent(joined)}`;

  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Batch translate HTTP ${res.status}`);
  }
  const data = await res.json();
  const fullTranslated = Array.isArray(data?.[0])
    ? data[0].map((chunk) => (chunk && chunk[0] ? chunk[0] : '')).join('')
    : '';

  const splitLines = fullTranslated.split('\n');
  if (splitLines.length === uncachedTexts.length) {
    for (let j = 0; j < uncachedIndices.length; j++) {
      const idx = uncachedIndices[j];
      const tr = (splitLines[j] || '').trim();
      results[idx] = tr;
      cacheSet(sentenceCache, `${sourceLang}:${targetLang}:${uncachedTexts[j]}`, tr);
    }
  } else {
    // Fallback: translate individually if line count drifted
    await Promise.all(
      uncachedIndices.map(async (idx, j) => {
        try {
          results[idx] = await translateText(uncachedTexts[j], sourceLang, targetLang);
        } catch {
          results[idx] = '';
        }
      })
    );
  }

  return results;
}

const POS_TR = {
  noun: 'isim',
  verb: 'fiil',
  adjective: 'sıfat',
  adverb: 'zarf',
  pronoun: 'zamir',
  preposition: 'edat',
  conjunction: 'bağlaç',
  interjection: 'ünlem',
  abbreviation: 'kısaltma'
};

// Detailed word or multi-word phrase lookup:
// Google Translate (dt=t + dt=bd + dt=rm + dt=ex) + Free Dictionary API (phonetic, audio, examples)
// Also optionally translates adjacent phrase candidates from the subtitle context.
async function lookupWord(rawWord, targetLang = 'tr', phraseCandidates = []) {
  const word = (rawWord || '')
    .toLowerCase()
    .replace(/[^a-zA-Z0-9'\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^['-]+|['-]+$/g, '')
    .trim();

  if (!word) {
    return {
      word: rawWord,
      translation: '',
      definitions: [],
      phonetic: '',
      audio: '',
      examples: [],
      suggestedPhrases: []
    };
  }

  const isPhrase = word.includes(' ');
  const cacheKey = `${targetLang}:${word}`;
  let baseResult = wordCache.get(cacheKey);

  if (!baseResult) {
    const gtUrl =
      `https://translate.googleapis.com/translate_a/single?client=gtx` +
      `&sl=en&tl=${encodeURIComponent(targetLang)}&dt=t&dt=bd&dt=rm&dt=ex&q=${encodeURIComponent(word)}`;

    // Free Dictionary API only supports single words reliably
    const dictPromise = isPhrase
      ? Promise.resolve(null)
      : (async () => {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 2200);
          try {
            const r = await fetch(
              `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`,
              { signal: controller.signal }
            );
            clearTimeout(timer);
            if (!r.ok) return null;
            const json = await r.json();
            return Array.isArray(json) ? json[0] : null;
          } catch {
            clearTimeout(timer);
            return null;
          }
        })();

    const gtPromise = fetch(gtUrl).then((r) => (r.ok ? r.json() : null));
    const [gtData, dictData] = await Promise.all([gtPromise, dictPromise]);

    let translation = '';
    const definitions = [];
    const rawExamples = [];

    if (gtData) {
      if (Array.isArray(gtData[0])) {
        translation = gtData[0].map((c) => (c && c[0] ? c[0] : '')).join('').trim();
      }
      if (Array.isArray(gtData[1])) {
        for (const entry of gtData[1]) {
          const posEn = (entry[0] || '').toLowerCase();
          const pos = targetLang === 'tr' ? (POS_TR[posEn] || posEn) : posEn;
          const terms = Array.isArray(entry[1]) ? entry[1].slice(0, 5) : [];
          if (terms.length > 0) {
            definitions.push({ pos, terms });
          }
        }
      }
      // Google Translate dt=ex example sentences live in gtData[13][0]
      if (Array.isArray(gtData[13]?.[0])) {
        for (const exEntry of gtData[13][0]) {
          const rawHtml = Array.isArray(exEntry) ? exEntry[0] : '';
          if (typeof rawHtml === 'string' && rawHtml.trim()) {
            const clean = rawHtml.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
            if (clean && clean.length <= 135) {
              rawExamples.push(clean);
            }
          }
        }
      }
    }

    let phonetic = '';
    let audio = '';
    let englishDef = '';

    if (dictData) {
      phonetic = dictData.phonetic || '';
      if (Array.isArray(dictData.phonetics)) {
        for (const p of dictData.phonetics) {
          if (!phonetic && p.text) phonetic = p.text;
          if (!audio && p.audio) audio = p.audio;
        }
      }
      if (Array.isArray(dictData.meanings)) {
        for (const m of dictData.meanings) {
          if (!Array.isArray(m.definitions)) continue;
          for (const d of m.definitions) {
            if (!englishDef && d.definition) englishDef = d.definition;
            if (d.example && d.example.length <= 135) {
              rawExamples.push(d.example.trim());
            }
          }
        }
      }
    }

    // Deduplicate and pick up to 3 concise example sentences
    const seenEx = new Set();
    const uniqueEnExamples = [];
    for (const ex of rawExamples) {
      const key = ex.toLowerCase();
      if (!seenEx.has(key)) {
        seenEx.add(key);
        uniqueEnExamples.push(ex);
        if (uniqueEnExamples.length >= 3) break;
      }
    }

    // Translate the example sentences to Turkish in one batch
    let examples = [];
    if (uniqueEnExamples.length > 0) {
      try {
        const trExamples = await translateBatch(uniqueEnExamples, 'en', targetLang);
        examples = uniqueEnExamples.map((en, idx) => ({
          en,
          tr: trExamples[idx] || ''
        }));
      } catch {
        examples = uniqueEnExamples.map((en) => ({ en, tr: '' }));
      }
    }

    baseResult = {
      word,
      isPhrase,
      translation: translation || word,
      definitions,
      phonetic,
      audio,
      englishDef,
      examples
    };

    cacheSet(wordCache, cacheKey, baseResult);
  }

  // Translate any adjacent phrase candidates (e.g. "content creator", "give up")
  let suggestedPhrases = [];
  if (Array.isArray(phraseCandidates) && phraseCandidates.length > 0) {
    const cleanCandidates = [...new Set(
      phraseCandidates
        .map((c) => (c || '').toLowerCase().replace(/[^a-zA-Z0-9'\s-]/g, ' ').replace(/\s+/g, ' ').trim())
        .filter((c) => c && c.includes(' ') && c !== word)
    )].slice(0, 3);

    if (cleanCandidates.length > 0) {
      try {
        const trList = await translateBatch(cleanCandidates, 'en', targetLang);
        suggestedPhrases = cleanCandidates
          .map((phrase, i) => ({
            phrase,
            translation: (trList[i] || '').trim()
          }))
          .filter((p) => p.translation && p.translation.toLowerCase() !== p.phrase.toLowerCase());
      } catch {
        suggestedPhrases = [];
      }
    }
  }

  return {
    ...baseResult,
    suggestedPhrases
  };
}

// Vocabulary helpers
async function getVocab() {
  const { vocab } = await chrome.storage.local.get('vocab');
  return Array.isArray(vocab) ? vocab : [];
}

async function saveWord(payload) {
  const vocab = await getVocab();
  const normalized = (payload.word || '').toLowerCase().trim();
  if (!normalized) return { ok: false, error: 'Empty word' };

  const existingIdx = vocab.findIndex((item) => item.word === normalized);
  const now = Date.now();

  if (existingIdx >= 0) {
    // Update context/translation if re-saved
    vocab[existingIdx] = {
      ...vocab[existingIdx],
      isPhrase: normalized.includes(' '),
      translation: payload.translation || vocab[existingIdx].translation,
      definitions: payload.definitions?.length ? payload.definitions : vocab[existingIdx].definitions,
      examples: payload.examples?.length ? payload.examples : (vocab[existingIdx].examples || []),
      phonetic: payload.phonetic || vocab[existingIdx].phonetic,
      audio: payload.audio || vocab[existingIdx].audio,
      contextSentence: payload.contextSentence || vocab[existingIdx].contextSentence,
      contextTranslation: payload.contextTranslation || vocab[existingIdx].contextTranslation,
      videoTitle: payload.videoTitle || vocab[existingIdx].videoTitle,
      videoUrl: payload.videoUrl || vocab[existingIdx].videoUrl,
      updatedAt: now
    };
  } else {
    vocab.unshift({
      id: `${normalized}_${now}`,
      word: normalized,
      isPhrase: normalized.includes(' '),
      translation: payload.translation || '',
      definitions: payload.definitions || [],
      examples: payload.examples || [],
      phonetic: payload.phonetic || '',
      audio: payload.audio || '',
      englishDef: payload.englishDef || '',
      contextSentence: payload.contextSentence || '',
      contextTranslation: payload.contextTranslation || '',
      videoTitle: payload.videoTitle || '',
      videoUrl: payload.videoUrl || '',
      mastery: 0, // 0: Yeni, 1: Öğreniliyor, 2: İyi, 3: Öğrenildi
      srsStep: 0,
      srsInterval: 0,
      nextReviewAt: now,
      correctCount: 0,
      wrongCount: 0,
      createdAt: now,
      lastReviewedAt: null
    });
  }

  await chrome.storage.local.set({ vocab });
  return { ok: true, count: vocab.length };
}

async function importWords(items) {
  if (!Array.isArray(items) || !items.length) return { ok: true, added: 0, total: 0 };
  const vocab = await getVocab();
  const existingMap = new Map(vocab.map((w) => [w.word, w]));
  const now = Date.now();
  let added = 0;

  for (const raw of items) {
    const normalized = (raw.word || '').toLowerCase().replace(/\s+/g, ' ').trim();
    if (!normalized || existingMap.has(normalized)) continue;
    const entry = {
      id: `${normalized}_${now}_${added}`,
      word: normalized,
      isPhrase: normalized.includes(' '),
      translation: (raw.translation || '').trim(),
      definitions: Array.isArray(raw.definitions) ? raw.definitions : [],
      examples: Array.isArray(raw.examples) ? raw.examples : [],
      phonetic: raw.phonetic || '',
      audio: raw.audio || '',
      englishDef: raw.englishDef || '',
      contextSentence: raw.contextSentence || '',
      contextTranslation: raw.contextTranslation || '',
      videoTitle: raw.videoTitle || '',
      videoUrl: raw.videoUrl || '',
      mastery: Number(raw.mastery || 0),
      srsStep: Number(raw.srsStep || 0),
      srsInterval: Number(raw.srsInterval || 0),
      nextReviewAt: raw.nextReviewAt || now,
      correctCount: Number(raw.correctCount || 0),
      wrongCount: Number(raw.wrongCount || 0),
      createdAt: raw.createdAt || now,
      lastReviewedAt: raw.lastReviewedAt || null
    };
    vocab.unshift(entry);
    existingMap.set(normalized, entry);
    added++;
  }

  await chrome.storage.local.set({ vocab });
  return { ok: true, added, total: vocab.length };
}

async function getStats() {
  const { stats } = await chrome.storage.local.get('stats');
  const merged = { ...DEFAULT_STATS, ...(stats || {}) };
  const today = getTodayStr();
  const yesterday = getYesterdayStr();

  if (merged.todayDate !== today) {
    merged.todayDate = today;
    merged.todayReviewed = merged.history?.[today] || 0;
  }

  // Reset streak if last active date is older than yesterday
  if (merged.lastActiveDate && merged.lastActiveDate !== today && merged.lastActiveDate !== yesterday) {
    merged.streakDays = 0;
  }

  return merged;
}

async function recordReviewActivity() {
  const stats = await getStats();
  const today = getTodayStr();
  const yesterday = getYesterdayStr();

  stats.todayDate = today;
  stats.todayReviewed = (stats.todayReviewed || 0) + 1;
  stats.history = stats.history || {};
  stats.history[today] = stats.todayReviewed;

  if (stats.lastActiveDate !== today) {
    if (stats.lastActiveDate === yesterday) {
      stats.streakDays = (stats.streakDays || 0) + 1;
    } else {
      stats.streakDays = 1;
    }
    stats.lastActiveDate = today;
  }

  await chrome.storage.local.set({ stats });
  return stats;
}

async function setDailyGoal(goal) {
  const stats = await getStats();
  stats.dailyGoal = Math.max(1, Math.min(200, parseInt(goal, 10) || 10));
  await chrome.storage.local.set({ stats });
  return stats;
}

async function removeWord(word) {
  const normalized = (word || '').toLowerCase().trim();
  const vocab = await getVocab();
  const filtered = vocab.filter((item) => item.word !== normalized);
  await chrome.storage.local.set({ vocab: filtered });
  return { ok: true, count: filtered.length };
}

async function updateWordProgress(word, isCorrect) {
  const normalized = (word || '').toLowerCase().trim();
  const vocab = await getVocab();
  const item = vocab.find((w) => w.word === normalized);
  if (!item) return { ok: false };

  const now = Date.now();
  const prevStep = typeof item.srsStep === 'number' ? item.srsStep : (item.mastery || 0);

  if (isCorrect) {
    item.correctCount = (item.correctCount || 0) + 1;
    item.mastery = Math.min(3, (item.mastery || 0) + 1);
    item.srsStep = Math.min(SRS_INTERVALS_DAYS.length - 1, prevStep + 1);
    item.srsInterval = SRS_INTERVALS_DAYS[item.srsStep];
    item.nextReviewAt = now + item.srsInterval * 86400000;
  } else {
    item.wrongCount = (item.wrongCount || 0) + 1;
    item.mastery = Math.max(0, (item.mastery || 0) - 1);
    item.srsStep = 0;
    item.srsInterval = 0;
    item.nextReviewAt = now; // review again today
  }
  item.lastReviewedAt = now;

  await chrome.storage.local.set({ vocab });
  const stats = await recordReviewActivity();
  return { ok: true, item, stats };
}

const DUB_SERVER_BASE = 'http://127.0.0.1:5055';
const dubAudioCache = new Map();
const MAX_DUB_CACHE = 120;

function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

async function checkDubServerHealth() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1200);
  try {
    const res = await fetch(`${DUB_SERVER_BASE}/health`, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return { ok: false };
    const data = await res.json();
    return { ok: Boolean(data?.ok) };
  } catch {
    clearTimeout(timer);
    return { ok: false };
  }
}

async function synthesizeDubAudio(text, voice = 'tr-TR-EmelNeural') {
  const cleaned = (text || '').replace(/\s+/g, ' ').trim();
  if (!cleaned) return { ok: false, error: 'Empty text' };

  const key = `${voice}::${cleaned}`;
  if (dubAudioCache.has(key)) {
    return { ok: true, dataUrl: dubAudioCache.get(key) };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const url = `${DUB_SERVER_BASE}/tts?voice=${encodeURIComponent(voice)}&text=${encodeURIComponent(cleaned)}`;
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
    const buf = await res.arrayBuffer();
    const dataUrl = `data:audio/mpeg;base64,${arrayBufferToBase64(buf)}`;
    if (dubAudioCache.size >= MAX_DUB_CACHE) {
      const first = dubAudioCache.keys().next().value;
      dubAudioCache.delete(first);
    }
    dubAudioCache.set(key, dataUrl);
    return { ok: true, dataUrl };
  } catch (err) {
    clearTimeout(timer);
    return { ok: false, error: err?.message || 'Sunucuya baglanilamadi' };
  }
}

// Message Router
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  (async () => {
    try {
      switch (message.type) {
        case 'TRANSLATE_SENTENCE': {
          const translation = await translateText(
            message.text,
            message.sourceLang || 'auto',
            message.targetLang || 'tr'
          );
          sendResponse({ ok: true, translation });
          break;
        }
        case 'TRANSLATE_BATCH': {
          const translations = await translateBatch(
            message.texts || [],
            message.sourceLang || 'auto',
            message.targetLang || 'tr'
          );
          sendResponse({ ok: true, translations });
          break;
        }
        case 'LOOKUP_WORD': {
          const data = await lookupWord(
            message.word,
            message.targetLang || 'tr',
            message.phraseCandidates || []
          );
          const vocab = await getVocab();
          const savedSet = new Set(vocab.map((w) => w.word));
          const isSaved = savedSet.has(data.word);
          if (Array.isArray(data.suggestedPhrases)) {
            data.suggestedPhrases = data.suggestedPhrases.map((p) => ({
              ...p,
              isSaved: savedSet.has(p.phrase)
            }));
          }
          sendResponse({ ok: true, data, isSaved });
          break;
        }
        case 'SAVE_WORD': {
          const res = await saveWord(message.payload);
          sendResponse(res);
          break;
        }
        case 'REMOVE_WORD': {
          const res = await removeWord(message.word);
          sendResponse(res);
          break;
        }
        case 'GET_WORDS': {
          const vocab = await getVocab();
          sendResponse({ ok: true, vocab });
          break;
        }
        case 'IMPORT_WORDS': {
          const res = await importWords(message.items || []);
          sendResponse(res);
          break;
        }
        case 'GET_STATS': {
          const stats = await getStats();
          sendResponse({ ok: true, stats });
          break;
        }
        case 'SET_DAILY_GOAL': {
          const stats = await setDailyGoal(message.goal);
          sendResponse({ ok: true, stats });
          break;
        }
        case 'UPDATE_WORD_PROGRESS': {
          const res = await updateWordProgress(message.word, message.isCorrect);
          sendResponse(res);
          break;
        }
        case 'GET_SETTINGS': {
          const { settings } = await chrome.storage.local.get('settings');
          sendResponse({ ok: true, settings: { ...DEFAULT_SETTINGS, ...(settings || {}) } });
          break;
        }
        case 'SAVE_SETTINGS': {
          const { settings } = await chrome.storage.local.get('settings');
          const merged = { ...DEFAULT_SETTINGS, ...(settings || {}), ...(message.settings || {}) };
          await chrome.storage.local.set({ settings: merged });
          sendResponse({ ok: true, settings: merged });
          break;
        }
        case 'DUB_HEALTH': {
          const res = await checkDubServerHealth();
          sendResponse(res);
          break;
        }
        case 'DUB_SYNTHESIZE': {
          const res = await synthesizeDubAudio(message.text, message.voice || 'tr-TR-EmelNeural');
          sendResponse(res);
          break;
        }
        case 'OPEN_PRACTICE': {
          const url = chrome.runtime.getURL('src/practice.html');
          const tabs = await chrome.tabs.query({ url });
          if (tabs.length > 0) {
            await chrome.tabs.update(tabs[0].id, { active: true });
          } else {
            await chrome.tabs.create({ url });
          }
          sendResponse({ ok: true });
          break;
        }
        default:
          sendResponse({ ok: false, error: 'Unknown message type' });
      }
    } catch (err) {
      sendResponse({ ok: false, error: err?.message || String(err) });
    }
  })();

  return true; // keep channel open for async response
});
