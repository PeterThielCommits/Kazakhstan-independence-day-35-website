from hashlib import sha256
from lxml import html
import json

def snapshot(path, additional_urls=()):
    doc=html.parse(str(path),html.HTMLParser(encoding='utf-8'))
    result={}
    for a in doc.xpath('//article[@data-cat]'):
        text=[a.find('.//time').get('datetime'),a.get('data-cat')]
        for c in ['entry__title','entry__sum','entry__body']:
            text.append(a.find('.//*[@class="%s"]'%c).text_content().strip() if c!='entry__body' else a.find('.//*[@class="entry__body"]/p').text_content())
        text.extend(url for url in a.xpath('.//ul//a/@href') if url not in additional_urls)
        result[a.get('id')]=sha256(json.dumps(text).encode()).hexdigest()
    return result
if __name__=='__main__':
    print(json.dumps(snapshot('index.html'),indent=2))
