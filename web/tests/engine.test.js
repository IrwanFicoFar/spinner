import {test,expect} from 'bun:test';
import {commandSchema} from '../lib/commands';
import {wheelProducts} from '../lib/model';
import {screenView} from '../lib/screen-access';
import {execute} from '../lib/engine';
import {initialState,isPristineDemoState} from '../lib/seed';
function setup(){const s=initialState({demo:true});s.live=true;s.onboarded=true;s.mode='participant';s.selected=s.participants[0].id;return s;}
function spin(s){return execute(s,{type:'spin',requestId:crypto.randomUUID(),participantId:s.selected},1000);}
test('manual mode leaves participant empty after the wheel stops',()=>{const s=setup();spin(s);expect(s.selected).toBe('');expect(screenView(s,7800).selected).toBe('');expect(screenView(s,7800).canSpin).toBe(false);});
test('switching to manual clears previous selection',()=>{const s=setup();execute(s,{type:'settings',advance:'manual'});expect(s.selected).toBe('');});
test('auto selects next eligible participant when the wheel stops',()=>{const s=setup();s.advance='auto';const previous=s.selected;spin(s);expect(s.selected).toBe('');expect(screenView(s,7799).canSpin).toBe(false);const next=screenView(s,7800);expect(next.selected).not.toBe(previous);expect(next.canSpin).toBe(true);execute(s,{type:'spin',requestId:crypto.randomUUID(),participantId:next.selected},7800);expect(s.draw.participantId).toBe(next.selected);});
test('include restriction controls outcome but all prizes appear',()=>{const s=setup();s.participants[0].mode='include';s.participants[0].productIds=[s.products[1].id];spin(s);expect(s.draw.productId).toBe(s.products[1].id);expect(s.draw.products.length).toBe(100);});
test('exclude restriction prevents forbidden outcome',()=>{const s=setup();s.participants[0].mode='exclude';s.participants[0].productIds=s.products.slice(1).map(p=>p.id);spin(s);expect(s.draw.productId).toBe(s.products[0].id);});
test('OFF and stale participant cannot spin',()=>{const s=setup();s.live=false;expect(()=>spin(s)).toThrow();s.live=true;expect(()=>execute(s,{type:'spin',requestId:crypto.randomUUID(),participantId:'stale'})).toThrow();});
test('request replay reserves stock once and second draw is blocked',()=>{const s=setup();const c={type:'spin',requestId:crypto.randomUUID(),participantId:s.selected};const before=s.products.reduce((a,p)=>a+p.stock,0);execute(s,c,1000);execute(s,c,1000);expect(s.history.length).toBe(1);expect(s.products.reduce((a,p)=>a+p.stock,0)).toBe(before-1);expect(()=>spin(s)).toThrow();});
test('active draw locks edits and early confirmation',()=>{const s=setup();spin(s);expect(()=>execute(s,{type:'settings',advance:'manual'},2000)).toThrow();expect(()=>execute(s,{type:'confirm',id:s.draw.id},2000)).toThrow();});
test('general mode draws without participant',()=>{const s=setup();s.mode='general';s.selected='';spin(s);expect(s.draw.participantId).toBe('');});
test('production-style workspace starts empty',()=>{const s=initialState();expect(s.products).toHaveLength(0);expect(s.participants).toHaveLength(0);});
test('only untouched demo data is eligible for explicit cleanup',()=>{const demo=initialState({demo:true});expect(isPristineDemoState(demo)).toBe(true);demo.products[0].name='Hadiah acara asli';expect(isPristineDemoState(demo)).toBe(false);});
test('demo cleanup requires an explicit command and rejects changed data',()=>{const demo=initialState({demo:true});execute(demo,{type:'clearDemo'});expect(demo.products).toHaveLength(0);expect(demo.participants).toHaveLength(0);const changed=initialState({demo:true});changed.products[0].name='Hadiah asli';expect(()=>execute(changed,{type:'clearDemo'})).toThrow();});
test('bulk product deletion also removes participant rule references',()=>{const s=initialState({demo:true}),ids=[s.products[0].id,s.products[1].id];execute(s,{type:'bulkDelete',kind:'product',ids});expect(s.products.some(p=>ids.includes(p.id))).toBe(false);expect(s.participants.every(p=>p.productIds.every(id=>!ids.includes(id)))).toBe(true);});
test('bulk participant deletion clears an affected current selection',()=>{const s=initialState({demo:true}),ids=[s.participants[0].id,s.participants[1].id];s.selected=ids[0];execute(s,{type:'bulkDelete',kind:'participant',ids});expect(s.participants.some(p=>ids.includes(p.id))).toBe(false);expect(s.selected).toBe('');});

test('visible sold-out slices keep their position through the last winning spin',()=>{
  const s=setup();
  const [empty,winner,restricted]=s.products.slice(0,3);
  empty.stock=0;
  s.products=[empty,winner,restricted];
  s.participants[0].mode='include';
  s.participants[0].productIds=[empty.id,winner.id];
  execute(s,commandSchema.parse({type:'settings',showSoldOut:true}));
  expect(wheelProducts(s.products,s.showSoldOut)).toEqual([empty,winner,restricted]);
  expect(screenView(s).canSpin).toBe(true);
  spin(s);
  expect(s.draw.productId).toBe(winner.id);
  expect(s.draw.products.map(p=>p.stock)).toEqual([0,1,1]);
  expect(s.draw.target%360).toBe(180);
  expect(winner.stock).toBe(0);
  expect(empty.stock).toBe(0);
  expect(restricted.stock).toBe(1);
  expect(()=>execute(s,{type:'settings',showSoldOut:false},2000)).toThrow();
});

test('stock visibility defaults to hidden for old workspaces and can be turned off again',()=>{
  const s=setup();
  delete s.showSoldOut;
  s.products[0].stock=0;
  expect(wheelProducts(s.products,s.showSoldOut)).not.toContain(s.products[0]);
  execute(s,{type:'settings',showSoldOut:true});
  execute(s,commandSchema.parse({type:'settings',showSoldOut:false}));
  spin(s);
  expect(s.draw.products.some(p=>p.stock===0)).toBe(false);
});

test('exhausting all stock closes the wheel after confirmation and restocking reopens it',()=>{
  const s=setup();
  s.mode='general';
  s.products=s.products.slice(0,2);
  s.products[0].stock=0;
  execute(s,{type:'settings',showSoldOut:true});
  spin(s);
  expect(s.draw.products).toHaveLength(2);
  expect(s.draw.productId).toBe(s.products[1].id);
  execute(s,{type:'confirm',id:s.draw.id},10000);
  expect(wheelProducts(s.products,s.showSoldOut)).toEqual([]);
  expect(screenView(s).canSpin).toBe(false);
  expect(()=>spin(s)).toThrow();
  execute(s,{type:'product',product:{...s.products[0],stock:1}});
  expect(wheelProducts(s.products,s.showSoldOut)).toHaveLength(2);
  expect(screenView(s).canSpin).toBe(true);
});

test('a participant whose allowed prizes are sold out cannot spin',()=>{
  const s=setup();
  s.showSoldOut=true;
  s.products[0].stock=0;
  s.participants[0].mode='include';
  s.participants[0].productIds=[s.products[0].id];
  expect(screenView(s).canSpin).toBe(false);
  expect(()=>spin(s)).toThrow();
});

test('a new round reopens turns from a legacy workspace and keeps every prize in history',()=>{
  const s=setup();
  s.control='public';
  const [first,second]=s.participants.slice(0,2);
  s.participants=[first,second];
  s.products=[{...s.products[0],stock:4}];
  second.productIds=[];
  for(const [i,person] of s.participants.entries()){
    execute(s,{type:'select',id:person.id},1000+i*7000);
    execute(s,{type:'spin',requestId:crypto.randomUUID(),participantId:person.id},1000+i*7000);
  }
  delete s.round;
  for(const draw of s.history) delete draw.round;
  const originalHistory=structuredClone(s.history);
  expect(screenView(s,15000).participants).toEqual([]);
  const startRound=commandSchema.parse({type:'startRound',round:2});
  execute(s,startRound,15000);
  expect(s.history).toEqual(originalHistory);
  expect(s.products[0].stock).toBe(2);
  expect(s.selected).toBe('');
  expect(screenView(s,15000).recentResult).toBeNull();
  expect(screenView(s,15000).participants.map(p=>p.id)).toEqual([first.id,second.id]);
  execute(s,{type:'select',id:first.id},15000);
  execute(s,startRound,15000);
  expect(s.selected).toBe(first.id);
  const spinAgain={type:'spin',participantId:first.id,requestId:crypto.randomUUID(),round:2};
  expect(()=>execute(s,{...spinAgain,round:1},15000)).toThrow();
  execute(s,spinAgain,15000);
  execute(s,spinAgain,22000);
  expect(s.history.slice(0,2)).toEqual(originalHistory);
  expect(s.history).toHaveLength(3);
  expect(s.history[2]).toMatchObject({participantId:first.id,round:2});
  expect(s.products[0].stock).toBe(1);
  expect(()=>execute(s,{type:'select',id:first.id},22000)).toThrow();
  expect(screenView(s,22000).participants.map(p=>p.id)).toEqual([second.id]);
  execute(s,{type:'startRound',round:3},22000);
  expect(screenView(s,22000).participants).toHaveLength(2);
});

test('starting a round in auto mode selects only participants with eligible stock',()=>{
  const s=setup();
  const [first,second]=s.participants;
  s.advance='auto';
  s.control='public';
  s.participants=[first,second];
  s.products=s.products.slice(0,2);
  first.mode='include';
  first.productIds=[s.products[0].id];
  s.products[0].stock=0;
  execute(s,{type:'startRound',round:2},1000);
  expect(s.selected).toBe(second.id);
  expect(screenView(s,1000).participants.map(p=>p.id)).toEqual([second.id]);
  execute(s,{type:'spin',requestId:crypto.randomUUID(),participantId:second.id,round:2},1000);
  expect(()=>execute(s,{type:'startRound',round:3},2000)).toThrow();
  expect(s.round).toBe(2);
  execute(s,{type:'startRound',round:3},7800);
  expect(s.selected).toBe('');
  expect(screenView(s,7800).canSpin).toBe(false);
});
