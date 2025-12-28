import React from "react";
import { Button, Card, CardContent, Stack, TextField, Typography } from "@mui/material";
import { apiFetch } from "../api/client";

function urlBase64ToUint8Array(base64String: string) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) outputArray[i] = rawData.charCodeAt(i);
  return outputArray;
}

export function NotificationsPage() {
  const [email, setEmail] = React.useState("");
  const [status, setStatus] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  async function subscribePush() {
    setError(null);
    setStatus(null);
    try {
      const cfg = await apiFetch<{ vapidPublicKey: string | null }>("/api/notifications/config");
      if (!cfg.vapidPublicKey) throw new Error("vapid_not_configured");
      const reg = await navigator.serviceWorker.register("/sw.js");
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(cfg.vapidPublicKey),
      });
      await apiFetch("/api/notifications/push/subscribe", { method: "POST", body: JSON.stringify(sub) });
      setStatus("Push subscription saved.");
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "push_subscribe_failed");
    }
  }

  async function sendTestEmail() {
    setError(null);
    setStatus(null);
    try {
      await apiFetch("/api/notifications/email/test", { method: "POST", body: JSON.stringify({ to: email }) });
      setStatus("Email sent (or logged in dev).");
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "email_failed");
    }
  }

  async function sendTestPush() {
    setError(null);
    setStatus(null);
    try {
      const r = await apiFetch<{ delivered: number }>("/api/notifications/push/test", { method: "POST", body: "{}" });
      setStatus(`Push sent to ${r.delivered} subscription(s).`);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "push_failed");
    }
  }

  return (
    <Stack spacing={2}>
      <Typography variant="h5" fontWeight={800}>
        Notifications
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

      <Card>
        <CardContent>
          <Stack spacing={2}>
            <Button onClick={subscribePush} variant="outlined">
              Enable push notifications
            </Button>
            <Button onClick={sendTestPush} variant="outlined">
              Send test push
            </Button>
          </Stack>
        </CardContent>
      </Card>

      <Card>
        <CardContent>
          <Stack spacing={2}>
            <TextField label="Test email recipient" value={email} onChange={(e) => setEmail(e.target.value)} />
            <Button onClick={sendTestEmail} disabled={!email}>
              Send test email
            </Button>
          </Stack>
        </CardContent>
      </Card>
    </Stack>
  );
}

