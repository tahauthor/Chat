import React from "react";
import { Box, Button, Card, CardContent, Stack, TextField, Typography } from "@mui/material";
import { apiFetch } from "../api/client";

type Group = { id: string; name: string; created_at: string };

export function GroupsPage() {
  const [groups, setGroups] = React.useState<Group[]>([]);
  const [name, setName] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);

  async function load() {
    const r = await apiFetch<{ groups: Group[] }>("/api/groups");
    setGroups(r.groups);
  }

  React.useEffect(() => {
    load().catch((e) => setError(e.message));
  }, []);

  async function create() {
    setError(null);
    try {
      await apiFetch<{ group: Group }>("/api/groups", { method: "POST", body: JSON.stringify({ name }) });
      setName("");
      await load();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "create_failed");
    }
  }

  return (
    <Stack spacing={2}>
      <Typography variant="h5" fontWeight={800}>
        Groups
      </Typography>
      {error && (
        <Typography color="error" variant="body2">
          {error}
        </Typography>
      )}
      <Card>
        <CardContent>
          <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
            <TextField label="New group name" value={name} onChange={(e) => setName(e.target.value)} fullWidth />
            <Button onClick={create} disabled={!name.trim()}>
              Create
            </Button>
          </Stack>
        </CardContent>
      </Card>
      <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", md: "repeat(2, 1fr)" } }}>
        {groups.map((g) => (
          <Card key={g.id} variant="outlined">
            <CardContent>
              <Typography fontWeight={700}>{g.name}</Typography>
              <Typography variant="body2" color="text.secondary">
                {new Date(g.created_at).toLocaleString()}
              </Typography>
            </CardContent>
          </Card>
        ))}
      </Box>
    </Stack>
  );
}

