import React, { useEffect, useMemo } from 'react';
import { View, Text, Pressable, StyleSheet, ScrollView, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Canvas, Picture, Skia } from '@shopify/react-native-skia';
import type { SkPicture } from '@shopify/react-native-skia';
import { useSharedValue } from 'react-native-reanimated';
import { CATS, LEVELS, RANKS, rankOf } from '../game/levels';
import { getWorld } from '../game/engine';
import { getScene } from '../game/scene';
import { findPlace, nearestSpot } from '../game/world';
import { drawWorld } from '../game/render';
import { drawCat, emptyPicture } from '../game/sprites';
import { Progress } from '../store';
import { COLORS, FONTS } from '../ui/theme';
import { Btn } from '../ui/kit';

// The opening picture: the real Balat streets, with your cat at the Colourful Stairs.
function Hero({ skin, w, h }: { skin: string; w: number; h: number }) {
  const pic = useSharedValue<SkPicture>(emptyPicture());
  useEffect(() => {
    const level = LEVELS[0];
    const world = getWorld(level);
    const scene = getScene(level, world);
    const p = findPlace(world, level.start) ?? [600, 400];
    const sp = nearestSpot(world, p[0], p[1]);
    const cat = CATS.find((c) => c.id === skin) ?? CATS[0];
    let raf = 0;
    let t = 0;
    let last = Date.now();
    const frame = () => {
      const now = Date.now();
      t += Math.min(0.05, (now - last) / 1000);
      last = now;
      const rec = Skia.PictureRecorder();
      const c = rec.beginRecording(Skia.XYWHRect(0, 0, w, h));
      const cam = { x: sp.x + Math.sin(t * 0.15) * 14, y: sp.y + Math.cos(t * 0.12) * 10 - 4, S: Math.min(w, h * 1.4) / 64 };
      drawWorld(c, scene, null, cam, w, h, t, null, { skin: cat, x: sp.x, y: sp.y, t });
      pic.value = rec.finishRecordingAsPicture();
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [skin, w, h, pic]);
  return (
    <Canvas style={{ width: w, height: h }}>
      <Picture picture={pic} />
    </Canvas>
  );
}

function CatChip({ id, locked, active, onPress }: { id: string; locked: boolean; active: boolean; onPress: () => void }) {
  const cat = CATS.find((c) => c.id === id)!;
  const pic = useMemo(() => {
    const rec = Skia.PictureRecorder();
    const c = rec.beginRecording(Skia.XYWHRect(0, 0, 64, 56));
    c.translate(28, 48);
    c.scale(1.45, 1.45);
    drawCat(c, cat, 0, false, true);
    return rec.finishRecordingAsPicture();
  }, [cat]);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${cat.name}${locked ? ', kilitli' : ''}`}
      onPress={onPress}
      disabled={locked}
      style={[s.chip, active && s.chipOn, locked && { opacity: 0.38 }]}
    >
      <Canvas style={{ width: 64, height: 56 }}>
        <Picture picture={pic} />
      </Canvas>
      <Text style={s.chipName}>{cat.name}</Text>
      <Text style={s.chipSub}>{locked ? RANKS[cat.rank][1] : active ? 'Seçili' : 'Seç'}</Text>
    </Pressable>
  );
}

export function HomeScreen({ progress, onPlay, onSkin, onNotebook }: {
  progress: Progress; onPlay: () => void; onSkin: (id: string) => void; onNotebook: () => void;
}) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const r = rankOf(progress.xp);
  const next = RANKS[r + 1];
  const from = RANKS[r][0];
  const pct = next ? (progress.xp - from) / (next[0] - from) : 1;
  const heroH = Math.round(Math.min(height * 0.33, 380));
  const stars = Object.values(progress.done).reduce((a, d) => a + d.stars, 0);
  return (
    <ScrollView style={s.root} contentContainerStyle={{ paddingBottom: insets.bottom + 24 }} bounces={false}>
      <View>
        <Hero skin={progress.skin} w={width} h={heroH + insets.top} />
      </View>
      <View style={s.body}>
        <Text style={s.title}>Cat of Istanbul</Text>
        <Text style={s.tag}>İstanbul'un gerçek sokaklarında bir sokak kedisi ol.</Text>

        <View style={s.card}>
          <View style={s.rankRow}>
            <View style={{ flex: 1 }}>
              <Text style={s.label}>Rütben</Text>
              <Text style={s.rank}>{RANKS[r][1]}</Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={s.label}>Yıldız</Text>
              <Text style={s.rank}>{stars}/{LEVELS.length * 3}</Text>
            </View>
          </View>
          <View style={s.bar}>
            <View style={[s.barFill, { width: `${Math.round(pct * 100)}%` }]} />
          </View>
          <Text style={s.small}>
            {next ? `${progress.xp} XP · ${next[1]} için ${next[0] - progress.xp} XP daha` : `${progress.xp} XP · en yüksek rütbe`}
          </Text>
        </View>

        <Text style={s.section}>Kedin</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingRight: 20 }}>
          {CATS.map((c) => (
            <CatChip key={c.id} id={c.id} locked={c.rank > r} active={progress.skin === c.id} onPress={() => onSkin(c.id)} />
          ))}
        </ScrollView>

        <View style={{ marginTop: 18, gap: 10 }}>
          <Btn label="Oyna" onPress={onPlay} />
          <Btn ghost label={`İstanbul Defteri · ${progress.cards.length} kartpostal`} onPress={onNotebook} />
        </View>
        <Text style={s.attr}>Harita verisi © OpenStreetMap katkıda bulunanlar (ODbL)</Text>
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.sea },
  body: { paddingHorizontal: 20, paddingTop: 18 },
  title: { fontFamily: FONTS.display, fontSize: 46, lineHeight: 50, color: COLORS.cream },
  tag: { fontFamily: FONTS.body, fontSize: 17, color: COLORS.muted, marginBottom: 14 },
  card: { backgroundColor: COLORS.panel, borderRadius: 20, padding: 16, gap: 10 },
  rankRow: { flexDirection: 'row' },
  label: { fontFamily: FONTS.body, fontSize: 13, color: COLORS.muted },
  rank: { fontFamily: FONTS.display, fontSize: 24, lineHeight: 28, color: COLORS.gold },
  bar: { height: 10, borderRadius: 5, backgroundColor: COLORS.deep, overflow: 'hidden' },
  barFill: { height: 10, backgroundColor: COLORS.gold },
  small: { fontFamily: FONTS.body, fontSize: 13, color: COLORS.muted },
  section: { fontFamily: FONTS.bold, fontSize: 17, color: COLORS.cream, marginTop: 16, marginBottom: 8 },
  chip: { width: 92, borderRadius: 18, backgroundColor: COLORS.panel, alignItems: 'center', paddingVertical: 8, borderWidth: 2, borderColor: 'transparent' },
  chipOn: { borderColor: COLORS.gold },
  chipName: { fontFamily: FONTS.bold, fontSize: 14, color: COLORS.cream },
  chipSub: { fontFamily: FONTS.body, fontSize: 11, color: COLORS.muted },
  attr: { fontFamily: FONTS.body, fontSize: 12, color: COLORS.muted, textAlign: 'center', marginTop: 16 },
});
