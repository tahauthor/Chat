import React from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { apiFetch, refreshCsrfToken } from "./api/client";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { AppShell } from "./components/AppShell";
import { LoginPage } from "./pages/Login";
import { RegisterPage } from "./pages/Register";
import { ResetPasswordPage } from "./pages/ResetPassword";
import { GroupsPage } from "./pages/Groups";
import { MessagesPage } from "./pages/Messages";
import { FilesPage } from "./pages/Files";
import { PaymentsPage } from "./pages/Payments";
import { NotificationsPage } from "./pages/Notifications";

type User = { id: string; email: string; display_name?: string | null; displayName?: string | null };

export function App() {
  const [user, setUser] = React.useState<User | null>(null);
  const [booting, setBooting] = React.useState(true);

  const loadMe = React.useCallback(async () => {
    await refreshCsrfToken().catch(() => {});
    const r = await apiFetch<{ user: User | null }>("/api/auth/me").catch(() => ({ user: null }));
    setUser(r.user);
  }, []);

  React.useEffect(() => {
    loadMe().finally(() => setBooting(false));
  }, [loadMe]);

  async function logout() {
    await apiFetch("/api/auth/logout", { method: "POST", body: "{}" }).catch(() => {});
    setUser(null);
  }

  if (booting) return null;

  return (
    <Routes>
      <Route path="/" element={<Navigate to={user ? "/app/groups" : "/login"} replace />} />
      <Route path="/login" element={<LoginPage onAuthed={loadMe} />} />
      <Route path="/register" element={<RegisterPage onAuthed={loadMe} />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />

      <Route
        path="/app/*"
        element={
          <ProtectedRoute user={user}>
            <AppShell onLogout={logout}>
              <Routes>
                <Route path="/" element={<Navigate to="/app/groups" replace />} />
                <Route path="groups" element={<GroupsPage />} />
                <Route path="messages" element={<MessagesPage />} />
                <Route path="files" element={<FilesPage />} />
                <Route path="payments" element={<PaymentsPage />} />
                <Route path="notifications" element={<NotificationsPage />} />
              </Routes>
            </AppShell>
          </ProtectedRoute>
        }
      />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

