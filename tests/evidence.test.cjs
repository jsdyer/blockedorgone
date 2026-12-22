const test=require('node:test');
const assert=require('node:assert/strict');
const {dayStatus, contrastDates, findSaved}=require('../site/evidence.js');

const a={domain:'archive.org',code:'ID'};
const b={domain:'archive.org',code:'CA'};
const date='2025-05-26';
const blocked={date,confirmed:1,ok:2};
const normal={date,ok:1};
test('Missing data, a failed measurement and a date outside the period are distinct',()=>{
  assert.deepEqual([{},{failure:2},{outside:true,ok:1},normal,{anomaly:1,ok:2},blocked].map(dayStatus),
    ['gap','failure','outside','ok','anomaly','confirmed']);
});
test('Differences require aligned tests, a common hostname and independent groups',()=>{
  const check=(right=b,leftResult=blocked,rightResult=normal,n='',m='')=>
    contrastDates(a,right,[leftResult],[rightResult],n,m);
  assert.deepEqual(check(),[0]);
  assert.deepEqual(check(b,normal,blocked),[0]);
  assert.deepEqual(check({...b,domain:'example.org'}),[]);
  assert.deepEqual(check(null),[]);
  for(const other of [{date},{date,anomaly:1},{date,failure:3},{...normal,date:'2025-05-27'},{...normal,outside:true}])
    assert.deepEqual(check(b,blocked,other),[]);
  for(const [n,m] of [['','5'],['0','6'],['5','5']])
    assert.deepEqual(check(a,blocked,normal,n,m),[]);
  assert.deepEqual(check(a,blocked,normal,'5','6'),[0]);
});
test('Case search folds accents and observes the exclusive end of a saved period',()=>{
  const list=[{domain:'discord.com',country:'Türkiye',code:'TR',since:'2024-12-25',until:'2025-01-01'}];
  assert.deepEqual(findSaved(list,'discord TURKIYE 2024'),list);
  assert.deepEqual(findSaved(list,'2025'),[]);
  assert.deepEqual(findSaved(list,' '),list);
});
