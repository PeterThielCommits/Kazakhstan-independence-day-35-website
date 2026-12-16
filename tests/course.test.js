const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
global.window=global;
require('../js/course.js');
const {records,topics,questions,progress,pick,day}=Course;
test('course references and locales',()=>{
  const html=fs.readFileSync('index.html','utf8');
  assert.equal(new Set(records.map(r=>r.date)).size,10);
  for(const r of records){
    assert.ok(html.includes('id="e-'+r.date+'"'));
    assert.equal(new Date(r.date).toISOString().slice(0,10),r.date);
    assert.equal(new URL(r.url).protocol,'https:');
  }
  for(const s of [...topics,...records.flatMap(r=>[r.title,r.text]),...questions.map(q=>q.prompt)]){
    assert.equal(s.split('|').filter(Boolean).length,3);
  }
  for(const q of questions){
    assert.ok(q.answer in q.options);
    assert.ok(records[q.skill*2].text);
  }
});
test('local calendar, hint, skip, independent answers and delayed review',()=>{
  assert.equal(day(new Date(2024,1,28,23,59),1),'2024-02-29');
  const log=[{id:0,skill:0,skip:true},{id:1,skill:0,hint:true}];
  assert.equal(progress(log).latest.size,0);
  log.push({id:0,skill:0,ok:false,next:'2026-01-02'});
  assert.equal(pick(log,'2026-01-01').id,1);
  log.push({id:1,skill:0,ok:true,day:'2026-01-01',next:'2026-01-02'});
  assert.equal(progress(log).skills[0].master,false);
  assert.equal(pick(log,'2026-01-02').id,0);
  log.push({id:0,skill:0,ok:true,day:'2026-01-02',next:'2026-01-05'});
  assert.equal(progress(log).skills[0].master,true);
  assert.equal(progress(log).latest.size,2);
});
test('directed chronology and cycles',()=>{
  assert.deepEqual(Course.route(0,1),[0,1]);
  assert.deepEqual(Course.route(1,0),[]);
  assert.deepEqual(Course.route(2,2),[2]);
  assert.deepEqual(Course.route(0,3,[[0,1],[1,0],[1,2],[0,2],[2,3]]),[0,2,3]);
});
