// LinguaTube MAIN-world script: intercepts YouTube timedtext responses
// so we get full subtitle tracks with exact timestamps (including POT-authenticated requests).

(function () {
  if (window.__linguaTubeInjected) return;
  window.__linguaTubeInjected = true;

  function decodeHtmlEntities(str) {
    if (!str) return '';
    return str
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&#x27;/g, "'")
      .replace(/&nbsp;/g, ' ')
      .replace(/\n+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function parseJson3(data) {
    if (!data || !Array.isArray(data.events)) return [];
    const rawCues = [];

    for (const ev of data.events) {
      if (!Array.isArray(ev.segs)) continue;
      const start = (ev.tStartMs || 0) / 1000;
      const dur = (ev.dDurationMs || 2500) / 1000;
      const wordTimings = [];
      let fullText = '';

      for (const s of ev.segs) {
        if (!s || typeof s.utf8 !== 'string') continue;
        const piece = s.utf8.replace(/\n+/g, ' ');
        fullText += piece;
        const wordsInPiece = piece.match(/[a-zA-Z0-9']+/g);
        if (wordsInPiece && typeof s.tOffsetMs === 'number') {
          const tSec = start + s.tOffsetMs / 1000;
          wordsInPiece.forEach(() => wordTimings.push(tSec));
        } else if (wordsInPiece) {
          wordsInPiece.forEach(() => wordTimings.push(start));
        }
      }

      const text = fullText.replace(/\s+/g, ' ').trim();
      if (!text) continue;

      const hasRealOffsets = ev.segs.some((s) => typeof s?.tOffsetMs === 'number' && s.tOffsetMs > 0);
      rawCues.push({
        start,
        end: start + dur,
        text,
        wordTimings: hasRealOffsets ? wordTimings : null
      });
    }

    return normalizeCues(rawCues);
  }

  function parseXml(xmlText) {
    const cues = [];
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(xmlText, 'text/xml');

      // Format 1: <text start="1.23" dur="2.5">...</text>
      const textNodes = doc.querySelectorAll('text');
      if (textNodes.length > 0) {
        textNodes.forEach((node) => {
          const start = parseFloat(node.getAttribute('start') || '0');
          const dur = parseFloat(node.getAttribute('dur') || '2.5');
          const text = decodeHtmlEntities(node.textContent || '');
          if (text) cues.push({ start, end: start + dur, text });
        });
        return normalizeCues(cues);
      }

      // Format 2: <p t="1230" d="2500"><s>...</s></p>
      const pNodes = doc.querySelectorAll('p');
      pNodes.forEach((node) => {
        const start = parseFloat(node.getAttribute('t') || '0') / 1000;
        const dur = parseFloat(node.getAttribute('d') || '2500') / 1000;
        const text = decodeHtmlEntities(node.textContent || '');
        if (text) cues.push({ start, end: start + dur, text });
      });
    } catch {
      // Ignore parse errors
    }
    return normalizeCues(cues);
  }

  const ABBREV_REGEX = /^(mr|mrs|ms|dr|prof|sr|jr|st|vs|etc|e\.g|i\.e|u\.s|u\.k)\.$/i;

  function isSentenceEndToken(rawToken) {
    const t = (rawToken || '').trim();
    if (!t) return false;
    if (ABBREV_REGEX.test(t)) return false;
    // Ignore decimal numbers like 3.5 or 1.0
    if (/^\d+\.\d+$/.test(t)) return false;
    return /[.!?]["'”’)\]]*$/.test(t);
  }

  function flattenCuesToWordStream(cues) {
    const stream = [];

    for (let i = 0; i < cues.length; i++) {
      const cue = cues[i];
      const rawTokens = (cue.text || '').split(/\s+/).filter(Boolean);
      if (!rawTokens.length) continue;

      const dur = Math.max(0.15, cue.end - cue.start);
      const hasExactTimings =
        Array.isArray(cue.wordTimings) && cue.wordTimings.length === rawTokens.length;

      const totalWeight = rawTokens.reduce((sum, tok) => sum + Math.max(2, tok.length), 0);
      let cursor = cue.start;

      for (let j = 0; j < rawTokens.length; j++) {
        const tok = rawTokens[j];
        const wStart = hasExactTimings ? cue.wordTimings[j] : cursor;
        const tokDur = (Math.max(2, tok.length) / totalWeight) * dur;
        cursor += tokDur;
        const wEnd = hasExactTimings
          ? j + 1 < rawTokens.length
            ? Math.max(wStart + 0.05, cue.wordTimings[j + 1])
            : Math.max(wStart + 0.1, cue.end)
          : cursor;

        stream.push({
          raw: tok,
          start: wStart,
          end: wEnd
        });
      }
    }

    return stream;
  }

  function rebuildFullSentences(cues) {
    const words = flattenCuesToWordStream(cues);
    if (!words.length) return [];

    const sentences = [];
    let buf = [];

    const flush = (sliceCount) => {
      const take = typeof sliceCount === 'number' ? buf.splice(0, sliceCount) : buf.splice(0, buf.length);
      if (!take.length) return;
      const text = take.map((w) => w.raw).join(' ').replace(/\s+/g, ' ').trim();
      if (!text) return;

      // Build wordTimings aligned specifically to /[a-zA-Z0-9']+/ tokens rendered by content.js
      const wordTimings = [];
      for (const item of take) {
        const subWords = item.raw.match(/[a-zA-Z0-9']+/g);
        if (subWords) {
          subWords.forEach(() => wordTimings.push(item.start));
        }
      }

      sentences.push({
        start: take[0].start,
        end: Math.max(take[take.length - 1].end, take[0].start + 0.4),
        text,
        wordTimings
      });
    };

    for (let i = 0; i < words.length; i++) {
      const w = words[i];
      const prev = buf.length ? buf[buf.length - 1] : null;

      // Split if there is a clear silence gap between spoken words
      if (prev && w.start - prev.end >= 1.35) {
        flush();
      }

      buf.push(w);

      // 1. Primary split: true sentence-ending punctuation (., ?, !) even mid-cue!
      if (isSentenceEndToken(w.raw)) {
        flush();
        continue;
      }

      // 2. Safety cap for unpunctuated auto-generated captions: split nicely at a comma or ~24 words
      if (buf.length >= 24) {
        let commaIdx = -1;
        for (let k = buf.length - 1; k >= 10; k--) {
          if (/[,;:—-]$/.test(buf[k].raw)) {
            commaIdx = k + 1;
            break;
          }
        }
        flush(commaIdx > 0 ? commaIdx : buf.length);
      }
    }

    flush();

    // Ensure non-overlapping timestamps between consecutive sentences
    for (let i = 0; i < sentences.length - 1; i++) {
      if (sentences[i].end > sentences[i + 1].start) {
        sentences[i].end = sentences[i + 1].start;
      }
    }

    return sentences;
  }

  function normalizeCues(rawCues) {
    if (!rawCues.length) return [];
    const cleaned = [];
    for (let i = 0; i < rawCues.length; i++) {
      const curr = rawCues[i];
      const prev = cleaned[cleaned.length - 1];
      // Skip exact duplicate consecutive text
      if (prev && prev.text === curr.text && Math.abs(curr.start - prev.start) < 1.5) {
        prev.end = Math.max(prev.end, curr.end);
        continue;
      }
      // Trim overlapping end time of previous cue so cues don't fight each other
      if (prev && prev.end > curr.start) {
        prev.end = curr.start;
      }
      cleaned.push({ ...curr });
    }
    return rebuildFullSentences(cleaned);
  }

  function parseTimecodeToSec(str, tickRate = 10000000) {
    const s = (str || '').trim();
    if (!s) return 0;
    if (s.endsWith('t')) {
      return parseFloat(s.slice(0, -1)) / tickRate;
    }
    if (s.endsWith('ms')) {
      return parseFloat(s.slice(0, -2)) / 1000;
    }
    if (s.endsWith('s')) {
      return parseFloat(s.slice(0, -1));
    }
    const parts = s.replace(',', '.').split(':');
    if (parts.length === 3) {
      return parseFloat(parts[0]) * 3600 + parseFloat(parts[1]) * 60 + parseFloat(parts[2]);
    }
    if (parts.length === 2) {
      return parseFloat(parts[0]) * 60 + parseFloat(parts[1]);
    }
    return parseFloat(s) || 0;
  }

  function parseWebVtt(vttText) {
    const cues = [];
    const lines = (vttText || '').replace(/\r/g, '').split('\n');
    let i = 0;
    while (i < lines.length) {
      const line = lines[i].trim();
      if (line.includes('-->')) {
        const [startRaw, endPart] = line.split('-->');
        const endRaw = (endPart || '').trim().split(/\s+/)[0];
        const start = parseTimecodeToSec(startRaw);
        const end = parseTimecodeToSec(endRaw);
        i++;
        const textLines = [];
        while (i < lines.length && lines[i].trim() !== '') {
          textLines.push(lines[i].trim());
          i++;
        }
        const text = decodeHtmlEntities(textLines.join(' ').replace(/<[^>]+>/g, ' '));
        if (text && end > start) {
          cues.push({ start, end, text });
        }
      } else {
        i++;
      }
    }
    return normalizeCues(cues);
  }

  function parseTtml(xmlText) {
    const cues = [];
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(xmlText, 'text/xml');
      const ttNode = doc.querySelector('tt');
      const tickRate = parseFloat(ttNode?.getAttribute('ttp:tickRate') || ttNode?.getAttribute('tickRate') || '10000000') || 10000000;
      const pNodes = doc.querySelectorAll('p');

      pNodes.forEach((node) => {
        const beginAttr = node.getAttribute('begin');
        if (!beginAttr) return;
        const endAttr = node.getAttribute('end');
        const durAttr = node.getAttribute('dur');
        const start = parseTimecodeToSec(beginAttr, tickRate);
        const end = endAttr
          ? parseTimecodeToSec(endAttr, tickRate)
          : start + (durAttr ? parseTimecodeToSec(durAttr, tickRate) : 2.5);

        // Replace <br/> with space before extracting text
        const clone = node.cloneNode(true);
        clone.querySelectorAll('br').forEach((br) => br.replaceWith(' '));
        const text = decodeHtmlEntities(clone.textContent || '');
        if (text && end > start) {
          cues.push({ start, end, text });
        }
      });
    } catch {
      // ignore
    }
    return normalizeCues(cues);
  }

  function looksLikeSubtitleRequest(urlStr) {
    if (!urlStr) return false;
    const u = urlStr.toLowerCase();
    const host = window.location.hostname;
    if (host.includes('youtube.com')) return u.includes('/api/timedtext');
    if (host.includes('netflix.com')) return u.includes('nflxvideo.net') || u.includes('timedtext') || u.includes('.dfxp') || u.includes('.xml');
    if (host.includes('primevideo.com') || host.includes('amazon.com')) {
      return u.includes('.ttml') || u.includes('.dfxp') || u.includes('.vtt') || u.includes('subtitle') || u.includes('caption');
    }
    return false;
  }

  function handleSubtitleResponse(urlStr, bodyText) {
    try {
      const trimmed = (bodyText || '').trim();
      if (!trimmed || trimmed.length > 3_000_000) return;

      const host = window.location.hostname;
      let cues = [];
      let videoId = '';
      let lang = '';

      if (host.includes('youtube.com')) {
        const url = new URL(urlStr, window.location.origin);
        videoId = url.searchParams.get('v') || new URLSearchParams(window.location.search).get('v') || '';
        lang = url.searchParams.get('lang') || '';
        const tlang = url.searchParams.get('tlang') || '';
        if (tlang) return;

        if (trimmed.startsWith('{')) {
          cues = parseJson3(JSON.parse(trimmed));
        } else if (trimmed.startsWith('<')) {
          cues = parseXml(trimmed);
        }
      } else {
        if (trimmed.startsWith('WEBVTT')) {
          cues = parseWebVtt(trimmed);
        } else if ((trimmed.startsWith('<?xml') || trimmed.startsWith('<tt')) && trimmed.includes('begin=')) {
          cues = parseTtml(trimmed);
        } else if (trimmed.startsWith('<') && (trimmed.includes('<text ') || trimmed.includes('<p t='))) {
          cues = parseXml(trimmed);
        }
      }

      if (cues.length > 0) {
        window.postMessage(
          {
            source: 'LINGUATUBE_INJECTED',
            type: 'SUBTITLES_LOADED',
            videoId,
            lang,
            cues
          },
          '*'
        );
      }
    } catch {
      // Ignore non-parseable responses
    }
  }

  // Hook window.fetch
  const origFetch = window.fetch;
  window.fetch = async function (...args) {
    const response = await origFetch.apply(this, args);
    try {
      const reqUrl = typeof args[0] === 'string' ? args[0] : args[0]?.url || '';
      const contentType = (response.headers?.get('content-type') || '').toLowerCase();
      const maybeSub =
        looksLikeSubtitleRequest(reqUrl) ||
        contentType.includes('vtt') ||
        contentType.includes('ttml') ||
        contentType.includes('ttaf');

      if (maybeSub) {
        const clone = response.clone();
        clone.text().then((text) => handleSubtitleResponse(reqUrl, text)).catch(() => {});
      }
    } catch {
      // ignore
    }
    return response;
  };

  // Hook XMLHttpRequest
  const origOpen = XMLHttpRequest.prototype.open;
  const origSend = XMLHttpRequest.prototype.send;

  XMLHttpRequest.prototype.open = function (method, url, ...rest) {
    this.__ltUrl = typeof url === 'string' ? url : '';
    return origOpen.call(this, method, url, ...rest);
  };

  XMLHttpRequest.prototype.send = function (...args) {
    if (this.__ltUrl && looksLikeSubtitleRequest(this.__ltUrl)) {
      this.addEventListener('load', () => {
        try {
          if (typeof this.responseText === 'string') {
            handleSubtitleResponse(this.__ltUrl, this.responseText);
          }
        } catch {
          // ignore
        }
      });
    }
    return origSend.apply(this, args);
  };

  // Allow content script to nudge YouTube's caption track to load if needed
  window.addEventListener('message', (event) => {
    if (event.source !== window) return;
    if (event.data?.source !== 'LINGUATUBE_CONTENT') return;

    if (event.data.type === 'NUDGE_CAPTIONS') {
      try {
        const player = document.querySelector('#movie_player');
        if (!player || typeof player.getOption !== 'function') return;
        const tracks = player.getOption('captions', 'tracklist');
        if (Array.isArray(tracks) && tracks.length > 0) {
          const enTrack =
            tracks.find((t) => t.languageCode === 'en' && t.kind !== 'asr') ||
            tracks.find((t) => t.languageCode?.startsWith('en')) ||
            tracks[0];
          if (enTrack) {
            player.loadModule('captions');
            player.setOption('captions', 'track', enTrack);
          }
        }
      } catch {
        // ignore
      }
    }
  });
})();
