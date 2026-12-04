import { createThemeContext } from '@shared/contexts/createThemeContext';

export const themeContextStore = createThemeContext('theme');

export function useTheme() {
  const ctx = themeContextStore.useTheme();
  return {
    ...ctx,
    theme: ctx.isDark ? 'dark' : 'light',
  };
}
