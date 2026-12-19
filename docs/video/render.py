#!/usr/bin/env python3
"""Renders the CI ONCE product video from docs/video-script.json (motion graphics, macOS `say`
voiceover, burned-in captions). Needs macOS, ffmpeg and Pillow.

    python3 docs/video/render.py            # writes docs/video/out/ci-once.mp4

Numbers on screen are the measured ones listed in the script's claims_guardrails.
"""
import json, math, os, re, subprocess, sys
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "out")
SCRIPT = json.load(open(os.path.join(HERE, "..", "video-script.json")))
W, H, FPS = 1920, 1080, 30
VOICE, RATE = "Samantha", "182"
MAX_SECONDS = 125
SCALE = 0.84  # scene area; the bottom ~16% is the caption band

BG, PANEL, PANEL2 = (13, 17, 23), (22, 27, 34), (30, 36, 44)
ORANGE, GREEN, RED = (242, 140, 40), (46, 160, 67), (215, 58, 73)
TEXT, DIM, GREY = (230, 237, 243), (139, 148, 158), (90, 98, 108)

F = "/System/Library/Fonts/"
_fonts = {}
def font(size, mono=False, bold=True):
    """San Francisco (has the arrows and check marks Avenir lacks), cached per size/weight."""
    key = (size, mono, bold)
    if key not in _fonts:
        f = ImageFont.truetype(F + ("SFNSMono.ttf" if mono else "SFNS.ttf"), size)
        if not mono:
            f.set_variation_by_name("Bold" if bold else "Regular")
        _fonts[key] = f
    return _fonts[key]

def ease(x):  # 0..1 -> 0..1, smooth
    x = max(0.0, min(1.0, x))
    return x * x * (3 - 2 * x)

def mix(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))

def center(d, y, s, f, fill=TEXT):
    w = d.textlength(s, font=f)
    d.text(((W - w) / 2, y), s, font=f, fill=fill)

def fade_text(img, xy, s, f, fill, alpha):
    """Text faded in by drawing on the background colour mix (cheap alpha)."""
    d = ImageDraw.Draw(img)
    d.text(xy, s, font=f, fill=mix(BG, fill, alpha))

def card(d, box, fill=PANEL, outline=None, r=18, width=3):
    d.rounded_rectangle(box, r, fill=fill, outline=outline, width=width)

def bar(d, x, y, w, h, frac, color, back=PANEL2):
    d.rounded_rectangle((x, y, x + w, y + h), h // 2, fill=back)
    if frac > 0.01:
        d.rounded_rectangle((x, y, x + max(h, int(w * frac)), y + h), h // 2, fill=color)

def check(d, cx, cy, r, color=GREEN):
    d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=color)
    d.line([(cx - r * .45, cy), (cx - r * .1, cy + r * .38), (cx + r * .5, cy - r * .35)], fill=TEXT, width=max(3, r // 6))

def spinner(d, cx, cy, r, t, color=(210, 153, 34)):
    a = (t * 360) % 360
    d.arc((cx - r, cy - r, cx + r, cy + r), a, a + 270, fill=color, width=max(3, r // 5))

def person(d, cx, cy, s, mood, tint):
    """A simple stylized developer at a desk (no photoreal assets available)."""
    d.ellipse((cx - 38 * s, cy - 150 * s, cx + 38 * s, cy - 74 * s), fill=mix(tint, TEXT, .35))
    d.rounded_rectangle((cx - 70 * s, cy - 70 * s, cx + 70 * s, cy + 40 * s), int(30 * s), fill=mix(tint, BG, .25))
    m = cy - 104 * s
    if mood == "happy":
        d.arc((cx - 16 * s, m - 6 * s, cx + 16 * s, m + 16 * s), 20, 160, fill=BG, width=4)
    else:
        d.line((cx - 14 * s, m + 8 * s, cx + 14 * s, m + 8 * s), fill=BG, width=4)
    d.rectangle((cx - 170 * s, cy + 40 * s, cx + 170 * s, cy + 56 * s), fill=GREY)  # desk

# ------------------------------------------------------------------ scenes ----------------
LOG = [f"PASS  src/{f}/{n}.test.ts" for f in ("feature1", "feature2", "feature3", "shared") for n in
       ("cart", "orders", "pricing", "refunds", "search", "shipping", "status", "coupons", "money", "validate", "tax", "inventory", "users", "invoice", "history")]

def s1(img, d, t, T):
    card(d, (360, 200, 1560, 700))
    d.text((420, 240), "Pull request #128  ·  Update discount label", font=font(40), fill=TEXT)
    d.text((420, 310), "1 file changed   +1  −1", font=font(30, mono=True), fill=DIM)
    card(d, (420, 380, 1500, 470), fill=PANEL2, r=10)
    d.text((450, 405), '- label: "Discount"', font=font(32, mono=True), fill=RED)
    card(d, (420, 480, 1500, 570), fill=PANEL2, r=10)
    d.text((450, 505), '+ label: "Your discount"', font=font(32, mono=True), fill=GREEN)
    spinner(d, 450, 640, 22, t)
    d.text((490, 618), f"Checks running…  {int(t * 37) // 60:02d}:{int(t * 37) % 60:02d}", font=font(36), fill=(210, 153, 34))
    center(d, 790, "You changed ONE line.", font(96), mix(BG, TEXT, ease(t / 1.2)))

def s2(img, d, t, T):
    card(d, (120, 120, 1180, 900))
    off = t * 260
    for i in range(40):
        y = 150 + i * 44 - off % 44
        if 140 < y < 870:
            d.text((160, y), LOG[(i + int(off // 44)) % len(LOG)], font=font(30, mono=True), fill=mix(GREEN, BG, .25))
    done = min(60, int(t / T * 75))
    d.text((1260, 180), "Test files", font=font(40), fill=DIM)
    d.text((1260, 230), f"{done} / 60", font=font(110, mono=True), fill=TEXT)
    d.text((1260, 420), "Billed minutes", font=font(40), fill=DIM)
    d.text((1260, 470), f"{t / T * 11:4.1f}", font=font(110, mono=True), fill=RED)
    msg = "Every push → the whole test suite" if t < T / 2 else "Most of those tests didn't touch your change"
    center(d, 940, msg, font(52), ORANGE)

def s3(img, d, t, T):
    for side, x0 in (("without", 60), ("with", 980)):
        good = side == "with"
        tint = ORANGE if good else GREY
        card(d, (x0, 90, x0 + 880, 880), fill=mix(BG, tint, .10), outline=tint, width=3)
        d.text((x0 + 40, 120), "With CI ONCE" if good else "Without CI ONCE", font=font(52), fill=tint if good else DIM)
        # Measured: 11.2 s vs 87.9 s, so the right side finishes in about 1/8 of the left's time.
        p = ease(t / (T * (0.125 if good else 0.95)))
        done = p >= 1
        person(d, x0 + 440, 470, 1.25, "happy" if done and good else "flat", tint)
        secs = (11.2 if good else 87.9) * p
        if good:
            label = "8 of 60 run · 52 reused, with proof"
            bar(d, x0 + 40, 700, 800, 36, p, GREEN)
        else:
            label = f"{int(p * 60)} of 60 test files" + ("" if done else " running…")
            bar(d, x0 + 40, 700, 800, 36, p, RED)
        d.text((x0 + 40, 760), label, font=font(38), fill=TEXT)
        d.text((x0 + 40, 815), f"{int(secs) // 60}m {secs % 60:04.1f}s", font=font(38, mono=True), fill=GREEN if good else RED)
        if done and good:
            check(d, x0 + 780, 180, 46)
        elif not done:
            spinner(d, x0 + 780, 180, 36, t)
    center(d, 920, "Measured on our 60-file Jest demo app (one machine)", font(30, bold=False), DIM)

def s4(img, d, t, T):
    cx, cy = W // 2, 470
    nodes = [("src/feature2/cart.ts", -560, -250), ("fixtures/prices.json", 560, -250), ("__snapshots__/cart.snap", -620, 120),
             ("env: TZ, NODE_ENV", 620, 120), ("Node 22 · Jest 30", 0, 330), ("src/shared/money.ts", 0, -340)]
    changed = t > T * 0.62
    for i, (name, dx, dy) in enumerate(nodes):
        p = ease((t - 0.4 - i * 0.45) / 0.6)
        if p <= 0:
            continue
        x, y = cx + dx, cy + dy
        hot = changed and i == 0
        col = RED if hot else ORANGE
        d.line((cx, cy, cx + dx * p, cy + dy * p), fill=mix(BG, col, .8), width=4)
        if p >= 1:
            w = d.textlength(name, font=font(30, mono=True)) + 60
            card(d, (x - w / 2, y - 40, x + w / 2, y + 40), fill=PANEL2, outline=col, r=12)
            d.text((x - w / 2 + 30, y - 18), name, font=font(30, mono=True), fill=TEXT)
            d.text((x - w / 2 + 30, y + 46), "changed" if hot else "sha256 ✓", font=font(24, mono=True), fill=RED if hot else GREEN)
    card(d, (cx - 190, cy - 55, cx + 190, cy + 55), fill=PANEL, outline=TEXT)
    d.text((cx - 160, cy - 22), "cart.test.ts", font=font(40, mono=True), fill=TEXT)
    tag = "inputs changed → RUN" if changed else ("inputs identical + passed → REUSE" if t > T * 0.4 else "recording inputs…")
    center(d, 950, tag, font(56), RED if changed else (GREEN if t > T * 0.4 else ORANGE))

def typed(s, t, t0, dur):
    """Prefix of s typed between t0 and t0+dur."""
    return s[: int(ease((t - t0) / dur) * len(s))]

def terminal(d, box, rows, t):
    """rows: (appear_time, text, colour, is_command). Commands are typed out."""
    card(d, box, fill=(8, 11, 15), outline=PANEL2, r=16)
    x0, y0 = box[0], box[1]
    for cx, c in ((30, RED), (60, (210, 153, 34)), (90, GREEN)):
        d.ellipse((x0 + cx - 9, y0 + 22, x0 + cx + 9, y0 + 40), fill=c)
    y = y0 + 80
    for at, text, col, cmd in rows:
        if t < at:
            break
        if cmd:
            shown = typed(text, t, at, max(0.6, len(text) / 28))
            caret = "▌" if len(shown) < len(text) or int(t * 2) % 2 else ""
            d.text((x0 + 40, y), "$ ", font=font(34, mono=True), fill=ORANGE)
            d.text((x0 + 90, y), shown + caret, font=font(34, mono=True), fill=TEXT)
        else:
            d.text((x0 + 90, y), text, font=font(30, mono=True), fill=col)
        y += 58

def s5(img, d, t, T):
    rows = [(0.3, "gh extension install shubhtanna/gh-ci-once", TEXT, True),
            (2.2, "✓ Installed extension gh-ci-once", GREEN, False),
            (2.9, "gh ci-once init --pr", TEXT, True),
            (4.0, "repo: changed", TEXT, False),
            (4.4, "  .github/workflows/test.yml: replaced `npm test`", DIM, False),
            (5.0, "✓ Pull request opened: ci: run tests with CI ONCE", GREEN, False)]
    terminal(d, (160, 60, 1760, 520), rows, t)
    if t > 6.0:
        a = ease((t - 6.0) / 0.6)
        card(d, (160, 560, 1760, 790), fill=PANEL, r=14)
        fade_text(img, (200, 590), "test.yml", font(30), DIM, a)
        d.rectangle((200, 640, 1720, 700), fill=mix(PANEL, RED, .25 * a))
        fade_text(img, (220, 650), "-      - run: npm test", font(34, mono=True), TEXT, a)
        d.rectangle((200, 710, 1720, 770), fill=mix(PANEL, GREEN, .25 * a))
        fade_text(img, (220, 720), "+      - uses: shubhtanna/FixMyCI@v1", font(34, mono=True), TEXT, a)
    center(d, 880, "One command. No account. No API key. No config file.", font(52), ORANGE)

def s6(img, d, t, T):
    repos = [("acme/web-shop", "pull request opened", GREEN), ("acme/api", "pull request opened", GREEN),
             ("acme/admin-ui", "already installed", DIM), ("acme/docs-site", "skipped: no Jest", DIM),
             ("acme/payments", "pull request opened", GREEN)]
    rows = [(0.3, "gh ci-once init --all", TEXT, True)]
    rows += [(1.6 + i * 0.55, f"{n:<18} {s}", c, False) for i, (n, s, c) in enumerate(repos)]
    terminal(d, (160, 50, 1760, 520), rows, t)
    icons = [("every push", "↻"), ("every pull request", "↔"), ("updates via @v1", "↑")]
    for i, (label, sym) in enumerate(icons):
        a = ease((t - 5.0 - i * 0.4) / 0.5)
        if a <= 0:
            continue
        x = 260 + i * 500
        card(d, (x, 580, x + 420, 760), fill=mix(BG, ORANGE, .12 * a), outline=mix(BG, ORANGE, a), r=16)
        fade_text(img, (x + 30, 600), sym, font(70), ORANGE, a)
        fade_text(img, (x + 30, 690), label, font(40), TEXT, a)
    center(d, 860, "Install once. It runs on every push. Nothing to maintain.", font(50), ORANGE)
    center(d, 930, "Example repo names", font(26, bold=False), GREY)

def s7(img, d, t, T):
    card(d, (240, 90, 1680, 680))
    d.text((290, 130), "Job summary", font=font(34), fill=DIM)
    rows = [("CI ONCE ✓  8 of 60 test files run · 52 reused", TEXT, 44, False),
            ("40 of 296 tests run · 256 reused", GREEN, 38, True),
            ("Escapes: 0  (3 reused files re-run as a check)", GREEN, 38, True),
            ("Why: src/feature2/coupons.ts changed (4 files)", DIM, 34, True),
            ("Proof: download the ci-once-proof artifact", ORANGE, 34, True)]
    for i, (s, c, sz, mono) in enumerate(rows):
        fade_text(img, (290, 210 + i * 90), s, font(sz, mono=mono), c, ease((t - i * 0.35) / 0.5))
    if t > T * 0.55:
        a = ease((t - T * 0.55) / 0.6)
        card(d, (480, 720, 1440, 820), fill=PANEL2, r=12)
        fade_text(img, (530, 745), "  with: { mode: enforce }", font(40, mono=True), GREEN, a)
    msg = "Shadow mode first: your CI result doesn't change" if t < T * 0.55 else "0 escapes? Flip one line."
    center(d, 900, msg, font(50), ORANGE)

def s8(img, d, t, T):
    stats = [("61", "bugs injected on purpose", TEXT), ("475", "failing tests caught", TEXT),
             ("0", "misses", GREEN), ("88.0%", "of test files reused on harmless changes", ORANGE)]
    for i, (n, label, c) in enumerate(stats):
        a = ease((t - i * T / 5) / 0.6)
        y = 140 + i * 190
        if i == 2:
            fade_text(img, (420, y - 20), n, font(170, mono=True), c, a)
            fade_text(img, (640, y + 40), label, font(80), c, a)
        else:
            fade_text(img, (420, y), n, font(120, mono=True), c, a)
            fade_text(img, (420 + d.textlength(n, font=font(120, mono=True)) + 40, y + 40), label, font(50), TEXT, a)
    center(d, 960, "Source: mutation audit on a 60-file Jest demo app (PROGRESS.md)", font(30, bold=False), DIM)

def s9(img, d, t, T):
    cx, cy = W // 2, 400
    d.polygon([(cx, cy - 200), (cx + 170, cy - 130), (cx + 150, cy + 80), (cx, cy + 200), (cx - 150, cy + 80), (cx - 170, cy - 130)], fill=mix(BG, ORANGE, .85))
    check(d, cx, cy, 70)
    center(d, 680, "Unsure, unsupported or an error → your full test command", font(48), TEXT)
    center(d, 760, "fell-back = true, with the reason", font(40, mono=True), DIM)
    center(d, 880, "The worst case is today's speed.", font(64), ORANGE)

def s10(img, d, t, T):
    a = ease(t / 1.0)
    center(d, 150, "CI ONCE", font(190), mix(BG, ORANGE, a))
    center(d, 390, "Run what changed. Reuse the rest, with proof.", font(60), mix(BG, TEXT, a))
    card(d, (610, 500, 1310, 600), fill=(8, 11, 15), outline=PANEL2, r=14)
    center(d, 522, "$ gh ci-once init --pr", font(46, mono=True), mix(BG, TEXT, a))
    b = ease((t - 1.2) / 0.8)
    for x0, head, body, col in ((260, "Your cost", "one command, once", DIM), (1000, "Your saving", "every push after", GREEN)):
        card(d, (x0, 660, x0 + 660, 820), fill=mix(BG, col, .10 * b), outline=mix(BG, col, b), r=16)
        fade_text(img, (x0 + 40, 680), head, font(36), DIM, b)
        fade_text(img, (x0 + 40, 735), body, font(50), col if col == GREEN else TEXT, b)
    center(d, 900, "Expected 25–45% less test time on test-heavy repos (estimate). Shadow mode shows your own number.", font(30, bold=False), DIM)

DRAW = [s1, s2, s3, s4, s5, s6, s7, s8, s9, s10]

# ------------------------------------------------------------------ build -----------------
def sh(*a):
    return subprocess.run(a, check=True, capture_output=True, text=True).stdout

def duration(f):
    return float(sh("ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f))

def captions(text, T):
    """Sentence chunks, each shown for a share of the scene proportional to its length."""
    parts = [p.strip() for p in re.split(r"(?<=[.?!])\s+", text) if p.strip()]
    total = sum(len(p) for p in parts)
    out, at = [], 0.4
    for p in parts:
        span = (T - 0.8) * len(p) / total
        out.append((at, at + span, p))
        at += span
    return out

def wrap(d, s, f, width):
    words, lines, cur = s.split(), [], ""
    for w in words:
        if d.textlength(f"{cur} {w}".strip(), font=f) > width:
            lines.append(cur)
            cur = w
        else:
            cur = f"{cur} {w}".strip()
    return lines + [cur]

def main():
    os.makedirs(OUT, exist_ok=True)
    scenes = SCRIPT["scenes"]
    assert len(scenes) == len(DRAW), f"{len(scenes)} scenes but {len(DRAW)} draw functions"
    plan = []
    for s in scenes:
        aiff = os.path.join(OUT, f"vo{s['id']}.aiff")
        sh("say", "-v", VOICE, "-r", RATE, "-o", aiff, s["voiceover"])
        T = round(duration(aiff) + 1.0, 2)
        plan.append((s, aiff, T))
    total = sum(T for _, _, T in plan)
    print(f"total {total:.1f}s", file=sys.stderr)
    if total > MAX_SECONDS:
        sys.exit(f"too long: {total:.1f}s > {MAX_SECONDS}s")
    # Audio: each voiceover padded with silence to its scene's length, then joined.
    parts = []
    for i, (s, aiff, T) in enumerate(plan):
        wav = os.path.join(OUT, f"vo{i}.wav")
        sh("ffmpeg", "-y", "-v", "error", "-i", aiff, "-af", f"adelay=400|400,apad=whole_dur={T}", "-ar", "48000", "-ac", "2", wav)
        parts.append(wav)
    listf = os.path.join(OUT, "audio.txt")
    open(listf, "w").write("".join(f"file '{p}'\n" for p in parts))
    voice = os.path.join(OUT, "voice.wav")
    sh("ffmpeg", "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", listf, voice)
    # Video: frames piped to ffmpeg.
    silent = os.path.join(OUT, "video.mp4")
    enc = subprocess.Popen(["ffmpeg", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS),
                            "-i", "-", "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-pix_fmt", "yuv420p", silent], stdin=subprocess.PIPE)
    cap_font = font(38, bold=False)
    for k, (s, _, T) in enumerate(plan):
        caps = captions(s["voiceover"], T)
        for n in range(int(T * FPS)):
            t = n / FPS
            scene = Image.new("RGB", (W, H), BG)
            DRAW[k](scene, ImageDraw.Draw(scene), t, T)
            # Shrink the scene into the area above the caption band, so captions never cover it.
            img = Image.new("RGB", (W, H), BG)
            img.paste(scene.resize((int(W * SCALE), int(H * SCALE)), Image.LANCZOS), (int(W * (1 - SCALE) / 2), 8))
            d = ImageDraw.Draw(img)
            for a, b, txt in caps:
                if a <= t < b:
                    lines = wrap(d, txt, cap_font, 1500)
                    y0 = H - 30 - 52 * len(lines)
                    d.rectangle((0, int(H * SCALE) + 14, W, H), fill=(0, 0, 0))
                    for j, line in enumerate(lines):
                        center(d, y0 + j * 52, line, cap_font, TEXT)
            fade = min(1.0, t / 0.35, (T - t) / 0.35)  # dip to black between scenes
            if fade < 1:
                img = Image.blend(Image.new("RGB", (W, H), (0, 0, 0)), img, max(0.0, fade))
            enc.stdin.write(img.tobytes())
    enc.stdin.close()
    enc.wait()
    final = os.path.join(OUT, "ci-once.mp4")
    sh("ffmpeg", "-y", "-v", "error", "-i", silent, "-i", voice, "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-shortest", final)
    print(final)

if __name__ == "__main__":
    main()
