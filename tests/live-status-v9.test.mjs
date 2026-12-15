import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';

const source=await readFile(new URL('../live-data.js',import.meta.url),'utf8');
const initialTime=Date.parse('2026-12-11T12:00:00.000Z');
const staticLeader='STATIC_19_MATCH_LEADER';
const settle=()=>new Promise(resolve=>setImmediate(resolve));

class NodeStub {
  constructor(value='') {this.textContent=value;this.innerHTML='';this.dataset={};this.disabled=false;this.hidden=false;this.listeners=new Map();}
  addEventListener(type,callback) {const list=this.listeners.get(type)??[];list.push(callback);this.listeners.set(type,list);}
  emit(type) {return Promise.all((this.listeners.get(type)??[]).map(callback=>callback({type,target:this})));}
}

function snapshot({time=initialTime,played=66,importMode='server'}={}) {
  const stamp=new Date(time).toISOString();
  return {
    version:1,clubId:'2434404',platform:'common-gen5',importMode,
    fetchedAt:stamp,fetched:{overall:stamp,members:stamp,matches:stamp},warnings:[],
    overall:{played,wins:26,draws:5,losses:35,goals:116,goalsAgainst:137,skillRating:1449},
    members:[{name:'Kargaroff',played:62,goals:44,assists:13,rating:7.2,overall:82,motm:4,position:'forward',shotSuccessRate:23,passesMade:667,tacklesMade:34,redCards:0}],
    matches:[{id:'match-1',timestamp:Math.floor(time/1000)-60,opponent:'Example FC',goals:2,conceded:1,result:'G',type:'leagueMatch',dnf:false}],
  };
}
function automatic(data=snapshot(),extra={}) {
  return {ok:true,serverManaged:true,sourceMode:'server',live:true,fallback:false,stale:false,cached:false,data,...extra};
}

/** Only the DOM surface used by live-data.js; fetch and clocks stay entirely local. */
function harness({responses=[automatic()],protocol='https:',visibility='visible',fetcher,localStore=new Map()}={}) {
  let time=initialTime;
  const ids=['eaSync','eaSyncLabel','eaSyncDetail','eaRefresh','morePlayers','players','matches','rankings','playerStatsGrid','heroGames','heroWins','heroGoals','heroLastScore','heroOpponent','heroMatchStatus','heroMatchDate','heroLastFive','heroFormSummary','formGraph','formSummary'];
  const nodes=new Map(ids.map(id=>[id,new NodeStub()]));
  nodes.get('heroGames').textContent='19';nodes.get('heroWins').textContent='4';nodes.get('heroGoals').textContent='22';
  nodes.get('rankings').innerHTML=`<div class="ranking"><div class="ranking-row">${staticLeader}</div></div>`;
  const overview=[new NodeStub('19'),new NodeStub('4'),new NodeStub('22'),new NodeStub('6')];
  const board=new NodeStub();
  const mvp=new NodeStub();
  mvp.innerHTML=`<div class="rating">99</div><h3>${staticLeader}</h3><div class="mvp-stats">99</div>`;
  const highlight=new NodeStub(),highlightTitle=new NodeStub(staticLeader),highlightDescription=new NodeStub(`${staticLeader}: 19 maç, 99 puan.`);
  const highlightStats=Array.from({length:4},()=>new NodeStub('99'));
  highlight.querySelector=selector=>selector==='h3'?highlightTitle:selector==='p'?highlightDescription:null;
  highlight.querySelectorAll=selector=>selector==='.badge-stat strong'?highlightStats:[];
  const surfaces=new Map([['.hero-board',board],['#maclar .mvp',mvp],['.highlight',highlight]]);
  const documentListeners=new Map(),intervals=[],timeouts=new Map(),calls=[],events=[],warnings=[];
  let timerId=0;
  const document={
    visibilityState:visibility,
    getElementById:id=>nodes.get(id)??null,
    querySelector:selector=>surfaces.get(selector)??(selector==='#eaSync[data-state="live"]'&&nodes.get('eaSync').dataset.state==='live'?nodes.get('eaSync'):null),
    querySelectorAll:selector=>selector==='#hakkimizda .stat-grid .stat strong'?overview:[],
    addEventListener(type,callback){const list=documentListeners.get(type)??[];list.push(callback);documentListeners.set(type,list);},
  };
  const window={location:{protocol},localStorage:{getItem:key=>localStore.get(key)??null,setItem:(key,value)=>localStore.set(key,value)},makeNewkankaPlayerCard:player=>`<article>${player.name}: ${player.goals}</article>`,dispatchEvent:event=>{events.push(event);return true;}};
  class ClockDate extends Date {constructor(...args){super(...(args.length?args:[time]));}static now(){return time;}}
  const context={document,window,Date:ClockDate,Intl,AbortController,
    CustomEvent:class {constructor(type,options){this.type=type;this.detail=options.detail;}},
    console:{warn:(...args)=>warnings.push(args)},
    setTimeout:(callback,ms)=>{const id=++timerId;timeouts.set(id,{callback,ms});return id;},
    clearTimeout:id=>timeouts.delete(id),
    setInterval:(callback,ms)=>{intervals.push({callback,ms});return intervals.length;},
    fetch:async(url,options)=>{
      calls.push({url,options});
      if(fetcher)return fetcher(url,options);
      const result=responses[Math.min(calls.length-1,responses.length-1)];
      if(result instanceof Error)throw result;
      if(result?.httpStatus)return Response.json(result.body??{ok:false},{status:result.httpStatus});
      return Response.json(result);
    },
  };
  vm.runInNewContext(source,context,{filename:'live-data.js'});
  return {
    nodes,overview,board,mvp,localStore,highlight:{title:highlightTitle,description:highlightDescription,stats:highlightStats},document,window,calls,events,warnings,intervals,timeouts,
    advance:ms=>{time+=ms;},
    async refresh(){await nodes.get('eaRefresh').emit('click');await settle();},
    async visibility(value){document.visibilityState=value;for(const fn of documentListeners.get('visibilitychange')??[])fn();await settle();},
    async interval(){for(const entry of intervals)entry.callback();await settle();},
    listenerCount:type=>(documentListeners.get(type)??[]).length,
  };
}

test('fresh server snapshot displays automatic status and renders real counters, scores and one downstream snapshot',async()=>{
  const h=harness();await settle();
  assert.equal(h.nodes.get('eaSyncLabel').textContent,'EA OTOMATİK GÜNCELLEME');
  assert.equal(h.nodes.get('eaSync').dataset.state,'live');
  assert.equal(h.nodes.get('heroGames').textContent,'66');
  assert.equal(h.nodes.get('heroWins').textContent,'26');
  assert.equal(h.nodes.get('heroGoals').textContent,'116');
  assert.equal(h.nodes.get('heroLastScore').textContent,'2 : 1');
  assert.deepEqual(h.overview.map(node=>node.textContent),['66','26','116','1']);
  assert.equal(h.calls.length,1);
  assert.equal(h.calls[0].options.cache,'no-store');
  assert.equal(h.events.length,1);assert.equal(h.events[0].type,'newkanka:club-data');
  assert.equal(h.events[0].detail.snapshot.overall.played,66);
  assert.equal(h.window.__newkankaClubSnapshot.stale,false);
  assert.equal(h.nodes.get('eaRefresh').disabled,false);
  assert.equal(h.timeouts.size,0);
});

test('server fallback continues showing its saved counts and clearly labels them as last recorded data',async()=>{
  const fallback=automatic(snapshot(),{fallback:true,stale:true,live:false,cached:true});
  const h=harness({responses:[automatic(),fallback]});await settle();
  const players=h.nodes.get('players').innerHTML;
  await h.refresh();
  assert.equal(h.nodes.get('eaSyncLabel').textContent,'SON KAYDEDİLEN EA VERİSİ');
  assert.equal(h.nodes.get('eaSync').dataset.state,'warning');
  assert.equal(h.nodes.get('heroGames').textContent,'66');
  assert.equal(h.nodes.get('heroGoals').textContent,'116');
  assert.equal(h.nodes.get('players').innerHTML,players);
  assert.equal(h.nodes.get('heroLastScore').textContent,'2 : 1');
  assert.match(h.nodes.get('eaSyncDetail').textContent,/otomatik kontrol yeniden denenecek/);
  assert.equal(h.window.__newkankaClubSnapshot.stale,true);
});

test('an old field cannot be advertised as fresh automatic data even when the response says live',async()=>{
  const data=snapshot();
  data.fetched.members=new Date(initialTime-61*60000).toISOString();
  const h=harness({responses:[automatic(data)]});await settle();
  assert.equal(h.nodes.get('eaSyncLabel').textContent,'SON KAYDEDİLEN EA VERİSİ');
  assert.equal(h.nodes.get('eaSync').dataset.state,'warning');
  assert.equal(h.nodes.get('heroGames').textContent,'66');
  assert.match(h.nodes.get('players').innerHTML,/Kargaroff/);
});

test('network and HTTP failures preserve the last rendered snapshot and never dispatch replacement data',async()=>{
  for(const failure of [new Error('Failed to fetch'),{httpStatus:503}]){
    const h=harness({responses:[automatic(),failure]});await settle();
    const previous=h.window.__newkankaClubSnapshot;
    const rendered=['players','matches','rankings','formGraph','playerStatsGrid'].map(id=>h.nodes.get(id).innerHTML);
    await h.refresh();
    assert.equal(h.nodes.get('eaSyncLabel').textContent,'SON KAYDEDİLEN EA VERİSİ');
    assert.equal(h.nodes.get('eaSync').dataset.state,'warning');
    assert.equal(h.nodes.get('heroGames').textContent,'66');
    assert.equal(h.window.__newkankaClubSnapshot,previous);
    assert.deepEqual(['players','matches','rankings','formGraph','playerStatsGrid'].map(id=>h.nodes.get(id).innerHTML),rendered);
    assert.equal(h.events.length,1);assert.equal(h.calls.length,2);
    assert.match(h.calls[1].url,/\?refresh=1&v=/);
    assert.equal(h.nodes.get('eaRefresh').disabled,false);
  }
});

test('legacy browser-import responses still render correctly without claiming server automation',async()=>{
  for(const legacy of [
    {ok:true,browserImported:true,live:false,data:snapshot({importMode:undefined})},
    {ok:true,live:false,data:snapshot({importMode:'browser'})},
  ]){
    if(legacy.browserImported)delete legacy.data.importMode;
    const h=harness({responses:[legacy]});await settle();
    assert.equal(h.nodes.get('eaSyncLabel').textContent,'EA İSTATİSTİKLERİ');
    assert.equal(h.nodes.get('eaSync').dataset.state,'live');
    assert.equal(h.nodes.get('heroGames').textContent,'66');
    assert.equal(h.events.length,1);
  }
});

test('five-minute refresh runs only on visible pages and returning to visibility respects the sixty-second gap',async()=>{
  const h=harness();await settle();
  assert.equal(h.intervals.length,1);assert.equal(h.intervals[0].ms,5*60000);
  await h.visibility('hidden');h.advance(5*60000);await h.interval();
  assert.equal(h.calls.length,1);
  // Exercise the interval while visible without also firing visibilitychange.
  h.document.visibilityState='visible';await h.interval();assert.equal(h.calls.length,2);
  await h.visibility('hidden');h.advance(59000);await h.visibility('visible');assert.equal(h.calls.length,2);
  await h.visibility('hidden');h.advance(1000);await h.visibility('visible');assert.equal(h.calls.length,3);
  assert.equal(h.calls.some(call=>call.url.includes('refresh=1')),false);
});

test('a pending request suppresses duplicate visibility refreshes',async()=>{
  let release;
  const gate=new Promise(resolve=>{release=resolve;});
  const h=harness({fetcher:async()=>{await gate;return Response.json(automatic());}});
  assert.equal(h.calls.length,1);assert.equal(h.nodes.get('eaRefresh').disabled,true);
  h.advance(60000);await h.visibility('hidden');await h.visibility('visible');
  assert.equal(h.calls.length,1);
  release();await settle();
  assert.equal(h.nodes.get('eaSyncLabel').textContent,'EA OTOMATİK GÜNCELLEME');
  assert.equal(h.nodes.get('eaRefresh').disabled,false);
});

test('file previews make no network requests or scheduled checks',async()=>{
  const h=harness({protocol:'file:'});await settle();
  assert.equal(h.calls.length,0);assert.equal(h.intervals.length,0);assert.equal(h.listenerCount('visibilitychange'),0);
  assert.equal(h.nodes.get('eaRefresh').disabled,true);
  assert.equal(h.nodes.get('eaSyncLabel').textContent,'YEREL HTML ÖNİZLEMESİ');
  assert.equal(h.nodes.get('eaSync').dataset.state,'offline');
  assert.equal(h.nodes.get('heroGames').textContent,'19');
});

test('first-load failure keeps static club counters but explicitly avoids calling them verified current data',async()=>{
  const h=harness({responses:[new Error('Network unavailable')]});await settle();
  assert.equal(h.nodes.get('eaSyncLabel').textContent,'EA VERİSİ ŞU AN ALINAMADI');
  assert.equal(h.nodes.get('eaSync').dataset.state,'offline');
  assert.equal(h.nodes.get('heroGames').textContent,'19');
  assert.equal(h.window.__newkankaClubSnapshot,undefined);assert.equal(h.events.length,0);
  assert.match(h.nodes.get('eaSyncDetail').textContent,/güncel olarak doğrulanamadı/);
});

test('all three rankings and both awards exclude a 19-match star but retain that player elsewhere, while 20 and 21 matches qualify',async()=>{
  const data=snapshot(),base=data.members[0];
  data.members=[
    {...base,name:'NineteenMatchStar',played:19,goals:99,assists:99,rating:99,motm:99},
    {...base,name:'TwentyOneMatchPlayer',played:21,goals:8,assists:12,rating:8.6,motm:3,overall:79},
    {...base,name:'TwentyMatchPlayer',played:20,goals:20,assists:4,rating:7.9,motm:5,overall:82},
  ];
  const h=harness({responses:[automatic(data)]});await settle();
  const rankings=h.nodes.get('rankings').innerHTML.split('<div class="ranking">').slice(1);
  const expectedOrders=[
    ['TwentyMatchPlayer','TwentyOneMatchPlayer'],
    ['TwentyOneMatchPlayer','TwentyMatchPlayer'],
    ['TwentyOneMatchPlayer','TwentyMatchPlayer'],
  ];
  assert.equal(rankings.length,3);
  for(const [i,ranking] of rankings.entries()){
    assert.doesNotMatch(ranking,/NineteenMatchStar/);
    const [first,second]=expectedOrders[i].map(name=>ranking.indexOf(name));
    assert.ok(first>=0&&second>first,`ranking ${i+1} must include both qualifying players in statistic order`);
  }
  assert.match(h.mvp.innerHTML,/<h3>TwentyMatchPlayer<\/h3>/);
  assert.doesNotMatch(h.mvp.innerHTML,/NineteenMatchStar/);
  assert.equal(h.highlight.title.textContent,'TwentyMatchPlayer');
  assert.deepEqual(h.highlight.stats.map(node=>node.textContent),['20','4','5','82']);
  assert.match(h.nodes.get('players').innerHTML,/NineteenMatchStar/);
  assert.match(h.nodes.get('playerStatsGrid').innerHTML,/NineteenMatchStar/);
  assert.equal((h.nodes.get('playerStatsGrid').innerHTML.match(/class="player-detail-card"/g)??[]).length,3);
  assert.deepEqual(Array.from(h.window.__newkankaClubSnapshot.snapshot.members),data.members);
  assert.equal(h.events.length,1);
  assert.deepEqual(Array.from(h.events[0].detail.snapshot.members),data.members);
});

test('successful updates with no qualified players or an empty member list clear previous rankings, MVP and highlighted star',async()=>{
  const qualified=snapshot();qualified.members[0]={...qualified.members[0],name:'PreviousQualifiedLeader',played:20};
  const underTwenty=snapshot();underTwenty.members[0]={...underTwenty.members[0],name:'OnlyNineteenMatchPlayer',played:19};
  const empty=snapshot();empty.members=[];
  for(const expected of [underTwenty,empty]){
    // Each case starts with a real winner, so an empty-list early return cannot
    // be hidden by a preceding update that has already cleared the awards.
    const h=harness({responses:[automatic(qualified),automatic(expected)]});await settle();
    assert.match(h.mvp.innerHTML,/PreviousQualifiedLeader/);
    assert.equal(h.highlight.title.textContent,'PreviousQualifiedLeader');
    assert.match(h.nodes.get('rankings').innerHTML,/PreviousQualifiedLeader/);
    await h.refresh();
    const rankings=h.nodes.get('rankings').innerHTML;
    assert.doesNotMatch(rankings,/PreviousQualifiedLeader|OnlyNineteenMatchPlayer/);
    assert.equal((rankings.match(/En az 20 maç oynayan oyuncu bulunmuyor\./g)??[]).length,3);
    assert.doesNotMatch(h.mvp.innerHTML,/PreviousQualifiedLeader|OnlyNineteenMatchPlayer|class="(?:rating|mvp-stats)"/);
    assert.match(h.mvp.innerHTML,/En az 20 maç oynayan oyuncu bulunmuyor\./);
    assert.equal(h.highlight.title.textContent,'SEÇİM BEKLENİYOR');
    assert.equal(h.highlight.description.textContent,'En az 20 maç oynayan oyuncu bulunmuyor.');
    assert.deepEqual(h.highlight.stats.map(node=>node.textContent),['—','—','—','—']);
    assert.deepEqual(Array.from(h.window.__newkankaClubSnapshot.snapshot.members),expected.members);
    assert.deepEqual(Array.from(h.events.at(-1).detail.snapshot.members),expected.members);
    assert.equal(h.events.length,2);
    assert.doesNotMatch(h.nodes.get('players').innerHTML,/PreviousQualifiedLeader/);
    assert.doesNotMatch(h.nodes.get('playerStatsGrid').innerHTML,/PreviousQualifiedLeader/);
    if(expected.members.length){
      assert.match(h.nodes.get('players').innerHTML,/OnlyNineteenMatchPlayer/);
      assert.match(h.nodes.get('playerStatsGrid').innerHTML,/OnlyNineteenMatchPlayer/);
    }else{
      assert.doesNotMatch(h.nodes.get('players').innerHTML,/OnlyNineteenMatchPlayer/);
      assert.doesNotMatch(h.nodes.get('playerStatsGrid').innerHTML,/OnlyNineteenMatchPlayer/);
    }
  }
});

test('the initial static 19-match leader disappears before fetch completes and stays absent after first-load failure',async()=>{
  let release;
  const gate=new Promise(resolve=>{release=resolve;});
  const h=harness({fetcher:async()=>{await gate;throw new Error('Network unavailable');}});
  const assertCleared=message=>{
    assert.equal(h.nodes.get('rankings').innerHTML.includes(staticLeader),false);
    assert.equal(h.mvp.innerHTML.includes(staticLeader),false);
    assert.equal(h.highlight.title.textContent,'SEÇİM BEKLENİYOR');
    assert.equal(h.highlight.description.textContent,message);
    assert.deepEqual(h.highlight.stats.map(node=>node.textContent),['—','—','—','—']);
    assert.ok(h.nodes.get('rankings').innerHTML.includes(message));
    assert.ok(h.mvp.innerHTML.includes(message));
    assert.equal(h.window.__newkankaClubSnapshot,undefined);
    assert.equal(h.events.length,0);
  };
  assert.equal(h.calls.length,1);
  assert.equal(h.nodes.get('eaSync').dataset.state,'loading');
  assertCleared('Oyuncu verileri yükleniyor…');
  release();await settle();
  assert.equal(h.nodes.get('eaSync').dataset.state,'offline');
  assertCleared('Oyuncu verileri alınamadı.');
});


test('last good snapshot survives a full page reload with HTTP 500', async()=>{
  const first=harness();await settle();
  const reloaded=harness({localStore:first.localStore,responses:[{httpStatus:500}]});await settle();
  assert.equal(reloaded.nodes.get('heroGames').textContent,'66');
  assert.equal(reloaded.nodes.get('heroLastScore').textContent,'2 : 1');
  assert.equal(reloaded.nodes.get('eaSyncLabel').textContent,'SON KAYDEDİLEN EA VERİSİ');
  assert.equal(reloaded.window.__newkankaClubSnapshot.stale,true);
});

test('first visitor sees saved record while slow upstream refresh is still running',async()=>{
  let release;
  const gate=new Promise(resolve=>{release=resolve;});
  const h=harness({fetcher:async url=>{
    if(url.includes('saved=1'))return Response.json(automatic(snapshot({played:66}),{stale:true,fallback:true,live:false,refreshState:'saved-only'}));
    await gate;return Response.json(automatic(snapshot({played:67}),{refreshState:'updated'}));
  }});
  assert.equal(h.nodes.get('heroGames').textContent,'19');
  const timer=[...h.timeouts.values()].find(timer=>timer.ms===1200);
  await timer.callback();await settle();
  assert.equal(h.nodes.get('heroGames').textContent,'66');
  assert.equal(h.nodes.get('eaSyncLabel').textContent,'EA GÜNCELLENİYOR');
  release();await settle();
  assert.equal(h.nodes.get('heroGames').textContent,'67');
  assert.equal(h.nodes.get('eaSyncLabel').textContent,'EA OTOMATİK GÜNCELLEME');
  assert.equal(h.calls.filter(call=>call.url.includes('saved=1')).length,1);
});

test('manual refusal shows the last record, specific safe reason and next retry time',async()=>{
  const h=harness({responses:[automatic(),automatic(snapshot(),{refreshState:'cooldown',refreshProblem:'forbidden',fallback:true,stale:true,live:false,nextCheckAt:new Date(initialTime+600000).toISOString()})]});
  await settle();await h.refresh();
  assert.match(h.nodes.get('eaSyncDetail').textContent,/EA isteği reddetti \(403\)/);
  assert.match(h.nodes.get('eaSyncDetail').textContent,/Yeni deneme/);
  assert.equal(h.nodes.get('heroGames').textContent,'66');
});
