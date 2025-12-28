import React from "react";
import { Box, Button, Card, CardContent, MenuItem, Stack, TextField, Typography } from "@mui/material";
import { apiFetch } from "../api/client";

type Group = { id: string; name: string };
type Msg = { id: string; body: string; author_id: string; created_at: string };

export function MessagesPage() {
  const [groups, setGroups] = React.useState<Group[]>([]);
  const [groupId, setGroupId] = React.useState<string>("");
  const [messages, setMessages] = React.useState<Msg[]>([]);
  const [body, setBody] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    apiFetch<{ groups: Group[] }>("/api/groups")
      .then((r) => {
        setGroups(r.groups);
        if (r.groups[0]?.id) setGroupId(r.groups[0].id);
      })
      .catch((e) => setError(e.message));
  }, []);

  React.useEffect(() => {
    if (!groupId) return;
    apiFetch<{ messages: Msg[] }>(`/api/groups/${groupId}/messages`)
      .then((r) => setMessages(r.messages))
      .catch((e) => setError(e.message));
  }, [groupId]);

  async function send() {
    setError(null);
    try {
      await apiFetch(`/api/groups/${groupId}/messages`, { method: "POST", body: JSON.stringify({ body }) });
      setBody("");
      const r = await apiFetch<{ messages: Msg[] }>(`/api/groups/${groupId}/messages`);
      setMessages(r.messages);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "send_failed");
    }
  }

  return (
    <Stack spacing={2}>
      <Typography variant="h5" fontWeight={800}>
        Messages
      </Typography>
      {error && (
        <Typography color="error" variant="body2">
          {error}
        </Typography>
      )}

      <Card>
        <CardContent>
          <Stack direction={{ xs: "column", sm: "row" }} spacing={1} alignItems={{ sm: "center" }}>
            <TextField select label="Group" value={groupId} onChange={(e) => setGroupId(e.target.value)} fullWidth>
              {groups.map((g) => (
                <MenuItem key={g.id} value={g.id}>
                  {g.name}
                </MenuItem>
              ))}
            </TextField>
            <TextField
              label="Message"
              value={body}
              onChange={(e) => setBody(e.target.value)}
              fullWidth
              placeholder="Write a message…"
            />
            <Button onClick={send} disabled={!groupId || !body.trim()}>
              Send
            </Button>
          </Stack>
        </CardContent>
      </Card>

      <Box sx={{ display: "grid", gap: 1 }}>
        {messages.map((m) => (
          <Card key={m.id} variant="outlined">
            <CardContent>
              <Typography>{m.body}</Typography>
              <Typography variant="caption" color="text.secondary">
                {new Date(m.created_at).toLocaleString()}
              </Typography>
            </CardContent>
          </Card>
        ))}
      </Box>
    </Stack>
  );
}

