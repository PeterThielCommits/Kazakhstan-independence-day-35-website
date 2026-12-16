import unittest
from unittest.mock import patch
from urllib.error import URLError, HTTPError
from check_sources import fetch, check, inspect_page, TERMS
from build import load,render

class Sources(unittest.TestCase):
    def test_links(self):
        data=load()
        sources={s['id']:s for s in data['sources']}
        events={e['date']:e for e in data['events']}
        for d,key in [('1997-12-10','U970003700_'),('1998-05-06','U980003941_')]:
            self.assertEqual(events[d]['sources'][0],'adilet-'+key)
        for e in data['events']:
            if e['date']<'2026':
                self.assertNotIn('2026 жылы жаңа Конституция',e['detail'])
        for lang,page in render(data).items():
            for s in sources.values():
                if s['host']=='adilet.zan.kz':
                    self.assertIn(s['url'].split('/')[-1],TERMS)
                    self.assertIn(s['url'],page)
                    if s['id'].startswith('adilet-'):
                        self.assertIn(s['locator'],page)

    def test_terms_are_not_interchangeable(self):
        url='https://adilet.zan.kz/kaz/docs/U970003700_'
        body='<p>Ақмола қаласы Қазақстан Республикасының астанасы деп жариялансын. Құжаттың күні 1997 жылғы 20 қазан.</p>'
        self.assertEqual(inspect_page(url,body.encode(),None),'review-content')
        self.assertEqual(inspect_page(url,(body+' 10 желтоқсан').encode(),None),'terms-found')
        self.assertEqual(inspect_page(url,b'<html>Access denied</html>',None),'review-page')

    def test_failures(self):
        url='https://adilet.zan.kz/kaz/docs/U970003700_'
        with patch('check_sources.urlopen',side_effect=URLError('Tunnel connection failed: 403 Forbidden')):
            self.assertEqual(fetch(url)[0],'proxy-blocked')
        with patch('check_sources.urlopen',side_effect=HTTPError(url,404,'Not Found',None,None)):
            self.assertEqual(fetch(url)[0],'http-404')
        with patch('check_sources.fetch',side_effect=[('http-404',url),('terms-found',url.replace('/kaz/','/rus/'))]):
            row=check(dict(id='a',url=url))
            self.assertEqual(row['alternate_status'],'terms-found')
            self.assertIn('/rus/',row['alternate'])
