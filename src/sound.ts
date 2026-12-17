import AsyncStorage from '@react-native-async-storage/async-storage';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';

// Sounds made by tools/sounds.py
const FX = {
  meow: require('../assets/sounds/meow.m4a'),
  fish: require('../assets/sounds/fish.m4a'),
  jump: require('../assets/sounds/jump.m4a'),
  hurt: require('../assets/sounds/hurt.m4a'),
  bark: require('../assets/sounds/bark.m4a'),
  horn: require('../assets/sounds/horn.m4a'),
  friend: require('../assets/sounds/friend.m4a'),
  landmark: require('../assets/sounds/landmark.m4a'),
  card: require('../assets/sounds/card.m4a'),
  win: require('../assets/sounds/win.m4a'),
  lose: require('../assets/sounds/lose.m4a'),
  tap: require('../assets/sounds/tap.m4a'),
} as const;
export type Fx = keyof typeof FX;

const VOLUME: Record<Fx, number> = {
  meow: 0.9, fish: 0.55, jump: 0.35, hurt: 0.7, bark: 0.75, horn: 0.6,
  friend: 0.6, landmark: 0.7, card: 0.6, win: 0.8, lose: 0.7, tap: 0.3,
};
const LOOPS = { ambience: require('../assets/sounds/ambience.m4a'), music: require('../assets/sounds/music.m4a') };
const LOOP_VOLUME = { ambience: 0.35, music: 0.22 };
const KEY = 'cat-of-istanbul/sound/v1';

let on = true;
let ready = false;
const pools: Partial<Record<Fx, { players: AudioPlayer[]; next: number }>> = {};
const loops: Partial<Record<keyof typeof LOOPS, AudioPlayer>> = {};
const listeners = new Set<(on: boolean) => void>();

function setup() {
  if (ready) return;
  ready = true;
  setAudioModeAsync({ playsInSilentMode: true, interruptionMode: 'mixWithOthers' }).catch(() => {});
  AsyncStorage.getItem(KEY).then((v) => { if (v === 'off') setSound(false); }).catch(() => {});
}

/** Play a short effect; two players per sound so quick repeats overlap. */
export function play(fx: Fx) {
  setup();
  if (!on) return;
  try {
    let p = pools[fx];
    if (!p) {
      p = { players: [0, 1].map(() => createAudioPlayer(FX[fx])), next: 0 };
      p.players.forEach((pl) => { pl.volume = VOLUME[fx]; });
      pools[fx] = p;
    }
    const pl = p.players[p.next];
    p.next = (p.next + 1) % p.players.length;
    pl.seekTo(0).catch(() => {});
    pl.play();
  } catch {
    // no sound is better than a crash
  }
}

/** Start the sea ambience and the tune while a district is open. */
export function startLoops() {
  setup();
  for (const k of Object.keys(LOOPS) as (keyof typeof LOOPS)[]) {
    try {
      let pl = loops[k];
      if (!pl) {
        pl = createAudioPlayer(LOOPS[k]);
        pl.loop = true;
        pl.volume = LOOP_VOLUME[k];
        loops[k] = pl;
      }
      if (on) pl.play();
    } catch {
      // ignore
    }
  }
}

export function stopLoops() {
  for (const pl of Object.values(loops)) {
    try {
      pl?.pause();
    } catch {
      // ignore
    }
  }
}

export function soundOn() {
  return on;
}

export function setSound(v: boolean) {
  on = v;
  AsyncStorage.setItem(KEY, v ? 'on' : 'off').catch(() => {});
  for (const pl of Object.values(loops)) {
    try {
      if (v) pl?.play();
      else pl?.pause();
    } catch {
      // ignore
    }
  }
  listeners.forEach((f) => f(v));
}

export function onSoundChange(f: (on: boolean) => void) {
  listeners.add(f);
  return () => { listeners.delete(f); };
}
