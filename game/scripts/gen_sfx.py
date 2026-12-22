import os
import wave
import numpy as np

OUT_DIR = "/workspace/assets/audio"
os.makedirs(OUT_DIR, exist_ok=True)
SR = 22050  # Classic retro 22kHz crispness

def save_wav(filename: str, samples: np.ndarray):
    path = os.path.join(OUT_DIR, filename)
    samples = np.clip(samples, -1.0, 1.0)
    pcm = (samples * 32767).astype(np.int16)
    with wave.open(path, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(pcm.tobytes())

def lowpass(x: np.ndarray, cutoff_hz: float) -> np.ndarray:
    rc = 1.0 / (2.0 * np.pi * cutoff_hz)
    dt = 1.0 / SR
    alpha = dt / (rc + dt)
    y = np.zeros_like(x)
    y[0] = alpha * x[0]
    for i in range(1, len(x)):
        y[i] = y[i - 1] + alpha * (x[i] - y[i - 1])
    return y

def highpass(x: np.ndarray, cutoff_hz: float) -> np.ndarray:
    return x - lowpass(x, cutoff_hz)

rng = np.random.default_rng(42)

# 1. Pistol shot (P9-Taktik) - sharp snap
t = np.linspace(0, 0.22, int(SR * 0.22), False)
noise = rng.normal(0, 1, len(t))
punch = np.sin(2 * np.pi * (180 * np.exp(-t * 35) + 55) * t) * np.exp(-t * 28)
crack = highpass(noise, 1100) * np.exp(-t * 32)
body = lowpass(noise, 900) * np.exp(-t * 16)
save_wav("shot_pistol.wav", (punch * 0.6 + crack * 0.55 + body * 0.5) * 0.85)

# 2. Heavy pistol (Wuestenadler) - booming cannon
t = np.linspace(0, 0.38, int(SR * 0.38), False)
noise = rng.normal(0, 1, len(t))
punch = np.sin(2 * np.pi * (150 * np.exp(-t * 20) + 42) * t) * np.exp(-t * 14)
crack = highpass(noise, 700) * np.exp(-t * 18)
tail = lowpass(noise, 600) * np.exp(-t * 8)
save_wav("shot_heavy.wav", np.tanh((punch * 0.9 + crack * 0.7 + tail * 0.7) * 1.4) * 0.9)

# 3. SMG (MP-Kompakt) - fast tight pop
t = np.linspace(0, 0.14, int(SR * 0.14), False)
noise = rng.normal(0, 1, len(t))
punch = np.sin(2 * np.pi * (240 * np.exp(-t * 45) + 80) * t) * np.exp(-t * 36)
crack = highpass(noise, 1400) * np.exp(-t * 40)
body = lowpass(noise, 1200) * np.exp(-t * 24)
save_wav("shot_smg.wav", (punch * 0.55 + crack * 0.5 + body * 0.45) * 0.8)

# 4. Rifle AK-74M - punchy metallic bark
t = np.linspace(0, 0.30, int(SR * 0.30), False)
noise = rng.normal(0, 1, len(t))
punch = np.sin(2 * np.pi * (170 * np.exp(-t * 25) + 50) * t) * np.exp(-t * 18)
crack = highpass(noise, 900) * np.exp(-t * 22)
metal = np.sin(2 * np.pi * 1650 * t) * np.exp(-t * 45) * 0.25
body = lowpass(noise, 800) * np.exp(-t * 11)
save_wav("shot_ak.wav", np.tanh((punch * 0.85 + crack * 0.7 + body * 0.6 + metal) * 1.3) * 0.88)

# 5. Rifle M4-Karabiner - crisp controlled bark
t = np.linspace(0, 0.25, int(SR * 0.25), False)
noise = rng.normal(0, 1, len(t))
punch = np.sin(2 * np.pi * (210 * np.exp(-t * 32) + 65) * t) * np.exp(-t * 22)
crack = highpass(noise, 1200) * np.exp(-t * 26)
body = lowpass(noise, 1000) * np.exp(-t * 15)
save_wav("shot_m4.wav", np.tanh((punch * 0.7 + crack * 0.65 + body * 0.5) * 1.2) * 0.85)

# 6. Sniper (Praezisionsgewehr) - huge thunderous crack
t = np.linspace(0, 0.65, int(SR * 0.65), False)
noise = rng.normal(0, 1, len(t))
punch = np.sin(2 * np.pi * (130 * np.exp(-t * 12) + 36) * t) * np.exp(-t * 9)
crack = highpass(noise, 600) * np.exp(-t * 14)
echo = lowpass(noise, 500) * np.exp(-t * 4.5)
save_wav("shot_sniper.wav", np.tanh((punch * 1.0 + crack * 0.85 + echo * 0.75) * 1.6) * 0.92)

# 6b. Classic Bolt-Action Sniper (Falke-70) - massive cannon crack + canyon tail
t = np.linspace(0, 0.85, int(SR * 0.85), False)
noise = rng.normal(0, 1, len(t))
sub_boom = np.sin(2 * np.pi * (115 * np.exp(-t * 10) + 32) * t) * np.exp(-t * 7.5)
supersonic_crack = highpass(noise, 950) * np.exp(-t * 22)
mid_roar = lowpass(highpass(noise, 180), 1400) * np.exp(-t * 8.5)
chamber_ring = np.sin(2 * np.pi * 1380 * t) * np.exp(-t * 38) * 0.22
canyon_echo = np.zeros_like(t)
echo_delay = int(0.14 * SR)
canyon_echo[echo_delay:] = lowpass(noise[:-echo_delay], 420) * np.exp(-t[:-echo_delay] * 3.8) * 0.55
save_wav(
    "shot_falke.wav",
    np.tanh((sub_boom * 1.15 + supersonic_crack * 0.95 + mid_roar * 0.85 + chamber_ring + canyon_echo) * 1.55) * 0.94,
)

# 6c. Bolt-action cycle (unlock lift, pull back + brass eject, push forward + lock)
t = np.linspace(0, 0.52, int(SR * 0.52), False)
sig = np.zeros_like(t)
for offset, freq, decay, amp in [
    (0.02, 2100, 85, 0.45),   # Bolt handle lift click
    (0.11, 1250, 42, 0.55),   # Bolt slide back
    (0.18, 3400, 65, 0.28),   # Brass casing ping
    (0.32, 1450, 48, 0.55),   # Bolt push forward
    (0.41, 1850, 90, 0.60),   # Bolt lock down clack
]:
    mask = t >= offset
    dt_l = t[mask] - offset
    n_l = rng.normal(0, 1, len(dt_l))
    mech = (np.sin(2 * np.pi * freq * dt_l) * 0.65 + highpass(n_l, 800) * 0.5) * np.exp(-dt_l * decay)
    sig[mask] += mech * amp
save_wav("bolt_cycle.wav", np.tanh(sig * 1.3) * 0.85)

# 6d. Sniper scope zoom click
t = np.linspace(0, 0.075, int(SR * 0.075), False)
noise = rng.normal(0, 1, len(t))
zoom_click = (
    np.sin(2 * np.pi * 2600 * t) * np.exp(-t * 110) * 0.55
    + np.sin(2 * np.pi * 1550 * t) * np.exp(-t * 85) * 0.4
    + highpass(noise, 1800) * np.exp(-t * 130) * 0.25
)
save_wav("scope_zoom.wav", zoom_click * 0.7)

# 7. Knife slash
t = np.linspace(0, 0.16, int(SR * 0.16), False)
noise = rng.normal(0, 1, len(t))
whoosh = highpass(lowpass(noise, 3200), 900) * np.sin(np.pi * t / 0.16) ** 1.5
save_wav("knife_slash.wav", whoosh * 0.75)

# 8. Reload metallic click-clack
t = np.linspace(0, 0.42, int(SR * 0.42), False)
sig = np.zeros_like(t)
for offset, freq in [(0.02, 1800), (0.14, 1100), (0.28, 2200)]:
    mask = t >= offset
    dt_local = t[mask] - offset
    click = (np.sin(2 * np.pi * freq * dt_local) + 0.5 * rng.normal(0, 1, len(dt_local))) * np.exp(-dt_local * 70)
    sig[mask] += click * 0.45
save_wav("reload.wav", sig)

# 9. Empty dryfire click
t = np.linspace(0, 0.06, int(SR * 0.06), False)
sig = (np.sin(2 * np.pi * 2400 * t) + 0.4 * rng.normal(0, 1, len(t))) * np.exp(-t * 95)
save_wav("dryfire.wav", sig * 0.6)

# 10. Distinct retro GoldSrc-style Footsteps (stone, metal, wood — 4 variants each + landings)
def bandpass(x: np.ndarray, low_hz: float, high_hz: float) -> np.ndarray:
    return highpass(lowpass(x, high_hz), low_hz)

# 10a. Stone / Sandstone / Cobblestone footsteps (gritty dry crunch + crisp heel/toe)
stone_variants = [
    (118.0, 1450.0, 3400.0, 0.032, 1.00),
    (132.0, 1680.0, 3800.0, 0.027, 0.96),
    (108.0, 1320.0, 3150.0, 0.036, 1.02),
    (125.0, 1560.0, 3600.0, 0.030, 0.94),
]
for idx, (f_heel, f_grit_lo, f_grit_hi, toe_off, gain_s) in enumerate(stone_variants, start=1):
    dur = 0.135
    t = np.linspace(0, dur, int(SR * dur), False)
    n1 = rng.normal(0, 1, len(t))
    n2 = rng.normal(0, 1, len(t))
    # Firm boot heel strike
    heel = (
        np.sin(2 * np.pi * (f_heel * np.exp(-t * 36) + 52.0) * t) * np.exp(-t * 42) * 0.58
        + lowpass(n1, 680) * np.exp(-t * 38) * 0.62
    )
    # Dry gritty sandstone/gravel crunch
    grit = bandpass(n1, f_grit_lo, f_grit_hi) * (1.0 - np.exp(-t * 280)) * np.exp(-t * 44) * 0.65
    # Subtle toe-off scuff micro-transient
    toe = np.zeros_like(t)
    m = t >= toe_off
    dt_l = t[m] - toe_off
    toe[m] = (
        bandpass(n2[m], 1100, 4200) * np.exp(-dt_l * 62) * 0.44
        + lowpass(n2[m], 520) * np.exp(-dt_l * 52) * 0.28
    )
    sig = np.tanh((heel + grit + toe) * 1.35) * 0.82 * gain_s
    save_wav(f"step_stone_{idx}.wav", sig)
    if idx == 1:
        save_wav("footstep.wav", sig)

# 10b. Metal / Steel grate / Container footsteps (hollow metallic clank + resonant ring)
metal_variants = [
    (540.0, 1020.0, 1790.0, 2860.0, 0.025, 1.00),
    (590.0, 1140.0, 1960.0, 3120.0, 0.022, 0.96),
    (505.0, 960.0, 1680.0, 2690.0, 0.028, 1.02),
    (565.0, 1085.0, 1875.0, 2980.0, 0.024, 0.95),
]
for idx, (f1, f2, f3, f4, clatter_off, gain_m) in enumerate(metal_variants, start=1):
    dur = 0.19
    t = np.linspace(0, dur, int(SR * dur), False)
    n1 = rng.normal(0, 1, len(t))
    n2 = rng.normal(0, 1, len(t))
    # Boot impact against hollow steel plate
    thump = np.sin(2 * np.pi * (195 * np.exp(-t * 32) + 74) * t) * np.exp(-t * 34) * 0.52
    # Inharmonic metallic sheet/grate ring modes
    ring = (
        np.sin(2 * np.pi * f1 * t) * np.exp(-t * 22) * 0.46
        + np.sin(2 * np.pi * f2 * t) * np.exp(-t * 26) * 0.42
        + np.sin(2 * np.pi * f3 * t) * np.exp(-t * 32) * 0.34
        + np.sin(2 * np.pi * f4 * t) * np.exp(-t * 42) * 0.24
    )
    # Sharp metallic scrape/transient
    scrape = highpass(n1, 1700) * np.exp(-t * 58) * 0.46
    # Secondary grate rattle micro-bounce
    rattle = np.zeros_like(t)
    m = t >= clatter_off
    dt_l = t[m] - clatter_off
    rattle[m] = (
        np.sin(2 * np.pi * (f2 * 1.08) * dt_l) * np.exp(-dt_l * 40) * 0.24
        + np.sin(2 * np.pi * (f3 * 1.04) * dt_l) * np.exp(-dt_l * 48) * 0.18
        + highpass(n2[m], 2100) * np.exp(-dt_l * 72) * 0.22
    )
    sig = np.tanh((thump + ring + scrape + rattle) * 1.32) * 0.84 * gain_m
    save_wav(f"step_metal_{idx}.wav", sig)

# 10c. Wood / Crate / Plank footsteps (warm hollow thud + resonant timber knock)
wood_variants = [
    (148.0, 365.0, 690.0, 0.028, 1.00),
    (164.0, 405.0, 760.0, 0.024, 0.96),
    (136.0, 335.0, 640.0, 0.032, 1.02),
    (155.0, 385.0, 725.0, 0.026, 0.95),
]
for idx, (f_body, f_knock, f_plank, creak_off, gain_w) in enumerate(wood_variants, start=1):
    dur = 0.155
    t = np.linspace(0, dur, int(SR * dur), False)
    n1 = rng.normal(0, 1, len(t))
    n2 = rng.normal(0, 1, len(t))
    # Warm hollow wooden cavity thump
    hollow = np.sin(2 * np.pi * (f_body * np.exp(-t * 22) + 88.0) * t) * np.exp(-t * 26) * 0.78
    # Mid-range woody plank knock
    knock = (
        np.sin(2 * np.pi * f_knock * t) * np.exp(-t * 36) * 0.44
        + np.sin(2 * np.pi * f_plank * t) * np.exp(-t * 48) * 0.24
    )
    # Dry woody board impact noise
    board = bandpass(n1, 320, 1650) * np.exp(-t * 42) * 0.48
    # Subtle plank flex / boot sole tap
    tap = np.zeros_like(t)
    m = t >= creak_off
    dt_l = t[m] - creak_off
    tap[m] = (
        np.sin(2 * np.pi * (f_knock * 1.15) * dt_l) * np.exp(-dt_l * 50) * 0.22
        + bandpass(n2[m], 450, 1800) * np.exp(-dt_l * 58) * 0.26
    )
    sig = np.tanh((hollow + knock + board + tap) * 1.32) * 0.84 * gain_w
    save_wav(f"step_wood_{idx}.wav", sig)

# 10d. Surface-specific landing thuds (heavier two-footed jump/drop impact)
# Land stone: heavy heel-thump + gravel scatter
t = np.linspace(0, 0.22, int(SR * 0.22), False)
n1 = rng.normal(0, 1, len(t))
n2 = rng.normal(0, 1, len(t))
l_stone = (
    np.sin(2 * np.pi * (125 * np.exp(-t * 24) + 42) * t) * np.exp(-t * 22) * 0.88
    + lowpass(n1, 620) * np.exp(-t * 24) * 0.72
    + bandpass(n1, 1200, 3600) * np.exp(-t * 32) * 0.58
)
m = t >= 0.022
dt_l = t[m] - 0.022
l_stone[m] += (
    np.sin(2 * np.pi * (110 * np.exp(-dt_l * 28) + 46) * dt_l) * np.exp(-dt_l * 28) * 0.48
    + bandpass(n2[m], 1400, 4200) * np.exp(-dt_l * 40) * 0.45
)
save_wav("land_stone.wav", np.tanh(l_stone * 1.35) * 0.90)

# Land metal: heavy steel plate boom + hollow metallic ring
t = np.linspace(0, 0.28, int(SR * 0.28), False)
n1 = rng.normal(0, 1, len(t))
l_metal = (
    np.sin(2 * np.pi * (160 * np.exp(-t * 22) + 52) * t) * np.exp(-t * 18) * 0.82
    + np.sin(2 * np.pi * 490 * t) * np.exp(-t * 16) * 0.52
    + np.sin(2 * np.pi * 945 * t) * np.exp(-t * 20) * 0.44
    + np.sin(2 * np.pi * 1720 * t) * np.exp(-t * 26) * 0.34
    + np.sin(2 * np.pi * 2760 * t) * np.exp(-t * 34) * 0.24
    + highpass(n1, 1400) * np.exp(-t * 42) * 0.48
)
m = t >= 0.024
dt_l = t[m] - 0.024
l_metal[m] += np.sin(2 * np.pi * 1060 * dt_l) * np.exp(-dt_l * 26) * 0.32
save_wav("land_metal.wav", np.tanh(l_metal * 1.35) * 0.90)

# Land wood: heavy hollow crate/plank thump + resonant timber rattle
t = np.linspace(0, 0.24, int(SR * 0.24), False)
n1 = rng.normal(0, 1, len(t))
l_wood = (
    np.sin(2 * np.pi * (145 * np.exp(-t * 18) + 64) * t) * np.exp(-t * 18) * 0.95
    + np.sin(2 * np.pi * 320 * t) * np.exp(-t * 24) * 0.52
    + np.sin(2 * np.pi * 590 * t) * np.exp(-t * 32) * 0.30
    + bandpass(n1, 280, 1500) * np.exp(-t * 30) * 0.54
)
m = t >= 0.022
dt_l = t[m] - 0.022
l_wood[m] += (
    np.sin(2 * np.pi * 155 * dt_l) * np.exp(-dt_l * 26) * 0.48
    + bandpass(n1[m], 400, 1750) * np.exp(-dt_l * 44) * 0.34
)
save_wav("land_wood.wav", np.tanh(l_wood * 1.35) * 0.90)


# 11. Hit body thud
t = np.linspace(0, 0.12, int(SR * 0.12), False)
noise = rng.normal(0, 1, len(t))
thud = np.sin(2 * np.pi * (140 * np.exp(-t * 30) + 45) * t) * np.exp(-t * 25) + lowpass(noise, 500) * np.exp(-t * 28) * 0.4
save_wav("hit_body.wav", thud * 0.8)

# 12. Headshot metallic dink
t = np.linspace(0, 0.22, int(SR * 0.22), False)
dink = (
    np.sin(2 * np.pi * 2850 * t) * np.exp(-t * 22)
    + 0.7 * np.sin(2 * np.pi * 4120 * t) * np.exp(-t * 28)
    + 0.4 * np.sin(2 * np.pi * 1920 * t) * np.exp(-t * 18)
)
save_wav("hit_head.wav", dink * 0.75)

# 13. C4 Beep
t = np.linspace(0, 0.10, int(SR * 0.10), False)
beep = np.sin(2 * np.pi * 2900 * t) * (1.0 - np.exp(-t * 300)) * np.exp(-t * 18)
save_wav("c4_beep.wav", beep * 0.75)

# 14. Explosion (Close / Full-range HE Splittergranate / C4) - punchy low-end boom, sharp crack & debris tail
t = np.linspace(0, 2.05, int(SR * 2.05), False)
noise = rng.normal(0, 1, len(t))
# Sub-bass concussion punch (fast pitch sweep 128Hz -> 24Hz)
sub_phase = 2 * np.pi * (24.0 * t + (104.0 / 9.5) * (1.0 - np.exp(-t * 9.5)))
sub_boom = np.sin(sub_phase) * np.exp(-t * 2.85) * 1.25
# Tight chest-thump transient in first 90ms
thump = np.sin(2 * np.pi * (165.0 * np.exp(-t * 26.0) + 46.0) * t) * np.exp(-t * 14.0) * 0.95
# Supersonic detonation crack (bright transient)
crack = highpass(noise, 1350) * np.exp(-t * 24.0) * 1.15
# Fiery mid-low blast roar
roar = lowpass(noise, 560) * (1.0 - np.exp(-t * 90.0)) * np.exp(-t * 2.1) * 0.95
mid_blast = highpass(lowpass(noise, 1800), 260) * np.exp(-t * 4.2) * 0.72
# Shrapnel zings + crackling debris & gravel clatter tail (0.14s - 1.85s)
debris_tail = np.zeros_like(t)
for _ in range(28):
    offset = 0.10 + rng.random() * 1.45
    mask = t >= offset
    dt_l = t[mask] - offset
    n_l = rng.normal(0, 1, len(dt_l))
    amp = (0.12 + rng.random() * 0.24) * np.exp(-offset * 1.15)
    if rng.random() < 0.35:
        # Sharp metallic shrapnel/pebble ping
        freq = 1400 + rng.random() * 2400
        debris_tail[mask] += (np.sin(2 * np.pi * freq * dt_l) * 0.5 + highpass(n_l, 1500) * 0.5) * np.exp(-dt_l * 48.0) * amp
    else:
        # Gritty rubble / dust clatter
        debris_tail[mask] += highpass(lowpass(n_l, 2600), 650) * np.exp(-dt_l * 34.0) * amp
# Subtle courtyard slapback echo at 150ms
echo_delay = int(0.15 * SR)
echo_tail = np.zeros_like(t)
echo_tail[echo_delay:] = lowpass(roar[:-echo_delay] + mid_blast[:-echo_delay] * 0.5, 480) * 0.36
save_wav(
    "explosion.wav",
    np.tanh((sub_boom + thump + crack + roar + mid_blast + debris_tail + echo_tail) * 1.35) * 0.95,
)

# 14b. Distant Explosion Rumble (blended in at medium/long range for tactical spatial depth)
t = np.linspace(0, 2.35, int(SR * 2.35), False)
noise = rng.normal(0, 1, len(t))
far_phase = 2 * np.pi * (22.0 * t + (68.0 / 6.0) * (1.0 - np.exp(-t * 6.0)))
far_sub = np.sin(far_phase) * (1.0 - np.exp(-t * 32.0)) * np.exp(-t * 1.95) * 1.15
far_rumble = lowpass(noise, 260) * (1.0 - np.exp(-t * 28.0)) * np.exp(-t * 1.55) * 1.05
far_echo = np.zeros_like(t)
for d_sec, gain in [(0.18, 0.52), (0.42, 0.32), (0.72, 0.18)]:
    d_idx = int(d_sec * SR)
    far_echo[d_idx:] += lowpass(noise[:-d_idx], 220) * np.exp(-t[:-d_idx] * 2.2) * gain
save_wav("explosion_far.wav", np.tanh((far_sub + far_rumble + far_echo) * 1.25) * 0.92)

# 15. Buy / UI click
t = np.linspace(0, 0.08, int(SR * 0.08), False)
ui = np.sin(2 * np.pi * 920 * t) * np.exp(-t * 45) + 0.5 * np.sin(2 * np.pi * 1380 * t) * np.exp(-t * 55)
save_wav("ui_buy.wav", ui * 0.6)

# 16. Round start radio cue (classic tactical two-tone chirp)
t = np.linspace(0, 0.35, int(SR * 0.35), False)
sig = np.zeros_like(t)
m1 = (t >= 0.0) & (t < 0.12)
sig[m1] = np.sin(2 * np.pi * 660 * t[m1]) * 0.45
m2 = (t >= 0.15) & (t < 0.32)
sig[m2] = np.sin(2 * np.pi * 880 * t[m2]) * 0.5
save_wav("round_start.wav", sig * np.exp(-t * 2.5))

# 17. Round win cue (ascending triad)
t = np.linspace(0, 0.65, int(SR * 0.65), False)
sig = np.zeros_like(t)
for idx, (s, f) in enumerate([(0.0, 523.25), (0.16, 659.25), (0.32, 783.99)]):
    m = t >= s
    dt_l = t[m] - s
    sig[m] += np.sin(2 * np.pi * f * dt_l) * np.exp(-dt_l * 6.0) * 0.42
save_wav("round_win.wav", sig)

# 18. Round loss cue (descending two-tone)
t = np.linspace(0, 0.60, int(SR * 0.60), False)
sig = np.zeros_like(t)
for s, f in [(0.0, 440.0), (0.22, 311.13)]:
    m = t >= s
    dt_l = t[m] - s
    sig[m] += np.sin(2 * np.pi * f * dt_l) * np.exp(-dt_l * 5.0) * 0.45
save_wav("round_loss.wav", sig)

# 19. Grenade pin-pull & throw whoosh
t = np.linspace(0, 0.28, int(SR * 0.28), False)
noise = rng.normal(0, 1, len(t))
pin_click = (
    np.sin(2 * np.pi * 3100 * t) * np.exp(-t * 95) * 0.45
    + np.sin(2 * np.pi * 1950 * t) * np.exp(-t * 70) * 0.35
)
whoosh_env = np.where(t > 0.07, np.sin(np.clip((t - 0.07) / 0.21, 0, 1) * np.pi) ** 1.4, 0.0)
whoosh = highpass(lowpass(noise, 1800), 320) * whoosh_env * 0.72
save_wav("grenade_throw.wav", np.tanh((pin_click + whoosh) * 1.25) * 0.85)

# 20. Grenade metallic bounce clink on stone/concrete (crisp metallic ring + hard impact knock)
t = np.linspace(0, 0.18, int(SR * 0.18), False)
noise = rng.normal(0, 1, len(t))
clink_stone = (
    np.sin(2 * np.pi * 1920 * t) * np.exp(-t * 42) * 0.52
    + np.sin(2 * np.pi * 2890 * t) * np.exp(-t * 55) * 0.38
    + np.sin(2 * np.pi * 4120 * t) * np.exp(-t * 72) * 0.24
    + np.sin(2 * np.pi * 380 * t) * np.exp(-t * 48) * 0.42
    + highpass(lowpass(noise, 3200), 900) * np.exp(-t * 62) * 0.40
)
save_wav("grenade_bounce.wav", np.tanh(clink_stone * 1.35) * 0.86)

# 20b. Grenade bounce on wooden crate (hollow woody thump + softer metallic clink)
t = np.linspace(0, 0.18, int(SR * 0.18), False)
noise = rng.normal(0, 1, len(t))
clink_wood = (
    np.sin(2 * np.pi * (240 * np.exp(-t * 25) + 135) * t) * np.exp(-t * 28) * 0.68
    + np.sin(2 * np.pi * 520 * t) * np.exp(-t * 36) * 0.36
    + np.sin(2 * np.pi * 1760 * t) * np.exp(-t * 58) * 0.26
    + highpass(lowpass(noise, 1600), 350) * np.exp(-t * 45) * 0.38
)
save_wav("grenade_bounce_wood.wav", np.tanh(clink_wood * 1.3) * 0.84)

# 20c. Grenade bounce on metal container (bright ringing steel clang)
t = np.linspace(0, 0.24, int(SR * 0.24), False)
noise = rng.normal(0, 1, len(t))
clink_metal = (
    np.sin(2 * np.pi * 1480 * t) * np.exp(-t * 22) * 0.48
    + np.sin(2 * np.pi * 2340 * t) * np.exp(-t * 28) * 0.44
    + np.sin(2 * np.pi * 3680 * t) * np.exp(-t * 38) * 0.32
    + np.sin(2 * np.pi * 620 * t) * np.exp(-t * 30) * 0.34
    + highpass(noise, 1800) * np.exp(-t * 65) * 0.35
)
save_wav("grenade_bounce_metal.wav", np.tanh(clink_metal * 1.35) * 0.88)

# 21a. Smoke grenade canister pop + pressurized initial gas burst
t = np.linspace(0, 0.58, int(SR * 0.58), False)
noise = rng.normal(0, 1, len(t))
cap_pop = (
    np.sin(2 * np.pi * (340 * np.exp(-t * 38) + 92) * t) * np.exp(-t * 24) * 0.92
    + np.sin(2 * np.pi * 1850 * t) * np.exp(-t * 68) * 0.38
    + highpass(noise, 1200) * np.exp(-t * 32) * 0.62
)
vent_burst = highpass(lowpass(noise, 4600), 750) * (1.0 - np.exp(-t * 45.0)) * np.exp(-t * 5.2) * 0.78
save_wav("smoke_pop.wav", np.tanh((cap_pop + vent_burst) * 1.3) * 0.90)

# 21b. Smoke grenade pressurized hissing / fizzing deployment tail (4.0s turbulent vent)
t = np.linspace(0, 4.0, int(SR * 4.0), False)
noise = rng.normal(0, 1, len(t))
# Turbulent valve flutter modulation
flutter = 0.84 + 0.16 * np.sin(2 * np.pi * 11.5 * t) * np.sin(2 * np.pi * 3.7 * t)
hiss_attack = 1.0 - np.exp(-t * 16.0)
hiss_decay = np.exp(-np.maximum(0.0, t - 0.55) * 0.62)
hiss_high = highpass(lowpass(noise, 6400), 1400) * 0.75
hiss_mid = highpass(lowpass(noise, 2400), 480) * 0.52
valve_whistle = np.sin(2 * np.pi * (2450 + 180 * np.sin(2 * np.pi * 4.2 * t)) * t) * 0.08
hiss = (hiss_high + hiss_mid + valve_whistle) * flutter * hiss_attack * hiss_decay
save_wav("smoke_hiss.wav", np.tanh(hiss * 1.25) * 0.86)

print("Generated", len(os.listdir(OUT_DIR)), "SFX files in", OUT_DIR)
