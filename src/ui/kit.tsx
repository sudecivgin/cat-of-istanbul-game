import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { COLORS, FONTS } from './theme';

export function Btn({ label, onPress, ghost, disabled }: { label: string; onPress: () => void; ghost?: boolean; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [s.btn, ghost && s.ghost, pressed && s.pressed, disabled && s.disabled]}
    >
      <Text style={[s.btnText, ghost && s.ghostText]}>{label}</Text>
    </Pressable>
  );
}

export function Modal({ children }: { children: React.ReactNode }) {
  return (
    <View style={s.back}>
      <View style={s.card}>{children}</View>
    </View>
  );
}

export function Stars({ n, size = 18, total = 3 }: { n: number; size?: number; total?: number }) {
  return (
    <View style={{ flexDirection: 'row', gap: size * 0.15 }}>
      {Array.from({ length: total }, (_, i) => (
        <Text key={i} style={{ fontSize: size, lineHeight: size * 1.2, color: i < n ? COLORS.gold : 'rgba(255,255,255,0.18)' }}>★</Text>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  btn: {
    minHeight: 52, borderRadius: 16, backgroundColor: COLORS.gold, alignItems: 'center', justifyContent: 'center',
    paddingHorizontal: 22, borderBottomWidth: 4, borderBottomColor: COLORS.goldDark,
  },
  ghost: { backgroundColor: 'rgba(255,255,255,0.08)', borderBottomColor: 'rgba(255,255,255,0.05)' },
  pressed: { transform: [{ translateY: 2 }], borderBottomWidth: 2 },
  disabled: { opacity: 0.4 },
  btnText: { fontFamily: FONTS.display, fontSize: 21, color: '#3a2006' },
  ghostText: { color: COLORS.cream, fontFamily: FONTS.bold, fontSize: 17 },
  back: {
    position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(4,14,24,0.55)', alignItems: 'center', justifyContent: 'center',
    padding: 20,
  },
  card: {
    width: '100%', maxWidth: 400, backgroundColor: COLORS.sea, borderRadius: 26, padding: 22, borderWidth: 1,
    borderColor: COLORS.line,
  },
});
