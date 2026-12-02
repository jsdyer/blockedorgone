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
<p>{escape(case["description"])}</p><p><strong>{sum(totals.values()):,} measurements</strong> on {len(measured)} of {period_days} UTC days. Retrieved {capture} UTC.</p>
<p>{data}</p><details class="table-details"><summary>Daily counts and gaps</summary><div class="table-scroll"><table><caption>{escape(case["domain"])} in {escape(case["country"])} (UTC)</caption><thead><tr><th scope="col">Date</th>{headers}</tr></thead><tbody>{"".join(items)}</tbody></table></div></details>
<p><a href="../../?case={escape(case["id"], quote=True)}#cases">Open the interactive chart</a> · <a href="{escape(url, quote=True)}">View source measurements</a>{report}</p></section>'''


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
<title>{title} · CoolCode</title><meta name="description" content="{description}"><link rel="canonical" href="{canonical}"><link rel="stylesheet" href="../../styles.css"><script defer src="/assets/tool-metrics.js" referrerpolicy="no-referrer"></script></head>
<body><header class="masthead"><nav class="top wrap"><a href="https://coolcode.ca/">CoolCode.ca</a><a href="../../">Blocked or Gone?</a></nav></header>
<main class="wrap main evidence"><h1>{title}</h1><p>Each period covers tests contributed by participating networks. An anomaly can reflect interference, a network error or a site outage. Days without measurements have no observed outcome.</p>
{sections}<p>Data and adapted counts © Open Observatory of Network Interference (OONI), <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/">CC BY-NC-SA 4.0</a>. <a href="https://ooni.org/nettest/web-connectivity/">How OONI tests web connectivity</a>.</p>
<p><a href="../">Browse other websites</a></p></main></body></html>'''
        destination = dist / route
        destination.mkdir(parents=True, exist_ok=True)
        (destination / "index.html").write_text(html, encoding="utf8")
    title = "OONI website measurement directory"
    description = "Find saved OONI evidence by hostname, country and measurement period. Open a domain for daily counts, dates without tests and the original sources."
    directory_html = f'''<!doctype html><html lang="en-CA"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{title} · CoolCode</title><meta name="description" content="{description}"><link rel="canonical" href="{directory_url}"><link rel="stylesheet" href="../styles.css"><script defer src="/assets/tool-metrics.js" referrerpolicy="no-referrer"></script></head>
<body><header class="masthead"><nav class="top wrap"><a href="https://coolcode.ca/">CoolCode.ca</a><a href="../">Blocked or Gone?</a></nav></header>
<main class="wrap main evidence"><h1>{title}</h1><p>{description}</p><p>{period_count} periods across {len(groups)} websites and {len(countries)} countries. Rolling windows reflect the latest saved check. Historical periods retain their original dates.</p>
{"".join(item for _, item in sorted(directory_items))}<p>Source: <a href="https://explorer.ooni.org/">OONI Explorer</a>. Adapted measurements © Open Observatory of Network Interference (OONI), <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/">CC BY-NC-SA 4.0</a>.</p></main></body></html>'''
    (dist / "domains").mkdir(exist_ok=True)
    (dist / "domains/index.html").write_text(directory_html, encoding="utf8")
    ElementTree.ElementTree(sitemap).write(dist / "sitemap.xml", encoding="utf-8", xml_declaration=True)
    summary = f"{period_count} saved measurement periods across {len(groups)} websites and {len(countries)} countries. Filter by website or country to compare dates and outcomes."
    guides = f'<section class="domain-guides" id="saved-domains"><h2>Browse evidence by website</h2><ul>{"".join(links)}</ul><a href="./domains/">Browse websites and measurement periods</a></section>'
    path = dist / "index.html"
    page = path.read_text(encoding="utf8").replace("<!-- coverage-summary -->", summary).replace("<!-- domain-guides -->", guides)
    path.write_text(page, encoding="utf8")
