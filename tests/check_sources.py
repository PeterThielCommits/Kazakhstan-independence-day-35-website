"""Public URL checks, independent of the build. Never sets editorial approval."""
import argparse
import json
import re
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import urlopen
from lxml import html

ROOT = Path(__file__).resolve().parents[1]
LIMIT = 8 * 1024 * 1024
# Match subject and operative dates, not just the decree number in a page title.
TERMS = {
    'Z910004400_': ('тәуелсіз|независим', '1991', '16 желтоқсан|16 декабря'),
    'K950001000_': ('конституци', '1995', '30 тамыз|30 августа'),
    'U910000409_': ('семей|семипалатин', 'полигон', 'жаб|закры'),
    'Z910004200_': ('қазақ кеңестік|казахской советской', 'атау|переимен'),
    'U930001393_': ('теңге|тенге', '15 қараша|15 ноября', '1993'),
    'U950002066_': ('ассамбле', '1995', 'құр|образов'),
    'U970003700_': ('ақмола|акмол', 'астана|столиц', '10 желтоқсан|10 декабря', '1997'),
    'U980003941_': ('ақмола|акмол', 'астана|астану', '6 мамыр|6 мая', '1998'),
    'U030001251_': ('мораторий', 'өлім жазас|смертн', '2004'),
    'Z1400000240': ('еуразия|евразийск', '29 мамыр|29 мая', '2014'),
    'U1700000569': ('латын|латинск', 'кириллиц', '2017'),
    'U2000000285': ('төтенше жағдай|чрезвычайное положение', '16 наурыз|16 марта', '2020'),
    'Z2200000142': ('астана', 'конституци', '2022'),
}

def inspect_page(url, body, charset):
    if len(body) > LIMIT:
        return 'too-large'
    if body.startswith(b'%PDF'):
        return 'pdf-review'
    doc = html.fromstring(body.decode(charset or 'utf-8', errors='replace'))
    for n in doc.xpath('//script|//style|//noscript'):
        n.drop_tree()
    text = ' '.join(doc.text_content().lower().split())
    if len(text) < 100 or re.search('just a moment|access denied|страница не найдена|құжат табылмады|captcha verification',text):
        return 'review-page'
    if urlsplit(url).hostname == 'adilet.zan.kz':
        terms = TERMS.get(url.rsplit('/',1)[-1])
        if not terms or not all(re.search(pattern,text) for pattern in terms):
            return 'review-content'
        return 'terms-found'
    return 'reachable'

def fetch(url):
    try:
        with urlopen(url, timeout=12) as response:
            end = response.geturl()
            if urlsplit(end).scheme != 'https' or urlsplit(end).hostname != urlsplit(url).hostname:
                return 'review-redirect', end
            body = response.read(LIMIT+1)
            if not body.strip():
                return 'empty', end
            return inspect_page(url,body,response.headers.get_content_charset()), end
    except HTTPError as exc:
        return f'http-{exc.code}', url
    except (URLError, OSError) as exc:
        return ('proxy-blocked' if 'tunnel connection failed: 403' in str(exc).lower() else 'network-error'), url
    except (ValueError, LookupError, html.etree.ParserError):
        return 'parse-error', url

def check(s):
    url = s['url']
    status, end = fetch(url)
    row = dict(id=s['id'],status=status,url=url,destination=end)
    if url.startswith('https://adilet.zan.kz/kaz/docs/') and status not in ('terms-found','proxy-blocked'):
        alt, target = fetch(url.replace('/kaz/docs/', '/rus/docs/'))
        row.update(alternate=target,alternate_status=alt)
    return row

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--report',type=Path,help='Save URL diagnostics as JSON')
    parser.add_argument('--official', action='store_true',help='Only government and international sources')
    args=parser.parse_args()
    sources=json.loads((ROOT/'data/sources.json').read_text())
    if args.official:
        sources=[s for s in sources if s['type'] in ('law','gov','intl')]
    with ThreadPoolExecutor(max_workers=3) as pool:
        rows=list(pool.map(check,sources))
    if args.report:
        args.report.write_text(json.dumps(rows,ensure_ascii=False,indent=2)+'\n')
    for row in rows:
        print(row['id'],row['status'],row['destination'],row.get('alternate_status',''),row.get('alternate',''))
    return int(any(r['status'] not in ('terms-found','reachable') for r in rows))

if __name__=='__main__':
    raise SystemExit(main())
