/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://unistyl.es/), etc.
 */

import '@/global.css';

import { Platform } from 'react-native';

export const Colors = {
  light: {
    text: '#161713',
    background: '#F6F6F3',
    backgroundElement: '#FFFFFF',
    backgroundSelected: '#EBEBE6',
    textSecondary: '#5E615A',
    accent: '#16A34A',
    onAccent: '#ffffff',
    danger: '#DC2626',
    warning: '#B45309',
    border: '#DEDED8',
    protein: '#E5484D',
    carbs: '#E39B17',
    fat: '#3E63DD',
    streak: '#EA6A12',
    /** Chart marks: validated >= 3:1 against backgroundElement. */
    chart: '#15803D',
  },
  dark: {
    text: '#ffffff',
    background: '#0E0F0D',
    backgroundElement: '#1C1D1A',
    backgroundSelected: '#2B2C28',
    textSecondary: '#B1B4AC',
    accent: '#22C55E',
    onAccent: '#04120A',
    danger: '#F87171',
    warning: '#FBBF24',
    border: '#33342F',
    protein: '#FF6369',
    carbs: '#FFC53D',
    fat: '#7B9BFF',
    streak: '#FF8B3D',
    chart: '#16A34A',
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 600;
