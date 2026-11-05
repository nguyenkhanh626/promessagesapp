import { Navigate, Route, Routes } from 'react-router-dom'
import { ActivityBar } from './components/ActivityBar'
import { TopHeader } from './components/TopHeader'
import { ProtectedRoute } from './components/ProtectedRoute'
import { AuthProvider } from './context/AuthContext'
import { CallProvider } from './context/CallContext'
import { NotificationProvider } from './context/NotificationContext'
import { ThemeProvider } from './context/ThemeContext'
import { ErrorBoundary } from './components/ErrorBoundary'
import { LoginPage } from './pages/LoginPage'
import { RegisterPage } from './pages/RegisterPage'
import { ForgotPasswordPage } from './pages/ForgotPasswordPage'
import { AccountSecurityPage } from './pages/AccountSecurityPage'
import { ActivityPage } from './pages/ActivityPage'
import { ChatPage } from './pages/ChatPage'
import { CallsPage } from './pages/CallsPage'
import { FriendsPage } from './pages/FriendsPage'
import { WhiteboardPage } from './pages/WhiteboardPage'
import { AiAssistantPage } from './pages/AiAssistantPage'
import { IncomingCallModal } from './components/calling/IncomingCallModal'
import { ActiveCallModal } from './components/calling/ActiveCallModal'
import { FloatingCallBar } from './components/calling/FloatingCallBar'
import './App.css'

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
              <Route path="activity" element={<ActivityPage />} />
              <Route path="chat" element={<ChatPage />} />
              <Route path="friends" element={<FriendsPage />} />
              <Route path="teams" element={<Navigate to="/friends" replace />} />
              <Route path="calls" element={<CallsPage />} />
              <Route path="whiteboard" element={<WhiteboardPage />} />
              <Route path="ai-assistant" element={<AiAssistantPage />} />
              <Route path="profile" element={<AccountSecurityPage />} />
              <Route path="settings" element={<AccountSecurityPage />} />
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
          <NotificationProvider>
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
          </NotificationProvider>
        </AuthProvider>
      </ThemeProvider>
    </ErrorBoundary>
  )
}

export default App
