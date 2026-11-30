import { Suspense, useEffect } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { usePermissions } from '../context/PermissionContext'
import { useAuth } from '../context/AuthContext'
import Header from '../components/layout/Header'
import Footer from '../components/layout/Footer'
import Toast from '../components/ui/Toast'
import ScrollToTop from '../components/ScrollToTop'
import PageLoader from '../components/PageLoader'
import { useCart } from '../context/CartContext'

export default function RootLayout() {
  const { itemCount } = useCart()
  const location = useLocation()
  const { refreshPermissions } = usePermissions()
  const { isAuthenticated, phoneCheck } = useAuth()
  useEffect(() => { void refreshPermissions() }, [location.pathname, refreshPermissions])

  // Since 2026-11-30 a signed-in farmer whose phone is not confirmed stays on /verify-phone until the code is entered
  // (AUTH_NOTIFICATIONS_OPERATIONS.md); the page they wanted is kept to go back to afterwards.
  const onVerifyPage = location.pathname === '/verify-phone'
  const page =
    isAuthenticated && phoneCheck === 'unverified' && !onVerifyPage ? (
      <Navigate to="/verify-phone" replace state={{ from: location }} />
    ) : isAuthenticated && phoneCheck === 'checking' && !onVerifyPage ? (
      <PageLoader />
    ) : (
      <Outlet />
    )

  return (
    <div className="bg-brand-cream font-helvetica-neue text-brand-dark min-h-screen flex flex-col justify-between selection:bg-brand-green selection:text-white antialiased">
      <ScrollToTop />
      <Header cartCount={itemCount} />
      <main className="flex-1 w-full bg-brand-cream">
        <Suspense fallback={<PageLoader />}>{page}</Suspense>
      </main>
      <Footer />
      <Toast />
    </div>
  )
}
