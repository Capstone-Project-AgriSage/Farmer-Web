import { useEffect, useState } from 'react'
import { returnsApi, returnStatus, returnReasons, type ReturnReason, type ReturnSummary, type SalesReturn, type PickupAddress, type ReturnCollection, type CreateReturn } from '../../api/returnsApi'
import { catalogApi } from '../../api/catalogApi'
import { profileApi } from '../../api/profileApi'
import type { AddressResponse, DeliveryAddressResponse, OrderItemResponse } from '../../api/types'
import type { Exchangeable } from '../../api/exchangesApi'
import { usePermissions } from '../../context/PermissionContext'
import Modal from '../../components/ui/Modal'
import PickupProgress from './PickupProgress'

const money = (value: number) => value.toLocaleString('vi-VN', { style: 'currency', currency: 'VND' })
const field = 'w-full rounded-xl border border-brand-dark/20 px-3 py-2'
const addressText = (a: DeliveryAddressResponse) => [a.addressLine, a.ward, a.district, a.province].filter(Boolean).join(', ')
const message = (e: unknown, fallback: string) => e instanceof Error ? e.message : fallback

export default function OrderReturnPanel({ orderId, orderItems, deliveryAddress, completed, onChanged, refreshKey = 0 }: { orderId: string; orderItems: OrderItemResponse[]; deliveryAddress: DeliveryAddressResponse | null; completed: boolean; onChanged: () => void; refreshKey?: number }) {
  const { hasPermission: has } = usePermissions()
  const [source, setSource] = useState<Exchangeable | null>(null)
  const [list, setList] = useState<ReturnSummary[]>([])
  const [page, setPage] = useState(1), [pages, setPages] = useState(1), [revision, setRevision] = useState(0)
  const [creating, setCreating] = useState(false), [busy, setBusy] = useState(false), [loading, setLoading] = useState(true)
  const [selected, setSelected] = useState<SalesReturn | null>(null)
  const [quantities, setQuantities] = useState<Record<string, number>>({})
  const [reasons, setReasons] = useState<Record<string, ReturnReason | ''>>({})
  const [reason, setReason] = useState(''), [cancelReason, setCancelReason] = useState(''), [error, setError] = useState('')
  const [units, setUnits] = useState<Record<string, string>>({})
  const [method, setMethod] = useState<ReturnCollection['method']>('STAFF_PICKUP')
  const [addresses, setAddresses] = useState<AddressResponse[]>([]), [addressId, setAddressId] = useState('')
  const [addressError, setAddressError] = useState(''), [addressesLoading, setAddressesLoading] = useState(false)
  const [address, setAddress] = useState<PickupAddress>({ recipientName: deliveryAddress?.recipientName ?? '', recipientPhone: deliveryAddress?.recipientPhone ?? '', addressLine: deliveryAddress?.addressLine ?? '', province: deliveryAddress?.province ?? '', ward: deliveryAddress?.ward ?? '', district: deliveryAddress?.district ?? '', latitude: deliveryAddress?.latitude, longitude: deliveryAddress?.longitude })
  const canRead = has('MY_RETURNS.READ'), canCreate = has('MY_RETURNS.CREATE'), canReadProfile = has('MY_PROFILE.READ')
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
  useEffect(() => {
    if (!creating || !canReadProfile) return
    let active = true
    setAddressesLoading(true); setAddressError('')
    profileApi.getAddresses().then(rows => {
      if (!active) return
      setAddresses(rows)
      setAddressId(previous => rows.some(a => a.id === previous) ? previous : rows.find(a => a.isDefault)?.id || rows[0]?.id || '')
    }).catch(e => { if (active) { setAddresses([]); setAddressId(''); setAddressError(message(e, 'Không tải được sổ địa chỉ. Bạn có thể nhập địa chỉ bên dưới.')) } })
      .finally(() => { if (active) setAddressesLoading(false) })
    return () => { active = false }
  }, [creating, canReadProfile])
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
    if (busy || !source) return
    const items: CreateReturn['items'] = []
    for (const item of source.items) {
      let total = 0
      for (const [index, s] of item.sources.entries()) {
        const key = `${item.orderItemId}:${index}`, quantity = quantities[key] ?? 0
        if (!Number.isSafeInteger(quantity) || quantity < 0 || quantity > s.returnableBaseQuantity) { setError('Số lượng trả phải là số nguyên theo đơn vị nhỏ nhất và không vượt quá số lượng của lô.'); return }
        total += quantity
        if (!quantity) continue
        const code = reasons[key]
        if (!code || !(code in returnReasons)) { setError(`Chọn lý do cho ${item.productName}, lô ${s.lotNumber ?? index + 1}.`); return }
        if (code === 'OTHER' && !reason.trim()) { setError('Vui lòng mô tả lý do khác.'); return }
        items.push({ orderItemId: item.orderItemId, returnedBaseQuantity: quantity, reasonCode: code, originalStockMovementItemId: s.originalStockMovementItemId, deliveryItemLotAllocationId: s.deliveryItemLotAllocationId })
      }
      if (!Number.isSafeInteger(total) || total > item.returnableBaseQuantity) { setError(`Số lượng trả ${item.productName} vượt quá số còn được trả.`); return }
    }
    if (!items.length) { setError('Chọn ít nhất một sản phẩm cần trả.'); return }
    if (method === 'STAFF_PICKUP' && !addressId) {
      if (![address.recipientName, address.recipientPhone, address.addressLine, address.province].every(v => v.trim())) { setError('Nhập đủ tên, số điện thoại và địa chỉ lấy hàng.'); return }
      if (!/^(?:0[35789]\d{8}|\+84[35789]\d{8})$/.test(address.recipientPhone.trim())) { setError('Số điện thoại lấy hàng chưa hợp lệ.'); return }
    }
    setBusy(true); setError('')
    try {
      const result = await returnsApi.create({ orderId, reasonSummary: reason.trim() || [...new Set(items.map(i => returnReasons[i.reasonCode as ReturnReason]))].join('; '), items, collectionMethod: method,
        ...(method === 'STAFF_PICKUP' ? addressId ? { pickupAddressId: addressId } : { pickupAddress: address } : {}) })
      setCreating(false); setSelected(result); setReason(''); setReasons({}); setQuantities({}); setPage(1); refresh()
    } catch (e) { setError(message(e, 'Không gửi được yêu cầu trả hàng.')) } finally { setBusy(false) }
  }
  if (!canRead && !canCreate) return null
  const available = source?.items.some(i => i.returnableBaseQuantity > 0 && i.sources.some(s => s.returnableBaseQuantity > 0))
  return <section className="mt-8 space-y-4 rounded-2xl border border-brand-dark/15 bg-white p-5 md:p-7">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-semibold">Trả hàng</h2><p className="mt-1 text-sm text-text-secondary">Gửi yêu cầu, theo dõi lấy hàng, kiểm tra và hoàn tiền.</p></div>{completed && canCreate && <button type="button" disabled={busy || loading || !available} onClick={() => { setCreating(true); setSelected(null); setError('') }} className="rounded-full border border-brand-dark/30 px-4 py-2 disabled:opacity-50">Yêu cầu trả hàng</button>}</div>
    {completed && source && !available && <p className="text-sm text-text-secondary">Đơn hàng không còn số lượng đủ điều kiện trả.</p>}
    {error && !creating && !selected && <p role="alert" className="text-sm text-red-800">{error} <button type="button" className="underline" onClick={refresh}>Tải lại</button></p>}
    {loading && <p role="status" className="text-sm text-text-secondary">Đang tải trả hàng…</p>}
    {list.map(item => <button key={item.id} type="button" disabled={busy} onClick={() => void open(item.id)} className="flex w-full flex-wrap justify-between gap-2 rounded-xl border p-4 text-left hover:bg-emerald-50"><span className="font-medium">{item.returnNumber}</span><span>{returnStatus[item.status] ?? item.status}</span></button>)}
    {canRead && !loading && !error && !list.length && <p className="text-sm text-text-secondary">Chưa có yêu cầu trả hàng cho đơn này.</p>}
    {pages > 1 && <nav aria-label="Phân trang trả hàng" className="flex gap-4"><button disabled={page <= 1 || busy || loading} onClick={() => setPage(page - 1)}>Trang trước</button><span>{page}/{pages}</span><button disabled={page >= pages || busy || loading} onClick={() => setPage(page + 1)}>Trang sau</button></nav>}
    {creating && source && <Modal title={`Trả hàng · ${source.orderNumber}`} icon="assignment_return" busy={busy} onClose={() => setCreating(false)} footer={<><button disabled={busy} onClick={() => setCreating(false)}>Đóng</button><button form="farmer-return-form" type="submit" disabled={busy || addressesLoading} className="rounded-full bg-brand-dark px-5 py-2 text-white disabled:opacity-50">{busy ? 'Đang gửi…' : 'Gửi yêu cầu trả hàng'}</button></>}>
      <form id="farmer-return-form" className="space-y-5" onSubmit={e => { e.preventDefault(); void submit() }}>
        <p className="text-sm text-text-secondary">Nhập số lượng theo đơn vị nhỏ nhất của từng lô. Hàng đã trả hoặc đang đổi/trả đã được trừ.</p>
        {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
        {source.items.map(item => <fieldset key={item.orderItemId} disabled={busy} className="space-y-3 rounded-xl border p-4"><legend className="px-2 font-semibold">{item.productName}</legend>
          <p className="text-sm">Đã mua: {item.fulfilledBaseQuantity} {unit(item.orderItemId)} · Còn được trả: {item.returnableBaseQuantity} {unit(item.orderItemId)}</p>
          <p className="text-xs text-text-secondary">1 {orderItems.find(i => i.id === item.orderItemId)?.packagingName || 'đơn vị bán'} = {item.conversionToBase} {unit(item.orderItemId)}</p>
          {item.sources.map((s, index) => {
            if (s.returnableBaseQuantity <= 0 || item.returnableBaseQuantity <= 0) return null
            const key = `${item.orderItemId}:${index}`, quantity = quantities[key] ?? 0
            const others = item.sources.reduce((sum, _, n) => sum + (n === index ? 0 : quantities[`${item.orderItemId}:${n}`] ?? 0), 0)
            const max = Math.max(0, Math.min(s.returnableBaseQuantity, item.returnableBaseQuantity - others))
            return <div key={key} className="space-y-2 border-t pt-3"><label className="flex items-center justify-between gap-3 text-sm"><span>Lô {s.lotNumber ?? index + 1} · Tối đa {max} {unit(item.orderItemId)}</span><input aria-label={`Số lượng trả ${item.productName}, lô ${s.lotNumber ?? index + 1}`} type="number" min={0} max={max} step={1} className={`${field} max-w-28`} value={quantity} onChange={e => setQuantities(prev => ({ ...prev, [key]: Number(e.target.value) }))} /></label>
              <label className="block space-y-1 text-sm"><span>Lý do trả lô {s.lotNumber ?? index + 1}</span><select aria-label={`Lý do trả lô ${s.lotNumber ?? index + 1}`} required={quantity > 0} className={field} value={reasons[key] ?? ''} onChange={e => setReasons(prev => ({ ...prev, [key]: e.target.value as ReturnReason | '' }))}><option value="">Chọn lý do</option>{Object.entries(returnReasons).map(([code, label]) => <option key={code} value={code}>{label}</option>)}</select></label>
            </div>
          })}
        </fieldset>)}
        <label className="block space-y-2 text-sm font-medium"><span>Mô tả thêm (bắt buộc nếu chọn lý do khác)</span><textarea maxLength={1000} rows={3} disabled={busy} className={field} value={reason} onChange={e => setReason(e.target.value)} /></label>
        <fieldset disabled={busy} className="space-y-3 rounded-xl border p-4"><legend className="px-2 font-semibold">Cách gửi hàng trả</legend>
          <label className="block space-y-1 text-sm"><span>Hình thức trả hàng</span><select className={field} value={method} onChange={e => setMethod(e.target.value as ReturnCollection['method'])}><option value="STAFF_PICKUP">Nhờ nhân viên đến lấy</option><option value="STORE_DROP_OFF">Tự mang đến cửa hàng</option></select></label>
          {method === 'STAFF_PICKUP' && <>
            <h3 className="font-medium">Địa chỉ lấy hàng</h3>
            {addressesLoading && <p role="status" className="text-sm">Đang tải sổ địa chỉ…</p>}
            {addressError && <p role="alert" className="text-sm text-red-800">{addressError} Bạn có thể nhập địa chỉ bên dưới.</p>}
            {addresses.length > 0 && <label className="block space-y-1 text-sm"><span>Chọn địa chỉ lấy hàng</span><select className={field} value={addressId} onChange={e => setAddressId(e.target.value)}><option value="">Nhập địa chỉ khác</option>{addresses.map(a => <option key={a.id} value={a.id}>{a.recipientName} · {addressText(a)}</option>)}</select></label>}
            {addressId ? <p className="text-sm">{addresses.find(a => a.id === addressId)?.recipientPhone}</p> : <div className="grid gap-3 sm:grid-cols-2">{([
              ['recipientName', 'Người giao hàng trả', 150, true], ['recipientPhone', 'Số điện thoại lấy hàng', 20, true], ['addressLine', 'Số nhà, đường, ấp', 500, true], ['province', 'Tỉnh/thành phố', 150, true], ['district', 'Quận/huyện', 150, false], ['ward', 'Phường/xã', 150, false],
            ] as const).map(([key, label, maxLength, required]) => <label key={key} className="block space-y-1 text-sm"><span>{label}{required && ' *'}</span><input className={field} type={key === 'recipientPhone' ? 'tel' : 'text'} required={required} maxLength={maxLength} value={address[key] ?? ''} onChange={e => setAddress(prev => ({ ...prev, [key]: e.target.value, ...(key === 'addressLine' || key === 'province' || key === 'district' || key === 'ward' ? { latitude: null, longitude: null } : {}) }))} /></label>)}</div>}
            <p className="text-xs text-text-secondary">Cửa hàng sẽ phân công nhân viên sau khi duyệt. Bạn xem tên và số điện thoại tại chi tiết yêu cầu.</p>
          </>}
        </fieldset>
      </form>
    </Modal>}
    {selected && !creating && <Modal title={`Trả hàng · ${selected.returnNumber}`} icon="assignment_return" busy={busy} onClose={() => setSelected(null)}>
      <div className="space-y-5"><span className="inline-block rounded-full bg-emerald-50 px-3 py-1 text-sm font-semibold text-emerald-800">{returnStatus[selected.status] ?? selected.status}</span><p>Lý do: {selected.reasonSummary ?? '—'}</p>
        {selected.collection?.method === 'STAFF_PICKUP' ? <div className="space-y-2 rounded-xl border p-4"><h3 className="font-semibold">Lấy hàng tại địa chỉ</h3>{selected.collection.address && <><p>{selected.collection.address.recipientName} · {selected.collection.address.recipientPhone}</p><p>{addressText(selected.collection.address)}</p></>}
          {selected.collection.assignedTo ? <p>Nhân viên đến lấy: <strong>{selected.collection.assignedTo.fullName}</strong>{selected.collection.assignedTo.phoneNumber && <> · <a className="underline" href={`tel:${selected.collection.assignedTo.phoneNumber}`}>{selected.collection.assignedTo.phoneNumber}</a></>}</p> : !['CANCELLED', 'REJECTED', 'COMPLETED'].includes(selected.status) && <p className="text-sm text-text-secondary">Chờ cửa hàng phân công người đến lấy.</p>}
          <PickupProgress status={selected.status} pickups={selected.collection.pickups ?? []} />
        </div> : <><p className="text-sm text-text-secondary">Hình thức trả hàng: tự mang đến cửa hàng.</p><PickupProgress status={selected.status} pickups={selected.collection?.pickups ?? []} /></>}
        <div className="grid gap-3 sm:grid-cols-2"><p>Giá trị hàng trả: <strong>{money(selected.totalReturnAmount)}</strong></p><p>Giảm công nợ: <strong>{money(selected.totalDebtAdjustment)}</strong></p><p>Số tiền cần hoàn: <strong>{money(selected.totalRefundAmount)}</strong></p><p>Đã hoàn: <strong>{money(selected.refunds.filter(r => r.status === 'COMPLETED').reduce((total, r) => total + r.amount, 0))}</strong></p></div>
        <ul className="divide-y">{selected.items.map(item => <li key={item.id} className="py-3"><strong>{orderItems.find(i => i.id === item.orderItemId)?.productName ?? 'Sản phẩm trong đơn'}</strong><p className="text-sm text-text-secondary">{item.returnedBaseQuantity} {unit(item.orderItemId)} · {returnReasons[item.reasonCode as ReturnReason] ?? item.reasonCode}{item.inspectionNote && ` · ${item.inspectionNote}`}</p></li>)}</ul>
        {selected.status === 'REQUESTED' && has('MY_RETURNS.CANCEL') && <div className="space-y-3"><label className="block text-sm">Lý do hủy<input className={field} value={cancelReason} maxLength={1000} onChange={e => setCancelReason(e.target.value)} disabled={busy} /></label><button disabled={busy || !cancelReason.trim()} className="text-red-800 disabled:opacity-50" onClick={async () => { if (!window.confirm('Xác nhận hủy yêu cầu trả hàng?')) return; setBusy(true); try { setSelected(await returnsApi.cancel(selected.id, cancelReason.trim())); refresh() } catch (e) { setError(message(e, 'Không hủy được yêu cầu.')) } finally { setBusy(false) } }}>Hủy yêu cầu trả hàng</button></div>}
        {error && <p role="alert" className="text-red-800">{error}</p>}<button disabled={busy} className="underline" onClick={() => void open(selected.id)}>Làm mới tiến trình</button>
      </div>
    </Modal>}
  </section>
}
