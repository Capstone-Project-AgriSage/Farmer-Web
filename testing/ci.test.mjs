import assert from 'node:assert/strict'
import test from 'node:test'
import { planTests, runScripts } from './ci.mjs'

test('CI consumes the manifest and deduplicates Smoke/Targeted overlap', () => {
  const plan = planTests(['src/features/debt/DebtPage.tsx', 'src/features/returns/ReturnsPage.tsx'])
  assert.equal(plan.length, new Set(plan).size)
  for (const script of ['test-currency', 'test-realtime', 'test-debt-repayment', 'test-returns', 'test-delivery-tracking']) assert.ok(plan.includes(`scripts/${script}.mjs`), script)
})

test('docs and CI edits retain Smoke without triggering browser regression', () => {
  assert.deepEqual(planTests(['docs/help.md', '.github/workflows/ci.yml', 'testing/ci.mjs']), ['scripts/test-currency.mjs', 'scripts/test-realtime.mjs'])
})

test('assets and unknown application modules widen instead of silently passing', () => {
  const fullSet = planTests(['src/new-feature/page.tsx'], { smoke: false })
  assert.deepEqual(planTests(['src/assets/logo.svg'], { smoke: false }), fullSet)
  assert.ok(fullSet.includes('scripts/test-exchanges.mjs'))
})

test('runner executes a script once and preserves a failing child exit', async () => {
  const calls = []
  const results = await runScripts(planTests(['docs/help.md']), { startServer: false, run: async (argv) => {
    calls.push(argv[1])
    return { code: argv[1].includes('currency') ? 1 : 0, output: 'fixture' }
  } })
  assert.equal(calls.length, 2)
  assert.deepEqual(results.map(r => r.status), ['FAIL', 'PASS'])
})

test('inherited remote browser URL is replaced before a self-hosting script runs', async () => {
  const previous = process.env.CART_TEST_URL
  process.env.CART_TEST_URL = 'https://remote.invalid'
  try {
    const results = await runScripts(['scripts/test-cart-stock.mjs'], { startServer: false, run: async (_argv, env) => {
      const url = new URL(env.CART_TEST_URL)
      assert.equal(url.hostname, '127.0.0.1')
      assert.equal(url.protocol, 'http:')
      assert.ok(url.port)
      return { code: 0, output: 'loopback guard verified without executing a browser test' }
    } })
    assert.equal(results[0].status, 'PASS')
  } finally {
    if (previous === undefined) delete process.env.CART_TEST_URL
    else process.env.CART_TEST_URL = previous
  }
})

test('shared Vite is ready before a child and stops after it without rerunning browser assertions', async () => {
  let calls = 0
  let base
  await runScripts(['scripts/test-debt-repayment.mjs', 'scripts/test-debt-repayment.mjs'], { run: async (_argv, env) => {
    calls++
    base = env.UI_TEST_URL
    assert.equal(new URL(base).hostname, '127.0.0.1')
    assert.equal((await fetch(base)).status, 200)
    return { code: 0, output: 'real Local Vite readiness; business script deliberately not executed' }
  } })
  assert.equal(calls, 1)
  let stopped = false
  for (let n = 0; n < 20; n++) {
    try { await fetch(base, { signal: AbortSignal.timeout(100) }) } catch { stopped = true; break }
    await new Promise(resolve => setTimeout(resolve, 50))
  }
  assert.equal(stopped, true, 'CI must not leave its Vite process running')
})
