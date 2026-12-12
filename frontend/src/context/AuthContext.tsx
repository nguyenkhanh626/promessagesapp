import React, { createContext, useCallback, useContext, useEffect, useState } from 'react'
import type { LoginPayload, RegisterPayload, User, VerifyRegisterOtpPayload } from '../types/auth'
import type { UserPresenceStatus } from '../types/chat'
import { authService } from '../services/authService'
import { chatService } from '../services/chatService'

interface AuthContextType {
  user: User | null
  token: string | null
  myStatus: UserPresenceStatus
  isAuthenticated: boolean
  isLoading: boolean
  login: (payload: LoginPayload) => Promise<void>
  register: (payload: RegisterPayload) => Promise<void>
  completeRegistrationWithOtp: (payload: VerifyRegisterOtpPayload) => Promise<void>
  updateUserLocal: (updatedUser: User) => void
  logout: () => Promise<void>
  refreshUser: () => Promise<void>
  updateMyStatus: (status: UserPresenceStatus) => Promise<void>
  syncMyStatusLocal: (status: UserPresenceStatus) => void
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

function normalizePresence(raw?: string): UserPresenceStatus {
  if (raw === 'ONLINE' || raw === 'BUSY' || raw === 'AWAY' || raw === 'OFFLINE') {
    return raw
  }
  return 'ONLINE'
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(() => {
    const savedUser = localStorage.getItem('user')
    return savedUser ? JSON.parse(savedUser) : null
  })
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('token'))
  const [isLoading, setIsLoading] = useState<boolean>(true)

  useEffect(() => {
    async function verifyAuth() {
      const savedToken = localStorage.getItem('token')
      if (savedToken) {
        try {
          const userData = await authService.getCurrentUser()
          setUser(userData)
          localStorage.setItem('user', JSON.stringify(userData))
        } catch {
          localStorage.removeItem('token')
          localStorage.removeItem('user')
          setToken(null)
          setUser(null)
        }
      }
      setIsLoading(false)
    }

    verifyAuth()
  }, [])

  // Đồng bộ phiên đăng nhập & trạng thái người dùng giữa nhiều tab trên cùng trình duyệt
  useEffect(() => {
    const handleStorageChange = (event: StorageEvent) => {
      if (event.storageArea !== localStorage) return

      if (event.key === null || (event.key === 'token' && !event.newValue)) {
        setToken(null)
        setUser(null)
        return
      }

      if (event.key === 'token' && event.newValue && event.newValue !== event.oldValue) {
        setToken(event.newValue)
        const savedUser = localStorage.getItem('user')
        if (savedUser) {
          try {
            setUser(JSON.parse(savedUser))
          } catch {
            setUser(null)
          }
        }
        window.location.reload()
      }

      if (event.key === 'user') {
        if (!event.newValue) {
          setUser(null)
        } else {
          try {
            setUser(JSON.parse(event.newValue))
          } catch {
            setUser(null)
          }
        }
      }
    }

    window.addEventListener('storage', handleStorageChange)
    return () => {
      window.removeEventListener('storage', handleStorageChange)
    }
  }, [])

  const syncMyStatusLocal = useCallback((nextStatus: UserPresenceStatus) => {
    setUser((prev) => {
      if (!prev || prev.status === nextStatus) return prev
      const updated = { ...prev, status: nextStatus }
      localStorage.setItem('user', JSON.stringify(updated))
      return updated
    })
  }, [])

  const updateMyStatus = useCallback(
    async (nextStatus: UserPresenceStatus) => {
      syncMyStatusLocal(nextStatus)
      try {
        const event = await chatService.updateMyStatus(nextStatus)
        if (event?.status) {
          syncMyStatusLocal(event.status)
        }
      } catch (err) {
        console.error('Không thể cập nhật trạng thái hoạt động:', err)
      }
    },
    [syncMyStatusLocal]
  )

  const handleLogin = async (payload: LoginPayload) => {
    const authData = await authService.login(payload)
    localStorage.setItem('token', authData.token)
    localStorage.setItem('user', JSON.stringify(authData.user))
    setToken(authData.token)
    setUser(authData.user)
  }

  const handleRegister = async (payload: RegisterPayload) => {
    const authData = await authService.register(payload)
    localStorage.setItem('token', authData.token)
    localStorage.setItem('user', JSON.stringify(authData.user))
    setToken(authData.token)
    setUser(authData.user)
  }

  const completeRegistrationWithOtp = async (payload: VerifyRegisterOtpPayload) => {
    const authData = await authService.verifyRegistrationOtp(payload)
    localStorage.setItem('token', authData.token)
    localStorage.setItem('user', JSON.stringify(authData.user))
    setToken(authData.token)
    setUser(authData.user)
  }

  const updateUserLocal = useCallback((updatedUser: User) => {
    setUser(updatedUser)
    localStorage.setItem('user', JSON.stringify(updatedUser))
  }, [])

  const handleLogout = async () => {
    await authService.logout()
    setToken(null)
    setUser(null)
  }

  const refreshUser = async () => {
    if (token) {
      try {
        const userData = await authService.getCurrentUser()
        setUser(userData)
        localStorage.setItem('user', JSON.stringify(userData))
      } catch {
        handleLogout()
      }
    }
  }

  const myStatus = normalizePresence(user?.status)

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        myStatus,
        isAuthenticated: !!token && !!user,
        isLoading,
        login: handleLogin,
        register: handleRegister,
        completeRegistrationWithOtp,
        updateUserLocal,
        logout: handleLogout,
        refreshUser,
        updateMyStatus,
        syncMyStatusLocal,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}
