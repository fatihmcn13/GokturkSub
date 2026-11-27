// LinguaTube Modular Platform Adapters
// Supports: YouTube, Netflix, Amazon Prime Video

(() => {
  function pickBestVideoElement() {
    const videos = Array.from(document.querySelectorAll('video')).filter((v) => {
      const rect = v.getBoundingClientRect();
      return rect.width >= 160 && rect.height >= 120;
    });
    if (!videos.length) return document.querySelector('video');

    // Prefer a currently playing visible video
    const playing = videos.find((v) => !v.paused && v.readyState >= 2);
    if (playing) return playing;

    // Otherwise pick the largest visible video in viewport
    let best = videos[0];
    let bestArea = 0;
    const vh = window.innerHeight || 800;
    for (const v of videos) {
      const r = v.getBoundingClientRect();
      const visH = Math.max(0, Math.min(r.bottom, vh) - Math.max(r.top, 0));
      const area = r.width * visH;
      if (area > bestArea) {
        bestArea = area;
        best = v;
      }
    }
    return best;
  }

  function collectText(nodes) {
    return Array.from(nodes || [])
      .map((n) => (n.textContent || '').trim())
      .filter(Boolean)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  const ADAPTERS = {
    youtube: {
      id: 'youtube',
      name: 'YouTube',
      usesFloatingDock: false,
      dockPosition: 'bottom-right',
      getMediaId() {
        try {
          const url = new URL(window.location.href);
          if (url.pathname === '/watch') return `yt:${url.searchParams.get('v') || ''}`;
          if (url.pathname.startsWith('/shorts/')) return `yt:${url.pathname.split('/')[2] || ''}`;
        } catch {}
        return '';
      },
      getVideoTitle() {
        const h1 =
          document.querySelector('ytd-watch-metadata h1 yt-formatted-string') ||
          document.querySelector('h1.ytd-video-primary-info-renderer');
        return (h1?.textContent || document.title || '').replace(/\s*-\s*YouTube\s*$/, '').trim();
      },
      getVideoElement() {
        return document.querySelector('#movie_player video') || pickBestVideoElement();
      },
      getPlayerContainer() {
        return document.querySelector('#movie_player');
      },
      getNativeCaptionText(container) {
        return collectText((container || document).querySelectorAll('.ytp-caption-segment'));
      }
    },

    netflix: {
      id: 'netflix',
      name: 'Netflix',
      usesFloatingDock: true,
      dockPosition: 'bottom-right',
      getMediaId() {
        const m = window.location.pathname.match(/\/watch\/(\d+)/);
        return m ? `nf:${m[1]}` : '';
      },
      getVideoTitle() {
        const titleEl =
          document.querySelector('[data-uia="video-title"]') ||
          document.querySelector('.ellipsize-text');
        return (titleEl?.textContent || document.title || 'Netflix').replace(/\s*-\s*Netflix\s*$/, '').trim();
      },
      getVideoElement() {
        return pickBestVideoElement();
      },
      getPlayerContainer() {
        return (
          document.querySelector('.watch-video--player-view') ||
          document.querySelector('.watch-video') ||
          document.querySelector('[data-uia="player"]') ||
          document.body
        );
      },
      getNativeCaptionText(container) {
        return collectText((container || document).querySelectorAll('.player-timedtext-text-container span'));
      }
    },

    prime: {
      id: 'prime',
      name: 'Prime Video',
      usesFloatingDock: true,
      dockPosition: 'bottom-right',
      getMediaId() {
        const video = pickBestVideoElement();
        if (!video) return '';
        return `pv:${window.location.pathname}`;
      },
      getVideoTitle() {
        const titleEl =
          document.querySelector('.atvwebplayersdk-title-text') ||
          document.querySelector('h1');
        return (titleEl?.textContent || document.title || 'Prime Video').trim();
      },
      getVideoElement() {
        return pickBestVideoElement();
      },
      getPlayerContainer() {
        return (
          document.querySelector('.webPlayerSDKContainer') ||
          document.querySelector('.atvwebplayersdk-overlays-container') ||
          document.querySelector('#dv-web-player') ||
          document.body
        );
      },
      getNativeCaptionText(container) {
        return collectText(
          (container || document).querySelectorAll('.atvwebplayersdk-captions-text, .f35bt6a')
        );
      }
    }
  };

  function detectPlatform() {
    const host = window.location.hostname.toLowerCase();
    if (host.includes('youtube.com')) return ADAPTERS.youtube;
    if (host.includes('netflix.com')) return ADAPTERS.netflix;
    if (host.includes('primevideo.com') || host.includes('amazon.com')) return ADAPTERS.prime;
    return ADAPTERS.youtube;
  }

  window.LinguaTubePlatform = detectPlatform();
})();
