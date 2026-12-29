import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

test('mocked results distinguish verdicts, warnings, skipped cases, and historical totals', async () => {
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
  try {
    const [{ RunResults }, { FormalResult }, { ExecutionDiagnostics }, { MemoryRouter }] = await Promise.all([
      vite.ssrLoadModule('./src/components/RunResults.jsx'),
      vite.ssrLoadModule('./src/components/FormalResult.jsx'),
      vite.ssrLoadModule('./src/components/ExecutionDiagnostics.jsx'),
      vite.ssrLoadModule('react-router-dom'),
    ]);
    const render = element => renderToStaticMarkup(React.createElement(MemoryRouter, null, element));
    const samples = [{ test_case_id: 1, display_input: 'nums = [2, 7]\ntarget = 9', display_output: '[0, 1]' }];
    const result = verdict => ({ test_case_id: 1, verdict, display_input: samples[0].display_input,
      display_actual_output: '[0, 1]', execution_time_seconds: 0.023, memory_kb: 1536 });
    for (const verdict of ['Accepted', 'Wrong Answer', 'Compilation Error', 'Runtime Error']) {
      const html = render(React.createElement(RunResults, { run: { status: 'done', mode: 'samples', results: [result(verdict)], skipped_test_cases: 2 }, samples }));
      assert.match(html, new RegExp(verdict === 'Compilation Error' ? 'Compile Error' : verdict));
      assert.match(html, /2 sample cases were skipped/);
      assert.match(html, /23\.00 ms/);
      assert.match(html, /1\.50 MB/);
    }
    const warning = render(React.createElement(ExecutionDiagnostics, { verdict: 'Accepted', compilerOutput: 'solution.cpp:3: warning: unused variable' }));
    assert.match(warning, /<details/);
    assert.match(warning, /amber/);
    assert.match(warning, /solution\.cpp:3/);
    assert.doesNotMatch(warning, /Runtime error/);
    const compilation = render(React.createElement(ExecutionDiagnostics, { verdict: 'Compilation Error', compilerOutput: 'solution.cpp:3: error' }));
    assert.match(compilation, /rose/);
    const runtime = render(React.createElement(ExecutionDiagnostics, { verdict: 'Runtime Error', stderr: 'segmentation fault' }));
    assert.match(runtime, /Runtime error/);
    const historical = render(React.createElement(FormalResult, { submission: { status: 'done', id: 12,
      data: { status: 'Wrong Answer', passed_test_cases: 3, total_test_cases: 7, executed_test_cases: 4,
        failed_test_cases: 1, skipped_test_cases: 3, language: 'cpp', submitted_at: '2026-01-01', test_results: [] } } }));
    assert.match(historical, /3 \/ 7/);
    assert.match(historical, /4 executed/);
    assert.match(historical, /3 skipped/);
    assert.match(historical, /C\+\+17/);
  } finally { await vite.close(); }
});
