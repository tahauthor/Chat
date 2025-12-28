import React from "react";
import { Box, Button, Card, CardContent, LinearProgress, Stack, Typography } from "@mui/material";
import { apiFetch, getCsrfToken, refreshCsrfToken, CSRF_HEADER_NAME } from "../api/client";

type FileRow = {
  id: string;
  original_filename: string;
  content_type: string;
  bytes: string;
  visibility: string;
  created_at: string;
};

export function FilesPage() {
  const [files, setFiles] = React.useState<FileRow[]>([]);
  const [error, setError] = React.useState<string | null>(null);
  const [progress, setProgress] = React.useState<number | null>(null);

  async function load() {
    const r = await apiFetch<{ files: FileRow[] }>("/api/files");
    setFiles(r.files);
  }

  React.useEffect(() => {
    load().catch((e) => setError(e.message));
  }, []);

  async function upload(file: File) {
    setError(null);
    setProgress(0);
    await refreshCsrfToken();
    const csrf = getCsrfToken();
    if (!csrf) throw new Error("csrf_missing");

    const form = new FormData();
    form.append("file", file);
    form.append("visibility", "private");

    await new Promise<void>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", "/api/files/upload");
      xhr.withCredentials = true;
      xhr.setRequestHeader(CSRF_HEADER_NAME, csrf);
      xhr.upload.onprogress = (e) => {
        if (!e.lengthComputable) return;
        setProgress(Math.round((e.loaded / e.total) * 100));
      };
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) resolve();
        else {
          try {
            const j = JSON.parse(xhr.responseText);
            reject(new Error(j?.error ?? "upload_failed"));
          } catch {
            reject(new Error("upload_failed"));
          }
        }
      };
      xhr.onerror = () => reject(new Error("upload_failed"));
      xhr.send(form);
    });

    setProgress(null);
    await load();
  }

  async function download(fileId: string) {
    const r = await apiFetch<{ url: string }>(`/api/files/${fileId}/download`);
    window.open(r.url, "_blank", "noopener,noreferrer");
  }

  return (
    <Stack spacing={2}>
      <Typography variant="h5" fontWeight={800}>
        Files
      </Typography>
      {error && (
        <Typography color="error" variant="body2">
          {error}
        </Typography>
      )}
      <Card>
        <CardContent>
          <Stack spacing={2}>
            <Button component="label" variant="outlined">
              Upload file
              <input
                type="file"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  upload(f).catch((err: unknown) => setError(err instanceof Error ? err.message : "upload_failed"));
                }}
              />
            </Button>
            {progress !== null && (
              <Box>
                <Typography variant="body2" color="text.secondary">
                  Uploading… {progress}%
                </Typography>
                <LinearProgress variant="determinate" value={progress} />
              </Box>
            )}
          </Stack>
        </CardContent>
      </Card>

      <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", md: "repeat(2, 1fr)" } }}>
        {files.map((f) => (
          <Card key={f.id} variant="outlined">
            <CardContent>
              <Typography fontWeight={700}>{f.original_filename}</Typography>
              <Typography variant="body2" color="text.secondary">
                {f.content_type} • {Math.round(Number(f.bytes) / 1024)} KB
              </Typography>
              <Stack direction="row" spacing={1} sx={{ mt: 1 }}>
                <Button onClick={() => download(f.id)} size="small" variant="outlined">
                  Download
                </Button>
              </Stack>
            </CardContent>
          </Card>
        ))}
      </Box>
    </Stack>
  );
}

