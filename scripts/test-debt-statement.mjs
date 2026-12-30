import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'

// Browser regression with intercepted API responses: the farmer's own debt statement.
const { chromium } = await import(process.env.UI_PLAYWRIGHT_MODULE ? pathToFileURL(process.env.UI_PLAYWRIGHT_MODULE).href : 'playwright')
const browser = await chromium.launch({ headless: true, channel: process.env.UI_BROWSER_CHANNEL || 'chrome' })
const bal = (principal, interest = 0, overdueInterest = 0) => ({ principal, interest, overdueInterest, total: principal + interest + overdueInterest })
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
  const crashes = []
  page.on('pageerror', e => crashes.push(e.message))
  await page.addInitScript(() => { localStorage.setItem('agrisage.farmer_token', 'local.debt.fixture'); window.print = () => { window.printed = (window.printed || 0) + 1 } })
  let mode = 'ok', hasAccount = true
  const asked = []
  await page.route('**/api/**', async route => {
    const url = new URL(route.request().url()), path = url.pathname
    if (!path.startsWith('/api/')) return route.continue()
    if (path.includes('/realtime/')) return route.abort()
    const json = (body, status = 200) => route.fulfill({ status, json: body })
    if (path === '/api/me/permissions') return json({ role: 'FARMER', permissions: ['MY_DEBT.READ', 'MY_CREDIT.READ'] })
    if (path === '/api/me/notifications/unread-count') return json({ count: 0 })
    if (path === '/api/me/credit') return json({ status: 'ACTIVE', creditLimit: 20000000, outstandingReceivable: 1964379, reservedCredit: 0, availableCredit: 18000000 })
    if (path === '/api/me/debt') return hasAccount ? json({ currentBalance: 1964379, overdueAmount: 1964379, openEntryCount: 1 }) : json({ title: 'Not found' }, 404)
    if (path === '/api/me/debt-entries') return json({ items: [], page: 1, pageSize: 10, totalCount: 0, totalPages: 0 })
    if (path === '/api/me/debt/statement') {
      const from = url.searchParams.get('fromDate'), to = url.searchParams.get('toDate')
      asked.push([from, to])
      if (mode === 'error') return json({ title: 'x' }, 503)
      return json({ fromDate: from, toDate: to, generatedAt: '2026-12-30T03:00:00Z', store: { name: 'Đại lý A', phoneNumber: '02963000000', address: 'An Giang' },
        customer: { name: 'Nguyễn Văn B', phoneNumber: '0900000000', address: null }, opening: bal(500000), closing: bal(1898000, 0, 66379), overdueAmount: 1964379,
        lines: [
          { date: from, kind: 'PURCHASE', reference: 'DH-1', detail: '3', increase: 1898000, decrease: 0, balance: 2398000 },
          { date: from, kind: 'OVERDUE_INTEREST', reference: null, detail: '12/2026', increase: 66379, decrease: 0, balance: 2464379 },
          { date: to, kind: 'PAYMENT', reference: 'PM-1', detail: 'CASH', increase: 0, decrease: 500000, balance: 1964379 },
        ],
        totals: { purchases: 1898000, interest: 0, overdueInterest: 66379, payments: 500000, returns: 0, reductions: 0 },
        openEntries: [{ debtEntryId: 'e1', entryNumber: 'DE-1', orderNumber: 'DH-1', incurredOn: from, dueDate: from, overdueDays: 9, principal: 1898000, interest: 0, overdueInterest: 66379, total: 1964379 }] })
    }
    return json([])
  })
  await page.goto((process.env.UI_TEST_URL || 'http://127.0.0.1:5189') + '/debt')
  await page.getByRole('button', { name: 'Đối chiếu công nợ', exact: true }).click()
  const modal = page.getByRole('dialog')
  await modal.getByText('Mua chịu đơn DH-1, trả 3 kỳ', { exact: true }).waitFor()
  await modal.getByText('Lãi trả trễ tháng 12/2026', { exact: true }).waitFor()
  await modal.getByText('Trả nợ, phiếu PM-1 (Tiền mặt tại quầy)', { exact: true }).waitFor()
  const summary = (await modal.getByLabel('Tóm tắt công nợ').innerText()).replace(/\s+/g, ' ')
  for (const money of ['500.000 đ', '1.964.379 đ']) assert.ok(summary.includes(money), summary)
  assert.match(asked[0][0], /-01$/, 'The first period starts on the first of the month')
  assert.equal(await modal.evaluate(el => el.scrollWidth <= el.clientWidth), true, 'Nothing overflows on a phone')
  if (process.env.UI_SCREENSHOT_DIR) await page.screenshot({ path: process.env.UI_SCREENSHOT_DIR + '/fw-debt-statement.png' })

  const before = asked.length
  await modal.getByRole('button', { name: 'Tháng trước', exact: true }).click()
  await modal.getByText('Mua chịu đơn DH-1, trả 3 kỳ', { exact: true }).waitFor()
  const [from, to] = asked.at(-1)
  assert.equal(asked.length > before, true)
  assert.equal(from.slice(0, 7), to.slice(0, 7), 'Last month starts and ends in the same month')
  assert.equal(new Date(Date.parse(`${to}T00:00:00Z`) + 86400000).toISOString().slice(8, 10), '01', 'Last month ends on its last day')

  const print = modal.getByRole('button', { name: 'In bảng đối chiếu', exact: true })
  await print.click()
  assert.equal(await page.evaluate(() => window.printed), 1)
  await page.emulateMedia({ media: 'print' })
  const paper = page.locator('.debt-statement-print')
  assert.equal(await paper.isVisible(), true)
  assert.equal(await modal.isVisible(), false, 'Only the paper is printed')
  assert.match((await paper.innerText()).replace(/\s+/g, ' '), /xác nhận số nợ .* là 1\.964\.379 đ/)
  await page.emulateMedia({ media: 'screen' })

  const calls = asked.length
  await modal.getByLabel('Từ ngày').fill('2020-01-01')
  await modal.getByText('Mỗi lần xem được nhiều nhất 366 ngày.', { exact: true }).waitFor()
  assert.equal(await print.isDisabled(), true)
  assert.equal(asked.length, calls, 'A period that is too long is not asked for')

  mode = 'error'
  await modal.getByRole('button', { name: 'Tháng này', exact: true }).click()
  mode = 'ok'
  await modal.getByRole('button', { name: 'Tải lại', exact: true }).click()
  await modal.getByText('Mua chịu đơn DH-1, trả 3 kỳ', { exact: true }).waitFor()

  hasAccount = false
  await page.reload()
  await page.getByRole('heading', { name: 'Danh sách khoản nợ' }).waitFor()
  assert.equal(await page.getByRole('button', { name: 'Đối chiếu công nợ', exact: true }).count(), 0, 'No debt account, no statement')
  assert.deepEqual(crashes, [])
  console.log('PASS the farmer reads, checks and prints the debt statement of a chosen period')
} finally { await browser.close() }
