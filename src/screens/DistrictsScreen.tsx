import React, { useMemo } from 'react';
import { View, Text, Pressable, StyleSheet, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Canvas, Picture } from '@shopify/react-native-skia';
import { LEVELS, LevelDef } from '../game/levels';
import { miniMap } from '../game/minimap';
import { Progress } from '../store';
import { COLORS, FONTS } from '../ui/theme';
import { Stars } from '../ui/kit';
import { STORIES, cardsOf } from '../game/story';

function Thumb({ level }: { level: LevelDef }) {
  const pic = useMemo(() => miniMap(level.id, level.load(), 96, 96), [level]);
  return (
    <Canvas style={{ width: 96, height: 96, borderRadius: 14, overflow: 'hidden' }}>
      <Picture picture={pic} />
    </Canvas>
  );
}

const summary = (l: LevelDef) =>
  STORIES[l.id] ? `"${STORIES[l.id].title}" · ${cardsOf(l.id).length} kartpostal` : [`${l.fish} balık`, `${l.friend} dost`, `${l.landmarks.length} keşif`, l.kitten ? `${l.kitten} yavru` : '']
    .filter(Boolean).join(' · ');

export function DistrictsScreen({ progress, onBack, onPick }: { progress: Progress; onBack: () => void; onPick: (i: number) => void }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={s.root}>
      <View style={[s.head, { paddingTop: insets.top + 8 }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Geri" onPress={onBack} style={s.back}>
          <Text style={s.backText}>‹</Text>
        </Pressable>
        <View>
          <Text style={s.title}>Semtler</Text>
          <Text style={s.sub}>Gerçek sokaklar, gerçek binalar</Text>
        </View>
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: insets.bottom + 24 }}>
        {LEVELS.map((l, i) => {
          const done = progress.done[l.id];
          const open = i === 0 || !!progress.done[LEVELS[i - 1].id];
          return (
            <Pressable
              key={l.id}
              accessibilityRole="button"
              accessibilityLabel={`${l.name}${open ? '' : ', kilitli'}`}
              disabled={!open}
              onPress={() => onPick(i)}
              style={({ pressed }) => [s.card, pressed && { opacity: 0.85 }, !open && { opacity: 0.5 }]}
            >
              <Thumb level={l} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={s.num}>{i + 1}. semt</Text>
                <Text style={s.name}>{l.name}</Text>
                <Text style={s.desc}>{l.sub}</Text>
                <Text style={s.meta}>{open ? summary(l) : 'Önceki semti bitirince açılır'}</Text>
                {done ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Stars n={done.stars} size={16} />
                    <Text style={s.meta}>En iyi {done.best}</Text>
                  </View>
                ) : null}
              </View>
            </Pressable>
          );
        })}
        <Text style={s.attr}>Harita verisi © OpenStreetMap katkıda bulunanlar (ODbL)</Text>
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.sea },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingBottom: 10 },
  back: { width: 44, height: 44, borderRadius: 14, backgroundColor: COLORS.panel, alignItems: 'center', justifyContent: 'center' },
  backText: { color: COLORS.cream, fontSize: 30, lineHeight: 34, fontFamily: FONTS.bold },
  title: { fontFamily: FONTS.display, fontSize: 32, lineHeight: 36, color: COLORS.cream },
  sub: { fontFamily: FONTS.body, fontSize: 14, color: COLORS.muted },
  card: { flexDirection: 'row', gap: 14, backgroundColor: COLORS.panel, borderRadius: 20, padding: 12, alignItems: 'center' },
  num: { fontFamily: FONTS.bold, fontSize: 12, color: COLORS.gold },
  name: { fontFamily: FONTS.display, fontSize: 24, lineHeight: 27, color: COLORS.cream },
  desc: { fontFamily: FONTS.body, fontSize: 14, color: COLORS.cream },
  meta: { fontFamily: FONTS.body, fontSize: 12, color: COLORS.muted },
  attr: { fontFamily: FONTS.body, fontSize: 12, color: COLORS.muted, textAlign: 'center', marginTop: 4 },
});
