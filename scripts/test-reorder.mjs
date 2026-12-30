import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { pathToFileURL } from 'node:url'
// "Mua lại" on a finished order: what the store still sells goes to the cart, the rest is named. Every /api request is faked.
//   node scripts/test-reorder.mjs   (starts its own Vite on REORDER_TEST_URL, default http://127.0.0.1:5199)
//   REORDER_PLAYWRIGHT_MODULE=<path to playwright-core/index.mjs>  REORDER_BROWSER_CHANNEL=msedge  (optional)
const ANSI_COLOR = new RegExp(String.fromCharCode(27) + '\\[[0-9;]*m', 'g')
const { chromium } = await import(process.env.REORDER_PLAYWRIGHT_MODULE ? pathToFileURL(process.env.REORDER_PLAYWRIGHT_MODULE).href : 'playwright')
const base = process.env.REORDER_TEST_URL || 'http://127.0.0.1:5199'
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', new URL(base).port, '--strictPort'], { windowsHide: true, stdio: 'pipe' })
await new Promise((resolve, reject) => {
  const timeout = setTimeout(() => reject(new Error('Vite startup timed out')), 30000)
  server.stdout.on('data', (data) => { if (data.toString().replace(ANSI_COLOR, '').includes('Local:')) { clearTimeout(timeout); resolve() } })
  server.stderr.on('data', (data) => process.stderr.write(data))
  server.on('exit', (code) => { clearTimeout(timeout); reject(new Error(`Vite exited with ${code}`)) })
})
const browser = await chromium.launch({ headless: true, channel: process.env.REORDER_BROWSER_CHANNEL })
let checks = 0
const pass = (name) => { checks++; console.log('PASS ' + name) }

const item = (id, quantity) => ({ id: 'oi-' + id, storeProductId: 'sp-' + id, productPackagingId: 'pk-' + id, sku: id, productName: 'Sản phẩm ' + id, packagingName: 'Chai 1 lít', quantity, conversionToBase: 1, baseQuantity: quantity, unitPrice: 90000, lineTotalAmount: 90000 * quantity, fulfilledBaseQuantity: quantity, cancelledBaseQuantity: 0, remainingBaseQuantity: 0, status: 'FULFILLED' })
const orderOf = (status) => ({ id: 'o1', orderNumber: 'OD-1', source: 'FARMER_WEB', customerType: 'REGISTERED', customerName: 'Nông dân', settlementType: 'FULL_PAYMENT', fulfillmentType: 'PICKUP', deliveryAddress: null, status, subtotalAmount: 450000, totalAmount: 450000, note: null, createdAt: '2026-12-01T03:00:00Z', confirmedAt: '2026-12-01T04:00:00Z', completedAt: null, cancelledAt: null, cancelReason: null, version: 1, items: [item('a', 2), item('b', 1), item('c', 3)] })

// refuse: storeProductId -> [status, body]
async function open(status, refuse = {}, { permissions = ['MY_ORDERS.READ', 'MY_CART.READ', 'MY_CART.ADD_ITEM', 'MY_CART.UPDATE', 'MY_CART.DELETE'], width = 1280 } = {}) {
  const context = await browser.newContext({ viewport: { width, height: 900 } })
  const state = { added: [], errors: [] }
  await context.addInitScript(() => localStorage.setItem('agrisage.farmer_token', 'reorder.test.jwt'))
  const cart = () => ({ id: 'cart1', priceListId: 'pl', subtotalAmount: 0, items: state.added.map((l, i) => ({ id: 'l' + i, ...l, sku: 's', productName: 'Sản phẩm ' + l.storeProductId.slice(3), packagingName: 'Chai 1 lít', imageUrl: null, unitPrice: 100000, lineTotalAmount: 100000 * l.quantity, isAvailable: true, unavailableReason: null, stockStatus: 'ENOUGH', stockNote: null })) })
  await context.route('**/api/**', async (route) => {
    const request = route.request(), path = new URL(request.url()).pathname
    if (!path.startsWith('/api/')) return route.continue()
    const json = (body, code = 200) => route.fulfill({ status: code, contentType: 'application/json', body: JSON.stringify(body) })
    if (path.startsWith('/api/realtime/')) return json({}, 404)
    if (path === '/api/me/permissions') return json({ role: 'FARMER', storeId: null, roleVersion: 1, memberVersion: null, permissions })
    if (path === '/api/me/profile') return json({ userId: 'u1', fullName: 'Nông dân', phoneNumber: '0901234567', addresses: [] })
    if (path === '/api/me/orders/o1') return json(orderOf(status))
    if (path === '/api/me/cart') return json(cart())
    if (path === '/api/me/cart/items' && request.method() === 'POST') {
      const body = request.postDataJSON()
      if (refuse[body.storeProductId]) return json(refuse[body.storeProductId][1], refuse[body.storeProductId][0])
      state.added.push(body)
      return json(cart())
    }
    if (path.endsWith('/unread-count')) return json({ count: 0 })
    return json({ items: [], page: 1, pageSize: 20, totalCount: 0, totalPages: 0 })
  })
  const page = await context.newPage()
  page.on('pageerror', (error) => state.errors.push(error.message))
  await page.goto(base + '/orders/o1')
  await page.getByRole('heading', { name: 'OD-1' }).waitFor()
  return { context, page, state }
}
const button = (page) => page.getByRole('button', { name: 'Mua lại', exact: true })
const NOT_SOLD = [422, { title: 'Business rule violated.', detail: 'The product is not for sale.' }]
const SHORT = [422, { title: 'Business rule violated.', detail: 'Cửa hàng không đủ hàng cho 1 dòng', errors: { 'items[0]': ['Sản phẩm c (Chai 1 lít): Cửa hàng chỉ còn đủ 1 Chai 1 lít.'] } }]

try {
  {
    const { context, page, state } = await open('COMPLETED')
    await button(page).evaluate((b) => { b.click(); b.click() })
    await page.waitForURL('**/cart')
    assert.deepEqual(state.added, [['a', 2], ['b', 1], ['c', 3]].map(([id, quantity]) => ({ storeProductId: 'sp-' + id, productPackagingId: 'pk-' + id, quantity })))
    await page.getByText('Sản phẩm c', { exact: true }).first().waitFor()
    assert.deepEqual(state.errors, [])
    pass('every line goes to the cart once and the cart opens')
    await context.close()
  }
  for (const width of [1280, 360]) {
    const { context, page, state } = await open('CANCELLED', { 'sp-b': NOT_SOLD, 'sp-c': SHORT }, { width })
    await button(page).click()
    const alert = page.getByRole('alert').filter({ hasText: 'Đã thêm 1 trên 3 sản phẩm' })
    await alert.waitFor()
    assert.deepEqual(await alert.getByRole('listitem').allInnerTexts(), ['Sản phẩm b (Chai 1 lít): Cửa hàng hiện không bán quy cách này.', 'Sản phẩm c (Chai 1 lít): Cửa hàng chỉ còn đủ 1 Chai 1 lít.'])
    assert.equal(await button(page).count(), 0, 'pressing again would add the first line twice')
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    if (process.env.REORDER_SCREENSHOT_DIR) await page.screenshot({ path: `${process.env.REORDER_SCREENSHOT_DIR}/reorder-${width}.png` })
    await alert.getByRole('link', { name: 'Xem giỏ hàng' }).click()
    await page.waitForURL('**/cart')
    assert.equal(state.added.length, 1)
    pass(`${width}px: missing products are named in Vietnamese and the others are in the cart`)
    await context.close()
  }
  {
    const refuse = { 'sp-a': [503, { title: 'Unavailable' }] }
    const { context, page, state } = await open('PARTIALLY_CANCELLED', refuse)
    await button(page).click()
    await page.getByRole('alert').filter({ hasText: 'Chưa thêm được sản phẩm nào' }).filter({ hasText: 'Dịch vụ tạm gián đoạn' }).waitFor()
    assert.equal(state.added.length, 0, 'the other lines are not tried while the service is down')
    delete refuse['sp-a']
    await button(page).click()
    await page.waitForURL('**/cart')
    pass('a service failure stops, says why, and can be tried again')
    await context.close()
  }
  {
    const running = await open('PREPARING')
    assert.equal(await button(running.page).count(), 0)
    await running.context.close()
    const noCart = await open('COMPLETED', {}, { permissions: ['MY_ORDERS.READ'] })
    assert.equal(await button(noCart.page).count(), 0)
    await noCart.context.close()
    pass('hidden for a running order and without permission to add to the cart')
  }
  console.log(`${checks} checks passed`)
} finally {
  await browser.close()
  server.kill()
}
