"""Serve the static build and ephemeral classroom rooms on the same origin."""
import json
import os
import re
import secrets
import sqlite3
import time
from contextlib import closing
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import segno

DB = Path(os.getenv('LESSON_DB', '.private/rooms.sqlite'))
TTL = 24 * 3600
# Number of choices in Course.questions, checked against the client in tests.
SIZES = [4, 2, 3, 2, 3, 2, 3, 3, 3, 2]


def require(ok, status=400):
    if not ok:
        raise ValueError(status)


def migrate():
    DB.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    with closing(sqlite3.connect(DB)) as db, db:
        if db.execute('PRAGMA user_version').fetchone()[0] == 0:
            db.executescript('''
                BEGIN;
                CREATE TABLE rooms(code TEXT PRIMARY KEY, expires INTEGER, body TEXT);
                PRAGMA user_version=1;
                COMMIT;
            ''')
        db.execute('PRAGMA secure_delete=ON')
        db.execute('DELETE FROM rooms WHERE expires<=?', (time.time(),))


def valid_text(v, limit):
    return isinstance(v, str) and len(v) <= limit and bool(v.strip())


def validate(plan):
    require(type(plan) is dict and set(plan) == {'version','topic','grade','goal','lang','minutes','steps'})
    require(type(plan['version']) is int and plan['version'] == 1 and plan['lang'] in ('kk','ru','en'))
    require(type(plan['minutes']) is int and plan['minutes'] in (15, 25, 45) and all(valid_text(plan[k], 200) for k in ('topic','grade','goal')))
    steps = plan['steps']
    require(type(steps) is list and 1 <= len(steps) <= 45)
    for s in steps:
        require(type(s) is dict and set(s) == {'text','min','q','doc','model','kind'})
        require(valid_text(s['text'], 600) and type(s['min']) is int and s['min'] > 0)
        require(all(type(s[k]) is int and -1 <= s[k] < n for k,n in [('q',10),('doc',10),('model',8)]))
        require(type(s['kind']) is int and 0 <= s['kind'] <= 6)
    require(sum(s['min'] for s in steps) == plan['minutes'])


def transact(db, data, now):
    op, code, token = (data.get(k, '') for k in ('op','code','token'))
    require(all(isinstance(x, str) for x in (op, code, token)))
    db.execute('BEGIN IMMEDIATE')
    if op == 'create':
        require(db.execute('SELECT count(*) FROM rooms').fetchone()[0] < 200, 409)
        validate(data.get('plan'))
        code = secrets.token_hex(4).upper()
        token = secrets.token_urlsafe(32)
        room = dict(plan=data['plan'], teacher=token, start=now, status='active',
                    step=0, visited=[0], pupils={}, expires=now+TTL)
        db.execute('INSERT INTO rooms VALUES(?,?,?)', (code, now+TTL, '{}'))
    else:
        row = db.execute('SELECT body FROM rooms WHERE code=? AND expires>?', (code,now)).fetchone()
        require(row, 404)
        room = json.loads(row[0])
    pupils, steps = room['pupils'], room['plan']['steps']
    teacher = token == room['teacher']
    active = room['status'] != 'closed'
    if op == 'join':
        require(active and len(pupils) < 100, 409)
        require(valid_text(data.get('alias'), 32))
        token = secrets.token_urlsafe(32)
        pupils[token] = dict(alias=data['alias'], answers={})
    elif op == 'delete':
        require(teacher, 403)
        db.execute('DELETE FROM rooms WHERE code=?', (code,))
        return {}
    elif op in ('move','pause','resume','close'):
        require(teacher, 403)
        require(active, 409)
        if op == 'move':
            i = data.get('step')
            require(type(i) is int and 0 <= i < len(steps))
            room['step'] = i
            if i not in room['visited']:
                room['visited'].append(i)
        else:
            room['status'] = dict(pause='paused',resume='active',close='closed')[op]
    elif op == 'answer':
        require(token in pupils, 403)
        i, choice = data.get('step'), data.get('choice')
        require(type(i) is int and 0 <= i < len(steps))
        q = steps[i]['q']
        require(q >= 0 and type(choice) is int and 0 <= choice < SIZES[q])
        answers = pupils[token]['answers']
        # A retry of a committed answer can still be acknowledged after closure.
        if str(i) not in answers:
            require(room['status'] != 'paused', 423)
            require(active and i in room['visited'], 409)
            answers[str(i)] = choice
        require(answers[str(i)] == choice, 409)
    else:
        require(op in ('create','read'))
    if op != 'read':
        db.execute('UPDATE rooms SET body=? WHERE code=?', (json.dumps(room, ensure_ascii=False),code))
    result = {k:room[k] for k in ('plan','status','start','step','expires')}
    result.update(code=code, count=len(pupils))
    if op in ('create','join'):
        result['token'] = token
    if token in pupils:
        result['answers'] = pupils[token]['answers']
    else:
        require(teacher or token == '', 403)
        result['role'] = 'teacher' if teacher else 'screen'
        result['counts'] = []
        for i,s in enumerate(steps):
            bins = [0]*SIZES[s['q']] if s['q'] >= 0 else []
            for p in pupils.values():
                if str(i) in p['answers']:
                    bins[p['answers'][str(i)]] += 1
            result['counts'].append(bins)
    return result


class Handler(SimpleHTTPRequestHandler):
    def do_POST(self):
        try:
            require(self.path == '/room' and self.headers.get_content_type() == 'application/json')
            origin = self.headers.get('Origin', '')
            require(origin in [scheme + self.headers['Host'] for scheme in ('http://','https://')], 403)
            size = int(self.headers.get('Content-Length', 0))
            require(0 < size <= 65536, 413)
            data = json.loads(self.rfile.read(size))
            require(isinstance(data, dict))
            with closing(sqlite3.connect(DB)) as db, db:
                result = transact(db, data, int(time.time()))
            if data['op'] == 'create':
                result['qr'] = segno.make_qr(origin+'/#join-'+result['code']).png_data_uri(scale=5)
            self.reply(200, result)
        except (ValueError, TypeError, OverflowError, RecursionError) as err:
            self.reply(err.args[0] if err.args and err.args[0] in (403,404,409,413,423) else 400, {})

    def reply(self, status, data):
        body = json.dumps(data).encode()
        self.send_response(status)
        self.send_header('Content-Type','application/json')
        self.send_header('Cache-Control','no-store')
        self.send_header('Content-Length',str(len(body)))
        self.end_headers()
        self.wfile.write(body)


class Classroom(ThreadingHTTPServer):
    cleanup = 0

    def service_actions(self):
        if time.time() >= self.cleanup:
            migrate()
            self.cleanup = time.time()+60


if __name__ == '__main__':
    os.umask(0o077)
    migrate()
    with Classroom((os.getenv('HOST','127.0.0.1'),int(os.getenv('PORT','8000'))),
                   partial(Handler, directory='dist')) as server:
        server.serve_forever()
