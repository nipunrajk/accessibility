import { useTheme } from '../contexts/ThemeContext';
import { Theme } from '@radix-ui/themes';
import { ReactNode } from 'react';

export default function RadixThemeProvider({ children }: { children: ReactNode }) {
  const { isDark } = useTheme();

  return (
    <Theme
      appearance={isDark ? 'dark' : 'light'}
      accentColor="teal"
      grayColor="sand"
      radius="small"
      scaling="100%"
    >
      {children}
    </Theme>
  );
}
