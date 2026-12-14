import React, { useEffect, useRef, useState } from 'react';
import { View, Text, Pressable, StyleSheet, useWindowDimensions, Platform, GestureResponderEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GLView, ExpoWebGLRenderingContext } from 'expo-gl';
import * as THREE from 'three';
import { LevelDef, MISSION_LABEL, MissionKey } from '../game/levels';
import { Game, createGame, update, result, Input } from '../game/engine';
import { Stage } from '../three/stage';
import { COLORS, FONTS } from '../ui/theme';
import { Btn, Modal, Stars } from '../ui/kit';

type Phase = 'loading' | 'intro' | 'play' | 'pause' | 'win' | 'lose';
export type Outcome = ReturnType<typeof result> & { win: boolean };

interface Hud {
  lives: number; maxLives: number; score: number; t: number; stamina: number;
  counts: Record<MissionKey, number>; need: Record<MissionKey, number>; toast: string | null;
  landmarks: { label: string; found: boolean }[];
  compass: { angle: number; dist: number; label: string } | null;
}

const snap = (g: Game, st: Stage | null): Hud => ({
  lives: g.cat.lives, maxLives: g.cat.maxLives, score: g.score, t: g.t, stamina: g.cat.stamina,
  counts: { ...g.counts }, need: g.need, toast: g.toast?.text ?? null,
  landmarks: g.landmarks.map((l) => ({ label: l.label, found: l.found })),
  compass: st?.targetBearing() ?? null,
});

const fmt = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const SHORT: Record<MissionKey, string> = { fish: 'Balık', friend: 'Dost', landmark: 'Keşif', kitten: 'Yavru' };
const DOT: Record<MissionKey, string> = { fish: COLORS.sky, friend: COLORS.pink, landmark: '#2fb4ff', kitten: '#ffd36e' };

// The game in 3D: three.js draws into an expo-gl surface; the controls and panels are React Native views.
export function Game3DScreen(props: {
  level: LevelDef; rank: number; skin: string; hasNext: boolean;
  onFinish: (o: Outcome) => void; onExit: () => void; onNext: () => void;
}) {
  const { level, rank, skin } = props;
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const game = useRef<Game | null>(null);
  const stage = useRef<Stage | null>(null);
  const gl = useRef<{ gl: ExpoWebGLRenderingContext; r: THREE.WebGLRenderer } | null>(null);
  const [glReady, setGlReady] = useState(false);
  const input = useRef<Input>({ dx: 0, dy: 0, sprint: false });
  const keys = useRef(new Set<string>());
  const look = useRef<{ id: number; x: number; y: number } | null>(null);
  const clock = useRef(0);
  const [phase, setPhase] = useState<Phase>('loading');
  const phaseRef = useRef<Phase>('loading');
  const [hud, setHud] = useState<Hud | null>(null);
  const [stick, setStick] = useState<{ ox: number; oy: number; x: number; y: number } | null>(null);
  const touches = useRef<{ stick: number | null; sprint: number | null }>({ stick: null, sprint: null });
  const [zoom, setZoom] = useState(1);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [run, setRun] = useState(0);
  if (stage.current) stage.current.zoom = zoom;

  const onContextCreate = (ctx: ExpoWebGLRenderingContext) => {
    const w = ctx.drawingBufferWidth, h = ctx.drawingBufferHeight;
    // three.js only needs a few canvas fields; on phones there is no DOM canvas behind the context
    const canvas = Platform.OS === 'web'
      ? (ctx as unknown as { canvas: HTMLCanvasElement }).canvas
      : ({ width: w, height: h, style: {}, clientWidth: w, clientHeight: h, addEventListener: () => {}, removeEventListener: () => {}, getContext: () => ctx } as unknown as HTMLCanvasElement);
    const r = new THREE.WebGLRenderer({ canvas, context: ctx as unknown as WebGL2RenderingContext, antialias: false, powerPreference: 'high-performance' });
    r.setPixelRatio(1);
    r.setSize(w, h, false);
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.05;
    gl.current = { gl: ctx, r };
    setGlReady(true);
  };

  const go = (p: Phase) => {
    phaseRef.current = p;
    setPhase(p);
  };

  // Build the level, then run the frame loop.
  useEffect(() => {
    if (!glReady) return;
    go('loading');
    let raf = 0;
    const timer = setTimeout(() => {
      const g = createGame(level, rank, skin);
      game.current = g;
      const { gl: ctx, r } = gl.current!;
      const st = new Stage(level, ctx.drawingBufferWidth / ctx.drawingBufferHeight);
      st.zoom = zoom;
      st.setGame(g);
      stage.current = st;
      if (Platform.OS === 'web') Object.assign(globalThis, { __game: g, __stage: st }); // lets browser tests inspect the run
      setHud(snap(g, st));
      go('intro');
      let last = Date.now();
      let lastHud = -1;
      let hudClock = 0;
      let time = 0;
      const frame = () => {
        const now = Date.now();
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        time += dt;
        clock.current = time;
        const k = keys.current;
        if (Platform.OS === 'web' && k.size) {
          const kx = (k.has('d') ? 1 : 0) - (k.has('a') ? 1 : 0);
          const ky = (k.has('ArrowDown') || k.has('s') ? 1 : 0) - (k.has('ArrowUp') || k.has('w') ? 1 : 0);
          const l = Math.hypot(kx, ky) || 1;
          input.current = { dx: kx / l, dy: ky / l, sprint: k.has('Shift') || input.current.sprint };
          const turn = (k.has('ArrowRight') || k.has('e') ? 1 : 0) - (k.has('ArrowLeft') || k.has('q') ? 1 : 0);
          if (turn) st.drag(turn * dt * 260, 0, time);
        }
        const stick = input.current;
        const [wx, wy] = st.stickToWorld(stick.dx, stick.dy);
        if (phaseRef.current === 'play') update(g, dt, { dx: wx, dy: wy, sprint: stick.sprint, world: true });
        st.update(dt, time, stick);
        r.render(st.scene, st.camera);
        ctx.endFrameEXP();
        hudClock += dt;
        if (g.hud !== lastHud || hudClock > 0.12) {
          lastHud = g.hud;
          hudClock = 0;
          setHud(snap(g, st));
        }
        if (g.over && phaseRef.current === 'play') {
          const r = { ...result(g), win: g.over === 'win' };
          setOutcome(r);
          props.onFinish(r);
          go(g.over);
        }
        raf = requestAnimationFrame(frame);
      };
      raf = requestAnimationFrame(frame);
    }, 30);
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(raf);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [level.id, run, glReady]);

  // Keyboard for the web build, handy for testing on a computer.
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const down = (e: KeyboardEvent) => {
      keys.current.add(e.key.length === 1 ? e.key.toLowerCase() : e.key);
      if (e.key === 'Escape') go(phaseRef.current === 'play' ? 'pause' : phaseRef.current === 'pause' ? 'play' : phaseRef.current);
    };
    const up = (e: KeyboardEvent) => {
      keys.current.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key);
      if (!keys.current.size) input.current = { dx: 0, dy: 0, sprint: false };
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  // Touch: drag anywhere for the joystick, hold the round button to run.
  const sprintZone = (x: number, y: number) => x > width - 140 && y > height - 210 - insets.bottom;
  const onTouch = (e: GestureResponderEvent, kind: 'start' | 'move' | 'end') => {
    const t = touches.current;
    for (const tc of e.nativeEvent.changedTouches) {
      const id = Number(tc.identifier);
      const x = tc.pageX, y = tc.pageY;
      if (kind === 'start') {
        if (sprintZone(x, y)) {
          t.sprint = id;
          input.current.sprint = true;
        } else if (x > width * 0.5) {
          if (!look.current) look.current = { id, x, y };
        } else if (t.stick === null) {
          t.stick = id;
          setStick({ ox: x, oy: y, x, y });
          input.current.dx = 0;
          input.current.dy = 0;
        }
      } else if (kind === 'move' && look.current && id === look.current.id) {
        stage.current?.drag(x - look.current.x, y - look.current.y, clock.current);
        look.current = { id, x, y };
      } else if (kind === 'move' && id === t.stick) {
        setStick((s) => {
          if (!s) return s;
          let dx = (x - s.ox) / 55, dy = (y - s.oy) / 55;
          const l = Math.hypot(dx, dy);
          if (l > 1) {
            dx /= l;
            dy /= l;
          }
          input.current.dx = dx;
          input.current.dy = dy;
          return { ...s, x: s.ox + dx * 55, y: s.oy + dy * 55 };
        });
      } else if (kind === 'end') {
        if (look.current && id === look.current.id) look.current = null;
        if (id === t.stick) {
          t.stick = null;
          setStick(null);
          input.current.dx = 0;
          input.current.dy = 0;
        }
        if (id === t.sprint) {
          t.sprint = null;
          input.current.sprint = false;
        }
      }
    }
  };

  const keysOf = (h: Hud) => (Object.keys(h.need) as MissionKey[]).filter((k) => h.need[k] > 0);

  return (
    <View style={s.root}>
      <GLView style={StyleSheet.absoluteFill} onContextCreate={onContextCreate} />

      <View
        style={StyleSheet.absoluteFill}
        onTouchStart={(e) => onTouch(e, 'start')}
        onTouchMove={(e) => onTouch(e, 'move')}
        onTouchEnd={(e) => onTouch(e, 'end')}
        onTouchCancel={(e) => onTouch(e, 'end')}
      />

      {stick && (
        <View pointerEvents="none" style={[s.stickBase, { left: stick.ox - 55, top: stick.oy - 55 }]}>
          <View style={[s.stickKnob, { left: stick.x - stick.ox + 55 - 24, top: stick.y - stick.oy + 55 - 24 }]} />
        </View>
      )}

      {hud && (
        <View pointerEvents="box-none" style={[s.top, { paddingTop: insets.top + 8 }]}>
          <View pointerEvents="box-none" style={s.row}>
            <Pressable accessibilityLabel="Duraklat" onPress={() => phase === 'play' && go('pause')} style={s.iconBtn}>
              <View style={s.pauseBar} />
              <View style={s.pauseBar} />
            </Pressable>
            <View style={s.pill}>
              {Array.from({ length: hud.maxLives }, (_, i) => (
                <Text key={i} style={[s.heart, i >= hud.lives && s.heartOff]}>♥</Text>
              ))}
            </View>
            <View style={s.pill}>
              <Text style={s.pillText}>{hud.score}</Text>
              <Text style={s.pillSub}> puan</Text>
            </View>
            <View style={[s.pill, { marginLeft: 'auto' }]}>
              <Text style={[s.pillText, hud.t > level.par && { color: COLORS.terra }]}>{fmt(hud.t)}</Text>
            </View>
            <Pressable accessibilityLabel="Kamera uzaklığı" onPress={() => setZoom((z) => (z === 1 ? 1.9 : z > 1 ? 0.7 : 1))} style={s.iconBtn}>
              <Text style={s.zoomText}>{zoom === 1 ? '−' : zoom > 1 ? '+' : '○'}</Text>
            </Pressable>
          </View>
          <View style={s.missions}>
            {keysOf(hud).map((k) => {
              const ok = hud.counts[k] >= hud.need[k];
              return (
                <View key={k} style={s.mRow}>
                  <View style={[s.dot, { backgroundColor: DOT[k] }]} />
                  <Text style={[s.mText, ok && s.mDone]}>
                    {SHORT[k]} {Math.min(hud.counts[k], hud.need[k])}/{hud.need[k]}
                  </Text>
                </View>
              );
            })}
          </View>
          {hud.compass && phase === 'play' && (
            <View style={s.compass}>
              <View style={[s.arrowWrap, { transform: [{ rotate: `${hud.compass.angle}rad` }] }]}>
                <View style={s.arrowHead} />
                <View style={s.arrowTail} />
              </View>
              <View style={{ flexShrink: 1 }}>
                <Text numberOfLines={1} style={s.compassLabel}>{hud.compass.label}</Text>
                <Text style={s.compassDist}>{Math.round(hud.compass.dist)} m</Text>
              </View>
            </View>
          )}
          {hud.toast && phase === 'play' && (
            <View style={s.toast}>
              <Text style={s.toastText}>{hud.toast}</Text>
            </View>
          )}
        </View>
      )}

      {phase === 'play' && hud && (
        <View pointerEvents="none" style={[s.sprint, { bottom: insets.bottom + 34 }]}>
          <View style={[s.sprintRing, input.current.sprint && s.sprintOn]}>
            <Text style={s.sprintText}>Koş</Text>
          </View>
          <View style={s.stamina}>
            <View style={[s.staminaFill, { width: `${Math.round(hud.stamina * 100)}%` }]} />
          </View>
        </View>
      )}

      <Text pointerEvents="none" style={[s.attr, { bottom: insets.bottom + 6 }]}>© OpenStreetMap katkıda bulunanlar</Text>

      {phase === 'loading' && (
        <Modal>
          <Text style={s.mTitle}>{level.name}</Text>
          <Text style={s.mBody}>Sokaklar çiziliyor…</Text>
        </Modal>
      )}

      {phase === 'intro' && hud && (
        <Modal>
          <Text style={s.kicker}>Gerçek harita · {level.name}</Text>
          <Text style={s.mTitle}>{level.sub}</Text>
          <View style={{ gap: 8, marginVertical: 14 }}>
            {keysOf(hud).map((k) => (
              <View key={k} style={s.mRow}>
                <View style={[s.dot, { backgroundColor: DOT[k] }]} />
                <Text style={s.mBody}>
                  {MISSION_LABEL[k]}: <Text style={s.strong}>{k === 'landmark' ? hud.landmarks.map((l) => l.label).join(', ') : hud.need[k]}</Text>
                </Text>
              </View>
            ))}
          </View>
          <Text style={s.hint}>
            Ekranın solunda sürükleyerek yürü, sağında sürükleyerek etrafına bak. Sağ alttaki tuşa basılı tutarak koş. Köpeklerden ve arabalardan uzak dur. Pusula ve sarı ışık seni sıradaki göreve götürür.
          </Text>
          <Btn label="Başla" onPress={() => go('play')} />
        </Modal>
      )}

      {phase === 'pause' && (
        <Modal>
          <Text style={s.mTitle}>Mola</Text>
          <View style={{ gap: 10, marginTop: 12 }}>
            <Btn label="Devam et" onPress={() => go('play')} />
            <Btn ghost label="Baştan başla" onPress={() => setRun((r) => r + 1)} />
            <Btn ghost label="Semtlere dön" onPress={props.onExit} />
          </View>
        </Modal>
      )}

      {(phase === 'win' || phase === 'lose') && outcome && (
        <Modal>
          <Text style={s.kicker}>{level.name}</Text>
          <Text style={s.mTitle}>{phase === 'win' ? 'Semt senin!' : 'Canın kalmadı'}</Text>
          {phase === 'win' && <Stars n={outcome.stars} size={40} />}
          <View style={s.table}>
            <Line k="Görev puanı" v={outcome.base} />
            {phase === 'win' && <Line k="Süre bonusu" v={outcome.timeBonus} />}
            {phase === 'win' && <Line k="Hiç yakalanmadın" v={outcome.noHit} />}
            <Line k="Toplam" v={outcome.total} big />
            <Line k="Kazanılan tecrübe" v={phase === 'win' ? outcome.xp : Math.floor(outcome.xp / 2)} suffix=" XP" />
          </View>
          <View style={{ gap: 10 }}>
            {phase === 'win' && props.hasNext && <Btn label="Sonraki semt" onPress={props.onNext} />}
            <Btn ghost={phase === 'win'} label={phase === 'win' ? 'Tekrar oyna' : 'Tekrar dene'} onPress={() => setRun((r) => r + 1)} />
            <Btn ghost label="Semtlere dön" onPress={props.onExit} />
          </View>
        </Modal>
      )}
    </View>
  );
}

function Line({ k, v, big, suffix = '' }: { k: string; v: number; big?: boolean; suffix?: string }) {
  return (
    <View style={s.line}>
      <Text style={[s.lineK, big && s.lineBig]}>{k}</Text>
      <Text style={[s.lineV, big && s.lineBig]}>{v}{suffix}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.sea, overflow: 'hidden' },
  top: { position: 'absolute', left: 0, right: 0, top: 0, paddingHorizontal: 12, gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  iconBtn: {
    width: 44, height: 44, borderRadius: 14, backgroundColor: 'rgba(11,34,54,0.88)', alignItems: 'center',
    justifyContent: 'center', flexDirection: 'row', gap: 4,
  },
  pauseBar: { width: 4, height: 15, borderRadius: 2, backgroundColor: COLORS.cream },
  zoomText: { color: COLORS.cream, fontFamily: FONTS.bold, fontSize: 22, lineHeight: 26 },
  pill: {
    height: 44, paddingHorizontal: 12, borderRadius: 14, backgroundColor: 'rgba(11,34,54,0.88)', flexDirection: 'row',
    alignItems: 'center', gap: 2,
  },
  pillText: { color: COLORS.cream, fontFamily: FONTS.bold, fontSize: 17 },
  pillSub: { color: COLORS.muted, fontFamily: FONTS.body, fontSize: 13 },
  heart: { color: COLORS.pink, fontSize: 19, lineHeight: 24 },
  heartOff: { color: 'rgba(255,255,255,0.22)' },
  missions: {
    alignSelf: 'flex-start', backgroundColor: 'rgba(11,34,54,0.82)', borderRadius: 14, paddingVertical: 8,
    paddingHorizontal: 12, gap: 4,
  },
  mRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 9, height: 9, borderRadius: 5 },
  mText: { color: COLORS.cream, fontFamily: FONTS.bold, fontSize: 14 },
  mDone: { color: '#8fe3a1', textDecorationLine: 'line-through' },
  toast: {
    alignSelf: 'center', backgroundColor: COLORS.cream, borderRadius: 16, paddingVertical: 10, paddingHorizontal: 16,
    maxWidth: 340, marginTop: 4,
  },
  compass: {
    alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: 'rgba(11,34,54,0.82)',
    borderRadius: 16, paddingVertical: 6, paddingHorizontal: 12, maxWidth: 260,
  },
  arrowWrap: { width: 30, height: 30, alignItems: 'center' },
  arrowHead: {
    width: 0, height: 0, borderLeftWidth: 9, borderRightWidth: 9, borderBottomWidth: 13,
    borderLeftColor: 'transparent', borderRightColor: 'transparent', borderBottomColor: COLORS.gold,
  },
  arrowTail: { width: 6, height: 13, backgroundColor: COLORS.gold, borderBottomLeftRadius: 2, borderBottomRightRadius: 2 },
  compassLabel: { color: COLORS.cream, fontFamily: FONTS.bold, fontSize: 14 },
  compassDist: { color: COLORS.muted, fontFamily: FONTS.body, fontSize: 12 },
  toastText: { color: COLORS.sea, fontFamily: FONTS.bold, fontSize: 15, textAlign: 'center' },
  stickBase: {
    position: 'absolute', width: 110, height: 110, borderRadius: 55, borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.5)', backgroundColor: 'rgba(11,34,54,0.25)',
  },
  stickKnob: { position: 'absolute', width: 48, height: 48, borderRadius: 24, backgroundColor: 'rgba(251,241,222,0.9)' },
  sprint: { position: 'absolute', right: 22, alignItems: 'center', gap: 8 },
  sprintRing: {
    width: 92, height: 92, borderRadius: 46, backgroundColor: COLORS.gold, alignItems: 'center', justifyContent: 'center',
    borderWidth: 4, borderColor: COLORS.goldDark,
  },
  sprintOn: { backgroundColor: '#ffc56b', transform: [{ scale: 0.94 }] },
  sprintText: { fontFamily: FONTS.display, fontSize: 24, color: '#3a2006' },
  stamina: { width: 84, height: 8, borderRadius: 4, backgroundColor: 'rgba(11,34,54,0.8)', overflow: 'hidden' },
  staminaFill: { height: 8, backgroundColor: '#8fe3a1' },
  attr: { position: 'absolute', left: 10, color: 'rgba(255,255,255,0.8)', fontSize: 11, fontFamily: FONTS.body },
  kicker: { color: COLORS.gold, fontFamily: FONTS.bold, fontSize: 14 },
  mTitle: { color: COLORS.cream, fontFamily: FONTS.display, fontSize: 32, lineHeight: 36, marginTop: 2 },
  mBody: { color: COLORS.cream, fontFamily: FONTS.body, fontSize: 16, flexShrink: 1 },
  strong: { fontFamily: FONTS.bold, color: COLORS.gold },
  hint: { color: COLORS.muted, fontFamily: FONTS.body, fontSize: 14, marginBottom: 16, lineHeight: 20 },
  table: { marginVertical: 16, gap: 6 },
  line: { flexDirection: 'row', justifyContent: 'space-between' },
  lineK: { color: COLORS.muted, fontFamily: FONTS.body, fontSize: 16 },
  lineV: { color: COLORS.cream, fontFamily: FONTS.bold, fontSize: 16 },
  lineBig: { color: COLORS.gold, fontSize: 20, fontFamily: FONTS.display },
});
