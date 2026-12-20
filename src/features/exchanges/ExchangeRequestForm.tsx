import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { exchangesApi, type Exchange, type Exchangeable, type ExchangeMethod, type ExchangeRefundBank, type ExchangeRefundMethod, type ExchangeRequest } from '../../api/exchangesApi'
import { api } from '../../api/client'
import { returnsApi, type PickupAddress } from '../../api/returnsApi'
import type { DeliveryAddressResponse } from '../../api/types'
import PickupAddressPicker from '../returns/PickupAddressPicker'
import { pickupAddressFrom, pickupAddressProblem, usePickupAddresses } from '../returns/pickupAddress'
import { RETURN_WINDOW_DAYS, allocateUnits, dayText, maxUnits, onlyFraction, policyError } from '../returns/returnUnits'

type Product = { id: string; name: string }
type Packaging = { id: string; packagingName: string | null; unitName: string | null; conversionToBase: number; price: number | null }
type Replacement = { storeProductId: string; productPackagingId: string; quantity: number; name: string }
const input = 'border border-slate-300 rounded-lg px-3 py-2 w-full bg-white text-slate-900'
/** FNV-1a of the request: tells a changed request from a retried one without keeping bank details in sessionStorage. */
const fingerprint = (text: string) => { let h = 0x811c9dc5; for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) } return (h >>> 0).toString(16) + ':' + text.length }
export default function ExchangeRequestForm({ creditOrder = false, orderId, onCreated, deliveryAddress = null, orderItems = [] }: { creditOrder?: boolean; orderId: string; onCreated: (exchange: Exchange) => void; deliveryAddress?: DeliveryAddressResponse | null; orderItems?: { id: string; storeProductId?: string | null; packagingName?: string | null }[] }) {
 const packOf = (itemId: string) => orderItems.find(i => i.id === itemId)?.packagingName || 'đơn vị bán'
 const [source, setSource] = useState<Exchangeable | null>(null)
 const [quantities, setQuantities] = useState<Record<string, number>>({})
 const [reason, setReason] = useState('')
 const [photo, setPhoto] = useState<File | null>(null)
 const [preview, setPreview] = useState('')
 const evidence = useRef<{ file: File; url: string } | null>(null)
 useEffect(() => () => { if (preview) URL.revokeObjectURL(preview) }, [preview])
 const [search, setSearch] = useState('')
 const [products, setProducts] = useState<Product[]>([])
 const [product, setProduct] = useState<Product | null>(null)
 const [packagings, setPackagings] = useState<Packaging[]>([])
 const [packaging, setPackaging] = useState('')
 const [quantity, setQuantity] = useState(1)
 const [replacements, setReplacements] = useState<Replacement[]>([])
 const exclusionsFor = useCallback((selectedQuantities: Record<string, number>) => new Set((source?.items ?? []).flatMap(i => {
  const id = i.storeProductId ?? orderItems.find(original => original.id === i.orderItemId)?.storeProductId
  return (selectedQuantities[i.orderItemId] ?? 0) > 0 && id ? [id.toLowerCase()] : []
 })), [source, orderItems])
 const excludedProducts = useMemo(() => exclusionsFor(quantities), [exclusionsFor, quantities])
 // An in-flight packaging request must check the latest return selection before restoring its product.
 const excludedProductsRef = useRef(excludedProducts)
 useEffect(() => { excludedProductsRef.current = excludedProducts }, [excludedProducts])
 const changeReturnedQuantity = (orderItemId: string, units: number) => {
  const next = { ...quantities, [orderItemId]: units }
  const excluded = exclusionsFor(next)
  excludedProductsRef.current = excluded
  setQuantities(next)
  setReplacements(lines => lines.filter(i => !excluded.has(i.storeProductId.toLowerCase())))
  if (product && excluded.has(product.id.toLowerCase())) {
   setProduct(null); setPackagings([]); setPackaging('')
  }
 }
 const [replacementError, setReplacementError] = useState('')
 const [adding, setAdding] = useState(false)
 const [error, setError] = useState('')
 const [revision, setRevision] = useState(0)
 const [busy, setBusy] = useState(false)
 const [searchBusy, setSearchBusy] = useState(false)
 // Exchange at home (EXCHANGES.md): the store collects the goods at this address and delivers the new ones there.
 const [method, setMethod] = useState<ExchangeMethod>('IN_STORE')
 const atHome = method === 'AT_HOME'
 const { addresses, addressId, setAddressId, error: addressError, loading: addressesLoading } = usePickupAddresses(atHome)
 const [address, setAddress] = useState<PickupAddress>(() => pickupAddressFrom(deliveryAddress))
 const [refundMethod, setRefundMethod] = useState<ExchangeRefundMethod>('CASH_ON_DELIVERY')
 const [bank, setBank] = useState<ExchangeRefundBank>({ bankName: '', accountNumber: '', accountHolder: '' })
 useEffect(() => {
  let active = true
  exchangesApi.exchangeable(orderId).then(r => { if (active) setSource(r) }).catch(e => { if (active) setError(e.message) })
  return () => { active = false }
 }, [orderId, revision])
 const searchProducts = async () => {
  setSearchBusy(true); setError('')
  try { const r = await api<{ items: Product[] }>(`/api/catalog/products?search=${encodeURIComponent(search)}&pageSize=20`); setProducts(r.items) }
  catch(e) { setError(e instanceof Error ? e.message : 'Không tải được sản phẩm') }
  finally { setSearchBusy(false) }
 }
 const choose = async (id: string) => {
  if (excludedProductsRef.current.has(id.toLowerCase())) return
  setProduct(null); setPackagings([]); setPackaging(''); setSearchBusy(true)
  try {
   const p = await api<Product & { packagings: Packaging[] }>(`/api/catalog/products/${id}`)
   if (excludedProductsRef.current.has(id.toLowerCase()) || excludedProductsRef.current.has(p.id.toLowerCase())) return
   setProduct(p); setPackagings(p.packagings); setPackaging(p.packagings[0]?.id ?? '')
  }
  catch(e) { setError(e instanceof Error ? e.message : 'Không tải được quy cách') }
  finally { setSearchBusy(false) }
 }
 const addReplacement = async () => {
  if (!product || adding || busy || excludedProductsRef.current.has(product.id.toLowerCase())) return
  if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 100000000) {
   setReplacementError('Số lượng phải là số nguyên từ 1 đến 100.000.000.'); return
  }
  const selected = packagings.find(item => item.id === packaging)
  if (!selected) return
  const existing = replacements.find(item => item.storeProductId === product.id && item.productPackagingId === packaging)
  const candidate = existing ? replacements.map(item => item === existing ? { ...item, quantity: item.quantity + quantity } : item) : [...replacements, { storeProductId: product.id, productPackagingId: packaging, quantity, name: product.name + ' — ' + (selected.packagingName ?? selected.unitName) }]
  if (candidate.some(item => item.quantity > 100000000)) { setReplacementError('Tổng số lượng của một quy cách không được vượt 100.000.000.'); return }

  setAdding(true); setReplacementError('')
  try {
   await exchangesApi.checkReplacements(orderId, candidate.map(({ storeProductId, productPackagingId, quantity }) => ({ storeProductId, productPackagingId, quantity })))
   if (candidate.some(item => excludedProductsRef.current.has(item.storeProductId.toLowerCase()))) return
   setReplacements(candidate)
  } catch { setReplacementError('Không thể thêm: kho không đủ hàng thay thế hoặc sản phẩm không còn bán. Vui lòng giảm số lượng hoặc chọn lại sản phẩm.') }
  finally { setAdding(false) }
 }
 const submit = async () => {
  if (!source || busy || adding || source.exchangeBlockedReason) return
  if (replacements.some(i => excludedProductsRef.current.has(i.storeProductId.toLowerCase()))) {
   setError('Hàng thay thế không được trùng với sản phẩm đang chọn đổi.'); return
  }
  // Store policy: whole selling units per item, spread over the item's lots in order.
  const items: ExchangeRequest['items'] = []
  for (const i of source.items) {
   const units = quantities[i.orderItemId] ?? 0
   if (!units) continue
   const lines = units <= maxUnits(i) ? allocateUnits(i, units) : null
   if (!lines) { setError(`Số lượng đổi ${i.productName} vượt quá số còn được đổi (tối đa ${maxUnits(i)} ${packOf(i.orderItemId)}).`); return }
   for (const { source: s, base } of lines) items.push({ orderItemId: i.orderItemId, returnedBaseQuantity: base, reasonCode: 'OTHER', deliveryItemLotAllocationId: s.deliveryItemLotAllocationId, originalStockMovementItemId: s.originalStockMovementItemId })
  }
  if (!items.length || !replacements.length || !reason.trim()) { setError('Chọn hàng thu hồi, hàng thay thế và nhập lý do đổi.'); return }
  if (atHome) {
   const problem = pickupAddressProblem(addressId, address)
   if (problem) { setError(problem); return }
   if (refundMethod === 'BANK_TRANSFER') {
    if (!bank.bankName.trim() || !bank.accountHolder.trim()) { setError('Nhập tên ngân hàng và tên chủ tài khoản để nhận tiền hoàn.'); return }
    if (!/^\d{6,30}$/.test(bank.accountNumber.trim())) { setError('Số tài khoản gồm 6 đến 30 chữ số.'); return }
   }
  }
  if (!photo) { setError('Vui lòng chụp hoặc chọn ảnh tình trạng hàng để cửa hàng xem trước khi duyệt đổi.'); return }
  setBusy(true); setError('')
  const home: Pick<ExchangeRequest, 'method' | 'pickupAddressId' | 'pickupAddress' | 'refundMethod' | 'refundBank'> = atHome ? {
   method: 'AT_HOME', ...(addressId ? { pickupAddressId: addressId } : { pickupAddress: address }), refundMethod,
   ...(refundMethod === 'BANK_TRANSFER' ? { refundBank: { bankName: bank.bankName.trim(), accountNumber: bank.accountNumber.trim(), accountHolder: bank.accountHolder.trim() } } : {}),
  } : {}
  const storageKey = 'exchange-request:' + orderId
  try {
   if (evidence.current?.file !== photo) evidence.current = { file: photo, url: (await returnsApi.uploadEvidence(photo)).url }
   const data = { evidenceImageUrl: evidence.current.url, orderId, reason: reason.trim(), items, replacements: replacements.map(({ storeProductId, productPackagingId, quantity: q }) => ({ storeProductId, productPackagingId, quantity: q })), ...home }
   const json = fingerprint(JSON.stringify(data))
   let attempt: { json: string; key: string } | null = null
   try { attempt = JSON.parse(sessionStorage.getItem(storageKey) ?? 'null') } catch { /* a new attempt */ }
   if (attempt?.json !== json) attempt = { json, key: crypto.randomUUID() }
   sessionStorage.setItem(storageKey, JSON.stringify(attempt))
   const result = await exchangesApi.create({ ...data, requestKey: attempt!.key })
   sessionStorage.removeItem(storageKey); onCreated(result)
  } catch(e) { setError(policyError(e, 'Không tạo được yêu cầu đổi hàng', 'đổi')) }
  finally { setBusy(false) }
 }
 return <div className="space-y-5 text-slate-900">
  {error && <p role="alert" className="bg-rose-50 text-rose-800 rounded-lg p-3">{error}</p>}
  {!source ? error ? <button type="button" className="border rounded-lg px-4 py-2" onClick={() => { setError(''); setRevision(revision + 1) }}>Tải lại điều kiện đổi hàng</button> : <p>Đang tải điều kiện đổi hàng...</p> : source.exchangeBlockedReason ? <p role="status" className="rounded-xl bg-amber-50 p-4 text-amber-900">{source.exchangeBlockedReason}</p> : <>
   <h2 className="font-semibold text-lg">Hàng thu hồi từ {source.orderNumber}</h2>
   <p className="text-sm text-slate-600">Cửa hàng nhận đổi trong {RETURN_WINDOW_DAYS} ngày kể từ ngày nhận hàng, nguyên quy cách bán (nguyên bao, chai…). Các yêu cầu trả/đổi đang xử lý đã được trừ khỏi số còn lại.</p>
   {source.items.map(i => { const pack = packOf(i.orderItemId), max = maxUnits(i), deadline = dayText(i.returnDeadline)
    return <fieldset key={i.orderItemId} disabled={busy || adding} className="border rounded-xl p-4 space-y-3">
    <legend className="font-semibold px-2">{i.productName}</legend>
    <p className="text-sm">Đã mua: {Math.round(i.fulfilledBaseQuantity / i.conversionToBase * 100) / 100} {pack} · Còn được đổi: {max} {pack}</p>
    {deadline && <p className="text-xs text-slate-600">{max > 0 ? `Đổi đến hết ngày ${deadline}` : `Hạn đổi đã hết ngày ${deadline}`}</p>}
    {onlyFraction(i) ? <p className="text-sm text-amber-800">Chỉ còn phần lẻ, không đủ một {pack}. Cửa hàng chỉ nhận đổi nguyên quy cách bán.</p>
     : max === 0 ? <p>Không còn số lượng đủ điều kiện đổi.</p>
     : <label className="block space-y-1 text-sm"><span>Số {pack} muốn đổi (tối đa {max})</span><input aria-label={`Số lượng đổi ${i.productName}`} className={input} type="number" min="0" max={max} step="1" value={quantities[i.orderItemId] ?? 0} onChange={e => changeReturnedQuantity(i.orderItemId, Math.max(0, Math.floor(Number(e.target.value))))} /></label>}
   </fieldset> })}
   <h2 className="font-semibold text-lg">Sản phẩm thay thế</h2>
   <div className="flex gap-2"><input className={input} aria-label="Tên sản phẩm thay thế" placeholder="Tìm tên sản phẩm" value={search} onChange={e => setSearch(e.target.value)} disabled={busy || adding} /><button type="button" className="border rounded-lg px-4 shrink-0" disabled={searchBusy || busy || adding} onClick={searchProducts}>Tìm kiếm</button></div>
   <label className="block">Sản phẩm<select aria-label="Sản phẩm thay thế" className={input} value={product?.id ?? ''} disabled={searchBusy || busy || adding} onChange={e => { if (e.target.value) void choose(e.target.value) }}><option value="">Chọn sản phẩm</option>{products.filter(p => !excludedProducts.has(p.id.toLowerCase())).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
   {product && <div className="flex flex-wrap gap-3 items-end"><label className="flex-1">Quy cách<select aria-label="Quy cách thay thế" className={input} value={packaging} onChange={e => setPackaging(e.target.value)} disabled={busy || adding}>{packagings.map(p => <option key={p.id} value={p.id}>{p.packagingName ?? p.unitName} ({p.conversionToBase} đơn vị cơ sở)</option>)}</select></label><label>Số lượng<input className={input} type="number" min="1" step="1" value={quantity} disabled={busy || adding} onChange={e => setQuantity(Number(e.target.value))} /></label><button type="button" className="border px-4 py-2 rounded-lg" disabled={busy || adding || !packaging} onClick={() => void addReplacement()}>{adding ? 'Đang kiểm tra...' : 'Thêm'}</button></div>}
   {replacementError && <p role="alert" className="text-sm text-rose-700">{replacementError}</p>}
   {replacements.map((i, index) => <div key={`${i.storeProductId}:${i.productPackagingId}`} className="flex justify-between gap-3 border-b py-2"><span>{i.name} × {i.quantity}</span><button type="button" disabled={busy || adding} onClick={() => setReplacements(replacements.filter((_, n) => n !== index))} className="text-rose-700">Bỏ dòng</button></div>)}
   <label className="block">Lý do đổi hàng<textarea className={input} maxLength={1000} rows={3} value={reason} disabled={busy || adding} onChange={e => setReason(e.target.value)} /></label>
   <label className="block space-y-2 text-sm font-medium"><span>Ảnh tình trạng hàng đổi (bắt buộc)</span>
    <p className="text-sm font-normal text-slate-600">Chụp rõ sản phẩm, bao bì và tình trạng hàng để cửa hàng xem trước khi duyệt. JPEG, PNG hoặc WebP, tối đa 5 MB.</p>
    <input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy || adding} className={input} onChange={event => {
     const file = event.target.files?.[0]; event.target.value = ''
     if (!file) return
     if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) { setError('Ảnh phải là JPEG, PNG hoặc WebP, tối đa 5 MB.'); return }
     setPhoto(file); setPreview(URL.createObjectURL(file)); evidence.current = null; setError('')
    }} />
   </label>
   {preview && <div className="flex items-start gap-3"><img src={preview} alt="Ảnh tình trạng hàng đổi đã chọn" className="h-40 w-40 rounded-xl border object-cover" /><button type="button" disabled={busy || adding} className="text-sm underline" onClick={() => { setPhoto(null); setPreview(''); evidence.current = null }}>Bỏ ảnh</button></div>}
   <fieldset disabled={busy || adding} className="space-y-3 rounded-xl border p-4"><legend className="px-2 font-semibold">Cách đổi hàng</legend>
    <label className="block space-y-1 text-sm"><span>Hình thức đổi hàng</span><select className={input} value={method} onChange={e => { setMethod(e.target.value as ExchangeMethod); setError('') }}><option value="IN_STORE">Tự mang hàng đến cửa hàng đổi</option><option value="AT_HOME">Đổi tại nhà: nhân viên đến lấy và giao hàng mới</option></select></label>
    {atHome && <>
     <PickupAddressPicker addresses={addresses} addressId={addressId} onAddressId={setAddressId} address={address} setAddress={setAddress} loading={addressesLoading} error={addressError}
      title="Địa chỉ lấy hàng đổi và giao hàng mới" nameLabel="Người giao và nhận hàng" hint="Sau khi duyệt, cửa hàng phân công nhân viên đến lấy hàng cần đổi; hàng mới được giao tới địa chỉ này." />
     <fieldset className="space-y-2"><legend className="font-medium">Nếu cửa hàng phải hoàn tiền chênh lệch</legend>
      <label className="flex items-start gap-2 text-sm"><input type="radio" name="exchange-refund" className="mt-1" checked={refundMethod === 'CASH_ON_DELIVERY'} onChange={() => { setRefundMethod('CASH_ON_DELIVERY'); setError('') }} /><span>{creditOrder ? 'Trừ vào gốc còn nợ của đơn. Nếu số gốc không đủ, chọn chuyển khoản để nhận phần dư.' : 'Tiền mặt: nhân viên giao hàng mang tiền đến khi giao hàng mới, Bác ký nhận'}</span></label>
      <label className="flex items-start gap-2 text-sm"><input type="radio" name="exchange-refund" className="mt-1" checked={refundMethod === 'BANK_TRANSFER'} onChange={() => { setRefundMethod('BANK_TRANSFER'); setError('') }} /><span>Chuyển khoản: cửa hàng chuyển vào tài khoản của Bác và gửi ảnh chuyển khoản</span></label>
      {refundMethod === 'BANK_TRANSFER' && <div className="grid gap-3 sm:grid-cols-3">{([
       ['bankName', 'Ngân hàng', 100], ['accountNumber', 'Số tài khoản', 30], ['accountHolder', 'Chủ tài khoản', 150],
      ] as const).map(([key, label, maxLength]) => <label key={key} className="block space-y-1 text-sm"><span>{label} *</span><input className={input} maxLength={maxLength} inputMode={key === 'accountNumber' ? 'numeric' : undefined} autoComplete="off" value={bank[key]} onChange={e => { setBank(prev => ({ ...prev, [key]: e.target.value })); setError('') }} /></label>)}</div>}
      <p className="text-xs text-slate-600">{creditOrder ? 'Nếu hàng mới đắt hơn, phần chênh lệch sẽ cộng vào công nợ khi đổi thành công.' : 'Nếu hàng mới đắt hơn, Bác thanh toán chênh lệch qua payOS sau khi cửa hàng duyệt và trước khi giao.'} Thông tin ngân hàng chỉ dùng để hoàn tiền cho lần đổi này.</p>
     </fieldset>
    </>}
   </fieldset>
   <p className="text-sm text-slate-600">Giá hàng thay thế được cửa hàng xác định khi gửi yêu cầu. {atHome ? 'Cửa hàng kiểm tra hàng cũ qua video và đổi hàng trong một chuyến.' : 'Cửa hàng chốt chênh lệch sau khi kiểm tra hàng.'}</p>
   <button type="button" className="bg-emerald-800 text-white rounded-lg px-5 py-3 disabled:opacity-50" disabled={busy || adding || !reason.trim() || !replacements.length || (atHome && addressesLoading)} onClick={submit}>{busy ? 'Đang gửi...' : 'Gửi yêu cầu đổi hàng'}</button>
  </>}
 </div>
}
