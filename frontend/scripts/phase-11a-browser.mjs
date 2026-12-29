import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const profile = await mkdtemp(join(tmpdir(), 'solveember-phase11a-'));
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ['--headless=new', '--no-first-run', '--disable-gpu', '--remote-debugging-port=0', '--remote-allow-origins=*', `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' });
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
let socket;
try {
  let port;
  for (let i = 0; i < 100; i++) { try { port = (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]; break; } catch { await pause(100); } }
  assert.ok(port, 'Chrome did not start');
  const tabs = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  socket = new WebSocket(tabs.find(item => item.type === 'page').webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  let id = 0;
  let mode = 'empty';
  const pending = new Map();
  const errors = [];
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const next = ++id; pending.set(next, { resolve, reject }); socket.send(JSON.stringify({ id: next, method, params }));
  });
  const nodes = () => [
    { concept_id: 1, slug: 'array-basics', name: 'Array Basics & Indexing', category: 'Arrays', description: 'Original array description',
      status: mode === 'populated' ? 'mastered' : 'insufficient_data', mastery_score: mode === 'populated' ? 85 : null,
      questions_attempted: mode === 'populated' ? 2 : 0, questions_solved: mode === 'populated' ? 2 : 0, total_submissions: mode === 'populated' ? 2 : 0 },
    { concept_id: 2, slug: 'two-pointers-technique', name: 'Two-Pointer Convergence', category: 'Arrays', description: 'Original pointer description',
      status: mode === 'populated' ? 'needs_practice' : 'insufficient_data', mastery_score: mode === 'populated' ? 20 : null,
      questions_attempted: mode === 'populated' ? 2 : 0, questions_solved: 0, total_submissions: mode === 'populated' ? 2 : 0 },
  ];
  const apiResponse = path => {
    if (path === '/api/auth/me') return mode === 'populated' ? [200, { data: { user_id: 7, name: 'Demo User' } }] : [401, { error: 'Authentication required' }];
    if (path === '/api/detective/graph') return [200, { data: { nodes: nodes(), edges: [{ prerequisite_id: 1, source_id: 1, target_id: 2 }], node_count: 2, edge_count: 1 } }];
    if (path === '/api/detective/analysis') {
      const current = nodes().find(item => item.slug === new URLSearchParams(locationSearch).get('target')) || nodes()[0];
      const order = current.concept_id === 2 ? nodes() : [current];
      return [200, { data: { is_new_user: mode !== 'populated', target_concept: current, primary_bottleneck: current,
        diagnosis_reason: mode === 'populated' ? 'Completed submissions indicate that Two pointers needs practice.' : 'No completed submissions yet; no weak concepts have been identified.',
        evidence: mode === 'populated' ? '0 unique problems solved of 2 attempted.' : 'No completed submissions are available for this account.',
        learning_order: order.map(({ concept_id, slug, name, status }) => ({ concept_id, slug, name, status })),
        recommendations: [{ problem_id: 1, slug: 'two-sum', title: 'Two Sum', difficulty: 'Easy', reason: 'Practice this mapped concept.' }] } }];
    }
    return null;
  };
  let locationSearch = '';
  socket.onmessage = event => {
    const message = JSON.parse(event.data);
    if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails.text);
    if (message.method === 'Fetch.requestPaused') {
      const { requestId, request } = message.params;
      const url = new URL(request.url);
      locationSearch = url.search;
      const response = apiResponse(url.pathname);
      if (response) {
        const [status, body] = response;
        void send('Fetch.fulfillRequest', { requestId, responseCode: status,
          responseHeaders: [{ name: 'Content-Type', value: 'application/json' }],
          body: Buffer.from(JSON.stringify(body)).toString('base64') }).catch(() => {});
      } else void send('Fetch.continueRequest', { requestId }).catch(() => {});
      return;
    }
    const task = pending.get(message.id);
    if (task) { pending.delete(message.id); message.error ? task.reject(Error(message.error.message)) : task.resolve(message.result); }
  };
  const evaluate = async expression => {
    const result = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (result.exceptionDetails) throw Error(result.exceptionDetails.text);
    return result.result.value;
  };
  const waitFor = async expression => {
    for (let i = 0; i < 120; i++) { if (await evaluate(expression)) return; await pause(100); }
    throw Error(`Timed out: ${expression}; page: ${await evaluate('document.body.innerText.slice(0,400)')}`);
  };
  await send('Page.enable'); await send('Runtime.enable');
  await send('Fetch.enable', { patterns: [{ urlPattern: '*://127.0.0.1:3000/api/*' }] });
  const viewport = async (width, height) => { await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }); await pause(150); };
  const navigate = async path => { await send('Page.navigate', { url: 'http://127.0.0.1:3000' + path }); };
  for (const width of [1440, 390]) {
    await viewport(width, width === 1440 ? 900 : 844);
    await navigate('/');
    await waitFor(`document.querySelector('.se-footer')?.innerText.includes('Developed by Gourab Taran')`);
    const footer = await evaluate(`(() => { const el=document.querySelector('.se-footer'); return { text:el.innerText, github:el.querySelector('a[aria-label="Gourab Taran on GitHub"]')?.href, email:el.querySelector('a[aria-label="Email Gourab Taran"]')?.href, overflow:document.documentElement.scrollWidth-innerWidth }; })()`);
    assert.equal(footer.github, 'https://github.com/gourab2307');
    assert.equal(footer.email, 'mailto:gourabtaran2005@gmail.com');
    assert.ok(!footer.text.includes('DBMS'));
    assert.ok(footer.overflow <= 1, `landing ${width} overflow`);
    const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    await writeFile(`/tmp/solveember-phase11a-landing-${width}.png`, Buffer.from(shot.data, 'base64'));

    mode = 'empty';
    await navigate('/detective');
    await waitFor(`document.body.innerText.includes('Your learning path starts here') && document.body.innerText.includes('Suggested starting path')`);
    assert.ok(await evaluate(`document.body.innerText.includes('submit your solution to receive personalised analysis')`));
    assert.ok(await evaluate(`document.body.innerText.includes('Not assessed')`));
    assert.ok(await evaluate(`document.documentElement.scrollWidth <= innerWidth + 1`), `empty detective ${width} overflow`);
    assert.equal(await evaluate(`document.querySelector('details')?.open`), false);
    await evaluate(`document.querySelector('details summary').click()`);
    assert.equal(await evaluate(`document.querySelector('details')?.open`), true);

    mode = 'populated';
    await navigate('/detective');
    await waitFor(`document.body.innerText.includes('Recommended learning path') && document.body.innerText.includes('Mastered')`);
    assert.ok(await evaluate(`document.body.innerText.includes('Your completed submissions show progress here')`));
    assert.ok(await evaluate(`document.querySelector('a[href="/problems/two-sum"]') !== null`));
    assert.ok(await evaluate(`document.documentElement.scrollWidth <= innerWidth + 1`), `populated detective ${width} overflow`);
    const detectiveShot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    await writeFile(`/tmp/solveember-phase11a-detective-${width}.png`, Buffer.from(detectiveShot.data, 'base64'));

    mode = 'empty';
    await navigate('/problems/valid-palindrome');
    await waitFor(`document.querySelector('a[aria-label="SolveEmber dashboard"] img[src="/solveember-mark.svg"]') !== null`);
    const workspace = await evaluate(`(() => { const link=document.querySelector('a[aria-label="SolveEmber dashboard"]'); const buttons=[...document.querySelectorAll('button')].filter(x=>x.textContent.trim()==='Run'||x.textContent.trim()==='Submit'); return { href:link.getAttribute('href'), overflow:document.documentElement.scrollWidth-innerWidth, actions:buttons.map(x=>({text:x.textContent.trim(),right:x.getBoundingClientRect().right})) }; })()`);
    assert.equal(workspace.href, '/dashboard');
    assert.ok(workspace.overflow <= 1, `workspace ${width} overflow`);
    assert.ok(workspace.actions.length >= 2 && workspace.actions.every(x => x.right <= width + 1), `workspace actions clipped at ${width}`);
  }
  assert.deepEqual(errors, []);
  console.log('Browser verification passed at 1440px and 390px: footer, workspace branding, empty and populated Concept Detective');
} finally {
  socket?.close();
  chrome.kill();
  if (chrome.exitCode === null) await new Promise(resolve => chrome.once('exit', resolve));
  await rm(profile, { recursive: true, force: true });
}
