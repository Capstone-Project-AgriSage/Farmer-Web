import { lazy } from 'react'
import { createBrowserRouter } from 'react-router-dom'
import RootLayout from './layouts/RootLayout'
import RouteErrorBoundary from './components/RouteErrorBoundary'
import ProtectedRoute from './components/auth/ProtectedRoute'
import PermissionRoute from './components/auth/PermissionRoute'

const HomePage = lazy(() => import('./features/home/HomePage'))
const LoginPage = lazy(() => import('./features/auth/LoginPage'))
const RegisterPage = lazy(() => import('./features/auth/RegisterPage'))
const ForgotPasswordPage = lazy(() => import('./features/auth/ForgotPasswordPage'))
const ResetPasswordPage = lazy(() => import('./features/auth/ResetPasswordPage'))
const VerifyPhonePage = lazy(() => import('./features/auth/VerifyPhonePage'))
const ProductsPage = lazy(() => import('./features/products/ProductsPage'))
const ProductDetailPage = lazy(() => import('./features/products/ProductDetailPage'))
const CartPage = lazy(() => import('./features/cart/CartPage'))
const CheckoutPage = lazy(() => import('./features/checkout/CheckoutPage'))
const PayosReturnPage = lazy(() => import('./features/checkout/PayosReturnPage'))
const PayosCancelPage = lazy(() => import('./features/checkout/PayosCancelPage'))
const OrderSuccessPage = lazy(() => import('./features/order/OrderSuccessPage'))
const AboutPage = lazy(() => import('./features/about/AboutPage'))
const KnowledgePage = lazy(() => import('./features/knowledge/KnowledgePage'))
const ArticleDetailPage = lazy(() => import('./features/knowledge/ArticleDetailPage'))
const ContactPage = lazy(() => import('./features/contact/ContactPage'))
const MyRequestsPage = lazy(() => import('./features/contact/MyRequestsPage'))
const AccountPage = lazy(() => import('./features/account/AccountPage'))
const DebtPage = lazy(() => import('./features/debt/DebtPage'))
const AiDoctorPage = lazy(() => import('./features/ai-doctor/AiDoctorPage'))
const AdvisoryPage = lazy(() => import('./features/advisory/AdvisoryPage'))
const AdvisoryProblemPage = lazy(() => import('./features/advisory/AdvisoryProblemPage'))
const OrdersPage = lazy(() => import('./features/order/OrdersPage'))
const OrderDetailPage = lazy(() => import('./features/order/OrderDetailPage'))
const NotificationsPage = lazy(() => import('./features/notifications/NotificationsPage'))
const DiagnosisHistoryPage = lazy(() => import('./features/ai-doctor/DiagnosisHistoryPage'))
const DiagnosisCasePage = lazy(() => import('./features/ai-doctor/DiagnosisCasePage'))
const NotFoundPage = lazy(() => import('./features/misc/NotFoundPage'))
const PolicyPage = lazy(() => import('./features/policy/PolicyPage'))

const publicRoutes = [
  { index: true, element: <HomePage /> },
  { path: 'login', element: <LoginPage /> },
  { path: 'register', element: <RegisterPage /> },
  { path: 'forgot-password', element: <ForgotPasswordPage /> },
  { path: 'reset-password', element: <ResetPasswordPage /> },
  { path: 'products', element: <ProductsPage /> },
  { path: 'products/:slug', element: <ProductDetailPage /> },
  { path: 'cart', element: <PermissionRoute codes={['MY_CART.READ']} allowGuest><CartPage /></PermissionRoute> },
  { path: 'order-success', element: <PermissionRoute codes={['MY_ORDERS.READ']} allowGuest><OrderSuccessPage /></PermissionRoute> },
  { path: 'about', element: <AboutPage /> },
  { path: 'chinh-sach', element: <PolicyPage /> },
  { path: 'knowledge', element: <KnowledgePage /> },
  { path: 'knowledge/:slug', element: <ArticleDetailPage /> },
  { path: 'contact', element: <ContactPage /> },
  { path: 'ai-doctor', element: <AiDoctorPage /> },
].map((route) => ({ ...route, errorElement: <RouteErrorBoundary /> }))

// Requires an authenticated farmer session — see src/context/AuthContext.tsx.
const protectedRoutes = [
  { path: 'verify-phone', element: <VerifyPhonePage /> },
  { path: 'checkout', element: <PermissionRoute codes={['MY_ORDERS.CHECKOUT', 'MY_CART.READ']}><CheckoutPage /></PermissionRoute> },
  { path: 'payments/payos/return', element: <PermissionRoute codes={['MY_PAYMENTS.READ']}><PayosReturnPage /></PermissionRoute> },
  { path: 'payments/payos/cancel', element: <PermissionRoute codes={['MY_PAYMENTS.CANCEL']}><PayosCancelPage /></PermissionRoute> },
  { path: 'contact/requests', element: <PermissionRoute codes={['MY_CONTACT_REQUESTS.READ']}><MyRequestsPage /></PermissionRoute> },
  { path: 'account', element: <PermissionRoute codes={['MY_PROFILE.READ']}><AccountPage /></PermissionRoute> },
  { path: 'debt', element: <PermissionRoute codes={['MY_DEBT.READ']}><DebtPage /></PermissionRoute> },
  { path: 'orders', element: <PermissionRoute codes={['MY_ORDERS.READ']}><OrdersPage /></PermissionRoute> },
  { path: 'orders/:code', element: <PermissionRoute codes={['MY_ORDERS.READ']}><OrderDetailPage /></PermissionRoute> },
  { path: 'notifications', element: <NotificationsPage /> },
  { path: 'advisory', element: <PermissionRoute codes={['MY_ADVISORY.READ']}><AdvisoryPage /></PermissionRoute> },
  { path: 'advisory/problem/:id', element: <PermissionRoute codes={['MY_ADVISORY.READ']}><AdvisoryProblemPage /></PermissionRoute> },
  { path: 'ai-doctor/history', element: <PermissionRoute codes={['MY_DIAGNOSIS.READ']}><DiagnosisHistoryPage /></PermissionRoute> },
  { path: 'ai-doctor/cases/:id', element: <PermissionRoute codes={['MY_DIAGNOSIS.READ']}><DiagnosisCasePage /></PermissionRoute> },
].map((route) => ({ ...route, errorElement: <RouteErrorBoundary /> }))

export const router = createBrowserRouter([
  {
    path: '/',
    element: <RootLayout />,
    errorElement: <RouteErrorBoundary />,
    children: [
      ...publicRoutes,
      { element: <ProtectedRoute />, children: protectedRoutes },
      { path: '*', element: <NotFoundPage />, errorElement: <RouteErrorBoundary /> },
    ],
  },
])
