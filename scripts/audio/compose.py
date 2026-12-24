"""Original music and sounds for County Battle, written note by note and played by the small instruments below.
Usage: python3 scripts/audio/compose.py   (needs numpy, scipy and ffmpeg)   ->  public/audio/*.mp3
Each loop has a ringing tail after its last bar. The site starts the next pass at the exact loop length, so it never clicks."""
import subprocess, json, sys
from pathlib import Path
import numpy as np
from scipy.signal import oaconvolve, butter, sosfilt, lfilter
SR = 44100; OUT = Path(__file__).resolve().parents[2] / 'public' / 'audio'; rng = np.random.default_rng(47)
hz = lambda m: 440 * 2 ** ((m - 69) / 12)
T = lambda d: np.arange(int(d * SR)) / SR
def filt(x, f, kind='low', o=2): return sosfilt(butter(o, f, kind, fs=SR, output='sos'), x)
def ends(x, a=.002, r=.01): n, m = int(a*SR), int(r*SR); x = x.copy(); x[:n] *= np.linspace(0, 1, n); x[-m:] *= np.linspace(1, 0, m); return x

# ---------- instruments: (midi note, seconds held, loudness 0-1) ----------
def kalimba(m, d, v):
    f, t = hz(m), T(max(1.6, d+.9)); s = np.sin(2*np.pi*f*t) * np.exp(-t*(2.0+f/600)) + .32*np.sin(2*np.pi*2*f*t+.3)*np.exp(-t*4.5) + .16*v*np.sin(2*np.pi*5.42*f*t)*np.exp(-t*16)
    s[:900] += filt(rng.normal(0, .12, 900), 2600) * np.linspace(1, 0, 900); return ends(s*v)
def marimba(m, d, v):
    f, t = hz(m), T(max(.9, d*.6+.6)); return ends((np.sin(2*np.pi*f*t)*np.exp(-t*(4+f/250)) + .35*v*np.sin(2*np.pi*3.98*f*t)*np.exp(-t*17) + .10*v*np.sin(2*np.pi*9.7*f*t)*np.exp(-t*40))*v)
def keys(m, d, v):
    f, t = hz(m), T(d+1.2); env = np.exp(-t*1.15)*np.where(t > d, np.exp(-(t-d)*5), 1); tr = 1+.07*np.sin(2*np.pi*4.3*t)
    return ends((np.sin(2*np.pi*f*t + (1.1*v)*np.exp(-t*3.2)*np.sin(2*np.pi*f*t)) + .10*np.sin(2*np.pi*f*7*t)*np.exp(-t*14))*env*tr*v, .006)
def pluck(m, d, v):
    f, t = hz(m), T(max(1.5, d+1)); per = SR/f; N = int(per); fr = per-N; ex = np.zeros(len(t)); ex[:N] = filt(rng.uniform(-1, 1, N), 2200+3500*v); g = .9965 if m < 60 else .992
    a = np.zeros(N+2); a[0] = 1; a[N] = -g*(1-fr); a[N+1] = -g*fr; s = lfilter([1], a, ex); return ends(s/(np.abs(s).max()+1e-9)*v*np.exp(-t*1.1))
def flute(m, d, v):
    f, t = hz(m), T(d+.35); vib = np.clip((t-.25)*2, 0, 1)*.0045*np.sin(2*np.pi*5*t); ph = 2*np.pi*np.cumsum(f*(1+vib))/SR
    env = np.clip(t/.09, 0, 1)*np.where(t > d, np.exp(-(t-d)*12), 1); br = filt(rng.normal(0, 1, len(t)), [f*.9, min(f*3.2, 9000)], 'band')*.05
    return ends((np.sin(ph)+.22*np.sin(2*ph)+.06*np.sin(3*ph)+br)*env*v, .01, .03)
def pad(m, d, v):
    f, t = hz(m), T(d+1.8); s = sum(np.sin(2*np.pi*f*h*c*t+rng.uniform(0, 6.28))/h**1.9 for h in range(1, 7) for c in (.9972, 1, 1.0031)); env = np.clip(t/1.1, 0, 1)**1.5*np.where(t > d, np.exp(-(t-d)*2.2), 1)
    return ends(s/3*env*v*(1+.08*np.sin(2*np.pi*.21*t+m)), .01, .1)
def bass(m, d, v): f, t = hz(m), T(d+.12); return ends((np.sin(2*np.pi*f*t)+.28*np.sin(4*np.pi*f*t)*np.exp(-t*4)+.08*np.sin(6*np.pi*f*t)*np.exp(-t*8))*np.exp(-t*.9)*np.where(t > d, np.exp(-(t-d)*30), 1)*v, .02, .05)
def bell(m, d, v): f, t = hz(m), T(2.6); return ends((np.sin(2*np.pi*f*t)*np.exp(-t*2)+.5*np.sin(2*np.pi*2.756*f*t)*np.exp(-t*4)+.2*np.sin(2*np.pi*5.404*f*t)*np.exp(-t*9))*v*.7)
def kick(m, d, v): t = T(.34); return ends(np.sin(2*np.pi*(48*t+ 5.5*(1-np.exp(-t*26))))*np.exp(-t*11)*v)
def drum(m, d, v): f, t = hz(m), T(.5); return ends((np.sin(2*np.pi*(f*t+ f*.012*(1-np.exp(-t*35))))*np.exp(-t*11)+.25*np.sin(2*np.pi*f*1.59*t)*np.exp(-t*20))*v + np.pad(filt(rng.normal(0, .5, 500), 1800)*np.linspace(1, 0, 500), (0, len(t)-500))*v*.5)
def shaker(m, d, v): t = T(.11); return ends(filt(rng.normal(0, 1, len(t)), [5200, 11000], 'band')*np.clip(t/.022, 0, 1)*np.exp(-t*38)*v, .003)
def rim(m, d, v): t = T(.12); return ends((np.sin(2*np.pi*1720*t)+.6*np.sin(2*np.pi*2480*t))*np.exp(-t*60)*v*.6)
def clap(m, d, v): t = T(.2); e = sum(np.exp(-np.clip(t-o, 0, None)*(60 if o < .02 else 24))*(t >= o) for o in (0, .011, .023)); return ends(filt(rng.normal(0, 1, len(t)), [900, 3800], 'band')*e*v*.5)

class Song:
    def __init__(s, bpm, bars, beats=4, tail=3.2): s.b = 60/bpm; s.bar = s.b*beats; s.len = s.bar*bars; s.N = int((s.len+tail)*SR); s.dry = np.zeros((s.N, 2)); s.wet = np.zeros((s.N, 2))
    def put(s, inst, beat, m, d=1, v=.5, pan=0, wet=.25, human=.006):
        x = inst(m, d*s.b, v*(1+rng.uniform(-.08, .08))); i = max(0, int((beat*s.b+rng.uniform(-human, human))*SR)); x = x[:max(0, s.N-i)]; a = (pan+1)*np.pi/4
        st = np.stack([x*np.cos(a), x*np.sin(a)], 1)*1.2; s.dry[i:i+len(x)] += st; s.wet[i:i+len(x)] += st*wet
    def line(s, inst, start, notes, **k):
        "notes: 'C5:1 E5:.5 r:.5' in beats"
        at = start
        for w in notes.split():
            n, d = w.split(':'); d = float(d)
            if n != 'r': s.put(inst, at, note(n), d, **k)
            at += d
        return at
    def master(s, room=1.9, lufs=-20):
        n = int(room*1.6*SR); t = np.arange(n)/SR; ir = np.stack([filt(rng.normal(0, 1, n), 5200)*np.exp(-t*3.6/room)*np.clip(t/.012, 0, 1) for _ in (0, 1)], 1); ir /= np.sqrt((ir**2).sum(0))
        w = np.stack([oaconvolve(filt(s.wet[:, c], 180, 'high'), ir[:, c])[:s.N] for c in (0, 1)], 1); x = s.dry + w*.9; x = np.stack([filt(filt(x[:, c], 32, 'high'), 14500) for c in (0, 1)], 1)
        f = min(int(.5*SR), len(x)//4); x[-f:] *= np.linspace(1, 0, f)[:, None]; return x
NAMES = dict(C=0, D=2, E=4, F=5, G=7, A=9, B=11)
def note(n): return 12*(int(n[-1])+1) + NAMES[n[0]] + n.count('#') - n[1:].count('b')
def ch(s): return [note(x) for x in s.split()]

def savanna():
    "Home. Slow and warm: kalimba over soft chords. D major."
    s = Song(84, 24); prog = ['D3 A3 C#4 F#4', 'B2 A3 D4 F#4', 'G2 G3 B3 F#4', 'A2 G3 B3 E4'] ; tops = ['A4', 'B4', 'D4', 'D4']
    A = ['F#5:1 A5:.5 B5:1 A5:.5 F#5:1', 'D5:1 E5:.5 F#5:1.5 r:1', 'B4:.5 D5:.5 E5:1 F#5:.5 E5:.5 D5:1', 'E5:1.5 A4:.5 r:2']
    A2 = [lift(HOOK[0], -5), 'A5:1 F#5:.5 E5:1.5 r:1', 'D5:.5 E5:.5 F#5:1 A5:.5 F#5:.5 E5:1', 'D5:2 r:2']
    B = ['r:.5 A5:.5 F#5:.5 A5:.5 D6:1 C#6:1', 'B5:1.5 A5:.5 F#5:1 r:1', 'r:.5 G5:.5 F#5:.5 E5:.5 D5:1 B4:1', 'E5:1 F#5:.5 E5:.5 A4:1 r:1']
    for b in range(24):
        c = ch(prog[b % 4]); at = b*4; sec = b//4
        for m in c[1:]: s.put(pad, at, m, 3.9, .10, pan=(m % 5-2)*.18, wet=.5)
        s.put(bass, at, c[0]-(12 if c[0] > 47 else 0)+12*(c[0] < 40), 1.6, .42, wet=.02); s.put(bass, at+2.5, c[0]-(12 if c[0] > 47 else 0)+12*(c[0] < 40)+7, .9, .24, wet=.02)
        for o, k in ((0, 0), (1.5, 1), (2, 2), (3.5, 1)): s.put(keys, at+o, c[1:][k], 1.2, .17, pan=-.25, wet=.3); s.put(keys, at+o, note(tops[b % 4]), 1.2, .10, pan=-.15, wet=.3)
        mel = {1: A, 2: A2, 3: B, 4: A2, 5: A}.get(sec)
        if mel: s.line(kalimba, at, mel[b % 4], v=.46, pan=.18, wet=.45)
        if sec in (3, 4): s.line(flute, at, {0: 'A4:3 r:1', 1: 'F#4:3 r:1', 2: 'B4:3 r:1', 3: 'A4:2 G4:1.5 r:.5'}[b % 4], v=.10, pan=-.35, wet=.6)
        if sec >= 1:
            for q in range(8): s.put(shaker, at+q*.5, 0, .1, .075 if q % 2 else .04, pan=.4, wet=.1)
        if 2 <= sec <= 4: s.put(kick, at, 0, 1, .36, wet=.03); s.put(kick, at+2.5, 0, 1, .22, wet=.03); s.put(drum, at+1, 55, 1, .15, pan=-.4); s.put(drum, at+3, 55, 1, .15, pan=-.4); s.put(drum, at+3.5, 60, 1, .10, pan=-.3)
    return s
def lake():
    "Waiting for a rival. 6/8 and floating. F major."
    s = Song(66, 20, 3); prog = ['F2 C4 E4 A4', 'D2 C4 F4 A4', 'Bb2 Bb3 D4 A4', 'C3 Bb3 E4 G4']
    arps = ['F4:.5 A4:.5 C5:.5 E5:.5 C5:.5 A4:.5', 'D4:.5 A4:.5 C5:.5 F5:.5 C5:.5 A4:.5', 'D4:.5 F4:.5 A4:.5 D5:.5 A4:.5 F4:.5', 'E4:.5 G4:.5 Bb4:.5 D5:.5 Bb4:.5 G4:.5']
    fl = ['C5:1.5 A4:1.5', 'F5:1.5 E5:.5 C5:1', 'D5:2 A4:1', 'G4:2 r:1']; fl2 = ['C5:.5 C5:.25 A5:.75 G5:1.5', 'F5:2 C5:1', 'D5:1 F5:1 A5:1', 'G5:2 r:1']
    for b in range(20):
        c = ch(prog[b % 4]); at = b*3; sec = b//4
        for m in c[1:]: s.put(pad, at, m, 2.9, .11, pan=(m % 5-2)*.2, wet=.6)
        s.put(bass, at, c[0]+(12 if c[0] < 40 else 0), 2.2, .36, wet=.02); s.line(kalimba, at, arps[b % 4], v=.27, pan=-.2, wet=.5)
        if sec in (1, 2): s.line(flute, at, fl[b % 4], v=.15, pan=.2, wet=.65)
        if sec == 3: s.line(flute, at, fl2[b % 4], v=.14, pan=.2, wet=.65)
        if sec >= 2: s.put(drum, at, 48, 1, .16, wet=.3); s.put(drum, at+1.5, 55, 1, .11, pan=.3, wet=.3); [s.put(shaker, at+q*.5, 0, .1, .045, pan=.45) for q in range(6)]
        if sec == 4: s.line(bell, at, ['A5:3', 'C6:3', 'F5:3', 'G5:3'][b % 4], v=.09, pan=.35, wet=.7)
    return s
def battle():
    "During questions. A light pulse that helps you think. A minor pentatonic."
    s = Song(100, 24); roots = ['A2', 'A2', 'F2', 'G2']; prog = ['A3 C4 E4', 'A3 C4 G4', 'A3 C4 F4', 'G3 B3 D4']
    ost = ['A4:.5 E5:.5 C5:.5 E5:.5 D5:.5 E5:.5 C5:.5 G4:.5', 'A4:.5 E5:.5 C5:.5 E5:.5 G5:.5 E5:.5 D5:.5 C5:.5', 'A4:.5 F5:.5 C5:.5 F5:.5 E5:.5 C5:.5 A4:.5 C5:.5', 'B4:.5 D5:.5 G4:.5 D5:.5 B4:.5 D5:.5 E5:.5 D5:.5']
    kal = ['D5:.5 D5:.25 B5:.75 A5:1 r:1.5', 'r:1 G5:1 E5:1 D5:1', 'C5:1.5 E5:.5 A5:1 r:1', 'G5:1 E5:.5 D5:1.5 r:1']
    for b in range(24):
        at = b*4; sec = b//4; r = note(roots[b % 4])
        for m in ch(prog[b % 4]): s.put(pad, at, m, 3.9, .085, pan=(m % 5-2)*.2, wet=.45)
        for o, k, v in ((0, 0, .40), (.75, 0, .2), (1.5, 12, .2), (2.5, 0, .32), (3.5, 7, .2)): s.put(bass, at+o, r+k, .45, v, wet=.02)
        if sec != 3: s.line(marimba, at, ost[b % 4], v=.24, pan=-.22, wet=.28)
        if sec in (1, 3, 4): s.line(kalimba, at, kal[b % 4], v=.30, pan=.28, wet=.45)
        if sec == 5: s.line(pluck, at, ost[b % 4].replace('5:', '4:') if b % 2 else 'A4:1 C5:1 E5:1 D5:1', v=.13, pan=.3, wet=.35)
        s.put(kick, at, 0, 1, .36, wet=.02); s.put(kick, at+2.5, 0, 1, .26, wet=.02)
        for q in range(8): s.put(shaker, at+q*.5, 0, .1, .085 if q % 2 else .045, pan=.4, wet=.08)
        if sec >= 1:
            for o, m, v in ((1, 57, .2), (1.75, 60, .11), (2, 52, .14), (3, 57, .2), (3.5, 60, .12)): s.put(drum, at+o, m, 1, v, pan=-.4, wet=.15)
    return s
def sunset():
    "Results and profile. Bright plucked strings with a Kenyan guitar-band lilt. G major."
    s = Song(104, 24); prog = ['G2 B3 D4 G4', 'C3 C4 E4 G4', 'G2 B3 D4 G4', 'D3 A3 D4 F#4']
    g1 = ['G4:.5 B4:.5 D5:.5 B4:.5 G5:.5 D5:.5 B4:.5 D5:.5', 'G4:.5 C5:.5 E5:.5 C5:.5 G5:.5 E5:.5 C5:.5 E5:.5', 'G4:.5 B4:.5 D5:.5 G5:.5 F#5:.5 D5:.5 B4:.5 A4:.5', 'F#4:.5 A4:.5 D5:.5 A4:.5 F#5:.5 E5:.5 D5:.5 A4:.5']
    tune = [HOOK[0], 'E5:.5 G5:1 A5:.5 G5:2', HOOK[0], 'A5:.5 G5:.5 E5:.5 D5:1 r:1.5']; tune2 = ['D6:1 B5:1 G5:1 B5:1', 'C6:1 A5:.5 G5:.5 E5:2', 'D5:.5 G5:.5 A5:.5 B5:1.5 A5:1', 'G5:.5 A5:.5 F#5:1 D5:1 r:1']
    for b in range(24):
        c = ch(prog[b % 4]); at = b*4; sec = b//4
        for m in c[1:]: s.put(pad, at, m, 3.9, .06, pan=(m % 5-2)*.2, wet=.4)
        for o, k, v in ((0, 0, .4), (1.5, 7, .24), (2, 12, .24), (3, 7, .24)): s.put(bass, at+o, c[0]+k, .6, v, wet=.02)
        s.line(pluck, at, g1[b % 4], v=.17, pan=-.35, wet=.25)
        if sec in (1, 2, 4): s.line(marimba, at, (tune2 if sec == 2 else tune)[b % 4], v=.34, pan=.2, wet=.35)
        if sec in (3, 5): s.line(kalimba, at, tune[b % 4], v=.32, pan=.2, wet=.45); s.line(pluck, at+.25, g1[(b) % 4], v=.07, pan=.45, wet=.3)
        if sec >= 1:
            s.put(kick, at, 0, 1, .34, wet=.02); s.put(kick, at+2, 0, 1, .28, wet=.02)
            for q in range(8): s.put(shaker, at+q*.5, 0, .1, .085 if q % 2 else .045, pan=.4, wet=.08)
            for o, m, v in ((1, 57, .17), (1.5, 60, .11), (3, 57, .17), (3.75, 60, .10)): s.put(drum, at+o, m, 1, v, pan=-.35, wet=.15)
    return s

# ---------- amapiano: log drum, bowed orutu-style fiddle, shakers ----------
def subline(notes, kicks, b, N):
    """The bass: one smooth low voice playing the whole song. Notes are (beat, beats held, midi, loudness).
    It has no knock at the front, holds its note, and steps back for 0.15 s whenever the kick drum lands, so the two take turns."""
    out = np.zeros(N); last = None; end = -9
    for at, d, m, v in notes:
        n = int((d*b+.09)*SR); i = int(at*b*SR); t = np.arange(n)/SR; f = hz(m)*np.ones(n)
        if last is not None and last != m and at-end < .3: f = hz(m+np.clip(last-m, -5, 5)*np.exp(-t*60))    # a small slide between neighbours
        ph = 2*np.pi*np.cumsum(f)/SR; x = np.sin(ph)+.30*np.sin(2*ph)*(.55+.45*np.exp(-t*5))+.15*np.sin(3*ph)*(.5+.5*np.exp(-t*6))+.07*np.sin(4*ph)*np.exp(-t*4)
        e = (.5-.5*np.cos(np.pi*np.clip(t/.022, 0, 1)))*np.exp(-t*.55)*(.5+.5*np.cos(np.pi*np.clip((t-d*b)/.085, 0, 1)))
        x = (x*e*v)[:max(0, N-i)]; out[i:i+len(x)] += x; last, end = m, at+d
    duck = np.ones(N)
    for k in kicks:
        i = int(k*b*SR); n = int(.21*SR); t = np.arange(n)/SR; g = .10+.90*np.clip((t-.07)/.13, 0, 1)**1.4; j = max(0, i-int(.006*SR)); duck[j:i] = np.minimum(duck[j:i], np.linspace(1, .1, i-j)) if i > j else duck[j:i]; g = g[:max(0, N-i)]; duck[i:i+len(g)] = np.minimum(duck[i:i+len(g)], g)
    return out*duck
def deepkick(m, d, v): t = T(.34); return ends(np.tanh(1.5*np.sin(2*np.pi*(47*t+3.6*(1-np.exp(-t*30))))*np.exp(-t*10))*v*.8, .003, .06)
def hat(m, d, v): t = T(.05 if d < .5 else .22); return ends(filt(rng.normal(0, 1, len(t)), 7600, 'high')*np.exp(-t*(90 if d < .5 else 18))*v*.6)
def bowed(phrase, b, v):
    "One bowed string playing a whole phrase, sliding between notes the way a fiddle does."
    notes = [(None if w[0] == 'r' else note(w.split(':')[0]), float(w.split(':')[1])*b) for w in phrase.split()]; N = int((sum(d for _, d in notes)+.25)*SR); f = np.zeros(N); a = np.zeros(N); at = 0; last = None
    for m, d in notes:
        i, n = int(at*SR), int(d*SR); at += d
        if m is None: last = None; continue
        tt = np.arange(n)/SR; start = last if last else m-1.2; f[i:i+n] = hz(m + (start-m)*np.exp(-tt*46)); e = np.clip(tt/.018, 0, 1)*(.72+.28*np.exp(-tt*7)); k = min(n, int(.035*SR)); e[-k:] *= np.linspace(1, .35, k); a[i:i+n] = e; last = m
        f[i+n:] = hz(m)
    f[f == 0] = 300; a = filt(a, 60, 'low', 1); t = np.arange(N)/SR; f = f*(1+.0075*np.sin(2*np.pi*5.6*t)*np.clip(np.sin(2*np.pi*.9*t)+.6, 0, 1)); ph = np.cumsum(f)/SR
    x = sum(np.sin(2*np.pi*h*ph)/h**.85*(1 if h % 2 else .8) for h in range(1, 15)); x += filt(rng.normal(0, 1, N), [1400, 5200], 'band')*.55*(1+.6*np.sin(2*np.pi*ph))
    y = .30*x + 1.1*filt(x, [420, 760], 'band') + .9*filt(x, [1050, 1650], 'band') + .45*filt(x, [2500, 3500], 'band')
    return filt(filt(y*a, 240, 'high'), 6500)*v*.36
# The hook: "Coun-ty BAT-tle". Two low notes, a big jump up, one step down. Every tune and sound on the site comes back to it.
HOOK = ['D5:.5 D5:.25 B5:.75 A5:.5 G5:.5 A5:1 r:.5', 'D5:.5 D5:.25 B5:.75 A5:.5 G5:.5 E5:1 r:.5', 'D5:.5 D5:.25 C6:.75 B5:.5 A5:.5 B5:1 G5:.5', 'A5:.5 G5:.5 E5:.5 G5:2 r:.5']

def lift(phrase, k):
    "Moves a phrase up or down by k semitones."
    N = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']; f = lambda m: f'{N[m % 12]}{m//12-1}'
    return ' '.join(w if w[0] == 'r' else f(note(w.split(':')[0])+k)+':'+w.split(':')[1] for w in phrase.split())
def track(phrase, b):
    "Pitch and loudness curves for one legato line."
    ns = [(None if w[0] == 'r' else note(w.split(':')[0]), float(w.split(':')[1])*b) for w in phrase.split()]; N = int((sum(d for _, d in ns)+.4)*SR); f = np.full(N, 0.); a = np.zeros(N); at = 0; last = None
    for m, d in ns:
        i, n = int(at*SR), int(d*SR); at += d
        if m is None: last = None; continue
        tt = np.arange(n)/SR; f[i:] = hz(m); f[i:i+n] = hz(m+((last if last else m-.8)-m)*np.exp(-tt*55)); e = np.clip(tt/.02, 0, 1)*(.8+.2*np.exp(-tt*6)); k = min(n, int(.05*SR)); e[-k:] *= np.linspace(1, .15, k); a[i:i+n] = e; last = m
    f[f == 0] = 300; return f, filt(a, 45, 'low', 1)
def choir(phrase, b, v):
    "A small crowd singing 'oh', from low and high voices a little apart."
    f0, a = track(phrase, b); N = len(f0); t = np.arange(N)/SR; out = np.zeros((N, 2))
    for k, (oct_, cents, late, pan) in enumerate(((1, -9, .000, -.6), (1, 8, .016, .5), (1, 2, .009, 0), (.5, -5, .012, -.3), (.5, 7, .004, .35))):
        f = f0*oct_*2**(cents/1200)*(1+.006*np.sin(2*np.pi*(5+.25*k)*t+k)); ph = np.cumsum(f)/SR; x = np.zeros(N)
        for h in range(1, 19):
            q = h*f; g = np.exp(-((q-480)/190)**2)+.62*np.exp(-((q-860)/210)**2)+.16*np.exp(-((q-2750)/420)**2)+.05*np.exp(-q/1500); x += np.sin(2*np.pi*h*ph+k*h)*g/h**.35
        x += filt(rng.normal(0, .10, N), [700, 4200], 'band'); x *= a; s_ = int(late*SR); x = np.pad(x, (s_, 0))[:N]; ang = (pan+1)*np.pi/4; out += np.stack([x*np.cos(ang), x*np.sin(ang)], 1)
    return out*v*.34
def whistle(phrase, b, v):
    f, a = track(phrase, b); N = len(f); t = np.arange(N)/SR; f = 2*f*(1+.007*np.sin(2*np.pi*5.4*t)); ph = np.cumsum(f)/SR; x = (np.sin(2*np.pi*ph)+.07*np.sin(4*np.pi*ph)+filt(rng.normal(0, 1, N), [1500, 5000], 'band')*.10)*a; return np.stack([x, x*.9], 1)*v*.42
def riser(d, v): t = T(d); u = t/d; n = rng.normal(0, 1, len(t)); return (filt(n, [900, 3000], 'band')*(1-u)+filt(n, [2500, 9500], 'band')*u)*u**2.2*v
BASS = .36
def anthem():
    "The main theme: Kenyan amapiano built round the hook. 114 beats a minute, G major."
    s = Song(114, 32, tail=2.6); B = s.b; sw = .035
    chords = ['G3 B3 D4 F#4', 'E3 G3 B3 D4', 'C3 G3 B3 E4', 'D3 A3 C4 E4']; surprise = 'F3 A3 C4 E4'; roots = ['G1', 'E1', 'C2', 'D2']
    # bass: (beat, beats held, steps from the root). Few notes, all in the chord, and mostly between the kicks
    low = [[(1.5, 1.25, 0), (3.5, .45, 0)], [(.5, .42, 0), (1.5, 1.25, 0), (3.5, .45, 0)], [(1.5, 1.25, 0), (3.5, .45, 0)], [(.5, .42, 0), (1.5, .9, 0), (2.75, .5, 0), (3.5, .45, -5)]]; bassline = []; kicks = []
    reply = ['r:3 D6:.25 B5:.25 A5:.5', 'r:3 G5:.25 A5:.25 B5:.5', 'r:4', 'r:2.5 D5:.25 E5:.25 G5:.25 A5:.25 B5:.5']   # the fiddle answers the hook
    fid = ['B5:.75 A5:.25 G5:.5 A5:.5 B5:.5 D6:.5 B5:.5 r:.5', 'r:.5 G5:.5 A5:.5 B5:.5 A5:.75 G5:.25 E5:.5 r:.5', 'G5:.75 A5:.25 B5:.5 C6:.5 B5:.5 A5:.5 G5:.5 r:.5', 'A5:.5 G5:.5 E5:.5 D5:.5 E5:.5 G5:1 r:.5']
    def add(x, at, wet, k=1):
        if x.ndim == 1: x = np.stack([x*.98, x*.88], 1)
        i = int(at*B*SR); x = x[:max(0, s.N-i)]*k; s.dry[i:i+len(x)] += x; s.wet[i:i+len(x)] += x*wet
    for b in range(32):
        at, c, sec = b*4, b % 4, b//4; hook = HOOK[c]; r = note(roots[c]); odd = b in (15, 27); drop = sec in (2, 5, 6); rest = sec == 4; stop = b == 19
        cs = ch(surprise if odd else chords[c]); r = note('F1') if odd else r
        for m in cs: s.put(pad, at, m, 3.9 if not stop else 2.6, .075 if not rest else .12, pan=(m % 5-2)*.22, wet=.5)
        if not stop:
            for o, v in ((.5, .5), (1.25, .42), (2.5, .55), (3.25, .36)):
                for m in cs[1:]: s.put(keys, at+o, m+12, .35, .25*v, pan=-.28, wet=.35)
        if sec == 0 or rest: bassline.append((at, 2.4 if stop else 3.6, r, .62))
        else: bassline += [(at+o, d, r+k, 1) for o, d, k in low[c]]
        # the tune: whistle and kalimba first, then marimba, then everyone
        if sec == 0 or rest: add(whistle(hook, B, .24), at, .55); s.line(kalimba, at, hook, v=.30, pan=.2, wet=.45)
        if sec == 1: s.line(marimba, at, hook, v=.40, pan=.12, wet=.3); s.line(kalimba, at, lift(hook, 12), v=.10, pan=-.3, wet=.5)
        if drop: add(choir(hook, B, .44), at, .30); s.line(marimba, at, hook, v=.24, pan=.2, wet=.3); add(bowed(reply[c], B, .34), at, .35)
        if sec == 3 or sec == 7: add(bowed(fid[c], B, .42), at, .32); s.line(marimba, at, ['G5:.5 r:.25 B5:.25 r:.5 D6:.5 r:2', 'E5:.5 r:.25 G5:.25 r:.5 B5:.5 r:2', 'C5:.5 r:.25 E5:.25 r:.5 G5:.5 r:2', 'D5:.5 r:.25 F#5:.25 r:.5 A5:.5 r:2'][c], v=.18, pan=.35)
        if sec == 7 and c == 3: add(whistle('D5:.5 D5:.25 B5:.75 A5:2.5', B, .22), at, .6)
        # rhythm
        if sec >= 1 and not rest:
            for q in range(4): s.put(deepkick, at+q, 0, 1, .86, wet=.01, human=.001); kicks.append(at+q)
            for o in (.5, 1.5, 2.5, 3.5): s.put(hat, at+o, 0, .5, .17, pan=-.2, wet=.1)
            for o, m, v in ((.75, 62, .13), (1.75, 57, .17), (2.25, 62, .11), (3, 57, .15), (3.75+sw, 67, .13)): s.put(drum, at+o, m, 1, v, pan=-.42, wet=.2)
        if not (rest and c < 2): [s.put(clap, at+o, 0, 1, .44 if sec else .34, wet=.25, pan=.05) for o in ((1, 3) if not stop else (1,))]
        if drop: s.put(clap, at+3.5, 0, 1, .22, wet=.3, pan=-.3)
        for q in range(16 if not stop else 12): s.put(shaker, at+q*.25+(sw if q % 2 else 0), 0, .1, (.20 if q % 4 == 2 else .10 if q % 2 == 0 else .13)*(1 if sec else .7), pan=.38, wet=.08, human=.003)
        if stop:   # the build: faster and faster claps, then one beat of silence before everything returns
            for q in range(12): s.put(rim, at+q*.25, 0, .1, .10+.03*q, wet=.2)
        if b == 18: add(riser(7*B, .30), at, .3)
        if b in (4, 8, 20): s.put(deepkick, at, 0, 1, .5, wet=.3); add(filt(rng.normal(0, 1, int(1.6*SR)), 4200, 'high')*np.exp(-np.arange(int(1.6*SR))/SR*3.2)*.10, at, .5)
    x = subline(bassline, kicks, B, s.N)*BASS; s.dry += np.stack([x, x], 1)
    return s

def fx(bpm, beats, tail, *parts):
    s = Song(bpm, 1, beats, tail)
    for inst, at, m, d, v, *w in parts: s.put(inst, at, note(m) if isinstance(m, str) else m, d, v, wet=w[0] if w else .3, pan=w[1] if len(w) > 1 else 0, human=0)
    return s
run = lambda inst, ns, step, v, w=.4, at=0, d=1: [(inst, at+i*step, n, d, v, w, (i % 3-1)*.3) for i, n in enumerate(ns.split())]
SOUNDS = {
    'tap': fx(120, .2, .3, (marimba, 0, 'D5', .1, .35, .1)),
    'tick': fx(120, .2, .3, (rim, 0, 0, .1, .4, .15), (marimba, 0, 'A5', .1, .2, .1)),
    'go': fx(120, 1, 1.2, (marimba, 0, 'D5', .5, .5), (marimba, 0, 'A5', .5, .45), (kalimba, 0, 'D6', .5, .4), (kick, 0, 0, 1, .5)),
    'match': fx(120, 2, 1.8, *[(kalimba, o, n, 1, v, .4) for o, n, v in ((0, 'D5', .42), (.4, 'D5', .42), (.75, 'B5', .55), (1.4, 'A5', .5))], (drum, 0, 48, 1, .35), (drum, .75, 55, 1, .3), (bell, .75, 'B6', 1, .16, .6)),
    'correct': fx(120, 1, 1.4, (kalimba, 0, 'D5', .5, .45), (marimba, 0, 'D5', .3, .3), (kalimba, .18, 'B5', 1, .55, .4), (bell, .18, 'G6', 1, .13, .6)),
    'wrong': fx(120, 1, 1.0, (marimba, 0, 'F4', .5, .45), (marimba, .3, 'D4', .5, .42), (keys, .3, 'D3', .6, .2)),
    'win': fx(114, 8, 2.4, *[(i, o, n, d, v, .35, p) for i, v, p in ((marimba, .5, -.2), (kalimba, .42, .25), (pluck, .22, 0)) for o, n, d in ((0, 'D5', .5), (.5, 'D5', .3), (.75, 'B5', .8), (1.5, 'A5', .5), (2, 'G5', .5), (2.5, 'A5', .5), (3.5, 'B5', .3), (3.75, 'D6', 3))], *[(pad, 3.75, n, 3, .17, .5) for n in ('G3', 'D4', 'G4', 'B4')], (deepkick, 0, 0, 1, .5), (deepkick, .75, 0, 1, .5), (deepkick, 3.75, 0, 1, .7), (bass, 3.75, 'G2', 2.5, .5, .05), *run(clap, 'C4 C4 C4 C4', .5, .35, .3, 2), *run(bell, 'G6 B6 D7 G7', .18, .13, .7, 3.75)),
    'draw': fx(110, 3, 1.8, *run(kalimba, 'G5 E5 G5 C6', .4, .42), *[(pad, 0, n, 2.4, .14, .5) for n in ('C4', 'E4', 'G4')]),
    'lose': fx(92, 3, 2.0, *run(kalimba, 'A5 F5 E5 C5', .5, .36), *[(pad, 0, n, 2.6, .15, .6) for n in ('F3', 'A3', 'C4', 'E4')]),
    'award': fx(112, 7, 3.0, *run(bell, 'G5 B5 D6 G6 B6 D7', .14, .2, .7), *run(marimba, 'G4 B4 D5 G5', .14, .42), *[(pad, .6, n, 4.6, .2, .6) for n in ('G3', 'D4', 'G4', 'B4', 'D5')], (kick, .85, 0, 1, .7), (drum, .85, 43, 1, .5), *[(kalimba, 1.3+o, n, 1, .46, .55) for o, n in ((0, 'D5'), (.5, 'D5'), (.75, 'B5'), (1.5, 'A5'), (2, 'G5'), (2.5, 'A5'), (3, 'G5'))], (bass, .85, 'G2', 3, .5, .05), *run(shaker, 'C4 C4 C4 C4 C4 C4 C4 C4', .25, .12, .2, 1.3)),
    'swoosh': None,
}
def swoosh():
    s = Song(120, 1, 1, .4); t = T(.55); n = filt(rng.normal(0, 1, len(t)), [500, 5000], 'band')*np.sin(np.pi*np.clip(t/.55, 0, 1))**2*.22; s.dry[:len(n)] += np.stack([n*np.linspace(1, .3, len(n)), n*np.linspace(.3, 1, len(n))], 1); return s
SOUNDS['swoosh'] = swoosh()
def save(name, x, lufs, rate):
    raw = subprocess.run(['ffmpeg', '-hide_banner', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-af', 'ebur128=peak=true', '-f', 'null', '-'], input=(x*.5).astype('<f4').tobytes(), capture_output=True).stderr.decode()
    if lufs is None: g = .5/np.abs(x).max()
    else: I = float(raw.split('Integrated loudness:')[1].split('I:')[1].split('LUFS')[0]); g = .5*10**((lufs-I)/20)
    y = x*g; y = np.tanh(y*1.05)/1.05 if np.abs(y).max() > .8 else y
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-c:a', 'libmp3lame', '-b:a', rate, '-map_metadata', '-1', str(OUT/f'{name}.mp3')], input=y.astype('<f4').tobytes(), check=True)
    print(name, f'{len(y)/SR:.1f}s peak {np.abs(y).max():.2f}', (OUT/f'{name}.mp3').stat().st_size//1024, 'KB')
if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True); loops = {}
    for f in (anthem, savanna, lake, battle, sunset): s = f(); loops[f.__name__] = round(s.len, 5); save(f.__name__, s.master(1.4 if f is anthem else 1.9), -19 if f is anthem else -21, '112k' if f is anthem else '96k')
    for k, s in SOUNDS.items(): save('fx-'+k, s.master(1.3), None, '64k')
    (Path(__file__).resolve().parents[2]/'src/lib/loops.js').write_text('// Loop lengths in seconds, from scripts/audio/compose.py\nexport const LOOPS = ' + json.dumps(loops) + ';\n')
