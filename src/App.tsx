import { lazy, Suspense } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { ErrorBoundary, ScrollToTop } from './components/layout/ErrorBoundary'
import { Layout } from './components/layout/Layout'
import { LanguageProvider } from './context/LanguageContext'
import { SearchProvider } from './context/SearchContext'
import { WatchlistProvider } from './context/WatchlistContext'
import { StreamingProvider } from './context/StreamingContext'
import { PlaybackProvider } from './context/PlaybackContext'
import { AuthProvider } from './context/AuthContext'
import styles from './App.module.css'

const Home = lazy(() => import('./pages/Home'))
const Browse = lazy(() => import('./pages/Browse'))
const People = lazy(() => import('./pages/People'))
const Watchlist = lazy(() => import('./pages/Watchlist'))
const TitleDetails = lazy(() => import('./pages/TitleDetails'))
const PersonDetails = lazy(() => import('./pages/PersonDetails'))
const About = lazy(() => import('./pages/About'))
const Watch = lazy(() => import('./pages/Watch'))
const Login = lazy(() => import('./pages/Login'))
const AuthCallback = lazy(() => import('./pages/AuthCallback'))
const Account = lazy(() => import('./pages/Account'))
const NotFound = lazy(() => import('./pages/NotFound'))

function Loading() {
  return (
    <div className={styles.loading} role="status" aria-live="polite">
      <span className={styles.mark}>CINEMAX</span>
      <span className={styles.line} />
    </div>
  )
}

export default function App() {
  return (
    <ErrorBoundary>
      <LanguageProvider>
        <AuthProvider>
        <SearchProvider>
          <WatchlistProvider>
            <StreamingProvider>
            <PlaybackProvider>
            <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '') || '/'}>
            <ScrollToTop />
            <Suspense fallback={<Loading />}>
              <Routes>
                <Route element={<Layout />}>
                  <Route index element={<Home />} />
                  <Route path="browse" element={<Browse />} />
                  <Route path="movies" element={<Browse presetType="movie" />} />
                  <Route path="television" element={<Browse presetType="series" />} />
                  <Route path="anime" element={<Browse presetType="anime" />} />
                  <Route path="people" element={<People />} />
                  <Route path="watchlist" element={<Watchlist />} />
                  <Route path="title/:id" element={<TitleDetails />} />
                  <Route path="watch/:id" element={<Watch />} />
                  <Route path="person/:id" element={<PersonDetails />} />
                  <Route path="login" element={<Login />} />
                  <Route path="auth/callback" element={<AuthCallback />} />
                  <Route path="account" element={<Account />} />
                  <Route path="about" element={<About />} />
                  <Route path="*" element={<NotFound />} />
                </Route>
              </Routes>
              </Suspense>
            </BrowserRouter>
            </PlaybackProvider>
            </StreamingProvider>
          </WatchlistProvider>
        </SearchProvider>
        </AuthProvider>
      </LanguageProvider>
    </ErrorBoundary>
  )
}
