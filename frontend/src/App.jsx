import { Suspense, lazy, useEffect } from 'react'
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom'
import { ChakraProvider, ColorModeScript, Spinner, Center } from '@chakra-ui/react'
import Layout from './components/layout/Layout'
import ProtectedRoute from './components/auth/ProtectedRoute'
import Login from './pages/Login'
import NotFound from './pages/NotFound'
import { authService } from './services/authService'
import theme from './theme'

const Overview = lazy(() => import('./pages/Overview'))
const LiveData = lazy(() => import('./pages/library/LiveData'))
const FootfallDashboard = lazy(() => import('./pages/library/FootfallDashboard'))
const MonthlyReport = lazy(() => import('./pages/MonthlyReport'))
const Assistant = lazy(() => import('./pages/Assistant'))
const Resources = lazy(() => import('./pages/Resources'))
const CreateAccount = lazy(() => import('./pages/CreateAccount'))
const People = lazy(() => import('./pages/People'))
const Forecast = lazy(() => import('./pages/Forecast'))

const LoadingFallback = () => (
  <Center h="60vh">
    <Spinner size="lg" color="brand.500" thickness="3px" />
  </Center>
)

function App() {
  // Check token expiry on start and refresh if needed
  useEffect(() => {
    authService.init().catch((err) => console.error('Auth initialization error:', err))
  }, [])

  return (
    <>
      <ColorModeScript initialColorMode={theme.config.initialColorMode} />
      <ChakraProvider theme={theme}>
        <Router>
          <Suspense fallback={<LoadingFallback />}>
            <Routes>
              <Route path="/login" element={<Login />} />

              <Route
                element={
                  <ProtectedRoute>
                    <Layout />
                  </ProtectedRoute>
                }
              >
                <Route path="/" element={<Overview />} />
                <Route path="/live" element={<LiveData />} />
                <Route path="/footfall" element={<FootfallDashboard />} />
                <Route path="/forecast" element={<Forecast />} />
                <Route path="/reports" element={<MonthlyReport />} />
                <Route path="/assistant" element={<Assistant />} />
                <Route path="/resources" element={<Resources />} />
                <Route path="/create-account" element={<CreateAccount />} />
                <Route path="/people" element={<People />} />
                <Route path="/people/:code" element={<People />} />
                {/* old URL kept so bookmarks still work */}
                <Route path="/library-management" element={<Navigate to="/live" replace />} />
              </Route>

              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </Router>
      </ChakraProvider>
    </>
  )
}

export default App
