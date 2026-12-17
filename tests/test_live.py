import json
import sqlite3
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import live


class RoomTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        db_file = Path(temp.name, 'db')
        change = patch.object(live, 'DB', db_file)
        change.start()
        self.addCleanup(change.stop)
        live.migrate()
        self.db = sqlite3.connect(db_file)
        self.addCleanup(self.db.close)
        self.now = 1900000000
        self.code = ''
        self.plan = dict(version=1, topic='Теңге', grade='9', goal='Compare', lang='kk',
                         minutes=15, steps=[dict(kind=0, text='?', min=15, q=2, doc=-1, model=-1)])
        created = self.send('create', plan=self.plan)
        self.code = created['code']
        self.owner = created['token']
        self.pupil = self.send('join', alias='Alias')['token']

    def send(self, op, token='', **data):
        with self.db:
            return live.transact(self.db, dict(code=self.code, op=op, token=token, **data), self.now)

    def test_roles_and_retry(self):
        for op in ['delete','pause','close','move','resume']:
            with self.assertRaisesRegex(ValueError, '403'):
                self.send(op, self.pupil)
        with self.assertRaisesRegex(ValueError, '403'):
            self.send('answer', self.owner, step=0, choice=1)
        self.send('pause', self.owner)
        with self.assertRaisesRegex(ValueError, '423'):
            self.send('answer', self.pupil, step=0, choice=1)
        self.send('resume', self.owner)
        for _ in range(2):
            self.send('answer', self.pupil, step=0, choice=1)
        self.send('close', self.owner)
        with self.assertRaisesRegex(ValueError, '409'):
            self.send('join', alias='late')
        for token in ('',self.owner):
            view = self.send('read', token)
            self.assertEqual(view['counts'], [[0,1,0]])
            for private in (self.pupil, self.owner, 'Alias'):
                self.assertNotIn(private, json.dumps(view))
        self.send('delete', self.owner)
        self.assertEqual(self.db.execute('SELECT count(*) FROM rooms').fetchone()[0], 0)

    def test_delayed_delivery(self):
        first = dict(self.plan['steps'][0], min=5)
        second = dict(first, min=10)
        created = self.send('create', plan=dict(self.plan, steps=[first, second]))
        self.code = created['code']
        pupil = self.send('join', alias='A')['token']
        with self.assertRaisesRegex(ValueError, '409'):
            self.send('answer', pupil, step=1, choice=0)
        self.send('move', created['token'], step=1)
        self.send('answer', pupil, step=0, choice=2)
        self.assertEqual(self.send('read')['counts'], [[0,0,1],[0,0,0]])
        self.send('close', created['token'])
        with self.assertRaisesRegex(ValueError, '409'):
            self.send('answer', pupil, step=1, choice=0)

    def test_expiry(self):
        live.migrate()
        self.assertEqual(self.send('read')['count'], 1)
        self.now += live.TTL
        with self.assertRaisesRegex(ValueError, '404'):
            self.send('read')
        with patch('live.time.time', return_value=self.now):
            live.migrate()
        self.assertEqual(self.db.execute('SELECT count(*) FROM rooms').fetchone()[0], 0)

    def test_contract(self):
        js = 'global.window=global;require("./js/course");console.log(JSON.stringify(Course.questions.map(q=>q.options.length)))'
        self.assertEqual(json.loads(subprocess.check_output(['node','-e',js])), live.SIZES)
        for key,value in [('q',10), ('doc',-2), ('model',9), ('min',14), ('text',''), ('secret','x')]:
            with self.assertRaises(ValueError):
                self.send('create',plan={**self.plan,'steps':[{**self.plan['steps'][0],key:value}]})
