import { useEffect, useState } from 'react'
import { Link, useSearchParams, useNavigate } from 'react-router-dom'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { ordersApi } from '../../api/ordersApi'
import { useAuth } from '../../context/AuthContext'
import type { OrderResponse } from '../../api/types'
import OrderSuccessStepper from './components/OrderSuccessStepper'
import SuccessHeroBanner from './components/SuccessHeroBanner'
import DeliveryInfoCard from './components/DeliveryInfoCard'
import OrderItemsSummaryCard from './components/OrderItemsSummaryCard'
import PostPurchaseGuarantees from './components/PostPurchaseGuarantees'

export default function OrderSuccessPage() {
  useDocumentTitle('Đặt hàng thành công')
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const orderId = searchParams.get('orderId')
  const paymentFailed = searchParams.get('payment') === 'failed'
  const { isAuthenticated } = useAuth()
  const [order, setOrder] = useState<OrderResponse | null>(null)

  useEffect(() => {
    if (!isAuthenticated || !orderId) {
      navigate(isAuthenticated ? '/products' : '/login', { replace: true })
      return
    }
    if (orderId) {
      ordersApi.getOrderById(orderId)
        .then(setOrder)
        .catch(err => {
          console.error(err)
          navigate('/products')
        })
    }
  }, [orderId, navigate, isAuthenticated])

  if (!order) return <div className="p-10 text-center">Đang tải thông tin đơn hàng...</div>

  return (
    <div className="bg-brand-cream text-brand-dark">
      <div className="max-w-7xl mx-auto px-6 lg:px-8 py-10 w-full">
        <OrderSuccessStepper />
        {paymentFailed && (
          <div role="alert" className="mb-6 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-5 rounded-2xl border border-status-warning/40 bg-status-warning-surface px-5 py-4 text-text-primary">
            <span className="material-symbols-outlined shrink-0 text-status-warning" style={{ fontSize: 26 }} aria-hidden="true">warning</span>
            <p className="flex-1 text-[15px] leading-relaxed">
              <strong className="font-medium">Đơn đã được tạo nhưng chưa mở được cổng thanh toán payOS.</strong> Bác vào chi tiết đơn để thanh toán lại, hoặc thanh toán tại cửa hàng.
            </p>
            <Link to={`/orders/${order.id}`} className="focus-ring shrink-0 inline-flex items-center justify-center min-h-[44px] px-5 rounded-full bg-brand-dark text-white hover:bg-brand-green text-[15px] transition-colors">
              Thanh toán lại
            </Link>
          </div>
        )}
        <SuccessHeroBanner order={order} />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-7 flex flex-col gap-6">
            <DeliveryInfoCard order={order} />
          </div>

          <div className="lg:col-span-5 flex flex-col gap-6">
            <OrderItemsSummaryCard order={order} />
            <PostPurchaseGuarantees />
          </div>
        </div>
      </div>
    </div>
  )
}
