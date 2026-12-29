import test from 'node:test';
import assert from 'node:assert/strict';
import { calendarStats, createGithubContributionService } from '../src/services/github-contribution-service.js';
import { GithubApiError } from '../src/services/github-client.js';
import { createApp } from '../src/app.js';
import { createSession, SESSION_COOKIE } from '../src/middleware/auth.js';

const viewer = (days, total = days.reduce((sum, day) => sum + day.contributionCount, 0)) => ({
  contributionsCollection: { contributionYears: [2026, 2025], contributionCalendar: {
    totalContributions: total, weeks: [{ contributionDays: days }],
  } },
});
const day = (date, count, level = count ? 'FIRST_QUARTILE' : 'NONE') => ({ date, contributionCount: count, contributionLevel: level });

test('official calendar uses GitHub dates and counts across year boundaries', () => {
  const result = calendarStats(viewer([day('2025-12-31', 2),day('2026-01-01', 1),day('2026-01-02', 0),day('2026-01-03', 3)], 6),
    new Date('2026-01-03T15:00:00Z'));
  assert.equal(result.total_contributions, 6);
  assert.equal(result.active_days, 3);
  assert.equal(result.longest_streak, 2);
  assert.equal(result.current_streak, 1);
  assert.deepEqual([result.first_date,result.last_date],['2025-12-31','2026-01-03']);
  assert.deepEqual(calendarStats(viewer([])).days,[]);
});

test('calendar cache is per user, identity and period; refresh bypasses it', async () => {
  let reads = 0, time = new Date('2026-12-27T12:00:00Z');
  const connections = { calendarAccess: async userId => ({ token:`token-${userId}`,githubUserId:userId }) };
  const github = { contributionCalendar: async () => { reads++; return viewer([day('2026-12-27',1)]); } };
  const service = createGithubContributionService({ connections, github, now: () => time });
  await Promise.all([service.calendar(7),service.calendar(7)]);
  assert.equal(reads,1);
  await service.calendar(7);await service.calendar(8);await service.calendar(7,2025);
  assert.equal(reads,3);
  await service.calendar(7,null,true);
  assert.equal(reads,4);
  time = new Date('2026-12-27T12:16:00Z');
  await service.calendar(7);
  assert.equal(reads,5);
});

test('authorization and rate errors do not create cached calendar data', async () => {
  let fail = true, calls = 0;
  const service = createGithubContributionService({ connections: { calendarAccess: async () => ({ token:'mock',githubUserId:7 }) },
    github: { contributionCalendar: async () => { calls++; if (fail) throw new GithubApiError(429,{get:name=>name==='retry-after'?'60':null});return viewer([day('2026-12-27',0)]); } },
    now: () => new Date('2026-12-27T12:00:00Z') });
  await assert.rejects(service.calendar(7),error=>error.status===429);
  fail=false;assert.equal((await service.calendar(7)).total_contributions,0);
  assert.equal(calls,2);
  await assert.rejects(service.calendar(7,2001),/Invalid contribution year/);
  const unauthorized=createGithubContributionService({ connections:{calendarAccess:async()=>{throw Object.assign(new Error('expired'),{status:401})}},github:{} });
  await assert.rejects(unauthorized.calendar(7),error=>error.status===401);
});

test('calendar routes isolate users and require CSRF for refresh', async () => {
  const calls=[];
  const contributions={calendar:async (userId,year,refresh)=>{calls.push([userId,year,Boolean(refresh)]);return {total_contributions:userId===7?3:0};}};
  const server=createApp({ sessionVersionLookup: async () => 0, contributions}).listen(0,'127.0.0.1');
  await new Promise(resolve=>server.once('listening',resolve));
  const base=`http://127.0.0.1:${server.address().port}`;
  const cookie=`${SESSION_COOKIE}=${createSession({user_id:7,session_version:0})}`;
  try{
    assert.equal((await fetch(base+'/api/development/calendar')).status,401);
    const calendar=await fetch(base+'/api/development/calendar?year=2025',{headers:{Cookie:cookie}});
    assert.equal((await calendar.json()).data.total_contributions,3);
    assert.equal((await fetch(base+'/api/development/calendar/refresh',{method:'POST',headers:{Cookie:cookie}})).status,403);
    const csrf=await fetch(base+'/api/auth/csrf',{headers:{Cookie:cookie}});
    const token=(await csrf.json()).data.csrfToken;
    const refreshed=await fetch(base+'/api/development/calendar/refresh',{method:'POST',headers:{
      Cookie:`${cookie}; ${csrf.headers.getSetCookie()[0].split(';')[0]}`,
      Origin:'http://127.0.0.1:5050','X-CSRF-Token':token}});
    assert.equal(refreshed.status,200);
    assert.deepEqual(calls,[[7,2025,false],[7,null,true]]);
  }finally{await new Promise(resolve=>server.close(resolve));}
});
