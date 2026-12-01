import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';

@Injectable({
  providedIn: 'root'
})
export class ThemeService {

  private readonly themeKey = 'admin_theme';
  private readonly isDarkSubject = new BehaviorSubject<boolean>(true);
  readonly isDark$ = this.isDarkSubject.asObservable();
  private transitionTimer?: ReturnType<typeof setTimeout>;

  constructor() {
    this.initializeTheme();
  }


  /**
   * Initialize the application theme.
   *
   * If the user has already selected a theme,
   * use their saved preference.
   *
   * If no preference exists yet, use dark mode
   * because dark blue is the platform's primary
   * visual identity.
   */
  initializeTheme(): void {

    const savedTheme = localStorage.getItem(this.themeKey);

    if (savedTheme === 'light') {
      this.applyTheme('light');
      return;
    }

    this.applyTheme('dark');
  }


  /**
   * Apply a specific theme.
   */
  private applyTheme(theme: 'light' | 'dark', animate: boolean = false): void {

    const isDark = theme === 'dark';
    const root = document.documentElement;

    if (animate) {
      if (this.transitionTimer) {
        clearTimeout(this.transitionTimer);
      }
      root.classList.add('theme-switching');
      void root.offsetWidth;
      this.transitionTimer = setTimeout(() => {
        root.classList.remove('theme-switching');
        this.transitionTimer = undefined;
      }, 280);
    }

    root.setAttribute(
      'data-theme',
      theme
    );

    document.body.classList.toggle(
      'dark-mode',
      isDark
    );

    this.isDarkSubject.next(isDark);

    const favicon = document.getElementById('app-favicon');
    favicon?.setAttribute(
      'href',
      '/mydistro-mark.jpg'
    );

    localStorage.setItem(
      this.themeKey,
      theme
    );
  }


  /**
   * Check whether dark mode is currently active.
   */
  isDarkMode(): boolean {

    return document.documentElement.getAttribute('data-theme') === 'dark';
  }


  /**
   * Toggle between dark and light mode.
   */
  toggleTheme(): void {

    const nextTheme = this.isDarkMode()
      ? 'light'
      : 'dark';

    this.applyTheme(nextTheme, true);
  }


  /**
   * Explicitly switch to dark mode.
   */
  setDarkMode(): void {

    this.applyTheme('dark', true);
  }


  /**
   * Explicitly switch to light mode.
   */
  setLightMode(): void {

    this.applyTheme('light', true);
  }
}
