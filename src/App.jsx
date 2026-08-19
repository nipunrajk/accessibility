import { Routes, Route, Navigate } from "react-router-dom";
import { Suspense, lazy } from "react";
import ErrorBoundary from "./components/ErrorBoundary";
import LoadingState from "./components/LoadingState";
import RadixThemeProvider from "./components/ThemeProvider";
import { ThemeProvider } from "./contexts/ThemeContext";
import { AnalysisProvider } from "./contexts/AnalysisContext";
import {
  ProtectedRoute,
  GuestRoute,
  RootRedirect,
} from "./components/ProtectedRoute";

const SignUp = lazy(() => import("./pages/SignUp"));
const Login = lazy(() => import("./pages/Login"));
const ForgotPassword = lazy(() => import("./pages/ForgotPassword"));
const ResetPassword = lazy(() => import("./pages/ResetPassword"));
const Terms = lazy(() => import("./pages/Terms"));
const Privacy = lazy(() => import("./pages/Privacy"));
const Analyzer = lazy(() => import("./pages/Analyzer"));
const Schedules = lazy(() => import("./pages/Schedules"));
const AIFix = lazy(() => import("./pages/AIFix"));
const GitHubConfig = lazy(() => import("./pages/GitHubConfig"));

function App() {
  return (
    <ThemeProvider>
      <RadixThemeProvider>
        <AnalysisProvider>
          <ErrorBoundary fallbackMessage="The application encountered an unexpected error. Please refresh the page to continue.">
            <Suspense fallback={<LoadingState />}>
              <Routes>
                <Route path="/" element={<RootRedirect />} />

                <Route
                  path="/signup"
                  element={
                    <GuestRoute>
                      <SignUp />
                    </GuestRoute>
                  }
                />
                <Route
                  path="/login"
                  element={
                    <GuestRoute>
                      <Login />
                    </GuestRoute>
                  }
                />
                <Route
                  path="/forgot-password"
                  element={
                    <GuestRoute>
                      <ForgotPassword />
                    </GuestRoute>
                  }
                />
                <Route path="/reset-password" element={<ResetPassword />} />
                <Route path="/terms" element={<Terms />} />
                <Route path="/privacy" element={<Privacy />} />

                <Route
                  path="/analyzer"
                  element={
                    <ProtectedRoute>
                      <Analyzer />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/analyze/:id"
                  element={
                    <ProtectedRoute>
                      <Analyzer />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/schedules"
                  element={
                    <ProtectedRoute>
                      <Schedules />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/ai-fix"
                  element={
                    <ProtectedRoute>
                      <AIFix />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/github-config"
                  element={
                    <ProtectedRoute>
                      <GitHubConfig />
                    </ProtectedRoute>
                  }
                />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
          </ErrorBoundary>
        </AnalysisProvider>
      </RadixThemeProvider>
    </ThemeProvider>
  );
}

export default App;
