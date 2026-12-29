import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { createSession, SESSION_COOKIE } from '../src/middleware/auth.js';
import { createPatternService } from '../src/services/pattern-service.js';
import { assessConcept, createDetectiveService, prerequisiteOrder } from '../src/services/detective-service.js';

const concepts = Array.from({length:36},(_,i)=>({concept_id:i+1,name:`Concept ${i+1}`,slug:`concept-${i+1}`,category:'Algorithms',description:'Study concept'}));
const pairs = [[1,2],[1,3],[2,4],[3,4],[2,1],...Array.from({length:35},(_,i)=>[i+1,i+2])];
const edges = pairs.map(([source_id,target_id],i)=>({prerequisite_id:i+1,source_id,target_id,relationship_strength:'direct'}));
const mappings = [1,5,2,4].map((problem_id,i)=>({concept_id:[1,1,2,4][i],problem_id,slug:`problem-${problem_id}`,title:`Problem ${problem_id}`,difficulty:'Easy',topic:'Arrays'}));
function detectiveFixture() {
 const calls=[];
 const query=async(sql,params=[])=>{calls.push({sql,params});
  if(sql.includes('FROM concepts ORDER BY'))return [concepts];
  if(sql.includes('FROM concept_prerequisites cp'))return [edges];
  if(sql.includes('FROM problem_concepts pc JOIN problems'))return [mappings];
  if(sql.includes('JOIN submissions s'))return [params[0]===7?[{concept_id:1,problem_id:1,status:'Wrong Answer'},{concept_id:1,problem_id:1,status:'Wrong Answer'},{concept_id:1,problem_id:1,status:'Accepted'},{concept_id:2,problem_id:2,status:'Accepted'}]:[]];
  if(sql.includes('SELECT COUNT(*) AS total FROM submissions'))return [[{total:params[0]===7?4:0}]];
  throw Error(sql);
 };
 return {service:createDetectiveService(query),calls};
}
function patternFixture(){
 const patterns=Array.from({length:50},(_,i)=>({pattern_id:i+1,name:`Pattern ${i+1}`,slug:`pattern-${i+1}`,category:i<25?'Arrays':'Graphs',description:'Description',learning_guidance:'Guidance',total_questions:i<45?1:0,easy_count:i<45?1:0,medium_count:0,hard_count:0}));
 const calls=[];
 const query=async(sql,params=[])=>{calls.push({sql,params});
  if(sql.includes('COUNT(DISTINCT pt.pattern_id)'))return [[{pattern_count:50,category_count:2,mapped_problem_count:40}]];
  if(sql.includes('SELECT DISTINCT category'))return [[{category:'Arrays'},{category:'Graphs'}]];
  if(sql.includes('FROM patterns pt LEFT JOIN'))return [patterns.filter(row=>(!sql.includes('pt.category = ?')||row.category===params[0])&&(!sql.includes('LIKE')||row.name.toLowerCase().includes(params.at(-1).replaceAll('%','').toLowerCase())))];
  if(sql.includes('FROM problem_patterns pp JOIN submissions'))return [[{pattern_id:1,solved_count:1,attempted_count:1}]];
  if(sql.includes('FROM patterns WHERE'))return [patterns.filter(row=>row.slug===params[0]||row.pattern_id===params[0])];
  if(sql.includes('FROM problem_patterns pp JOIN problems'))return [params[2]===50?[]:[{problem_id:1,title:'One',slug:'one',difficulty:'Easy',topic:'Arrays',is_solved:params[0]===7?1:0,user_attempts:params[0]===7?2:0}]];
  throw Error(sql);
 };
 return {service:createPatternService(query),calls};
}
const listen=async app=>{const server=app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));return {base:`http://127.0.0.1:${server.address().port}`,close:()=>new Promise(resolve=>server.close(resolve))};};

test('50 patterns, category and search filters, unique mapped count and five unmapped patterns',async()=>{
 const {service}=patternFixture();const all=await service.list({userId:7});
 assert.equal(all.length,50);assert.equal(all.filter(p=>p.total_questions===0).length,5);
 assert.equal(all[0].completion_percentage,100);assert.equal((await service.list({category:'Graphs'})).length,25);
 assert.equal((await service.list({search:'Pattern 30'})).length,1);
 assert.deepEqual(await service.categories(),['Arrays','Graphs']);assert.equal((await service.summary()).mapped_problem_count,40);
});
test('pattern details and unmapped empty state use authenticated user only',async()=>{
 const {service}=patternFixture();assert.equal((await service.detail('pattern-1',{userId:7})).solved_count,1);
 assert.equal((await service.detail('pattern-1',{})).solved_count,0);
 assert.equal((await service.detail('pattern-50',{})).total_questions,0);
 assert.equal(await service.detail('missing',{}),null);
});
test('36 concepts and 40 edges; no submissions means Not Assessed',async()=>{
 const {service,calls}=detectiveFixture();const graph=await service.graph(null);
 assert.equal(graph.node_count,36);assert.equal(graph.edge_count,40);
 assert.ok(graph.nodes.every(node=>node.status==='insufficient_data'&&node.mastery_score===null));
 assert.equal(calls.some(call=>call.sql.includes('JOIN submissions s')),false);
});
test('diamond paths are deduplicated and cycles terminate',()=>{
 const order=prerequisiteOrder(4,edges,concepts);
 assert.deepEqual(order.map(node=>node.concept_id).sort((a,b)=>a-b),[1,2,3]);
});
test('mastery counts unique solves, zero evidence, and bounds the Python rule score',()=>{
 const weak=assessConcept([{problem_id:1,status:'Wrong Answer'},{problem_id:1,status:'Wrong Answer'},{problem_id:1,status:'Accepted'}]);
 assert.equal(weak.questions_attempted,1);assert.equal(weak.questions_solved,1);assert.equal(weak.mastery_score,13.3);
 assert.equal(assessConcept([{problem_id:2,status:'Accepted'}]).mastery_score,100);
 assert.equal(assessConcept([]).status,'insufficient_data');
});
test('recommendations use actual weak evidence, skip solved problems, and isolate users',async()=>{
 const {service,calls}=detectiveFixture();const data=await service.analyze('concept-4',7);
 assert.equal(data.primary_bottleneck.concept_id,1);
 assert.deepEqual(data.recommendations.map(item=>item.problem_id),[5]);
 assert.match(data.evidence,/1 unique problems solved/);
 assert.ok(calls.filter(call=>call.sql.includes('JOIN submissions s')).every(call=>call.params[0]===7));
 const other=await service.analyze('concept-4',8);
 assert.equal(other.is_new_user,true);assert.equal(other.summary_counts.weak_count,0);
 assert.equal(other.primary_bottleneck.status,'insufficient_data');
 assert.equal(await service.analyze('unknown',7),null);
});
test('routes validate identifiers and mask database errors',async()=>{
 const server=await listen(createApp({ sessionVersionLookup: async () => 0, patterns:patternFixture().service,detective:detectiveFixture().service}));
 try {const cookie=`${SESSION_COOKIE}=${createSession({user_id:7,session_version:0})}`;
  assert.equal((await fetch(`${server.base}/api/patterns`)).status,200);
  assert.equal((await fetch(`${server.base}/api/patterns/pattern-1`,{headers:{cookie}})).status,200);
  assert.equal((await fetch(`${server.base}/api/patterns/missing`)).status,404);
  assert.equal((await fetch(`${server.base}/api/patterns/%21`)).status,400);
  assert.equal((await fetch(`${server.base}/api/detective/concepts`)).status,200);
  assert.equal((await fetch(`${server.base}/api/detective/concepts/concept-1`)).status,200);
  assert.equal((await fetch(`${server.base}/api/detective/concepts/%21`)).status,400);
  assert.equal((await fetch(`${server.base}/api/detective/analysis?target=unknown`)).status,404);
  assert.equal((await fetch(`${server.base}/api/detective/analysis?target=concept-4`,{headers:{cookie}})).status,200);
 } finally {await server.close();}
 const broken=await listen(createApp({ sessionVersionLookup: async () => 0, patterns:{list:async()=>{throw Object.assign(Error('private'),{code:'DB_TEST'});}},detective:{graph:async()=>{throw Object.assign(Error('private'),{code:'DB_TEST'});}}}));
 try {assert.equal((await fetch(`${broken.base}/api/patterns`)).status,503);assert.equal((await fetch(`${broken.base}/api/detective/graph`)).status,503);}finally{await broken.close();}
});
