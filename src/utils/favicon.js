// Dynamic browser favicon & theme-color synced with the active Voltinha design skin

const FAVICON_SVGS = {
  pixel: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
  <rect x="7" y="7" width="53" height="53" rx="8" fill="#093B3F"/>
  <rect x="3" y="3" width="53" height="53" rx="8" fill="#F4B942" stroke="#163A3E" stroke-width="4.5"/>
  <path d="M15 16 H23 V26 H26 V34 H29 V40 H30 V34 H33 V26 H36 V16 H44 V28 H41 V36 H38 V43 H34 V47 H25 V43 H21 V36 H18 V28 H15 Z" fill="#163A3E"/>
</svg>`,

  board: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
  <rect x="3" y="7" width="58" height="54" rx="16" fill="#185660"/>
  <rect x="3" y="3" width="58" height="54" rx="16" fill="#257582"/>
  <text x="32" y="43" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-weight="700" font-size="38" fill="#FFFDF9">V</text>
</svg>`,

  pop: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
  <rect x="8" y="8" width="52" height="52" rx="14" fill="#112233"/>
  <rect x="3" y="3" width="52" height="52" rx="14" fill="#FFD21E" stroke="#112233" stroke-width="5"/>
  <path d="M16 16 H25 L29.5 34 L34 16 H43 L34 45 H25 Z" fill="#112233"/>
</svg>`,
};

const THEME_COLORS = {
  pixel: '#0F5E63',
  board: '#257582',
  pop: '#FFD21E',
};

export function updateFaviconForTheme(theme = 'pixel') {
  if (typeof document === 'undefined') return;
  const key = FAVICON_SVGS[theme] ? theme : 'pixel';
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
