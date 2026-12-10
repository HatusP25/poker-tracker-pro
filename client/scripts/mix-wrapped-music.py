"""
Mixes Poker Wrapped's soundtrack from the funk loops that ship with GarageBand.

    python3 client/scripts/mix-wrapped-music.py

macOS only: needs GarageBand's sound library, ffmpeg and numpy. GarageBand's
licence lets you distribute soundtracks made from its loops but never the loops
themselves, and this repository is public. So: finished mixes are committed,
loops and single-instrument stems are not.

Every section is eight bars of E minor at 116 bpm, so the player can run them all
at once and simply turn one up and another down. Each file carries an extra bar
on both ends (the loop's own last and first), because MP3 pads the start of a
file: with room either side, the player can loop the middle without a gap.
"""
import os, subprocess, tempfile, wave
import numpy as np

SR, BPM, BARS = 44100, 116, 8
BAR = 240 / BPM
LIBRARY = "/Library/Audio/Apple Loops"
OUT = os.path.join(os.path.dirname(__file__), "..", "src", "assets", "wrapped")
N = round(BAR * BARS * SR)
tmp = tempfile.mkdtemp()


def loop(name):
    """One loop as stereo float, repeated to fill the section."""
    for root, _, files in os.walk(LIBRARY):
        if name + ".caf" in files:
            wav = os.path.join(tmp, name.replace(" ", "_") + ".wav")
            subprocess.run(["afconvert", "-f", "WAVE", "-d", f"LEI16@{SR}", "-c", "2",
                            os.path.join(root, name + ".caf"), wav], check=True)
            w = wave.open(wav)
            a = np.frombuffer(w.readframes(w.getnframes()), np.int16).reshape(-1, 2) / 32768
            return a[:round(round(len(a) / SR / BAR) * BAR * SR)]
    raise SystemExit(f"Missing GarageBand loop: {name}")


def fill(*names):
    """Play these one after another, round and round, for eight bars."""
    out = np.zeros((N, 2))
    parts, at, i = [loop(n) for n in names], 0.0, 0
    while round(at * SR) < N:
        p = parts[i % len(parts)]
        s = round(at * SR)
        e = min(N, s + len(p))
        out[s:e] += p[:e - s]
        at += round(len(p) / SR / BAR) * BAR
        i += 1
    return out


def db(x):
    return 10 ** (x / 20)


def pan(a, p):
    mono = a.mean(1)
    return np.stack([mono * np.cos((p + 1) * np.pi / 4), mono * np.sin((p + 1) * np.pi / 4)], 1) * 1.41


def lowpass(a, hz):
    """Circular, so it cannot click at the loop point."""
    f = np.fft.rfftfreq(len(a), 1 / SR)
    return np.fft.irfft(np.fft.rfft(a, axis=0) * (1 / np.sqrt(1 + (f / hz) ** 8))[:, None], n=len(a), axis=0)


def highpass(a, hz):
    return a - lowpass(a, hz)


def glue(a):
    """Soft limiting: pulls the peaks in so the band sounds like one thing."""
    return np.tanh(a * 1.15) / np.tanh(1.15)


bass = highpass(fill("Hot Pursuit Bass 01", "Hot Pursuit Bass 04"), 38)
beat = fill("Down With It Beat 01", "Down With It Beat 02")
hats = fill("Boogie Right Hi-Hat Topper")
perc = fill("Mysterious Funk Percussion")
wah = highpass(fill("Hot Pursuit Guitar 01"), 140)
lick = highpass(fill("Hot Pursuit Guitar 04", "Hot Pursuit Guitar 02"), 140)
brass = highpass(fill("Boogie Right Brass 01", "Down With It Brass"), 120)
pad = fill("Mysterious Funk Synth Swell 01", "Mysterious Funk Synth Swell 02")

SECTIONS = {
    # Tiptoe: the bass and a hi-hat. For the quiet parts and the percussion solo.
    "sneak": bass * db(-5) + pan(hats, 0.25) * db(-6) + pan(perc, -0.35) * db(-9),
    # Nobody breathe.
    "tension": lowpass(bass, 260) * db(-9) + highpass(pan(hats, 0.1), 5000) * db(-8) + pad * db(-9),
    # The walk through the casino.
    "groove": bass * db(-5) + beat * db(-3) + pan(wah, -0.45) * db(-3) + pan(lick, 0.45) * db(-4) + pan(perc, -0.2) * db(-11),
    # They got away with it.
    "full": bass * db(-5) + beat * db(-2.5) + pan(wah, -0.5) * db(-4) + pan(lick, 0.5) * db(-5) + brass * db(-1.5) + pan(hats, 0.3) * db(-9),
}
LOUDNESS = {"sneak": -20, "tension": -23, "groove": -17, "full": -15.5}


def save(path, audio):
    with wave.open(path, "wb") as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((np.clip(audio, -1, 1) * 32767).astype(np.int16).tobytes())


def write(name, audio):
    wav = os.path.join(tmp, name + ".wav")
    save(wav, audio)
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", wav, "-c:a", "libmp3lame", "-b:a", "128k",
                    "-map_metadata", "-1", os.path.join(OUT, name + ".mp3")], check=True)


def loudness(audio):
    """Integrated LUFS, measured by ffmpeg on a copy quiet enough not to clip."""
    path = os.path.join(tmp, "measure.wav")
    quiet = 0.5 / max(1e-6, np.abs(audio).max())
    save(path, audio * quiet)
    log = subprocess.run(["ffmpeg", "-hide_banner", "-i", path, "-af", "ebur128", "-f", "null", "-"],
                         capture_output=True, text=True).stderr
    level = float(log[log.rindex("I:") + 2:].split()[0])
    return level - 20 * np.log10(quiet)


bar = round(BAR * SR)
for name, mix in SECTIONS.items():
    for _ in range(2):
        mix = glue(mix * db(LOUDNESS[name] - loudness(mix)))
    write(name, np.concatenate([mix[-bar:], mix, mix[:bar]]))

# The hit: the whole band lands on one, then rings away.
land = (bass * db(-3) + beat * db(-1) + wah * db(-2) + brass * db(1))[: round(0.42 * SR)]
start = next((i for i in range(0, len(brass), 64) if np.abs(brass[i:i + 64]).max() > 0.25), 0)
stab = brass[start:start + round(0.42 * SR)]
land = land * 0.8 + stab * 1.1
tail = np.zeros((round(3.2 * SR), 2))
tail[: len(land)] += land
for k in range(1, 70):  # A cheap hall: many quiet, darkening, scattered echoes.
    at = round((0.03 * k + 0.011 * ((k * 7919) % 5)) * SR)
    e = land[:, ::-1 if k % 2 else 1] * 0.30 * np.exp(-k / 17)
    n = min(len(e), len(tail) - at)
    if n > 0:
        tail[at:at + n] += e[:n]
fade = np.ones(len(tail)); m = round(0.9 * SR); fade[-m:] = np.linspace(1, 0, m) ** 2
tail = tail * fade[:, None]
write("hit", glue(tail * db(-13 - loudness(tail))))
