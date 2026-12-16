(function () {
  'use strict';

  window.Caisse = window.Caisse || {};

  // ---- ICONS & VISUAL PRESETS ----

  var COLOR_SWATCHES = [
    '#b91c1c', // Crimson
    '#dc2626', // Festive Red
    '#ea580c', // Spiced Orange
    '#d97706', // Warm Amber
    '#ca8a04', // Gold
    '#15803d', // Pine Green
    '#0f766e', // Teal
    '#0284c7', // Winter Blue
    '#2563eb', // Royal Blue
    '#6d28d9', // Plum
    '#be185d', // Berry
    '#475569'  // Slate
  ];

  var COLOR_NAMES = {
    '#b91c1c': 'Crimson',
    '#dc2626': 'Festive Red',
    '#ea580c': 'Spiced Orange',
    '#d97706': 'Warm Amber',
    '#ca8a04': 'Gold',
    '#15803d': 'Pine Green',
    '#0f766e': 'Teal',
    '#0284c7': 'Winter Blue',
    '#2563eb': 'Royal Blue',
    '#6d28d9': 'Plum',
    '#be185d': 'Berry',
    '#475569': 'Slate'
  };

  var PRESET_EMOJIS = [
    '☕', '🍷', '🍫', '🧃', '🧋', '🍵',
    '🥞', '🧇', '🍪', '🧁', '🍰', '🥨',
    '🌭', '🍕', '🍿', '🍬', '🍎', '🥐',
    '🎄', '🎁', '🕯️', '⭐', '❄️', '🔔',
    '🧣', '🧤', '🧦', '🎨', '🧸', '📚',
    '🎟️', '💐', '🍯', '🫙', '🧼', '🛍️',
    '❤️', '✨'
  ];

  var PROJECT_EMOJIS = ['🎄', '🧁', '☕', '🎁', '🏫', '🛍️', '🎟️', '⭐', '🎨', '🍿', '💐', '🎪'];

  var SVG_PATHS = {
    cart: '<circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M2.5 3h2.8l2.2 11.2a1.5 1.5 0 0 0 1.5 1.2h9.2a1.5 1.5 0 0 0 1.45-1.14L21.5 7H6.2"/>',
    cash: '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 12h.01M18 12h.01"/>',
    card: '<rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/><line x1="6" y1="15" x2="10" y2="15"/>',
    split: '<path d="M16 3h5v5"/><path d="M8 3H3v5"/><path d="M12 22v-8.3a4 4 0 0 0-1.17-2.83L3 3"/><path d="m15 9 6-6"/>',
    chart: '<line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/><line x1="2" y1="20" x2="22" y2="20"/>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
    plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
    minus: '<line x1="5" y1="12" x2="19" y2="12"/>',
    trash: '<polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>',
    edit: '<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>',
    lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    unlock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.6-1.7"/>',
    soundOn: '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/>',
    soundOff: '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
    upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>',
    print: '<polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
    camera: '<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>',
    check: '<polyline points="20 6 9 17 4 12"/>',
    close: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
    hold: '<rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/>',
    undo: '<polyline points="9 14 4 9 9 4"/><path d="M20 20v-7a4 4 0 0 0-4-4H4"/>',
    folder: '<path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>',
    copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    chevronDown: '<polyline points="6 9 12 15 18 9"/>',
    arrowUp: '<line x1="12" y1="19" x2="12" y2="5"/><polyline points="5 12 12 5 19 12"/>',
    arrowDown: '<line x1="12" y1="5" x2="12" y2="19"/><polyline points="19 12 12 19 5 12"/>',
    search: '<circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>',
    sparkles: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z"/><path d="M5 3v4M3 5h4M19 17v4M17 19h4"/>',
    image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
    sun: '<circle cx="12" cy="12" r="4"/><line x1="12" y1="2" x2="12" y2="4"/><line x1="12" y1="20" x2="12" y2="22"/><line x1="4.93" y1="4.93" x2="6.34" y2="6.34"/><line x1="17.66" y1="17.66" x2="19.07" y2="19.07"/><line x1="2" y1="12" x2="4" y2="12"/><line x1="20" y1="12" x2="22" y2="12"/><line x1="6.34" y1="17.66" x2="4.93" y2="19.07"/><line x1="19.07" y1="4.93" x2="17.66" y2="6.34"/>'
  };

  function svg(name, size) {
    var px = size || 20;
    var body = SVG_PATHS[name] || '';
    return (
      '<svg class="icon icon-' +
      escapeHtml(name) +
      '" width="' +
      px +
      '" height="' +
      px +
      '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      body +
      '</svg>'
    );
  }

  // ---- AUDIO FEEDBACK ----

  var audioCtx = null;

  function isSoundEnabled() {
    try {
      var app = window.Caisse && window.Caisse.app;
      if (app && app.state && app.state.settings && app.state.settings.soundEnabled === false) {
        return false;
      }
      return true;
    } catch (err) {
      return true;
    }
  }

  function getAudioContext() {
    if (!audioCtx) {
      var AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtor) return null;
      audioCtx = new AudioCtor();
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(function () {});
    }
    return audioCtx;
  }

  function playTap() {
    if (!isSoundEnabled()) return;
    try {
      var ctx = getAudioContext();
      if (!ctx) return;

      var now = ctx.currentTime;
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(660, now);
      osc.frequency.exponentialRampToValueAtTime(340, now + 0.045);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.09, now + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      osc.stop(now + 0.055);
    } catch (err) {
      // Ignore audio errors
    }
  }

  function playSuccess() {
    if (!isSoundEnabled()) return;
    try {
      var ctx = getAudioContext();
      if (!ctx) return;

      var now = ctx.currentTime;
      var notes = [
        { freq: 880, start: 0, dur: 0.14, peak: 0.1 },
        { freq: 1318.5, start: 0.095, dur: 0.24, peak: 0.12 }
      ];

      for (var i = 0; i < notes.length; i++) {
        var n = notes[i];
        var osc = ctx.createOscillator();
        var gain = ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(n.freq, now + n.start);

        gain.gain.setValueAtTime(0.001, now + n.start);
        gain.gain.linearRampToValueAtTime(n.peak, now + n.start + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.001, now + n.start + n.dur);

        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.start(now + n.start);
        osc.stop(now + n.start + n.dur + 0.02);
      }
    } catch (err) {
      // Ignore audio errors
    }
  }

  function playError() {
    if (!isSoundEnabled()) return;
    try {
      var ctx = getAudioContext();
      if (!ctx) return;

      var now = ctx.currentTime;
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(190, now);
      osc.frequency.linearRampToValueAtTime(135, now + 0.14);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.06, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      osc.stop(now + 0.16);
    } catch (err) {
      // Ignore audio errors
    }
  }

  // ---- MEDIA & STRING HELPERS ----

  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function compressImageFile(file, maxSize, quality) {
    var targetSize = maxSize || 360;
    var jpegQuality = typeof quality === 'number' ? quality : 0.82;

    return new Promise(function (resolve, reject) {
      if (!file) {
        reject(new Error('No file provided'));
        return;
      }

      var reader = new FileReader();
      reader.onerror = function () {
        reject(new Error('Failed to read image file'));
      };
      reader.onload = function (evt) {
        var img = new Image();
        img.onerror = function () {
          reject(new Error('Invalid image file'));
        };
        img.onload = function () {
          try {
            var srcW = img.naturalWidth || img.width;
            var srcH = img.naturalHeight || img.height;
            if (!srcW || !srcH) {
              reject(new Error('Empty image dimensions'));
              return;
            }

            // Center-crop to a clean square for uniform POS tiles, capped at targetSize
            var side = Math.min(srcW, srcH);
            var sx = Math.floor((srcW - side) / 2);
            var sy = Math.floor((srcH - side) / 2);
            var outSize = Math.min(targetSize, side);

            var canvas = document.createElement('canvas');
            canvas.width = outSize;
            canvas.height = outSize;
            var ctx = canvas.getContext('2d');
            if (!ctx) {
              resolve(evt.target.result);
              return;
            }

            // Fill light background in case source PNG has transparency
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, outSize, outSize);
            ctx.drawImage(img, sx, sy, side, side, 0, 0, outSize, outSize);

            var dataUrl = canvas.toDataURL('image/jpeg', jpegQuality);
            resolve(dataUrl);
          } catch (err) {
            reject(err);
          }
        };
        img.src = evt.target.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function downloadTextFile(filename, content, mimeType) {
    var type = mimeType || 'text/plain;charset=utf-8';
    var blob = new Blob([content], { type: type });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename || 'export.txt';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      try {
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      } catch (err) {
        // Ignore cleanup errors
      }
    }, 1000);
  }

  window.Caisse.icons = {
    COLOR_SWATCHES: COLOR_SWATCHES,
    COLOR_NAMES: COLOR_NAMES,
    PRESET_EMOJIS: PRESET_EMOJIS,
    PROJECT_EMOJIS: PROJECT_EMOJIS,
    svg: svg
  };

  window.Caisse.audio = {
    playTap: playTap,
    playSuccess: playSuccess,
    playError: playError
  };

  window.Caisse.media = {
    escapeHtml: escapeHtml,
    compressImageFile: compressImageFile,
    downloadTextFile: downloadTextFile
  };
})();
