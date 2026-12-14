import React, { useEffect, useState } from 'react';
import { View, Text } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useFonts } from 'expo-font';
import { Fraunces_600SemiBold } from '@expo-google-fonts/fraunces';
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold } from '@expo-google-fonts/inter';
import { LEVELS, rankOf } from './src/game/levels';
import { Progress, EMPTY, loadProgress, saveProgress } from './src/store';
import { HomeScreen } from './src/screens/HomeScreen';
import { DistrictsScreen } from './src/screens/DistrictsScreen';
import type { Outcome } from './src/screens/GameScreen';
import { Game3DScreen } from './src/screens/Game3DScreen';
import { COLORS } from './src/ui/theme';

type Screen = { name: 'home' } | { name: 'districts' } | { name: 'game'; level: number };

export default function App() {
  const [fonts] = useFonts({ Fraunces_600SemiBold, Inter_400Regular, Inter_500Medium, Inter_600SemiBold });
  const [progress, setProgress] = useState<Progress | null>(null);
  const [screen, setScreen] = useState<Screen>({ name: 'home' });

  useEffect(() => {
    loadProgress().then(setProgress);
  }, []);

  const update = (p: Progress) => {
    setProgress(p);
    saveProgress(p);
  };

  if (!fonts || !progress) {
    return (
      <View style={{ flex: 1, backgroundColor: COLORS.sea, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: COLORS.cream }}>Yükleniyor…</Text>
      </View>
    );
  }

  const finish = (levelId: string) => (o: Outcome) => {
    const prev = progress.done[levelId];
    const done = o.win
      ? { ...progress.done, [levelId]: { stars: Math.max(prev?.stars ?? 0, o.stars), best: Math.max(prev?.best ?? 0, o.total) } }
      : progress.done;
    update({ ...progress, xp: progress.xp + (o.win ? o.xp : Math.floor(o.xp / 2)), done });
  };

  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      {screen.name === 'home' && (
        <HomeScreen
          progress={progress}
          onPlay={() => setScreen({ name: 'districts' })}
          onSkin={(skin) => update({ ...progress, skin })}
        />
      )}
      {screen.name === 'districts' && (
        <DistrictsScreen progress={progress} onBack={() => setScreen({ name: 'home' })} onPick={(level) => setScreen({ name: 'game', level })} />
      )}
      {screen.name === 'game' && (
        <Game3DScreen
          key={screen.level}
          level={LEVELS[screen.level]}
          rank={rankOf(progress.xp)}
          skin={progress.skin}
          hasNext={screen.level + 1 < LEVELS.length}
          onFinish={finish(LEVELS[screen.level].id)}
          onExit={() => setScreen({ name: 'districts' })}
          onNext={() => setScreen({ name: 'game', level: screen.level + 1 })}
        />
      )}
    </SafeAreaProvider>
  );
}
