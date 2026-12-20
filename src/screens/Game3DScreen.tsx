import React, { useEffect, useRef, useState } from 'react';
import { View, Text, Pressable, StyleSheet, useWindowDimensions, Platform, GestureResponderEvent } from 'react-native';
import { play, startLoops, stopLoops, soundOn, setSound, onSoundChange, type Fx } from '../sound';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GLView, ExpoWebGLRenderingContext } from 'expo-gl';
import * as THREE from 'three';
import { LevelDef, MISSION_LABEL, MissionKey } from '../game/levels';
import { Game, createGame, update, result, Input, askHint, hintOn, finishStory, StoryEvent, wander } from '../game/engine';
import { CARDS, cardsOf } from '../game/story';
import { Stage } from '../three/stage';
import { roofsOf } from '../game/roofs';
import { COLORS, FONTS, TEXT_SHADOW } from '../ui/theme';
import { Btn, Modal, Stars } from '../ui/kit';

type Phase = 'loading' | 'intro' | 'play' | 'story' | 'pause' | 'map' | 'win' | 'lose';
type Pin = ReturnType<Stage['mapPins']>[number];
export type Outcome = ReturnType<typeof result> & { win: boolean };

interface Hud {
  lives: number; maxLives: number; score: number; t: number; stamina: number;
  counts: Record<MissionKey, number>; need: Record<MissionKey, number>; toast: string | null;
  landmarks: { label: string; found: boolean }[];
  compass: { angle: number; dist: number; label: string } | null;
  goal: string | null; clue: string | null; hint: boolean;
  cards: number; cardsTotal: number; event: StoryEvent | null; quiz: number; free: boolean;
}

const snap = (g: Game, st: Stage | null): Hud => ({
  lives: g.cat.lives, maxLives: g.cat.maxLives, score: g.score, t: g.t, stamina: g.cat.stamina,
  counts: { ...g.counts }, need: g.need, toast: g.toast?.text ?? null,
  landmarks: g.landmarks.map((l) => ({ label: l.label, found: l.found })),
  compass: st?.targetBearing() ?? null,
  goal: g.story && !g.story.done ? g.story.def.steps[g.story.i].goal : null,
  clue: g.story && !g.story.done ? g.story.def.steps[g.story.i].hint : null,
  hint: hintOn(g),
  cards: g.story?.cards.length ?? 0,
  cardsTotal: cardsOf(g.level.id).length,
  event: g.story?.queue[0] ?? null,
  quiz: g.story?.quiz ?? 0,
  free: g.free,
});

const fmt = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const SHORT: Record<MissionKey, string> = { fish: 'Balık', friend: 'Dost', landmark: 'Keşif', kitten: 'Yavru' };

// The game in 3D: three.js draws into an expo-gl surface; the controls and panels are React Native views.
// game events (engine.ts) to sounds (sound.ts)
const SFX: Record<string, Fx> = {
  meow: 'meow', fish: 'fish', jump: 'jump', hurt: 'hurt', bark: 'bark', horn: 'horn',
  friend: 'friend', landmark: 'landmark', card: 'card', win: 'win', lose: 'lose',
};

export function Game3DScreen(props: {
  level: LevelDef; rank: number; skin: string; hasNext: boolean;
  onFinish: (o: Outcome) => void; onCard?: (id: string) => void; onExit: () => void; onNext: () => void;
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
  const [pins, setPins] = useState<Pin[]>([]);
  const [bubbles, setBubbles] = useState<ReturnType<Stage['bubbles']>>([]);
  const mapTouch = useRef<{ id: number; x: number; y: number } | null>(null);
  const pinch = useRef<number | null>(null);
  const [sound, setSoundState] = useState(soundOn());
  useEffect(() => {
    startLoops();
    const off = onSoundChange(setSoundState);
    return () => { off(); stopLoops(); };
  }, []);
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
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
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
      if (Platform.OS === 'web') Object.assign(globalThis, { __game: g, __stage: st, __roofs: roofsOf(g.world) }); // lets browser tests inspect the run
      setHud(snap(g, st));
      go('intro');
      let last = Date.now();
      let lastHud = -1;
      let hudClock = 0;
      let bubbleCount = 0;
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
          input.current = { ...input.current, dx: kx / l, dy: ky / l, sprint: k.has('Shift') || input.current.sprint };
          const turn = (k.has('ArrowRight') || k.has('e') ? 1 : 0) - (k.has('ArrowLeft') || k.has('q') ? 1 : 0);
          if (turn) st.drag(turn * dt * 260, 0, time);
        }
        const stick = input.current;
        const [wx, wy] = st.stickToWorld(stick.dx, stick.dy);
        if (phaseRef.current === 'play') {
          update(g, dt, { dx: wx, dy: wy, sprint: stick.sprint, world: true, jump: stick.jump, meow: stick.meow });
          input.current.jump = false;
          input.current.meow = false;
        }
        if (phaseRef.current === 'play' && g.story?.queue.length) {
          setHud(snap(g, st));
          go('story');
        }
        // sounds for what happened this frame
        if (g.events.length) {
          const heard = new Set(g.events);
          g.events.length = 0;
          for (const ev of heard) if (ev in SFX) play(SFX[ev]);
        }
        st.update(dt, time, stick);
        r.render(st.scene, st.camera);
        ctx.endFrameEXP();
        hudClock += dt;
        // what the neighbours say floats over their heads
        if (g.says.length || bubbleCount) {
          const b = phaseRef.current === 'play' ? st.bubbles(width, height) : [];
          bubbleCount = b.length;
          setBubbles(b);
        }
        if (phaseRef.current === 'map' || st.map.k > 0.01) setPins(phaseRef.current === 'map' && st.map.k > 0.6 ? st.mapPins(width, height) : []);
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
      if (e.key === ' ' && !e.repeat) input.current.jump = true;
      if (e.key === 'v' && !e.repeat) input.current.meow = true;
      if (e.key === 'm' && !e.repeat) toggleMap();
      if (e.key === 'Escape') go(phaseRef.current === 'play' ? 'pause' : phaseRef.current === 'pause' ? 'play' : phaseRef.current);
    };
    const up = (e: KeyboardEvent) => {
      keys.current.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key);
      if (!keys.current.size) input.current = { ...input.current, dx: 0, dy: 0, sprint: false };
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  // Touch: drag anywhere for the joystick, hold the round button to run.
  const onTouch = (e: GestureResponderEvent, kind: 'start' | 'move' | 'end') => {
    const t = touches.current;
    if (phaseRef.current === 'map') {
      const all = e.nativeEvent.touches;
      if (all.length >= 2) {
        const d = Math.hypot(all[0].pageX - all[1].pageX, all[0].pageY - all[1].pageY);
        if (pinch.current) stage.current?.mapZoom(pinch.current / d);
        pinch.current = d;
        mapTouch.current = null;
        return;
      }
      pinch.current = null;
      const tc = e.nativeEvent.changedTouches[0];
      if (!tc) return;
      if (kind === 'end') mapTouch.current = null;
      else if (kind === 'move' && mapTouch.current) {
        stage.current?.mapDrag(tc.pageX - mapTouch.current.x, tc.pageY - mapTouch.current.y, height);
        mapTouch.current = { id: Number(tc.identifier), x: tc.pageX, y: tc.pageY };
      } else mapTouch.current = { id: Number(tc.identifier), x: tc.pageX, y: tc.pageY };
      return;
    }
    for (const tc of e.nativeEvent.changedTouches) {
      const id = Number(tc.identifier);
      const x = tc.pageX, y = tc.pageY;
      if (kind === 'start') {
        if (x > width * 0.5) {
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
      }
    }
  };

  // the story overlay shows the first queued event; closing it moves to the next one
  const nextEvent = () => {
    const g = game.current;
    if (!g?.story) return;
    g.story.queue.shift();
    setHud(snap(g, stage.current));
    if (!g.story.queue.length) go('play');
  };
  const toggleMap = () => {
    const st = stage.current;
    if (!st) return;
    const p = phaseRef.current;
    if (p === 'play') {
      st.setMap(true);
      input.current = { dx: 0, dy: 0, sprint: false };
      setStick(null);
      touches.current = { stick: null, sprint: null };
      go('map');
    } else if (p === 'map') {
      st.setMap(false);
      setPins([]);
      go('play');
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
        <View pointerEvents="none" style={[s.stickBase, { left: stick.ox - 48, top: stick.oy - 48 }]}>
          <View style={[s.stickKnob, { left: stick.x - stick.ox + 48 - 17, top: stick.y - stick.oy + 48 - 17 }]} />
        </View>
      )}

      {hud && (
        <View pointerEvents="none" style={[s.scrim, { height: insets.top + 130 }]}>
          {[0.16, 0.12, 0.08, 0.045, 0.02].map((o, i) => (
            <View key={i} style={{ flex: 1, backgroundColor: `rgba(30,18,10,${o})` }} />
          ))}
        </View>
      )}

      {hud && (
        <View pointerEvents="box-none" style={[s.top, { paddingTop: insets.top + 6 }]}>
          <View pointerEvents="box-none" style={s.row}>
            <Pressable accessibilityLabel="Duraklat" hitSlop={10} onPress={() => phase === 'play' && go('pause')} style={s.round}>
              <View style={s.pauseBar} />
              <View style={s.pauseBar} />
            </Pressable>
            <View style={s.hearts}>
              {Array.from({ length: hud.maxLives }, (_, i) => (
                <Text key={i} style={[s.heart, i >= hud.lives && s.heartOff]}>{i < hud.lives ? '♥' : '♡'}</Text>
              ))}
            </View>
            <View style={{ flex: 1 }} />
            <View style={s.scoreBox}>
              <Text style={s.score}>{hud.score}</Text>
              <Text style={[s.time, hud.t > level.par && { color: '#ffb199' }]}>{fmt(hud.t)}</Text>
            </View>
            {hud.goal && (
              <Pressable accessibilityLabel="İpucu" hitSlop={10} onPress={() => { if (game.current) askHint(game.current); }} style={[s.round, hud.hint && s.roundOn]}>
                <Text style={[s.hintQ, hud.hint && { color: COLORS.ink }]}>?</Text>
              </Pressable>
            )}
            <Pressable accessibilityLabel="Harita" hitSlop={10} onPress={toggleMap} style={s.round}>
              <View style={s.mapIcon}>
                {[0, 1, 2].map((i) => <View key={i} style={[s.mapFold, { transform: [{ skewY: i % 2 ? '-14deg' : '14deg' }] }]} />)}
              </View>
            </Pressable>
            <Pressable accessibilityLabel={sound ? 'Sesi kapat' : 'Sesi aç'} hitSlop={10} onPress={() => setSound(!sound)} style={s.round}>
              <Text style={s.speaker}>{sound ? '♪' : '–'}</Text>
            </Pressable>
            <Pressable accessibilityLabel="Kamera uzaklığı" hitSlop={10} onPress={() => setZoom((z) => (z === 1 ? 1.9 : z > 1 ? 0.7 : 1))} style={s.round}>
              <View style={[s.lens, { width: zoom > 1 ? 8 : zoom < 1 ? 16 : 12, height: zoom > 1 ? 8 : zoom < 1 ? 16 : 12 }]} />
            </Pressable>
          </View>

          {hud.free && phase === 'play' && (
            <View pointerEvents="none" style={s.compass}>
              <Text style={s.compassLabel}>Serbest gezinti</Text>
              <Text style={s.compassDist}>{hud.cards < hud.cardsTotal ? 'Kaçırdığın kartpostallar hâlâ sokaklarda' : 'Bütün kartpostallar defterinde'}</Text>
            </View>
          )}

          {hud.compass && phase === 'play' && (
            <View pointerEvents="none" style={s.compass}>
              <View style={s.goalRow}>
                {hud.hint && (
                  <View style={{ transform: [{ rotate: `${hud.compass.angle}rad` }] }}>
                    <View style={s.chevron} />
                  </View>
                )}
                <Text numberOfLines={1} style={s.compassLabel}>{hud.goal ?? hud.compass.label}</Text>
              </View>
              <Text numberOfLines={2} style={s.compassDist}>
                {hud.hint || !hud.clue ? `${Math.round(hud.compass.dist)} m` : hud.clue}
              </Text>
            </View>
          )}

          <View style={[s.missions, phase === 'map' && { opacity: 0 }]}>
            {hud.cardsTotal > 0 && (
              <View style={s.mRow}>
                <View style={[s.tick, s.tickCard, hud.cards >= hud.cardsTotal && s.tickOn]} />
                <Text style={s.mText}>Kartpostal <Text style={s.mCount}>{hud.cards}/{hud.cardsTotal}</Text></Text>
              </View>
            )}
            {keysOf(hud).map((k) => {
              const ok = hud.counts[k] >= hud.need[k];
              return (
                <View key={k} style={s.mRow}>
                  <View style={[s.tick, ok && s.tickOn]} />
                  <Text style={[s.mText, ok && s.mDone]}>
                    {SHORT[k]} <Text style={s.mCount}>{Math.min(hud.counts[k], hud.need[k])}/{hud.need[k]}</Text>
                  </Text>
                </View>
              );
            })}
          </View>

          {hud.toast && phase === 'play' && (
            <View pointerEvents="none" style={s.toast}>
              <Text style={s.toastText}>{hud.toast}</Text>
            </View>
          )}
        </View>
      )}

      {phase === 'play' && hud && (
        <View pointerEvents="box-none" style={[s.sprint, { bottom: insets.bottom + 40 }]}>
          {/* KOŞ is a switch: tap once to run, tap again to walk */}
          <Pressable
            accessibilityLabel={input.current.sprint ? 'Yürü' : 'Koş'}
            hitSlop={8}
            onPressIn={() => { input.current.sprint = !input.current.sprint; play('tap'); setHud((h) => (h ? { ...h } : h)); }}
            style={[s.sprintRing, input.current.sprint && s.sprintOn]}
          >
            <Text style={[s.sprintText, input.current.sprint && { color: COLORS.ink }]}>KOŞ</Text>
          </Pressable>
          <View style={s.stamina}>
            <View style={[s.staminaFill, { width: `${Math.round(hud.stamina * 100)}%` }]} />
          </View>
        </View>
      )}

      {phase === 'play' && hud && (
        <>
          <Pressable accessibilityLabel="Zıpla" onPressIn={() => { input.current.jump = true; }} style={[s.jump, { bottom: insets.bottom + 30 }]}>
            <Text style={s.sprintText}>ZIPLA</Text>
          </Pressable>
          <Pressable accessibilityLabel="Miyavla" onPressIn={() => { input.current.meow = true; }} style={[s.meow, { bottom: insets.bottom + 136 }]}>
            <Text style={s.meowText}>miyav</Text>
          </Pressable>
        </>
      )}

      {phase === 'play' && bubbles.map((b, i) => (
        <View key={i} pointerEvents="none" style={[s.bubble, { left: b.x - 90, top: b.y - 44, opacity: b.a }]}>
          <View style={s.bubbleBox}><Text style={s.bubbleText}>{b.text}</Text></View>
          <View style={s.bubbleTail} />
        </View>
      ))}

      {phase === 'map' && (
        <>
          {pins.map((p, i) => (
            <View key={i} pointerEvents="none" style={[s.pin, { left: p.x - 80, top: p.y }]}>
              <View style={[s.pinDot, s[`pin_${p.kind}`]]}>
                {p.kind === 'unknown' && <Text style={s.pinQ}>?</Text>}
              </View>
              {!!p.label && p.kind !== 'unknown' && (
                <Text numberOfLines={1} style={[s.pinLabel, (p.kind === 'cat' || p.kind === 'goal') && s.pinLabelStrong]}>{p.label}</Text>
              )}
            </View>
          ))}
          <View pointerEvents="box-none" style={[s.mapBar, { paddingBottom: insets.bottom + 16 }]}>
            <View style={s.mapCard}>
              <View style={{ flex: 1 }}>
                <Text style={s.kicker}>Harita</Text>
                <Text style={s.mapTitle}>{level.name}</Text>
                <View style={s.legend}>
                  <View style={[s.pinDot, s.pin_cat, s.legendDot, { width: 12, height: 12, borderWidth: 2 }]} /><Text style={s.legendText}>sen</Text>
                  <View style={[s.pinDot, s.pin_goal, s.legendDot, { width: 12, height: 12 }]} /><Text style={s.legendText}>hedef</Text>
                  <View style={[s.pinDot, s.pin_card, s.legendDot]} /><Text style={s.legendText}>bulunan</Text>
                  <View style={[s.pinDot, s.pin_unknown, s.legendDot, { width: 12, height: 12 }]} /><Text style={s.legendText}>bulunmadı</Text>
                  <View style={[s.pinDot, s.pin_dog, s.legendDot]} /><Text style={s.legendText}>köpek</Text>
                </View>
              </View>
              <View style={s.zoomCol}>
                <Pressable accessibilityLabel="Yakınlaş" hitSlop={6} onPress={() => stage.current?.mapZoom(0.7)} style={s.zoomBtn}><Text style={s.zoomText}>+</Text></Pressable>
                <Pressable accessibilityLabel="Uzaklaş" hitSlop={6} onPress={() => stage.current?.mapZoom(1.45)} style={s.zoomBtn}><Text style={s.zoomText}>−</Text></Pressable>
              </View>
            </View>
            <Btn label="Sokağa dön" onPress={toggleMap} />
          </View>
        </>
      )}

      <Text pointerEvents="none" style={[s.attr, { bottom: insets.bottom + 6 }]}>© OpenStreetMap katkıda bulunanlar</Text>

      {phase === 'loading' && (
        <Modal>
          <Text style={s.kicker}>{level.name}</Text>
          <Text style={s.mBody}>Sokaklar kuruluyor…</Text>
        </Modal>
      )}

      {phase === 'intro' && hud && (
        <Modal>
          <Text style={s.kicker}>{level.name}{game.current?.story ? ' · Bölüm 1' : ''}</Text>
          <Text style={s.mTitle}>{game.current?.story?.def.title ?? level.sub}</Text>
          {game.current?.story ? (
            <Text style={[s.mBody, { marginTop: 12, marginBottom: 16, lineHeight: 22 }]}>{game.current.story.def.premise}</Text>
          ) : (
          <View style={s.list}>
            {keysOf(hud).map((k) => (
              <View key={k} style={s.listRow}>
                <Text style={s.listK}>{MISSION_LABEL[k]}</Text>
                <Text style={s.listV} numberOfLines={2}>{k === 'landmark' ? hud.landmarks.map((l) => l.label).join(', ') : hud.need[k]}</Text>
              </View>
            ))}
          </View>
          )}
          <Text style={s.hint}>
            Solda sürükle: yürü. Sağda sürükle: etrafına bak. Koş tuşunu basılı tut: koş. Köpeklerden ve arabalardan uzak dur. Yolu bulamazsan yukarıdaki ? tuşuna bas.
          </Text>
          <Btn label="Başla" onPress={() => go('play')} />
        </Modal>
      )}

      {phase === 'story' && hud?.event?.kind === 'say' && (
        <Dialog key={hud.event.lines[0].text} lines={hud.event.lines} bottom={insets.bottom} onDone={nextEvent} />
      )}
      {phase === 'story' && hud?.event?.kind === 'card' && (
        <Postcard key={hud.event.id} id={hud.event.id} onShow={props.onCard} onDone={nextEvent} />
      )}
      {phase === 'story' && hud?.event?.kind === 'quiz' && (
        <Quiz
          questions={hud.event.questions}
          onDone={(right) => {
            if (game.current) finishStory(game.current, right);
            nextEvent();
          }}
        />
      )}

      {phase === 'pause' && (
        <Modal>
          <Text style={s.kicker}>{level.name}</Text>
          <Text style={s.mTitle}>Mola</Text>
          <View style={{ gap: 10, marginTop: 18 }}>
            <Btn label="Devam et" onPress={() => go('play')} />
            <Btn ghost label="Baştan başla" onPress={() => setRun((r) => r + 1)} />
            <Btn ghost label="Semtlere dön" onPress={props.onExit} />
          </View>
        </Modal>
      )}

      {(phase === 'win' || phase === 'lose') && outcome && (
        <Modal>
          <Text style={s.kicker}>{level.name}</Text>
          <Text style={s.mTitle}>{phase === 'win' ? 'Semt senin' : 'Canın kalmadı'}</Text>
          {phase === 'win' && <View style={{ marginTop: 8 }}><Stars n={outcome.stars} size={26} /></View>}
          <View style={s.table}>
            <Line k="Görev puanı" v={outcome.base} />
            {phase === 'win' && <Line k="Süre bonusu" v={outcome.timeBonus} />}
            {phase === 'win' && <Line k="Hiç yakalanmadın" v={outcome.noHit} />}
            {game.current?.story && <Line k="Bilgi yarışması" v={game.current.story.quiz * 100} />}
            <Line k="Toplam" v={outcome.total} big />
            <Line k="Tecrübe" v={phase === 'win' ? outcome.xp : Math.floor(outcome.xp / 2)} suffix=" XP" />
          </View>
          <View style={{ gap: 10 }}>
            {phase === 'win' && game.current?.story && (
              <Text style={s.hint}>
                {props.hasNext ? 'Sıradaki semt açıldı. ' : ''}İstersen {level.name}'ta kalıp kaçırdığın kartpostalları arayabilirsin.
              </Text>
            )}
            {phase === 'win' && game.current?.story && (
              <Btn label={`${level.name}'ta gezmeye devam et`} onPress={() => { if (game.current) wander(game.current); go('play'); }} />
            )}
            {phase === 'win' && props.hasNext && <Btn ghost={!!game.current?.story} label="Sonraki semt" onPress={props.onNext} />}
            <Btn ghost={phase === 'win'} label={phase === 'win' ? 'Tekrar oyna' : 'Tekrar dene'} onPress={() => setRun((r) => r + 1)} />
            <Btn ghost label="Semtlere dön" onPress={props.onExit} />
          </View>
        </Modal>
      )}
    </View>
  );
}

function Dialog({ lines, bottom, onDone }: { lines: { who: string; text: string }[]; bottom: number; onDone: () => void }) {
  const [i, setI] = useState(0);
  const l = lines[i];
  return (
    <Pressable style={StyleSheet.absoluteFill} onPress={() => (i + 1 < lines.length ? setI(i + 1) : onDone())}>
      <View style={[s.dialog, { bottom: bottom + 28 }]}>
        {!!l.who && <Text style={s.kicker}>{l.who}</Text>}
        <Text style={[s.dialogText, !l.who && s.narrator]}>{l.text}</Text>
        <Text style={s.tap}>{i + 1 < lines.length ? `${i + 1}/${lines.length}  ·  devam için dokun` : 'devam için dokun'}</Text>
      </View>
    </Pressable>
  );
}

function Postcard({ id, onShow, onDone }: { id: string; onShow?: (id: string) => void; onDone: () => void }) {
  const card = CARDS[id];
  useEffect(() => {
    onShow?.(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  if (!card) return null;
  return (
    <Modal>
      <View style={s.pcTop}>
        <View style={{ flex: 1 }}>
          <Text style={s.kicker}>Kartpostal · {card.district}</Text>
          <Text style={s.mTitle}>{card.title}</Text>
          <Text style={s.pcWhere}>{card.where}</Text>
        </View>
        <View style={s.stamp}>
          <View style={s.stampIn}>
            <Text style={s.stampTop}>İSTANBUL</Text>
            <Text style={s.stampCat}>{card.district}</Text>
          </View>
        </View>
      </View>
      <View style={s.list}>
        {card.facts.map((f, i) => (
          <View key={i} style={s.factRow}>
            <Text style={s.factN}>{i + 1}</Text>
            <Text style={s.factText}>{f}</Text>
          </View>
        ))}
      </View>
      <Btn label="Deftere ekle" onPress={onDone} />
    </Modal>
  );
}

function Quiz({ questions, onDone }: { questions: { q: string; right: string; options?: string[] }[]; onDone: (right: number) => void }) {
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [right, setRight] = useState(0);
  if (!questions.length) {
    return (
      <Modal>
        <Text style={s.mTitle}>Bölüm bitti</Text>
        <View style={{ height: 16 }} />
        <Btn label="Sonuçlar" onPress={() => onDone(0)} />
      </Modal>
    );
  }
  const q = questions[i];
  const last = i + 1 >= questions.length;
  return (
    <Modal>
      <Text style={s.kicker}>Bilgi yarışması · {i + 1}/{questions.length}</Text>
      <Text style={[s.mTitle, { fontSize: 22, lineHeight: 28 }]}>{q.q}</Text>
      <View style={{ gap: 8, marginTop: 16, marginBottom: 16 }}>
        {(q.options ?? [q.right]).map((o) => {
          const isRight = o === q.right;
          const show = picked !== null;
          return (
            <Pressable
              key={o}
              disabled={show}
              onPress={() => {
                setPicked(o);
                if (isRight) setRight((r) => r + 1);
              }}
              style={[s.option, show && isRight && s.optionRight, show && picked === o && !isRight && s.optionWrong]}
            >
              <Text style={s.optionText}>{o}</Text>
              {show && isRight && <Text style={s.optionMark}>✓</Text>}
            </Pressable>
          );
        })}
      </View>
      {picked !== null && (
        <Btn
          label={last ? 'Bitir' : 'Sonraki soru'}
          onPress={() => {
            if (last) onDone(right);
            else {
              setI(i + 1);
              setPicked(null);
            }
          }}
        />
      )}
    </Modal>
  );
}

function Line({ k, v, big, suffix = '' }: { k: string; v: number; big?: boolean; suffix?: string }) {
  return (
    <View style={[s.line, big && s.lineTop]}>
      <Text style={[s.lineK, big && s.lineBigK]}>{k}</Text>
      <Text style={[s.lineV, big && s.lineBig]}>{v}{suffix}</Text>
    </View>
  );
}

const HAIR = StyleSheet.hairlineWidth * 2;
const GLASS = 'rgba(24,16,12,0.22)';
const WHITE = 'rgba(255,255,255,0.92)';

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#f1bf9f', overflow: 'hidden' },
  top: { position: 'absolute', left: 0, right: 0, top: 0, paddingHorizontal: 14, gap: 10 },
  scrim: { position: 'absolute', left: 0, right: 0, top: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  round: {
    width: 34, height: 34, borderRadius: 17, borderWidth: HAIR, borderColor: 'rgba(255,255,255,0.7)', backgroundColor: GLASS,
    alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 3,
  },
  pauseBar: { width: 2, height: 11, borderRadius: 1, backgroundColor: WHITE },
  lens: { borderRadius: 8, borderWidth: 1.5, borderColor: WHITE },
  hearts: { flexDirection: 'row', gap: 3 },
  roundOn: { backgroundColor: 'rgba(255,255,255,0.9)' },
  hintQ: { color: WHITE, fontFamily: FONTS.bold, fontSize: 14 },
  tickCard: { borderRadius: 1 },
  dialog: {
    position: 'absolute', left: 16, right: 16, backgroundColor: 'rgba(247,241,230,0.97)', borderRadius: 16, padding: 18,
    shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 18, shadowOffset: { width: 0, height: 6 }, elevation: 6,
  },
  dialogText: { color: COLORS.ink, fontFamily: FONTS.display, fontSize: 19, lineHeight: 26, marginTop: 4 },
  narrator: { fontFamily: FONTS.body, fontStyle: 'italic', fontSize: 16, lineHeight: 23, color: COLORS.inkSoft },
  tap: { color: COLORS.inkSoft, fontFamily: FONTS.body, fontSize: 11, marginTop: 10, textAlign: 'right', opacity: 0.8 },
  pcTop: { flexDirection: 'row', gap: 14, alignItems: 'flex-start' },
  pcWhere: { color: COLORS.inkSoft, fontFamily: FONTS.body, fontSize: 13, marginTop: 2 },
  stamp: { width: 58, height: 70, padding: 3, borderWidth: 1, borderStyle: 'dashed', borderColor: '#b3473a', transform: [{ rotate: '4deg' }] },
  stampIn: { flex: 1, backgroundColor: '#e9d2b4', alignItems: 'center', justifyContent: 'center', gap: 4 },
  stampTop: { color: '#b3473a', fontFamily: FONTS.bold, fontSize: 7, letterSpacing: 1 },
  stampCat: { color: "#7a3a2e", fontFamily: FONTS.display, fontSize: 11 },
  factRow: { flexDirection: 'row', gap: 12, paddingVertical: 10, borderBottomWidth: HAIR, borderColor: COLORS.hair },
  factN: { color: '#b3473a', fontFamily: FONTS.display, fontSize: 15, width: 12 },
  factText: { color: COLORS.ink, fontFamily: FONTS.body, fontSize: 14, lineHeight: 20, flex: 1 },
  option: {
    minHeight: 46, borderRadius: 12, borderWidth: HAIR, borderColor: 'rgba(42,33,27,0.3)', paddingHorizontal: 16,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
  },
  optionRight: { backgroundColor: '#dcebd0', borderColor: '#7aa86a' },
  optionWrong: { backgroundColor: '#f1d6cf', borderColor: '#c4705e' },
  optionText: { color: COLORS.ink, fontFamily: FONTS.medium, fontSize: 15 },
  optionMark: { color: '#3f7a32', fontFamily: FONTS.bold, fontSize: 15 },
  heart: { color: '#ff8fae', fontSize: 15, lineHeight: 18, ...TEXT_SHADOW },
  heartOff: { color: 'rgba(255,255,255,0.75)' },
  scoreBox: { alignItems: 'flex-end' },
  score: { color: WHITE, fontFamily: FONTS.display, fontSize: 22, lineHeight: 25, ...TEXT_SHADOW },
  time: { color: 'rgba(255,255,255,0.8)', fontFamily: FONTS.medium, fontSize: 11, letterSpacing: 0.6, fontVariant: ['tabular-nums'], ...TEXT_SHADOW },
  missions: { alignSelf: 'flex-start', gap: 5, paddingLeft: 2 },
  mRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  tick: { width: 7, height: 7, borderRadius: 4, borderWidth: 1.2, borderColor: WHITE },
  tickOn: { backgroundColor: '#bfe8b0', borderColor: '#bfe8b0' },
  mText: { color: WHITE, fontFamily: FONTS.medium, fontSize: 12.5, ...TEXT_SHADOW },
  mCount: { color: 'rgba(255,255,255,0.72)', fontFamily: FONTS.body, fontVariant: ['tabular-nums'] },
  mDone: { opacity: 0.6, textDecorationLine: 'line-through' },
  compass: { alignSelf: 'center', alignItems: 'center', maxWidth: 300, marginTop: -2 },
  goalRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  chevron: {
    width: 9, height: 9, borderLeftWidth: 2, borderTopWidth: 2, borderColor: WHITE, transform: [{ rotate: '45deg' }], marginTop: 4,
  },
  compassLabel: { color: WHITE, fontFamily: FONTS.bold, fontSize: 14, textAlign: 'center', ...TEXT_SHADOW },
  compassDist: { color: 'rgba(255,255,255,0.82)', fontFamily: FONTS.body, fontSize: 11, letterSpacing: 0.2, textAlign: 'center', ...TEXT_SHADOW },
  toast: {
    alignSelf: 'center', backgroundColor: 'rgba(247,241,230,0.94)', borderRadius: 10, paddingVertical: 8, paddingHorizontal: 14,
    maxWidth: 300, marginTop: 4,
  },
  toastText: { color: COLORS.ink, fontFamily: FONTS.medium, fontSize: 13, textAlign: 'center' },
  speaker: { color: '#fff', fontSize: 17, fontFamily: 'Inter_600SemiBold', marginTop: -1 },
  stickBase: { position: 'absolute', width: 96, height: 96, borderRadius: 48, borderWidth: HAIR, borderColor: 'rgba(255,255,255,0.75)', backgroundColor: 'rgba(24,16,12,0.1)' },
  stickKnob: { position: 'absolute', width: 34, height: 34, borderRadius: 17, backgroundColor: 'rgba(255,255,255,0.85)' },
  sprint: { position: 'absolute', right: 26, alignItems: 'center', gap: 8 },
  sprintRing: {
    width: 66, height: 66, borderRadius: 33, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.85)', backgroundColor: GLASS,
    alignItems: 'center', justifyContent: 'center',
  },
  sprintOn: { backgroundColor: 'rgba(255,255,255,0.88)' },
  jump: {
    position: 'absolute', right: 108, width: 54, height: 54, borderRadius: 27, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.85)',
    backgroundColor: GLASS, alignItems: 'center', justifyContent: 'center',
  },
  meow: {
    position: 'absolute', right: 30, height: 30, paddingHorizontal: 12, borderRadius: 15, borderWidth: HAIR, borderColor: 'rgba(255,255,255,0.75)',
    backgroundColor: GLASS, alignItems: 'center', justifyContent: 'center',
  },
  meowText: { color: WHITE, fontFamily: FONTS.medium, fontSize: 12, fontStyle: 'italic', letterSpacing: 0.4 },
  mapIcon: { flexDirection: 'row', gap: 0 },
  mapFold: { width: 4.5, height: 11, borderWidth: 1.2, borderColor: WHITE, marginHorizontal: -0.6 },
  pin: { position: 'absolute', width: 160, alignItems: 'center' },
  bubble: { position: 'absolute', width: 180, alignItems: 'center' },
  bubbleBox: { backgroundColor: 'rgba(255,253,248,0.94)', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 5, maxWidth: 180 },
  bubbleText: { color: COLORS.ink, fontFamily: FONTS.medium, fontSize: 12, textAlign: 'center' },
  bubbleTail: { width: 10, height: 10, backgroundColor: 'rgba(255,253,248,0.94)', transform: [{ rotate: '45deg' }], marginTop: -5 },
  pinDot: { width: 12, height: 12, borderRadius: 6, borderWidth: 2, borderColor: WHITE, marginTop: -6, alignItems: 'center', justifyContent: 'center' },
  pin_cat: { width: 18, height: 18, borderRadius: 9, marginTop: -9, backgroundColor: '#f08a24', borderWidth: 3 },
  pin_goal: { width: 16, height: 16, borderRadius: 8, marginTop: -8, backgroundColor: '#ffd36e' },
  pin_npc: { backgroundColor: '#b3473a' },
  pin_card: { backgroundColor: '#3f7a5a' },
  pin_place: { backgroundColor: '#7c8a96' },
  pin_unknown: { width: 16, height: 16, borderRadius: 8, marginTop: -8, backgroundColor: 'rgba(30,20,14,0.55)' },
  pin_dog: { width: 9, height: 9, borderRadius: 5, marginTop: -4.5, backgroundColor: '#d64545', borderWidth: 1.5 },
  pinQ: { color: WHITE, fontFamily: FONTS.bold, fontSize: 9, lineHeight: 11 },
  pinLabel: {
    marginTop: 4, color: WHITE, fontFamily: FONTS.medium, fontSize: 11, textAlign: 'center', backgroundColor: 'rgba(30,20,14,0.62)',
    paddingHorizontal: 7, paddingVertical: 2, borderRadius: 8, overflow: 'hidden',
  },
  pinLabelStrong: { fontFamily: FONTS.bold, fontSize: 12 },
  mapBar: { position: 'absolute', left: 14, right: 14, bottom: 0, gap: 10 },
  mapCard: {
    flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: 18, backgroundColor: COLORS.paper,
  },
  mapTitle: { color: COLORS.ink, fontFamily: FONTS.display, fontSize: 22, marginTop: 2 },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 10, flexWrap: 'wrap' },
  legendDot: { marginTop: 0, borderColor: COLORS.paper },
  legendText: { color: COLORS.inkSoft, fontFamily: FONTS.body, fontSize: 10.5, marginRight: 3 },
  zoomCol: { gap: 8 },
  zoomBtn: { width: 36, height: 36, borderRadius: 18, borderWidth: HAIR, borderColor: COLORS.hair, alignItems: 'center', justifyContent: 'center' },
  zoomText: { color: COLORS.ink, fontFamily: FONTS.medium, fontSize: 18, lineHeight: 20 },
  sprintText: { fontFamily: FONTS.bold, fontSize: 11, letterSpacing: 2.2, color: WHITE },
  stamina: { width: 44, height: 2, borderRadius: 1, backgroundColor: 'rgba(255,255,255,0.3)', overflow: 'hidden' },
  staminaFill: { height: 2, backgroundColor: WHITE },
  attr: { position: 'absolute', left: 12, color: 'rgba(255,255,255,0.7)', fontSize: 9, fontFamily: FONTS.body },
  kicker: { color: COLORS.inkSoft, fontFamily: FONTS.medium, fontSize: 11, letterSpacing: 1.6, textTransform: 'uppercase' },
  mTitle: { color: COLORS.ink, fontFamily: FONTS.display, fontSize: 27, lineHeight: 32, marginTop: 4 },
  mBody: { color: COLORS.ink, fontFamily: FONTS.body, fontSize: 15, marginTop: 6 },
  list: { marginTop: 16, marginBottom: 14, borderTopWidth: HAIR, borderColor: COLORS.hair },
  listRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 16, paddingVertical: 9, borderBottomWidth: HAIR, borderColor: COLORS.hair },
  listK: { color: COLORS.inkSoft, fontFamily: FONTS.body, fontSize: 14 },
  listV: { color: COLORS.ink, fontFamily: FONTS.medium, fontSize: 14, flexShrink: 1, textAlign: 'right' },
  hint: { color: COLORS.inkSoft, fontFamily: FONTS.body, fontSize: 13, marginBottom: 18, lineHeight: 19 },
  table: { marginVertical: 18 },
  line: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 5 },
  lineTop: { borderTopWidth: HAIR, borderColor: COLORS.hair, marginTop: 6, paddingTop: 10 },
  lineK: { color: COLORS.inkSoft, fontFamily: FONTS.body, fontSize: 14 },
  lineV: { color: COLORS.ink, fontFamily: FONTS.medium, fontSize: 14, fontVariant: ['tabular-nums'] },
  lineBigK: { color: COLORS.ink, fontFamily: FONTS.medium },
  lineBig: { fontFamily: FONTS.display, fontSize: 20 },
});
