import React from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { Dashboard } from './pages/Dashboard';
import { ProblemList } from './pages/ProblemList';
import { ProblemDetail } from './pages/ProblemDetail';
import { SubmissionHistory } from './pages/SubmissionHistory';
import { SubmissionDetail } from './pages/SubmissionDetail';
import { UserProgress } from './pages/UserProgress';
import { Login } from './pages/Login';
import { Register } from './pages/Register';
import { VerifyEmail } from './pages/VerifyEmail';
import { ForgotPassword } from './pages/ForgotPassword';
import { ResetPassword } from './pages/ResetPassword';
import { PatternList } from './pages/PatternList';
import { PatternDetail } from './pages/PatternDetail';
import { ConceptDetective } from './pages/ConceptDetective';
import { RequireAuth } from './components/RequireAuth';
import { LandingPage } from './pages/LandingPage';
import { LandingNavbar } from './components/LandingNavbar';
import { LandingFooter } from './components/LandingFooter';
import { AppSidebar } from './components/AppSidebar';
import { Connections } from './pages/Connections';
import { SettingsPage } from './pages/SettingsPage';
const WorkspaceFooter = () => {
    const { pathname } = useLocation();
    return /^\/problems\/[^/]+\/?$/.test(pathname) ? null : <Footer />;
};
const AppFrame = () => {
    const pathname = useLocation().pathname;
    const landing = pathname === '/';
    const auth = ['/login', '/register', '/verify-email', '/forgot-password', '/reset-password'].includes(pathname);
    const dashboard = pathname === '/dashboard' || pathname === '/detective' || pathname === '/submissions' || /^\/submissions\/[^/]+\/?$/.test(pathname) || pathname === '/progress' || pathname === '/settings' || pathname === '/settings/connections' || pathname === '/problems' || /^\/patterns(?:\/[^/]+)?\/?$/.test(pathname);
    const workspace = /^\/problems\/[^/]+\/?$/.test(pathname);
    return <div className={`flex min-h-screen ${dashboard ? 'flex-col bg-ember-bg text-ember-text lg:flex-row' : workspace ? 'flex-col bg-ember-bg text-ember-text lg:h-dvh lg:overflow-hidden' : auth ? 'flex-col se-app' : `flex-col ${landing ? 'se-app' : 'bg-slate-950 text-slate-100'}`}`}>
          {landing ? <LandingNavbar/> : dashboard ? <AppSidebar/> : workspace || auth ? null : <Navbar />}
          <main className="min-w-0 min-h-0 flex-1">
            <Routes>
              <Route path="/" element={<LandingPage />}/>
              <Route path="/dashboard" element={<Dashboard />}/>
              <Route path="/settings/connections" element={<RequireAuth><Connections /></RequireAuth>}/>
              <Route path="/settings" element={<RequireAuth><SettingsPage /></RequireAuth>}/>
              <Route path="/problems" element={<ProblemList />}/>
              <Route path="/problems/:slug" element={<ProblemDetail />}/>
              <Route path="/patterns" element={<PatternList />}/>
              <Route path="/patterns/:slug" element={<PatternDetail />}/>
              <Route path="/detective" element={<ConceptDetective />}/>
              <Route path="/submissions" element={<RequireAuth><SubmissionHistory /></RequireAuth>}/>
              <Route path="/submissions/:id" element={<RequireAuth><SubmissionDetail /></RequireAuth>}/>
              <Route path="/progress" element={<RequireAuth><UserProgress /></RequireAuth>}/>
              <Route path="/login" element={<Login />}/>
              <Route path="/register" element={<Register />}/>
              <Route path="/verify-email" element={<VerifyEmail />}/>
              <Route path="/forgot-password" element={<ForgotPassword />}/>
              <Route path="/reset-password" element={<ResetPassword />}/>
              <Route path="*" element={<Navigate to="/" replace/>}/>
            </Routes>
          </main>
          {landing ? <LandingFooter/> : dashboard || auth ? null : <WorkspaceFooter />}
        </div>;
};
export const App = () => {
    return (<AuthProvider>
      <BrowserRouter>
        <AppFrame />
      </BrowserRouter>
    </AuthProvider>);
};
export default App;
