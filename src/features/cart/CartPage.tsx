import { useEffect, useState } from 'react'
import CartReadStatus from './components/CartReadStatus'
import PermissionAction from '../../components/auth/PermissionAction'
import { Link, useNavigate } from 'react-router-dom'
import Breadcrumb from '../../components/ui/Breadcrumb'
import { useCart } from '../../context/CartContext'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import CartItemRow from './components/CartItemRow'
import CartSummarySidebar from './components/CartSummarySidebar'
import { isShortOfStock } from '../../api/types'

export default function CartPage() {
  const { items, subtotal, updateQuantity, removeFromCart, clearCart, refreshCart, loadFailed, isLoading, showToast } = useCart()
  const navigate = useNavigate()
  useDocumentTitle('Giỏ hàng của tôi')
  const [checking, setChecking] = useState(false)
  useEffect(() => { void refreshCart() }, [refreshCart])
  useEffect(() => {
    const refresh = () => { if (!isLoading && document.visibilityState === 'visible') void refreshCart() }
    const timer = window.setInterval(refresh, 20000)
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => { clearInterval(timer); window.removeEventListener('focus', refresh); document.removeEventListener('visibilitychange', refresh) }
  }, [refreshCart, isLoading])
  const checkout = async () => {
    if (checking || isLoading) return
    setChecking(true)
    try {
      const latest = await refreshCart()
      if (!latest || !latest.items.length) { showToast('Chưa kiểm tra được giỏ hàng. Vui lòng thử lại.'); return }
      if (latest.items.some(i => !i.isAvailable || isShortOfStock(i))) { showToast('Giỏ có sản phẩm hết hàng hoặc vượt số lượng còn mua được. Vui lòng kiểm tra lại.'); return }
      navigate('/checkout')
    } finally { setChecking(false) }
  }

  const hasUnavailableItem = items.some(item => !item.isAvailable)
  const hasStockShortage = items.some(isShortOfStock)

  if (!items.length && (isLoading || loadFailed)) return <CartReadStatus />

  if (items.length === 0) {
    return (
      <>
        <Breadcrumb
          items={[
            { label: 'Trang chủ', to: '/' },
            { label: 'Danh mục vật tư', to: '/products' },
            { label: 'Giỏ hàng của tôi' },
          ]}
        />
        <div className="max-w-3xl mx-auto px-6 py-20 text-center">
          <span className="material-symbols-outlined text-brand-dark/40 text-6xl">shopping_basket</span>
          <h1 className="text-xl font-helvetica-neue tracking-tight text-brand-dark mt-4">
            Giỏ hàng của bạn đang trống
          </h1>
          <Link
            to="/products"
            className="inline-block mt-5 px-6 py-2.5 rounded-full bg-brand-dark text-white hover:bg-brand-green tracking-wide  text-sm transition-colors"
          >
            Tiếp tục mua vật tư
          </Link>
        </div>
      </>
    )
  }

  return (
    <>
      <Breadcrumb
        items={[
          { label: 'Trang chủ', to: '/' },
          { label: 'Danh mục vật tư', to: '/products' },
          { label: 'Giỏ hàng của tôi' },
        ]}
      />
      <div className="max-w-7xl mx-auto px-6 lg:px-8 py-10 md:py-14">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-8 pb-4 border-b border-brand-dark/10">
          <div className="flex items-center gap-3">
            <div>
              <p className="text-xs tracking-[0.25em]  text-brand-dark/50 mb-1 font-helvetica-neue">
                Đơn hàng
              </p>
              <h1 className="text-xl sm:text-2xl font-helvetica-neue tracking-tight text-brand-dark flex items-center gap-2">
                <span className="material-symbols-outlined text-brand-dark/60 text-[28px]">
                  shopping_basket
                </span>
                Giỏ hàng của bạn
                <span className="text-sm text-brand-dark/50 bg-brand-light px-2.5 py-0.5 rounded-full border border-brand-dark/10">
                  ({items.length} sản phẩm)
                </span>
              </h1>
            </div>
          </div>
          <PermissionAction codes={["MY_CART.DELETE"]}><button
            onClick={clearCart}
            className="text-xs text-brand-dark/50 hover:text-status-error flex items-center gap-1 tracking-wide transition-colors"
          >
            <span className="material-symbols-outlined text-[16px]">delete_sweep</span>
            <span>Xóa tất cả</span>
          </button></PermissionAction>
        </div>

        {hasUnavailableItem && (
          <div className="mb-6 bg-rose-50 border border-rose-200 text-rose-700 p-4 rounded-xl flex items-start gap-3">
            <span className="material-symbols-outlined shrink-0">error</span>
            <div className="text-sm">
              <p className="font-medium">Một số sản phẩm trong giỏ hàng hiện không có sẵn hoặc ngưng bán.</p>
              <p className="opacity-80">Vui lòng xóa các sản phẩm này khỏi giỏ hàng để tiếp tục thanh toán.</p>
            </div>
          </div>
        )}

        {hasStockShortage && (
          <div className="mb-6 bg-amber-50 border border-amber-200 text-amber-800 p-4 rounded-xl flex items-start gap-3" data-testid="cart-stock-warning">
            <span className="material-symbols-outlined shrink-0">inventory_2</span>
            <div className="text-sm">
              <p className="font-medium">Cửa hàng không đủ hàng cho một số sản phẩm.</p>
              <p className="opacity-80">Vui lòng giảm số lượng hoặc xóa các sản phẩm này để tiếp tục thanh toán.</p>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-8 space-y-6">
            <div className="bg-white border border-brand-dark/10 overflow-hidden">
              <div className="hidden sm:grid sm:grid-cols-12 gap-4 px-6 py-3.5 bg-brand-light border-b border-brand-dark/10 text-xs tracking-[0.15em]  text-brand-dark/50">
                <div className="col-span-6">Sản phẩm vật tư</div>
                <div className="col-span-2 text-center">Đơn giá</div>
                <div className="col-span-2 text-center">Số lượng</div>
                <div className="col-span-2 text-right">Thành tiền</div>
              </div>
              <div className="divide-y divide-brand-dark/10">
                {items.map((item, idx) => (
                  <CartItemRow
                    key={item.id || item.storeProductId}
                    item={item}
                    alternate={idx % 2 === 1}
                    onQuantityChange={(quantity) => updateQuantity(item.id, quantity)}
                    onRemove={() => removeFromCart(item.id)}
                  />
                ))}
              </div>
            </div>
          </div>

          <CartSummarySidebar
            itemCount={items.length}
            subtotal={subtotal}
            total={subtotal}
            hasUnavailableItem={hasUnavailableItem || hasStockShortage || isLoading || checking}
            onCheckout={() => void checkout()}
          />
        </div>
      </div>
    </>
  )
}
