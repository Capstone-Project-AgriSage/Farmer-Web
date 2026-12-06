import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { pathToFileURL } from 'node:url'
// Vite colours its output when attached to a terminal; strip it before looking for the 'Local:' line.
const ANSI_COLOR = new RegExp(String.fromCharCode(27) + '\\[[0-9;]*m', 'g')

// Stock in the cart (FLOW_2 §4, 2026-12-06): each available cart line carries stockStatus and stockNote; a line the
// store cannot cover shows the note, a warning, and locks "đặt hàng" in the cart and on the checkout page.
// Every /api request is faked: no backend, no data written.
//
//   node scripts/test-cart-stock.mjs   (starts its own Vite on CART_TEST_URL, default http://127.0.0.1:5197)
//   CART_PLAYWRIGHT_MODULE=<path to playwright-core/index.mjs>  CART_BROWSER_CHANNEL=msedge  (optional)
const { chromium } = await import(process.env.CART_PLAYWRIGHT_MODULE ? pathToFileURL(process.env.CART_PLAYWRIGHT_MODULE).href : 'playwright')
const base = process.env.CART_TEST_URL || 'http://127.0.0.1:5197'

const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', new URL(base).port, '--strictPort'], {
  windowsHide: true,
  stdio: 'pipe',
})
await new Promise((resolve, reject) => {
  const timeout = setTimeout(() => reject(new Error('Vite startup timed out')), 30000)
  server.stdout.on('data', (data) => {
    if (data.toString().replace(ANSI_COLOR, '').includes('Local:')) {
      clearTimeout(timeout)
      resolve()
    }
  })
  server.stderr.on('data', (data) => process.stderr.write(data))
  server.on('exit', (code) => {
    clearTimeout(timeout)
    reject(new Error(`Vite exited with ${code}`))
  })
})

const browser = await chromium.launch({ headless: true, channel: process.env.CART_BROWSER_CHANNEL })
const failures = []
let checks = 0

const FARMER = ['MY_PROFILE.READ', 'MY_CART.READ', 'MY_CART.ADD_ITEM', 'MY_CART.UPDATE_ITEM', 'MY_CART.REMOVE_ITEM',
  'MY_ORDERS.CHECKOUT', 'MY_PAYMENTS.CREATE', 'MY_CREDIT.READ']

const lineOf = (id, extra = {}) => ({
  id, storeProductId: 'sp-' + id, productPackagingId: 'pk-' + id, sku: 'SKU-' + id, productName: 'Sản phẩm ' + id,
  packagingName: 'Chai 1 lít', imageUrl: null, quantity: 2, unitPrice: 100000, lineTotalAmount: 200000,
  isAvailable: true, unavailableReason: null, stockStatus: 'ENOUGH', stockNote: null, ...extra,
})
const cartOf = (items) => ({ id: 'cart1', items, subtotalAmount: items.reduce((s, l) => s + (l.lineTotalAmount ?? 0), 0), priceListId: 'pl1' })
const SHORT = lineOf('b', { stockStatus: 'NOT_ENOUGH', stockNote: 'Cửa hàng chỉ còn đủ 1 Chai 1 lít.' })

async function check(name, fn) {
  try {
    await fn()
    checks++
    console.log('PASS ' + name)
  } catch (error) {
    failures.push(name)
    console.error('FAIL ' + name + '\n  ' + String(error?.stack ?? error).split('\n').slice(0, 6).join('\n  '))
  }
}

async function fixture(cart) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } })
  await context.addInitScript(() => localStorage.setItem('agrisage.farmer_token', 'cart.test.jwt'))
  await context.route('**/api/**', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const path = url.pathname
    if (!path.startsWith('/api/')) return route.continue()
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
    if (path.startsWith('/api/realtime/')) return json({ title: 'Not available in the test' }, 404)
    if (path === '/api/me/permissions') return json({ role: 'FARMER', storeId: null, roleVersion: 1, memberVersion: null, permissions: FARMER })
    if (path === '/api/me/cart') return json(cart)
    if (path === '/api/me/profile') return json({ userId: 'u1', fullName: 'Nông dân kiểm thử', phoneNumber: '0901234567', addresses: [] })
    if (path === '/api/me/addresses') return json([])
    if (path.endsWith('/unread-count')) return json({ count: 0 })
    return json({ items: [], page: 1, pageSize: 20, totalCount: 0, totalPages: 0 })
  })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  return { context, page, errors }
}

const checkoutButton = (page) => page.getByRole('button', { name: /Tiến hành đặt hàng/ })

try {
  await check('a short line shows its note, the warning, and locks "đặt hàng" in the cart', async () => {
    const { context, page, errors } = await fixture(cartOf([lineOf('a'), SHORT]))
    await page.goto(base + '/cart')
    await page.getByTestId('cart-stock-warning').waitFor()
    const notes = page.getByTestId('cart-item-stock-note')
    assert.equal(await notes.count(), 1)
    assert.equal((await notes.first().textContent())?.trim(), 'Cửa hàng chỉ còn đủ 1 Chai 1 lít.')
    assert.equal(await checkoutButton(page).isDisabled(), true)
    assert.deepEqual(errors, [])
    await context.close()
  })

  await check('a cart the stock covers (or an older API without stockStatus) can go to checkout', async () => {
    const { context, page, errors } = await fixture(cartOf([lineOf('a'), lineOf('c', { stockStatus: undefined, stockNote: undefined })]))
    await page.goto(base + '/cart')
    await checkoutButton(page).waitFor()
    assert.equal(await page.getByTestId('cart-stock-warning').count(), 0)
    assert.equal(await page.getByTestId('cart-item-stock-note').count(), 0)
    assert.equal(await checkoutButton(page).isDisabled(), false)
    assert.deepEqual(errors, [])
    await context.close()
  })

  await check('the checkout page explains the shortage and offers no confirm button', async () => {
    const { context, page, errors } = await fixture(cartOf([lineOf('a'), SHORT]))
    await page.goto(base + '/checkout')
    const alert = page.getByRole('alert').filter({ hasText: 'Cửa hàng không đủ hàng' })
    await alert.waitFor()
    assert.equal(await page.getByText('Bác cần quyền sử dụng phương thức thanh toán').count(), 0)
    assert.equal(await page.getByRole('button', { name: /Xác nhận/ }).count(), 0)
    assert.deepEqual(errors, [])
    await context.close()
  })
} finally {
  await browser.close()
  server.kill()
}

console.log(`${checks} checks passed, ${failures.length} failed`)
if (failures.length) process.exit(1)
