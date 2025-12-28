import React from "react";
import { Box, Button, Card, CardContent, Stack, TextField, Typography } from "@mui/material";
import { Link as RouterLink, useNavigate, useSearchParams } from "react-router-dom";
import { apiFetch, refreshCsrfToken } from "../api/client";

export function LoginPage(props: { onAuthed: () => Promise<void> }) {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [error, setError] = React.useState<string | null>(params.get("error"));
  const [loading, setLoading] = React.useState(false);

  React.useEffect(() => {
    refreshCsrfToken().catch(() => {});
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await apiFetch<{ user: unknown }>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      await props.onAuthed();
      nav("/app/groups");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "login_failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Box sx={{ minHeight: "100vh", display: "grid", placeItems: "center", p: 2 }}>
      <Card sx={{ width: "100%", maxWidth: 440 }}>
        <CardContent>
          <Stack spacing={2}>
            <Typography variant="h5" fontWeight={800}>
              Sign in
            </Typography>
            {error && (
              <Typography color="error" variant="body2">
                {error}
              </Typography>
            )}
            <Box component="form" onSubmit={submit}>
              <Stack spacing={2}>
                <TextField label="Email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
                <TextField
                  label="Password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                />
                <Button type="submit" disabled={loading}>
                  {loading ? "Signing in..." : "Sign in"}
                </Button>
              </Stack>
            </Box>

            <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
              <Button component={RouterLink} to="/register" variant="text">
                Create account
              </Button>
              <Button component={RouterLink} to="/reset-password" variant="text">
                Forgot password
              </Button>
            </Stack>

            <Stack spacing={1}>
              <Typography variant="body2" color="text.secondary">
                Or continue with:
              </Typography>
              <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
                <Button component="a" href="/api/auth/oauth/google" variant="outlined">
                  Google
                </Button>
                <Button component="a" href="/api/auth/oauth/github" variant="outlined">
                  GitHub
                </Button>
                <Button component="a" href="/api/auth/oauth/facebook" variant="outlined">
                  Facebook
                </Button>
              </Stack>
            </Stack>
          </Stack>
        </CardContent>
      </Card>
    </Box>
  );
}

