import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
// Exchange at home on the Farmer web (EXCHANGES.md, 2026-12-02), against a mocked API: the request form (how, where, how
// a refund comes back), and the detail of a settled at-home exchange (pickup trips, paying the difference, refund info).
const modulePath = process.env.EXCHANGES_PLAYWRIGHT_MODULE || process.env.RETURNS_PLAYWRIGHT_MODULE
const { chromium } = await import(modulePath ? pathToFileURL(modulePath).href : 'playwright')
const browser = await chromium.launch({ headless: true, channel: process.env.EXCHANGES_BROWSER_CHANNEL || process.env.RETURNS_BROWSER_CHANNEL || 'msedge' })
const base = process.env.EXCHANGES_TEST_URL || process.env.RETURNS_TEST_URL || 'http://127.0.0.1:5176'
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const orderId = id(1), productId = id(3), itemId = id(4), fungicide = id(40), bottle = id(41), replacementOrder = id(60)
const saved = { id: id(9), recipientName: 'Nguyễn Văn Nông', recipientPhone: '0900000000', addressLine: 'Ấp 1', province: 'Cần Thơ', district: 'Thới Lai', ward: 'Xã A', latitude: 10, longitude: 105, isDefault: true }
const now = '2026-12-02T03:00:00Z'
const source = { orderId, orderNumber: 'DH-01', fulfillmentType: 'DELIVERY', exchangeBlockedReason: null, items: [{ orderItemId: itemId, productName: 'Phân NPK', unitPrice: 250000, conversionToBase: 25, fulfilledBaseQuantity: 50, returnableBaseQuantity: 50, alreadyReturnedBaseQuantity: 0,
  sources: [{ inventoryLotId: id(21), lotNumber: 'LOT-A', returnableBaseQuantity: 50, deliveryItemLotAllocationId: id(31), originalStockMovementItemId: null }] }] }
const order = { id: orderId, orderNumber: 'DH-01', source: 'FARMER_WEB', settlementType: 'FULL_PAYMENT', fulfillmentType: 'DELIVERY', status: 'COMPLETED', deliveryAddress: saved, subtotalAmount: 500000, totalAmount: 500000, createdAt: now, completedAt: now, items: [{ id: itemId, storeProductId: productId, productPackagingId: id(5), sku: 'NPK', productName: 'Phân NPK', packagingName: 'Bao 25 kg', quantity: 2, conversionToBase: 25, baseQuantity: 50, unitPrice: 250000, lineTotalAmount: 500000, fulfilledBaseQuantity: 50, cancelledBaseQuantity: 0, remainingBaseQuantity: 0, status: 'FULFILLED' }] }
const trip = (status, extra = {}) => ({ id: id(80), status, assignedTo: { storeMemberId: id(77), fullName: 'Trần Văn Lấy', phoneNumber: '0909000111' }, scheduledAt: null, note: null, pickedUpAt: status === 'PICKED_UP' ? now : null, failedAt: null, failureReason: null, cancelledAt: null, cancelReason: null, createdAt: now, ...extra })
/** An exchange as `GET /api/me/exchanges/{id}` answers it; `over` replaces top-level fields, `ret` fields of `return`. */
const exchange = (n, over = {}, ret = {}) => ({
  id: id(100 + n), orderId, orderNumber: 'DH-01', status: 'REQUESTED', reason: 'Cần thuốc trị nấm', replacementAmount: 450000, difference: null, replacementOrderId: null, replacementOrderNumber: null, settlementReference: null, createdAt: now, completedAt: null,
  replacements: [{ id: id(200 + n), storeProductId: fungicide, productPackagingId: bottle, productName: 'Thuốc trừ nấm', packagingName: 'Chai 500 ml', quantity: 1, baseQuantity: 500, unitPrice: 450000, lineTotal: 450000 }],
  originalItems: [{ orderItemId: itemId, productName: 'Phân NPK', packagingName: 'Bao 25 kg' }],
  history: [{ action: 'EXCHANGE_REQUESTED', occurredAt: now, reason: null }],
  return: { id: id(300 + n), returnNumber: `TH-${n}`, customerName: saved.recipientName, totalReturnAmount: 250000, totalDebtAdjustment: 0, totalRefundAmount: 0, items: [{ id: id(400 + n), orderItemId: itemId, returnedBaseQuantity: 25, returnValue: 250000, conditionStatus: 'PENDING_INSPECTION', inspectionNote: null, inventoryDisposition: 'PENDING' }], refunds: [], collection: null, ...ret },
  method: 'IN_STORE', refundMethod: null, refundBank: null, replacement: null, ...over,
})
const summary = e => ({ id: e.id, orderId, orderNumber: 'DH-01', returnNumber: e.return.returnNumber, customerName: saved.recipientName, status: e.status, replacementAmount: e.replacementAmount, difference: e.difference, createdAt: e.createdAt })
let checks = 0
const pass = name => { checks++; console.log('PASS ' + name) }
async function fixture(options = {}) {
  const context = await browser.newContext({ viewport: options.mobile ? { width: 390, height: 844 } : { width: 1440, height: 1000 } })
  await context.addInitScript(() => localStorage.setItem('agrisage.farmer_token', 'exchanges.farmer.test'))
  const state = { records: [], posts: [], payments: [], errors: [], failCreate: 0, ...options }
  await context.route('**/__payos-mock**', route => route.fulfill({ status: 200, contentType: 'text/html', body: '<h1>PAYOS MOCK</h1>' }))
  await context.route('**/api/**', async route => {
    const req = route.request(), url = new URL(req.url()), path = url.pathname
    if (!path.startsWith('/api/')) return route.continue()
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
    if (path === '/api/me/permissions') return json({ role: 'FARMER', permissions: ['MY_ORDERS.READ', 'MY_EXCHANGES.READ', 'MY_EXCHANGES.CREATE', 'MY_EXCHANGES.CANCEL', 'MY_PROFILE.READ', 'MY_PAYMENTS.CREATE', ...(state.withReturns ? ['MY_RETURNS.READ', 'MY_RETURNS.CREATE'] : [])] })
    if (path === '/api/me/profile') return json({ userId: id(90), fullName: saved.recipientName, phoneNumber: saved.recipientPhone })
    if (path === '/api/me/addresses') return json(state.addresses || [saved])
    if (path === '/api/me/notifications/unread-count') return json({ count: 0 })
    if (path.endsWith('/exchangeable')) return json(state.source || source)
    if (state.catalog && path === '/api/catalog/products') return json({ items: state.catalog, totalCount: state.catalog.length })
    if (state.catalog && path.startsWith('/api/catalog/products/')) {
      const product = state.catalog.find(p => path.endsWith(`/${p.id}`))
      if (product) {
        if (state.waitForProduct) await state.waitForProduct(product.id)
        return json(product)
      }
    }
    if (path === '/api/me/exchanges/check-replacements') {
      if (req.postDataJSON().replacements.some(p => p.quantity > 5)) return json({ detail: 'Not enough sellable replacement stock.' }, 422)
      return route.fulfill({ status: 204 })
    }
    if (path === '/api/files/return-evidence') return json({ url: 'https://proof.test/exchange-photo.png' })
    if (path === '/api/catalog/products') return json({ items: [{ id: fungicide, name: 'Thuốc trừ nấm' }], totalCount: 1, totalPages: 1, page: 1, pageSize: 20 })
    if (path === `/api/catalog/products/${fungicide}`) return json({ id: fungicide, name: 'Thuốc trừ nấm', packagings: [{ id: bottle, packagingName: 'Chai 500 ml', unitName: 'Chai', conversionToBase: 500, price: 450000, isBaseUnit: false }] })
    if (path === `/api/catalog/products/${productId}`) return json({ id: productId, name: 'Phân NPK', packagings: [{ id: id(6), unitName: 'Kilôgam', symbol: 'kg', conversionToBase: 1, isBaseUnit: true }] })
    if (path === '/api/me/exchanges' && req.method() === 'GET') {
      const rows = state.records.filter(r => r.orderId === url.searchParams.get('orderId'))
      return json({ items: rows.map(summary), totalCount: rows.length, totalPages: 1, page: 1, pageSize: 20 })
    }
    if (path === '/api/me/exchanges' && req.method() === 'POST') {
      const body = req.postDataJSON(); state.posts.push(body)
      if (state.failCreate > 0) { state.failCreate--; return json({ detail: 'Máy chủ đang bận, vui lòng thử lại.' }, 503) }
      const atHome = body.method === 'AT_HOME'
      const result = exchange(50, { method: body.method || 'IN_STORE', refundMethod: atHome ? body.refundMethod : null, refundBank: body.refundBank || null },
        { evidenceImageUrl: body.evidenceImageUrl, collection: atHome ? { method: 'STAFF_PICKUP', address: body.pickupAddress || structuredClone(saved), assignedTo: null, assignedAt: null, pickups: [] } : null })
      state.records.unshift(result); return json(result, 201)
    }
    if (path.startsWith('/api/me/exchanges/')) {
      const row = state.records.find(r => r.id === path.split('/')[4])
      return row ? json(row) : json({ detail: 'Not found' }, 404)
    }
    if (path === '/api/me/payments/payos' && req.method() === 'POST') {
      state.payments.push(req.postDataJSON())
      return json({ paymentId: id(70), paymentNumber: 'PM-1', amount: 120000, checkoutUrl: `${base}/__payos-mock`, qrCode: null, expiresAt: now, status: 'PENDING' })
    }
    if (path === '/api/me/returns') return json({ items: [], totalCount: 0, totalPages: 0, page: 1, pageSize: 10 })
    if (path.endsWith('/returnable')) return json(state.source || source)
    if (path === `/api/me/orders/${orderId}`) return json(state.order || order)
    if (path.endsWith('/deliveries')) return json([])
    if (path.endsWith('/payments')) return json({ payments: [], refunds: [], orderTotal: 500000, paidAmount: 500000, remainingToPay: 0 })
    return json({ items: [], totalPages: 0, totalCount: 0 })
  })
  const page = await context.newPage(); page.on('pageerror', e => state.errors.push(e.message))
  page.on('console', e => { if (e.type() === 'error' && e.text().includes('same key')) state.errors.push(e.text()) })
  await page.goto(`${base}/orders/${orderId}`)
  await page.getByRole('heading', { name: 'Đổi hàng', exact: true }).waitFor({ timeout: 15000 })
  const panel = page.locator('section', { has: page.getByRole('heading', { name: 'Đổi hàng', exact: true }) })
  return { context, page, state, panel }
}
/** Opens the form and fills 25 kg of NPK for one bottle of fungicide, with a reason. */
async function fillForm(f) {
  await f.panel.getByRole('button', { name: 'Yêu cầu đổi hàng', exact: true }).click()
  await f.panel.getByRole('spinbutton', { name: 'Số lượng đổi Phân NPK', exact: true }).fill('1')
  await f.panel.getByLabel('Tên sản phẩm thay thế').fill('nấm')
  await f.panel.getByRole('button', { name: 'Tìm kiếm', exact: true }).click()
  await f.panel.getByLabel('Sản phẩm thay thế', { exact: true }).selectOption(fungicide)
  await f.panel.getByLabel('Quy cách thay thế').waitFor()
  await f.panel.getByRole('button', { name: 'Thêm', exact: true }).click()
  await f.panel.getByLabel('Lý do đổi hàng').fill('Cần thuốc trị nấm')
  await f.panel.locator('input[type=file]').setInputFiles({ name: 'goods.png', mimeType: 'image/png', buffer: Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]) })
}
const submit = f => f.panel.getByRole('button', { name: 'Gửi yêu cầu đổi hàng', exact: true }).click()
try {
  {
    const blocked = 'Đơn thay thế từ đổi hàng không được trả hoặc đổi tiếp.'
    const f = await fixture({ withReturns: true, source: { ...source, exchangeBlockedReason: blocked, returnBlockedReason: blocked } })
    await f.panel.getByRole('status').filter({ hasText: blocked }).waitFor()
    const returns = f.page.locator('section').filter({ has: f.page.getByRole('heading', { name: 'Trả hàng', exact: true }) })
    await returns.getByRole('status').filter({ hasText: blocked }).waitFor()
    assert.equal(await f.page.getByRole('button', { name: 'Yêu cầu đổi hàng', exact: true }).count(), 0)
    assert.equal(await f.page.getByRole('button', { name: 'Yêu cầu trả hàng', exact: true }).count(), 0)
    assert.equal(await f.page.getByRole('dialog').count(), 0)
    assert.equal(f.state.posts.length, 0)
    assert.deepEqual(f.state.errors, [])
    pass('replacement order hides both return and exchange actions even with positive quantities')
    await f.context.close()
  }
  {
    const f = await fixture()
    await fillForm(f)
    const q = f.panel.getByRole('spinbutton', { name: 'Số lượng', exact: true })
    await q.fill('5')
    await f.panel.getByRole('button', { name: 'Thêm', exact: true }).click()
    await f.panel.getByRole('alert').filter({ hasText: 'kho không đủ' }).waitFor()
    assert.equal(await f.panel.getByText('Thuốc trừ nấm — Chai 500 ml × 1', { exact: true }).count(), 1)
    await f.panel.getByRole('button', { name: 'Bỏ ảnh', exact: true }).click()
    await submit(f)
    await f.panel.getByRole('alert').filter({ hasText: 'chụp hoặc chọn ảnh' }).waitFor()
    assert.equal(f.state.posts.length, 0)
    await f.panel.locator('input[type=file]').setInputFiles({ name: 'goods.png', mimeType: 'image/png', buffer: Buffer.from([137,80,78,71,13,10,26,10]) })
    await submit(f)
    await f.panel.getByRole('img', { name: 'Ảnh tình trạng hàng đổi', exact: true }).waitFor()
    assert.equal(f.state.posts[0].evidenceImageUrl, 'https://proof.test/exchange-photo.png')
    pass('stock check before add, required photo upload and reviewable exchange image')
    await f.context.close()
  }
  // The original order contains A/B/C: only the products currently being returned are excluded.
  for (const legacy of [false, true]) {
    const catalog = ['A', 'B', 'C'].map((name, n) => ({ id: id(500 + n), name, packagings: [1, 2].map(pack => ({ id: id(600 + n * 2 + pack), packagingName: `Pack ${pack}`, conversionToBase: 25, price: 250000 })) }))
    const eligibility = { ...source, items: catalog.map((p, n) => ({ ...source.items[0], orderItemId: id(700 + n), productName: p.name, ...(!legacy ? { storeProductId: p.id } : {}) })) }
    const original = { ...order, items: catalog.map((p, n) => ({ ...order.items[0], id: id(700 + n), storeProductId: p.id, productName: p.name })) }
    let release, requested
    const pending = new Promise(resolve => { requested = resolve })
    const f = await fixture({ source: eligibility, order: original, catalog, waitForProduct: async selected => { if (selected === catalog[1].id && release) await new Promise(resolve => { release = resolve; requested() }) } })
    await f.panel.getByRole('button', { name: 'Yêu cầu đổi hàng', exact: true }).click()
    await f.panel.getByRole('spinbutton', { name: 'Số lượng đổi A', exact: true }).fill('1')
    await f.panel.getByRole('button', { name: 'Tìm kiếm', exact: true }).click()
    const picker = f.panel.getByLabel('Sản phẩm thay thế', { exact: true })
    await picker.locator('option').filter({ hasText: /^C$/ }).waitFor({ state: 'attached' })
    assert.deepEqual(await picker.locator('option').allTextContents(), ['Chọn sản phẩm', 'B', 'C'])
    await picker.selectOption(catalog[1].id)
    await f.panel.getByLabel('Quy cách thay thế').selectOption(catalog[1].packagings[1].id)
    await f.panel.getByRole('button', { name: 'Thêm', exact: true }).click()
    await f.panel.getByText('B — Pack 2 × 1', { exact: true }).waitFor()
    await f.panel.getByRole('spinbutton', { name: 'Số lượng đổi B', exact: true }).fill('1')
    assert.equal(await f.panel.getByText('B — Pack 2 × 1', { exact: true }).count(), 0)
    assert.equal(await f.panel.getByLabel('Quy cách thay thế').count(), 0)
    assert.deepEqual(await picker.locator('option').allTextContents(), ['Chọn sản phẩm', 'C'])
    await f.panel.getByRole('spinbutton', { name: 'Số lượng đổi B', exact: true }).fill('0')
    release = true
    await picker.selectOption(catalog[1].id)
    await pending
    await f.panel.getByRole('spinbutton', { name: 'Số lượng đổi B', exact: true }).fill('1')
    const response = f.page.waitForResponse(r => r.url().endsWith(`/api/catalog/products/${catalog[1].id}`))
    release()
    await response
    await f.page.waitForFunction(() => !document.querySelector('select[aria-label="Sản phẩm thay thế"]').disabled)
    assert.equal(await f.panel.getByLabel('Quy cách thay thế').count(), 0)
    await picker.selectOption(catalog[2].id)
    await f.panel.getByLabel('Quy cách thay thế').waitFor()
    assert.equal(await picker.inputValue(), catalog[2].id)
    await f.panel.getByRole('button', { name: 'Thêm', exact: true }).click()
    await f.panel.getByLabel('Lý do đổi hàng').fill('Đổi một phần đơn hàng')
    await f.panel.locator('input[type=file]').setInputFiles({ name: 'goods.png', mimeType: 'image/png', buffer: Buffer.from([137,80,78,71,13,10,26,10]) })
    await submit(f)
    await f.panel.getByText('Lý do: Cần thuốc trị nấm').waitFor()
    assert.deepEqual(f.state.posts[0].items.map(i => i.orderItemId), [id(700), id(701)])
    assert.deepEqual(f.state.posts[0].replacements.map(i => i.storeProductId), [id(502)])
    assert.deepEqual(f.state.errors, [])
    pass(`partial exchange filters A, keeps B/C, invalidates B and a pending B choice (${legacy ? 'legacy fallback' : 'exchangeable IDs'})`)
    await f.context.close()
  }
  {
    const f = await fixture()
    await fillForm(f)
    assert.equal(await f.panel.getByText('Địa chỉ lấy hàng đổi và giao hàng mới').count(), 0)
    await submit(f)
    await f.panel.getByText('Lý do: Cần thuốc trị nấm').waitFor()
    const body = f.state.posts[0]
    assert.equal(body.method, undefined); assert.equal(body.pickupAddressId, undefined); assert.equal(body.refundMethod, undefined); assert.equal(body.refundBank, undefined)
    assert.deepEqual(body.items.map(i => [i.returnedBaseQuantity, i.deliveryItemLotAllocationId]), [[25, id(31)]])
    assert.equal(await f.panel.getByText('Cửa hàng đến lấy hàng đổi').count(), 0)
    pass('in store stays the default and sends the old body')
    assert.deepEqual(f.state.errors, []); await f.context.close()
  }
  {
    const f = await fixture()
    await fillForm(f)
    await f.panel.getByLabel('Hình thức đổi hàng').selectOption('AT_HOME')
    await f.panel.getByText('Địa chỉ lấy hàng đổi và giao hàng mới').waitFor()
    assert.equal(await f.panel.getByLabel('Chọn địa chỉ lấy hàng').inputValue(), saved.id)
    assert.equal(await f.panel.getByRole('radio', { name: /Tiền mặt/ }).isChecked(), true)
    await submit(f)
    await f.panel.getByText('Cửa hàng đến lấy hàng đổi').waitFor()
    const body = f.state.posts[0]
    assert.equal(body.method, 'AT_HOME'); assert.equal(body.pickupAddressId, saved.id); assert.equal(body.pickupAddress, undefined)
    assert.equal(body.refundMethod, 'CASH_ON_DELIVERY'); assert.equal(body.refundBank, undefined)
    await f.panel.getByText('Chờ cửa hàng phân công người đến lấy.').waitFor()
    await f.panel.getByText('Đổi tại nhà', { exact: true }).waitFor()
    pass('at home: default saved address, cash by the driver')
    assert.deepEqual(f.state.errors, []); await f.context.close()
  }
  {
    const f = await fixture({ failCreate: 1 })
    await fillForm(f)
    await f.panel.getByLabel('Hình thức đổi hàng').selectOption('AT_HOME')
    await f.panel.getByRole('radio', { name: /Chuyển khoản/ }).check()
    await submit(f)
    await f.panel.getByText('Nhập tên ngân hàng và tên chủ tài khoản để nhận tiền hoàn.').waitFor()
    await f.panel.getByLabel('Ngân hàng *').fill(' Vietcombank ')
    await f.panel.getByLabel('Chủ tài khoản *').fill(' NGUYEN VAN NONG ')
    await f.panel.getByLabel('Số tài khoản *').fill('12a45')
    await submit(f)
    await f.panel.getByText('Số tài khoản gồm 6 đến 30 chữ số.').waitFor()
    assert.equal(f.state.posts.length, 0)
    await f.panel.getByLabel('Số tài khoản *').fill('0123456789')
    await submit(f)
    await f.panel.getByText('Máy chủ đang bận, vui lòng thử lại.').waitFor()
    const stored = await f.page.evaluate(() => Object.values(sessionStorage).join(' '))
    assert.ok(stored.length > 0, 'the retry key is kept'); assert.ok(!stored.includes('0123456789'), 'no account number in sessionStorage')
    await submit(f)
    await f.panel.getByText('Cửa hàng đến lấy hàng đổi').waitFor()
    assert.equal(f.state.posts[1].requestKey, f.state.posts[0].requestKey, 'a retry reuses the key')
    assert.deepEqual(f.state.posts[1].refundBank, { bankName: 'Vietcombank', accountNumber: '0123456789', accountHolder: 'NGUYEN VAN NONG' })
    assert.equal(f.state.posts[1].refundMethod, 'BANK_TRANSFER')
    await f.panel.getByText('Vietcombank · •••• 6789 · NGUYEN VAN NONG').waitFor()
    assert.equal(await f.panel.getByText('0123456789').count(), 0)
    pass('bank transfer: validation, trimmed details, retry keeps the key without storing the account, masked number')
    assert.deepEqual(f.state.errors, []); await f.context.close()
  }
  {
    const f = await fixture({ addresses: [], mobile: true })
    await fillForm(f)
    await f.panel.getByLabel('Hình thức đổi hàng').selectOption('AT_HOME')
    await f.panel.getByLabel('Người giao và nhận hàng *').waitFor()
    await f.panel.getByLabel('Số điện thoại lấy hàng *').fill('123')
    await submit(f)
    await f.panel.getByText('Số điện thoại lấy hàng chưa hợp lệ.').waitFor()
    await f.panel.getByLabel('Số điện thoại lấy hàng *').fill('0911222333')
    await f.panel.getByLabel('Số nhà, đường, ấp *').fill('Ấp mới')
    await submit(f)
    await f.panel.getByText('Cửa hàng đến lấy hàng đổi').waitFor()
    assert.equal(f.state.posts[0].pickupAddress.addressLine, 'Ấp mới'); assert.equal(f.state.posts[0].pickupAddress.latitude, null)
    assert.equal(await f.page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
    pass('typed pickup address prefilled from the order, phone checked, mobile width')
    assert.deepEqual(f.state.errors, []); await f.context.close()
  }
  {
    const settled = exchange(1, { status: 'COMPLETED', difference: 120000, completedAt: now, replacementOrderId: replacementOrder, replacementOrderNumber: 'DH-02', method: 'AT_HOME', refundMethod: 'CASH_ON_DELIVERY',
      replacement: { orderId: replacementOrder, orderNumber: 'DH-02', orderStatus: 'PENDING_CONFIRMATION', fulfillmentType: 'DELIVERY', remainingToPay: 120000 } },
    { collection: { method: 'STAFF_PICKUP', address: saved, assignedTo: null, assignedAt: null, pickups: [trip('PICKED_UP')] } })
    const f = await fixture({ records: [settled] })
    await f.panel.getByRole('button', { name: /TH-1/ }).click()
    await f.panel.getByText('TH-1 · Chờ thanh toán chênh lệch').waitFor()
    await f.panel.getByText(/Trần Văn Lấy đã lấy hàng/).waitFor()
    await f.panel.getByText(/Cần thanh toán chênh lệch: 120\.000/).waitFor()
    await f.panel.getByRole('button', { name: 'Thanh toán chênh lệch', exact: true }).click()
    await f.page.getByRole('heading', { name: 'PAYOS MOCK' }).waitFor()
    assert.deepEqual(f.state.payments, [{ paymentContext: 'ORDER_PAYMENT', orderId: replacementOrder, amount: null }])
    pass('dearer: waiting label, pickup trip, pay the difference on the replacement order through payOS')
    assert.deepEqual(f.state.errors, []); await f.context.close()
  }
  {
    const cheaper = exchange(2, { status: 'COMPLETED', difference: -50000, completedAt: now, replacementOrderId: replacementOrder, replacementOrderNumber: 'DH-02', method: 'AT_HOME', refundMethod: 'CASH_ON_DELIVERY',
      replacement: { orderId: replacementOrder, orderNumber: 'DH-02', orderStatus: 'CONFIRMED', fulfillmentType: 'DELIVERY', remainingToPay: 0 } },
    { refunds: [{ id: id(90), refundNumber: 'RF-1', amount: 50000, refundMethod: 'CASH', status: 'PENDING' }], collection: { method: 'STAFF_PICKUP', address: saved, assignedTo: null, assignedAt: null, pickups: [trip('PICKED_UP')] } })
    const f = await fixture({ records: [cheaper] })
    await f.panel.getByRole('button', { name: /TH-2/ }).click()
    await f.panel.getByText('TH-2 · Đang giao hàng mới').waitFor()
    await f.panel.getByText(/Nhân viên giao hàng sẽ đưa Bác 50\.000/).waitFor()
    assert.equal(await f.panel.getByRole('button', { name: 'Thanh toán chênh lệch', exact: true }).count(), 0)
    await f.panel.getByRole('link', { name: 'Xem đơn thay thế DH-02' }).waitFor()
    pass('cheaper with cash: delivering label, cash the driver brings, no pay button')
    assert.deepEqual(f.state.errors, []); await f.context.close()
  }
  {
    const credit = exchange(3, { status: 'COMPLETED', method: 'AT_HOME', difference: 40000,
      settlement: { oneTrip: true, originalSettlement: 'CREDIT', transferDue: 0, cashAtDoor: 0 },
      replacement: { orderId: replacementOrder, orderNumber: 'DH-03', orderStatus: 'COMPLETED', fulfillmentType: 'DELIVERY', remainingToPay: 0 } },
    { refunds: [{ id: id(91), refundMethod: 'EXCHANGE_CREDIT', amount: 600000, status: 'COMPLETED' }] })
    const f = await fixture({ records: [credit] })
    await f.panel.getByRole('button', { name: /TH-3/ }).click()
    await f.panel.getByText(/Đã cộng vào công nợ: 40[.]000/).waitFor()
    assert.equal(await f.panel.getByText(/Đã hoàn 600|Bác thanh toán thêm|Nhận tiền hoàn chênh lệch/).count(), 0)
    assert.equal(await f.panel.getByRole('button', { name: 'Thanh toán chênh lệch', exact: true }).count(), 0)
    assert.deepEqual(f.state.errors, [])
    pass('credit difference increases debt once and exchange credit is not a cash refund')
    await f.context.close()
  }
  console.log(`Passed ${checks} exchange browser checks.`)
} finally { await browser.close() }
