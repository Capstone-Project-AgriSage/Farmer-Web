import PermissionAction from '../../../components/auth/PermissionAction'
import { Link } from 'react-router-dom'
import { formatVnd } from '../../../data/format'
import { STORE } from '../../../config/store'
import { PRODUCT_IMAGE_FALLBACK, handleImageError } from '../../../utils/image'
import type { CartItem } from '../../../api/types'

interface OrderSummarySidebarProps {
  items: CartItem[]
  subtotal: number
  shippingFee: number
  total: number
  onConfirm: () => void
  isSubmitting?: boolean
  canConfirm: boolean
  /** Why the last attempt to place the order failed, shown right above the button. */
  error?: string | null
  /** What is still missing before the order can be placed. */
  hint?: string | null
}

export default function OrderSummarySidebar({
  items,
  subtotal,
  shippingFee,
  total,
  onConfirm,
  isSubmitting,
  canConfirm,
  error,
  hint,
}: OrderSummarySidebarProps) {
  return (
    <div className="lg:col-span-5 space-y-5 sticky top-20">
      <div className="bg-white border border-brand-dark/10 p-6 space-y-5">
        <div className="flex items-center justify-between pb-3 border-b border-brand-dark/10">
          <h2 className="text-base font-helvetica-neue tracking-tight text-brand-dark flex items-center gap-2">
            <span>Đơn hàng của bạn</span>
            <span className="text-xs text-brand-dark/50 bg-brand-light px-2 py-0.5 tracking-wide">
              ({items.length} sản phẩm)
            </span>
          </h2>
          <Link
            to="/cart"
            className="text-xs text-brand-green hover:text-brand-dark transition-colors tracking-wide  flex items-center gap-0.5"
          >
            <span className="material-symbols-outlined text-[14px]">edit</span> Sửa
          </Link>
        </div>
        <div className="divide-y divide-brand-dark/10 max-h-72 overflow-y-auto pr-1 space-y-1">
          {items.map((item) => (
            <div key={item.id} className="py-2.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-12 h-12 border border-brand-dark/10 bg-brand-cream p-1 flex-shrink-0 flex items-center justify-center">
                  <img
                    alt={item.productName}
                    className="w-full h-full object-contain"
                    src={item.imageUrl || PRODUCT_IMAGE_FALLBACK}
                    onError={handleImageError}
                  />
                </div>
                <div>
                  <h4 className="text-xs text-brand-dark line-clamp-1">{item.productName}</h4>
                  <span className="text-[11px] text-brand-dark/50">
                    Số lượng: <strong className="text-brand-dark/70">x{item.quantity}</strong>
                  </span>
                </div>
              </div>
              <span className="text-xs text-brand-dark flex-shrink-0">
                {item.lineTotalAmount != null ? formatVnd(item.lineTotalAmount) : '---'}
              </span>
            </div>
          ))}
        </div>
        <div className="space-y-2.5 text-xs text-brand-dark/60 pt-2 border-t border-brand-dark/10">
          <div className="flex items-center justify-between">
            <span>Tạm tính ({items.length} sản phẩm):</span>
            <span className="text-brand-dark">{formatVnd(subtotal)}</span>
          </div>
          <div className="flex items-center justify-between">
            <span>Phí vận chuyển:</span>
            <span className="text-brand-green  tracking-wide">
              {shippingFee === 0 ? 'Miễn phí' : formatVnd(shippingFee)}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span>Thuế VAT (Hóa đơn đỏ điện tử):</span>
            <span className="text-brand-dark/40">Đã bao gồm</span>
          </div>
        </div>
        <div className="pt-4 border-t border-brand-dark/10">
          <div className="flex items-baseline justify-between mb-1">
            <span className="text-sm font-helvetica-neue tracking-tight text-brand-dark">
              Tổng tiền thanh toán:
            </span>
            <span className="text-2xl font-helvetica-neue tracking-tight text-brand-dark">
              {formatVnd(total)}
            </span>
          </div>
        </div>
        {error && (
          <div role="alert" className="flex items-start gap-2.5 rounded-xl bg-status-error-surface px-4 py-3 text-sm leading-relaxed text-status-error">
            <span className="material-symbols-outlined shrink-0 text-[20px]" aria-hidden="true">error</span>
            <span>{error}</span>
          </div>
        )}
        {canConfirm && <PermissionAction codes={["MY_ORDERS.CHECKOUT"]}><button
          onClick={onConfirm}
          disabled={isSubmitting}
          type="button"
          className="w-full py-3.5 px-4 rounded-full bg-brand-dark text-white hover:bg-brand-green tracking-wide  text-sm transition-colors flex items-center justify-center gap-2 group cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <span className="material-symbols-outlined text-[20px]">
            {isSubmitting ? 'hourglass_empty' : 'verified_user'}
          </span>
          <span>{isSubmitting ? 'Đang xử lý...' : 'Xác nhận đặt hàng ngay'}</span>
          {!isSubmitting && (
            <span className="material-symbols-outlined text-[18px] group-hover:translate-x-1 transition-transform">
              arrow_forward
            </span>
          )}
        </button></PermissionAction>}
        {!canConfirm && hint && <p role="status" className="bg-brand-light px-4 py-3 text-[15px] leading-relaxed text-brand-dark">{hint}</p>}
        {!canConfirm && !error && !hint && <p role="status" className="text-sm text-brand-dark/65">Bác cần quyền sử dụng phương thức thanh toán đã chọn để xác nhận đơn hàng.</p>}
        <div className="space-y-2 pt-2 border-t border-brand-dark/10 text-[11px] text-brand-dark/60">
          <div className="flex items-start gap-2">
            <span className="material-symbols-outlined text-[15px] text-brand-green flex-shrink-0 mt-0.5">
              verified
            </span>
            <span>Cam kết 100% vật tư chính hãng, tem quét QR nguồn gốc rõ ràng.</span>
          </div>
          <div className="flex items-start gap-2">
            <span className="material-symbols-outlined text-[15px] text-brand-green flex-shrink-0 mt-0.5">
              sync
            </span>
            <span>Đổi trả miễn phí trong 7 ngày nếu bao bể rách do vận chuyển.</span>
          </div>
          <div className="flex items-start gap-2">
            <span className="material-symbols-outlined text-[15px] text-brand-green flex-shrink-0 mt-0.5">
              support_agent
            </span>
            <span>
              Kỹ sư nông học hỗ trợ kỹ thuật pha thuốc ({STORE.hours}) qua <strong className="text-brand-dark">{STORE.phone}</strong>.
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}
