export interface User {
  id: string
  email: string
  displayName: string
  avatarUrl?: string
  status: 'ONLINE' | 'OFFLINE' | 'BUSY' | 'AWAY'
  inviteCode?: string
  emailVerified?: boolean
  role: 'ROLE_USER' | 'ROLE_ADMIN'
  createdAt?: string
}

export interface AuthResponse {
  token: string
  tokenType: string
  expiresIn: number
  user: User
}

export interface ApiResponse<T> {
  success: boolean
  message: string
  data: T
  timestamp: string
}

export interface OtpDispatchResponse {
  email: string
  expiresInSeconds: number
  resendCooldownSeconds: number
  deliveryMode: 'BREVO' | 'CONSOLE_FALLBACK' | string
}

export interface LoginPayload {
  email: string
  password: string
}

export interface RegisterPayload {
  email: string
  password: string
  displayName: string
  avatarUrl?: string
}

export interface VerifyRegisterOtpPayload {
  email: string
  otp: string
}

export interface ForgotPasswordPayload {
  email: string
}

export interface ResetPasswordPayload {
  email: string
  otp: string
  newPassword: string
}

export interface ChangePasswordPayload {
  currentPassword: string
  newPassword: string
}

export interface UpdateProfilePayload {
  displayName: string
  avatarUrl?: string
}
