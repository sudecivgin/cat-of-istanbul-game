import AsyncStorage from '@react-native-async-storage/async-storage';

export interface Progress {
  xp: number;
  skin: string;
  done: Record<string, { stars: number; best: number }>;
}

const KEY = 'cat-of-istanbul/progress/v1';
export const EMPTY: Progress = { xp: 0, skin: 'sarman', done: {} };

export async function loadProgress(): Promise<Progress> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (raw) return { ...EMPTY, ...JSON.parse(raw) };
  } catch {
    // storage unavailable: start fresh
  }
  return EMPTY;
}

export async function saveProgress(p: Progress) {
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    // keep playing even if the save fails
  }
}
