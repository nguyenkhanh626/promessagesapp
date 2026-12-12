import { apiClient } from './apiClient'
import type {
  ApiResponse,
  AuthResponse,
  ChangePasswordPayload,
  ForgotPasswordPayload,
  LoginPayload,
  OtpDispatchResponse,
  RegisterPayload,
  ResetPasswordPayload,
  UpdateProfilePayload,
  User,
  VerifyRegisterOtpPayload,
} from '../types/auth'

export const authService = {
  async register(payload: RegisterPayload): Promise<AuthResponse> {
    const response = await apiClient.post<ApiResponse<AuthResponse>>('/auth/register', payload)
    return response.data.data
  },

  async sendRegistrationOtp(payload: RegisterPayload): Promise<ApiResponse<OtpDispatchResponse>> {
    const response = await apiClient.post<ApiResponse<OtpDispatchResponse>>(
      '/auth/register/send-otp',
      payload
    )
    return response.data
  },

  async verifyRegistrationOtp(payload: VerifyRegisterOtpPayload): Promise<AuthResponse> {
    const response = await apiClient.post<ApiResponse<AuthResponse>>(
      '/auth/register/verify-otp',
      payload
    )
    return response.data.data
  },

  async sendForgotPasswordOtp(
    payload: ForgotPasswordPayload
  ): Promise<ApiResponse<OtpDispatchResponse>> {
    const response = await apiClient.post<ApiResponse<OtpDispatchResponse>>(
      '/auth/password/forgot',
      payload
    )
    return response.data
  },

  async resetPasswordWithOtp(payload: ResetPasswordPayload): Promise<ApiResponse<null>> {
    const response = await apiClient.post<ApiResponse<null>>('/auth/password/reset', payload)
    return response.data
  },

  async changePassword(payload: ChangePasswordPayload): Promise<ApiResponse<null>> {
    const response = await apiClient.post<ApiResponse<null>>('/auth/password/change', payload)
    return response.data
  },

  async updateProfile(payload: UpdateProfilePayload): Promise<User> {
    const response = await apiClient.put<ApiResponse<User>>('/auth/profile', payload)
    return response.data.data
  },

  async login(payload: LoginPayload): Promise<AuthResponse> {
    const response = await apiClient.post<ApiResponse<AuthResponse>>('/auth/login', payload)
    return response.data.data
  },

  async getCurrentUser(): Promise<User> {
    const response = await apiClient.get<ApiResponse<User>>('/auth/me')
    return response.data.data
  },

  async logout(): Promise<void> {
    try {
      await apiClient.post('/auth/logout')
    } catch {
      // Bỏ qua lỗi mạng khi logout
    } finally {
      localStorage.removeItem('token')
      localStorage.removeItem('user')
    }
  },
}
