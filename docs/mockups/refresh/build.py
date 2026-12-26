"""Home page visual-refresh mockups: A "Refined" (agreed palette only) and B "Warm" (+ logo-gradient accent).

Usage:  python docs/mockups/refresh/build.py   → writes a.html, b.html and a.png, b.png (full page, 1440 wide)
Static mockups only: the work compositions are drawn in HTML/CSS and stand in until real samples arrive.
"""
import pathlib, subprocess

ROOT = pathlib.Path(__file__).parent
REPO = ROOT.parents[2]
CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
FONT = (REPO / "node_modules/.pnpm/@fontsource-variable+open-sans@5.3.1/node_modules/@fontsource-variable/open-sans/files/open-sans-latin-wght-normal.woff2").as_uri()

INDUSTRIES = ["Newspaper Publishers", "Magazine Publishers", "Commercial Printers", "Book & Specialist Publishers",
              "Creative & Marketing Agencies", "Corporate & In-House Teams", "Funeral Directors & Memorial Providers", "Brands & Organisations"]
STEPS = [("Discover", "Your publication, brand, formats, volume and deadlines."),
         ("Scope", "Deliverables, turnaround, file specs, review stages and terms."),
         ("Design", "Artwork built from your content, references and templates."),
         ("Review", "Proofs, agreed revision rounds and final approval."),
         ("Handover", "Approved files in print-ready or digital formats.")]


# ---------------------------------------------------------------- work compositions (stand-ins for real samples)
def newspaper(cls=""):
    cols = "".join('<i style="height:%dpx"></i>' % h for h in (54, 70, 46, 62))
    return f'''<div class="w-paper {cls}"><div class="mast">THE NORTHSHIRE <b>Chronicle</b></div><div class="rule2"></div>
      <div class="lead-h"></div><div class="lead-h s"></div>
      <div class="pgrid"><div class="photo"></div><div class="txt">{cols}</div></div>
      <div class="cols3"><span></span><span></span><span></span></div></div>'''


def social(cls=""):
    return f'''<div class="w-social {cls}"><div class="t t1"><b>New<br>Season</b></div><div class="t t2"></div><div class="t t3"><b>-30%</b></div>
      <div class="t t4"></div><div class="t t5"><b>Live<br>Now</b></div><div class="t t6"></div></div>'''


def stationery(cls=""):
    return f'''<div class="w-flyer {cls}"><div class="fl-top"><b>Open<br>House</b></div><div class="fl-lines"><i></i><i></i><i class="s"></i></div></div>'''


def card(cls=""):
    return f'<div class="w-card {cls}"><span class="dot"></span><b>Meridian</b><i></i><i class="s"></i></div>'


def brandkit(cls=""):
    return f'''<div class="w-brand {cls}"><div class="bk-logo">M</div><div class="sw"><i style="background:var(--navy)"></i><i style="background:var(--blue)"></i><i style="background:#cfdcec"></i><i style="background:var(--hi2)"></i></div>
      <div class="bk-type"><b>Aa</b><span>Primary typeface</span></div></div>'''


def web(cls=""):
    return f'''<div class="w-web {cls}"><div class="bar"><i></i><i></i><i></i></div><div class="wb-hero"><b></b><b class="s"></b><span></span></div>
      <div class="wb-grid"><i></i><i></i><i></i></div></div>'''


def memorial(cls=""):
    return f'''<div class="w-memo {cls}"><div class="m-ph"></div><b>In Loving Memory</b><span>1941 — 2026</span><i></i><i class="s"></i></div>'''


def whitelabel(cls=""):
    return f'''<div class="w-wl {cls}"><div class="wl-head"><span class="yl">YOUR LOGO</span><i></i></div><div class="wl-h"></div>
      <div class="wl-body"><i></i><i></i><i class="s"></i></div><div class="wl-stamp">Delivered under your brand</div></div>'''


SERVICES = [
    ("Newspaper, Editorial & Publication Design", "Pagination, editorial pages, supplements, magazines, books and annual reports.", newspaper, "span-7 tint-navy"),
    ("Creative Design", "Ad and social creative, presentations, illustration and packaging.", social, "span-5 tint-blue"),
    ("Print, Marketing & Production", "Flyers, posters, stationery, direct mail and print-ready artwork.", stationery, "span-4 tint-off"),
    ("Digital Design", "Web banners, email campaigns, infographics and digital editions.", web, "span-4 tint-off"),
    ("Branding & Corporate Communications", "Brand applications, company profiles, pitch decks and reports.", brandkit, "span-4 tint-off"),
    ("Specialist & Personal Stationery", "Memorial booklets, order of service, wedding stationery and retouching.", memorial, "span-12 tint-warm wide"),
]


def page(variant):
    warm = variant == "b"
    hi = '<span class="hi">White-Label</span>'
    arrow = '<span class="arr">→</span>'
    return f'''<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Mockup {variant.upper()}</title><style>
@font-face{{font-family:"Open Sans";src:url("{FONT}") format("woff2");font-weight:300 800}}
:root{{--navy:#14243A;--navy2:#1B3150;--navy3:#0E1B2C;--blue:#3478C8;--blue-d:#2B66AE;--blue-50:#E8F0FA;--off:#F4F6F8;--char:#222B36;--muted:#5A6676;--line:#DDE3EA;--white:#fff;
  --hi:{"linear-gradient(90deg,#E0856A,#E4A85C)" if warm else "none"};--hi2:{"#E0856A" if warm else "#7FA9DD"};--warm-grad:linear-gradient(135deg,#5E2A84,#E0856A 60%,#E4A85C)}}
*{{box-sizing:border-box;margin:0;padding:0}}body{{font-family:"Open Sans",sans-serif;color:var(--char);background:#fff;-webkit-font-smoothing:antialiased}}
.wrap{{max-width:1240px;margin:0 auto;padding:0 40px}}
h1,h2,h3{{color:var(--navy);letter-spacing:-.02em}}
.folio{{display:flex;align-items:center;gap:12px;font-size:12px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:var(--blue)}}
.folio:before{{content:"";width:28px;height:2px;background:{"var(--warm-grad)" if warm else "var(--blue)"}}}
.btn{{display:inline-flex;align-items:center;gap:8px;height:52px;padding:0 26px;border-radius:999px;font-weight:700;font-size:15px;text-decoration:none}}
.btn.p{{background:var(--blue);color:#fff;box-shadow:0 10px 24px -10px rgba(52,120,200,.7)}}.btn.s{{border:1.5px solid rgba(255,255,255,.35);color:#fff}}
.btn.w{{background:#fff;color:var(--navy)}}.btn.o{{border:1.5px solid rgba(255,255,255,.5);color:#fff}}
.arr{{display:inline-block}}
/* header + hero */
.hero{{position:relative;background:var(--navy);color:#fff;overflow:hidden}}
.hero:before{{content:"";position:absolute;inset:0;background:radial-gradient(60% 70% at 78% 40%,rgba(52,120,200,.42),transparent 70%),radial-gradient(40% 50% at 8% 100%,{"rgba(224,133,106,.16)" if warm else "rgba(52,120,200,.18)"},transparent 70%)}}
.hero:after{{content:"";position:absolute;inset:0;background-image:linear-gradient(rgba(255,255,255,.035) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.035) 1px,transparent 1px);background-size:64px 64px;mask-image:radial-gradient(70% 80% at 70% 40%,#000,transparent)}}
header{{position:relative;z-index:2;display:flex;align-items:center;justify-content:space-between;height:84px}}
.logo{{display:flex;align-items:center;gap:10px;color:#fff;text-decoration:none}}.logo i{{width:28px;height:28px;border-radius:50% 0 50% 0;transform:rotate(-20deg);background:var(--warm-grad)}}
.logo small{{display:block;font-size:10px;letter-spacing:.14em;opacity:.75;font-weight:600}}.logo b{{font-size:18px}}
nav{{display:flex;gap:30px;font-size:14px;font-weight:600;color:rgba(255,255,255,.85)}}.hdr-cta{{display:flex;gap:10px}}.hdr-cta .btn{{height:40px;padding:0 18px;font-size:13px}}
.hero-in{{position:relative;z-index:2;display:grid;grid-template-columns:1.05fr .95fr;gap:40px;align-items:center;padding:70px 0 110px}}
.hero h1{{color:#fff;font-size:66px;line-height:1.04;font-weight:800;margin:22px 0 26px}}
.hi{{{"background:var(--hi);-webkit-background-clip:text;background-clip:text;color:transparent" if warm else "color:#6FA3E0"}}}
.lead{{font-size:19px;line-height:1.6;color:rgba(255,255,255,.78);max-width:560px}}
.ctas{{display:flex;gap:14px;margin-top:36px}}
.trust{{display:flex;gap:26px;margin-top:40px;font-size:13px;color:rgba(255,255,255,.7)}}.trust span:before{{content:"✓";color:{"#E4A85C" if warm else "#6FA3E0"};font-weight:800;margin-right:8px}}
/* collage */
.collage{{position:relative;height:520px}}
.collage>*{{position:absolute;box-shadow:0 30px 60px -20px rgba(0,0,0,.55),0 0 0 1px rgba(255,255,255,.06)}}
.collage .w-paper{{left:40px;top:20px;width:300px;transform:rotate(-5deg)}}
.collage .w-social{{right:0;top:0;width:250px;transform:rotate(4deg)}}
.collage .w-brand{{right:24px;bottom:30px;width:270px;transform:rotate(-2deg)}}
.collage .w-card{{left:10px;bottom:40px;transform:rotate(6deg)}}
.chip-float{{position:absolute;z-index:3;left:250px;top:230px;background:#fff;color:var(--navy);border-radius:14px;padding:12px 16px;font-size:13px;font-weight:700;display:flex;align-items:center;gap:10px;box-shadow:0 20px 40px -12px rgba(0,0,0,.5)}}
.chip-float i{{width:30px;height:30px;border-radius:50%;background:{"var(--warm-grad)" if warm else "var(--blue)"};display:grid;place-items:center;color:#fff;font-style:normal}}
.chip-float small{{display:block;font-weight:500;color:var(--muted);font-size:11.5px}}
/* work pieces */
.w-paper{{background:#fff;border-radius:6px;padding:16px}}
.mast{{font-family:Georgia,serif;font-size:20px;color:var(--navy);text-align:center;letter-spacing:.02em}}.mast b{{font-style:italic}}
.rule2{{height:5px;border-top:2px solid var(--navy);border-bottom:1px solid var(--navy);margin:8px 0 12px}}
.lead-h{{height:14px;background:var(--navy);border-radius:2px;margin-bottom:6px}}.lead-h.s{{width:70%;opacity:.7}}
.pgrid{{display:grid;grid-template-columns:1.2fr 1fr;gap:10px;margin-top:10px}}
.photo{{height:120px;border-radius:3px;background:linear-gradient(160deg,#9fbfe6,#3478C8 60%,#14243A)}}
.txt{{display:flex;flex-direction:column;gap:6px}}.txt i{{display:block;background:repeating-linear-gradient(#cfd7e1 0 3px,transparent 3px 8px)}}
.cols3{{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-top:12px}}.cols3 span{{height:48px;background:repeating-linear-gradient(#dfe5ec 0 3px,transparent 3px 8px)}}
.w-social{{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;padding:8px;background:#fff;border-radius:10px}}
.w-social .t{{aspect-ratio:1;border-radius:6px;display:grid;place-items:center;text-align:center;color:#fff;font-size:12px;line-height:1.1}}
.t1{{background:var(--navy)}}.t2{{background:linear-gradient(135deg,#9fbfe6,#3478C8)}}.t3{{background:{"#E0856A" if warm else "#2B66AE"}}}.t4{{background:var(--off)}}.t5{{background:var(--blue)}}.t6{{background:linear-gradient(135deg,#14243A,#3478C8)}}
.w-flyer{{background:#fff;border-radius:6px;overflow:hidden;width:170px}}.fl-top{{height:150px;background:linear-gradient(160deg,var(--blue),var(--navy));color:#fff;padding:14px;font-size:20px;line-height:1.05}}
.fl-lines{{padding:12px;display:grid;gap:7px}}.fl-lines i,.w-card i,.w-memo i,.wl-body i{{display:block;height:6px;background:#d5dce5;border-radius:3px}}.fl-lines i.s,.w-card i.s,.w-memo i.s,.wl-body i.s{{width:60%}}
.w-card{{width:200px;background:#fff;border-radius:8px;padding:16px;display:grid;gap:8px}}.w-card b{{color:var(--navy);font-size:15px}}.w-card .dot{{width:22px;height:22px;border-radius:6px;background:{"var(--warm-grad)" if warm else "var(--blue)"}}}
.w-brand{{background:#fff;border-radius:10px;padding:16px;display:grid;grid-template-columns:70px 1fr;gap:12px}}
.bk-logo{{grid-row:span 2;width:70px;height:70px;border-radius:12px;background:var(--navy);color:#fff;display:grid;place-items:center;font-size:30px;font-weight:800}}
.sw{{display:flex;gap:6px}}.sw i{{flex:1;height:30px;border-radius:5px}}.bk-type b{{font-size:26px;color:var(--navy)}}.bk-type span{{display:block;font-size:11px;color:var(--muted)}}
.w-web{{background:#fff;border-radius:8px;overflow:hidden;width:240px}}.w-web .bar{{display:flex;gap:4px;padding:8px;background:var(--off)}}.w-web .bar i{{width:7px;height:7px;border-radius:50%;background:#c3ccd7}}
.wb-hero{{padding:14px;background:linear-gradient(135deg,var(--navy),#24456f);display:grid;gap:6px}}.wb-hero b{{height:10px;background:#fff;border-radius:2px;width:80%}}.wb-hero b.s{{width:55%;opacity:.6}}.wb-hero span{{width:60px;height:16px;border-radius:9px;background:var(--blue);margin-top:4px}}
.wb-grid{{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;padding:10px}}.wb-grid i{{height:46px;border-radius:4px;background:var(--blue-50)}}
.w-memo{{width:190px;background:#fffdf8;border-radius:6px;padding:16px;text-align:center;display:grid;gap:7px;justify-items:center;border:1px solid #ece4d6}}
.m-ph{{width:70px;height:84px;border-radius:40px 40px 6px 6px;background:linear-gradient(160deg,#cbd5e1,#8a9ab0)}}.w-memo b{{font-family:Georgia,serif;font-style:italic;color:var(--navy);font-size:15px}}.w-memo span{{font-size:11px;color:var(--muted)}}.w-memo i{{width:80%}}
.w-wl{{width:300px;background:#fff;border-radius:8px;padding:18px;display:grid;gap:10px}}
.wl-head{{display:flex;justify-content:space-between;align-items:center}}.yl{{font-size:11px;font-weight:800;letter-spacing:.1em;padding:6px 10px;border:1.5px dashed var(--blue);border-radius:6px;color:var(--blue)}}.wl-head i{{width:60px;height:6px;background:#d5dce5;border-radius:3px}}
.wl-h{{height:90px;border-radius:5px;background:linear-gradient(135deg,var(--blue-50),#cfdcec)}}.wl-body{{display:grid;gap:7px}}
.wl-stamp{{justify-self:start;font-size:11px;font-weight:700;padding:5px 10px;border-radius:999px;background:{"#FBEDE6;color:#9a4a33" if warm else "var(--blue-50);color:var(--blue-d)"}}}
/* marquee strip */
.strip{{background:var(--navy3);color:rgba(255,255,255,.8);padding:22px 0}}.strip .wrap{{display:flex;gap:12px;align-items:center;overflow:hidden;white-space:nowrap}}
.strip b{{font-size:11px;letter-spacing:.16em;color:rgba(255,255,255,.5);margin-right:10px}}.strip span{{border:1px solid rgba(255,255,255,.14);border-radius:999px;padding:8px 16px;font-size:13.5px;font-weight:600}}
/* facts */
.facts{{background:#fff;padding:90px 0 20px}}.facts .wrap{{display:grid;grid-template-columns:repeat(4,1fr);border-top:1px solid var(--line)}}
.fact{{padding:34px 28px 10px 0}}.fact+.fact{{padding-left:28px;border-left:1px solid var(--line)}}
.fact b{{display:block;font-size:54px;font-weight:800;line-height:1;letter-spacing:-.03em;{"background:var(--warm-grad);-webkit-background-clip:text;background-clip:text;color:transparent" if warm else "color:var(--blue)"}}}
.fact span{{display:block;margin-top:12px;font-size:15px;color:var(--muted);line-height:1.5}}
/* services bento */
.sec{{padding:100px 0}}.sec-head{{display:flex;justify-content:space-between;align-items:end;margin-bottom:44px}}
.sec h2{{font-size:46px;line-height:1.1;font-weight:800;margin-top:16px;max-width:700px}}.link{{font-weight:700;color:var(--blue-d);text-decoration:none;font-size:15px}}
.bento{{display:grid;grid-template-columns:repeat(12,1fr);gap:20px}}
.svc{{position:relative;border-radius:24px;padding:30px;overflow:hidden;min-height:340px;display:flex;flex-direction:column}}
.span-7{{grid-column:span 7}}.span-5{{grid-column:span 5}}.span-4{{grid-column:span 4}}.span-12{{grid-column:span 12}}
.svc h3{{font-size:22px;line-height:1.25;font-weight:700;max-width:420px}}.svc p{{margin-top:10px;font-size:15px;line-height:1.55;color:var(--muted);max-width:420px}}
.svc .art{{margin-top:auto;padding-top:26px;display:flex;justify-content:center}}.svc .art>*{{box-shadow:0 24px 40px -18px rgba(20,36,58,.45)}}
.svc .more{{position:absolute;right:26px;top:26px;width:40px;height:40px;border-radius:50%;display:grid;place-items:center;background:#fff;color:var(--navy);font-weight:700;box-shadow:0 4px 12px rgba(20,36,58,.12)}}
.tint-navy{{background:var(--navy)}}.tint-navy h3{{color:#fff}}.tint-navy p{{color:rgba(255,255,255,.7)}}
.tint-navy:before{{content:"";position:absolute;inset:0;background:radial-gradient(60% 60% at 80% 100%,rgba(52,120,200,.45),transparent)}}.tint-navy>*{{position:relative}}
.tint-navy .art>.w-paper{{width:420px;transform:translateY(40px) rotate(-3deg)}}
.tint-blue{{background:var(--blue-50)}}.tint-blue .art>*{{width:380px;transform:rotate(3deg) translateY(10px)}}.tint-blue .art{{padding-top:40px}}
.tint-off{{background:var(--off)}}
.tint-warm{{background:{"linear-gradient(120deg,#FBEDE6,#FDF4E7)" if warm else "var(--off)"};flex-direction:row;align-items:center;gap:40px;min-height:260px}}
.tint-warm .art{{margin:0 60px 0 auto;padding:0;gap:20px}}.tint-warm .art>*:nth-child(2){{transform:rotate(4deg) translateY(10px)}}
/* white-label */
.wl{{background:var(--off)}}.wl .wrap{{display:grid;grid-template-columns:1fr 1fr;gap:70px;align-items:center}}
.wl p.l{{font-size:18px;line-height:1.65;color:var(--muted);margin-top:20px}}
.checks{{list-style:none;margin-top:28px;display:grid;gap:14px}}.checks li{{display:flex;gap:12px;font-weight:600;color:var(--navy)}}
.checks li:before{{content:"✓";flex:none;width:26px;height:26px;border-radius:50%;display:grid;place-items:center;font-size:13px;color:#fff;background:{"var(--warm-grad)" if warm else "var(--blue)"}}}
.wl-art{{position:relative;height:440px;border-radius:28px;background:var(--navy);overflow:hidden}}
.wl-art:before{{content:"";position:absolute;inset:0;background:radial-gradient(60% 60% at 30% 20%,rgba(52,120,200,.5),transparent)}}
.wl-art>.w-wl{{position:absolute;left:70px;top:60px;transform:rotate(-4deg);box-shadow:0 30px 60px -20px rgba(0,0,0,.6)}}
.wl-art>.w-card{{position:absolute;right:50px;bottom:60px;transform:rotate(5deg);box-shadow:0 30px 60px -20px rgba(0,0,0,.6)}}
/* steps */
.steps{{display:grid;grid-template-columns:repeat(5,1fr);gap:16px}}
.step{{border-radius:20px;padding:26px;background:#fff;border:1px solid var(--line);min-height:220px;position:relative}}
.step .n{{font-size:44px;font-weight:800;line-height:1;{"background:var(--warm-grad);-webkit-background-clip:text;background-clip:text;color:transparent" if warm else "color:var(--blue)"}}}
.step h3{{font-size:19px;margin-top:22px}}.step p{{font-size:14px;line-height:1.55;color:var(--muted);margin-top:8px}}
.step.on{{background:var(--navy);border-color:var(--navy)}}.step.on .n{{{"background:var(--hi);-webkit-background-clip:text;background-clip:text;color:transparent" if warm else "color:#6FA3E0"}}}.step.on h3{{color:#fff}}.step.on p{{color:rgba(255,255,255,.7)}}
.track{{height:4px;border-radius:2px;background:var(--line);margin:34px 0 0;position:relative}}.track i{{position:absolute;left:0;top:0;bottom:0;width:62%;border-radius:2px;background:{"var(--warm-grad)" if warm else "var(--blue)"}}}
/* cta */
.cta{{padding:0 0 100px}}.cta-box{{position:relative;border-radius:32px;overflow:hidden;padding:72px;display:grid;grid-template-columns:1.3fr 1fr;gap:40px;align-items:center;
  background:{"var(--navy)" if warm else "var(--blue)"};color:#fff}}
.cta-box:before{{content:"";position:absolute;inset:0;background:{"radial-gradient(50% 80% at 100% 0%,rgba(224,133,106,.35),transparent),radial-gradient(50% 80% at 0% 100%,rgba(52,120,200,.45),transparent)" if warm else "radial-gradient(60% 90% at 100% 0%,rgba(255,255,255,.18),transparent),radial-gradient(50% 80% at 0% 100%,rgba(20,36,58,.35),transparent)"}}}
.cta-box>*{{position:relative}}.cta h2{{color:#fff;font-size:44px;line-height:1.1}}.cta p{{font-size:17px;line-height:1.6;color:rgba(255,255,255,.85);margin-top:16px}}
.expect{{list-style:none;display:grid;gap:12px;background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.2);border-radius:20px;padding:26px}}.expect li{{font-weight:600}}.expect li:before{{content:"✓  "}}
footer{{background:var(--navy3);color:rgba(255,255,255,.6);padding:50px 0;font-size:13px}}footer .wrap{{display:flex;justify-content:space-between}}
.tag{{position:absolute;top:96px;right:40px;z-index:9;background:#111;color:#fff;font-size:13px;font-weight:700;padding:8px 16px;border-radius:999px;opacity:.85}}
</style></head><body>
<div class="tag">Option {variant.upper()} — {"Warm (palette + logo-gradient accent)" if warm else "Refined (agreed palette only)"}</div>
<section class="hero"><div class="wrap">
  <header><a class="logo"><i></i><span><small>VIORA</small><b>Memories in Prints</b></span></a>
    <nav><span>Services ⌄</span><span>White-Label</span><span>Industries</span><span>How We Work</span><span>About</span></nav>
    <div class="hdr-cta"><a class="btn s">Client Login</a><a class="btn p">Request a Quote</a></div></header>
  <div class="hero-in"><div>
      <div class="folio" style="color:{"#E4A85C" if warm else "#6FA3E0"}">Global creative design &amp; white-label production</div>
      <h1>Your Global {hi} Design &amp; Creative Production Partner.</h1>
      <p class="lead">Dependable design capacity for publishers, printers, agencies and brands worldwide — from a single brief to an ongoing partnership.</p>
      <div class="ctas"><a class="btn p">Request a Quote</a><a class="btn s">Explore Services {arrow}</a></div>
      <div class="trust"><span>Reply within 24 hrs</span><span>NDA available</span><span>Your brand, not ours</span></div>
    </div>
    <div class="collage">{newspaper()}{social()}{brandkit()}{card()}
      <div class="chip-float"><i>✓</i><div>Proof v2 approved<small>Supplement · 8pp · on deadline</small></div></div></div>
  </div></div></section>
<div class="strip"><div class="wrap"><b>SERVING</b>{"".join(f"<span>{i}</span>" for i in INDUSTRIES)}</div></div>
<section class="facts"><div class="wrap">
  <div class="fact"><b>24 hrs</b><span>Reply to every enquiry within one working day.</span></div>
  <div class="fact"><b>6</b><span>Service lines, from newspapers to brand kits.</span></div>
  <div class="fact"><b>5</b><span>Regions served remotely, across time zones.</span></div>
  <div class="fact"><b>NDA</b><span>Available on every engagement; white-label by default.</span></div>
</div></section>
<section class="sec"><div class="wrap">
  <div class="sec-head"><div><div class="folio">02 — Services</div><h2>Creative Design Across Formats and Industries</h2></div><a class="link">All services →</a></div>
  <div class="bento">{"".join(f'<article class="svc {c}"><span class="more">↗</span><h3>{t}</h3><p>{d}</p><div class="art">{fn()}{memorial() if "wide" in c else ""}</div></article>' for t, d, fn, c in SERVICES)}</div>
</div></section>
<section class="sec wl"><div class="wrap">
  <div><div class="folio">03 — White-label</div><h2>Your Brand on Every File. Our Team Behind It.</h2>
    <p class="l">Agencies, publishers and printers use Viora as their own production studio — scoped to your workflow, delivered under your name.</p>
    <ul class="checks"><li>No Viora branding on deliverables</li><li>Your templates, file specs and standards</li><li>Overflow capacity for peaks and deadlines</li></ul>
    <div class="ctas"><a class="btn p">Explore White-Label {arrow}</a></div></div>
  <div class="wl-art">{whitelabel()}{card()}</div>
</div></section>
<section class="sec"><div class="wrap">
  <div class="sec-head"><div><div class="folio">04 — How we work</div><h2>Five Clear Steps From Brief to Print-Ready Files</h2></div><a class="link">How we work →</a></div>
  <div class="steps">{"".join(f'<div class="step{" on" if i == 2 else ""}"><div class="n">0{i+1}</div><h3>{n}</h3><p>{d}</p></div>' for i, (n, d) in enumerate(STEPS))}</div>
  <div class="track"><i></i></div>
</div></section>
<section class="cta"><div class="wrap"><div class="cta-box">
  <div><h2>Tell Us What You Need. We'll Reply Within 24 Hours.</h2><p>Share your formats, volumes and deadlines. We'll come back with a clear scope and quote — NDA available.</p>
    <div class="ctas"><a class="btn w">Request a Quote</a><a class="btn o">See How We Work</a></div></div>
  <ul class="expect"><li>Reply within one working day</li><li>Clear scope before work starts</li><li>Agreed revision rounds</li><li>Files delivered under your brand</li></ul>
</div></div></section>
<footer><div class="wrap"><span>© Viora Memories In Prints Pvt Ltd</span><span>Services · White-Label · Industries · About · Contact</span></div></footer>
</body></html>'''


for v in ("a", "b"):
    html = ROOT / f"{v}.html"
    html.write_text(page(v), encoding="utf-8")
    subprocess.run([CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--force-device-scale-factor=1",
                    f"--screenshot={ROOT / f'{v}.png'}", "--window-size=1440,4880", html.as_uri()], check=True, capture_output=True)
    print("wrote", v)
