import json
import unittest
from copy import deepcopy
from pathlib import Path
from urllib.parse import urlsplit
from lxml import html
from jsonschema import ValidationError, Draft202012Validator
from build import load,render
from contracts import validate,schemas
from snapshot import snapshot

class Build(unittest.TestCase):
    def test_migration(self):
        old=json.loads(Path('tests/original.json').read_text())
        data=load()
        additions={s['url'] for s in data['sources'] if s['id'].startswith('adilet-')}
        current=snapshot('index.html', additions)
        self.assertEqual(old.keys(),current.keys())
        self.assertEqual([k for k in old if current[k]!=old[k]],
            ['e-1995-08-30','e-2026-03-15','e-2026-07-01','e-2026-08-23','e-2026-12-16'])
        self.assertEqual(sum(any('wikipedia.org' in s['url'] and s['id'] in e['sources'] for s in data['sources']) for e in data['events']),36)
        self.assertEqual(set(range(1991,2027))-{int(e['date'][:4]) for e in data['events']},{2000,2002,2021})
        self.assertEqual([q['correct'] for q in data['questions']],['a1991','a1993','a1997','a2015','theme1','a1998'])

    def test_pages(self):
        for name,page in render(load()).items():
            self.assertEqual(Path(name).read_text(),page)
            self.assertNotIn('@@',page)
            doc=html.fromstring(page)
            ids=doc.xpath('//@id')
            self.assertEqual(len(ids),len(set(ids)))
            self.assertEqual(len(doc.xpath('//article[starts-with(@id,"e-")]')),55)
            for url in doc.xpath('//@href|//@src'):
                if url.startswith('#'):
                    self.assertIn(url[1:],ids)
                elif not url.startswith('https://'):
                    target=urlsplit(url)
                    self.assertTrue(Path(target.path).is_file(),url)
                    if target.fragment:
                        target_ids=html.fromstring(Path(target.path).read_text()).xpath('//@id')
                        self.assertIn(target.fragment,target_ids,url)
            for label in doc.xpath('//@aria-labelledby|//@aria-controls'):
                self.assertTrue(set(label.split())<=set(ids),label)

    def test_validation(self):
        for schema in schemas.values():
            Draft202012Validator.check_schema(schema)
        for table,patch in [('events',dict(date='1991-02-29')),('events',dict(date='1991-08')),
              ('events',dict(sources=['unknown'])),('events',dict(title={'kk':'А'})),('events',dict(period='p4')),
              ('periods',dict(end=1996)),('sources',dict(url='javascript:void(0)')),
              ('questions',dict(events=['e-2026-03-15'])),('questions',dict(correct='nothing')),
              ('questions',dict(explanation={'en':' ','kk':' ','ru':' '})),('questions',dict(id='quiz-2'))]:
            data=load()
            data[table][0].update(patch)
            with self.subTest(patch=patch),self.assertRaises((ValueError,ValidationError)):
                validate(data)

    def test_extension(self):
        data=load()
        event=deepcopy(data['events'][-1])
        event.update(id='same-date',detail='<script>alert(1)</script>')
        data['events'].append(event)
        data['periods'].append(dict(data['periods'][-1],id='p6',start=2027,end=2027))
        data['events'].append(dict(event,id='later',date='2027-01-01',period='p6'))
        page=render(data)['index.html']
        self.assertIn('id="same-date"',page)
        self.assertIn('id="y2027"',page)
        self.assertIn('1991–2026',page)
        self.assertNotIn('<script>alert',page)
