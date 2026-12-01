import { ThemeService } from './theme';

describe('ThemeService', () => {
  let themeService: ThemeService;

  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
    document.body.classList.remove('dark-mode');
    const favicon = document.createElement('link');
    favicon.id = 'app-favicon';
    favicon.rel = 'icon';
    document.head.append(favicon);
    themeService = new ThemeService();
  });

  afterEach(() => {
    document.getElementById('app-favicon')?.remove();
  });

  it('switches from dark to light and persists the selection', () => {
    themeService.toggleTheme();

    expect(themeService.isDarkMode()).toBe(false);
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    expect(document.body.classList.contains('dark-mode')).toBe(false);
    expect(localStorage.getItem('admin_theme')).toBe('light');
    expect(document.getElementById('app-favicon')?.getAttribute('href')).toBe(
      '/mydistro-mark.jpg'
    );
  });

  it('switches back to dark on the next toggle', () => {
    themeService.toggleTheme();
    themeService.toggleTheme();

    expect(themeService.isDarkMode()).toBe(true);
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(document.body.classList.contains('dark-mode')).toBe(true);
    expect(localStorage.getItem('admin_theme')).toBe('dark');
    expect(document.getElementById('app-favicon')?.getAttribute('href')).toBe(
      '/mydistro-mark.jpg'
    );
  });

  it('adds theme-switching class briefly and emits on isDark$', () => {
    const emitted: boolean[] = [];
    const sub = themeService.isDark$.subscribe(value => emitted.push(value));

    themeService.toggleTheme();

    expect(document.documentElement.classList.contains('theme-switching')).toBe(true);
    expect(emitted).toEqual([true, false]);
    sub.unsubscribe();
  });
});
