// Four simulated phones play a group round, one of them losing signal. Run from the repository folder with Playwright installed:
// firebase emulators:exec --only auth,firestore --project linx-golf-app-e00f1 "node tests/group-round.e2e.js"  (emulator ports: auth 9099, firestore 8085)
const {chromium}=require('playwright'),http=require('http'),fs=require('fs');
const root=__dirname+'/../';const types={html:'text/html',js:'text/javascript',json:'application/json'};
http.createServer((q,s)=>{let p=q.url.split('?')[0].replace('/Linx_Golf/','')||'index.html';try{const b=fs.readFileSync(root+p);s.writeHead(200,{'content-type':types[p.split('.').pop()]||'text/plain'});s.end(b)}catch{s.writeHead(404);s.end()}}).listen(8099);
const U='http://localhost:8099/Linx_Golf/';let bad=0;const ok=(l,c,x='')=>{console.log(c?'ok  ':'FAIL',l,c?'':x);if(!c)bad++};
(async()=>{
const br=await chromium.launch();const phones=[];
const phone=async(n)=>{const c=await br.newContext({viewport:{width:390,height:844},deviceScaleFactor:2});await c.addInitScript(()=>{window.LINX_EMULATOR=1});const p=await c.newPage();p.setDefaultTimeout(12000);p.errs=[];p.on('pageerror',e=>p.errs.push(e.message));p.on('console',m=>{if(/Group round|not sent|stopped|not connected/.test(m.text()))console.log('   ['+n+']',m.text().slice(0,200))});p.n=n;p.c=c;phones.push(p);return p};
const S=p=>p.evaluate(()=>JSON.parse(localStorage.linxgolf));
const play=async(p,k)=>{ // scratch, enter k strokes (par start), next
  await p.click('#revealBtn');await p.click('#toHole');await p.waitForSelector('#hol:not([hidden])');
  const plus=p.locator('[data-a=k][data-d="1"]').first(),minus=p.locator('[data-a=k][data-d="-1"]').first();
  await plus.click();let v=+await p.locator('.step b').first().innerText();while(v<k){await plus.click();v++}while(v>k){await minus.click();v--}};
const next=p=>p.click('#nextBtn');
const board=async p=>{await p.locator('.js-board:visible').first().click();return p.locator('#boardBody')};
const shot=(p,f)=>p.waitForTimeout(400).then(()=>p.screenshot({path:'/tmp/'+f+'.png'}));
try{
const A=await phone('Ann');await A.goto(U);await A.evaluate(()=>navigator.serviceWorker.ready);await shot(A,'home');
await A.click('#hGroup');await A.click('#gNew');ok('no practice layouts in group',!(await A.locator('#courseSeg').innerText()).includes('Practice'));
await A.fill('#pn0','Ann');await shot(A,'create');await A.click('#startBtn');await A.waitForSelector('#lobby.open');
const code=await A.innerText('#lCode');ok('code '+code,/^[A-Z2-9]{6}$/.test(code));
const others=[];for(const n of ['Bob','Cat','Dan'])others.push(await phone(n));const[B,C,D]=others;
await Promise.all(others.map(p=>p.goto(U+'?g='+code)));await Promise.all(others.map(p=>p.waitForSelector('#gJoinMore:not([hidden])')));
for(const p of others)await p.fill('#gName',p.n);await C.locator('#gTees button').last().click();await shot(B,'join');
await Promise.all(others.map(p=>p.click('#gJoinBtn')));await Promise.all(others.map(p=>p.waitForSelector('#lobby.open')));
const nums=(await Promise.all([A,B,C,D].map(S))).map(s=>s.live.num);ok('numbers unique when three join at once',new Set(nums).size===4&&Math.max(...nums)===4,nums+'');
await A.waitForFunction(()=>document.querySelectorAll('#lList li').length===4);ok('lobby lists 4',true);await shot(A,'lobby');
for(const p of [A,B,C,D]){await p.click('#gStart');await p.waitForSelector('#scr:not([hidden])')}
const t=(await Promise.all([A,B,C,D].map(S))).map(s=>s.t0);ok('start times differ',new Set(t).size===4,t+'');
await play(A,4);await next(A);await play(B,6);await next(B);await play(C,3);
await A.waitForTimeout(4000);const bb=await board(A);await A.waitForTimeout(500);let tx=await bb.innerText();
ok('others scores arrive',/Bob[\s\S]*Hole 1/.test(tx)&&/Cat/.test(tx),tx);const cardB=(await S(B)).data[1].cards[0];
ok('unscratched card hidden',!/Dan[^]*Hole/.test(tx.split('Dan')[1]?'Dan'+tx.split('Dan')[1].split('\t')[0]:''),tx);
await shot(A,'board');await A.click('#closeBoard');
// offline: Bob plays 2 and 3 in a dead spot and reopens the app
await B.c.setOffline(true);await play(B,5);await next(B);await play(B,4);await B.waitForTimeout(3000);
const before=await S(B);const b2=await board(B);tx=await b2.innerText();ok('offline board says not sent',/Not sent yet/.test(tx)&&/No connection/.test(tx),tx);await shot(B,'offline');
await B.goto(U);await B.waitForSelector('#hResume:not([hidden])');ok('app opens offline',/group round/.test(await B.innerText('#hResume')));
const after=await S(B);ok('same cards and scores after reopening',JSON.stringify(after.data)===JSON.stringify(before.data));
ok('others lack it so far',!(await (await board(A)).innerText()).match(/Bob[^]*?\t3\t/));await A.click('#closeBoard');
await B.c.setOffline(false);await B.waitForTimeout(6000);await board(A);await A.waitForFunction(()=>/Bob[^]*?\t3\t15/.test(document.querySelector('#boardBody').innerText),null,{timeout:25000}).then(()=>ok('offline scores arrive after reconnecting',true),async()=>ok('offline scores arrive after reconnecting',false,await A.innerText('#boardBody')));
await A.click('#closeBoard');
// mulligan
await C.click('[data-m]');const cs=await S(C);ok('mulligan recorded',cs.live.mull===1&&cs.mulls[0]===1);
// restore after starting a solo round
await C.waitForTimeout(4000);await C.locator('.js-home:visible').first().click();await C.click('#hNew');await C.click('#startBtn');ok('solo round leaves group',!(await S(C)).live);
await C.goto(U+'?g='+code);await C.waitForSelector('#gJoinMore:not([hidden])');await C.click('#gJoinBtn');await C.waitForSelector('#lobby.open');const r=await S(C);
ok('rejoin restores round',r.t0===cs.t0&&r.live.num===cs.live.num&&r.data[1].cards[0]===cs.data[1].cards[0]&&r.data[1].s[0].k===cs.data[1].s[0].k&&r.mulls[0]===1);
await C.click('#gStart');
// close and remove
await board(A);await A.click('#gInvite');await A.click('#lOpen');await A.waitForTimeout(800);
const E=await phone('Eve');await E.goto(U+'?g='+code);await E.waitForFunction(()=>document.querySelector('#gJoinErr').textContent);ok('closed group refuses',/closed/.test(await E.innerText('#gJoinErr')));
await E.fill('#gCode','ZZZZZZ');await E.waitForFunction(()=>/No group/.test(document.querySelector('#gJoinErr').textContent));ok('wrong code message',true);
await A.locator('#lList li',{hasText:'Dan'}).locator('button').click();await A.locator('#lList li',{hasText:'Dan'}).locator('button').click();
await D.waitForTimeout(1500);tx=await (async()=>{await play(D,5);return (await board(D)).innerText()})();ok('removed player keeps own round',/removed/.test(tx),tx);
// solo round unaffected, finish 9 holes with no server
await E.goto(U);await E.click('#hNew');await E.locator('#holeSeg [data-v="9"]').click();await E.click('#addP');await E.click('#startBtn');await play(E,4);
ok('normal round needs both players',await E.locator('#nextBtn').isDisabled());ok('normal board',/Net/.test(await(await board(E)).innerText()));
ok('no live.js for solo rounds',!(await E.evaluate(()=>!!window.LinxLive)));
for(const p of phones)ok('no page errors '+p.n,!p.errs.length,p.errs.join('|'));
}catch(e){ok('run',false,e.stack.slice(0,900));for(const p of phones){console.log(p.n,p.errs);await p.screenshot({path:'/tmp/fail-'+p.n+'.png'}).catch(()=>{})}}
await br.close();console.log(bad?bad+' failed':'ALL OK');process.exit(bad?1:0)})();
