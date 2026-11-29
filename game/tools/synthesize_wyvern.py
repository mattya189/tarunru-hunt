"""Generate original mono Manbunwaldo cues for the battle SFX bus."""
import math
import random
import struct
import wave
from pathlib import Path

RATE = 24000
DEST = Path(__file__).resolve().parents[1] / 'public' / 'audio' / 'sfx'
DURATIONS = {'roar': 1.14, 'freeze': .73, 'spiral': 1.50, 'spread': 1.87, 'blast': .76, 'tail': .34}


def sin(phase):
    return math.sin(math.tau * phase)


def signal(name, t, length, brown, white):
    if name == 'roar':
        pitch = 74 * t - 16 * t * t + .052 * sin(19 * t)
        return (.47 * sin(pitch) + .19 * sin(pitch * 2.04) + .12 * sin(pitch * 4.1) + .42 * brown) * (
            .66 + .32 * sin(5.8 * t + .1))
    if name == 'freeze':
        return (sum((.115 + i * .018) * sin(t * (373 + i * 311) - 58 * t * t) for i in range(5))
                + .23 * white * math.exp(-4 * t)) * math.exp(-2.1 * t)
    if name == 'spiral':
        phase = 49 * t + 17 * t * t
        return (.49 * sin(phase) + .18 * sin(phase * 2.17) + .21 * brown + .07 * white) * (
            .68 + .29 * sin(3 * t + 7 * t * t))
    if name == 'spread':
        beat = int(t * 3.84)
        pulse = math.exp(-8 * (t * 3.84 - beat))
        return .4 * sin(t * 66 + 15 * t * t) * (.35 + pulse) + .23 * sin(t * (245 + 31 * beat)) * pulse + .22 * brown
    if name == 'blast':
        return (.66 * sin(75 * t - 31 * t * t) + .34 * brown + .17 * white * math.exp(-13 * t)) * math.exp(-3.5 * t)
    return (.32 * brown + .27 * white + .25 * sin(420 * t - 450 * t * t)) * math.sin(math.pi * t / length) ** 1.7


def generate(name, length):
    rng = random.Random(8906)
    frames = []
    brown = 0.0
    for i in range(round(length * RATE)):
        t = i / RATE
        white = rng.uniform(-1, 1)
        brown = .94 * brown + .06 * white
        edge = min(1, t / .023, (length - t) / .115)
        level = math.tanh(signal(name, t, length, brown, white) * 1.28) * edge * .76
        frames.append(round(level * 32767))
    with wave.open(str(DEST / f'wyvern-{name}.wav'), 'wb') as audio:
        audio.setparams((1, 2, RATE, 0, 'NONE', 'not compressed'))
        audio.writeframes(struct.pack(f'<{len(frames)}h', *frames))


if __name__ == '__main__':
    for cue, duration in DURATIONS.items():
        generate(cue, duration)
