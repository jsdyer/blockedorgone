"""Publish readable evidence for each saved hostname from the same snapshot as the charts."""
from collections import defaultdict
from datetime import date, timedelta
from html import escape
import re
from urllib.parse import urlencode
from xml.etree import ElementTree

BASE = "https://coolcode.ca/blockedorgone/"
SOURCE = "https://explorer.ooni.org/search?"
OUTCOMES = (("ok", "No anomaly"), ("anomaly", "Anomaly"), ("confirmed", "Confirmed by OONI"), ("failure", "Failed test"))


def timing(case):
    if case.get("days"):
        return f'Saved {case["days"]}-day window. We check daily and retain the last available copy if a check fails.'
    return 'Historical case. The test dates stay fixed even when we retrieve the records again.'


def case_section(case):
    since = date.fromisoformat(case["since"])
    until = date.fromisoformat(case["until"])
    through = until - timedelta(days=1)
    rows = case["rows"]
    measured = {row["date"]: row for row in rows}
    totals = {key: sum(row[key] for row in rows) for key, _ in OUTCOMES}
    url = SOURCE + urlencode(dict(domain=case["domain"], probe_cc=case["code"], since=since,
                                  until=until, test_name="web_connectivity"))
    period_days = (until - since).days
    items = []
    for i in range(period_days):
        day = (since + timedelta(days=i)).isoformat()
        row = measured.get(day)
        cells = "".join(f"<td>{row[key]:,}</td>" for key, _ in OUTCOMES) if row else '<td colspan="4">No measurements</td>'
        items.append(f'<tr><th scope="row">{day}</th>{cells}</tr>')
    headers = "".join(f'<th scope="col">{label}</th>' for _, label in OUTCOMES)
    report = f' · <a href="{escape(case["report"], quote=True)}">OONI’s published finding</a>' if case.get("report") else ""
    capture = escape(case["capturedAt"][:10])
    data = " · ".join(f"{totals[key]:,} {label.lower()}" for key, label in OUTCOMES)
    return f'''<section class="panel"><h2>{escape(case["country"])} · {since} through {through}</h2>
<p><strong>{timing(case)}</strong></p><p>{escape(case["description"])}</p><p><a href="../../countries/{case["code"].lower()}/">More evidence from {escape(case["country"])}</a></p><p><strong>{sum(totals.values()):,} measurements</strong> on {len(measured)} of {period_days} UTC days. Retrieved {capture} UTC.</p>
<p>{data}</p><details class="table-details"><summary>Daily counts and gaps</summary><div class="table-scroll"><table><caption>{escape(case["domain"])} in {escape(case["country"])} (UTC)</caption><thead><tr><th scope="col">Date</th>{headers}</tr></thead><tbody>{"".join(items)}</tbody></table></div></details>
<p><a href="../../?case={escape(case["id"], quote=True)}#cases">Open the interactive chart</a> · <a href="{escape(url, quote=True)}">View source measurements</a>{report}</p></section>'''


def country_guides(dist, cases, sitemap):
    """Index country evidence without treating unlike periods as a national score."""
    grouped = defaultdict(list)
    for c in cases:
        if c.get("capturedAt") and c.get("rows"):
            if not re.fullmatch("[A-Z]{2}", c["code"]):
                raise ValueError("Expected country code")
            grouped[c["code"]].append(c)
    base = dist / "countries"
    base.mkdir(exist_ok=True)

    def publish(code, title, description, content):
        path = f"countries/{code.lower()}/" if code else "countries/"
        url = BASE + path
        depth = "../../" if code else "../"
        ElementTree.SubElement(ElementTree.SubElement(sitemap, "url"), "loc").text = url
        dest = dist / path
        dest.mkdir(exist_ok=True)
        (dest / "index.html").write_text(f'''<!doctype html><html lang="en-CA"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>{title} · CoolCode</title>
<meta name="description" content="{description}"><link rel="canonical" href="{url}"><link rel="stylesheet" href="{depth}styles.css"><link rel="icon" href="{depth}monitor.svg">
<script defer src="/assets/tool-metrics.js" referrerpolicy="no-referrer"></script></head><body>
<header class="masthead"><nav class="top wrap"><a href="https://coolcode.ca/">CoolCode.ca</a><a href="{depth}">Blocked or Gone?</a></nav></header>
<main class="wrap main evidence"><h1>{title}</h1><p>{description}</p>
<p>These are saved tests from participating networks. Opening this page never tests a site. Sampling varies by website and date. A failed test, an anomaly or a missing day cannot establish that a site was blocked. Confirmed counts use OONI’s classification.</p>
{content}<p><a href="{depth}countries/">Browse countries</a> · <a href="{depth}domains/">Browse websites</a></p>
<p>Adapted daily counts © Open Observatory of Network Interference (OONI), <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/">CC BY-NC-SA 4.0</a>. <a href="https://ooni.org/nettest/web-connectivity/">Method</a>.</p>
</main></body></html>''', encoding="utf8")

    directory = []
    for code, periods in sorted(grouped.items(),key=lambda item:item[1][0]["country"]):
        name = escape(periods[0]["country"])
        hosts = sorted({escape(c["domain"]) for c in periods})
        directory.append(f'<li><a href="./{code.lower()}/">{name}</a> · {", ".join(hosts)}</li>')
        parts = []
        for c in sorted(periods,key=lambda x:x["since"],reverse=True):
            through = date.fromisoformat(c["until"]) - timedelta(days=1)
            length = (through-date.fromisoformat(c["since"])).days+1
            totals = {k:sum(r[k] for r in c["rows"]) for k,_ in OUTCOMES}
            total = sum(totals.values())
            domain = escape(c["domain"])
            counts = " · ".join(f'{totals[k]:,} {label.lower()}' for k,label in OUTCOMES)
            matched = [other for other in cases if other["domain"]==c["domain"] and other["code"]!=code and
                       other["since"]==c["since"] and other["until"]==c["until"] and other.get("rows")]
            links = []
            for other in matched:
                query = escape(urlencode({"case":c["id"],"compare":other["id"],"view":"share"}))
                links.append(f'<a href="../../?{query}#cases">Compare with {escape(other["country"])}</a>')
            pair_links = " · ".join(links)
            query = escape(urlencode({"case":c["id"]}))
            parts.append(f'''<section class="panel"><h2>{domain} · {c["since"]} through {through} UTC</h2>
<p><strong>{timing(c)}</strong></p><p>{escape(c["description"])}</p><p><strong>{total:,} tests on {len(c["rows"])} of {length} days</strong> · retrieved {escape(c["capturedAt"][:10])} UTC</p>
<p>{counts}</p><p><a href="../../?{query}#cases">Explore days and networks</a> · <a href="../../domains/{domain}/">Source evidence</a></p><p>{pair_links}</p></section>''')
        publish(code, f"Website access measurements in {name}", f"Explore {len(periods)} saved OONI periods in {name}. Compare daily results, coverage gaps and available network observations.", "".join(parts))
    publish("", "Website access evidence by country", "Choose a country for saved OONI measurements and comparisons covering the same website and dates.", "<ul>"+"".join(directory)+"</ul>")


def write_guides(dist, cases):
    groups = defaultdict(list)
    for case in cases:
        if case.get("capturedAt") and case.get("rows"):
            domain = case["domain"]
            if not re.fullmatch(r"[a-z0-9-]+(?:\.[a-z0-9-]+)+", domain):
                raise ValueError(f"Invalid saved hostname: {domain}")
            groups[domain].append(case)
    links = []
    directory_items = []
    sitemap = ElementTree.Element("urlset", xmlns="http://www.sitemaps.org/schemas/sitemap/0.9")
    ElementTree.SubElement(ElementTree.SubElement(sitemap, "url"), "loc").text = BASE
    directory_url = BASE + "domains/"
    ElementTree.SubElement(ElementTree.SubElement(sitemap, "url"), "loc").text = directory_url
    countries = set()
    period_count = 0
    for domain, periods in groups.items():
        labels = sorted({case["country"] for case in periods})
        countries.update(labels)
        period_count += len(periods)
        locations = ", ".join(labels)
        route = f"domains/{domain}/"
        canonical = BASE + route
        ElementTree.SubElement(ElementTree.SubElement(sitemap, "url"), "loc").text = canonical
        place_label = escape(locations)
        links.append(f'<li><a href="./{route}">{domain}</a><span>{place_label}</span></li>')
        title = f"{domain} connectivity measurements in {place_label}"
        description = f"Explore dated OONI Web Connectivity results for {domain} in {place_label}, with daily counts, coverage gaps and original measurement links."
        period_links = []
        for case in periods:
            through = date.fromisoformat(case["until"]) - timedelta(days=1)
            country = escape(case["country"])
            interval = f'{case["since"]} through {through} UTC'
            kind = "Rolling window" if case.get("days") else "Historical period"
            period_links.append(f'<li><a href="../?case={escape(case["id"], quote=True)}#cases">{country} · {interval}</a> ({kind.lower()})<p>{escape(case["description"])}</p></li>')
        directory_items.append((domain, f'<section class="panel"><h2><a href="./{domain}/">{domain}</a></h2><ul>{"".join(period_links)}</ul></section>'))
        sections = "".join(case_section(case) for case in periods)
        html = f'''<!doctype html><html lang="en-CA"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{title} · CoolCode</title><meta name="description" content="{description}"><link rel="canonical" href="{canonical}"><link rel="stylesheet" href="../../styles.css"><link rel="icon" href="../../monitor.svg"><script defer src="/assets/tool-metrics.js" referrerpolicy="no-referrer"></script></head>
<body><header class="masthead"><nav class="top wrap"><a href="https://coolcode.ca/">CoolCode.ca</a><a href="../../">Blocked or Gone?</a></nav></header>
<main class="wrap main evidence"><h1>{title}</h1><p>These saved tests describe participating networks on the dates shown. They cannot tell you whether a site works today. An anomaly can reflect interference, a network error or a site outage. Days without measurements have no observed outcome.</p>
{sections}<p>Data and adapted counts © Open Observatory of Network Interference (OONI), <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/">CC BY-NC-SA 4.0</a>. <a href="https://ooni.org/nettest/web-connectivity/">How OONI tests web connectivity</a>.</p>
<p><a href="../">Browse other websites</a></p></main></body></html>'''
        destination = dist / route
        destination.mkdir(parents=True, exist_ok=True)
        (destination / "index.html").write_text(html, encoding="utf8")
    title = "OONI website measurement directory"
    description = "Find saved OONI evidence by hostname, country and measurement period. Open a domain for daily counts, dates without tests and the original sources."
    directory_html = f'''<!doctype html><html lang="en-CA"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{title} · CoolCode</title><meta name="description" content="{description}"><link rel="canonical" href="{directory_url}"><link rel="stylesheet" href="../styles.css"><link rel="icon" href="../monitor.svg"><script defer src="/assets/tool-metrics.js" referrerpolicy="no-referrer"></script></head>
<body><header class="masthead"><nav class="top wrap"><a href="https://coolcode.ca/">CoolCode.ca</a><a href="../">Blocked or Gone?</a></nav></header>
<main class="wrap main evidence"><h1>{title}</h1><p>{description}</p><p>{period_count} periods across {len(groups)} websites and {len(countries)} countries. Rolling windows reflect the latest saved check. Historical periods retain their original dates.</p>
{"".join(item for _, item in sorted(directory_items))}<p>Source: <a href="https://explorer.ooni.org/">OONI Explorer</a>. Adapted measurements © Open Observatory of Network Interference (OONI), <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/">CC BY-NC-SA 4.0</a>.</p></main></body></html>'''
    (dist / "domains").mkdir(exist_ok=True)
    (dist / "domains/index.html").write_text(directory_html, encoding="utf8")
    country_guides(dist, cases, sitemap)
    ElementTree.ElementTree(sitemap).write(dist / "sitemap.xml", encoding="utf-8", xml_declaration=True)
    rolling_count = sum(bool(c.get("days")) for periods in groups.values() for c in periods)
    summary = f"{period_count-rolling_count} historical periods and {rolling_count} regularly updated samples across {len(groups)} websites and {len(countries)} countries. Choose a case to see where tests ran and what happened."
    guides = f'<section class="domain-guides" id="saved-domains"><h2>Browse evidence by website</h2><p><a href="./countries/">Browse evidence by country</a></p><ul>{"".join(links)}</ul><a href="./domains/">Browse websites and measurement periods</a></section>'
    path = dist / "index.html"
    page = path.read_text(encoding="utf8").replace("<!-- coverage-summary -->", summary).replace("<!-- domain-guides -->", guides)
    featured = []
    ids = {c["id"] for c in cases if c.get("rows")}
    for c in sorted(cases, key=lambda c:not c.get("default")):
        if c.get("featured") and c["id"] in ids:
            args = {"case":c["id"],"view":"share"}
            if c.get("compare") in ids:
                args["compare"] = c["compare"]
            featured.append(f'<a href="?{escape(urlencode(args))}#day-story">{escape(c["featured"])}</a>')
    page = page.replace("<!-- featured -->", " ".join(featured))
    rolling = []
    for c in sorted(cases,key=lambda item:item.get("domain","")):
        if not c.get("days") or not c.get("rows"):
            continue
        totals = [sum(r[k] for r in c["rows"]) for k,_ in OUTCOMES]
        cells = "".join(f"<td>{n:,}</td>" for n in totals)
        url = escape(urlencode({"case":c["id"]}))
        through = date.fromisoformat(c["until"]) - timedelta(days=1)
        rolling.append(f'<tr><th scope="row"><a href="?{url}#cases">{escape(c["domain"])}</a></th><td>{escape(c["code"])}</td><td>{through}</td><td>{len(c["rows"])} / {c["days"]}</td><td>{sum(totals):,}</td>{cells}</tr>')
    headers = "".join(f'<th scope="col">{label}</th>' for _,label in OUTCOMES)
    overview = f'<details class="rolling"><summary>Recent tests across {len(rolling)} rolling periods</summary><div class="table-scroll"><table><caption>Choose a website for network details. Each row ends on the UTC date shown.</caption><thead><tr><th>Website</th><th>Country</th><th>Through</th><th>Days tested</th><th>Tests</th>{headers}</tr></thead><tbody>{"".join(rolling)}</tbody></table></div></details>'
    page = page.replace("<!-- rolling-overview -->", overview if rolling else "")
    path.write_text(page, encoding="utf8")
