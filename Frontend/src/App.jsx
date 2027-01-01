import { Suspense, lazy } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import ErrorBoundary from './components/ErrorBoundary';
import ProtectedRoute from './components/ProtectedRoute';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import TitleManager from './components/TitleManager';
import ScrollToTop from './components/ScrollToTop';
import Loader from './components/Loader';

// Eager Pages
import Landing from './pages/Landing';
import Home from './pages/Home';

// Lazy Pages
const Browse = lazy(() => import('./pages/Browse'));
const AnimeDetails = lazy(() => import('./pages/AnimeDetails'));
const Watch = lazy(() => import('./pages/Watch'));
const CharacterDetails = lazy(() => import('./pages/CharacterDetails'));
const MangaBrowse = lazy(() => import('./pages/MangaBrowse'));
const MangaDetails = lazy(() => import('./pages/MangaDetails'));
const ReadManga = lazy(() => import('./pages/ReadManga'));
const TopManga = lazy(() => import('./pages/TopManga'));
const Search = lazy(() => import('./pages/Search'));
const Seasonal = lazy(() => import('./pages/Seasonal'));
const Random = lazy(() => import('./pages/Random'));
const Recommendations = lazy(() => import('./pages/Recommendations'));
const TopAnime = lazy(() => import('./pages/TopAnime'));
const PulseFeed = lazy(() => import('./pages/PulseFeed'));
const PulseDetail = lazy(() => import('./pages/PulseDetail'));
const PulseStudio = lazy(() => import('./pages/PulseStudio'));
const MyPulses = lazy(() => import('./pages/MyPulses'));
const Login = lazy(() => import('./pages/Login'));
const Register = lazy(() => import('./pages/Register'));
const Profile = lazy(() => import('./pages/Profile'));
const Watchlist = lazy(() => import('./pages/Watchlist'));
const ListsBrowse = lazy(() => import('./pages/ListsBrowse'));
const ListDetail = lazy(() => import('./pages/ListDetail'));
const ListEditor = lazy(() => import('./pages/ListEditor'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Settings = lazy(() => import('./pages/Settings'));
const About = lazy(() => import('./pages/About'));
const Contact = lazy(() => import('./pages/Contact'));
const Privacy = lazy(() => import('./pages/Privacy'));
const Terms = lazy(() => import('./pages/Terms'));
const NotFound = lazy(() => import('./pages/NotFound'));

function AppLayout() {
  const location = useLocation();
  const isReader = location.pathname.startsWith('/read');
  const isAuthPage = location.pathname === '/login' || location.pathname === '/register';

  return (
    <div className="min-h-screen bg-dark-100 flex flex-col">
      {!isReader && !isAuthPage && <Navbar />}
      <main className={`flex-1 ${isReader || isAuthPage ? 'pt-0' : 'pt-20 sm:pt-24'}`}>
        <Suspense fallback={<Loader fullScreen />}>
          <Routes>
          {/* Public Routes */}
          <Route path="/" element={<Landing />} />
          <Route path="/home" element={<Home />} />
          <Route path="/browse" element={<Browse />} />
          <Route path="/anime/top" element={<TopAnime />} />
          <Route path="/anime/:id" element={<AnimeDetails />} />
          <Route path="/watch/:id" element={<Watch />} />
          <Route path="/watch/:id/:episode" element={<Watch />} />
          <Route path="/character/:id" element={<CharacterDetails />} />
          <Route path="/manga" element={<MangaBrowse />} />
          <Route path="/manga/top" element={<TopManga />} />
          <Route path="/manga/:id" element={<MangaDetails />} />
          <Route path="/read/:id" element={<ReadManga />} />
          <Route path="/read/:id/:chapter" element={<ReadManga />} />
          <Route path="/pulse" element={<PulseFeed />} />
          <Route path="/pulse/:slug" element={<PulseDetail />} />
          <Route path="/lists" element={<ListsBrowse />} />
          <Route path="/lists/:id" element={<ListDetail />} />
          <Route path="/search" element={<Search />} />
          <Route path="/seasonal" element={<Seasonal />} />
          <Route path="/random" element={<Random />} />
          <Route path="/recommendations" element={<Recommendations />} />
          <Route path="/reviews" element={<Navigate to="/browse" replace />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          
          {/* Footer Pages */}
          <Route path="/about" element={<About />} />
          <Route path="/contact" element={<Contact />} />
          <Route path="/privacy" element={<Privacy />} />
          <Route path="/terms" element={<Terms />} />

          {/* Protected Routes */}
          <Route
            path="/pulse/write"
            element={
              <ProtectedRoute>
                <PulseStudio />
              </ProtectedRoute>
            }
          />
          <Route
            path="/pulse/edit/:id"
            element={
              <ProtectedRoute>
                <PulseStudio />
              </ProtectedRoute>
            }
          />
          <Route
            path="/pulse/my-pulses"
            element={
              <ProtectedRoute>
                <MyPulses />
              </ProtectedRoute>
            }
          />
          <Route
            path="/profile"
            element={
              <ProtectedRoute>
                <Profile />
              </ProtectedRoute>
            }
          />
          <Route
            path="/watchlist"
            element={
              <ProtectedRoute>
                <Watchlist />
              </ProtectedRoute>
            }
          />
          <Route
            path="/lists/new"
            element={
              <ProtectedRoute>
                <ListEditor />
              </ProtectedRoute>
            }
          />
          <Route
            path="/lists/:id/edit"
            element={
              <ProtectedRoute>
                <ListEditor />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <Dashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/settings"
            element={
              <ProtectedRoute>
                <Settings />
              </ProtectedRoute>
            }
          />

          {/* 404 */}
          <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </main>
      {!isReader && !isAuthPage && <Footer />}
    </div>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <Router>
          <ScrollToTop />
          <TitleManager />
          <AppLayout />
        </Router>
      </AuthProvider>
    </ErrorBoundary>
  );
}

export default App;
