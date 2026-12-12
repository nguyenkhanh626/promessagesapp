import { Navigate, Route, Routes } from 'react-router-dom'
import { ActivityBar } from './components/ActivityBar'
import { TopHeader } from './components/TopHeader'
import { ProtectedRoute } from './components/ProtectedRoute'
import { AuthProvider } from './context/AuthContext'
import { CallProvider } from './context/CallContext'
import { ThemeProvider } from './context/ThemeContext'
import { ErrorBoundary } from './components/ErrorBoundary'
import { LoginPage } from './pages/LoginPage'
import { RegisterPage } from './pages/RegisterPage'
import { ForgotPasswordPage } from './pages/ForgotPasswordPage'
import { AccountSecurityPage } from './pages/AccountSecurityPage'
import { ChatPage } from './pages/ChatPage'
import { CallsPage } from './pages/CallsPage'
import { WhiteboardPage } from './pages/WhiteboardPage'
import { AiAssistantPage } from './pages/AiAssistantPage'
import { IncomingCallModal } from './components/calling/IncomingCallModal'
import { ActiveCallModal } from './components/calling/ActiveCallModal'
import { FloatingCallBar } from './components/calling/FloatingCallBar'
import './App.css'

const placeholderPages = [
  { path: 'activity', title: 'Hoạt động', description: 'Thông báo và cập nhật của bạn sẽ xuất hiện tại đây.' },
  { path: 'teams', title: 'Nhóm', description: 'Không gian nhóm và các kênh làm việc của bạn.' },
]

function TeamsLayout() {
  return (
    <div className="teams-app relative">
      <TopHeader />
      <div className="teams-workspace">
        <ActivityBar />
        <main className="page-content teams-theme-scope overflow-hidden">
          <ErrorBoundary>
            <Routes>
              <Route path="/" element={<Navigate to="/chat" replace />} />
              <Route path="chat" element={<ChatPage />} />
              <Route path="calls" element={<CallsPage />} />
              <Route path="whiteboard" element={<WhiteboardPage />} />
              <Route path="ai-assistant" element={<AiAssistantPage />} />
              <Route path="profile" element={<AccountSecurityPage />} />
              <Route path="settings" element={<AccountSecurityPage />} />
              {placeholderPages.map(({ path, title, description }) => (
                <Route
                  key={path}
                  path={path}
                  element={
                    <section className="page-placeholder">
                      <p className="eyebrow">PROMESSAGES</p>
                      <h1>{title}</h1>
                      <p>{description}</p>
                    </section>
                  }
                />
              ))}
              <Route path="*" element={<Navigate to="/chat" replace />} />
            </Routes>
          </ErrorBoundary>
        </main>
      </div>

      {/* Các Modal và Thanh điều khiển cuộc gọi WebRTC toàn cục */}
      <ErrorBoundary>
        <IncomingCallModal />
        <ActiveCallModal />
        <FloatingCallBar />
      </ErrorBoundary>
    </div>
  )
}

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <AuthProvider>
          <CallProvider>
            <Routes>
              {/* Public Routes */}
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />

              {/* Protected Dashboard Routes */}
              <Route
                path="/*"
                element={
                  <ProtectedRoute>
                    <TeamsLayout />
                  </ProtectedRoute>
                }
              />
            </Routes>
          </CallProvider>
        </AuthProvider>
      </ThemeProvider>
    </ErrorBoundary>
  )
}

export default App
