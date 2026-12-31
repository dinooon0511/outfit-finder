'use strict';
const a=require('node:assert/strict'),{createRuntime,patchSource}=require('./visual-release-v9.cjs');
const p=(name,category,extra={})=>({name,category,url:'https://test/'+name,image:'https://test/'+name+'.jpg',...extra});
const b=p('Брюки широкие','bottom'),t=p('Джемпер regular fit','layer'),unknown=p('Футболка','top'),r=p('Рубашка','top',{subtype:'shirt'}),l=p('Джемпер поло без застежки','layer',{subtype:'jumper'}),card=p('Кардиган поло','layer',{subtype:'cardigan'});
const rows=[{...b,scores:[99,99,99],risk:0,width:'roomy'},{...t,scores:[99,99,99],risk:0,width:'roomy'}],off=createRuntime(rows),on=createRuntime(rows,{mode:'research'});
a.equal(off.active,false);a.equal(createRuntime(rows,{mode:'pilot'}).active,false);a.equal(off.bonus({items:[b,t]}),0);a.equal(on.active,true);a.equal(on.profile(b).width,'unknown');a.equal(on.profile(t).width,'regular');a.equal(on.profile(p('Брюки прямого силуэта','bottom')).width,'unknown');a.equal(on.review([b,r,l]).points,-3);a.equal(on.review([b,r,card]).points,0);a.equal(on.bonus({items:[b,unknown]}),0);a.equal(on.bonus({items:[b,{...t,image:'changed'}]}),0);a.equal(on.bonus({items:[b,{...t,personal:true}]}),0);a.ok(on.bonus({items:[b,t]})>0);a.ok(on.bonus({items:[b,t]})<=4);a.equal(on.bonus({items:[b,t]},{direction:'street'}),0);a.equal(off.capsule({items:[]}).reason,'off');a.throws(()=>patchSource(''));const look=items=>({items,complete:true,priority:1,styleSeverity:0,editorialQuality:90});
const b2=p('Брюки regular fit','bottom'),t2=p('Джемпер 2','layer'),b3=p('Брюки 3','bottom'),t3=p('Джемпер 3','layer');
const good=[{...b,scores:[75,75,75],risk:0},{...t,scores:[75,75,75],risk:0},{...b2,scores:[75,75,75],risk:0},{...t2,scores:[75,75,75],risk:0},{...b3,scores:[100,100,100],risk:0},{...t3,scores:[100,100,100],risk:0}];
const guarded=createRuntime(good,{mode:'research'}),original=[look([b,t]),look([b2,t2])];
a.deepEqual(guarded.chooseBatch(original,[look([b2,t2]),null]),original);
a.deepEqual(guarded.chooseBatch(original,[look([b3,t2]),null]),original); // fewer unique items
a.equal(guarded.chooseBatch(original,[look([b3,t3]),null])[0].items[0].url,b3.url);
a.deepEqual(guarded.chooseBatch(original,[{...look([b3,t3]),editorialQuality:80},null]),original);
a.equal(guarded.chooseBatch(original,[[look([b2,t2]),look([b3,t3])],[]])[0].items[0].url,b3.url);
a.deepEqual(guarded.chooseBatch(original.map(x=>({...x,total:100})),[[{...look([b3,t3]),total:120}],[]]),original.map(x=>({...x,total:100})));
console.log('V9_UNIT_OK 23 assertions');
