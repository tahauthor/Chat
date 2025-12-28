import React from "react";
import { Box, Button, Card, CardContent, Stack, TextField, Typography } from "@mui/material";
import { Link as RouterLink, useNavigate, useSearchParams } from "react-router-dom";
import { apiFetch } from "../api/client";

export function ResetPasswordPage() {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const token = params.get("token");

  const [email, setEmail] = React.useState("");
  const [newPassword, setNewPassword] = React.useState("");
  const [status, setStatus] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);

  async function requestReset(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setStatus(null);
    try {
      await apiFetch<{ ok: true }>("/api/auth/password-reset/request", {
        method: "POST",
        body: JSON.stringify({ email }),
      });
      setStatus("If an account exists for that email, a reset link has been sent.");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "request_failed");
    } finally {
      setLoading(false);
    }
  }

  async function confirmReset(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    setLoading(true);
    setError(null);
    setStatus(null);
    try {
      await apiFetch<{ ok: true }>("/api/auth/password-reset/confirm", {
        method: "POST",
        body: JSON.stringify({ token, newPassword }),
      });
      setStatus("Password updated. You can now sign in.");
      nav("/login");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "reset_failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Box sx={{ minHeight: "100vh", display: "grid", placeItems: "center", p: 2 }}>
      <Card sx={{ width: "100%", maxWidth: 480 }}>
        <CardContent>
          <Stack spacing={2}>
            <Typography variant="h5" fontWeight={800}>
              Reset password
            </Typography>
            {status && (
              <Typography color="success.main" variant="body2">
                {status}
              </Typography>
            )}
            {error && (
              <Typography color="error" variant="body2">
                {error}
              </Typography>
            )}

            {!token ? (
              <Box component="form" onSubmit={requestReset}>
                <Stack spacing={2}>
                  <TextField label="Email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
                  <Button type="submit" disabled={loading}>
                    {loading ? "Sending..." : "Send reset link"}
                  </Button>
                </Stack>
              </Box>
            ) : (
              <Box component="form" onSubmit={confirmReset}>
                <Stack spacing={2}>
                  <TextField
                    label="New password"
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    autoComplete="new-password"
                  />
                  <Button type="submit" disabled={loading}>
                    {loading ? "Updating..." : "Update password"}
                  </Button>
                </Stack>
              </Box>
            )}

            <Button component={RouterLink} to="/login" variant="text">
              Back to sign in
            </Button>
          </Stack>
        </CardContent>
      </Card>
    </Box>
  );
}

