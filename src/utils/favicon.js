// Browser theme-color synced with Voltinha Claro / Escuro (preserves azulejo-blue V + red dot favicon)

const THEME_COLORS = {
  board: '#FFFBF4',
  dark: '#161626',
};

export function updateFaviconForTheme(theme = 'board') {
  if (typeof document === 'undefined') return;
  const key = theme === 'dark' ? 'dark' : 'board';

  const themeMeta = document.querySelector('meta[name="theme-color"]');
  if (themeMeta) {
    themeMeta.setAttribute('content', THEME_COLORS[key]);
  }
}

