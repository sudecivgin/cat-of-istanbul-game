import React, { createContext, useContext } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { COLORS, FONTS } from './theme';

// Buttons inside a Modal are drawn in ink on paper; elsewhere they sit on the dark menus.
const OnPaper = createContext(false);

export function Btn({ label, onPress, ghost, disabled }: { label: string; onPress: () => void; ghost?: boolean; disabled?: boolean }) {
  const paper = useContext(OnPaper);
  const fill = paper ? s.inkFill : s.goldFill;
  const line = paper ? s.inkLine : s.creamLine;
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [s.btn, ghost ? line : fill, pressed && s.pressed, disabled && s.disabled]}
    >
      <Text style={[s.btnText, { color: ghost ? (paper ? COLORS.ink : COLORS.cream) : paper ? COLORS.paper : '#2b1704' }]}>{label}</Text>
    </Pressable>
  );
}

export function Modal({ children }: { children: React.ReactNode }) {
  return (
    <View style={s.back}>
      <View style={s.card}>
        <OnPaper.Provider value>{children}</OnPaper.Provider>
      </View>
    </View>
  );
}

export function Stars({ n, size = 18, total = 3 }: { n: number; size?: number; total?: number }) {
  const paper = useContext(OnPaper);
  return (
    <View style={{ flexDirection: 'row', gap: size * 0.2 }}>
      {Array.from({ length: total }, (_, i) => (
        <Text key={i} style={{ fontSize: size, lineHeight: size * 1.2, color: i < n ? COLORS.gold : paper ? COLORS.hair : 'rgba(255,255,255,0.18)' }}>
          {i < n ? '★' : '☆'}
        </Text>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  btn: { height: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  goldFill: { backgroundColor: COLORS.gold },
  inkFill: { backgroundColor: COLORS.ink },
  creamLine: { borderWidth: StyleSheet.hairlineWidth * 2, borderColor: 'rgba(251,241,222,0.5)' },
  inkLine: { borderWidth: StyleSheet.hairlineWidth * 2, borderColor: 'rgba(42,33,27,0.3)' },
  pressed: { opacity: 0.75 },
  disabled: { opacity: 0.4 },
  btnText: { fontFamily: FONTS.bold, fontSize: 15, letterSpacing: 0.3 },
  back: {
    position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(28,18,12,0.32)',
    alignItems: 'center', justifyContent: 'center', padding: 24,
  },
  card: {
    width: '100%', maxWidth: 380, backgroundColor: COLORS.paper, borderRadius: 18, padding: 24,
    shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 24, shadowOffset: { width: 0, height: 8 }, elevation: 8,
  },
});
