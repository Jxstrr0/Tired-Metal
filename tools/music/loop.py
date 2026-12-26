"""Makes a piece of music repeat without a seam, and small enough for a phone.

    python tools/music/loop.py /tmp/masters        reads map.mp3, hangar.mp3 and late.mp3, writes music/*.mp3

Needs numpy and ffmpeg. The masters aren't in the repo (3 MB each): Kelbo has them in the project's files.

It looks for two moments that sound the same, far apart, blends one into the other, and keeps what's between them. The file
has a little extra at both ends, because an MP3 never starts exactly on time: src/music.js repeats the part from LEAD on.
It prints how long that part is. Put the number in TRACKS (src/music.js).
"""
import subprocess
import sys
from pathlib import Path

import numpy as np

RATE = 32000  # what the game plays it at: half the memory of a CD, and a phone's speaker has nothing above 16 kHz
LEAD = 0.25  # seconds of extra at each end
LOUD = -18  # LUFS, the same for all three, so one volume in the game suits them all
HOP = RATE // 50
# How long a bar lasts, and how many to keep. All three go round every 4 bars, so anything else would trip.
TRACKS = {'map': (3.1576, 28), 'hangar': (3.692, 28), 'late': (3.0, 32)}
OUT = Path(__file__).resolve().parents[2] / 'music'


def read(path):
    raw = subprocess.run(
        ['ffmpeg', '-v', 'error', '-i', path, '-f', 'f32le', '-ac', '2', '-ar', str(RATE), '-'], capture_output=True, check=True
    ).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, 2)


def look(sound):
    """Which of the 12 notes ring, every 50th of a second, less what always rings."""
    size = 16384
    ear = np.pad(sound.mean(1), size // 2)
    frames = np.lib.stride_tricks.sliding_window_view(ear, size)[::HOP] * np.hanning(size)
    ring = np.abs(np.fft.rfft(frames, axis=1))
    pitch = np.fft.rfftfreq(size, 1 / RATE)
    heard = (pitch > 60) & (pitch < 1500)
    ring, pitch = ring[:, heard], pitch[heard]
    note = np.round(12 * np.log2(pitch / 440)).astype(int) % 12
    notes = np.stack([np.sqrt((ring[:, note == n] ** 2 / pitch[note == n]).sum(1)) for n in range(12)], 1)
    return notes - notes.mean(0)


def twins(sound, bar, bars):
    """Two moments that many bars apart, as samples, where the chords just before them are most alike."""
    per = RATE // HOP
    seen = look(sound)[: 113 * per]  # after this it fades away
    gap, wide = round(bars * bar * per), round(bar * per)
    a, b = seen[:-gap], seen[gap:]
    same, one, two = (np.cumsum(np.r_[0, (p * q).sum(1)]) for p, q in ((a, b), (a, a), (b, b)))
    alike = (same[wide:] - same[:-wide]) / np.sqrt((one[wide:] - one[:-wide]) * (two[wide:] - two[:-wide]))
    at = int(alike.argmax())
    alike, a, b = float(alike[at]), (at + wide) * HOP, (at + wide + gap) * HOP
    # Line up the beats more finely than a 50th of a second, over the seconds before.
    fine, span = RATE // 1000, min(a, 6 * RATE)

    def beats(at, slack):
        piece = sound[at - span - slack : at + slack].mean(1)
        n = len(piece) // fine
        power = np.sqrt((piece[: n * fine].reshape(n, fine) ** 2).mean(1))
        power = np.convolve(power, np.ones(10) / 10, 'valid')
        return np.maximum(np.diff(power), 0)

    one, two = beats(a, 0), beats(b, 15 * fine)
    match = np.correlate(two - two.mean(), one - one.mean(), 'valid')
    return alike, a, b + (int(match.argmax()) - 15) * fine


def loop(sound, bar, bars):
    alike, a, b = twins(sound, bar, bars)
    n = min(int(bar * RATE), a)  # a whole bar to go from one into the other
    up = np.linspace(0, 1, n)[:, None]
    # Where both sound the same, a straight fade keeps the level. Where they don't, a round one does.
    x, y = sound[b - n : b], sound[a - n : a]
    r = np.clip((x * y).sum() / np.sqrt((x * x).sum() * (y * y).sum()), 0, 1)
    level = np.sqrt(up**2 + (1 - up) ** 2 + 2 * r * up * (1 - up))
    round_ = np.concatenate([sound[a : b - n], (x * (1 - up) + y * up) / level])
    lead = int(LEAD * RATE)
    print(f'  alike {alike:.2f}, from {a / RATE:.2f} s to {b / RATE:.2f} s, waves match {r:.2f}')
    return np.concatenate([round_[-lead:], round_, round_[:lead]]), len(round_) / RATE


def write(sound, path):
    pipe = lambda *more: ['ffmpeg', '-v', 'info', '-nostats', '-y', '-f', 'f32le', '-ac', '2', '-ar', str(RATE), '-i', '-', *more]
    said = subprocess.run(pipe('-af', 'ebur128=framelog=quiet', '-f', 'null', '-'), input=sound.tobytes(), capture_output=True).stderr.decode()
    now = float(said.split('I:')[-1].split('LUFS')[0])
    sound = (sound * 10 ** ((LOUD - now) / 20)).astype(np.float32)
    print(f'  peak {20 * np.log10(np.abs(sound).max()):.1f} dB')
    subprocess.run(pipe('-map_metadata', '-1', '-c:a', 'libmp3lame', '-b:a', '80k', path), input=sound.tobytes(), capture_output=True, check=True)


OUT.mkdir(exist_ok=True)
for name in TRACKS:
    print(name)
    round_, seconds = loop(read(f'{sys.argv[1]}/{name}.mp3'), *TRACKS[name])
    write(round_.astype(np.float32), str(OUT / f'{name}.mp3'))
    print(f'  repeats every {seconds:.3f} s, {(OUT / f"{name}.mp3").stat().st_size / 1024:.0f} KB')
