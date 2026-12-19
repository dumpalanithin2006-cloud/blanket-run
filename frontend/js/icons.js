/**
 * Blanket Run — Inline SVG Icon Set & Illustrations
 * Zero external image dependencies.
 */

function svgIcon(paths, size = 20) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
}

export const icons = {
  home: (s = 20) => svgIcon('<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5"/>', s),
  donor: (s = 20) => svgIcon('<path d="M12 21s-7-4.35-9.33-8.36C.6 9.1 2.4 5 6.3 5c2.1 0 3.7 1.15 4.7 2.5C12 6.15 13.6 5 15.7 5c3.9 0 5.7 4.1 3.63 7.64C19 16.65 12 21 12 21Z"/>', s),
  shelter: (s = 20) => svgIcon('<path d="M3 21h18"/><path d="M5 21V9l7-5 7 5v12"/><path d="M9 21v-6h6v6"/><path d="M12 8v3"/>', s),
  volunteer: (s = 20) => svgIcon('<path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 13.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/>', s),
  admin: (s = 20) => svgIcon('<rect x="3" y="3" width="7" height="9" rx="2"/><rect x="14" y="3" width="7" height="5" rx="2"/><rect x="14" y="12" width="7" height="9" rx="2"/><rect x="3" y="16" width="7" height="5" rx="2"/>', s),
  map: (s = 20) => svgIcon('<path d="M3 6.5 9 4l6 2.5L21 4v13.5L15 20l-6-2.5L3 20Z"/><path d="M9 4v13.5"/><path d="M15 6.5V20"/>', s),
  profile: (s = 20) => svgIcon('<circle cx="12" cy="8" r="4"/><path d="M4 20c0-3.5 3.6-6 8-6s8 2.5 8 6"/>', s),
  search: (s = 18) => svgIcon('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>', s),
  bell: (s = 20) => svgIcon('<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>', s),
  sun: (s = 20) => svgIcon('<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32 1.41-1.41"/>', s),
  moon: (s = 20) => svgIcon('<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>', s),
  monitor: (s = 18) => svgIcon('<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8m-4-4v4"/>', s),
  chevronLeft: (s = 18) => svgIcon('<path d="m15 18-6-6 6-6"/>', s),
  chevronRight: (s = 18) => svgIcon('<path d="m9 18 6-6-6-6"/>', s),
  close: (s = 18) => svgIcon('<path d="M18 6 6 18M6 6l12 12"/>', s),
  check: (s = 18) => svgIcon('<path d="M20 6 9 17l-5-5"/>', s),
  alert: (s = 18) => svgIcon('<path d="m10.29 3.86-8.18 14A2 2 0 0 0 3.82 21h16.36a2 2 0 0 0 1.71-3.14l-8.18-14a2 2 0 0 0-3.42 0Z"/><path d="M12 9v4m0 4h.01"/>', s),
  info: (s = 18) => svgIcon('<circle cx="12" cy="12" r="10"/><path d="M12 16v-4m0-4h.01"/>', s),
  refresh: (s = 18) => svgIcon('<path d="M3 12a9 9 0 0 1 15-6.7L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-15 6.7L3 16"/><path d="M3 21v-5h5"/>', s),
  plus: (s = 18) => svgIcon('<path d="M12 5v14M5 12h14"/>', s),
  minus: (s = 18) => svgIcon('<path d="M5 12h14"/>', s),
  edit: (s = 18) => svgIcon('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>', s),
  download: (s = 18) => svgIcon('<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>', s),
  navigation: (s = 18) => svgIcon('<polygon points="3 11 22 2 13 21 11 13 3 11"/>', s),
  clock: (s = 16) => svgIcon('<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>', s),
  wifiOff: (s = 18) => svgIcon('<path d="M2 2l20 20"/><path d="M8.5 16.5a5 5 0 0 1 7 0"/><path d="M5 12.85a10 10 0 0 1 5.17-2.69"/><path d="M10.71 5.05A16 16 0 0 1 22.58 9"/><path d="M1.42 9a16 16 0 0 1 4.7-2.88"/><path d="M12 20h.01"/>', s),
  sparkles: (s = 18) => svgIcon('<path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z"/>', s),
  shield: (s = 18) => svgIcon('<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/>', s),
  snowflake: (s = 20) => svgIcon('<path d="M12 2v20M2 12h20M4.93 4.93l14.14 14.14M19.07 4.93 4.93 19.07"/>', s),
  blanket: (s = 22) => svgIcon('<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M3 10h18"/><path d="M7 15h10"/><path d="M6 19v2m6-2v2m6-2v2"/>', s),
  jacket: (s = 22) => svgIcon('<path d="M8 4 5 7l-2 7 3 1 1-4v9h10v-9l1 4 3-1-2-7-3-3"/><path d="M12 4v16"/>', s),
  layers: (s = 18) => svgIcon('<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/>', s),
  flame: (s = 18) => svgIcon('<path d="M12 2c1 4 5 6 5 11a5 5 0 1 1-10 0c0-2.5 1.3-4.7 2.5-6.2.5 1.5 1.5 2.4 2.5 2.4V2Z"/>', s),
  award: (s = 18) => svgIcon('<circle cx="12" cy="8" r="6"/><path d="M15.477 12.89 17 22l-5-3-5 3 1.523-9.11"/>', s),
  box: (s = 18) => svgIcon('<path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>', s),
  camera: (s = 18) => svgIcon('<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3Z"/><circle cx="12" cy="13" r="3"/>', s),
  image: (s = 18) => svgIcon('<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/>', s),
  lock: (s = 18) => svgIcon('<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>', s),
  logOut: (s = 18) => svgIcon('<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>', s)
};

export const illustrations = {
  heroWinter: () => `
    <svg viewBox="0 0 360 260" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect x="20" y="24" width="320" height="212" rx="28" fill="rgba(255,255,255,0.08)" stroke="rgba(255,255,255,0.2)"/>
      <circle cx="278" cy="74" r="30" fill="rgba(245,158,11,0.28)"/>
      <circle cx="278" cy="74" r="18" fill="#F59E0B"/>
      <path d="M36 196 Q110 162 186 188 T324 182 L324 220 L36 220 Z" fill="rgba(232,243,251,0.18)"/>
      <!-- Shelter House -->
      <path d="M206 188V128l48-34 48 34v60H206Z" fill="#E8F3FB" stroke="#0F2A43" stroke-width="3"/>
      <path d="M196 132l58-42 58 42" stroke="#F97316" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
      <rect x="242" y="148" width="24" height="40" rx="4" fill="#0F2A43"/>
      <rect x="220" y="138" width="16" height="16" rx="3" fill="#F59E0B"/>
      <!-- Delivery Van -->
      <rect x="64" y="140" width="96" height="46" rx="10" fill="#3B82C4" stroke="#FFFFFF" stroke-width="2.5"/>
      <path d="M160 154h22l12 16v16h-34v-32Z" fill="#60A5FA" stroke="#FFFFFF" stroke-width="2.5"/>
      <circle cx="92" cy="188" r="11" fill="#0F2A43" stroke="#FFFFFF" stroke-width="3"/>
      <circle cx="174" cy="188" r="11" fill="#0F2A43" stroke="#FFFFFF" stroke-width="3"/>
      <!-- Warm blanket stack inside van badge -->
      <rect x="80" y="152" width="46" height="9" rx="4.5" fill="#F59E0B"/>
      <rect x="84" y="164" width="38" height="9" rx="4.5" fill="#FCD34D"/>
      <!-- Route arc -->
      <path d="M126 112 C164 80, 206 82, 238 102" stroke="#FCD34D" stroke-width="3" stroke-dasharray="6 6" stroke-linecap="round"/>
    </svg>
  `,

  blanket: () => `
    <svg width="64" height="64" viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <rect x="10" y="16" width="44" height="12" rx="6" fill="#F97316"/>
      <rect x="10" y="28" width="44" height="12" rx="6" fill="#F59E0B"/>
      <rect x="10" y="40" width="44" height="10" rx="5" fill="#3B82C4"/>
      <path d="M16 50v5m10-5v5m12-5v5m10-5v5" stroke="#0F2A43" stroke-width="2.5" stroke-linecap="round"/>
    </svg>
  `,

  jacket: () => `
    <svg width="64" height="64" viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <path d="M22 12 12 20 8 40l8 2 3-12v22h26V30l3 12 8-2-4-20-10-8H22Z" fill="#3B82C4" stroke="#0F2A43" stroke-width="2.5" stroke-linejoin="round"/>
      <path d="M32 12v40" stroke="#E8F3FB" stroke-width="2.5"/>
      <path d="M24 12c2 5 14 5 16 0" stroke="#F59E0B" stroke-width="3" stroke-linecap="round"/>
    </svg>
  `,

  bike: () => `
    <svg width="48" height="48" viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <circle cx="12" cy="33" r="7" stroke="#3B82C4" stroke-width="3"/>
      <circle cx="36" cy="33" r="7" stroke="#3B82C4" stroke-width="3"/>
      <path d="M12 33 21 19h8l7 14m-15-14-3-4h-4" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>
  `,

  car: () => `
    <svg width="48" height="48" viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <path d="M8 29 12 18h20l6 11h4v7H6v-7h2Z" fill="rgba(59,130,196,0.18)" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"/>
      <circle cx="14" cy="36" r="4" fill="#3B82C4"/>
      <circle cx="34" cy="36" r="4" fill="#3B82C4"/>
    </svg>
  `,

  van: () => `
    <svg width="48" height="48" viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <rect x="6" y="15" width="24" height="19" rx="3" fill="rgba(245,158,11,0.22)" stroke="currentColor" stroke-width="2.5"/>
      <path d="M30 20h7l5 7v7H30V20Z" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"/>
      <circle cx="14" cy="35" r="4" fill="#F59E0B"/>
      <circle cx="35" cy="35" r="4" fill="#F59E0B"/>
    </svg>
  `,

  emptyBox: () => `
    <svg width="110" height="90" viewBox="0 0 110 90" fill="none" aria-hidden="true">
      <path d="M22 32 55 16l33 16v36L55 82 22 68V32Z" fill="rgba(59,130,196,0.14)" stroke="#3B82C4" stroke-width="2.5"/>
      <path d="M22 32l33 16 33-16M55 48v34" stroke="#3B82C4" stroke-width="2.5"/>
      <circle cx="84" cy="22" r="8" fill="#F59E0B" opacity="0.8"/>
    </svg>
  `,

  notFound: () => `
    <svg viewBox="0 0 220 150" fill="none" aria-hidden="true">
      <rect x="20" y="20" width="180" height="110" rx="22" fill="rgba(59,130,196,0.12)" stroke="#3B82C4" stroke-width="2"/>
      <text x="110" y="82" text-anchor="middle" fill="#3B82C4" font-size="38" font-weight="800">404</text>
      <path d="M64 106h92" stroke="#F59E0B" stroke-width="4" stroke-linecap="round"/>
    </svg>
  `,

  onboarding: (idx) => {
    if (idx === 0) {
      return `
        <svg width="140" height="110" viewBox="0 0 140 110" fill="none" aria-hidden="true">
          <circle cx="70" cy="55" r="44" fill="rgba(59,130,196,0.15)"/>
          <rect x="38" y="42" width="64" height="16" rx="8" fill="#F97316"/>
          <rect x="44" y="60" width="52" height="14" rx="7" fill="#F59E0B"/>
          <circle cx="104" cy="28" r="10" fill="#3B82C4"/>
        </svg>
      `;
    }
    if (idx === 1) {
      return `
        <svg width="140" height="110" viewBox="0 0 140 110" fill="none" aria-hidden="true">
          <circle cx="70" cy="55" r="44" fill="rgba(22,163,74,0.14)"/>
          <path d="M35 66h70" stroke="#3B82C4" stroke-width="4" stroke-dasharray="6 5" stroke-linecap="round"/>
          <circle cx="38" cy="66" r="10" fill="#F59E0B"/>
          <circle cx="102" cy="66" r="10" fill="#16A34A"/>
          <path d="M62 42h16l6 12H56l6-12Z" fill="#0F2A43"/>
        </svg>
      `;
    }
    return `
      <svg width="140" height="110" viewBox="0 0 140 110" fill="none" aria-hidden="true">
        <circle cx="70" cy="55" r="44" fill="rgba(245,158,11,0.15)"/>
        <circle cx="52" cy="48" r="12" fill="#3B82C4"/>
        <circle cx="88" cy="48" r="12" fill="#F97316"/>
        <path d="M34 80c0-10 8-16 18-16s18 6 18 16M70 80c0-10 8-16 18-16s18 6 18 16" stroke="#0F2A43" stroke-width="3" stroke-linecap="round"/>
      </svg>
    `;
  }
};
