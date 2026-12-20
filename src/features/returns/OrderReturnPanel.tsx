import { formatCurrency as money } from '../../data/format'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { returnsApi, returnStatus, returnReasons, type ReturnReason, type ReturnSummary, type SalesReturn, type PickupAddress, type CreateReturn } from '../../api/returnsApi'
import { catalogApi } from '../../api/catalogApi'
import type { DeliveryAddressResponse, OrderItemResponse } from '../../api/types'
import type { Exchangeable } from '../../api/exchangesApi'
import { usePermissions } from '../../context/PermissionContext'
import Modal from '../../components/ui/Modal'
import { describeApiError } from '../../api/client'
import ConfirmDialog from '../../components/ui/ConfirmDialog'
import PickupProgress from './PickupProgress'
import PickupAddressPicker from './PickupAddressPicker'
import { pickupAddressFrom, pickupAddressProblem, usePickupAddresses } from './pickupAddress'
import { RETURN_WINDOW_DAYS, allocateUnits, dayText, maxUnits, onlyFraction, policyError } from './returnUnits'

const field = 'w-full rounded-xl border border-brand-dark/20 px-3 py-2'
const addressText = (a: DeliveryAddressResponse) => [a.addressLine, a.ward, a.district, a.province].filter(Boolean).join(', ')
const message = (e: unknown, fallback: string) => e instanceof Error ? e.message : fallback

export default function OrderReturnPanel({ orderId, orderItems, deliveryAddress, completed, onChanged, refreshKey = 0 }: { orderId: string; orderItems: OrderItemResponse[]; deliveryAddress: DeliveryAddressResponse | null; completed: boolean; onChanged: () => void; refreshKey?: number }) {
  const { hasPermission: has } = usePermissions()
  const [source, setSource] = useState<Exchangeable | null>(null)
  const [list, setList] = useState<ReturnSummary[]>([])
  const [page, setPage] = useState(1), [pages, setPages] = useState(1), [revision, setRevision] = useState(0)
  const [creating, setCreating] = useState(false), [busy, setBusy] = useState(false), [loading, setLoading] = useState(true)
  const pendingProof = useRef<{ file: File; url: string } | null>(null)
  const attempt = useRef<{ payload: string; key: string } | null>(null)
  const submitting = useRef(false)
  const [photo, setPhoto] = useState<File | null>(null)
  const [preview, setPreview] = useState('')
  useEffect(() => {
    if (!photo) { setPreview(''); return }
    const url = URL.createObjectURL(photo)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [photo])
  const [selected, setSelected] = useState<SalesReturn | null>(null)
  const [quantities, setQuantities] = useState<Record<string, number>>({})
  const [reasons, setReasons] = useState<Record<string, ReturnReason | ''>>({})
  const [reason, setReason] = useState(''), [cancelReason, setCancelReason] = useState(''), [confirmCancel, setConfirmCancel] = useState(false), [error, setError] = useState('')
  const [units, setUnits] = useState<Record<string, string>>({})
  const method = 'STAFF_PICKUP' as const
  const { addresses, addressId, setAddressId, error: addressError, loading: addressesLoading } = usePickupAddresses(creating)
  const [address, setAddress] = useState<PickupAddress>(() => pickupAddressFrom(deliveryAddress))
  const canRead = has('MY_RETURNS.READ'), canCreate = has('MY_RETURNS.CREATE')
  const selectedId = selected?.id
  useEffect(() => {
    if (!canRead && !canCreate) { setLoading(false); return }
    let active = true
    setLoading(true); setError(''); setList([]); setSource(null)
    Promise.allSettled([canRead ? returnsApi.list(orderId, page) : Promise.resolve({ items: [], totalPages: 1 }), completed ? returnsApi.returnable(orderId) : Promise.resolve(null)])
      .then(([rows, available]) => {
        if (!active) return
        const errors: string[] = []
        if (rows.status === 'fulfilled') {
          setList(rows.value.items); setPages(Math.max(1, rows.value.totalPages))
          if (page > Math.max(1, rows.value.totalPages)) setPage(Math.max(1, rows.value.totalPages))
        } else { setPages(1); errors.push(message(rows.reason, 'Không tải được danh sách trả hàng.')) }
        if (available.status === 'fulfilled') setSource(available.value)
        else errors.push(message(available.reason, 'Không tải được số lượng có thể trả.'))
        setError(errors.join(' ')); setLoading(false)
      })
    return () => { active = false }
  }, [orderId, page, revision, refreshKey, completed, canRead, canCreate])
  useEffect(() => {
    if (!creating && !selectedId) return
    let active = true
    const products = [...new Set(orderItems.map(i => i.storeProductId))]
    void Promise.allSettled(products.map(async id => {
      const product = await catalogApi.getProduct(id)
      const base = product.packagings.find(p => p.isBaseUnit && p.conversionToBase === 1)
      return [id, base?.symbol || base?.unitName || 'đơn vị nhỏ nhất'] as const
    })).then(results => {
      if (active) setUnits(Object.fromEntries(results.flatMap(r => r.status === 'fulfilled' ? [r.value] : [])))
    })
    return () => { active = false }
  }, [creating, selectedId, orderItems])
  const unit = (itemId: string) => units[orderItems.find(i => i.id === itemId)?.storeProductId ?? ''] ?? 'đơn vị nhỏ nhất'
  const refresh = () => { setRevision(v => v + 1); onChanged() }
  const open = async (id: string) => {
    setBusy(true); setError('')
    try {
      const result = await returnsApi.get(id)
      if (result.orderId !== orderId) throw new Error('Yêu cầu trả hàng không thuộc đơn này.')
      setSelected(result); setCancelReason('')
    } catch (e) { setError(message(e, 'Không tải được yêu cầu.')) } finally { setBusy(false) }
  }
  const submit = async () => {
    if (busy || submitting.current || !source) return
    if (source.returnBlockedReason) { setError(source.returnBlockedReason); return }
    // Store policy: whole selling units per item, spread over the item's lots in order (a bag may come from two lots).
    const items: CreateReturn['items'] = []
    for (const item of source.items) {
      const units = quantities[item.orderItemId] ?? 0
      if (!units) continue
      if (!Number.isSafeInteger(units) || units < 0 || units > maxUnits(item)) { setError(`Số lượng trả ${item.productName} phải là số nguyên, tối đa ${maxUnits(item)} ${packOf(item.orderItemId)}.`); return }
      const code = reasons[item.orderItemId]
      if (!code || !(code in returnReasons)) { setError(`Chọn lý do trả ${item.productName}.`); return }
      if (code === 'OTHER' && !reason.trim()) { setError('Vui lòng mô tả lý do khác.'); return }
      const lines = allocateUnits(item, units)
      if (!lines) { setError(`Số lượng trả ${item.productName} vượt quá số còn được trả.`); return }
      for (const { source: s, base } of lines) items.push({ orderItemId: item.orderItemId, returnedBaseQuantity: base, reasonCode: code, originalStockMovementItemId: s.originalStockMovementItemId, deliveryItemLotAllocationId: s.deliveryItemLotAllocationId })
    }
    if (!items.length) { setError('Chọn ít nhất một sản phẩm cần trả.'); return }
    if (!photo) { setError('Vui lòng chụp hoặc chọn ảnh tình trạng hàng trả.'); return }
    const addressProblem = method === 'STAFF_PICKUP' ? pickupAddressProblem(addressId, address) : null
    if (addressProblem) { setError(addressProblem); return }
    setBusy(true); setError('')
    try {
      submitting.current = true
      const evidence = pendingProof.current?.file === photo ? pendingProof.current : await returnsApi.uploadEvidence(photo)
      pendingProof.current = { file: photo, url: evidence.url }
      const body: CreateReturn = { orderId, evidenceImageUrl: evidence.url, reasonSummary: reason.trim() || [...new Set(items.map(i => returnReasons[i.reasonCode as ReturnReason]))].join('; '), items, collectionMethod: method,
        ...(method === 'STAFF_PICKUP' ? addressId ? { pickupAddressId: addressId } : { pickupAddress: address } : {}) }
      const payload = JSON.stringify(body)
      if (attempt.current?.payload !== payload) attempt.current = { payload, key: crypto.randomUUID() }
      const result = await returnsApi.create({ ...body, operationKey: attempt.current.key })
      attempt.current = null
      pendingProof.current = null
      setCreating(false); setSelected(result); setPhoto(null); setReason(''); setReasons({}); setQuantities({}); setPage(1); refresh()
    } catch (e) { setError(policyError(e, 'Không gửi được yêu cầu trả hàng.', 'trả')) } finally { submitting.current = false; setBusy(false) }
  }
  if (!canRead && !canCreate) return null
  const packOf = (itemId: string) => orderItems.find(i => i.id === itemId)?.packagingName || 'đơn vị bán'
  const available = !source?.returnBlockedReason && source?.items.some(i => maxUnits(i) > 0)
  return <section className="mt-8 space-y-4 rounded-2xl border border-brand-dark/15 bg-white p-5 md:p-7">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-semibold">Trả hàng</h2><p className="mt-1 text-sm text-text-secondary">Gửi yêu cầu, theo dõi lấy hàng, kiểm tra và hoàn tiền.</p></div>{completed && canCreate && !source?.returnBlockedReason && <button type="button" disabled={busy || loading || !available} onClick={() => { setCreating(true); setSelected(null); setError('') }} className="focus-ring rounded-full border border-brand-dark/30 px-4 py-2 disabled:opacity-50 transition-colors enabled:hover:border-brand-green enabled:hover:bg-brand-green enabled:hover:text-white">Yêu cầu trả hàng</button>}</div>
    {completed && source && !available && <p role="status" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{source.returnBlockedReason || 'Đơn hàng không còn số lượng đủ điều kiện trả.'}{source.replacementOrderId && <> <Link className="underline" to={`/orders/${source.replacementOrderId}`}>Mở đơn thay thế {source.replacementOrderNumber}</Link></>}</p>}
    {error && !creating && !selected && <p role="alert" className="text-sm text-red-800">{error} <button type="button" className="underline" onClick={refresh}>Tải lại</button></p>}
    {loading && <p role="status" className="text-sm text-text-secondary">Đang tải trả hàng…</p>}
    {list.map(item => <button key={item.id} type="button" disabled={busy} onClick={() => void open(item.id)} className="flex w-full flex-wrap justify-between gap-2 rounded-xl border p-4 text-left hover:bg-emerald-50"><span className="font-medium">{item.returnNumber}</span><span>{returnStatus[item.status] ?? item.status}</span></button>)}
    {canRead && !loading && !error && !list.length && <p className="text-sm text-text-secondary">Chưa có yêu cầu trả hàng cho đơn này.</p>}
    {pages > 1 && <nav aria-label="Phân trang trả hàng" className="flex gap-4"><button disabled={page <= 1 || busy || loading} onClick={() => setPage(page - 1)}>Trang trước</button><span>{page}/{pages}</span><button disabled={page >= pages || busy || loading} onClick={() => setPage(page + 1)}>Trang sau</button></nav>}
    {creating && source && available && !source.returnBlockedReason && <Modal title={`Trả hàng · ${source.orderNumber}`} icon="assignment_return" busy={busy} onClose={() => setCreating(false)} footer={<><button disabled={busy} onClick={() => setCreating(false)}>Đóng</button><button form="farmer-return-form" type="submit" disabled={busy || addressesLoading} className="rounded-full bg-brand-dark px-5 py-2 text-white disabled:opacity-50">{busy ? 'Đang gửi…' : 'Gửi yêu cầu trả hàng'}</button></>}>
      <form id="farmer-return-form" className="space-y-5" onSubmit={e => { e.preventDefault(); void submit() }}>
        <p className="text-sm text-text-secondary">Cửa hàng nhận trả trong {RETURN_WINDOW_DAYS} ngày kể từ ngày nhận hàng, nguyên quy cách bán (nguyên bao, chai…). Hàng đã trả hoặc đang đổi/trả đã được trừ.</p>
        {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
        {source.items.map(item => {
          const pack = packOf(item.orderItemId), max = maxUnits(item), units = quantities[item.orderItemId] ?? 0, deadline = dayText(item.returnDeadline)
          if (item.returnableBaseQuantity <= 0 && !deadline) return null
          return <fieldset key={item.orderItemId} disabled={busy} className="space-y-3 rounded-xl border p-4"><legend className="px-2 font-semibold">{item.productName}</legend>
            <p className="text-sm">Đã nhận: {Math.round(item.fulfilledBaseQuantity / item.conversionToBase * 100) / 100} {pack} · Còn trả được: {max} {pack}</p>
            {deadline && <p className="text-xs text-text-secondary">{max > 0 ? `Trả đến hết ngày ${deadline}` : `Hạn trả đã hết ngày ${deadline}`}</p>}
            {onlyFraction(item) && <p className="text-sm text-amber-800">Chỉ còn phần lẻ, không đủ một {pack}. Cửa hàng chỉ nhận trả nguyên quy cách bán.</p>}
            {max > 0 && <div className="grid gap-3 sm:grid-cols-2">
              <label className="block space-y-1 text-sm"><span>Số {pack} muốn trả (tối đa {max})</span><input aria-label={`Số lượng trả ${item.productName}`} type="number" min={0} max={max} step={1} className={field} value={units} onChange={e => setQuantities(prev => ({ ...prev, [item.orderItemId]: Number(e.target.value) }))} /></label>
              <label className="block space-y-1 text-sm"><span>Lý do trả</span><select aria-label={`Lý do trả ${item.productName}`} required={units > 0} className={field} value={reasons[item.orderItemId] ?? ''} onChange={e => setReasons(prev => ({ ...prev, [item.orderItemId]: e.target.value as ReturnReason | '' }))}><option value="">Chọn lý do</option>{Object.entries(returnReasons).map(([code, label]) => <option key={code} value={code}>{label}</option>)}</select></label>
            </div>}
          </fieldset>
        })}
        <label className="block space-y-2 text-sm font-medium"><span>Mô tả thêm (bắt buộc nếu chọn lý do khác)</span><textarea maxLength={1000} rows={3} disabled={busy} className={field} value={reason} onChange={e => setReason(e.target.value)} /></label>
        <label className="block space-y-2 text-sm font-medium"><span>Ảnh tình trạng hàng trả (bắt buộc)</span>
          <p className="text-sm font-normal text-text-secondary">Chụp rõ sản phẩm và lỗi để cửa hàng xem trước khi duyệt. JPEG, PNG hoặc WebP, tối đa 5 MB.</p>
          <input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} className={field} onChange={e => {
            const file = e.target.files?.[0]
            if (!file) return
            if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size <= 0 || file.size > 5 * 1024 * 1024) {
              setError('Chỉ nhận ảnh JPEG, PNG hoặc WebP, tối đa 5 MB.'); e.target.value = ''; setPhoto(null); return
            }
            setPhoto(file); setError('')
          }} />
        </label>
        {preview && <div className="space-y-2"><img src={preview} alt="Ảnh hàng trả đã chọn" className="h-40 w-40 rounded-xl border object-cover" /><button type="button" disabled={busy} className="text-sm underline" onClick={() => setPhoto(null)}>Bỏ ảnh</button></div>}
        <fieldset disabled={busy} className="space-y-3 rounded-xl border p-4"><legend className="px-2 font-semibold">Cách gửi hàng trả</legend>
          <p className="text-sm">Nhân viên cửa hàng sẽ đến lấy hàng theo địa chỉ bạn chọn. Nếu mang hàng trực tiếp đến quầy, hãy nhờ nhân viên lập phiếu trả từ đơn gốc.</p>
          {method === 'STAFF_PICKUP' && <>
            <PickupAddressPicker addresses={addresses} addressId={addressId} onAddressId={setAddressId} address={address} setAddress={setAddress} loading={addressesLoading} error={addressError}
              hint="Cửa hàng sẽ phân công nhân viên sau khi duyệt. Bạn xem tên và số điện thoại tại chi tiết yêu cầu." />
          </>}
        </fieldset>
      </form>
    </Modal>}
    {selected && !creating && <Modal title={`Trả hàng · ${selected.returnNumber}`} icon="assignment_return" busy={busy} onClose={() => setSelected(null)}>
      <div className="space-y-5"><span className="inline-block rounded-full bg-emerald-50 px-3 py-1 text-sm font-semibold text-emerald-800">{returnStatus[selected.status] ?? selected.status}</span><p>Lý do: {selected.reasonSummary ?? '—'}</p>
        {selected.evidenceImageUrl && <a href={selected.evidenceImageUrl} target="_blank" rel="noreferrer" aria-label="Mở ảnh tình trạng hàng"><img src={selected.evidenceImageUrl} alt="Ảnh tình trạng hàng trả" className="h-40 w-40 rounded-xl border object-cover" /></a>}
        {selected.collection?.method === 'STAFF_PICKUP' ? <div className="space-y-2 rounded-xl border p-4"><h3 className="font-semibold">Lấy hàng tại địa chỉ</h3>{selected.collection.address && <><p>{selected.collection.address.recipientName} · {selected.collection.address.recipientPhone}</p><p>{addressText(selected.collection.address)}</p></>}
          {selected.collection.assignedTo ? <p>Nhân viên đến lấy: <strong>{selected.collection.assignedTo.fullName}</strong>{selected.collection.assignedTo.phoneNumber && <> · <a className="underline" href={`tel:${selected.collection.assignedTo.phoneNumber}`}>{selected.collection.assignedTo.phoneNumber}</a></>}</p> : !['CANCELLED', 'REJECTED', 'COMPLETED'].includes(selected.status) && <p className="text-sm text-text-secondary">Chờ cửa hàng phân công người đến lấy.</p>}
          <PickupProgress status={selected.status} pickups={selected.collection.pickups ?? []} />
        </div> : <><p className="text-sm text-text-secondary">Hình thức trả hàng: tự mang đến cửa hàng.</p><PickupProgress status={selected.status} pickups={selected.collection?.pickups ?? []} /></>}
        <div className="grid gap-3 sm:grid-cols-2"><p>Giá trị hàng trả: <strong>{money(selected.totalReturnAmount)}</strong></p><p>Giảm công nợ: <strong>{money(selected.totalDebtAdjustment)}</strong></p><p>Số tiền cần hoàn: <strong>{money(selected.totalRefundAmount)}</strong></p><p>Đã hoàn: <strong>{money(selected.refunds.filter(r => r.status === 'COMPLETED').reduce((total, r) => total + r.amount, 0))}</strong></p></div>
        <ul className="divide-y">{selected.items.map(item => <li key={item.id} className="py-3"><strong>{orderItems.find(i => i.id === item.orderItemId)?.productName ?? 'Sản phẩm trong đơn'}</strong><p className="text-sm text-text-secondary">{item.returnedBaseQuantity} {unit(item.orderItemId)} · {returnReasons[item.reasonCode as ReturnReason] ?? item.reasonCode}{item.inspectionNote && ` · ${item.inspectionNote}`}</p>{item.conditionStatus === 'STORE_FAULT' && <p className="text-sm text-emerald-800">Lỗi cửa hàng — được giảm nợ/hoàn tiền.</p>}{item.conditionStatus !== 'PENDING_INSPECTION' && item.inventoryDisposition === 'NONE' && <p className="text-sm text-red-800">Không được nhận trả, không giảm nợ/hoàn tiền.</p>}</li>)}</ul>
        {selected.status === 'REQUESTED' && has('MY_RETURNS.CANCEL') && <div className="space-y-3"><label className="block text-sm">Lý do hủy<input className={field} value={cancelReason} maxLength={1000} onChange={e => setCancelReason(e.target.value)} disabled={busy} /></label><button disabled={busy || !cancelReason.trim()} className="text-red-800 disabled:opacity-50" onClick={() => setConfirmCancel(true)}>Hủy yêu cầu trả hàng</button></div>}
        {confirmCancel && selected.status === 'REQUESTED' && <ConfirmDialog title="Hủy yêu cầu trả hàng?" icon="cancel" danger confirmLabel="Hủy yêu cầu" busyLabel="Đang hủy…" cancelLabel="Giữ yêu cầu" onClose={() => setConfirmCancel(false)} describeError={e => describeApiError(e, 'Không hủy được yêu cầu.')}
          onConfirm={async () => { const updated = await returnsApi.cancel(selected.id, cancelReason.trim()); setConfirmCancel(false); setSelected(updated); refresh() }}>
          <div className="rounded-xl bg-brand-light px-4 py-3 text-text-primary"><p className="font-medium">{selected.returnNumber}</p><p className="mt-0.5 text-sm text-text-secondary">Lý do hủy: {cancelReason.trim()}</p></div>
          <p>Cửa hàng sẽ không lấy hàng và không hoàn tiền hay giảm công nợ cho yêu cầu này. Nếu vẫn muốn trả, bác gửi yêu cầu mới khi đơn còn trong hạn trả.</p>
        </ConfirmDialog>}
        {error && <p role="alert" className="text-red-800">{error}</p>}<button disabled={busy} className="underline" onClick={() => void open(selected.id)}>Làm mới tiến trình</button>
      </div>
    </Modal>}
  </section>
}
