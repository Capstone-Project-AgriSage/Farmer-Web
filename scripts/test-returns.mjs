import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
const modulePath = process.env.RETURNS_PLAYWRIGHT_MODULE
const { chromium } = await import(modulePath ? pathToFileURL(modulePath).href : 'playwright')
const browser = await chromium.launch({ headless: true, channel: process.env.RETURNS_BROWSER_CHANNEL || 'msedge' })
const base = process.env.RETURNS_TEST_URL || 'http://127.0.0.1:5176'
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const orderId = id(1), otherOrder = id(2), productId = id(3), itemId = id(4)
const saved = { id: id(9), recipientName: 'Nguyễn Văn Nông', recipientPhone: '0900000000', addressLine: 'Ấp 1', province: 'Cần Thơ', district: 'Thới Lai', ward: 'Xã A', latitude: 10, longitude: 105, isDefault: true }
const now = '2026-12-01T03:00:00Z'
const source = { orderId, orderNumber: 'DH-01', fulfillmentType: 'DELIVERY', items: [{ orderItemId: itemId, productName: 'Phân NPK', unitPrice: 250000, conversionToBase: 25, fulfilledBaseQuantity: 50, returnableBaseQuantity: 50, alreadyReturnedBaseQuantity: 0, returnDeadline: '2026-12-31',
  sources: [{ inventoryLotId: id(21), lotNumber: 'LOT-A', returnableBaseQuantity: 30, deliveryItemLotAllocationId: id(31), originalStockMovementItemId: null }, { inventoryLotId: id(22), lotNumber: 'LOT-B', returnableBaseQuantity: 20, deliveryItemLotAllocationId: id(32), originalStockMovementItemId: null }] }] }
const order = { id: orderId, orderNumber: 'DH-01', source: 'FARMER_WEB', settlementType: 'FULL_PAYMENT', fulfillmentType: 'DELIVERY', status: 'COMPLETED', deliveryAddress: saved, subtotalAmount: 500000, totalAmount: 500000, createdAt: now, completedAt: now, items: [{ id: itemId, storeProductId: productId, productPackagingId: id(5), sku: 'NPK', productName: 'Phân NPK', packagingName: 'Bao 25 kg', quantity: 2, conversionToBase: 25, baseQuantity: 50, unitPrice: 250000, lineTotalAmount: 500000, fulfilledBaseQuantity: 50, cancelledBaseQuantity: 0, remainingBaseQuantity: 0, status: 'FULFILLED' }] }
const record = (n, oid = orderId) => ({ id: id(100+n), orderId: oid, orderNumber: oid === orderId ? 'DH-01' : 'DH-02', returnNumber: oid === orderId ? `RT-${n}` : 'RT-KHAC-DON', status: 'REQUESTED', requestedAt: now, totalReturnAmount: 10000, totalRefundAmount: 0, totalDebtAdjustment: 0, reasonSummary: 'Chất lượng', items: [{ id: id(300+n), orderItemId: itemId, returnedBaseQuantity: 1, reasonCode: 'QUALITY_ISSUE', conditionStatus: 'PENDING_INSPECTION' }], refunds: [], collection: { method: 'STORE_DROP_OFF', address: null, assignedTo: null, assignedAt: null } })
let checks = 0
const pass = name => { checks++; console.log('PASS ' + name) }
async function fixture(options = {}) {
  const context = await browser.newContext({ viewport: options.mobile ? { width: 390, height: 844 } : { width: 1440, height: 1000 } })
  await context.addInitScript(() => localStorage.setItem('agrisage.farmer_token', 'returns.farmer.test'))
  const state = { records: [record(1), record(2, otherOrder)], posts: [], uploads: 0, listRequests: [], errors: [], ...options }
  await context.route('**/api/**', async route => {
    const req = route.request(), url = new URL(req.url()), path = url.pathname
    if (!path.startsWith('/api/')) return route.continue()
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
    if (path === '/api/files/return-evidence') {
      assert.match(req.headers()['content-type'], /multipart\/form-data; boundary=/)
      assert.ok(req.postDataBuffer().includes(Buffer.from('return.png')))
      state.uploads++
      return json({ url: 'http://127.0.0.1:5176/evidence.png' }, 201)
    }
    if (path === '/api/me/permissions') return json({ role: 'FARMER', permissions: state.permissions || ['MY_ORDERS.READ', 'MY_RETURNS.READ', 'MY_RETURNS.CREATE', 'MY_RETURNS.CANCEL', 'MY_PROFILE.READ'] })
    if (path === '/api/me/profile') return json({ userId: id(90), fullName: saved.recipientName, phoneNumber: saved.recipientPhone })
    if (path === '/api/me/addresses') return state.addressFailure ? json({ detail: 'Lỗi tải địa chỉ' }, 500) : json(state.addresses || [saved])
    if (path === '/api/me/notifications/unread-count') return json({ count: 0 })
    if (path.endsWith('/returnable')) return state.sourceFailure ? json({ detail: 'Lỗi tải điều kiện trả' }, 500) : json(state.source || source)
    if (path === '/api/me/returns' && req.method() === 'GET') {
      const page = Number(url.searchParams.get('page')), size = Number(url.searchParams.get('pageSize'))
      state.listRequests.push({ orderId: url.searchParams.get('orderId'), page, size })
      const rows = state.ignoreFilter ? state.records : state.records.filter(r => r.orderId === url.searchParams.get('orderId'))
      return json({ items: rows.slice((page-1)*size, page*size), totalCount: rows.length, totalPages: Math.ceil(rows.length/size), page, pageSize: size })
    }
    if (path === '/api/me/returns' && req.method() === 'POST') {
      const body = req.postDataJSON(); state.posts.push(body)
      assert.equal(body.evidenceImageUrl, 'http://127.0.0.1:5176/evidence.png')
      const result = { ...record(50), evidenceImageUrl: body.evidenceImageUrl, reasonSummary: body.reasonSummary, items: body.items.map((i,n) => ({ ...i, inventoryLotId: id(21+n), id: id(350+n) })), collection: { method: body.collectionMethod, address: body.collectionMethod === 'STAFF_PICKUP' ? body.pickupAddress || structuredClone(saved) : null, assignedTo: null, assignedAt: null } }
      state.records.unshift(result); return json(result, 201)
    }
    if (path.startsWith('/api/me/returns/')) {
      const row = state.records.find(r => r.id === path.split('/')[4])
      if (!row) return json({ detail: 'Not found' }, 404)
      if (path.endsWith('/cancel')) { row.status = 'CANCELLED'; row.cancelReason = req.postDataJSON().reason }
      return json(row)
    }
    if (path === `/api/me/orders/${orderId}`) return json(order)
    if (path === `/api/catalog/products/${productId}`) return json({ id: productId, name: 'Phân NPK', packagings: [{ id: id(6), unitName: 'Kilôgam', symbol: 'kg', conversionToBase: 1, isBaseUnit: true }] })
    if (path.endsWith('/deliveries')) return json([])
    if (path.endsWith('/payments')) return json({ payments: [], refunds: [], orderTotal: 500000, paidAmount: 500000, remainingToPay: 0 })
    return json({ items: [], totalPages: 0, totalCount: 0 })
  })
  const page = await context.newPage(); page.on('pageerror', e => state.errors.push(e.message))
  page.on('console', e => { if (e.type() === 'error' && e.text().includes('same key')) state.errors.push(e.text()) })
  await page.goto(`${base}/orders/${orderId}`)
  await page.getByRole('heading', { name: 'Trả hàng', exact: true }).waitFor({ timeout: 15000 }).catch(async e => { console.log('DEBUG', page.url(), (await page.content()).slice(0,3000), state.errors); throw e })
  return { context, page, state }
}
async function createForm(f) {
  await f.page.getByRole('button', { name: 'Yêu cầu trả hàng', exact: true }).click()
  const dialog = f.page.getByRole('dialog')
  await dialog.getByText('Trả đến hết ngày 31/12/2026', { exact: true }).waitFor()
  await dialog.locator('input[type=file]').setInputFiles({ name: 'return.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a6XQAAAAASUVORK5CYII=', 'base64') })
  return dialog
}
// Store policy (2026-12-03): whole bags per product; the form spreads them over the lots.
async function line(dialog, bags, reason) {
  await dialog.getByRole('spinbutton', { name: 'Số lượng trả Phân NPK', exact: true }).fill(String(bags))
  if (reason) await dialog.getByLabel('Lý do trả Phân NPK', { exact: true }).selectOption(reason)
}
try {
  const f = await fixture(), { page, state } = f
  await page.getByRole('button', { name: /RT-1/ }).waitFor()
  assert.equal(await page.getByText('RT-KHAC-DON').count(), 0)
  assert.ok(state.listRequests.every(r => r.orderId === orderId && r.size === 10))
  pass('list is scoped to this order')
  const dialog = await createForm(f)
  await dialog.getByText('Cửa hàng nhận trả trong 7 ngày kể từ ngày nhận hàng', { exact: false }).waitFor()
  await line(dialog, 2, 'QUALITY_ISSUE')
  await dialog.getByRole('button', { name: 'Bỏ ảnh', exact: true }).click()
  await dialog.getByRole('button', { name: 'Gửi yêu cầu trả hàng', exact: true }).click()
  await dialog.getByText('Vui lòng chụp hoặc chọn ảnh tình trạng hàng trả.', { exact: true }).waitFor()
  assert.equal(state.uploads, 0); assert.equal(state.posts.length, 0)
  await dialog.locator('input[type=file]').setInputFiles({ name: 'return.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a6XQAAAAASUVORK5CYII=', 'base64') })
  await dialog.getByRole('button', { name: 'Gửi yêu cầu trả hàng', exact: true }).click()
  await page.getByRole('dialog').getByText('Lấy hàng tại địa chỉ', { exact: true }).waitFor()
  assert.equal(state.posts.length, 1)
  assert.equal(state.uploads, 1)
  if (process.env.RETURN_EVIDENCE_RECORD) await writeFile(process.env.RETURN_EVIDENCE_RECORD, JSON.stringify(state.records[0]))
  pass('missing photo blocked; multipart upload completes before request; saved evidence URL returned')
  assert.deepEqual(state.posts[0].items.map(i => [i.returnedBaseQuantity, i.reasonCode, i.deliveryItemLotAllocationId]), [[30, 'QUALITY_ISSUE', id(31)], [20, 'QUALITY_ISSUE', id(32)]])
  assert.equal(state.posts[0].pickupAddressId, saved.id); assert.equal(state.posts[0].pickupAddress, undefined)
  pass('whole bags spread over the lots, the reason code, saved pickup address, the deadline shown')
  const detail = page.getByRole('dialog')
  await detail.getByText('Chờ cửa hàng phân công người đến lấy.', { exact: true }).waitFor()
  state.records[0].collection.assignedTo = { storeMemberId: id(77), fullName: 'Trần Văn Lấy', phoneNumber: '0909000111' }
  await detail.getByRole('button', { name: 'Làm mới tiến trình' }).click()
  await detail.getByRole('link', { name: '0909000111' }).waitFor()
  assert.equal(await detail.getByRole('link', { name: '0909000111' }).getAttribute('href'), 'tel:0909000111')
  pass('pickup assignee and callable phone refresh independently of original delivery')
  const failedTrip = { id: id(80), status: 'FAILED', assignedTo: { storeMemberId: id(76), fullName: 'Lê Văn Trước', phoneNumber: null }, scheduledAt: null, note: null, pickedUpAt: null, failedAt: '2026-12-01T09:00:00Z', failureReason: 'Khách vắng nhà', cancelledAt: null, cancelReason: null, createdAt: now }
  state.records[0].collection.pickups = [{ ...failedTrip, id: id(81), status: 'ASSIGNED', assignedTo: state.records[0].collection.assignedTo, scheduledAt: '2026-12-02T02:30:00Z', failedAt: null, failureReason: null }, failedTrip]
  await detail.getByRole('button', { name: 'Làm mới tiến trình' }).click()
  await detail.getByTestId('pickup-current').filter({ hasText: 'Hẹn đến lấy hàng lúc' }).waitFor()
  await detail.getByText(/Lê Văn Trước: không lấy được .*\(Khách vắng nhà\)/).waitFor()
  state.records[0].collection.pickups = [failedTrip]; state.records[0].collection.assignedTo = null
  await detail.getByRole('button', { name: 'Làm mới tiến trình' }).click()
  await detail.getByTestId('pickup-current').filter({ hasText: 'Lần lấy hàng chưa thành công: Khách vắng nhà. Cửa hàng sẽ hẹn lại với bạn.' }).waitFor()
  await detail.getByText('Chờ cửa hàng phân công người đến lấy.', { exact: true }).waitFor()
  pass('appointment, an earlier failed trip and the latest failure reason are shown')
  await detail.getByLabel('Lý do hủy', { exact: true }).fill('Đổi ý')
  await detail.getByRole('button', { name: 'Hủy yêu cầu trả hàng', exact: true }).click()
  await page.getByRole('button', { name: 'Hủy yêu cầu', exact: true }).click()
  await detail.getByText('Đã hủy', { exact: true }).waitFor()
  assert.equal(state.records[0].status, 'CANCELLED')
  pass('requested return can still be cancelled')
  assert.deepEqual(state.errors, []); await f.context.close()

  const manual = await fixture({ addresses: [], mobile: true }), form = await createForm(manual)
  await line(form, 1, 'OTHER')
  await form.getByRole('button', { name: 'Gửi yêu cầu trả hàng', exact: true }).click()
  await form.getByText('Vui lòng mô tả lý do khác.', { exact: true }).waitFor()
  assert.equal(manual.state.posts.length, 0)
  await form.getByLabel('Mô tả thêm (bắt buộc nếu chọn lý do khác)').fill('Bao bị rách')
  await form.getByLabel('Số nhà, đường, ấp *', { exact: true }).fill('Ấp mới')
  await form.getByRole('button', { name: 'Gửi yêu cầu trả hàng', exact: true }).click()
  await manual.page.getByRole('dialog').getByText('Ấp mới, Xã A, Thới Lai, Cần Thơ', { exact: true }).waitFor()
  assert.equal(manual.state.posts[0].pickupAddress.addressLine, 'Ấp mới')
  assert.equal(manual.state.posts[0].pickupAddress.latitude, null)
  assert.equal(manual.state.posts[0].pickupAddressId, undefined)
  assert.equal(await manual.page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
  pass('manual pickup, other reason validation, edited coordinates cleared, mobile width')
  assert.deepEqual(manual.state.errors, []); await manual.context.close()

  const dropoff = await fixture(), dropform = await createForm(dropoff)
  await line(dropform, 1, 'WRONG_PRODUCT')
  assert.equal(await dropform.getByRole('option', { name: 'Tự mang đến cửa hàng', exact: true }).count(), 0)
  await dropform.getByRole('button', { name: 'Gửi yêu cầu trả hàng', exact: true }).click()
  await dropoff.page.getByRole('dialog').getByRole('heading', { name: 'Lấy hàng tại địa chỉ', exact: true }).waitFor()
  assert.equal(dropoff.state.posts[0].collectionMethod, 'STAFF_PICKUP')
  assert.equal(dropoff.state.posts[0].pickupAddressId, saved.id)
  pass('customer requests always use staff pickup with an address; counter returns are recorded by staff')
  await dropoff.context.close()

  const legacy = await fixture({ ignoreFilter: true })
  await legacy.page.getByText(/Backend cần cập nhật bộ lọc orderId/).waitFor()
  assert.equal(await legacy.page.getByText('RT-KHAC-DON').count(), 0)
  assert.equal(await legacy.page.getByText('Chưa có yêu cầu trả hàng cho đơn này.').count(), 0)
  pass('old backend cannot leak other orders or show false empty-state')
  await legacy.context.close()

  const closedReason = 'Đã quá 7 ngày kể từ ngày nhận hàng nên đơn này không còn đổi hoặc trả được (chính sách đổi trả của cửa hàng).'
  const closed = await fixture({ source: { ...source, returnBlockedReason: closedReason, items: source.items.map(i => ({ ...i, returnableBaseQuantity: 0, returnDeadline: '2026-11-01', sources: i.sources.map(x => ({ ...x, returnableBaseQuantity: 0 })) })) } })
  await closed.page.getByText(closedReason, { exact: true }).waitFor()
  assert.equal(await closed.page.getByRole('button', { name: 'Yêu cầu trả hàng', exact: true }).isDisabled(), true)
  pass('past 7 days: the store reason is shown and no request can start')
  await closed.context.close()

  const lockReason = 'Đơn này đã đổi hàng (TH-9). Hàng mới nằm ở đơn thay thế DH-09; muốn trả hoặc đổi tiếp, vui lòng làm trên đơn đó.'
  const exchanged = await fixture({ source: { ...source, returnBlockedReason: lockReason, replacementOrderId: otherOrder, replacementOrderNumber: 'DH-09', items: source.items.map(i => ({ ...i, returnableBaseQuantity: 0, sources: i.sources.map(x => ({ ...x, returnableBaseQuantity: 0 })) })) } })
  await exchanged.page.getByText(lockReason, { exact: false }).waitFor()
  assert.equal(await exchanged.page.getByRole('button', { name: 'Yêu cầu trả hàng', exact: true }).isDisabled(), true)
  assert.equal(await exchanged.page.getByRole('link', { name: 'Mở đơn thay thế DH-09' }).getAttribute('href'), `/orders/${otherOrder}`)
  pass('an exchanged order locks returns and links to the replacement order')
  await exchanged.context.close()

  const fraction = await fixture({ source: { ...source, items: source.items.map(i => ({ ...i, returnableBaseQuantity: 60, sources: [{ ...i.sources[0], returnableBaseQuantity: 30 }, { ...i.sources[1], returnableBaseQuantity: 30 }] })) } })
  const fractionForm = await createForm(fraction)
  await fractionForm.getByText('Số Bao 25 kg muốn trả (tối đa 2)', { exact: true }).waitFor()
  pass('a part of a bag is never offered')
  await fraction.context.close()

  const sourceFail = await fixture({ sourceFailure: true })
  await sourceFail.page.getByRole('button', { name: /RT-1/ }).click()
  await sourceFail.page.getByRole('dialog').getByText('Lý do: Chất lượng', { exact: true }).waitFor()
  pass('existing return detail remains available when returnable endpoint fails')
  await sourceFail.context.close()

  const pagination = await fixture({ records: Array.from({ length: 11 }, (_, n) => record(n+1)) })
  await pagination.page.getByRole('button', { name: 'Trang sau', exact: true }).click()
  await pagination.page.getByRole('button', { name: /RT-11/ }).waitFor()
  assert.ok(pagination.state.listRequests.some(r => r.page === 2 && r.orderId === orderId))
  pass('pagination preserves orderId')
  await pagination.context.close()

  console.log(`Passed ${checks} returns browser checks.`)
} finally { await browser.close() }
