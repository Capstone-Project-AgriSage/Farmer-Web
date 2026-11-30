import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'

// Required phone verification (AUTH_NOTIFICATIONS_OPERATIONS.md, 2026-11-30): a signed-in farmer whose phone is not
// confirmed stays on /verify-phone until the 6-digit code is entered, then goes back to the page they wanted. Every
// /api request is faked and every outside host is blocked: no backend, no data.
//
//   node scripts/test-phone-verification.mjs   (against a running Vite server, default http://127.0.0.1:5174)
//   PHONE_TEST_URL=<base url>  PHONE_PLAYWRIGHT_MODULE=<path to playwright-core/index.mjs>  PHONE_BROWSER_CHANNEL=msedge
const base = process.env.PHONE_TEST_URL || 'http://127.0.0.1:5174'
const modulePath = process.env.PHONE_PLAYWRIGHT_MODULE
const { chromium } = await import(modulePath ? pathToFileURL(modulePath).href : 'playwright')
const browser = await chromium.launch({ headless: true, channel: process.env.PHONE_BROWSER_CHANNEL || 'msedge' })
const TOKEN_KEY = 'agrisage.farmer_token'
const PHONE = '0987650101'
const CODE = '482913'
const id = '00000000-0000-4000-8000-000000000001'
const PERMISSIONS = ['MY_PROFILE.READ', 'MY_ORDERS.READ', 'MY_CART.READ', 'MY_DEBT.READ', 'MY_ADVISORY.READ', 'MY_DIAGNOSIS.READ']
const pageResult = (items) => ({ items, page: 1, pageSize: 20, totalCount: items.length, totalPages: items.length ? 1 : 0 })
const failures = []
let checks = 0

async function session({ signedIn = true, verified = false, phone = PHONE, sendFails = false, meFails = false, width = 1440, height = 900 } = {}) {
  const context = await browser.newContext({ viewport: { width, height } })
  if (signedIn) await context.addInitScript(([key]) => localStorage.setItem(key, 'phone.verification.test'), [TOKEN_KEY])
  const state = { verified, phone, sendFails, meFails, requests: [] }
  const user = () => ({ id, fullName: 'Nông dân kiểm thử', phoneNumber: state.phone, email: null, role: 'FARMER', status: 'ACTIVE',
    phoneVerified: state.verified, emailVerified: false })
  // The home page asks a weather service and loads map tiles: nothing leaves this machine.
  await context.route((url) => !['127.0.0.1', 'localhost'].includes(url.hostname), (route) => route.abort())
  await context.route('**/api/**', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const path = url.pathname
    if (!path.startsWith('/api/')) return route.continue() // Vite serves the app's own src/api/*.ts too
    state.requests.push(`${request.method()} ${path}`)
    const json = (value, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(value) })
    const empty = (status) => route.fulfill({ status, body: '' })
    if (path === '/api/realtime/negotiate') return route.abort()
    if (path === '/api/auth/me') return state.meFails ? json({ title: 'Lỗi máy chủ' }, 500) : json(user())
    if (path === '/api/auth/register' || path === '/api/auth/login') {
      return json({ accessToken: 'phone.verification.test', expiresAt: '2099-01-01T00:00:00Z', user: user() })
    }
    if (path === '/api/auth/phone-verification/request') {
      return state.sendFails ? json({ title: 'Chưa gửi được SMS', status: 503 }, 503) : empty(202)
    }
    if (path === '/api/auth/phone-verification/confirm') {
      if (request.postDataJSON().code !== CODE) return json({ title: 'Mã không đúng', status: 422 }, 422)
      state.verified = true
      return empty(204)
    }
    if (path === '/api/auth/logout') return empty(204)
    if (path === '/api/me/permissions') return json({ role: 'FARMER', storeId: null, roleVersion: 1, memberVersion: null, permissions: PERMISSIONS })
    if (path === '/api/me/notifications/unread-count') return json({ count: 0 })
    if (path === '/api/me/profile') return json({ farmerProfileId: id, userId: id, fullName: 'Nông dân kiểm thử', phoneNumber: state.phone,
      email: null, gender: null, dateOfBirth: null, customerGroup: null, createdAt: '2026-11-01T00:00:00Z' })
    if (path === '/api/me/cart') return json({ id, items: [], subtotalAmount: 0, priceListId: id })
    if (path === '/api/me/credit') return json({ title: 'Not found' }, 404)
    if (path === '/api/catalog/categories') return json([])
    return json(pageResult([]))
  })
  const page = await context.newPage()
  page.on('pageerror', (error) => failures.push(`page error: ${error.message}`))
  page.setDefaultTimeout(12000)
  return { context, page, state }
}

async function check(name, fn) {
  try {
    await fn()
    checks++
    console.log(`PASS ${name}`)
  } catch (error) {
    failures.push(`${name}: ${error.message}`)
    console.log(`FAIL ${name}: ${error.message}`)
  }
}

const pathOf = (page) => new URL(page.url()).pathname
const onVerifyPage = async (page) => {
  await page.waitForURL((url) => url.pathname === '/verify-phone')
  await page.getByRole('heading', { name: 'Xác minh số điện thoại' }).waitFor()
}

{
  const { context, page, state } = await session({ signedIn: false })
  await check('registering with a phone leads to the code page, which sends the code by itself and has no "later" link', async () => {
    await page.goto(base + '/register')
    await page.locator('#fullName').fill('Nông dân kiểm thử')
    await page.locator('#regContact').fill(PHONE)
    await page.locator('#regPassword').fill('lua-mua-2026')
    await page.locator('#regConfirmPassword').fill('lua-mua-2026')
    await page.locator('#termsCheck').check()
    await page.locator('button[type="submit"]').click()
    await onVerifyPage(page)
    await page.getByText(`Đã gửi mã gồm 6 chữ số tới ${PHONE}`).waitFor()
    await page.getByTestId('verify-required-note').waitFor()
    assert.equal(state.requests.filter((r) => r === 'POST /api/auth/phone-verification/request').length, 1)
    assert.equal(await page.getByText('Để sau').count(), 0)
    await page.getByRole('main').getByRole('button', { name: 'Đăng xuất' }).waitFor()
  })

  await check('until the code is entered every other page, typed or clicked, comes back to the code page', async () => {
    for (const target of ['/orders', '/', '/products', '/account', '/chinh-sach']) {
      await page.goto(base + target)
      await onVerifyPage(page)
    }
    await page.locator('header a[href="/products"]').first().click()
    await page.waitForTimeout(300)
    assert.equal(pathOf(page), '/verify-phone')
  })

  await check('a wrong code shows an error and stays', async () => {
    await page.locator('#phoneCode').fill('000000')
    await page.getByRole('button', { name: 'Xác nhận' }).click()
    await page.getByText('Mã không đúng hoặc đã hết hạn').waitFor()
    assert.equal(pathOf(page), '/verify-phone')
  })

  await check('the right code opens the site', async () => {
    const meCalls = state.requests.filter((r) => r === 'GET /api/auth/me').length
    await page.locator('#phoneCode').fill(CODE)
    await page.getByRole('button', { name: 'Xác nhận' }).click()
    await page.getByText('đã được xác minh').waitFor()
    assert.ok(state.requests.filter((r) => r === 'GET /api/auth/me').length > meCalls, 'the session is read again after confirming')
    await page.getByRole('link', { name: 'Tiếp tục' }).click()
    await page.waitForURL((url) => url.pathname !== '/verify-phone')
    await page.goto(base + '/orders')
    await page.waitForTimeout(500)
    assert.equal(pathOf(page), '/orders')
  })
  await context.close()
}

{
  const { context, page } = await session()
  await check('an old unverified account opening a page is sent to the code page, then back to that page', async () => {
    await page.goto(base + '/orders?tab=all')
    await onVerifyPage(page)
    await page.locator('#phoneCode').fill(CODE)
    await page.getByRole('button', { name: 'Xác nhận' }).click()
    await page.getByRole('link', { name: 'Tiếp tục' }).click()
    await page.waitForURL((url) => url.pathname === '/orders' && url.search === '?tab=all')
  })
  await context.close()
}

{
  const { context, page, state } = await session({ signedIn: false })
  await check('signing in with an unverified account goes to the code page', async () => {
    await page.goto(base + '/login')
    await page.locator('#emailInput').fill(PHONE)
    await page.locator('#passwordInput').fill('lua-mua-2026')
    await page.locator('button[type="submit"]').click()
    await onVerifyPage(page)
  })

  await check('"Đăng xuất" on the code page signs out to the login page and leaves the site open to browse', async () => {
    await page.getByRole('main').getByRole('button', { name: 'Đăng xuất' }).click()
    await page.waitForURL((url) => url.pathname === '/login')
    assert.equal(await page.evaluate((key) => localStorage.getItem(key), TOKEN_KEY), null)
    await page.goto(base + '/products')
    await page.waitForTimeout(500)
    assert.equal(pathOf(page), '/products')
  })

  await check('signing in again with a verified account does not land back on the code page', async () => {
    await page.goto(base + '/verify-phone')
    await page.waitForURL((url) => url.pathname === '/login')
    state.verified = true
    await page.locator('#emailInput').fill(PHONE)
    await page.locator('#passwordInput').fill('lua-mua-2026')
    await page.locator('button[type="submit"]').click()
    await page.waitForURL((url) => url.pathname === '/')
  })
  await context.close()
}

{
  const { context, page, state } = await session({ verified: true })
  await check('a verified farmer is never stopped', async () => {
    await page.goto(base + '/orders')
    await page.waitForTimeout(800)
    assert.equal(pathOf(page), '/orders')
    assert.ok(state.requests.includes('GET /api/auth/me'))
  })
  await context.close()
}

{
  const { context, page } = await session({ phone: null })
  await check('an account without a phone number is not stopped', async () => {
    await page.goto(base + '/orders')
    await page.waitForTimeout(800)
    assert.equal(pathOf(page), '/orders')
  })
  await context.close()
}

{
  const { context, page } = await session({ meFails: true })
  await check('when the account cannot be read the farmer is let through (the API does not require it)', async () => {
    await page.goto(base + '/orders')
    await page.waitForTimeout(800)
    assert.equal(pathOf(page), '/orders')
  })
  await context.close()
}

{
  const { context, page } = await session({ sendFails: true, width: 390, height: 844 })
  await check('on a phone (390 px): SMS unavailable shows the store number to call, nothing scrolls sideways', async () => {
    await page.goto(base + '/')
    await onVerifyPage(page)
    await page.getByText('Hiện chưa gửi được tin nhắn SMS').waitFor()
    await page.getByText(/gọi cửa hàng 0764 023 678/).waitFor()
    await page.getByRole('main').getByRole('button', { name: 'Đăng xuất' }).waitFor()
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    assert.ok(overflow <= 1, `page scrolls sideways by ${overflow}px`)
  })
  await context.close()
}

await browser.close()
if (failures.length) {
  console.error(`\n${failures.length} failure(s):\n- ${failures.join('\n- ')}`)
  process.exit(1)
}
console.log(`\n${checks} phone verification checks passed.`)
