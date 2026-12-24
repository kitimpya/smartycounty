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
def bass(m, d, v): f, t = hz(m), T(d+.12); return ends((np.sin(2*np.pi*f*t)+.28*np.sin(4*np.pi*f*t)*np.exp(-t*4)+.08*np.sin(6*np.pi*f*t)*np.exp(-t*8))*np.exp(-t*.9)*np.where(t > d, np.exp(-(t-d)*30), 1)*v, .008, .03)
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
    A2 = ['F#5:1 A5:.5 B5:1 D6:.5 B5:1', 'A5:1 F#5:.5 E5:1.5 r:1', 'D5:.5 E5:.5 F#5:1 A5:.5 F#5:.5 E5:1', 'D5:2 r:2']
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
    fl = ['C5:1.5 A4:1.5', 'F5:1.5 E5:.5 C5:1', 'D5:2 A4:1', 'G4:2 r:1']; fl2 = ['A5:1.5 G5:.5 E5:1', 'F5:2 C5:1', 'D5:1 F5:1 A5:1', 'G5:2 r:1']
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
    kal = ['E5:1.5 D5:.5 C5:1 r:1', 'r:1 G5:1 E5:1 D5:1', 'C5:1.5 E5:.5 A5:1 r:1', 'G5:1 E5:.5 D5:1.5 r:1']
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
    tune = ['B5:1 D6:.5 B5:.5 A5:1 G5:1', 'E5:.5 G5:1 A5:.5 G5:2', 'B5:.5 A5:.5 G5:.5 A5:.5 B5:1 D6:1', 'A5:2.5 r:1.5']; tune2 = ['D6:1 B5:1 G5:1 B5:1', 'C6:1 A5:.5 G5:.5 E5:2', 'D5:.5 G5:.5 A5:.5 B5:1.5 A5:1', 'G5:.5 A5:.5 F#5:1 D5:1 r:1']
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

def fx(bpm, beats, tail, *parts):
    s = Song(bpm, 1, beats, tail)
    for inst, at, m, d, v, *w in parts: s.put(inst, at, note(m) if isinstance(m, str) else m, d, v, wet=w[0] if w else .3, pan=w[1] if len(w) > 1 else 0, human=0)
    return s
run = lambda inst, ns, step, v, w=.4, at=0, d=1: [(inst, at+i*step, n, d, v, w, (i % 3-1)*.3) for i, n in enumerate(ns.split())]
SOUNDS = {
    'tap': fx(120, .2, .3, (marimba, 0, 'D5', .1, .35, .1)),
    'tick': fx(120, .2, .3, (rim, 0, 0, .1, .4, .15), (marimba, 0, 'A5', .1, .2, .1)),
    'go': fx(120, 1, 1.2, (marimba, 0, 'D5', .5, .5), (marimba, 0, 'A5', .5, .45), (kalimba, 0, 'D6', .5, .4), (kick, 0, 0, 1, .5)),
    'match': fx(120, 2, 1.8, *run(kalimba, 'A4 D5 F#5 A5', .28, .5), (drum, 0, 48, 1, .35), (drum, 1.12, 55, 1, .3), (bell, 1.12, 'D6', 1, .22, .6)),
    'correct': fx(120, 1, 1.4, *run(kalimba, 'F#5 A5 D6', .16, .5), (bell, .34, 'A6', 1, .14, .6)),
    'wrong': fx(120, 1, 1.0, (marimba, 0, 'F4', .5, .45), (marimba, .3, 'D4', .5, .42), (keys, .3, 'D3', .6, .2)),
    'win': fx(120, 6, 2.6, *run(marimba, 'D5 F#5 A5 D6 A5 D6 F#6', .25, .5), *[(pluck, 1.75, n, 3, .25, .4) for n in ('D4', 'A4', 'D5', 'F#5')], *[(pad, 1.5, n, 3, .16, .5) for n in ('D4', 'F#4', 'A4', 'D5')], (kick, 0, 0, 1, .5), (kick, 1.75, 0, 1, .6), *run(clap, 'C4 C4 C4 C4', .5, .35, .3, 2), *run(bell, 'D6 A6 F#6 D7', .5, .16, .7, 2)),
    'draw': fx(110, 3, 1.8, *run(kalimba, 'G5 E5 G5 C6', .4, .42), *[(pad, 0, n, 2.4, .14, .5) for n in ('C4', 'E4', 'G4')]),
    'lose': fx(92, 3, 2.0, *run(kalimba, 'A5 F5 E5 C5', .5, .36), *[(pad, 0, n, 2.6, .15, .6) for n in ('F3', 'A3', 'C4', 'E4')]),
    'award': fx(112, 7, 3.0, *run(bell, 'G5 B5 D6 G6 B6 D7', .14, .2, .7), *run(marimba, 'G4 B4 D5 G5', .14, .42), *[(pad, .6, n, 4.6, .2, .6) for n in ('G3', 'D4', 'G4', 'B4', 'D5')], (kick, .85, 0, 1, .7), (drum, .85, 43, 1, .5), *run(kalimba, 'D6 B5 G5 B5 D6 G6', .42, .4, .55, 1.3), (bass, .85, 'G2', 3, .5, .05), *run(shaker, 'C4 C4 C4 C4 C4 C4 C4 C4', .25, .12, .2, 1.3)),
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
    for f in (savanna, lake, battle, sunset): s = f(); loops[f.__name__] = round(s.len, 5); save(f.__name__, s.master(), -21, '96k')
    for k, s in SOUNDS.items(): save('fx-'+k, s.master(1.3), None, '64k')
    (Path(__file__).resolve().parents[2]/'src/lib/loops.js').write_text('// Loop lengths in seconds, from scripts/audio/compose.py\nexport const LOOPS = ' + json.dumps(loops) + ';\n')
