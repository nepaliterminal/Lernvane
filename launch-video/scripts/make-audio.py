"""Synthesizes Cramly's launch-video music and sound effects from scratch (no samples, no licensing)."""
import os
import subprocess

import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfilt

SR = 44100
OUT = os.path.join(os.path.dirname(__file__), "..", "public", "audio")
rng = np.random.default_rng(7)


def t(sec):
    return np.arange(int(sec * SR)) / SR


def lp(x, hz, order=2):
    return sosfilt(butter(order, hz, "low", fs=SR, output="sos"), x)


def hp(x, hz, order=2):
    return sosfilt(butter(order, hz, "high", fs=SR, output="sos"), x)


def bp(x, lo, hi, order=2):
    return sosfilt(butter(order, [lo, hi], "band", fs=SR, output="sos"), x)


def note(n):
    return 440.0 * 2 ** ((n - 69) / 12)


def save(name, x, stereo=None):
    x = x if stereo is None else np.stack([x, stereo], axis=1)
    peak = np.max(np.abs(x)) or 1
    wavfile.write(os.path.join(OUT, name), SR, (x / peak * 0.89 * 32767).astype(np.int16))


# ---------- music: 120 BPM, Cmaj7 - Am7 - Fmaj7 - G6, 2 bars each ----------
BPM, LEN = 120, 615 / 30  # matches the 615-frame compositions
beat = 60 / BPM
N = int(LEN * SR)
L = np.zeros(N)
R = np.zeros(N)


def add(buf, x, start):
    i = int(start * SR)
    if i >= N:
        return
    x = x[: N - i]
    buf[i : i + len(x)] += x


chords = [[48, 55, 59, 64, 67], [45, 52, 55, 60, 64], [41, 48, 52, 57, 64], [43, 50, 55, 59, 64]]
bass = [36, 33, 29, 31]
bar = 4 * beat

for c in range(int(LEN / (2 * bar)) + 1):
    ch = chords[c % 4]
    start = c * 2 * bar
    dur = 2 * bar + 0.3
    tt = t(dur)
    env = np.minimum(1, tt / 0.6) * np.minimum(1, (dur - tt) / 0.4)
    pad = sum(np.sign(np.sin(2 * np.pi * note(n) * tt * d)) * 0.5 + np.sin(2 * np.pi * note(n) * tt * d)
              for n in ch[1:] for d in (0.997, 1.003))
    pad = lp(pad, 1400) * env * 0.05
    add(L, pad, start)
    add(R, np.roll(pad, 300), start)
    # bass: root on each beat, plucky
    for b in range(8):
        bt = t(beat * 0.9)
        f = note(bass[c % 4])
        bs = (np.sin(2 * np.pi * f * bt) + 0.3 * np.sin(4 * np.pi * f * bt)) * np.exp(-bt * 5) * 0.32
        if start + b * beat > 1.5:
            add(L, bs, start + b * beat)
            add(R, bs, start + b * beat)
    # arpeggio pluck on 8ths
    arp = [ch[1], ch[2], ch[3], ch[4], ch[3] + 12, ch[4], ch[3], ch[2]]
    for k in range(16):
        pt = t(0.45)
        f = note(arp[k % 8] + 12)
        pl = (np.sin(2 * np.pi * f * pt) + 0.25 * np.sin(6 * np.pi * f * pt)) * np.exp(-pt * 9) * 0.09
        pan = 0.5 + 0.35 * np.sin(k)
        add(L, pl * (1 - pan) * 2, start + k * beat / 2)
        add(R, pl * pan * 2, start + k * beat / 2)

# drums from 1.5s: kick on beats, hat on offbeats, clap on 2 & 4 after 6s
kt = t(0.35)
kick = np.sin(2 * np.pi * (45 + 90 * np.exp(-kt * 30)) * kt) * np.exp(-kt * 9) * 0.75
ht = t(0.06)
hat = hp(rng.standard_normal(len(ht)), 7000) * np.exp(-ht * 70) * 0.08
ct = t(0.2)
clap = bp(rng.standard_normal(len(ct)), 900, 2500) * np.exp(-ct * 22) * 0.22
duck = np.ones(N)
b = 0
while b * beat < LEN - 1.2:
    s = b * beat
    if s >= 1.5:
        add(L, kick, s); add(R, kick, s)
        i = int(s * SR)
        d = 1 - 0.45 * np.exp(-t(beat) * 10)
        duck[i : i + len(d)] = d[: N - i]
        add(L, hat, s + beat / 2); add(R, hat * 0.8, s + beat / 2)
        if s >= 6 and b % 2 == 1:
            add(L, clap, s); add(R, clap, s)
    b += 1

# final ring: Cmaj9 bell chord at the end
endt = t(2.2)
ring = sum(np.sin(2 * np.pi * note(n) * endt) * np.exp(-endt * 2) for n in (60, 64, 67, 71, 74)) * 0.08
add(L, ring, LEN - 2.4); add(R, ring, LEN - 2.4)

L *= duck; R *= duck
fade = np.minimum(1, np.arange(N) / (0.8 * SR)) * np.clip((N - np.arange(N)) / (1.5 * SR), 0, 1)
L *= fade; R *= fade
save("music.wav", L, R)

# ---------- sound effects ----------
wt = t(0.6)
sweep = np.exp(-((wt - 0.28) ** 2) / 0.012)
noise = rng.standard_normal(len(wt))
whoosh = np.zeros(len(wt))
for k in range(12):
    seg = slice(k * len(wt) // 12, (k + 1) * len(wt) // 12)
    lo = 300 + 2500 * (k / 11)
    whoosh[seg] = bp(noise, lo, lo * 2.2)[seg]
save("whoosh.wav", lp(whoosh, 6000) * sweep)

ft = t(0.18)
flick = hp(rng.standard_normal(len(ft)), 2500) * (np.exp(-ft * 60) + 0.6 * np.exp(-np.maximum(0, ft - 0.07) * 50) * (ft > 0.07))
save("flip.wav", flick)

tt_ = t(0.05)
save("tick.wav", (np.sin(2 * np.pi * 2200 * tt_) + 0.5 * hp(rng.standard_normal(len(tt_)), 4000)) * np.exp(-tt_ * 120))

ct2 = t(0.5)
sq = lambda f, x: np.sign(np.sin(2 * np.pi * f * x)) * 0.3 + np.sin(2 * np.pi * f * x)
coin = np.where(ct2 < 0.07, sq(988, ct2), sq(1319, ct2)) * np.exp(-np.maximum(0, ct2 - 0.07) * 7)
save("coin.wav", lp(coin, 6000))

pt2 = t(0.15)
pop = np.sin(2 * np.pi * np.cumsum(180 + 520 * np.exp(-pt2 * 40)) / SR) * np.exp(-pt2 * 30)
save("pop.wav", pop)

kt2 = t(0.06)
save("click.wav", (np.sin(2 * np.pi * 1400 * kt2) * 0.6 + bp(rng.standard_normal(len(kt2)), 2000, 6000)) * np.exp(-kt2 * 90))

bt2 = t(2.0)
chime = sum(np.sin(2 * np.pi * note(n) * bt2 * p) * np.exp(-bt2 * (2 + p)) / p
            for n in (84, 88, 91) for p in (1, 2.76, 5.4))
save("chime.wav", chime)

subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", os.path.join(OUT, "music.wav"), "-b:a", "192k",
                os.path.join(OUT, "music.mp3")], check=True)
os.remove(os.path.join(OUT, "music.wav"))
