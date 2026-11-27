// GokturkSub Vocabulary Hub & Practice Engine
const { lang: UI_LANG, t, applyDomTranslations } = window.GokturkI18n;
document.title = t('practicePageTitle');
applyDomTranslations(document);

let vocab = [];
let stats = { dailyGoal: 10, todayReviewed: 0, streakDays: 0 };
let activeTab = 'vocab';

const FALLBACK_DISTRACTORS = UI_LANG === 'tr'
  ? [
      'geliştirmek', 'anlamak', 'önemli', 'karar vermek', 'olasılık',
      'deneyim', 'çözüm', 'şaşırtıcı', 'sürdürmek', 'keşfetmek',
      'belirlemek', 'etkilemek', 'yeterli', 'bağımsız', 'yaklaşım'
    ]
  : [
      'improve', 'understand', 'important', 'decide', 'possibility',
      'experience', 'solution', 'surprising', 'maintain', 'discover',
      'determine', 'influence', 'sufficient', 'independent', 'approach'
    ];

function sendBg(msg) {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage(msg, (res) => resolve(res || { ok: false }));
  });
}

function speakWord(word, audioUrl, slow = false) {
  if (audioUrl && !slow) {
    new Audio(audioUrl).play().catch(() => tts(word, 0.9));
  } else {
    tts(word, slow ? 0.62 : 0.9);
  }
}

function tts(text, rate = 0.9) {
  if (!window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'en-US';
  u.rate = rate;
  window.speechSynthesis.speak(u);
}

function isDueForReview(item) {
  if (!item.nextReviewAt) return true;
  return item.nextReviewAt <= Date.now();
}

function formatSrsStatus(item) {
  if (isDueForReview(item)) return { text: t('srsDueNow'), due: true };
  const daysLeft = Math.max(1, Math.ceil((item.nextReviewAt - Date.now()) / 86400000));
  return { text: t('srsInDays', { days: daysLeft }), due: false };
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function getPracticeDeck() {
  // SRS Priority: 1) Due today (lower mastery first), 2) Not yet due (lower mastery first)
  const due = shuffle(vocab.filter((w) => isDueForReview(w))).sort((a, b) => (a.mastery || 0) - (b.mastery || 0));
  const later = shuffle(vocab.filter((w) => !isDueForReview(w))).sort((a, b) => (a.mastery || 0) - (b.mastery || 0));
  return [...due, ...later];
}

async function loadVocab() {
  const [settingsRes, wordsRes, statsRes] = await Promise.all([
    sendBg({ type: 'GET_SETTINGS' }),
    sendBg({ type: 'GET_WORDS' }),
    sendBg({ type: 'GET_STATS' })
  ]);
  if (settingsRes?.ok && settingsRes.settings?.uiLang) {
    window.GokturkI18n.setLang(settingsRes.settings.uiLang);
    document.title = t('practicePageTitle');
    applyDomTranslations(document);
  }
  vocab = wordsRes?.ok && Array.isArray(wordsRes.vocab) ? wordsRes.vocab : [];
  if (statsRes?.ok && statsRes.stats) {
    stats = statsRes.stats;
  }
  updateHeaderStats();
  renderVocabList();
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.settings?.newValue?.uiLang) {
    window.GokturkI18n.setLang(changes.settings.newValue.uiLang);
    document.title = t('practicePageTitle');
    applyDomTranslations(document);
    switchTab(activeTab);
  }
});

function updateHeaderStats() {
  document.getElementById('hdr-total').textContent = vocab.length;
  document.getElementById('hdr-mastered').textContent = vocab.filter((w) => (w.mastery || 0) >= 3).length;
  document.getElementById('hdr-streak').textContent = stats.streakDays || 0;

  const goal = stats.dailyGoal || 10;
  const done = stats.todayReviewed || 0;
  const pct = Math.min(100, Math.round((done / goal) * 100));

  const goalSel = document.getElementById('daily-goal-select');
  if (goalSel) goalSel.value = String(goal);

  const fill = document.getElementById('daily-progress-fill');
  if (fill) fill.style.width = `${pct}%`;

  const lbl = document.getElementById('daily-count-label');
  if (lbl) lbl.textContent = done >= goal ? t('goalDone', { done, goal }) : `${done} / ${goal}`;

  const dueCount = vocab.filter(isDueForReview).length;
  const dueEl = document.getElementById('due-count');
  if (dueEl) dueEl.textContent = dueCount;
}

// ---------- TAB 1: VOCAB LIST ----------

function renderVocabList() {
  const grid = document.getElementById('vocab-grid');
  const query = (document.getElementById('search-input').value || '').toLowerCase().trim();
  const filter = document.getElementById('filter-mastery').value;

  const filtered = vocab.filter((item) => {
    const matchesQuery =
      !query ||
      item.word.toLowerCase().includes(query) ||
      (item.translation || '').toLowerCase().includes(query);

    const m = item.mastery || 0;
    let matchesFilter = true;
    if (filter === 'due') matchesFilter = isDueForReview(item);
    else if (filter === '0') matchesFilter = m === 0;
    else if (filter === '1') matchesFilter = m >= 1 && m < 3;
    else if (filter === '3') matchesFilter = m >= 3;

    return matchesQuery && matchesFilter;
  });

  if (!filtered.length) {
    grid.innerHTML = `
      <div class="empty-state" style="grid-column: 1 / -1;">
        <h2>${vocab.length ? t('emptySearchTitle') : t('emptyVocabTitle')}</h2>
        <p>${vocab.length ? t('emptySearchDesc') : t('emptyVocabDesc')}</p>
      </div>
    `;
    return;
  }

  grid.innerHTML = '';
  filtered.forEach((item) => {
    const m = item.mastery || 0;
    const stars = '★'.repeat(m) + '☆'.repeat(3 - m);

    const isPhrase = item.isPhrase || item.word.includes(' ');
    const examplesHtml = (item.examples || [])
      .slice(0, 2)
      .map(
        (ex) => `
        <div class="vc-ex-item">
          <div>“${escapeHtml(ex.en)}”</div>
          ${ex.tr ? `<div class="vc-ex-tr">${escapeHtml(ex.tr)}</div>` : ''}
        </div>`
      )
      .join('');

    const card = document.createElement('div');
    card.className = 'vocab-card';
    card.innerHTML = `
      <div class="vc-top">
        <div>
          <div class="vc-word">
            <span>${escapeHtml(item.word)}</span>
            ${isPhrase ? `<span class="phrase-badge">${t('phraseBadge')}</span>` : ''}
          </div>
          ${item.phonetic ? `<div class="vc-phonetic">${escapeHtml(item.phonetic)}</div>` : ''}
        </div>
        <div class="vc-actions">
          <button class="icon-btn speak" title="${t('pronounceTitle')}">🔊</button>
          <button class="icon-btn del" title="${t('deleteTitle')}">🗑</button>
        </div>
      </div>
      <div class="vc-tr">${escapeHtml(item.translation || '—')}</div>
      ${
        item.contextSentence
          ? `<div class="vc-context">
               <div>"${escapeHtml(item.contextSentence)}"</div>
               ${item.contextTranslation ? `<div class="vc-context-tr">${escapeHtml(item.contextTranslation)}</div>` : ''}
             </div>`
          : ''
      }
      ${examplesHtml ? `<div class="vc-examples">${examplesHtml}</div>` : ''}
      <div class="vc-footer">
        <div style="display:flex; align-items:center; gap:8px;">
          <span class="mastery-stars" title="Öğrenme seviyesi: ${m}/3">${stars}</span>
          <span class="srs-tag ${formatSrsStatus(item).due ? 'due' : ''}">${formatSrsStatus(item).text}</span>
        </div>
        ${
          item.videoUrl
            ? `<a class="vc-link" href="${escapeHtml(item.videoUrl)}" target="_blank" title="${escapeHtml(item.videoTitle || t('watchInVideo'))}">▶ ${escapeHtml(item.videoTitle || t('watchInVideo'))}</a>`
            : `<span>${t('addedManually')}</span>`
        }
      </div>
    `;

    card.querySelector('.speak').addEventListener('click', () => speakWord(item.word, item.audio));
    card.querySelector('.del').addEventListener('click', async () => {
      await sendBg({ type: 'REMOVE_WORD', word: item.word });
      await loadVocab();
    });

    grid.appendChild(card);
  });
}

// ---------- TAB 2: FLASHCARDS ----------

let fcDeck = [];
let fcIndex = 0;
let fcKnown = 0;

function startFlashcards() {
  fcDeck = getPracticeDeck();
  fcIndex = 0;
  fcKnown = 0;
  renderFlashcard();
}

function renderFlashcard() {
  const el = document.getElementById('fc-container');
  if (!vocab.length) {
    el.innerHTML = emptyPracticeHtml();
    return;
  }

  if (fcIndex >= fcDeck.length) {
    el.innerHTML = `
      <div class="summary-box">
        <h2>${t('fcDoneTitle')}</h2>
        <div class="summary-score">${fcKnown} / ${fcDeck.length}</div>
        <p style="color:#94a3b8;">${t('fcDoneDesc')}</p>
        <button class="btn primary" id="fc-restart">${t('restart')}</button>
      </div>
    `;
    el.querySelector('#fc-restart').addEventListener('click', startFlashcards);
    return;
  }

  const item = fcDeck[fcIndex];
  const pct = Math.round((fcIndex / fcDeck.length) * 100);

  el.innerHTML = `
    <div class="progress-bar-wrap">
      <span>${t('cardProgress', { cur: fcIndex + 1, total: fcDeck.length })}</span>
      <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
      <span>${t('knownCount', { count: fcKnown })}</span>
    </div>

    <div class="flashcard-scene" id="fc-scene">
      <div class="flashcard" id="fc-card">
        <div class="fc-face fc-front">
          <div class="fc-word">${escapeHtml(item.word)}</div>
          ${item.phonetic ? `<div class="vc-phonetic">${escapeHtml(item.phonetic)}</div>` : ''}
          <button class="btn secondary" id="fc-speak" style="margin-top:6px;">${t('listenPronounce')}</button>
          ${item.contextSentence ? `<div class="fc-context">"${escapeHtml(item.contextSentence)}"</div>` : ''}
          <div class="fc-hint">${t('clickToFlip')}</div>
        </div>
        <div class="fc-face fc-back">
          <div class="fc-tr">${escapeHtml(item.translation)}</div>
          ${
            item.definitions?.length
              ? `<div class="fc-context">${item.definitions
                  .slice(0, 2)
                  .map((d) => `<strong>${escapeHtml(d.pos)}:</strong> ${escapeHtml(d.terms.join(', '))}`)
                  .join('<br/>')}</div>`
              : ''
          }
          ${item.contextTranslation ? `<div class="vc-context-tr" style="font-size:13.5px;">"${escapeHtml(item.contextTranslation)}"</div>` : ''}
          ${
            item.examples?.[0]
              ? `<div class="fc-context" style="font-size:13px; color:#94a3b8; margin-top:4px;">
                   ${t('examplePrefix')} “${escapeHtml(item.examples[0].en)}”
                   ${item.examples[0].tr ? `<br/><span style="color:#64748b;">${escapeHtml(item.examples[0].tr)}</span>` : ''}
                 </div>`
              : ''
          }
        </div>
      </div>
    </div>

    <div class="fc-controls">
      <button class="btn danger" id="fc-again">${t('fcAgain')}</button>
      <button class="btn success" id="fc-know">${t('fcKnow')}</button>
    </div>
  `;

  const card = el.querySelector('#fc-card');
  el.querySelector('#fc-scene').addEventListener('click', (e) => {
    if (e.target.closest('#fc-speak')) return;
    card.classList.toggle('flipped');
  });

  el.querySelector('#fc-speak').addEventListener('click', (e) => {
    e.stopPropagation();
    speakWord(item.word, item.audio);
  });

  el.querySelector('#fc-again').addEventListener('click', async () => {
    await sendBg({ type: 'UPDATE_WORD_PROGRESS', word: item.word, isCorrect: false });
    await loadVocab();
    fcIndex++;
    renderFlashcard();
  });

  el.querySelector('#fc-know').addEventListener('click', async () => {
    fcKnown++;
    await sendBg({ type: 'UPDATE_WORD_PROGRESS', word: item.word, isCorrect: true });
    await loadVocab();
    fcIndex++;
    renderFlashcard();
  });
}

// ---------- TAB 3: MULTIPLE CHOICE QUIZ ----------

let quizDeck = [];
let quizIndex = 0;
let quizScore = 0;

function startQuiz() {
  quizDeck = getPracticeDeck().slice(0, 15);
  quizIndex = 0;
  quizScore = 0;
  renderQuiz();
}

function buildOptions(correctItem) {
  const correctTr = (correctItem.translation || '').trim();
  const pool = vocab
    .filter((w) => w.word !== correctItem.word && w.translation && w.translation.trim() !== correctTr)
    .map((w) => w.translation.trim());

  const uniquePool = [...new Set(pool)];
  const distractors = shuffle(uniquePool).slice(0, 3);

  for (const fb of shuffle(FALLBACK_DISTRACTORS)) {
    if (distractors.length >= 3) break;
    if (fb !== correctTr && !distractors.includes(fb)) {
      distractors.push(fb);
    }
  }

  return shuffle([correctTr, ...distractors]);
}

function renderQuiz() {
  const el = document.getElementById('quiz-container');
  if (!vocab.length) {
    el.innerHTML = emptyPracticeHtml();
    return;
  }

  if (quizIndex >= quizDeck.length) {
    el.innerHTML = `
      <div class="summary-box">
        <h2>${t('quizDoneTitle')}</h2>
        <div class="summary-score">${quizScore} / ${quizDeck.length}</div>
        <p style="color:#94a3b8;">${t('quizAccuracy', { pct: Math.round((quizScore / quizDeck.length) * 100) })}</p>
        <button class="btn primary" id="quiz-restart">${t('quizRestart')}</button>
      </div>
    `;
    el.querySelector('#quiz-restart').addEventListener('click', startQuiz);
    return;
  }

  const item = quizDeck[quizIndex];
  const options = buildOptions(item);
  const pct = Math.round((quizIndex / quizDeck.length) * 100);

  el.innerHTML = `
    <div class="progress-bar-wrap">
      <span>${t('questionProgress', { cur: quizIndex + 1, total: quizDeck.length })}</span>
      <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
      <span>${t('correctCount', { count: quizScore })}</span>
    </div>

    <div class="quiz-card">
      <div class="quiz-prompt">${t('quizPrompt')}</div>
      <div class="quiz-word">${escapeHtml(item.word)}</div>
      <button class="btn secondary" id="quiz-speak" style="margin-top:6px;">${t('listenPlayBtn')}</button>
      <div class="quiz-options" id="quiz-options"></div>
    </div>
  `;

  el.querySelector('#quiz-speak').addEventListener('click', () => speakWord(item.word, item.audio));

  const optsWrap = el.querySelector('#quiz-options');
  let answered = false;

  options.forEach((optText) => {
    const btn = document.createElement('button');
    btn.className = 'quiz-opt';
    btn.textContent = optText;
    btn.addEventListener('click', async () => {
      if (answered) return;
      answered = true;
      const isCorrect = optText === item.translation.trim();

      optsWrap.querySelectorAll('.quiz-opt').forEach((b) => {
        b.disabled = true;
        if (b.textContent === item.translation.trim()) b.classList.add('correct');
      });

      if (isCorrect) {
        quizScore++;
      } else {
        btn.classList.add('wrong');
      }

      await sendBg({ type: 'UPDATE_WORD_PROGRESS', word: item.word, isCorrect });
      await loadVocab();

      setTimeout(() => {
        quizIndex++;
        renderQuiz();
      }, 900);
    });
    optsWrap.appendChild(btn);
  });
}

// ---------- TAB 4: TYPING PRACTICE ----------

let typeDeck = [];
let typeIndex = 0;
let typeScore = 0;

function startTyping() {
  typeDeck = getPracticeDeck().slice(0, 15);
  typeIndex = 0;
  typeScore = 0;
  renderTyping();
}

function maskWordInSentence(sentence, word) {
  if (!sentence || !word) return '';
  const regex = new RegExp(`\\b${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'gi');
  return sentence.replace(regex, '_____');
}

function renderTyping() {
  const el = document.getElementById('typing-container');
  if (!vocab.length) {
    el.innerHTML = emptyPracticeHtml();
    return;
  }

  if (typeIndex >= typeDeck.length) {
    el.innerHTML = `
      <div class="summary-box">
        <h2>${t('typingDoneTitle')}</h2>
        <div class="summary-score">${typeScore} / ${typeDeck.length}</div>
        <button class="btn primary" id="type-restart">${t('restart')}</button>
      </div>
    `;
    el.querySelector('#type-restart').addEventListener('click', startTyping);
    return;
  }

  const item = typeDeck[typeIndex];
  const pct = Math.round((typeIndex / typeDeck.length) * 100);
  const masked = maskWordInSentence(item.contextSentence, item.word);

  el.innerHTML = `
    <div class="progress-bar-wrap">
      <span>${t('wordProgress', { cur: typeIndex + 1, total: typeDeck.length })}</span>
      <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
      <span>${t('correctCount', { count: typeScore })}</span>
    </div>

    <div class="quiz-card">
      <div class="quiz-prompt">${t('typingPrompt')}</div>
      <div class="quiz-word" style="color:#38bdf8;">${escapeHtml(item.translation)}</div>
      ${masked ? `<div class="fc-context" style="margin:10px auto 0;">"${escapeHtml(masked)}"</div>` : ''}

      <form class="typing-form" id="typing-form">
        <input type="text" id="typing-input" class="input" placeholder="${t('typingInputPlaceholder')}" autocomplete="off" autofocus />
        <button type="submit" class="btn primary">${t('checkBtn')}</button>
      </form>

      <div style="margin-top:10px; display:flex; justify-content:center; gap:8px;">
        <button type="button" class="btn secondary" id="btn-hint">${t('hintBtn')}</button>
        <button type="button" class="btn secondary" id="btn-skip">${t('skipBtn')}</button>
      </div>

      <div class="typing-feedback" id="typing-feedback"></div>
    </div>
  `;

  const input = el.querySelector('#typing-input');
  const fb = el.querySelector('#typing-feedback');
  let hintLen = 0;
  let solved = false;

  input.focus();

  el.querySelector('#btn-hint').addEventListener('click', () => {
    hintLen = Math.min(item.word.length, hintLen + 1);
    fb.className = 'typing-feedback';
    fb.textContent = `${t('hintPrefix')} ${item.word.slice(0, hintLen)}${'•'.repeat(Math.max(0, item.word.length - hintLen))}`;
    input.focus();
  });

  el.querySelector('#btn-skip').addEventListener('click', async () => {
    if (solved) return;
    solved = true;
    fb.className = 'typing-feedback err';
    fb.textContent = t('correctAnswerWas', { word: item.word });
    await sendBg({ type: 'UPDATE_WORD_PROGRESS', word: item.word, isCorrect: false });
    await loadVocab();
    setTimeout(() => {
      typeIndex++;
      renderTyping();
    }, 1100);
  });

  el.querySelector('#typing-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (solved) return;
    const guess = (input.value || '').trim().toLowerCase();
    if (!guess) return;

    solved = true;
    const isCorrect = guess === item.word.toLowerCase();

    if (isCorrect) {
      typeScore++;
      fb.className = 'typing-feedback ok';
      fb.textContent = t('greatAnswer', { word: item.word });
      speakWord(item.word, item.audio);
    } else {
      fb.className = 'typing-feedback err';
      fb.textContent = t('wrongAnswer', { word: item.word });
    }

    await sendBg({ type: 'UPDATE_WORD_PROGRESS', word: item.word, isCorrect });
    await loadVocab();

    setTimeout(() => {
      typeIndex++;
      renderTyping();
    }, 1100);
  });
}

// ---------- TAB 5: LISTENING PRACTICE ----------

let listenDeck = [];
let listenIndex = 0;
let listenScore = 0;

function startListening() {
  listenDeck = getPracticeDeck().slice(0, 15);
  listenIndex = 0;
  listenScore = 0;
  renderListening();
}

function renderListening() {
  const el = document.getElementById('listening-container');
  if (!vocab.length) {
    el.innerHTML = emptyPracticeHtml();
    return;
  }

  if (listenIndex >= listenDeck.length) {
    el.innerHTML = `
      <div class="summary-box">
        <h2>${t('listenDoneTitle')}</h2>
        <div class="summary-score">${listenScore} / ${listenDeck.length}</div>
        <button class="btn primary" id="listen-restart">${t('restart')}</button>
      </div>
    `;
    el.querySelector('#listen-restart').addEventListener('click', startListening);
    return;
  }

  const item = listenDeck[listenIndex];
  const pct = Math.round((listenIndex / listenDeck.length) * 100);

  el.innerHTML = `
    <div class="progress-bar-wrap">
      <span>${t('listenProgress', { cur: listenIndex + 1, total: listenDeck.length })}</span>
      <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
      <span>${t('correctCount', { count: listenScore })}</span>
    </div>

    <div class="quiz-card">
      <div class="quiz-prompt">${t('listenPrompt')}</div>
      <div class="listen-btn-row">
        <button type="button" class="btn primary listen-big-btn" id="listen-play">${t('listenPlayBtn')}</button>
        <button type="button" class="btn secondary listen-big-btn" id="listen-slow">${t('listenSlowBtn')}</button>
      </div>

      <form class="typing-form" id="listen-form">
        <input type="text" id="listen-input" class="input" placeholder="${t('listenInputPlaceholder')}" autocomplete="off" autofocus />
        <button type="submit" class="btn primary">${t('checkBtn')}</button>
      </form>

      <div style="margin-top:10px; display:flex; justify-content:center; gap:8px;">
        <button type="button" class="btn secondary" id="listen-hint">${t('hintBtn')}</button>
        <button type="button" class="btn secondary" id="listen-skip">${t('skipBtn')}</button>
      </div>

      <div class="typing-feedback" id="listen-feedback"></div>
    </div>
  `;

  const input = el.querySelector('#listen-input');
  const fb = el.querySelector('#listen-feedback');
  let hintLen = 0;
  let solved = false;

  input.focus();
  setTimeout(() => speakWord(item.word, item.audio, false), 150);

  el.querySelector('#listen-play').addEventListener('click', () => {
    speakWord(item.word, item.audio, false);
    input.focus();
  });

  el.querySelector('#listen-slow').addEventListener('click', () => {
    speakWord(item.word, item.audio, true);
    input.focus();
  });

  el.querySelector('#listen-hint').addEventListener('click', () => {
    hintLen = Math.min(item.word.length, hintLen + 1);
    fb.className = 'typing-feedback';
    fb.textContent = `${t('hintPrefix')} ${item.word.slice(0, hintLen)}${'•'.repeat(Math.max(0, item.word.length - hintLen))} (${item.translation})`;
    input.focus();
  });

  el.querySelector('#listen-skip').addEventListener('click', async () => {
    if (solved) return;
    solved = true;
    fb.className = 'typing-feedback err';
    fb.textContent = `${t('correctAnswerWas', { word: item.word })} — ${item.translation}`;
    await sendBg({ type: 'UPDATE_WORD_PROGRESS', word: item.word, isCorrect: false });
    await loadVocab();
    setTimeout(() => {
      listenIndex++;
      renderListening();
    }, 1200);
  });

  el.querySelector('#listen-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (solved) return;
    const guess = (input.value || '').trim().toLowerCase();
    if (!guess) return;

    solved = true;
    const isCorrect = guess === item.word.toLowerCase();
    if (isCorrect) {
      listenScore++;
      fb.className = 'typing-feedback ok';
      fb.textContent = t('listenCorrect', { word: item.word, tr: item.translation });
    } else {
      fb.className = 'typing-feedback err';
      fb.textContent = t('listenWrong', { word: item.word, tr: item.translation });
    }

    await sendBg({ type: 'UPDATE_WORD_PROGRESS', word: item.word, isCorrect });
    await loadVocab();

    setTimeout(() => {
      listenIndex++;
      renderListening();
    }, 1250);
  });
}

function emptyPracticeHtml() {
  return `
    <div class="empty-state">
      <h2>${t('emptyPracticeTitle')}</h2>
      <p>${t('emptyPracticeDesc')}</p>
    </div>
  `;
}

// ---------- Events & Init ----------

function switchTab(tabName) {
  activeTab = tabName;
  document.querySelectorAll('.tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === tabName));
  document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('active', p.id === `tab-${tabName}`));

  if (activeTab === 'flashcards') startFlashcards();
  else if (activeTab === 'quiz') startQuiz();
  else if (activeTab === 'typing') startTyping();
  else if (activeTab === 'listening') startListening();
  else renderVocabList();
}

document.querySelectorAll('.tab').forEach((tabBtn) => {
  tabBtn.addEventListener('click', () => switchTab(tabBtn.dataset.tab));
});

document.getElementById('btn-start-srs')?.addEventListener('click', () => {
  switchTab('flashcards');
});

document.getElementById('daily-goal-select')?.addEventListener('change', async (e) => {
  const res = await sendBg({ type: 'SET_DAILY_GOAL', goal: e.target.value });
  if (res?.ok && res.stats) {
    stats = res.stats;
    updateHeaderStats();
  }
});

document.getElementById('search-input').addEventListener('input', renderVocabList);
document.getElementById('filter-mastery').addEventListener('change', renderVocabList);

document.getElementById('add-word-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const input = document.getElementById('new-word-input');
  const btn = document.getElementById('btn-add-word');
  const raw = (input.value || '').trim();
  if (!raw) return;

  btn.disabled = true;
  btn.textContent = t('translating');

  try {
    const res = await sendBg({ type: 'LOOKUP_WORD', word: raw, targetLang: UI_LANG });
    if (res?.ok && res.data) {
      await sendBg({
        type: 'SAVE_WORD',
        payload: {
          word: res.data.word,
          translation: res.data.translation,
          definitions: res.data.definitions,
          examples: res.data.examples || [],
          phonetic: res.data.phonetic,
          audio: res.data.audio,
          englishDef: res.data.englishDef
        }
      });
      input.value = '';
      await loadVocab();
    }
  } finally {
    btn.disabled = false;
    btn.textContent = t('addWordBtn');
  }
});

function csvCell(val) {
  const str = String(val || '').replace(/\r?\n/g, ' ');
  return `"${str.replace(/"/g, '""')}"`;
}

document.getElementById('btn-export-anki')?.addEventListener('click', () => {
  if (!vocab.length) return;
  const header = 'Word,Translation,Context,Phonetic';
  const rows = vocab.map((w) =>
    [csvCell(w.word), csvCell(w.translation), csvCell(w.contextSentence), csvCell(w.phonetic)].join(',')
  );
  // UTF-8 BOM so Turkish characters open cleanly in Excel & Anki
  const csv = '\uFEFF' + [header, ...rows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `gokturksub-anki-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
});

document.getElementById('btn-export').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(vocab, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `gokturksub-kelimeler-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
});

const importInput = document.getElementById('import-file-input');
document.getElementById('btn-import')?.addEventListener('click', () => {
  importInput?.click();
});

importInput?.addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const text = await file.text();
    let items = [];

    if (file.name.toLowerCase().endsWith('.json') || text.trim().startsWith('[')) {
      const parsed = JSON.parse(text);
      if (Array.isArray(parsed)) items = parsed;
    } else {
      // Parse CSV / TSV (supports Anki exports & simple word,translation lists)
      const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim());
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const delimiter = line.includes('\t') ? '\t' : ',';
        const cols = parseDelimitedLine(line, delimiter);
        const w = (cols[0] || '').trim();
        const tr = (cols[1] || '').trim();
        if (i === 0 && w.toLowerCase() === 'word') continue; // skip header
        if (w) {
          items.push({
            word: w,
            translation: tr,
            contextSentence: (cols[2] || '').trim(),
            phonetic: (cols[3] || '').trim()
          });
        }
      }
    }

    if (items.length > 0) {
      const res = await sendBg({ type: 'IMPORT_WORDS', items });
      await loadVocab();
      alert(t('importSuccess', { count: res?.added || 0 }));
    } else {
      alert(t('importEmpty'));
    }
  } catch (err) {
    alert(t('importError', { err: err?.message || err }));
  } finally {
    importInput.value = '';
  }
});

function parseDelimitedLine(line, delimiter) {
  const result = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current);
  return result;
}

loadVocab();
