import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const profile=await mkdtemp(join(tmpdir(),'solveember-dashboard-'));
const chrome=spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',['--headless=new','--no-first-run','--disable-gpu','--remote-debugging-port=0','--remote-allow-origins=*',`--user-data-dir=${profile}`,'about:blank'],{stdio:'ignore'});
const pause=ms=>new Promise(r=>setTimeout(r,ms));
let ws;
try {
 let port;
 for(let n=0;n<100;n++){try{port=(await readFile(join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0];break}catch{await pause(100)}}
 assert.ok(port);
 const pages=await(await fetch(`http://127.0.0.1:${port}/json/list`)).json();
 ws=new WebSocket(pages.find(x=>x.type==='page').webSocketDebuggerUrl);
 await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject});
 let seq=0;const pending=new Map(),errors=[];
 let mode='user';
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const year=Number(today.slice(0,4));
 const payload=()=>({data:{total_available_problems:200,difficulty_totals:{Easy:60,Medium:120,Hard:20},user_stats:mode==='empty'?{solved_problems:0,total_submissions:0,accepted_submissions:0,success_rate_percentage:0,solved_by_difficulty:{Easy:0,Medium:0,Hard:0},attempted_unsolved:0}:{solved_problems:3,total_submissions:5,accepted_submissions:3,success_rate_percentage:60,solved_by_difficulty:{Easy:2,Medium:1,Hard:0},attempted_unsolved:1},activity:{timezone:'Asia/Kolkata',active_days:mode==='empty'?0:2,current_streak:mode==='empty'?0:1,longest_streak:mode==='empty'?0:2,active_dates:mode==='empty'?[]:[{date:today,count:2}],available_years:[year]},recent_submissions:mode==='empty'?[]:[{submission_id:1,problem_title:'Two Sum',difficulty:'Easy',status:'Accepted',submitted_at:new Date().toISOString()}],suggested_problems:mode==='empty'?[]:[{slug:'valid-palindrome',title:'Valid Palindrome',difficulty:'Easy',topic:'Two Pointers'}]}});
 const leethubPayload=()=>({data:{available:true,unique_problems:2,recorded_solution_commits:3,active_days:1,current_streak:1,longest_streak:1,active_dates:[{date:today,count:3}],available_years:[year],difficulty:{Easy:1,Medium:1,Hard:0},topics:[{topic:'Stack',count:1}],recent_solutions:[{external_problem_id:20,slug:'valid-parentheses',title:'Valid Parentheses',difficulty:'Easy',language:'C++',full_name:'owner/leetcode-solutions',commit_sha:'a'.repeat(40),original_activity_epoch:Math.floor(Date.now()/1000),runtime_ms:1,memory_mb:9.5}]}});
 const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}))});
 ws.onmessage=event=>{const msg=JSON.parse(event.data);if(msg.method==='Runtime.exceptionThrown')errors.push(msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text);if(msg.method==='Fetch.requestPaused'){const url=msg.params.request.url;const auth=url.endsWith('/api/auth/me');const body=auth?mode==='guest'?{error:'Unauthorized'}:{data:{id:1,name:'Demo User'}}:url.endsWith('/api/dashboard/leetcode')?leethubPayload():mode==='error'?{error:'Temporary dashboard error'}:payload();send('Fetch.fulfillRequest',{requestId:msg.params.requestId,responseCode:auth&&mode==='guest'?401:!auth&&mode==='error'?503:200,responseHeaders:[{name:'Content-Type',value:'application/json'}],body:Buffer.from(JSON.stringify(body)).toString('base64')});return}if(pending.has(msg.id)){const task=pending.get(msg.id);pending.delete(msg.id);msg.error?task.reject(Error(msg.error.message)):task.resolve(msg.result)}};
 const evalJs=async expression=>{const response=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(response.exceptionDetails)throw Error(response.exceptionDetails.text);return response.result.value};
 const waitFor=async expression=>{for(let n=0;n<80;n++){if(await evalJs(expression))return;await pause(100)}throw Error('Timed out '+expression+' '+await evalJs('document.body.innerText.slice(0,200)'))};
 await send('Page.enable');await send('Runtime.enable');await send('Fetch.enable',{patterns:[{urlPattern:'*\/api/auth/me'},{urlPattern:'*\/api/dashboard/stats'},{urlPattern:'*\/api/dashboard/leetcode'}]});
 const go=async()=>{await send('Page.navigate',{url:'http://127.0.0.1:3000/dashboard'});await waitFor("!!document.querySelector('.se-dashboard')");await pause(350)};
 await go();await waitFor("!!document.querySelector('.se-donut')");
 const widths=[[1920,1080],[1440,900],[1280,800],[768,1024],[390,844],[360,800]];
 for(const [width,height] of widths){await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<800});await pause(150);const data=await evalJs("({scroll:document.documentElement.scrollWidth,width:innerWidth,heat:document.querySelector('.se-heat-cell')?.getBoundingClientRect().width,donut:document.querySelector('.se-donut')?.getAttribute('aria-label')})");assert.ok(data.scroll<=width+1,`${width} overflow ${data.scroll}`);assert.ok(data.heat>=12);assert.match(data.donut,/3 of 200/);if(width===1440||width===390){const shot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:true});await writeFile(`/tmp/solveember-dashboard-${width}.png`,Buffer.from(shot.data,'base64'))}console.log(width,height,data.scroll)}
 await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});await evalJs("document.querySelector('[aria-label=\"Open dashboard menu\"]').click()");assert.ok(await evalJs("!!document.querySelector('[aria-label=\"Close dashboard menu\"]')"));await evalJs("document.querySelector('[aria-label=\"Close dashboard menu\"]').click()");await send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
 await evalJs("document.querySelector('[aria-label=\"Collapse sidebar\"]').click()");assert.ok(await evalJs("document.querySelector('.se-sidebar').className.includes('w-[76px]')"));
 await evalJs("document.querySelector('[aria-label=\"Expand sidebar\"]').click()");
 await evalJs("[...document.querySelectorAll('[role=tab]')].find(node=>node.textContent.includes('LeetCode')).click()");await waitFor("document.body.innerText.includes('Imported through LeetHub')");assert.ok(await evalJs("document.body.innerText.includes('Recorded commits') && document.body.innerText.includes('Valid Parentheses')"));await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});await pause(120);assert.ok(await evalJs('document.documentElement.scrollWidth<=innerWidth+1'));await send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});await evalJs("[...document.querySelectorAll('[role=tab]')].find(node=>node.textContent.includes('GitHub')).click()");assert.ok(await evalJs("document.body.innerText.includes('GitHub integration coming soon')"));mode='empty';await go();await waitFor("document.body.innerText.includes('No completed submissions this week yet.')");
 mode='error';await go();await waitFor("document.body.innerText.includes('Temporary dashboard error')");
 mode='guest';await go();await waitFor("document.body.innerText.includes('Start your practice journey')");
 assert.deepEqual(errors,[]);console.log('dashboard browser checks passed');
} finally {ws?.close();chrome.kill();await pause(300);await rm(profile,{recursive:true,force:true}).catch(()=>{})}
