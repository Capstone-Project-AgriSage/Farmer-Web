import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'

// Browser regression with intercepted API responses; never creates a payment.
const { chromium } = await import(process.env.UI_PLAYWRIGHT_MODULE ? pathToFileURL(process.env.UI_PLAYWRIGHT_MODULE).href : 'playwright')
const browser = await chromium.launch({ headless: true, channel: process.env.UI_BROWSER_CHANNEL || 'chrome' })
try {
  const page = await browser.newPage()
  await page.addInitScript(() => localStorage.setItem('agrisage.farmer_token', 'local.debt.fixture'))
  const entries = Array.from({ length: 101 }, (_, i) => ({ id: `debt-${i}`, entryNumber: `DE-${i}`, status: 'OPEN', outstandingAmount: 100000, originalAmount: 100000, dueDate: '2027-01-31', createdAt: '2026-12-01T00:00:00Z', interest: null }))
  let mode = 'wrong', writes = 0
  const pages = []
  await page.route('**/api/**', async route => {
    const req = route.request(), url = new URL(req.url()), path = url.pathname
    if (!path.startsWith('/api/')) return route.continue()
    if (path.includes('/realtime/')) return route.abort()
    const json = (body, status = 200) => route.fulfill({ status, json: body })
    if (req.method() !== 'GET') { writes++; return json({ title: 'Unexpected write' }, 500) }
    if (path === '/api/me/permissions') return json({ role: 'FARMER', permissions: ['MY_DEBT.READ', 'MY_CREDIT.READ', 'MY_PAYMENTS.CREATE'] })
    if (path === '/api/me/notifications/unread-count') return json({ count: 0 })
    if (path === '/api/me/credit') return json({ status: 'ACTIVE', creditLimit: 20000000, outstandingReceivable: 10100000, reservedCredit: 400000, availableCredit: 9600000 })
    if (path === '/api/me/debt') return json({ currentBalance: 10100000, overdueAmount: 0, dueSoonAmount: 0 })
    if (path === '/api/me/debt-entries') {
      const index = Number(url.searchParams.get('page') || 1), size = Number(url.searchParams.get('pageSize') || 10)
      if (size === 100) pages.push(index)
      return json({ items: entries.slice((index - 1) * size, index * size), page: index, pageSize: size, totalCount: entries.length, totalPages: Math.ceil(entries.length / size) })
    }
    if (path === '/api/me/debt/allocation-preview') {
      if (mode === 'error') return json({ detail: 'Preview unavailable' }, 503)
      const amount = Number(url.searchParams.get('amount'))
      const ids = url.searchParams.getAll('entryIds'), parts = url.searchParams.getAll('parts').map(Number)
      let left=amount
      const allocations = ids.length ? ids.map((id, i) => ({ debtEntryId: mode === 'wrong' ? `wrong-${i}` : id, entryNumber: id, outstandingAmount: 100000, allocatedAmount: parts[i] }))
        : entries.flatMap(entry => { const take=Math.min(left,entry.outstandingAmount);left-=take;return take>0?[{debtEntryId:entry.id,entryNumber:entry.entryNumber,outstandingAmount:entry.outstandingAmount,allocatedAmount:take}]:[] })
      return json({ amount, allocations, unallocatedAmount: 0 })
    }
    return json([])
  })
  await page.goto((process.env.UI_TEST_URL || 'http://127.0.0.1:5189') + '/debt')
  // 10M principal + 400k held. The additional 100k interest is collectible, outside the limit.
  await page.getByText('Đã dùng 52% hạn mức').waitFor()
  await page.getByRole('button', { name: 'Trả nợ qua payOS', exact: true }).click()
  const modal = page.getByRole('dialog'), submit = modal.getByRole('button', { name: 'Thanh toán qua payOS', exact: true })
  await modal.getByRole('tab', { name: 'Chọn khoản nợ', exact: true }).click()
  await modal.getByText('DE-100', { exact: true }).waitFor()
  assert.deepEqual(pages, [1, 2], 'Every server page is loaded before choosing debts')
  await modal.getByRole('textbox', { name: 'Số tiền trả cho DE-0', exact: true }).fill('10000')
  await modal.getByRole('textbox', { name: 'Số tiền trả cho DE-100', exact: true }).fill('20000')
  await modal.getByRole('button', { name: 'Thử lại', exact: true }).waitFor()
  assert.equal(await submit.isEnabled(), false, 'Correct total for different debt IDs is rejected')
  mode = 'error'
  await modal.getByRole('button', { name: 'Thử lại', exact: true }).click()
  await page.waitForResponse(r => r.url().includes('/allocation-preview') && r.status() === 503)
  assert.equal(await submit.isEnabled(), false, 'Failed preview cannot start a payment')
  mode = 'ok'
  await modal.getByRole('button', { name: 'Thử lại', exact: true }).click()
  await page.waitForFunction(() => [...document.querySelectorAll('button')].some(b => b.textContent.includes('Thanh toán qua payOS') && !b.disabled))
  await modal.getByRole('textbox', { name: 'Số tiền trả cho DE-100', exact: true }).fill('30000')
  assert.equal(await submit.isEnabled(), false, 'An edit immediately invalidates the previous allocation')
  assert.equal(writes, 0)
  console.log('PASS debt 101 is selectable; wrong IDs, server errors and stale previews block repayment without posting money')
  await page.route('**/api/me/credit', route => route.fulfill({ json: {
    status: 'ACTIVE', creditLimit: 20000000, outstandingReceivable: 10100000,
    reservedCredit: 400000, availableCredit: 9600000,
    capacity: { usedCredit: 10400000, purchasableCredit: 9600000 }
  } }))
  await page.reload()
  await page.getByText('Đã dùng 52% hạn mức').waitFor()
  assert.equal(await page.getByRole('progressbar', { name: 'Phần hạn mức đã dùng' }).getAttribute('aria-valuenow'), '52')
  assert.equal(await page.getByText(/sắp chạm hạn mức/).count(), 0)
  console.log('PASS capacity and legacy responses agree on 52%, including reservations and excluding interest')
} finally { await browser.close() }
