"""Run after the offline build with Playwright and Chromium available."""
import csv
import os
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright, expect

root=Path(__file__).resolve().parents[1]
server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=root/'dist'))
Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'))
    page=browser.new_page()
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.route('**/assets/tool-metrics.js',lambda r:r.fulfill(body='',content_type='text/javascript'))
    page.goto(f'http://127.0.0.1:{server.server_port}/?case=archive-id&compare=archive-id-reference-ca&view=share#cases')
    expect(page.locator('#second-caption')).to_contain_text('Canada')
    expect(page.locator('#selection-date')).to_contain_text('Indonesia')
    assert page.locator('#chart button').count()==page.locator('#second-chart button').count()
    assert page.locator('#chart button[aria-pressed=true]').count()==1
    expect(page.locator('#timing')).to_contain_text('Historical case')
    expect(page.locator('#readout')).to_contain_text('Blocking confirmed in 2 of 3 tests')
    expect(page.locator('#readout')).to_contain_text('9 without an anomaly')
    expect(page.locator('#contrast-count')).to_contain_text('4 days')
    expect(page.locator('#ribbon .date-cell')).to_have_count(16)
    page.click('#contrast')
    expect(page.locator('#story-day')).to_have_value('2025-05-27')
    page.locator('.date-cell[aria-pressed="true"]').press('ArrowLeft')
    expect(page.locator('#story-day')).to_have_value('2025-05-26')
    expect(page.locator('#takeaway')).to_contain_text('worldwide outage')
    expect(page.locator('.sampling strong').first).to_have_text('15 of 16 days tested')
    expect(page.locator('.sampling strong').last).to_have_text('16 of 16 days tested')
    expect(page.locator('.sampling')).to_contain_text('18 known networks')
    expect(page.locator('#history-year')).to_have_attribute('href','https://coolcode.ca/domain-biography/?domain=archive.org&from=2025&to=2025')
    page.locator('.sample-day[aria-label^="2025-05-25"]').click()
    expect(page.locator('#sample-reading')).to_contain_text('No tests')
    assert 'day=2025-05-25' in page.locator('#sample-link').get_attribute('href')
    page.locator('.sample-day[aria-label^="2025-05-26"]').click()
    expect(page.locator('#sample-reading')).to_contain_text('3 tests')
    page.click('#prev')
    expect(page.locator('#readout')).to_contain_text('No tests saved')
    page.click('#block-day')
    expect(page.locator('#story-day')).to_have_value('2025-05-26')
    page.click('#next')
    expect(page.locator('#inspect-day')).to_have_value('2025-05-27')
    page.locator('#inspect-day').fill('2025-05-25')
    expect(page.locator('#selection-outcomes')).to_contain_text('No measurements')
    with page.expect_download() as download:
        page.locator('#download').click()
    with download.value.path().open() as f:
        rows=list(csv.DictReader(f))
    assert any(r['coverage']=='gap' and r['ok']=='' for r in rows)
    assert {r['country'] for r in rows}=={'CA','ID'}
    page.locator('#compare').select_option('archive-id')
    page.locator('#network').select_option(index=1)
    page.locator('#other-network').select_option(index=2)
    link=page.locator('#share-view').evaluate('a=>a.href')
    first=page.locator('#network').input_value()
    second=page.locator('#other-network').input_value()
    page.evaluate('Object.defineProperty(navigator,"clipboard",{value:undefined})')
    page.click('#copy-day')
    expect(page.locator('#manual')).to_have_value(link.replace('#cases','#day-story'))
    page.goto(link)
    expect(page.locator('#network')).to_have_value(first)
    expect(page.locator('#other-network')).to_have_value(second)
    assert 'probe_asn=AS'+first in page.locator('#day-link').get_attribute('href')
    page.locator('#second-chart button[aria-pressed=true]').press('ArrowRight')
    expect(page.locator('#inspect-day')).to_have_value('2025-05-26')
    page.locator('#period-filter').select_option('confirmed')
    assert page.locator('#case-picker option[value="archive-id"]').count()==1
    page.locator('#period-filter').select_option('rolling')
    assert page.locator('#case-picker option[value="archive-id"]').count()==0
    page.locator('#country-filter').select_option('CA')
    page.locator('#case-picker').select_option('github-ca')
    expect(page.locator('#case-title')).to_have_text('github.com')
    expect(page.locator('#timing')).to_contain_text('31-day window')
    page.goto(page.locator('#share-day').evaluate('a=>a.href'))
    expect(page.locator('#case-title')).to_have_text('github.com')
    page.set_viewport_size({'width':320,'height':760})
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    page.click('#filter-toggle')
    expect(page.locator('#period-filter')).to_be_visible()
    page.click('#browse')
    page.fill('#case-search','not-in-the-list')
    expect(page.locator('#case-results .choice')).to_have_count(0)
    page.fill('#case-search','discord turkiye')
    page.locator('#case-search').press('ArrowDown')
    page.keyboard.press('Enter')
    expect(page.locator('#case-title')).to_have_text('discord.com')
    expect(page.locator('#library')).not_to_be_visible()
    page.goto(f'http://127.0.0.1:{server.server_port}/countries/id/')
    assert 'Compare with Canada' in page.locator('main').inner_text()
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    assert not errors,errors
    browser.close()
server.shutdown()
