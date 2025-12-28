CREATE TABLE IF NOT EXISTS file_downloads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  file_id uuid NOT NULL REFERENCES files(id) ON DELETE RESTRICT,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  downloaded_at timestamptz NOT NULL DEFAULT now(),
  ip inet,
  user_agent text
);

CREATE INDEX IF NOT EXISTS idx_file_downloads_tenant_id ON file_downloads(tenant_id);
CREATE INDEX IF NOT EXISTS idx_file_downloads_file_id ON file_downloads(file_id);

ALTER TABLE file_downloads ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS file_downloads_isolation ON file_downloads;
CREATE POLICY file_downloads_isolation ON file_downloads
  USING (tenant_id = current_tenant_id() AND user_id = current_user_id())
  WITH CHECK (tenant_id = current_tenant_id() AND user_id = current_user_id());

