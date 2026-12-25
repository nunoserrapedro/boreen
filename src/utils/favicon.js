// Dynamic browser favicon & theme-color synced with the active Voltinha design skin

const FAVICON_SVGS = {
  board: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
  <rect x="4" y="4" width="56" height="56" rx="16" fill="#1C1B18"/>
  <text x="32" y="43" text-anchor="middle" font-family="-apple-system, BlinkMacSystemFont, sans-serif" font-weight="800" font-size="36" fill="#F7F5F0">V</text>
</svg>`,

  dark: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
  <rect x="4" y="4" width="56" height="56" rx="16" fill="#1C1B19" stroke="#E0633C" stroke-width="3"/>
  <text x="32" y="43" text-anchor="middle" font-family="-apple-system, BlinkMacSystemFont, sans-serif" font-weight="800" font-size="36" fill="#F5F3EE">V</text>
</svg>`,

  pop: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
  <rect x="8" y="8" width="52" height="52" rx="14" fill="#112233"/>
  <rect x="3" y="3" width="52" height="52" rx="14" fill="#FFD21E" stroke="#112233" stroke-width="5"/>
  <path d="M16 16 H25 L29.5 34 L34 16 H43 L34 45 H25 Z" fill="#112233"/>
</svg>`,
};

const THEME_COLORS = {
  board: '#F7F5F0',
  dark: '#111110',
  pop: '#FFD21E',
};

export function updateFaviconForTheme(theme = 'board') {
  if (typeof document === 'undefined') return;
  const key = FAVICON_SVGS[theme] ? theme : 'board';
  const svg = FAVICON_SVGS[key];
  const dataUri = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

  let iconLink = document.querySelector('link[rel="icon"]');
  if (!iconLink) {
    iconLink = document.createElement('link');
    iconLink.rel = 'icon';
    iconLink.type = 'image/svg+xml';
    document.head.appendChild(iconLink);
  }
  iconLink.type = 'image/svg+xml';
  iconLink.href = dataUri;

  const themeMeta = document.querySelector('meta[name="theme-color"]');
  if (themeMeta) {
    themeMeta.setAttribute('content', THEME_COLORS[key] || '#0F5E63');
  }
}
