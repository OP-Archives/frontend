import { useState } from 'react';
import { Pressable } from 'react-native';
import type { PressableProps, StyleProp, ViewStyle } from 'react-native';
import { colors } from '../theme';

interface FocusableProps extends Omit<PressableProps, 'style'> {
  style?: StyleProp<ViewStyle>;
  focusedStyle?: StyleProp<ViewStyle>;
}

/**
 * Pressable that works with touch and with a TV remote's D-pad:
 * shows a visible focus ring when the remote moves focus onto it.
 */
export function Focusable({ style, focusedStyle, onFocus, onBlur, ...rest }: FocusableProps) {
  const [focused, setFocused] = useState(false);
  return (
    <Pressable
      {...rest}
      onFocus={(e) => {
        setFocused(true);
        onFocus?.(e);
      }}
      onBlur={(e) => {
        setFocused(false);
        onBlur?.(e);
      }}
      style={({ pressed }) => [
        { borderWidth: 2, borderColor: 'transparent', borderRadius: 12 },
        style,
        (focused || pressed) && [
          { borderColor: colors.accent, transform: [{ scale: focused ? 1.04 : 0.98 }] },
          focusedStyle,
        ],
      ]}
    />
  );
}
