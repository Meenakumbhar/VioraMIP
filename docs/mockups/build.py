"""Generate rough mockups (HTML) for every page, then render PNGs with headless Chrome.

Usage:  python mockups/build.py            (writes mockups/src/*.html and mockups/*.png)
Copy is draft text adapted from the business files; image areas are hatched placeholders.
"""
import pathlib, re, subprocess, sys
from PIL import Image

ROOT = pathlib.Path(__file__).parent
SRC = ROOT / "src"
CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"

SERVICES = [
    ("A", "Newspaper, editorial & publication design", "Pagination, editorial pages, supplements, magazines, books and annual reports.", "▦"),
    ("B", "Creative design", "Ad and social creative, presentations, illustration, concepts and packaging.", "✦"),
    ("C", "Print, marketing & production", "Flyers, posters, stationery, direct mail and print-ready artwork.", "⎙"),
    ("D", "Digital design", "Web banners, email campaigns, infographics and digital editions.", "◫"),
    ("E", "Branding & corporate communications", "Brand applications, company profiles, pitch decks and reports.", "◆"),
    ("F", "Specialist & personal stationery", "Memorial booklets, order of service, wedding stationery and retouching.", "❦"),
    ("G", "White-label design & outsourcing", "Production under your brand for agencies, publishers and printers.", "◐"),
]
INDUSTRIES = ["Newspaper publishers", "Magazine publishers", "Commercial printers", "Book & specialist publishers",
              "Creative & marketing agencies", "Corporate & in-house teams", "Funeral directors & memorial providers",
              "Brands & organisations"]
STEPS = [("Discover", "Your publication, brand, formats, volume and deadlines."),
         ("Scope", "Deliverables, turnaround, file specs, review stages and terms."),
         ("Design", "Artwork built from your content, references and templates."),
         ("Review", "Proofs, agreed revision rounds and final approval."),
         ("Handover", "Approved files in print-ready or digital formats.")]
MODELS = [("Project-based", "Defined assignments with agreed deliverables, milestones and fees."),
          ("Monthly design support", "Recurring capacity for regular publications and ongoing needs."),
          ("Overflow & urgent", "Extra capacity for peaks, absences, special editions and tight deadlines."),
          ("Dedicated / white-label", "An ongoing team scoped to your volume, workflow and service standards.")]
REGIONS = ["North America", "United Kingdom & Ireland", "Europe", "Asia-Pacific", "Middle East"]


# ---------------------------------------------------------------- shared pieces
SMALL = {"a", "an", "and", "as", "at", "but", "by", "for", "in", "nor", "of", "on", "or", "per", "the", "to", "via", "vs"}


def title_case(text):
    """Chicago-style title case: capitalise words except short connectives (not first/last); hyphen parts too."""
    words = text.split(" ")
    def cap(w, edge):
        if not w or any(c.isupper() for c in w[1:]) or any(c.isdigit() for c in w):
            return w  # leave acronyms, numbers and codes (JOB-0142, 24pp) untouched
        core = w.strip("“”\"'.,:;!?—()")
        if core.lower() in SMALL and not edge:
            return w.lower()
        return "-".join(x[:1].upper() + x[1:] for x in w.split("-"))
    return " ".join(cap(w, i == 0 or i == len(words) - 1 or words[i - 1][-1:] in ".:?!—") for i, w in enumerate(words))


HEADING = re.compile(r'(<(h[1-4])\b[^>]*>|<(?:div|span|p)[^>]*class="(?:display|h1|h2|h3|h4)\b[^"]*"[^>]*>)(.*?)(</(?:h[1-4]|div|span|p)>)', re.S)


def titlecase_headings(html):
    def fix(m):
        inner = re.sub(r">([^<]+)<", lambda t: ">" + title_case(t.group(1)) + "<", ">" + m.group(3) + "<")[1:-1]
        return m.group(1) + inner + m.group(4)
    return HEADING.sub(fix, html)


def page(title, body, mobile=False):
    body = titlecase_headings(body)
    cls = ' class="mob" style="width:390px;overflow:hidden"' if mobile else ""
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><title>{title}</title>
<link rel="stylesheet" href="style.css"></head><body{cls}>{body}</body></html>"""


def label(name, note):
    return f'<div class="label">{name}<span>{note}</span></div>'


def logo():
    return '<div class="logo"><div class="mark"></div><div><small>Viora</small><b>Memories in Prints</b></div></div>'


def header(dark=True, active=""):
    items = [("Services", True), ("White-label", False), ("Industries", False), ("How we work", False), ("About", False)]
    nav = "".join(f'<span class="{"dd" if dd else ""}" style="{"text-decoration:underline;text-underline-offset:6px" if n == active else ""}">{n}</span>' for n, dd in items)
    login = "b-out"
    cta = "b-accent" if dark else "b-primary"
    return f"""<header class="hdr {'dark' if dark else ''}"><div class="wrap">{logo()}
<nav class="nav">{nav}</nav>
<div class="row" style="gap:10px;margin-left:16px{';' if dark else ''}"><a class="btn sm {login}"{' style="border-color:rgba(255,255,255,.45);color:#fff"' if dark else ''}>Client login</a><a class="btn sm {cta}">Request a quote</a></div>
</div></header>"""


def mob_header():
    return f"""<header class="hdr dark"><div class="wrap" style="justify-content:space-between">{logo()}
<div class="row" style="gap:12px"><span class="chip" style="height:34px;background:transparent;color:#fff;border-color:rgba(255,255,255,.4)">Client login</span><span style="font-size:26px">☰</span></div></div></header>"""


def footer():
    svc = "".join(f"<li>{s[1].split(',')[0].split(' &')[0]}</li>" for s in SERVICES)
    return f"""<footer class="ftr"><div class="wrap">
<div class="g g12" style="gap:40px"><div class="c4">{logo()}<p class="small" style="color:var(--s3);margin-top:18px;max-width:34ch">Global creative design and white-label production partner for publishers, printers, agencies and brands.</p>
<div class="row" style="margin-top:22px;gap:10px"><a class="btn sm b-accent">Request a quote</a><a class="btn sm b-out" style="border-color:rgba(255,255,255,.4);color:#fff">Client login</a></div></div>
<div class="c3"><h5>Services</h5><ul>{svc}</ul></div>
<div class="c2" style="grid-column:span 2"><h5>Company</h5><ul><li>About</li><li>How we work</li><li>Industries</li><li>White-label</li></ul></div>
<div class="c3"><h5>Contact</h5><ul><li>hello@vioramemoriesinprints.com</li><li>Reply within 24 hours</li><li style="color:var(--s3)">India-based hub · serving NA, UK &amp; IE, EU, APAC, ME</li></ul></div></div>
<div class="legal"><span>© Viora Memories In Prints Pvt Ltd</span><span>Privacy · Terms · Cookies</span></div></div></footer>"""


def cta_band():
    return f"""<section class="sec t-navy"><div class="wrap g g12" style="align-items:center">
<div class="c7"><div class="folio">Partner with us</div><h2 class="h2">More creative capacity. Less operational pressure.</h2>
<p class="lead muted" style="margin:20px 0 32px">Tell us about your publication, campaign or workload. We'll come back with a clear scope and quote.</p>
<div class="row"><a class="btn b-accent">Request a quote</a><span class="muted small">or email hello@vioramemoriesinprints.com</span></div></div>
<div class="c5 card"><div class="h4" style="margin-bottom:12px">What to expect</div><ul class="check">
<li>Reply within 24 hours</li><li>NDA available for every engagement</li><li>Scope, turnaround and revisions agreed up front</li><li>Collaboration across your time zone</li></ul></div></div></section>"""


def spread():
    col = lambda extra="": f'<div class="col">{extra}{"<div class=ln></div>" * 9}</div>'
    pg1 = f'<div class="pg"><div class="mast"></div><div class="hl" style="width:80%"></div><div class="hl" style="width:55%"></div><div class="img" style="height:90px"></div><div class="cols">{col()}{col()}{col()}</div></div>'
    pg2 = f'<div class="pg"><div class="hl" style="width:65%"></div><div class="cols">{col("<div class=img></div>")}{col()}{col("<div class=ad>AD 3×4</div>")}</div><div class="ad" style="height:70px">FULL-WIDTH ADVERT</div></div>'
    tiles = '<div class="tiles"><div style="background:#3478C8"></div><div style="background:#F4F6F8"></div><div style="background:#fff"></div></div>'
    return f'<div><div class="spread" style="height:440px">{pg1}{pg2}</div></div>'


def svc_img(letter, h=200):
    """Small CSS illustration per service category; a real sample photo replaces it at build time."""
    L = lambda n: "<div class=ln></div>" * n
    art = {
        "A": f'<div class="sheet" style="left:12%;top:14%;width:36%;height:78%"><div class="bar"></div><div class="blk" style="height:34%"></div>{L(7)}</div>'
             f'<div class="sheet" style="left:52%;top:10%;width:36%;height:78%"><div class="ln" style="width:70%;height:7px;background:#14243A"></div>{L(5)}<div class="blk" style="height:22%"></div>{L(4)}</div>',
        "B": "".join(f'<div class="a" style="left:{10 + (i % 3) * 28}%;top:{12 + (i // 3) * 40}%;width:24%;height:34%;background:{c}"></div>'
                     for i, c in enumerate(["#14243A", "#3478C8", "#BFD3EC", "#3478C8", "#fff", "#14243A"])),
        "C": f'<div class="sheet" style="left:14%;top:10%;width:34%;height:82%;transform:rotate(-4deg)"><div class="blk" style="height:45%"></div><div class="ln" style="height:9px;width:80%;background:#14243A"></div>{L(4)}</div>'
             '<div class="sheet" style="left:54%;top:30%;width:32%;height:28%;transform:rotate(3deg)"><div class="ln" style="width:50%;height:6px;background:#14243A"></div><div class="ln"></div><div class="ln" style="width:60%"></div></div>'
             '<div class="sheet" style="left:58%;top:64%;width:28%;height:24%;transform:rotate(-2deg)"><div class="ln" style="width:40%;background:#3478C8"></div><div class="ln"></div></div>',
        "D": f'<div class="sheet" style="left:8%;top:12%;width:58%;height:74%;padding:0;overflow:hidden"><div style="height:14px;background:#DCE2E9"></div><div class="blk" style="height:40%;margin:8px"></div><div style="padding:0 8px;display:flex;flex-direction:column;gap:5px">{L(3)}</div></div>'
             f'<div class="sheet" style="left:62%;top:26%;width:30%;height:64%"><div class="bar" style="background:#3478C8"></div>{L(3)}<div class="blk" style="height:26%"></div>{L(2)}</div>',
        "E": '<div class="a" style="left:10%;top:14%;width:34%;height:72%;background:#14243A;display:grid;place-items:center;color:#fff;font:700 34px var(--sans)">Aa</div>'
             '<div class="a" style="left:50%;top:14%;width:40%;height:22%;background:#fff;border:1px solid #DCE2E9;display:grid;place-items:center"><div style="width:22px;height:22px;border-radius:50%;border:5px solid #3478C8"></div></div>'
             + "".join(f'<div class="a" style="left:{50 + i * 10.5}%;top:42%;width:9%;height:44%;background:{c};border:1px solid #DCE2E9"></div>' for i, c in enumerate(["#14243A", "#3478C8", "#F4F6F8", "#222B36"])),
        "F": f'<div class="sheet" style="left:22%;top:10%;width:28%;height:80%;align-items:center;border-radius:3px 0 0 3px"><div style="width:46px;height:56px;border-radius:50%;background:linear-gradient(135deg,#DCE2E9,#B4C3D2);margin:6px 0"></div><div class="ln" style="width:70%;height:6px;background:#14243A"></div><div class="ln" style="width:50%"></div><div class="ln" style="width:60%"></div></div>'
             f'<div class="sheet" style="left:50%;top:10%;width:28%;height:80%;border-radius:0 3px 3px 0">{L(8)}</div>',
        "G": f'<div class="sheet" style="left:14%;top:16%;width:42%;height:72%;opacity:.55">{L(8)}</div>'
             f'<div class="sheet" style="left:34%;top:10%;width:42%;height:78%"><div class="a" style="position:static;height:16px;width:50%;background:#F4F6F8;border:1px dashed #3478C8;font:600 8px/14px var(--sans);color:#14243A;text-align:center">YOUR LOGO</div><div class="blk" style="height:26%"></div>{L(5)}</div>',
    }[letter]
    return f'<div class="art" style="height:{h}px">{art}<span class="cap">Sample image</span></div>'


def hero(folio, title, lead, visual=None, ctas=True, crumb=None, cls="h1"):
    vis = f'<div class="c5">{visual}</div>' if visual else ""
    span = "c7" if visual else "c8"
    cr = f'<div class="small muted" style="margin-bottom:22px">{crumb}</div>' if crumb else ""
    btns = '<div class="row" style="margin-top:34px"><a class="btn b-accent">Request a quote</a><a class="btn b-out arrow">Explore services</a></div>' if ctas else ""
    return f"""<section class="sec t-navy" style="padding:88px 0 96px"><div class="wrap g g12" style="align-items:center">
<div class="{span}">{cr}<div class="folio">{folio}</div><h1 class="{cls}">{title}</h1><div class="feather"></div>
<p class="lead muted">{lead}</p>{btns}</div>{vis}</div></section>"""


def sec_head(folio, title, lead="", link=""):
    lk = f'<a class="b-ghost btn arrow" style="height:auto">{link}</a>' if link else ""
    ld = f'<p class="lead muted" style="margin-top:16px">{lead}</p>' if lead else ""
    return f'<div class="sec-head" style="display:flex;justify-content:space-between;align-items:flex-end;gap:24px;margin-bottom:56px"><div><div class="folio">{folio}</div><h2 class="h2">{title}</h2>{ld}</div>{lk}</div>'


def faq(qs):
    rows = "".join(f'<div style="display:flex;justify-content:space-between;padding:22px 0;border-bottom:1px solid var(--s2)"><span class="h4">{q}</span><span style="font-size:22px;color:var(--s6)">+</span></div>' for q in qs)
    return f'<section class="sec t-white"><div class="wrap" style="max-width:860px">{sec_head("FAQ", "Questions, answered")}{rows}</div></section>'


def timeline():
    st = "".join(f'<div class="st"><div class="dot">{i}</div><div class="h4">{n}</div><p class="small muted" style="margin-top:6px">{d}</p></div>' for i, (n, d) in enumerate(STEPS, 1))
    return f'<div class="tl">{st}</div>'


def models():
    return "".join(f'<div class="card"><div class="tag" style="margin-bottom:16px">Model 0{i}</div><div class="h3">{n}</div><p class="small muted" style="margin:10px 0 20px">{d}</p><a class="b-ghost btn sm arrow">Discuss this model</a></div>' for i, (n, d) in enumerate(MODELS, 1))


def audience_strip():
    chips = "".join(f'<span class="chip">{i}</span>' for i in INDUSTRIES)
    return f'<section class="t-navy" style="padding:0 0 64px"><div class="wrap"><hr class="rule" style="margin-bottom:28px"><div class="row" style="gap:10px"><span class="folio" style="margin:0 12px 0 0;color:var(--s3)">Serving —</span>{chips}</div></div></section>'


# ---------------------------------------------------------------- public pages
def home(mobile=False):
    pillars = [("Global design partner", "Remote creative support across markets, industries and time zones."),
               ("White-label capability", "Work delivered under your brand and your agreed service standards."),
               ("Flexible engagement", "Project-based, recurring, overflow and deadline-led support.")]
    pil = "".join(f'<div class="pillar"><div class="n">0{i}</div><div class="h3">{t}</div><p class="muted" style="margin-top:10px">{d}</p></div>' for i, (t, d) in enumerate(pillars, 1))
    sv = SERVICES
    card = lambda s, span, wide=False: f'<div class="card {span}" style="padding:16px 16px 28px">{svc_img(s[0], 220 if wide else 170)}<div style="padding:20px 12px 0">{"<span class=tag>Our specialism</span><br><br>" if wide else ""}<div class="h3">{s[0]}. {s[1]}</div><p class="muted small" style="margin:10px 0 18px">{s[2]}</p><a class="b-ghost btn sm arrow">Explore</a></div></div>'
    bento = card(sv[0], "c8", True) + card(sv[1], "c4") + card(sv[2], "c4") + card(sv[3], "c4") + card(sv[4], "c4") + card(sv[5], "c6") + card(sv[6], "c6")
    reg = "".join(f'<li style="display:flex;justify-content:space-between"><span class="h4" style="font-weight:500">{r}</span><span class="muted small">Remote · flexible hours</span></li>' for r in REGIONS)
    body = (label("01 · HOME", "vioramemoriesinprints.com/  ·  desktop 1440") if not mobile else label("10 · HOME — MOBILE", "390px wide · same sections stacked")) + \
        (mob_header() if mobile else header()) + \
        hero("Global creative design & white-label production", "Your global white-label design & creative production partner.",
             "Dependable design capacity for publishers, printers, agencies and brands worldwide — from a single brief to an ongoing partnership.",
             visual=spread(), cls="display") + \
        (audience_strip() if not mobile else '<section class="t-navy" style="padding:0 0 48px"><div class="wrap row" style="gap:8px">' + "".join(f'<span class="chip">{i}</span>' for i in INDUSTRIES[:5]) + '<span class="chip">+3 more</span></div></section>') + \
        f'<section class="sec t-white"><div class="wrap">{sec_head("01 — Our proposition", "One creative partner. A connected design ecosystem.")}<div class="g g3">{pil}</div></div></section>' + \
        f'<section class="sec t-paper"><div class="wrap">{sec_head("02 — Services", "Creative design across formats and industries", link="All services")}<div class="g g12" style="gap:24px">{bento}</div></div></section>' + \
        f"""<section class="sec t-navy"><div class="wrap g g12" style="align-items:center"><div class="c6"><div class="folio">03 — White-label</div><h2 class="h2">Your brand in front. Our creative team behind it.</h2>
<p class="lead muted" style="margin:20px 0 28px">A discreet design partner for agencies, publishers and print providers. Your client relationship stays yours.</p>
<div class="row" style="gap:10px;margin-bottom:32px"><span class="chip">Confidential</span><span class="chip">Flexible</span><span class="chip">Scalable</span></div><a class="btn b-accent arrow">Explore white-label</a></div>
<div class="c6 card"><div class="folio" style="color:var(--s3)">Who we support</div><ul class="list">{"".join(f"<li>{x}</li>" for x in ["Newspaper and magazine publishers","Commercial printers and print management","Creative, marketing and advertising agencies","Corporate communications and in-house teams","Specialist publishers and independent media"])}</ul>
<p class="small" style="margin-top:18px;color:#fff;font-weight:600">No need to recruit for every peak in workload.</p></div></div></section>""" + \
        f'<section class="sec t-white"><div class="wrap">{sec_head("04 — How we work", "A simple, collaborative delivery model", link="How we work")}{timeline()}</div></section>' + \
        f'<section class="sec t-paper"><div class="wrap">{sec_head("05 — Engagement", "Flexible ways to work together")}<div class="g g4" style="gap:20px">{models()}</div><p class="small muted" style="margin-top:28px;padding-top:20px;border-top:1px solid var(--s2)">Scope, turnaround and revision allowance agreed before work begins · Transparent quotes based on volume, complexity and frequency · Printing and fulfilment not included unless agreed</p></div></section>' + \
        f'<section class="sec t-white"><div class="wrap g g12" style="align-items:start"><div class="c5"><div class="folio">06 — Global delivery</div><h2 class="h2">Worldwide reach. One connected team.</h2><p class="muted" style="margin-top:18px">An India-based creative hub working to your schedule across time zones.</p></div><div class="c7"><ul class="list">{reg}</ul></div></div></section>' + \
        f'<section class="sec t-paper"><div class="wrap">{sec_head("07 — Proof", "Trusted by production teams", "Shown once testimonials and anonymised samples are approved.")}<div class="g g3">' + "".join('<div class="card"><p style="font-family:var(--serif);font-size:22px;line-height:1.35">“Testimonial quote placeholder — two or three lines about reliability and turnaround.”</p><p class="small muted" style="margin-top:18px">Name · Role · Publisher, UK</p></div>' for _ in range(3)) + '</div></div></section>' + \
        faq(["How is pricing calculated?", "Can you work under our brand and NDA?", "Which file formats do you deliver?", "Is printing included?", "How do you handle time zones?", "How many revisions are included?"]) + \
        cta_band() + footer()
    return page("Home", body, mobile)


def services():
    jump = "".join(f'<span class="chip">{s[0]} · {s[1].split(",")[0].split(" &")[0]}</span>' for s in SERVICES)
    blocks = ""
    for i, s in enumerate(SERVICES[:6]):
        theme = "t-white" if i % 2 == 0 else "t-paper"
        items = "".join(f"<li>{x}</li>" for x in ["Deliverable one", "Deliverable two", "Deliverable three", "Deliverable four", "Deliverable five", "Deliverable six"])
        blocks += f'<section class="sec sm {theme}"><div class="wrap g g12"><div class="c5"><div class="folio">{s[0]} — Service</div><h2 class="h2" style="font-size:38px">{s[1]}</h2><p class="muted" style="margin:16px 0 24px">{s[2]}</p><a class="b-ghost btn arrow" style="height:auto">Explore {s[1].split(",")[0].split(" &")[0].lower()}</a></div><div class="c7">{svc_img(s[0], 240)}<ul class="list" style="columns:2;column-gap:32px;margin-top:20px">{items}</ul></div></div></section>'
    body = label("02 · SERVICES OVERVIEW", "/services") + header(active="Services") + \
        hero("Services", "Design services across print, digital and publishing.", "Seven service areas, one partner — delivered remotely in your formats, to your deadlines.") + \
        f'<div style="background:#fff;border-bottom:1px solid var(--s2);padding:18px 0;position:relative"><div class="wrap row" style="gap:10px"><span class="xs muted" style="font-weight:600;letter-spacing:.1em">JUMP TO</span>{jump}</div></div>' + \
        blocks + f'<section class="sec sm t-navy"><div class="wrap row" style="justify-content:space-between"><div><div class="folio">G — White-label</div><h2 class="h2" style="font-size:38px">Need it under your brand?</h2></div><a class="btn b-accent arrow">See white-label</a></div></section>' + cta_band() + footer()
    return page("Services", body)


def service_detail():
    groups = [("Newspapers", ["Layout & page composition", "Pagination", "Editorial pages", "Supplements & special editions", "Advertising layouts"]),
              ("Magazines & periodicals", ["Magazine layout & design", "Newsletters", "Digital editions"]),
              ("Books & reports", ["Books & directories", "Annual reports", "Brochures & catalogues"])]
    gcols = "".join(f'<div><div class="h4" style="margin-bottom:8px">{g}</div><ul class="list">{"".join(f"<li>{x}</li>" for x in xs)}</ul></div>' for g, xs in groups)
    rel = "".join(f'<div class="card" style="padding:16px 16px 28px">{svc_img(s[0], 170)}<div style="padding:20px 12px 0"><div class="h3">{s[1]}</div><p class="small muted" style="margin:10px 0 16px">{s[2]}</p><a class="b-ghost btn sm arrow">Explore</a></div></div>' for s in [SERVICES[2], SERVICES[3], SERVICES[6]])
    fmts = "".join(f'<div class="card" style="padding:24px"><div class="h4">{a}</div><p class="small muted" style="margin-top:6px">{b}</p></div>' for a, b in [("Print-ready PDF", "PDF/X to your printer's spec"), ("Packaged source", "InDesign / Illustrator packages"), ("Digital", "PNG, JPG, SVG, interactive PDF"), ("Your templates", "Built to your style guide")])
    body = label("03 · SERVICE DETAIL (template ×6)", "/services/publication-design") + header(active="Services") + \
        hero("A — Our specialism", "Newspaper, editorial & publication design.", "Daily and weekly pagination, editorial pages and publication design — built to your style guide and your press deadlines.",
             visual=svc_img("A", 360), crumb="Home / Services / Publication design") + \
        f'<section class="sec t-white"><div class="wrap">{sec_head("What we design", "Everything a publication needs, page by page")}<div class="g g3">{gcols}</div></div></section>' + \
        f'<section class="sec sm t-paper"><div class="wrap">{sec_head("Who it is for", "Built for production teams")}<div class="row" style="gap:10px">' + "".join(f'<span class="chip">{i}</span>' for i in INDUSTRIES[:4]) + '</div></div></section>' + \
        f'<section class="sec t-white"><div class="wrap">{sec_head("How it works", "From brief to press-ready in five steps")}{timeline()}</div></section>' + \
        f'<section class="sec sm t-paper"><div class="wrap">{sec_head("Formats & handover", "Files delivered the way your workflow needs them")}<div class="g g4" style="gap:20px">{fmts}</div></div></section>' + \
        f'<section class="sec t-white"><div class="wrap">{sec_head("Related services", "Often paired with")}<div class="g g3">{rel}</div></div></section>' + \
        faq(["Can you follow our existing style guide?", "What turnaround can you support for daily titles?", "Which software do you work in?"]) + cta_band() + footer()
    return page("Service detail", body)


def white_label():
    pil = [("Confidential", "NDA on every engagement; no Viora branding on any file."), ("Your brand", "Work delivered to your service standards and templates."), ("Your client relationship", "You stay the face to your customer — we stay behind you.")]
    p = "".join(f'<div class="pillar"><div class="n">0{i}</div><div class="h3">{t}</div><p class="muted" style="margin-top:10px">{d}</p></div>' for i, (t, d) in enumerate(pil, 1))
    rows = "".join(f'<div style="display:grid;grid-template-columns:80px 1fr 1fr;padding:22px 0;border-bottom:1px solid var(--s2);align-items:center"><span style="font-family:var(--serif);font-size:28px;color:var(--plum)">0{i}</span><span class="h3">{a}</span><span class="muted">{b}</span></div>' for i, (a, b) in enumerate([("Newspaper & magazine publishers", "Overflow pagination and special editions"), ("Commercial printers", "Prepress and design overflow for print customers"), ("Agencies", "Production scale behind your creative team"), ("Corporate communications", "Reports, decks and collateral on demand"), ("Specialist publishers", "Books, directories and independent media")], 1))
    body = label("04 · WHITE-LABEL", "/white-label") + header(active="White-label") + \
        hero("White-label design & outsourcing", "Your brand in front. Our creative team behind it.", "Discreet, dependable production capacity that you present to your customers as part of your own service.",
             visual='<div class="card"><div class="h4" style="margin-bottom:12px">Why partners choose us</div><ul class="check"><li>No need to recruit for every peak</li><li>Overflow, recurring or dedicated</li><li>Works in your tools and templates</li><li>NDA available, reply within 24 hours</li></ul></div>') + \
        f'<section class="sec t-white"><div class="wrap">{sec_head("How white-label works", "Invisible by design")}<div class="g g3">{p}</div></div></section>' + \
        f'<section class="sec t-paper"><div class="wrap">{sec_head("Who we support", "Partners we work behind")}{rows}</div></section>' + \
        f'<section class="sec sm t-white"><div class="wrap">{sec_head("What we produce under your brand", "Every service, white-labelled")}<div class="row" style="gap:10px">' + "".join(f'<span class="chip">{s[1]}</span>' for s in SERVICES[:6]) + '</div></div></section>' + \
        f'<section class="sec t-paper"><div class="wrap">{sec_head("Partner models", "Capacity that matches your workload")}<div class="g g3">' + "".join(f'<div class="card"><div class="h3">{a}</div><p class="small muted" style="margin-top:10px">{b}</p></div>' for a, b in [("Overflow", "Extra hands for peaks, absences and special editions."), ("Recurring", "A fixed monthly capacity for regular titles."), ("Dedicated", "A team scoped to your volume and service standards.")]) + '</div></div></section>' + \
        faq(["Will our customers ever see Viora's name?", "Who owns the final files?", "Can you sign our NDA?"]) + cta_band() + footer()
    return page("White-label", body)


def industries():
    rows = "".join(f'<div style="display:grid;grid-template-columns:70px 4fr 5fr 3fr;gap:24px;padding:26px 0;border-bottom:1px solid var(--s2);align-items:start"><span style="font-family:var(--serif);font-size:30px;color:var(--plum)">{i:02d}</span><span class="h3">{n}</span><span class="muted">Typical needs placeholder — recurring layouts, overflow at deadline, special editions.</span><span class="small" style="color:var(--blue6);font-weight:600">Related services →</span></div>' for i, n in enumerate(INDUSTRIES, 1))
    dm = "".join(f'<span class="chip">{x}</span>' for x in ["Owners & managing directors", "Operations & production managers", "Publishing & editorial managers", "Creative & art directors", "Print production managers", "Marketing & communications managers"])
    body = label("05 · INDUSTRIES", "/industries") + header(active="Industries") + \
        hero("Industries", "Built for the people who keep pages moving.", "Eight industries we support worldwide — each with its own rhythms, formats and quality standards.") + \
        f'<section class="sec t-white"><div class="wrap">{sec_head("Who we work with", "Priority industries")}<div style="border-top:2px solid var(--ink)">{rows}</div></div></section>' + \
        f'<section class="sec sm t-paper"><div class="wrap">{sec_head("Decision-makers", "The roles we partner with")}<div class="row" style="gap:10px">{dm}</div></div></section>' + cta_band() + footer()
    return page("Industries", body)


def how_we_work():
    det = "".join(f'<div style="display:grid;grid-template-columns:4fr 8fr;gap:32px;padding:32px 0;border-bottom:1px solid var(--s2)"><div><span style="font-family:var(--serif);font-size:44px;color:var(--plum);line-height:1">0{i}</span><div class="h3" style="margin-top:8px">{n}</div></div><div><p class="lead" style="font-size:18px">{d}</p><p class="muted small" style="margin-top:10px">What you share · what we deliver · typical duration — placeholder detail.</p></div></div>' for i, (n, d) in enumerate(STEPS, 1))
    tools = "".join(f'<div class="card" style="padding:24px"><div class="ico">{ic}</div><div class="h4">{a}</div><p class="small muted" style="margin-top:6px">{b}</p></div>' for ic, a, b in [("✉", "Email & cloud folders", "Briefs, content and file exchange"), ("◉", "Video & messaging", "Discussions and approvals"), ("☰", "Project tools", "Task tracking and status updates"), ("✓", "Digital proofing", "Proofs and revision cycles")])
    principles = "".join(f"<li>{x}</li>" for x in ["Scope, deadlines, file specs and revision allowances agreed before work begins", "Quotes based on volume, complexity, frequency and turnaround", "Project fees and monthly arrangements available", "Overflow and urgent support scoped around availability", "Printing and physical fulfilment not included unless separately agreed"])
    body = label("06 · HOW WE WORK", "/how-we-work") + header(active="How we work") + \
        hero("How we work", "A simple, collaborative delivery model.", "A structured workflow that makes outsourced creative support easy to start, manage and scale.") + \
        f'<section class="sec t-white"><div class="wrap">{sec_head("The workflow", "Five steps, every project")}{det}</div></section>' + \
        f'<section class="sec t-paper"><div class="wrap">{sec_head("Remote delivery", "Online, end to end")}<div class="g g4" style="gap:20px">{tools}</div></div></section>' + \
        f'<section class="sec t-white"><div class="wrap">{sec_head("Engagement models", "Flexible ways to work together")}<div class="g g4" style="gap:20px">{models()}</div></div></section>' + \
        f'<section class="sec t-paper"><div class="wrap g g12"><div class="c5"><div class="folio">Commercial principles</div><h2 class="h2" style="font-size:38px">Clear terms before work begins.</h2></div><div class="c7"><ul class="check list">{principles}</ul></div></div></section>' + \
        cta_band() + footer()
    return page("How we work", body)


def about():
    why = ["One partner across multiple creative disciplines", "Specialist support for newspapers, magazines and publications", "Flexible capacity for recurring work and changing workloads", "White-label delivery that protects your customer relationship", "Remote collaboration across countries and time zones", "Project-based and ongoing engagement options"]
    w = "".join(f'<div class="pillar"><div class="n">0{i}</div><div class="h4">{t}</div></div>' for i, t in enumerate(why, 1))
    body = label("07 · ABOUT", "/about") + header(active="About") + \
        hero("About Viora", "An extension of your creative operation.", "Viora Memories In Prints is an India-based creative design and production-support business serving organisations worldwide.",
             visual='<div class="ph" style="height:340px">Team / studio photo</div>') + \
        f'<section class="sec t-white"><div class="wrap g g12" style="align-items:start"><div class="c7"><div class="folio">Our foundation</div><h2 class="h2" style="font-size:38px">Specialist publishing roots. Broad creative capability.</h2><p class="muted" style="margin-top:20px">Placeholder paragraph — publishing and print-design expertise combined with broader creative services and flexible white-label collaboration.</p><p class="muted" style="margin-top:14px">Second placeholder paragraph about how clients use Viora as an external partner or an extension of their own operation.</p></div>' + \
        f'<div class="c5" style="border-left:3px solid var(--plum);padding-left:28px"><div class="folio">Our mission</div><p style="font-family:var(--serif);font-size:28px;line-height:1.3">To help businesses worldwide manage and scale their creative production through reliable, flexible and cost-effective design partnerships.</p></div></div></section>' + \
        f'<section class="sec t-paper"><div class="wrap">{sec_head("Why partner with Viora", "Six reasons teams stay with us")}<div class="g g3" style="row-gap:40px">{w}</div></div></section>' + \
        f'<section class="sec t-white"><div class="wrap g g12"><div class="c5"><div class="folio">Global delivery</div><h2 class="h2" style="font-size:38px">An India-based hub, working to your clock.</h2></div><div class="c7"><div class="ph" style="height:260px">Lightweight dotted world map (SVG) — regions highlighted</div></div></div></section>' + \
        cta_band() + footer()
    return page("About", body)


def contact():
    rc = lambda items, on=0, cb=False: "".join(f'<div class="rc {"cb " if cb else ""}{"on" if i == on or (cb and i in (0, 2)) else ""}"><i></i>{x}</div>' for i, x in enumerate(items))
    form = f"""<div class="card" style="padding:40px">
<div class="legend" style="margin-top:0;padding-top:0;border:0">About you</div>
<div class="g g2" style="gap:18px"><div class="field">Full name *<div class="inp">Jane Smith</div></div><div class="field">Work email *<div class="inp">jane@publisher.co.uk</div></div>
<div class="field">Company *<div class="inp">Company name</div></div><div class="field">Country *<div class="inp">Select country ▾</div></div></div>
<div class="legend">Your organisation *</div><div class="g g3" style="gap:10px">{rc(["Newspaper publisher","Magazine publisher","Commercial printer","Agency","In-house team","Other"])}</div>
<div class="legend">What do you need?</div><div class="g g2" style="gap:10px">{rc([s[1] for s in SERVICES], cb=True)}</div>
<div class="legend">How would you like to work?</div><div class="g g4" style="gap:10px">{rc(["Project","Monthly","Overflow / urgent","Not sure yet"], on=1)}</div>
<div class="g g2" style="gap:18px;margin-top:24px"><div class="field">Volume / frequency<div class="inp">Weekly ▾</div></div><div class="field">Ideal start or deadline<div class="inp">dd / mm / yyyy</div></div></div>
<div class="field" style="margin-top:18px">Tell us about the work *<div class="inp ta">Publication, formats, page count, current workflow…</div></div>
<div class="field" style="margin-top:18px">Link to files (optional)<div class="inp">https:// shared folder link</div></div>
<div class="row" style="margin-top:22px;font-size:14px;gap:10px"><span class="rc cb on" style="padding:0;border:0;background:none"><i></i></span>I agree to be contacted about this enquiry (Privacy policy)</div>
<div class="row" style="margin-top:28px"><a class="btn b-primary">Send enquiry</a><span class="small muted">We reply within 24 hours.</span></div></div>"""
    side = """<div class="card" style="background:var(--navy);color:#fff;border:0"><div class="folio" style="color:#fff">What happens next</div>
<div style="display:flex;flex-direction:column;gap:22px;margin-top:8px">""" + "".join(f'<div style="display:flex;gap:16px"><span style="font-family:var(--serif);font-size:30px;color:var(--gold);line-height:1">{i}</span><div><div class="h4">{a}</div><p class="small" style="color:var(--s3)">{b}</p></div></div>' for i, (a, b) in enumerate([("We reply within 24 hours", "A real person reviews every enquiry."), ("Short discovery call", "Formats, volume, workflow and deadlines."), ("Scope & quote", "Clear deliverables, turnaround and revisions.")], 1)) + \
        """</div><hr class="rule" style="border-top-color:var(--navy7);margin:28px 0"><ul class="check" style="font-size:14px"><li>NDA available</li><li>No obligation</li></ul>
<p class="small" style="color:var(--s3);margin-top:20px">Prefer email?<br><b style="color:#fff">hello@vioramemoriesinprints.com</b></p></div>"""
    body = label("08 · CONTACT / REQUEST A QUOTE", "/contact") + header(dark=False) + \
        f'<section class="sec t-paper" style="padding:72px 0 56px"><div class="wrap"><div class="folio">Request a quote</div><h1 class="h1">Tell us about your design requirements.</h1><p class="lead muted" style="margin-top:18px">Takes about 3 minutes. The more you share, the more precise our scope.</p></div></section>' + \
        f'<section class="t-paper" style="padding:0 0 96px"><div class="wrap g g12" style="align-items:start"><div class="c7">{form}</div><div class="c5" style="position:sticky;top:24px">{side}</div></div></section>' + footer()
    return page("Contact", body)


def small_pages():
    ty = f'<section class="sec t-paper" style="padding:110px 0"><div class="wrap" style="max-width:760px;text-align:center"><div style="width:64px;height:64px;border-radius:50%;background:var(--okb);color:var(--ok);display:grid;place-items:center;font-size:30px;margin:0 auto 24px">✓</div><h1 class="h1" style="margin:0 auto">Thank you — we\'ve got your enquiry.</h1><p class="lead muted" style="margin:18px auto 30px">We\'ll reply within 24 hours. Meanwhile, see how we work.</p><div class="row" style="justify-content:center"><a class="btn b-primary">How we work</a><a class="btn b-out">Back to home</a></div></div></section>'
    nf = f'<section class="sec t-white" style="padding:110px 0"><div class="wrap" style="max-width:760px;text-align:center"><div style="font-family:var(--serif);font-size:120px;line-height:1;color:var(--s2)">404</div><h1 class="h2" style="margin:10px auto">This page didn\'t make the edition.</h1><p class="muted" style="margin:14px 0 28px">The page may have moved. Try one of these instead.</p><div class="row" style="justify-content:center"><a class="btn b-primary">Home</a><a class="btn b-out">Services</a><a class="btn b-out">Contact</a></div></div></section>'
    legal = '<section class="sec t-white"><div class="wrap g g12" style="align-items:start"><div class="c3"><div class="folio">On this page</div><ul class="list small"><li>1. Who we are</li><li>2. Data we collect</li><li>3. How we use it</li><li>4. Your rights</li><li>5. Contact</li></ul></div><div class="c8" style="grid-column:5/span 8"><h1 class="h1">Privacy policy</h1><p class="small muted" style="margin:12px 0 30px">Last updated — date</p>' + "".join(f'<h2 class="h3" style="margin:28px 0 10px">{h}</h2><p class="muted">Legal text placeholder — supplied by Viora. Narrow 760px reading column, generous line height.</p>' for h in ["1. Who we are", "2. Data we collect", "3. How we use it"]) + '</div></div></section>'
    body = label("09 · THANK YOU · 404 · LEGAL", "/contact/thank-you  ·  /404  ·  /legal/privacy") + header(dark=False) + ty + \
        '<div class="label" style="background:#444">404 page</div>' + header(dark=False) + nf + \
        '<div class="label" style="background:#444">Legal page template</div>' + header(dark=False) + legal + footer()
    return page("Small pages", body)


def services_menu():
    cols = "".join(f'<div style="display:flex;gap:14px;padding:14px;border-radius:8px;{"background:var(--s50)" if i == 0 else ""}"><div class="ico" style="margin:0;flex:none">{s[3]}</div><div><div class="h4">{s[1]}</div><p class="small muted">{s[2]}</p></div></div>' for i, s in enumerate(SERVICES))
    panel = f'<div style="position:absolute;left:50%;transform:translateX(-50%);top:84px;width:880px;background:#fff;color:var(--ink);border-radius:12px;box-shadow:0 8px 32px rgba(14,26,43,.18);padding:20px;display:grid;grid-template-columns:1fr 1fr;gap:4px">{cols}<div style="grid-column:span 2;border-top:1px solid var(--s2);margin-top:8px;padding:14px 14px 4px;display:flex;justify-content:space-between" class="small"><span class="muted">Not sure what you need?</span><b style="color:var(--blue6)">Request a quote →</b></div></div>'
    body = label("11 · SERVICES MENU (OPEN STATE)", "header dropdown · 2 columns · no imagery") + \
        f'<div style="position:relative">{header()}{panel}<section class="t-navy" style="height:620px"></section></div>'
    return page("Menu", body)


# ---------------------------------------------------------------- dashboard
def shell(role, active, content, title_note):
    client_nav = [("Overview", "⌂"), ("Jobs", "▤"), ("New request", "+"), ("Files", "⇩"), ("Notifications", "🔔")]
    staff_nav = [("Overview", "⌂"), ("Queue", "⇥"), ("Board", "▥"), ("Jobs", "▤"), ("Files", "⇩")]
    admin_nav = [("Clients", "◎"), ("Team", "☺"), ("Settings", "⚙")]
    nav = client_nav if role == "client" else staff_nav
    links = "".join(f'<a class="{"on" if n == active else ""}"><span class="i">{i}</span>{n}</a>' for n, i in nav)
    if role != "client":
        links += '<div class="grp">Admin</div>' + "".join(f'<a class="{"on" if n == active else ""}"><span class="i">{i}</span>{n}</a>' for n, i in admin_nav)
    who = ("Priya Shah", "PS", "Client · Northshire Press") if role == "client" else ("Arjun Mehta", "AM", "Viora · Studio lead")
    return f"""<div class="app"><aside class="side">{logo()}{links}<div class="grp">Account</div><a><span class="i">☼</span>Account</a>
<div class="demo">DEMO DATA · mock API<br>Role: <b style="color:#fff">{role}</b> ▾</div></aside>
<div class="main"><div class="top"><div class="search">⌕&nbsp; Search jobs, clients, files…</div><div class="sp"><span class="bell">🔔<b>3</b></span><span class="av">{who[1]}</span><span><b>{who[0]}</b><br><span class="xs muted">{who[2]}</span></span></div></div>
<div class="content">{content}</div></div></div>"""


def dash_page(num, name, url, role, active, content):
    return page(name, label(f"{num} · DASHBOARD — {name.upper()}", f"dashboard.vioramemoriesinprints.com{url}  ·  {role} view") + shell(role, active, content, ""))


BADGE = {"submitted": ("st-sub", "Submitted"), "scoping": ("st-scope", "Scoping"), "in_design": ("st-des", "In design"),
         "proof_ready": ("st-proof", "Proof ready"), "changes": ("st-chg", "Changes requested"), "approved": ("st-ok", "Approved"),
         "delivered": ("st-del", "Delivered"), "overdue": ("st-late", "Overdue")}
b = lambda k: f'<span class="bd-s {BADGE[k][0]}">{BADGE[k][1]}</span>'
JOBS = [("JOB-0142", "Weekly community paper — 24pp", "Publication design", "proof_ready", "12 Jan, 18:00", "Northshire Press"),
        ("JOB-0139", "Spring catalogue refresh", "Print & marketing", "in_design", "15 Jan, 12:00", "Northshire Press"),
        ("JOB-0137", "Supplement: Business Awards", "Publication design", "changes", "10 Jan, 09:00", "Northshire Press"),
        ("JOB-0131", "Social pack — January", "Creative design", "delivered", "05 Jan, 17:00", "Northshire Press"),
        ("JOB-0128", "Annual report 2026", "Branding & corporate", "approved", "08 Jan, 12:00", "Northshire Press"),
        ("JOB-0144", "Email newsletter template", "Digital design", "scoping", "20 Jan, 17:00", "Northshire Press")]


def table(rows, staff=False):
    head = "<tr><th>Job</th><th>Title</th><th>Service</th>" + ("<th>Client</th><th>Assignee</th>" if staff else "") + "<th>Status</th><th>Due</th><th>Updated</th></tr>"
    body = "".join(f'<tr><td class="mono">{j[0]}</td><td><b>{j[1]}</b></td><td class="muted">{j[2]}</td>' + (f'<td>{c}</td><td><span class="av s">{a}</span></td>' if staff else "") + f'<td>{b(j[3])}</td><td>{j[4]}</td><td class="muted">2h ago</td></tr>' for j, c, a in [(j, cl, av) for j, cl, av in zip(rows, ["Northshire Press", "Atlas Print Co.", "Brightline Agency", "Northshire Press", "Atlas Print Co.", "Meridian Funeral Care"], ["AM", "RK", "SJ", "AM", "NP", "RK"])])
    return f"<table>{head}{body}</table>"


def d_login():
    body = label("20 · DASHBOARD — LOGIN", "dashboard.vioramemoriesinprints.com/login  ·  noindex") + f"""
<div style="min-height:820px;display:grid;grid-template-columns:1fr 1fr">
<div style="background:var(--navy);color:#fff;padding:56px;display:flex;flex-direction:column;justify-content:space-between">{logo()}
<div><div class="folio">Client & studio portal</div><h1 class="h1" style="font-size:48px">Briefs, proofs and approvals — in one place.</h1><div class="feather"></div>
<ul class="check" style="color:#DCE2E9"><li>Submit requests and files</li><li>Review proofs and leave pinned comments</li><li>Approve and download final artwork</li></ul></div>
<p class="xs" style="color:var(--s3)">© Viora Memories In Prints Pvt Ltd</p></div>
<div style="background:var(--s50);display:grid;place-items:center"><div class="panel" style="width:420px;padding:40px">
<h2 style="font-family:var(--serif);font-weight:500;font-size:30px">Sign in</h2><p class="small muted" style="margin:6px 0 28px">Use the email your Viora contact invited.</p>
<div class="field">Email<div class="inp">you@company.com</div></div><div class="field" style="margin-top:16px">Password<div class="inp">••••••••••</div></div>
<div class="row" style="justify-content:space-between;margin:14px 0 24px;font-size:13px"><span class="row" style="gap:8px"><span class="rc cb on" style="padding:0;border:0;background:none"><i></i></span>Keep me signed in</span><span style="color:var(--s5)">Forgot password? (soon)</span></div>
<a class="btn b-primary" style="width:100%;justify-content:center">Sign in</a>
<div style="margin-top:24px;border:1px dashed var(--s3);border-radius:8px;padding:12px;font-size:12px;color:var(--s6)"><b>Demo mode:</b> sign in as Client · Staff · Admin (mock users)</div></div></div></div>"""
    return page("Login", body)


def d_client_overview():
    stats = "".join(f'<div class="panel stat"><div class="l">{l}</div><div class="v">{v}</div><div class="xs muted">{h}</div></div>' for l, v, h in [("Awaiting your review", "2", "Proofs ready for you"), ("In progress", "3", "With the studio"), ("Delivered this month", "7", "Files ready to download"), ("Next deadline", "12 Jan", "JOB-0142 · 18:00 GMT")])
    action = "".join(f'<div style="display:flex;align-items:center;gap:16px;padding:16px 20px;border-bottom:1px solid var(--s2)"><div class="ph" style="width:54px;height:66px;padding:0;font-size:9px">PROOF</div><div style="flex:1"><b>{t}</b><div class="xs muted">{n} · {v} · uploaded {u}</div></div>{b(s)}<a class="btn sm b-primary">Review proof</a></div>' for n, t, v, u, s in [("JOB-0142", "Weekly community paper — 24pp", "Proof v2", "40 min ago", "proof_ready"), ("JOB-0128", "Annual report 2026", "Proof v3", "yesterday", "proof_ready")])
    feed = "".join(f'<li><span class="av s">{a}</span><div>{t}<div class="t">{w}</div></div></li>' for a, t, w in [("AM", "<b>Arjun</b> uploaded proof v2 on JOB-0142", "40 min ago"), ("RK", "<b>Rahul</b> moved JOB-0139 to In design", "3h ago"), ("PS", "<b>You</b> requested changes on JOB-0137", "yesterday"), ("AM", "<b>Arjun</b> delivered 12 files on JOB-0131", "2 days ago")])
    c = f"""<div class="ph-title"><div><div class="crumb">Northshire Press</div><h1>Good morning, Priya</h1></div><a class="btn b-primary">+ New request</a></div>
<div class="g g4" style="gap:16px;margin-bottom:24px">{stats}</div>
<div class="g g12" style="gap:24px;align-items:start"><div class="c8"><div class="panel" style="margin-bottom:24px"><div class="hd">Action needed <span class="xs muted">2 proofs</span></div>{action}</div>
<div class="panel"><div class="hd">Recent jobs <a class="small" style="color:var(--blue6)">View all →</a></div>{table(JOBS[:4])}</div></div>
<div class="c4 panel"><div class="hd">Recent activity</div><div class="bd"><ul class="feed">{feed}</ul></div></div></div>"""
    return dash_page("21", "Client overview", "/", "client", "Overview", c)


def d_new_request():
    cats = "".join(f'<div class="rc {"on" if i == 0 else ""}" style="align-items:flex-start"><i style="margin-top:3px"></i><div><b>{s[1]}</b><div class="xs muted">{s[2]}</div></div></div>' for i, s in enumerate(SERVICES[:6]))
    files = "".join(f'<div class="file"><div class="x">{e}</div><div style="flex:1"><b>{n}</b><div class="xs muted">{sz}</div></div><div class="bar" style="max-width:160px"><i style="width:{p}%"></i></div><span class="xs muted" style="width:40px;text-align:right">{p}%</span></div>' for e, n, sz, p in [("PDF", "editorial-copy-week2.pdf", "4.2 MB", 100), ("ZIP", "photos-week2.zip", "312 MB", 64), ("PDF", "ad-bookings.pdf", "1.1 MB", 100)])
    c = f"""<div class="ph-title"><div><div class="crumb">Jobs / New request</div><h1>New request</h1></div><span class="small muted">Draft saved 10s ago</span></div>
<div class="steps"><div class="done"><b>STEP 1</b>Service ✓</div><div class="on"><b>STEP 2</b>Brief & specs</div><div><b>STEP 3</b>Files</div><div><b>STEP 4</b>Review & submit</div></div>
<div class="g g12" style="gap:24px;align-items:start"><div class="c8 panel"><div class="bd" style="padding:28px">
<div class="legend" style="margin-top:0;padding-top:0;border:0">Service (step 1 — done)</div><div class="g g2" style="gap:10px">{cats}</div>
<div class="legend">Brief & specs (current step)</div>
<div class="field">Request title *<div class="inp" style="color:var(--ink)">Weekly community paper — issue 2</div></div>
<div class="field" style="margin-top:16px">Brief *<div class="inp ta" style="color:var(--ink)">24pp tabloid, 5-column grid, house style v3. Ads per booking sheet…</div></div>
<div class="g g3" style="gap:16px;margin-top:16px"><div class="field">Format / size<div class="inp">Tabloid 289×380mm</div></div><div class="field">Pages / quantity<div class="inp">24</div></div><div class="field">Priority<div class="inp">Standard ▾</div></div></div>
<div class="g g2" style="gap:16px;margin-top:16px"><div class="field">Deadline *<div class="inp" style="color:var(--ink)">12 Jan 2027 · 18:00</div></div><div class="field">Time zone<div class="inp">Europe/London ▾</div></div></div>
<div class="legend">Files (step 3 preview)</div><div class="drop"><b style="color:var(--ink)">Drag files here</b> or browse · up to 2 GB per file<br><span class="xs">PDF, INDD package (ZIP), AI, PSD, TIFF, JPG, PNG, DOCX</span></div>{files}
<div class="row" style="justify-content:space-between;margin-top:28px"><a class="btn b-out">← Back</a><a class="btn b-primary">Continue to files →</a></div></div></div>
<div class="c4 panel"><div class="hd">Summary</div><div class="bd"><dl class="kv"><dt>Service</dt><dd>Publication design</dd><dt>Deadline</dt><dd>12 Jan, 18:00 GMT</dd><dt>Revisions</dt><dd>2 rounds (your agreement)</dd><dt>Turnaround</dt><dd>Standard 48h</dd></dl>
<p class="xs muted" style="margin-top:18px;padding-top:14px;border-top:1px solid var(--s2)">The studio confirms scope and timing after you submit — usually within a few hours.</p></div></div></div>"""
    return dash_page("22", "New request", "/requests/new", "client", "New request", c)


def d_jobs():
    filt = "".join(f'<span class="chip" style="{"background:var(--navy);color:#fff;border-color:var(--navy)" if i == 0 else ""}">{x}</span>' for i, x in enumerate(["All 24", "Needs my review 2", "In progress 3", "Delivered 17", "Overdue 0"]))
    c = f"""<div class="ph-title"><div><div class="crumb">Northshire Press</div><h1>Jobs</h1></div><a class="btn b-primary">+ New request</a></div>
<div class="panel"><div class="hd" style="font-weight:500"><div class="row" style="gap:8px">{filt}</div><div class="row" style="gap:10px"><span class="inp" style="height:36px;font-size:13px">Service ▾</span><span class="inp" style="height:36px;font-size:13px">Due date ▾</span></div></div>
{table(JOBS)}<div class="row" style="justify-content:space-between;padding:14px 20px;font-size:13px" ><span class="muted">Showing 6 of 24</span><a class="btn sm b-out">Load more</a></div></div>"""
    return dash_page("23", "Jobs list", "/jobs", "client", "Jobs", c)


def d_job_detail():
    feed = "".join(f'<li><span class="av s">{a}</span><div>{t}<div class="t">{w}</div></div></li>' for a, t, w in [("AM", "Uploaded <b>proof v2</b> (24 pages)", "Today 10:20"), ("AM", "Status → <b>Proof ready</b>", "Today 10:20"), ("PS", "Requested changes on v1 · 6 comments", "Yesterday 16:05"), ("AM", "Uploaded proof v1", "Yesterday 09:40"), ("RK", "Scope set · 2 revision rounds", "8 Jan"), ("PS", "Request submitted", "8 Jan")])
    c = f"""<div class="crumb">Jobs / JOB-0142</div><div class="ph-title" style="align-items:flex-start"><div><h1>Weekly community paper — 24pp</h1>
<div class="row small muted" style="margin-top:10px;gap:18px">{b("proof_ready")}<span>Publication design</span><span>Due <b style="color:var(--ink)">12 Jan, 18:00 GMT</b></span><span>Revisions <b style="color:var(--ink)">1 of 2</b> used</span><span class="row" style="gap:6px"><span class="av s">AM</span>Arjun Mehta</span></div></div>
<a class="btn b-out">Actions ▾</a></div>
<div class="tabs"><span class="on">Overview</span><span>Proofs (2)</span><span>Files (14)</span><span>Messages (5)</span><span>Activity</span></div>
<div class="g g12" style="gap:24px;align-items:start"><div class="c8"><div class="panel" style="margin-bottom:24px"><div class="hd">Brief</div><div class="bd"><p>24pp tabloid, 5-column grid, house style v3. Ads per booking sheet. Front page lead: council budget; pages 12–13 sport spread.</p>
<dl class="kv" style="margin-top:18px"><dt>Format</dt><dd>Tabloid 289×380mm, CMYK, PDF/X-1a</dd><dt>Pages</dt><dd>24</dd><dt>Brand guide</dt><dd>House style v3 (in Files)</dd><dt>Files link</dt><dd style="color:var(--blue6)">Shared folder ↗</dd></dl></div></div>
<div class="panel"><div class="hd">Activity</div><div class="bd"><ul class="feed">{feed}</ul></div></div></div>
<div class="c4"><div class="panel" style="border:2px solid var(--blue6);margin-bottom:24px"><div class="bd"><div class="folio" style="color:var(--blue6);margin-bottom:8px">Next step · you</div><div class="h4">Review proof v2</div><p class="small muted" style="margin:6px 0 16px">24 pages uploaded today at 10:20. Approve or request changes.</p><a class="btn b-primary" style="width:100%;justify-content:center">Open proof</a></div></div>
<div class="panel"><div class="hd">Details</div><div class="bd"><dl class="kv"><dt>Submitted</dt><dd>8 Jan, 11:02</dd><dt>Scope agreed</dt><dd>8 Jan, 15:30</dd><dt>Engagement</dt><dd>Monthly support</dd><dt>Client contact</dt><dd>Priya Shah</dd><dt>Studio</dt><dd>Arjun Mehta</dd></dl></div></div></div></div>"""
    return dash_page("24", "Job detail", "/jobs/job_0142", "client", "Jobs", c)


def d_proof():
    col = lambda extra="": f'<div class="col">{extra}{"<div class=ln></div>" * 14}</div>'
    pg = f'<div class="pg"><div class="mast" style="height:26px"></div><div class="hl" style="width:85%;height:14px"></div><div class="hl" style="width:60%;height:14px"></div><div class="img" style="height:180px"></div><div class="cols">{col()}{col("<div class=ad>AD</div>")}{col()}</div></div>'
    thumbs = "".join(f'<div class="{"on" if i == 3 else ""}">p{i}</div>' for i in range(1, 7))
    cm = "".join(f'<div class="cmt"><div class="who"><span class="n">{i}</span>{w}<span class="xs muted" style="font-weight:400;margin-left:auto">{t}</span></div>{x}{"<div class=xs style=margin-top:6px;color:var(--ok)>✓ Resolved by studio</div>" if r else ""}</div>' for i, w, t, x, r in [(1, "Priya Shah", "p3 · 10:41", "Headline should read “Council agrees 2027 budget”.", False), (2, "Priya Shah", "p3 · 10:44", "Swap the lead photo for the wide crop in the folder.", False), (3, "Arjun (studio)", "p3 · 10:52", "Advert position confirmed per booking sheet.", True)])
    c = f"""<div class="row" style="justify-content:space-between;margin-bottom:16px"><div><div class="crumb">Jobs / JOB-0142 / Proofs</div><h1 style="font-family:var(--serif);font-weight:500;font-size:26px">Proof v2 — Weekly community paper</h1></div>
<div class="row" style="gap:10px"><span class="inp" style="height:38px;font-size:13px;color:var(--ink)">Version: v2 (latest) ▾</span><span class="inp" style="height:38px;font-size:13px;color:var(--ink)">Page 3 / 24</span><span class="inp" style="height:38px;font-size:13px;color:var(--ink)">⊖ 100% ⊕</span></div></div>
<div class="proof"><div class="thumbs">{thumbs}</div><div class="canvas">{pg}<div class="pin" style="left:38%;top:16%"><span>1</span></div><div class="pin" style="left:52%;top:34%"><span>2</span></div><div class="pin" style="left:46%;top:64%;background:var(--ok)"><span>3</span></div>
<div style="position:absolute;bottom:14px;left:50%;transform:translateX(-50%);background:var(--ink);color:#fff;font-size:12px;padding:6px 12px;border-radius:999px">Click anywhere on the page to add a comment</div></div>
<div class="cmts"><div class="hd" style="padding:14px 18px;border-bottom:1px solid var(--s2);font-weight:600;font-size:14px;display:flex;justify-content:space-between">Comments · page 3 <span class="xs muted">3</span></div>{cm}
<div style="padding:14px 18px;margin-top:auto;border-top:1px solid var(--s2)"><div class="inp ta" style="height:80px;font-size:13px">Add a general note…</div></div></div></div>
<div class="decision" style="margin:16px -28px 0"><span class="small"><b>Revisions used: 1 of 2</b> <span class="muted">· requesting changes uses your last included round</span></span><span style="margin-left:auto"></span><a class="btn b-out">Request changes</a><a class="btn" style="background:var(--ok);color:#fff">✓ Approve proof v2</a></div>"""
    return dash_page("25", "Proof review", "/jobs/job_0142/proofs/prf_2", "client", "Jobs", c)


def d_staff_overview():
    stats = "".join(f'<div class="panel stat"><div class="l">{l}</div><div class="v" style="{s}">{v}</div><div class="xs muted">{h}</div></div>' for l, v, h, s in [("New requests", "4", "Awaiting triage", ""), ("Due in 48h", "6", "Across 4 clients", ""), ("Awaiting client", "5", "Proofs out for review", ""), ("Overdue", "1", "Needs attention", "color:var(--bad)")])
    c = f"""<div class="ph-title"><div><div class="crumb">Viora studio</div><h1>Studio overview</h1></div><a class="btn b-primary">Open queue (4)</a></div>
<div class="g g4" style="gap:16px;margin-bottom:24px">{stats}</div>
<div class="g g12" style="gap:24px;align-items:start"><div class="c8"><div class="panel" style="margin-bottom:24px"><div class="hd">My queue · by due date <a class="small" style="color:var(--blue6)">Board →</a></div>{table(JOBS[:5], staff=True)}</div></div>
<div class="c4"><div class="panel" style="margin-bottom:24px"><div class="hd">Changes requested</div><div class="bd"><ul class="feed">""" + "".join(f'<li><div style="flex:1"><b>{j}</b> · {t}<div class="t">{c_} · {n} comments</div></div>{b("changes")}</li>' for j, t, c_, n in [("JOB-0137", "Business Awards supplement", "Northshire Press", 6), ("JOB-0121", "Memorial booklet", "Meridian Funeral Care", 3)]) + """</ul></div></div>
<div class="panel"><div class="hd">Team load</div><div class="bd">""" + "".join(f'<div class="row" style="margin-bottom:14px;gap:12px"><span class="av s">{a}</span><span class="small" style="width:90px">{n}</span><div class="bar"><i style="width:{p}%;{"background:var(--warn)" if p > 85 else ""}"></i></div><span class="xs muted">{p}%</span></div>' for a, n, p in [("AM", "Arjun", 72), ("RK", "Rahul", 90), ("SJ", "Sneha", 55), ("NP", "Neha", 40)]) + "</div></div></div></div>"
    return dash_page("26", "Staff overview", "/", "staff", "Overview", c)


def d_board():
    cols = [("Submitted", "submitted", 2), ("Scoping", "scoping", 2), ("In design", "in_design", 3), ("Proof ready", "proof_ready", 2), ("Changes requested", "changes", 2), ("Approved", "approved", 1)]
    titles = ["Weekly paper — 24pp", "Spring catalogue", "Business Awards supplement", "Memorial booklet — Patel", "Annual report 2026", "Email template", "Social pack — Feb", "Direct mail — Q1", "Order of service ×3", "Pitch deck refresh", "Magazine — March issue", "Packaging artwork", "Directory 2027"]
    clients = ["Northshire Press", "Atlas Print Co.", "Brightline Agency", "Meridian Funeral Care"]
    k, html = 0, ""
    for name, st, n in cols:
        cards = ""
        for _ in range(n):
            late = (k == 4)
            cards += f'<div class="kc"><div class="mono xs">JOB-01{20 + k}</div><div class="t">{titles[k % len(titles)]}</div><div class="xs muted" style="margin-bottom:10px">{clients[k % 4]}</div><div class="m"><span style="{"color:var(--bad);font-weight:600" if late else ""}">{"Overdue · 10 Jan" if late else "Due " + str(12 + k) + " Jan"}</span><span class="av s">{["AM", "RK", "SJ", "NP"][k % 4]}</span></div></div>'
            k += 1
        html += f'<div><div class="colh">{b(st)}<span>{n}</span></div>{cards}</div>'
    c = f"""<div class="ph-title"><div><div class="crumb">Viora studio</div><h1>Production board</h1></div><div class="row" style="gap:10px"><span class="inp" style="height:38px;font-size:13px">Assignee: All ▾</span><span class="inp" style="height:38px;font-size:13px">Client: All ▾</span><a class="btn b-primary sm">+ New job</a></div></div>
<div class="kan">{html}</div><p class="xs muted" style="margin-top:16px">Drag cards between columns · keyboard: open a card's status menu</p>"""
    return dash_page("27", "Production board", "/board", "staff", "Board", c)


def d_client_detail():
    contacts = "".join(f'<div class="row" style="padding:12px 0;border-bottom:1px solid var(--s2);gap:12px"><span class="av s">{a}</span><div style="flex:1"><b class="small">{n}</b><div class="xs muted">{e}</div></div><span class="xs muted">{r}</span></div>' for a, n, e, r in [("PS", "Priya Shah", "priya@northshire.example", "Production editor"), ("TW", "Tom Walsh", "tom@northshire.example", "Ad manager")])
    c = f"""<div class="ph-title"><div><div class="crumb">Clients / Northshire Press</div><h1>Northshire Press</h1><div class="row small muted" style="margin-top:8px;gap:14px"><span class="chip">Newspaper publisher</span><span>United Kingdom</span><span>Client since Mar 2026</span></div></div><a class="btn b-out">Edit client</a></div>
<div class="tabs"><span class="on">Overview</span><span>Jobs (24)</span><span>Contacts (2)</span><span>Agreement</span></div>
<div class="g g12" style="gap:24px;align-items:start"><div class="c8"><div class="panel" style="margin-bottom:24px"><div class="hd">Agreement</div><div class="bd"><dl class="kv"><dt>Engagement</dt><dd><b>Monthly design support</b></dd><dt>Revisions</dt><dd>2 rounds per job (default)</dd><dt>Turnaround</dt><dd>48h standard · same-day urgent</dd><dt>White-label</dt><dd>Yes — no Viora branding; deliver to client's print partner</dd><dt>File specs</dt><dd>PDF/X-1a, CMYK, 3mm bleed</dd></dl></div></div>
<div class="panel"><div class="hd">Active jobs</div>{table(JOBS[:4])}</div></div>
<div class="c4"><div class="panel" style="margin-bottom:24px"><div class="hd">Contacts <a class="small" style="color:var(--blue6)">+ Invite</a></div><div class="bd" style="padding-top:4px">{contacts}</div></div>
<div class="panel"><div class="hd">This month</div><div class="bd"><dl class="kv"><dt>Jobs delivered</dt><dd>7</dd><dt>On-time rate</dt><dd>100%</dd><dt>Avg. revisions</dt><dd>1.2</dd></dl></div></div></div></div>"""
    return dash_page("28", "Client detail", "/clients/org_northshire", "admin", "Clients", c)


def d_mobile():
    c = f"""<div style="width:390px;background:var(--s50);min-height:844px;font-size:14px">
<div style="height:56px;background:var(--navy);color:#fff;display:flex;align-items:center;justify-content:space-between;padding:0 16px">{logo()}<span class="bell">🔔<b>3</b></span></div>
<div style="padding:18px 16px"><h1 style="font-family:var(--serif);font-weight:500;font-size:26px;margin-bottom:14px">Good morning, Priya</h1>
<div class="g g2" style="grid-template-columns:1fr 1fr;gap:10px;margin-bottom:18px">""" + "".join(f'<div class="panel stat" style="padding:14px"><div class="l xs">{l}</div><div class="v" style="font-size:28px">{v}</div></div>' for l, v in [("To review", "2"), ("In progress", "3"), ("Delivered", "7"), ("Next due", "12 Jan")]) + \
        """</div><div class="panel" style="border:2px solid var(--blue6);margin-bottom:16px"><div class="bd"><div class="folio" style="color:var(--blue6);margin-bottom:6px">Action needed</div><b>Proof v2 · Weekly paper</b><div class="xs muted" style="margin:4px 0 12px">JOB-0142 · due 12 Jan</div><a class="btn sm b-primary" style="width:100%;justify-content:center">Review proof</a></div></div>""" + \
        "".join(f'<div class="panel" style="padding:14px;margin-bottom:10px"><div class="row" style="justify-content:space-between"><span class="mono xs">{j[0]}</span>{b(j[3])}</div><b style="display:block;margin:6px 0 2px">{j[1]}</b><span class="xs muted">Due {j[4]}</span></div>' for j in JOBS[1:4]) + \
        """</div><div style="position:sticky;bottom:0;background:#fff;border-top:1px solid var(--s2);display:grid;grid-template-columns:repeat(4,1fr);text-align:center;padding:10px 0;font-size:11px;color:var(--s6)"><div style="color:var(--blue6);font-weight:600">⌂<br>Overview</div><div>▤<br>Jobs</div><div>＋<br>New</div><div>🔔<br>Alerts</div></div></div>"""
    return page("Dashboard mobile", label("29 · DASHBOARD — MOBILE", "390px · client overview · bottom tabs") + c, mobile=True)


# ---------------------------------------------------------------- render
PAGES = [
    ("01-home", home, 1440), ("02-services", services, 1440), ("03-service-detail", service_detail, 1440),
    ("04-white-label", white_label, 1440), ("05-industries", industries, 1440), ("06-how-we-work", how_we_work, 1440),
    ("07-about", about, 1440), ("08-contact", contact, 1440), ("09-thank-you-404-legal", small_pages, 1440),
    ("10-home-mobile", lambda: home(mobile=True), 390), ("11-services-menu", services_menu, 1440),
    ("20-dash-login", d_login, 1440), ("21-dash-client-overview", d_client_overview, 1440), ("22-dash-new-request", d_new_request, 1440),
    ("23-dash-jobs", d_jobs, 1440), ("24-dash-job-detail", d_job_detail, 1440), ("25-dash-proof-review", d_proof, 1440),
    ("26-dash-staff-overview", d_staff_overview, 1440), ("27-dash-board", d_board, 1440), ("28-dash-client-detail", d_client_detail, 1440),
    ("29-dash-mobile", d_mobile, 390),
]


def crop(png, width):
    im = Image.open(png).convert("RGB").crop((0, 0, width, Image.open(png).size[1]))
    w, h = im.size
    px = im.load()
    bottom = h
    for y in range(h - 1, 0, -1):  # first non-magenta row from the bottom
        if any(px[x, y] != (255, 0, 255) for x in range(0, w, max(1, w // 40))):
            bottom = y + 1
            break
    im.crop((0, 0, w, bottom)).save(png, optimize=True)
    return w, bottom


def main(only=None):
    SRC.mkdir(exist_ok=True)
    for name, fn, width in PAGES:
        if only and only not in name:
            continue
        html = SRC / f"{name}.html"
        html.write_text(fn(), encoding="utf-8")
        png = ROOT / f"{name}.png"
        subprocess.run([CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--force-device-scale-factor=1",
                        f"--window-size={max(width, 600)},{16000 if width < 600 else 9000}", "--virtual-time-budget=6000", f"--screenshot={png}", html.as_uri()],
                       check=True, capture_output=True)
        print(name, crop(png, width))


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else None)
