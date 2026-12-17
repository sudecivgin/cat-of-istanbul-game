"""Makes the game's sounds: short effects, a sea-and-gulls ambience and a gentle tune.

Everything is synthesised here (no recordings), then written as small AAC files
to assets/sounds with ffmpeg. Run: python3 tools/sounds.py
"""
import os
import subprocess
import tempfile
import wave

import numpy as np

SR = 44100
OUT = os.path.join(os.path.dirname(__file__), '..', 'assets', 'sounds')
rng = np.random.default_rng(7)


def t_of(sec):
    return np.arange(int(sec * SR)) / SR


def env(n, a=0.01, r=0.1, sustain=1.0):
    """Attack / release envelope over n samples."""
    e = np.full(n, sustain)
    na, nr = max(1, int(a * SR)), max(1, int(r * SR))
    e[:na] = np.linspace(0, sustain, na)
    e[-nr:] *= np.linspace(1, 0, nr) ** 2
    return e


def sweep(f0, f1, sec, shape=1.0):
    """Phase of a tone gliding from f0 to f1."""
    k = np.linspace(0, 1, int(sec * SR)) ** shape
    f = f0 + (f1 - f0) * k
    return 2 * np.pi * np.cumsum(f) / SR


def lowpass(x, cut):
    """One-pole low-pass, cheap and good enough for noise colouring."""
    a = np.exp(-2 * np.pi * cut / SR)
    y = np.empty_like(x)
    acc = 0.0
    for i, v in enumerate(x):
        acc = (1 - a) * v + a * acc
        y[i] = acc
    return y


def bandpass(x, f, q=6.0):
    """Two-pole resonator around f (Hz)."""
    w = 2 * np.pi * f / SR
    r = np.exp(-w / (2 * q))
    b1, b2 = 2 * r * np.cos(w), -r * r
    y = np.zeros_like(x)
    y1 = y2 = 0.0
    for i, v in enumerate(x):
        y0 = v * (1 - r) + b1 * y1 + b2 * y2
        y[i] = y0
        y2, y1 = y1, y0
    return y


def pluck(freq, sec, bright=0.5, decay=0.996):
    """Karplus-Strong string: an oud or saz like pluck."""
    n = int(sec * SR)
    p = max(2, int(SR / freq))
    buf = rng.uniform(-1, 1, p) * bright + rng.uniform(-1, 1, p) * (1 - bright) * 0.3
    out = np.empty(n)
    for i in range(n):
        j = i % p
        out[i] = buf[j]
        buf[j] = decay * 0.5 * (buf[j] + buf[(j + 1) % p])
    return out * env(n, 0.002, min(0.3, sec * 0.4))


def bell(freq, sec, vol=1.0):
    t = t_of(sec)
    x = (np.sin(2 * np.pi * freq * t) + 0.35 * np.sin(2 * np.pi * freq * 2.76 * t) * np.exp(-t * 9)
         + 0.2 * np.sin(2 * np.pi * freq * 5.4 * t) * np.exp(-t * 16))
    return x * np.exp(-t * 5.5) * env(len(t), 0.003, 0.05) * vol


def place(dst, src, at):
    i = int(at * SR)
    j = min(len(dst), i + len(src))
    dst[i:j] += src[: j - i]


def norm(x, peak=0.85):
    m = np.max(np.abs(x)) or 1
    return x / m * peak


# ---- effects

def meow():
    sec = 0.62
    n = int(sec * SR)
    k = np.linspace(0, 1, n)
    # pitch rises then falls: "mi-yav"
    f = 520 + 260 * np.sin(np.pi * np.clip(k * 1.15, 0, 1)) - 140 * k
    ph = 2 * np.pi * np.cumsum(f) / SR
    src = sum(np.sin(ph * h) / h ** 1.2 for h in range(1, 14))
    # the mouth opens (formants move up) then closes
    # the mouth opens (formants move up) then closes: two filter banks, cross-faded smoothly
    w = np.clip((k - 0.18) / 0.3, 0, 1)
    w = w * w * (3 - 2 * w)
    out = np.zeros(n)
    for f1, f2, g in ((900, 1500, 1.0), (1700, 2600, 0.6), (3000, 3600, 0.25)):
        out += (bandpass(src, f1 * 0.7, 5) * (1 - w) + bandpass(src, f2 * 0.85, 5) * w) * g
    out = out * env(n, 0.04, 0.22) * (0.6 + 0.4 * np.sin(np.pi * k))
    return norm(out, 0.8)


def fish():
    x = np.zeros(int(0.5 * SR))
    place(x, bell(1318, 0.45, 0.8), 0)
    place(x, bell(1976, 0.4, 0.7), 0.07)
    return norm(x, 0.6)


def jump():
    sec = 0.22
    ph = sweep(260, 620, sec, 0.6)
    x = np.sin(ph) * env(len(ph), 0.005, 0.12)
    nz = lowpass(rng.uniform(-1, 1, len(ph)), 2500) * env(len(ph), 0.002, 0.15) * 0.4
    return norm(x * 0.7 + nz, 0.45)


def hurt():
    # a short hiss and a yelp
    sec = 0.45
    n = int(sec * SR)
    hiss = bandpass(rng.uniform(-1, 1, n), 4200, 1.5) * env(n, 0.005, 0.3)
    ph = sweep(900, 420, 0.3, 0.7)
    yelp = sum(np.sin(ph * h) / h for h in range(1, 6)) * env(len(ph), 0.01, 0.15)
    x = hiss * 0.8
    place(x, yelp * 0.7, 0.04)
    return norm(x, 0.7)


def bark():
    x = np.zeros(int(0.7 * SR))
    for at, f in ((0.0, 260), (0.26, 240)):
        sec = 0.17
        ph = sweep(f * 1.3, f, sec, 0.4)
        src = sum(np.sin(ph * h) / h for h in range(1, 18))
        src += rng.uniform(-1, 1, len(ph)) * 0.5
        v = bandpass(src, 700, 3) + bandpass(src, 1500, 4) * 0.5
        place(x, v * env(len(ph), 0.004, 0.08), at)
    return norm(x, 0.75)


def horn():
    sec = 0.55
    t = t_of(sec)
    x = np.zeros_like(t)
    for f in (392, 494):
        x += np.sign(np.sin(2 * np.pi * f * t)) * 0.5 + np.sin(2 * np.pi * f * 2 * t) * 0.2
    x = lowpass(x, 2200) * env(len(t), 0.02, 0.08)
    return norm(x, 0.55)


def friend():
    x = np.zeros(int(0.9 * SR))
    for i, f in enumerate((659, 784, 988)):
        place(x, bell(f, 0.6, 0.8), i * 0.09)
    return norm(x, 0.55)


def landmark():
    x = np.zeros(int(1.6 * SR))
    for i, f in enumerate((523, 659, 784, 1047)):
        place(x, bell(f, 1.1, 0.8), i * 0.12)
        place(x, pluck(f / 2, 1.0, 0.6), i * 0.12)
    return norm(x, 0.6)


def card():
    x = np.zeros(int(1.2 * SR))
    for i, f in enumerate((1047, 1319, 1568, 2093, 2637)):
        place(x, bell(f, 0.6, 0.7 - i * 0.08), i * 0.06)
    return norm(x, 0.5)


def win():
    x = np.zeros(int(2.4 * SR))
    notes = ((0, 392), (0.14, 523), (0.28, 659), (0.42, 784), (0.7, 1047))
    for at, f in notes:
        place(x, pluck(f / 2, 1.6, 0.7) * 0.8, at)
        place(x, bell(f, 1.5, 0.6), at)
    return norm(x, 0.7)


def lose():
    x = np.zeros(int(1.6 * SR))
    for i, f in enumerate((392, 370, 330, 262)):
        place(x, pluck(f / 2, 0.9, 0.5), i * 0.22)
    return norm(x, 0.6)


def tap():
    sec = 0.06
    t = t_of(sec)
    x = np.sin(2 * np.pi * 1800 * t) * np.exp(-t * 90)
    return norm(x, 0.35)


# ---- loops

def loop_fade(x, sec=1.5):
    """Make x loop without a click: cross-fade its tail into its head."""
    n = int(sec * SR)
    head, tail = x[:n].copy(), x[-n:]
    k = np.linspace(0, 1, n)
    x = x[:-n].copy()
    x[:n] = head * k + tail * (1 - k)
    return x


def gull():
    sec = 0.32
    ph = sweep(1500, 2300, sec * 0.3)
    ph = np.concatenate([ph, ph[-1] + sweep(2300, 1300, sec * 0.7)])
    src = sum(np.sin(ph * h) / h ** 1.5 for h in range(1, 6))
    return bandpass(src, 2200, 2) * env(len(src), 0.02, 0.15)


def ambience():
    sec = 24.0
    n = int(sec * SR)
    t = t_of(sec)
    noise = rng.uniform(-1, 1, n)
    # waves: low rumble swelling every few seconds, with a brighter wash on top
    swell = 0.55 + 0.45 * np.sin(2 * np.pi * t / 6.0) ** 2
    sea = lowpass(lowpass(noise, 380), 600) * swell * 4.5
    wash = lowpass(lowpass(rng.uniform(-1, 1, n), 1200), 1500) * (np.clip(np.sin(2 * np.pi * t / 6.0 - 0.6), 0, 1) ** 3) * 0.6
    wind = lowpass(rng.uniform(-1, 1, n), 120) * (0.6 + 0.4 * np.sin(2 * np.pi * t / 11)) * 5
    x = sea + wash + wind
    for at in (2.3, 2.75, 9.6, 15.2, 15.6, 16.05, 21.0):
        g = gull() * rng.uniform(0.25, 0.45)
        place(x, g, at)
    return norm(loop_fade(x), 0.5)


# A slow tune in the hicaz makam (D, Eb, F#, G, A, Bb, C, D) on an oud-like string
# with a soft frame drum.
HICAZ = [293.7, 311.1, 370.0, 392.0, 440.0, 466.2, 523.3, 587.3]


def drum(low=True):
    sec = 0.35
    t = t_of(sec)
    f = 85 if low else 210
    body = np.sin(2 * np.pi * f * t * (1 + 0.6 * np.exp(-t * 30))) * np.exp(-t * (10 if low else 22))
    skin = bandpass(rng.uniform(-1, 1, len(t)), 1800 if low else 3200, 1.5) * np.exp(-t * 45) * 0.5
    return body + skin


def music():
    bpm = 84
    beat = 60 / bpm
    bars = 8
    sec = bars * 4 * beat
    x = np.zeros(int((sec + 2) * SR))
    # melody: scale degrees per half beat (None = rest)
    phrase = [
        [0, None, 1, 2, 3, None, 2, 1],
        [2, None, 3, 4, 3, 2, 1, None],
        [4, None, 5, 4, 3, 2, 3, None],
        [2, 1, 0, None, 0, None, None, None],
        [4, None, 4, 5, 6, None, 5, 4],
        [5, None, 4, 3, 2, 3, 4, None],
        [3, 2, 1, 2, 3, None, 2, 1],
        [1, 0, None, None, 0, None, None, None],
    ]
    for b, bar in enumerate(phrase):
        for i, d in enumerate(bar):
            if d is None:
                continue
            at = (b * 4 + i * 0.5) * beat
            f = HICAZ[d]
            place(x, pluck(f, 1.4, 0.55, 0.9975) * 0.55, at)
            if i % 4 == 0:
                place(x, pluck(f / 2, 1.8, 0.4, 0.998) * 0.3, at)  # a lower note under the tune
        # frame drum: düm - tek tek - düm tek
        for at, low in ((0, True), (1, False), (1.5, False), (2, True), (3, False)):
            place(x, drum(low) * (0.35 if low else 0.18), (b * 4 + at) * beat)
    # the tail of the last notes rings into the start of the loop
    n = int(sec * SR)
    head = x[:n].copy()
    head[: len(x) - n] += x[n:]
    return norm(head, 0.6)


def write(name, x, kbps=64):
    os.makedirs(OUT, exist_ok=True)
    pcm = (np.clip(x, -1, 1) * 32767).astype('<i2')
    with tempfile.NamedTemporaryFile(suffix='.wav', delete=False) as f:
        tmp = f.name
    with wave.open(tmp, 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())
    dst = os.path.join(OUT, name + '.m4a')
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', tmp, '-c:a', 'aac', '-b:a', f'{kbps}k', dst], check=True)
    os.remove(tmp)
    print(name, f'{len(x) / SR:.2f}s', os.path.getsize(dst) // 1024, 'KB')


if __name__ == '__main__':
    for name, fn in (('meow', meow), ('fish', fish), ('jump', jump), ('hurt', hurt), ('bark', bark),
                     ('horn', horn), ('friend', friend), ('landmark', landmark), ('card', card),
                     ('win', win), ('lose', lose), ('tap', tap)):
        write(name, fn())
    write('ambience', ambience(), 48)
    write('music', music(), 64)
