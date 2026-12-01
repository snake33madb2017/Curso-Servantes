/**
 * CCSE Studio — Librería de iconos vectoriales corporativos (siluetas SVG nítidas a cualquier DPI)
 */
(function (global) {
  'use strict';

  const PATHS = {
    brand:
      '<path d="M12 3 3 7.5v1.5h18V7.5L12 3Z"/><path d="M5 10v7M9.5 10v7M14.5 10v7M19 10v7"/><path d="M3 19.5h18"/>',
    route:
      '<circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="6" r="2.5"/><path d="M8.5 18H13a3 3 0 0 0 0-6h-2a3 3 0 0 1 0-6h4.5"/>',
    clock:
      '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
    chart:
      '<path d="M4 19h16"/><rect x="6" y="12" width="3" height="7" rx="0.8"/><rect x="11" y="8" width="3" height="11" rx="0.8"/><rect x="16" y="5" width="3" height="14" rx="0.8"/>',
    settings:
      '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.08a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.08a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"/>',
    flame:
      '<path d="M12 3c.5 3.2-2.5 5-2.5 8a4.5 4.5 0 0 0 9 0c0-2.7-1.6-4.7-3.2-6.2-.2 1.4-1 2.4-2.1 2.7.5-1.6.1-3.3-1.2-4.5Z"/><path d="M12 21a6.5 6.5 0 0 1-6.5-6.5c0-3.2 2.2-5.7 4-7.5"/>',
    bolt:
      '<path d="M13 2 4.5 13h6.5L10 22l9.5-11H13l0-9Z"/>',
    refresh:
      '<path d="M20 11a8 8 0 0 0-14.5-4.5L4 8"/><path d="M4 4v4h4"/><path d="M4 13a8 8 0 0 0 14.5 4.5L20 16"/><path d="M20 20v-4h-4"/>',
    target:
      '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/>',
    bell:
      '<path d="M18 8a6 6 0 1 0-12 0c0 7-3 8.5-3 8.5h18S18 15 18 8Z"/><path d="M13.73 20a2 2 0 0 1-3.46 0"/>',
    users:
      '<path d="M16 20v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2"/><circle cx="9.5" cy="7" r="3.5"/><path d="M21 20v-2a3.5 3.5 0 0 0-2.6-3.4"/><path d="M15.5 3.7a3.5 3.5 0 0 1 0 6.6"/>',
    user:
      '<path d="M19 20v-2a4.5 4.5 0 0 0-4.5-4.5h-5A4.5 4.5 0 0 0 5 18v2"/><circle cx="12" cy="7.5" r="3.5"/>',
    graduation:
      '<path d="m2 9 10-5 10 5-10 5-10-5Z"/><path d="M6 11v5c0 1.7 2.7 3 6 3s6-1.3 6-3v-5"/><path d="M22 9v6"/>',
    landmark:
      '<path d="M3 20h18M4 10h16M6 10v7M10 10v7M14 10v7M18 10v7M12 3 3 8h18L12 3Z"/>',
    briefcase:
      '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M3 12h18"/>',
    compass:
      '<circle cx="12" cy="12" r="9"/><polygon points="15.5 8.5 13.5 13.5 8.5 15.5 10.5 10.5 15.5 8.5"/>',
    book:
      '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 0 4 22V5.5Z"/><path d="M4 18.5A2.5 2.5 0 0 1 6.5 16H20"/>',
    shield:
      '<path d="M12 3 4 6.5v5.5c0 5 3.5 8.5 8 10 4.5-1.5 8-5 8-10V6.5L12 3Z"/><path d="m9 12 2 2 4-4"/>',
    award:
      '<circle cx="12" cy="9" r="5.5"/><path d="M8.5 13.8 7 21l5-2.5L17 21l-1.5-7.2"/>',
    image:
      '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="m21 15-4.5-4.5L8 19"/>',
    zoomIn:
      '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/><path d="M11 8v6M8 11h6"/>',
    zoomOut:
      '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/><path d="M8 11h6"/>',
    check:
      '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    checkCircle:
      '<circle cx="12" cy="12" r="9"/><path d="m8.5 12.5 2.3 2.3L15.8 9.8"/>',
    x:
      '<path d="M18 6 6 18M6 6l12 12"/>',
    xCircle:
      '<circle cx="12" cy="12" r="9"/><path d="m15 9-6 6M9 9l6 6"/>',
    arrowRight:
      '<path d="M5 12h14M13 6l6 6-6 6"/>',
    arrowLeft:
      '<path d="M19 12H5M11 6l-6 6 6 6"/>',
    trash:
      '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-13M9 7V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v3"/>',
    plus:
      '<path d="M12 5v14M5 12h14"/>',
    download:
      '<path d="M12 3v12m0 0-4-4m4 4 4-4"/><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/>',
    wifiOff:
      '<path d="M2 2 22 22"/><path d="M8.5 16.5a5 5 0 0 1 7 0"/><path d="M5 12.8a10 10 0 0 1 5.2-2.5"/><path d="M14.8 10.6a10 10 0 0 1 4.2 2.2"/><circle cx="12" cy="19.5" r="1" fill="currentColor"/>',
    clipboard:
      '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1M9 10h6M9 14h6"/>',
    info:
      '<circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/>',
    starFilled:
      '<polygon points="12 2.5 14.9 8.4 21.4 9.3 16.7 13.9 17.8 20.4 12 17.3 6.2 20.4 7.3 13.9 2.6 9.3 9.1 8.4 12 2.5" fill="currentColor" stroke="none"/>',
    starEmpty:
      '<polygon points="12 2.5 14.9 8.4 21.4 9.3 16.7 13.9 17.8 20.4 12 17.3 6.2 20.4 7.3 13.9 2.6 9.3 9.1 8.4 12 2.5"/>',
    send:
      '<path d="m21 3-9.5 18-2.5-7.5L1.5 11 21 3Z"/><path d="M21 3 9 13.5"/>',
    smartphone:
      '<rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M11 18h2"/>',
    scale:
      '<path d="M12 4v16M7 20h10M4 7h16"/><path d="m6 7-2.5 6a3 3 0 0 0 5 0L6 7Z"/><path d="m18 7-2.5 6a3 3 0 0 0 5 0L18 7Z"/>',
    lock:
      '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 1 1 8 0v4"/>',
    unlock:
      '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.4-2"/>',
    mail:
      '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
    phone:
      '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.2a2 2 0 0 1 2.1-.5c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2Z"/>',
    creditCard:
      '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20M6 15h4"/>',
    fileText:
      '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6M8 13h8M8 17h5"/>',
    google:
      '<path d="M21.35 11.1H12v2.9h5.35c-.45 2.35-2.45 4-5.35 4a6 6 0 1 1 0-12c1.55 0 2.95.55 4.05 1.5l2.2-2.2A9.15 9.15 0 0 0 12 2.8a9.2 9.2 0 1 0 0 18.4c5.3 0 9.1-3.7 9.1-9 0-.65-.05-1.1-.15-1.1Z" fill="currentColor" stroke="none"/>',
    apple:
      '<path d="M16.7 12.6c0-2 1.65-3 1.72-3.05-.94-1.38-2.4-1.56-2.92-1.58-1.24-.13-2.42.73-3.05.73-.63 0-1.6-.71-2.63-.69-1.35.02-2.6.79-3.3 2-.9 1.55-.88 4.46.63 6.65.65.94 1.43 2 2.46 1.96 1-.04 1.38-.64 2.58-.64 1.2 0 1.54.64 2.59.62 1.07-.02 1.75-.96 2.4-1.9.76-1.1 1.07-2.18 1.09-2.24-.02-.01-2.09-.8-2.11-3.18ZM14.68 6.45c.54-.66.91-1.58.81-2.5-.78.03-1.74.52-2.3 1.18-.5.58-.94 1.52-.82 2.42.87.07 1.77-.44 2.31-1.1Z" fill="currentColor" stroke="none"/>',
    headphones:
      '<path d="M3 18v-6a9 9 0 0 1 18 0v6"/><path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3Z"/><path d="M3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3Z"/>',
    layers:
      '<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 12 12 17 22 12"/><polyline points="2 17 12 22 22 17"/>',
    mapPin:
      '<path d="M12 21s-6-5.2-6-10a6 6 0 1 1 12 0c0 4.8-6 10-6 10Z"/><circle cx="12" cy="11" r="2.2"/>',
    calendar:
      '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>',
    share:
      '<circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="m8.2 10.9 7.6-4.8M8.2 13.1l7.6 4.8"/>',
    play:
      '<polygon points="6 4 20 12 6 20 6 4" fill="currentColor" stroke="none"/>',
    pause:
      '<rect x="6" y="4" width="4" height="16" rx="1" fill="currentColor" stroke="none"/><rect x="14" y="4" width="4" height="16" rx="1" fill="currentColor" stroke="none"/>',
    skipForward:
      '<polygon points="5 5 15 12 5 19 5 5"/><line x1="19" y1="5" x2="19" y2="19"/>',
    skipBack:
      '<polygon points="19 5 9 12 19 19 19 5"/><line x1="5" y1="5" x2="5" y2="19"/>',
    search:
      '<circle cx="11" cy="11" r="7"/><path d="m20 20-4.2-4.2"/>',
    grid:
      '<rect x="3" y="3" width="7.5" height="7.5" rx="1.5"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="1.5"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="1.5"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.5"/>'
  };

  // Compatibilidad con perfiles antiguos guardados con emojis -> siluetas corporativas
  const LEGACY_AVATAR_MAP = {
    '🌟': 'award',
    '🧭': 'compass',
    '🦉': 'graduation',
    '📚': 'book',
    '☀️': 'shield',
    '🏛️': 'landmark',
    '🌿': 'briefcase',
    '🚀': 'user'
  };

  const AVATAR_KEYS = ['user', 'graduation', 'landmark', 'briefcase', 'compass', 'book', 'shield', 'award'];

  function icon(name, size = 18, extraClass = '') {
    const key = PATHS[name] ? name : LEGACY_AVATAR_MAP[name] || 'user';
    const cls = extraClass ? `ico ${extraClass}` : 'ico';
    return `<svg class="${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PATHS[key]}</svg>`;
  }

  function avatarIcon(avatarValue, size = 16) {
    const key = PATHS[avatarValue] ? avatarValue : LEGACY_AVATAR_MAP[avatarValue] || 'user';
    return icon(key, size, 'avatar-svg');
  }

  function levelStars(level, max = 5) {
    let out = '';
    for (let i = 1; i <= max; i++) {
      out += icon(i <= level ? 'starFilled' : 'starEmpty', 14, i <= level ? 'star-on' : 'star-off');
    }
    return out;
  }

  global.CCSEIcons = {
    icon,
    avatarIcon,
    levelStars,
    AVATAR_KEYS
  };
})(window);
