# -*- coding: utf-8 -*-
"""개념 그림(docs/viz/*.svg)을 그리는 작은 도구. 글은 [[파랑]], <<빨강>>, ((회색)) 로 꾸민다."""
import re, html
BLUE, RED, TXT, SUB, LINE = "#2F4F7F", "#A23B2E", "#262625", "#62625E", "#D2D2CD"
SOFT, RSOFT, GRAY, WHITE = "#ECEEF1", "#F8EEEB", "#F5F5F3", "#FFFFFF"
W = 480
WARN = []

def cw(c):
    o = ord(c)
    if c == " ": return .32
    if c in "‘’“”'\".,·:;!|()[]「」": return .45
    if 0x1100 <= o <= 0x11FF or 0x2460 <= o <= 0x24FF or o >= 0x3000: return .97
    if c in "→←↔○✕✓…": return 1.0
    if c.isupper() or c.isdigit(): return .66
    return .56

def segs(s):
    out, pat = [], re.compile(r"\[\[(.+?)\]\]|<<(.+?)>>|\(\((.+?)\)\)")
    i = 0
    for m in pat.finditer(s):
        if m.start() > i: out.append((s[i:m.start()], ""))
        k = 0 if m.group(1) is not None else 1 if m.group(2) is not None else 2
        out.append((m.group(k + 1), "brs"[k])); i = m.end()
    if i < len(s): out.append((s[i:], ""))
    return out

def width(s, size): return sum(cw(c) for t, _ in segs(s) for c in t) * size

def wrap(s, size, w):
    """낱말 단위 줄바꿈(꾸밈은 글자마다 붙여 두었다가 다시 묶는다)"""
    lines = []
    for para in s.split("\n"):
        chars = [(c, k) for t, k in segs(para) for c in t]
        words, cur = [], []
        for c in chars:
            if c[0] == " ": words.append(cur); cur = []
            else: cur.append(c)
        words.append(cur)
        line, lw = [], 0
        for wd in words:
            ww = sum(cw(c) for c, _ in wd) * size
            if line and lw + .32 * size + ww > w: lines.append(line); line, lw = [], 0
            if line:
                k = line[-1][1] if wd and line[-1][1] == wd[0][1] else ""
                line.append((" ", k)); lw += .32 * size
            line += wd; lw += ww
            if lw > w + 1: WARN.append((para, round(lw), round(w)))
        lines.append(line)
    return lines

class Svg:
    def __init__(s, name): s.name, s.o, s.b = name, [], 0
    def raw(s, x, bottom=0): s.o.append(x); s.b = max(s.b, bottom)
    def rect(s, x, y, w, h, fill=WHITE, stroke=LINE, rx=8, sw=1.2, dash=""):
        s.raw(f'<rect x="{x:g}" y="{y:g}" width="{w:g}" height="{h:g}" rx="{rx}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}"' + (f' stroke-dasharray="{dash}"' if dash else "") + "/>", y + h)
    def line(s, x1, y1, x2, y2, c=LINE, sw=1.4, dash=""):
        s.raw(f'<line x1="{x1:g}" y1="{y1:g}" x2="{x2:g}" y2="{y2:g}" stroke="{c}" stroke-width="{sw}"' + (f' stroke-dasharray="{dash}"' if dash else "") + "/>", max(y1, y2))
    def path(s, d, c=BLUE, sw=2, fill="none", b=0): s.raw(f'<path d="{d}" fill="{fill}" stroke="{c}" stroke-width="{sw}" stroke-linecap="round" stroke-linejoin="round"/>', b)
    def circle(s, x, y, r, fill=WHITE, stroke=LINE, sw=1.4): s.raw(f'<circle cx="{x:g}" cy="{y:g}" r="{r:g}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}"/>', y + r)
    def arrow(s, x1, y1, x2, y2, c=BLUE, sw=2):
        import math
        a = math.atan2(y2 - y1, x2 - x1); L = 8
        s.line(x1, y1, x2 - 3 * math.cos(a), y2 - 3 * math.sin(a), c, sw)
        p = [(x2, y2)] + [(x2 - L * math.cos(a + d), y2 - L * math.sin(a + d)) for d in (.5, -.5)]
        s.raw('<polygon points="' + " ".join(f"{px:.1f},{py:.1f}" for px, py in p) + f'" fill="{c}"/>', y2)
    def _line(s, x, y, line, size, color, bold, anchor):
        col = {"b": BLUE, "r": RED, "s": SUB}; out = []; i = 0
        while i < len(line):
            j = i
            while j < len(line) and line[j][1] == line[i][1]: j += 1
            t = html.escape("".join(c for c, _ in line[i:j]), quote=False); k = line[i][1]
            out.append(f'<tspan fill="{col[k]}"' + (' font-weight="700"' if k in "br" else "") + f">{t}</tspan>" if k else t); i = j
        s.raw(f'<text x="{x:g}" y="{y:g}" font-size="{size}" fill="{color}"' + (' font-weight="700"' if bold else "") + (f' text-anchor="{anchor}"' if anchor != "start" else "") + f' xml:space="preserve">{"".join(out)}</text>', y + size * .35)
    def text(s, x, y, t, size=17, color=TXT, bold=False, anchor="start", w=None, lh=1.45):
        """y = 첫 줄 글자의 위쪽. 돌려주는 값 = 마지막 줄 아래"""
        if w is None: w = (W - x - 6) if anchor == "start" else (2 * min(x, W - x) - 8) if anchor == "middle" else x - 6
        ls = wrap(t, size, w)
        for ln in ls: s._line(x, y + size * .88 + (lh - 1) * size / 2, ln, size, color, bold, anchor); y += size * lh
        return y
    def th(s, t, size, w, lh=1.45): return len(wrap(t, size, w)) * size * lh
    def card(s, x, y, w, head="", body="", fill=WHITE, stroke=LINE, hc=BLUE, size=17, hs=17, pad=12, anchor="start", h=None):
        iw = w - 2 * pad; hh = s.th(head, hs, iw) if head else 0; bh = s.th(body, size, iw) if body else 0
        H = hh + bh + (4 if head and body else 0) + 2 * pad - 2
        if h is None: h = H
        elif H > h + 1: WARN.append((s.name, "card", head, round(H), h))
        s.rect(x, y, w, h, fill, stroke); tx = x + pad if anchor == "start" else x + w / 2; yy = y + pad - 1
        if head: yy = s.text(tx, yy, head, hs, hc, True, anchor, iw) + 4
        if body: s.text(tx, yy, body, size, TXT, False, anchor, iw)
        return y + h
    def hcard(s, w, head="", body="", size=17, hs=17, pad=12):
        iw = w - 2 * pad
        return (s.th(head, hs, iw) if head else 0) + (s.th(body, size, iw) if body else 0) + (4 if head and body else 0) + 2 * pad - 2
    def cols(s, y, items, gap=10, x=6, w=W - 12, **k):
        """나란한 칸. items = [(머리, 글, {꾸밈})]"""
        n = len(items); cwid = (w - gap * (n - 1)) / n
        hk = {a: k[a] for a in ("size", "hs", "pad") if a in k}
        h = max(s.hcard(cwid, i[0], i[1], **hk) for i in items)
        for j, i in enumerate(items): s.card(x + j * (cwid + gap), y, cwid, i[0], i[1], h=h, **{**k, **(i[2] if len(i) > 2 else {})})
        return y + h
    def rows(s, y, items, lw=96, gap=8, size=17, x=6, w=W - 12, pad=10, lc=BLUE, lf=SOFT):
        """왼쪽 이름표 + 오른쪽 사례. items = [(이름, 글)]"""
        for it in items:
            o = it[2] if len(it) > 2 else {}
            iw = w - lw - 2 * pad - 4
            h = max(s.th(it[1], size, iw), s.th(it[0], 17, lw - 10)) + 2 * pad - 2
            s.rect(x, y, w, h, WHITE, o.get("stroke", LINE))
            s.raw(f'<path d="M{x+8:g} {y:g}H{x+lw:g}V{y+h:g}H{x+8:g}a8 8 0 0 1 -8 -8V{y+8:g}a8 8 0 0 1 8 -8z" fill="{o.get("lf", lf)}"/>', y + h)
            lh = s.th(it[0], 17, lw - 10)
            s.text(x + lw / 2, y + (h - lh) / 2, it[0], 17, o.get("lc", lc), True, "middle", lw - 10)
            bh = s.th(it[1], size, iw)
            s.text(x + lw + pad + 2, y + (h - bh) / 2, it[1], size, w=iw)
            y += h + gap
        return y - gap
    def flow(s, y, items, gap=24, x=6, w=W - 12, **k):
        y2 = s.cols(y, items, gap, x, w, **k); n = len(items); cwid = (w - gap * (n - 1)) / n
        for j in range(n - 1): a = x + (j + 1) * cwid + j * gap; s.arrow(a + 3, (y + y2) / 2, a + gap - 3, (y + y2) / 2)
        return y2
    def down(s, y, x=W / 2, L=20, c=BLUE): s.arrow(x, y + 3, x, y + L, c); return y + L + 4
    def person(s, x, y, c=BLUE, r=1.0, fill=WHITE):
        """머리 꼭대기 y, 키 58*r"""
        s.circle(x, y + 13 * r, 12 * r, fill, c, 2)
        s.path(f"M{x-20*r:g} {y+58*r:g}c0 -{34*r:g} {40*r:g} -{34*r:g} {40*r:g} 0z", c, 2, fill, y + 58 * r)
    def bubble(s, x, y, w, t, tail="l", size=17, fill=WHITE, stroke=BLUE, ty=None, color=TXT):
        h = s.th(t, size, w - 22) + 16
        s.rect(x, y, w, h, fill, stroke, 12, 1.5)
        m = ty if ty is not None else y + min(h / 2, 24)
        if tail == "l": d = f"M{x+.5:g} {m-7:g}L{x-11:g} {m+3:g}L{x+.5:g} {m+7:g}"
        elif tail == "r": d = f"M{x+w-.5:g} {m-7:g}L{x+w+11:g} {m+3:g}L{x+w-.5:g} {m+7:g}"
        else: d = ""
        if d: s.path(d, stroke, 1.5, fill)
        s.text(x + 11, y + 7, t, size, color, w=w - 22)
        return y + h
    def tag(s, x, y, t, fill=BLUE, color=WHITE, size=16, anchor="start"):
        w = width(t, size) + 18; x0 = x if anchor == "start" else x - w / 2 if anchor == "middle" else x - w
        s.rect(x0, y, w, size * 1.65, fill, fill, 13)
        s.text(x0 + w / 2, y + size * .1, t, size, color, True, "middle", w)
        return x0 + w
    def mark(s, x, y, ok=True, r=11):
        if ok: s.circle(x, y, r * .8, "none", BLUE, 2.6)
        else: s.path(f"M{x-r*.7:g} {y-r*.7:g}L{x+r*.7:g} {y+r*.7:g}M{x+r*.7:g} {y-r*.7:g}L{x-r*.7:g} {y+r*.7:g}", RED, 2.8, b=y + r)
    def okno(s, y, items, gap=8, size=17):
        """○/✕ 줄"""
        for ok, t in items:
            h = s.th(t, size, W - 12 - 56) + 18
            s.rect(6, y, W - 12, h, WHITE if ok else RSOFT, LINE if ok else "#E3C9C3"); s.mark(28, y + h / 2, ok)
            s.text(50, y + 9, t, size, w=W - 12 - 56); y += h + gap
        return y - gap
    def out(s, title):
        h = int(s.b + 7)
        return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {h}" width="{W}" height="{h}" role="img" font-family="Pretendard,\'Noto Sans KR\',\'Apple SD Gothic Neo\',\'Malgun Gothic\',sans-serif">'
                f"<title>{html.escape(title)}</title><rect width=\"{W}\" height=\"{h}\" fill=\"#fff\"/>" + "".join(s.o) + "</svg>"), h
