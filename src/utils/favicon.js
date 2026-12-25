// Dynamic browser favicon & theme-color synced with Voltinha Claro / Escuro

const buildLogoSvg = (bg, stroke) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64" fill="none">
  <rect x="2" y="2" width="60" height="60" rx="16" fill="${bg}" stroke="${stroke}" stroke-width="2" />
  <path d="M41.2 13.8 A20 20 0 1 0 50.6 25.2" stroke="#E8502B" stroke-width="4.8" stroke-linecap="round" />
  <path d="M28.5 32.8 L24.6 26.2 C23.3 24 20 24.9 21 27.6 L28.2 41.2 C29.7 43.9 33.6 43.9 35.1 41.2 L42.5 27.2" stroke="#E8502B" stroke-width="4.6" stroke-linecap="round" stroke-linejoin="round" />
  <circle cx="48.2" cy="17.8" r="4.6" fill="#FFC22E" />
</svg>`;

const FAVICON_SVGS = {
  board: buildLogoSvg('#FFFBF4', '#E7E1D6'),
  dark: buildLogoSvg('#161626', '#31314D'),
};

const THEME_COLORS = {
  board: '#FFFBF4',
  dark: '#161626',
};

export function updateFaviconForTheme(theme = 'board') {
  if (typeof document === 'undefined') return;
  const key = theme === 'dark' ? 'dark' : 'board';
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
    themeMeta.setAttribute('content', THEME_COLORS[key]);
  }
}
