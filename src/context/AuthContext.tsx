import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import type { FarmerUser, StoreInfo } from '../types'
import { authApi } from '../api/authApi'
import { ApiError } from '../api/client'
import { lookupCache } from '../api/lookupCache'
import { STORE } from '../config/store'

const TOKEN_KEY = 'agrisage.farmer_token'

// Filled from the login response and GET /api/me/profile; credit and addresses have their own APIs.
const EMPTY_FARMER: FarmerUser = { id: '', name: '', phone: '', initials: '' }

const initialsOf = (fullName: string | null | undefined) =>
  fullName ? fullName.trim().split(/\s+/).map((n) => n[0]).slice(-2).join('').toUpperCase() : ''

export const ACTIVE_STORE: StoreInfo = {
  id: 'STORE-HT-01',
  name: STORE.name,
  address: STORE.address,
  phone: STORE.phone,
}

/**
 * Whether the signed-in farmer still has to confirm the phone (AUTH_NOTIFICATIONS_OPERATIONS.md, 2026-11-30): RootLayout
 * keeps an `unverified` farmer on /verify-phone. `checking` while GET /api/auth/me is on its way; `unknown` when it failed,
 * which lets the farmer through (the API does not require a verified phone; this is the farmer web's own rule).
 */
export type PhoneCheck = 'none' | 'checking' | 'verified' | 'unverified' | 'unknown'

interface AuthContextValue {
  isAuthenticated: boolean
  phoneCheck: PhoneCheck
  /** Reads GET /api/auth/me again, e.g. right after the phone code was confirmed. */
  refreshMe: () => Promise<void>
  user: FarmerUser
  farmer: FarmerUser
  activeStore: StoreInfo
  login: (contact: string, password: string) => Promise<void>
  register: (fullName: string, contact: string, password: string) => Promise<void>
  logout: () => void
  updateFarmerProfile: (updates: Partial<FarmerUser>) => void
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    const token = localStorage.getItem(TOKEN_KEY)
    return Boolean(token && token.includes('.'))
  })
  const [farmer, setFarmer] = useState<FarmerUser>(EMPTY_FARMER)
  const [phoneCheck, setPhoneCheck] = useState<PhoneCheck>(() =>
    localStorage.getItem(TOKEN_KEY)?.includes('.') ? 'checking' : 'none',
  )

  const refreshMe = useCallback(async () => {
    try {
      const me = await authApi.getMe()
      setPhoneCheck(me.phoneNumber && !me.phoneVerified ? 'unverified' : 'verified')
    } catch {
      setPhoneCheck((current) => (current === 'none' ? current : 'unknown'))
    }
  }, [])

  useEffect(() => {
    const handleUnauthorized = () => {
      setIsAuthenticated(false)
    }
    window.addEventListener('auth:unauthorized', handleUnauthorized)
    return () => window.removeEventListener('auth:unauthorized', handleUnauthorized)
  }, [])

  useEffect(() => {
    // PermissionProvider synchronizes the profile only after MY_PROFILE.READ is granted.
    if (!isAuthenticated) {
      localStorage.removeItem(TOKEN_KEY)
      setFarmer(EMPTY_FARMER)
      setPhoneCheck('none')
      return
    }
    // Signed in (login, registration, or a saved session on page load): is the phone confirmed?
    setPhoneCheck('checking')
    void refreshMe()
  }, [isAuthenticated, refreshMe])

  const login = async (contact: string, password: string) => {
    const res = await authApi.login({ identifier: contact, password })
    // Store staff sign in to the management web; this app only serves farmers.
    if (res.user && res.user.role !== 'FARMER') {
      throw new ApiError(403, 'Forbidden', 'Tài khoản nhân viên không dùng được trang nông dân. Vui lòng đăng nhập trang quản lý.')
    }
    localStorage.setItem(TOKEN_KEY, res.accessToken)
    lookupCache.clear()
    setIsAuthenticated(true)
    if (res.user) {
      setFarmer((prev) => ({
        ...prev,
        id: res.user.id,
        name: res.user.fullName || prev.name,
        phone: res.user.phoneNumber || prev.phone,
        initials: initialsOf(res.user.fullName) || prev.initials,
      }))
    }
  }

  const register = async (fullName: string, contact: string, password: string) => {
    const isEmail = contact.includes('@')
    const res = await authApi.register({
      fullName,
      phoneNumber: isEmail ? '' : contact,
      email: isEmail ? contact : undefined,
      password,
    })
    localStorage.setItem(TOKEN_KEY, res.accessToken)
    lookupCache.clear()
    setIsAuthenticated(true)
    if (res.user) {
      setFarmer((prev) => ({
        ...prev,
        id: res.user.id,
        name: res.user.fullName || fullName,
        phone: res.user.phoneNumber || (!isEmail ? contact : prev.phone),
        initials: initialsOf(fullName) || prev.initials,
      }))
    }
  }

  const logout = () => {
    lookupCache.clear()
    localStorage.removeItem(TOKEN_KEY)
    localStorage.removeItem('agrisage_token')
    setIsAuthenticated(false)
  }

  const updateFarmerProfile = useCallback((updates: Partial<FarmerUser>) => {
    setFarmer((prev) => ({ ...prev, ...updates }))
  }, [])

  return (
    <AuthContext.Provider
      value={{
        isAuthenticated,
        phoneCheck,
        refreshMe,
        user: farmer,
        farmer,
        activeStore: ACTIVE_STORE,
        login,
        register,
        logout,
        updateFarmerProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider')
  return ctx
}
