// GokturkSub Automatic UI Internationalization (Turkish / English)
// Automatically follows the user's browser / OS language.

(() => {
  const rawLang = (
    (typeof chrome !== 'undefined' && chrome.i18n && typeof chrome.i18n.getUILanguage === 'function'
      ? chrome.i18n.getUILanguage()
      : '') ||
    (typeof navigator !== 'undefined' ? navigator.language : '') ||
    'en'
  ).toLowerCase();

  const detectedLang = rawLang.startsWith('tr') ? 'tr' : 'en';
  let lang = detectedLang;

  function resolveLang(pref) {
    if (pref === 'tr' || pref === 'en') return pref;
    return detectedLang;
  }

  function setLang(pref) {
    lang = resolveLang(pref);
    return lang;
  }

  function getLang() {
    return lang;
  }

  const STRINGS = {
    tr: {
      // Popup
      uiLangLabel: 'Arayüz Dili',
      uiLangAuto: 'Otomatik',
      popupSubtitle: 'Çift Altyazı & Kelime Stüdyosu',
      toggleExtensionTitle: 'Eklentiyi Aç / Kapat',
      statSaved: 'Kayıtlı',
      statDue: 'Bugün Tekrar',
      statStreak: 'Gün Seri',
      openPracticeBtn: '🎯 Alıştırma & Kelime Defterini Aç',
      subtitleSettings: 'Altyazı Ayarları',
      showOriginalSub: 'Orijinal Altyazıyı Göster',
      showTranslatedSub: 'Çeviri Altyazıyı Göster',
      pauseOnHover: 'Kelimeye Gelince Duraklat',
      pauseAfterCue: 'Cümle Sonunda Duraklat',
      rightTranscript: 'Sağ Transkript Paneli',
      subtitleSize: 'Altyazı Boyutu',
      recentWords: 'Son Kaydedilen Kelimeler',
      recentEmpty: "Henüz kelime kaydetmedin. Videoda bir altyazı kelimesine tıkla!",
      listen: 'Dinle',
      scPrev: 'Önceki',
      scRepeat: 'Tekrar',
      scNext: 'Sonraki',
      scLoop: 'Döngü',

      // Player overlay & panel
      transcriptBtnTitle: 'GokturkSub Transkript Panelini Aç/Kapat',
      settingsBtnTitle: 'GokturkSub Ayarları & Altyazı Stili',
      loopBadge: '🔁 Cümle döngüde · Kapatmak için R',
      autoPauseBadge: '⏸ Cümle sonu duraklatıldı · Devam için Space',
      subChecking: 'Altyazı kontrol ediliyor...',
      subActive: '🟢 {platform} altyazısı aktif ({count} cümle)',
      subLiveDom: '🟡 {platform} canlı altyazı okunuyor',
      subNone: '⚠️ {platform}: Altyazı kaynağı (CC) bulunamadı',
      noSubToast: '⚠️ {platform}: Bu videoda kapalı altyazı (CC) bulunamadı. Gömülü yazılar okunamaz.',
      langAuto: 'Oto (Kaynak)',
      langEn: 'İngilizce',
      langTr: 'Türkçe',
      langDe: 'Almanca',
      langEs: 'İspanyolca',
      langFr: 'Fransızca',
      langIt: 'İtalyanca',
      langJa: 'Japonca',
      langKo: 'Korece',
      originalTop: 'Orijinal Altyazı (Üst)',
      translatedBottom: 'Çeviri Altyazı (Alt)',
      neuralDubbing: '🎙️ Neural Türkçe Dublaj',
      dubChecking: 'Kontrol ediliyor...',
      dubOnline: '🟢 Neural sunucu bağlı',
      dubOffline: '🔴 Sunucu kapalı (DublajBaslat.bat)',
      karaokeHighlight: 'Konuşulan Kelime Vurgusu',
      hoverPause: 'Üzerine Gelince Duraklat',
      cueEndPause: 'Cümle Sonunda Duraklat',
      enFontSize: 'Üst Altyazı Boyutu',
      trFontSize: 'Alt Altyazı Boyutu',
      bgOpacity: 'Arka Plan Opaklığı',
      verticalPos: 'Dikey Konum',
      colorTheme: 'Renk Teması',
      openPracticeShort: '🎯 Kelime Defteri & Alıştırma',

      // Transcript drawer
      transcriptTitle: '📜 Canlı Transkript',
      transcriptSearchPlaceholder: 'Altyazılarda ara...',
      transcriptAutoPause: '⏸ Cümle Sonu',
      transcriptAutoPauseTitle: 'Her cümle bittiğinde videoyu otomatik duraklat',
      transcriptWaiting: 'Altyazılar bekleniyor... Videoda CC (Altyazılar) açık olduğundan emin ol.',
      transcriptNoMatch: 'Aramana uygun altyazı satırı bulunamadı.',
      close: 'Kapat',

      // Word tooltip
      translating: 'Çevriliyor...',
      translateError: 'Çeviri alınamadı.',
      phraseBadge: 'KALIP',
      contextPhraseLabel: '🔗 Bağlamdaki Kalıp',
      examplesLabel: '💬 Örnek Cümleler',
      savedBtn: '★ Kaydedildi',
      saveWordBtn: '☆ Kelimeyi Kaydet',
      savePhraseBtn: '☆ Kalıbı Kaydet',
      dragHint: 'İpucu: Birden fazla kelimeyi fareyle seçerek kalıp çevirebilirsin',
      pronounceTitle: 'Telaffuzu dinle',
      savePhraseQuickTitle: 'Kalıbı kaydet',
      savedTitle: 'Kayıtlı',

      // Practice Hub
      practicePageTitle: 'GokturkSub — Kelime Defteri & Alıştırma',
      practiceTagline: 'Kelime Defteri & Alıştırma Stüdyosu',
      tabVocab: '📚 Kelimelerim',
      tabFlashcards: '🃏 Bilgi Kartları',
      tabQuiz: '✅ Test',
      tabTyping: '⌨️ Yazma',
      tabListening: '🎧 Dinleme',
      hdrDays: 'Gün',
      hdrWords: 'Kelime',
      hdrMastered: 'Öğrenildi',
      dailyGoal: '🎯 Günlük Hedef',
      goalUnit: 'kelime',
      goalDone: '✓ {done} / {goal} Hedef tamam!',
      dueToday: '⏰ Bugün tekrar:',
      startReview: 'Tekrarı Başlat',
      searchPlaceholder: 'Kelime veya anlam ara...',
      filterAll: 'Tüm Seviyeler',
      filterDue: '⏰ Bugün Tekrar (SRS)',
      filterNew: 'Yeni (0/3)',
      filterLearning: 'Öğreniliyor (1-2/3)',
      filterMastered: 'Öğrenildi (3/3)',
      exportAnki: '⬇ Anki CSV',
      exportJson: '⬇ JSON',
      importBtn: '⬆ İçe Aktar',
      addWordPlaceholder: 'Manuel kelime veya kalıp ekle (ör. resilient, content creator, give up)...',
      addWordBtn: '+ Çevir & Ekle',
      emptySearchTitle: 'Aramana uygun kelime bulunamadı',
      emptySearchDesc: 'Farklı bir arama terimi veya filtre dene.',
      emptyVocabTitle: 'Kelime defterin henüz boş',
      emptyVocabDesc: 'Videolarda altyazıdaki herhangi bir kelimeye tıklayıp kaydedebilir veya yukarıdan manuel ekleyebilirsin.',
      srsDueNow: '⏰ Bugün tekrar',
      srsInDays: '📅 {days} gün sonra',
      watchInVideo: 'Videoda Gör',
      addedManually: 'Manuel eklendi',
      deleteTitle: 'Sil',
      emptyPracticeTitle: 'Alıştırma için henüz kelimen yok',
      emptyPracticeDesc: 'Videolarda altyazıdaki kelimelere tıklayıp kaydet veya "Kelimelerim" sekmesinden birkaç kelime ekle.',
      fcDoneTitle: '🎉 Bilgi Kartları Tamamlandı!',
      fcDoneDesc: 'Doğru bildiğin kelimelerin seviyesi artırıldı.',
      restart: 'Tekrar Başla',
      cardProgress: 'Kart {cur} / {total}',
      knownCount: 'Bildim: {count}',
      listenPronounce: '🔊 Telaffuzu Dinle',
      clickToFlip: 'Çeviriyi görmek için karta tıkla',
      fcAgain: '✗ Tekrar Etmeliyim',
      fcKnow: '✓ Bildim',
      examplePrefix: 'Örnek:',
      quizDoneTitle: '🏆 Test Tamamlandı!',
      quizAccuracy: 'Başarı oranı: %{pct}',
      quizRestart: 'Yeni Test Başlat',
      questionProgress: 'Soru {cur} / {total}',
      correctCount: 'Doğru: {count}',
      quizPrompt: 'Bu kelimenin karşılığı nedir?',
      typingDoneTitle: '⌨️ Yazma Alıştırması Bitti!',
      wordProgress: 'Kelime {cur} / {total}',
      typingPrompt: 'Anlamı verilen kelimeyi yaz',
      typingInputPlaceholder: 'Kelimeyi yaz...',
      checkBtn: 'Kontrol Et',
      hintBtn: '💡 İpucu',
      skipBtn: 'Geç →',
      hintPrefix: 'İpucu:',
      correctAnswerWas: 'Doğru cevap: {word}',
      greatAnswer: '✓ Harika! "{word}"',
      wrongAnswer: '✗ Doğru cevap: {word}',
      listenDoneTitle: '🎧 Dinleme Alıştırması Bitti!',
      listenProgress: 'Dinleme {cur} / {total}',
      listenPrompt: 'Sesi dinle ve duyduğun kelimeyi yaz',
      listenPlayBtn: '🔊 Dinle',
      listenSlowBtn: '🐢 Yavaş',
      listenInputPlaceholder: 'Duyduğun kelimeyi yaz...',
      listenCorrect: '✓ Süper! "{word}" → {tr}',
      listenWrong: '✗ Doğrusu: "{word}" → {tr}',
      importSuccess: '{count} yeni kelime içe aktarıldı!',
      importEmpty: 'İçe aktarılacak geçerli kelime bulunamadı.',
      importError: 'Dosya okunamadı: {err}'
    },

    en: {
      // Popup
      uiLangLabel: 'UI Language',
      uiLangAuto: 'Auto',
      popupSubtitle: 'Dual Subtitles & Vocab Studio',
      toggleExtensionTitle: 'Enable / Disable Extension',
      statSaved: 'Saved',
      statDue: 'Due Today',
      statStreak: 'Day Streak',
      openPracticeBtn: '🎯 Open Vocabulary & Practice Hub',
      subtitleSettings: 'Subtitle Settings',
      showOriginalSub: 'Show Original Subtitle',
      showTranslatedSub: 'Show Translated Subtitle',
      pauseOnHover: 'Auto-Pause on Word Hover',
      pauseAfterCue: 'Pause After Each Sentence',
      rightTranscript: 'Right Transcript Panel',
      subtitleSize: 'Subtitle Size',
      recentWords: 'Recently Saved Words',
      recentEmpty: 'No saved words yet. Click any word in a video subtitle!',
      listen: 'Listen',
      scPrev: 'Prev',
      scRepeat: 'Repeat',
      scNext: 'Next',
      scLoop: 'Loop',

      // Player overlay & panel
      transcriptBtnTitle: 'Toggle GokturkSub Transcript Panel',
      settingsBtnTitle: 'GokturkSub Settings & Subtitle Style',
      loopBadge: '🔁 Looping sentence · Press R to stop',
      autoPauseBadge: '⏸ Paused at sentence end · Press Space to continue',
      subChecking: 'Checking subtitles...',
      subActive: '🟢 {platform} subtitles active ({count} sentences)',
      subLiveDom: '🟡 {platform} live captions active',
      subNone: '⚠️ {platform}: No subtitle source (CC) found',
      noSubToast: '⚠️ {platform}: No closed captions (CC) found on this video.',
      langAuto: 'Auto (Source)',
      langEn: 'English',
      langTr: 'Turkish',
      langDe: 'German',
      langEs: 'Spanish',
      langFr: 'French',
      langIt: 'Italian',
      langJa: 'Japanese',
      langKo: 'Korean',
      originalTop: 'Original Subtitle (Top)',
      translatedBottom: 'Translated Subtitle (Bottom)',
      neuralDubbing: '🎙️ Neural Turkish Dubbing',
      dubChecking: 'Checking...',
      dubOnline: '🟢 Neural server online',
      dubOffline: '🔴 Server offline (DublajBaslat.bat)',
      karaokeHighlight: 'Spoken Word Highlight',
      hoverPause: 'Auto-Pause on Hover',
      cueEndPause: 'Pause After Sentence',
      enFontSize: 'Top Subtitle Size',
      trFontSize: 'Bottom Subtitle Size',
      bgOpacity: 'Background Opacity',
      verticalPos: 'Vertical Position',
      colorTheme: 'Color Theme',
      openPracticeShort: '🎯 Vocabulary & Practice Hub',

      // Transcript drawer
      transcriptTitle: '📜 Live Transcript',
      transcriptSearchPlaceholder: 'Search subtitles...',
      transcriptAutoPause: '⏸ Sentence Pause',
      transcriptAutoPauseTitle: 'Automatically pause video after each sentence',
      transcriptWaiting: 'Waiting for subtitles... Make sure CC (Subtitles) is turned on.',
      transcriptNoMatch: 'No matching subtitle lines found.',
      close: 'Close',

      // Word tooltip
      translating: 'Translating...',
      translateError: 'Translation failed.',
      phraseBadge: 'PHRASE',
      contextPhraseLabel: '🔗 Phrase in Context',
      examplesLabel: '💬 Example Sentences',
      savedBtn: '★ Saved',
      saveWordBtn: '☆ Save Word',
      savePhraseBtn: '☆ Save Phrase',
      dragHint: 'Tip: Drag-select multiple words to translate a phrase',
      pronounceTitle: 'Listen to pronunciation',
      savePhraseQuickTitle: 'Save phrase',
      savedTitle: 'Saved',

      // Practice Hub
      practicePageTitle: 'GokturkSub — Vocabulary & Practice Hub',
      practiceTagline: 'Vocabulary & Practice Studio',
      tabVocab: '📚 My Words',
      tabFlashcards: '🃏 Flashcards',
      tabQuiz: '✅ Quiz',
      tabTyping: '⌨️ Typing',
      tabListening: '🎧 Listening',
      hdrDays: 'Days',
      hdrWords: 'Words',
      hdrMastered: 'Mastered',
      dailyGoal: '🎯 Daily Goal',
      goalUnit: 'words',
      goalDone: '✓ {done} / {goal} Goal reached!',
      dueToday: '⏰ Due today:',
      startReview: 'Start Review',
      searchPlaceholder: 'Search word or meaning...',
      filterAll: 'All Levels',
      filterDue: '⏰ Due Today (SRS)',
      filterNew: 'New (0/3)',
      filterLearning: 'Learning (1-2/3)',
      filterMastered: 'Mastered (3/3)',
      exportAnki: '⬇ Anki CSV',
      exportJson: '⬇ JSON',
      importBtn: '⬆ Import',
      addWordPlaceholder: 'Add a word or phrase manually (e.g. resilient, content creator)...',
      addWordBtn: '+ Translate & Add',
      emptySearchTitle: 'No matching words found',
      emptySearchDesc: 'Try a different search term or filter.',
      emptyVocabTitle: 'Your vocabulary list is empty',
      emptyVocabDesc: 'Click any word in a video subtitle to save it, or add words manually above.',
      srsDueNow: '⏰ Due today',
      srsInDays: '📅 In {days}d',
      watchInVideo: 'Watch in Video',
      addedManually: 'Added manually',
      deleteTitle: 'Delete',
      emptyPracticeTitle: 'No words to practice yet',
      emptyPracticeDesc: 'Save words from video subtitles or add a few in the "My Words" tab.',
      fcDoneTitle: '🎉 Flashcards Complete!',
      fcDoneDesc: 'Mastery levels have been updated for the words you knew.',
      restart: 'Start Again',
      cardProgress: 'Card {cur} / {total}',
      knownCount: 'Known: {count}',
      listenPronounce: '🔊 Pronunciation',
      clickToFlip: 'Click card to flip',
      fcAgain: '✗ Study Again',
      fcKnow: '✓ Got It',
      examplePrefix: 'Example:',
      quizDoneTitle: '🏆 Quiz Complete!',
      quizAccuracy: 'Accuracy: {pct}%',
      quizRestart: 'Start New Quiz',
      questionProgress: 'Question {cur} / {total}',
      correctCount: 'Correct: {count}',
      quizPrompt: 'What does this word mean?',
      typingDoneTitle: '⌨️ Typing Practice Complete!',
      wordProgress: 'Word {cur} / {total}',
      typingPrompt: 'Type the word matching this meaning',
      typingInputPlaceholder: 'Type the word...',
      checkBtn: 'Check',
      hintBtn: '💡 Hint',
      skipBtn: 'Skip →',
      hintPrefix: 'Hint:',
      correctAnswerWas: 'Correct answer: {word}',
      greatAnswer: '✓ Great! "{word}"',
      wrongAnswer: '✗ Correct answer: {word}',
      listenDoneTitle: '🎧 Listening Practice Complete!',
      listenProgress: 'Listening {cur} / {total}',
      listenPrompt: 'Listen and type the word you hear',
      listenPlayBtn: '🔊 Play',
      listenSlowBtn: '🐢 Slow',
      listenInputPlaceholder: 'Type what you heard...',
      listenCorrect: '✓ Awesome! "{word}" → {tr}',
      listenWrong: '✗ Correct: "{word}" → {tr}',
      importSuccess: 'Imported {count} new words!',
      importEmpty: 'No valid words found to import.',
      importError: 'Could not read file: {err}'
    }
  };

  function t(key, vars) {
    let str = (STRINGS[lang] && STRINGS[lang][key]) || STRINGS.en[key] || key;
    if (vars) {
      for (const [k, v] of Object.entries(vars)) {
        str = str.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
      }
    }
    return str;
  }

  function applyDomTranslations(root = document) {
    root.querySelectorAll('[data-i18n]').forEach((el) => {
      el.textContent = t(el.dataset.i18n);
    });
    root.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
      el.placeholder = t(el.dataset.i18nPlaceholder);
    });
    root.querySelectorAll('[data-i18n-title]').forEach((el) => {
      el.title = t(el.dataset.i18nTitle);
    });
  }

  window.GokturkI18n = {
    get lang() {
      return lang;
    },
    getLang,
    setLang,
    t,
    applyDomTranslations
  };
})();
