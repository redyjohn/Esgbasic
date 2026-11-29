import { Routes, Route, useNavigate, useLocation, Navigate } from 'react-router-dom'
import WelcomePage from './components/WelcomePage'
import HomePage from './components/HomePage'
import QuizPage from './components/QuizPage'
import Footer from './components/Footer'
import './App.css'

function App() {
  const navigate = useNavigate()

  return (
    <div className="App">
      <div className="app-content">
        <Routes>
          <Route
            path="/"
            element={
              <WelcomePage onNavigate={(page) => navigate(page === 'welcome' ? '/' : `/${page}`)} />
            }
          />
          <Route
            path="/practice"
            element={
              <HomePage
                onStartQuiz={(config) => navigate('/quiz', { state: { config } })}
                onBack={() => navigate('/')}
              />
            }
          />
          <Route path="/quiz" element={<QuizPageWrapper onBack={() => navigate('/practice')} />} />
        </Routes>
      </div>
      <Footer />
    </div>
  )
}

function QuizPageWrapper({ onBack }) {
  const location = useLocation()
  const quizConfig = location?.state?.config

  if (!quizConfig) {
    return <Navigate to="/" replace />
  }

  return <QuizPage quizConfig={quizConfig} onBack={onBack} />
}

export default App