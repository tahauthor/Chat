// Pluggable virus scan hook.
// For production: integrate ClamAV (clamd) or a managed scanning service.

export async function scanBufferForViruses(_buf: Buffer): Promise<{ clean: true } | { clean: false; reason: string }> {
  // Stub implementation (always clean).
  return { clean: true };
}

