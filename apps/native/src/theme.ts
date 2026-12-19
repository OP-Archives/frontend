import { Platform } from 'react-native';

export const colors = {
  background: '#0a0a0f',
  surface: '#16161e',
  border: '#222230',
  text: '#f0f0f5',
  muted: '#9ca3af',
  accent: '#6366f1',
  danger: '#f87171',
  success: '#34d399',
};

/** TVs are viewed from ~3m away: scale type and spacing up. */
export const isTV = Platform.isTV;
export const scale = (n: number) => (isTV ? Math.round(n * 1.6) : n);
