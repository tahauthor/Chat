import "express-session";

declare module "express-session" {
  interface SessionData {
    user?: { id: string; tenantId: string };
    csrfToken?: string;
    oauthState?: Partial<Record<"google" | "github" | "facebook", string>>;
  }
}

