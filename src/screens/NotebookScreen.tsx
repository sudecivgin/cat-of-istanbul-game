import React, { useState } from 'react';
import { View, Text, Pressable, StyleSheet, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LEVELS } from '../game/levels';
import { CARDS, cardsOf } from '../game/story';
import { Progress } from '../store';
import { COLORS, FONTS } from '../ui/theme';

// The notebook of postcards found in every district. Tap a found card to read it again.
export function NotebookScreen({ progress, onBack }: { progress: Progress; onBack: () => void }) {
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState<string | null>(null);
  const districts = LEVELS.filter((l) => cardsOf(l.id).length);
  const total = districts.reduce((n, l) => n + cardsOf(l.id).length, 0);
  const found = progress.cards.filter((c) => CARDS[c]).length;
  return (
    <View style={s.root}>
      <View style={[s.head, { paddingTop: insets.top + 8 }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Geri" onPress={onBack} hitSlop={10} style={s.back}>
          <Text style={s.backText}>‹</Text>
        </Pressable>
        <View>
          <Text style={s.title}>İstanbul Defteri</Text>
          <Text style={s.sub}>{found}/{total} kartpostal</Text>
        </View>
      </View>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 30, gap: 22 }}>
        {districts.map((l) => (
          <View key={l.id} style={{ gap: 10 }}>
            <Text style={s.district}>{l.name}</Text>
            {cardsOf(l.id).map((id) => {
              const c = CARDS[id];
              const has = progress.cards.includes(id);
              const isOpen = open === id && has;
              return (
                <Pressable key={id} disabled={!has} onPress={() => setOpen(isOpen ? null : id)} style={[s.card, !has && s.cardLocked]}>
                  <View style={s.cardHead}>
                    <View style={{ flex: 1 }}>
                      <Text style={[s.cardTitle, !has && s.lockedText]}>{has ? c.title : 'Bulunmadı'}</Text>
                      <Text style={[s.cardWhere, !has && s.lockedText]}>{has ? c.where : `${l.name} sokaklarında bir yer`}</Text>
                    </View>
                    {has && <Text style={s.chev}>{isOpen ? '−' : '+'}</Text>}
                  </View>
                  {isOpen && c.facts.map((f, i) => (
                    <View key={i} style={s.fact}>
                      <Text style={s.factN}>{i + 1}</Text>
                      <Text style={s.factText}>{f}</Text>
                    </View>
                  ))}
                </Pressable>
              );
            })}
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const HAIR = StyleSheet.hairlineWidth * 2;
const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.sea },
  head: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingBottom: 10 },
  back: { width: 36, height: 36, borderRadius: 18, borderWidth: HAIR, borderColor: 'rgba(251,241,222,0.5)', alignItems: 'center', justifyContent: 'center' },
  backText: { color: COLORS.cream, fontSize: 24, lineHeight: 26, marginTop: -2 },
  title: { fontFamily: FONTS.display, fontSize: 28, lineHeight: 32, color: COLORS.cream },
  sub: { fontFamily: FONTS.body, fontSize: 13, color: COLORS.muted },
  district: { fontFamily: FONTS.medium, fontSize: 11, letterSpacing: 1.6, textTransform: 'uppercase', color: COLORS.muted },
  card: { backgroundColor: COLORS.paper, borderRadius: 14, padding: 16 },
  cardLocked: { backgroundColor: 'transparent', borderWidth: HAIR, borderColor: 'rgba(251,241,222,0.22)', borderStyle: 'dashed' },
  cardHead: { flexDirection: 'row', alignItems: 'center' },
  cardTitle: { fontFamily: FONTS.display, fontSize: 19, color: COLORS.ink },
  cardWhere: { fontFamily: FONTS.body, fontSize: 13, color: COLORS.inkSoft, marginTop: 2 },
  lockedText: { color: 'rgba(251,241,222,0.45)' },
  chev: { fontFamily: FONTS.body, fontSize: 22, color: COLORS.inkSoft },
  fact: { flexDirection: 'row', gap: 12, paddingTop: 10, marginTop: 10, borderTopWidth: HAIR, borderColor: COLORS.hair },
  factN: { color: '#b3473a', fontFamily: FONTS.display, fontSize: 15, width: 12 },
  factText: { color: COLORS.ink, fontFamily: FONTS.body, fontSize: 14, lineHeight: 20, flex: 1 },
});
