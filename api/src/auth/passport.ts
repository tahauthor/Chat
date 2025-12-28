import passport from "passport";
import { Strategy as GoogleStrategy, type Profile as GoogleProfile } from "passport-google-oauth20";
import { Strategy as GitHubStrategy, type Profile as GitHubProfile } from "passport-github2";
import { Strategy as FacebookStrategy, type Profile as FacebookProfile } from "passport-facebook";
import { config } from "../config.js";
import { withTx } from "../db/pool.js";

type OAuthProfile = GoogleProfile | GitHubProfile | FacebookProfile;

type AuthedUser = { id: string; tenant_id: string; email: string; display_name: string | null };

async function findOrCreateUserFromOAuth(provider: string, profile: OAuthProfile) {
  const providerAccountId = profile.id;
  const email = profile.emails?.[0]?.value?.toLowerCase() ?? null;
  const displayName = profile.displayName ?? null;

  return await withTx(async (db) => {
    const existing = await db.query<{
      id: string;
      tenant_id: string;
      email: string;
      display_name: string | null;
    }>(
      `
      SELECT u.id, u.tenant_id, u.email, u.display_name
      FROM oauth_accounts oa
      JOIN users u ON u.id = oa.user_id
      WHERE oa.provider = $1 AND oa.provider_account_id = $2 AND u.deleted_at IS NULL
      `,
      [provider, providerAccountId]
    );
    if (existing.rows[0]) return existing.rows[0];

    let user: AuthedUser | null = null;

    if (email) {
      const byEmail = await db.query<{ id: string; tenant_id: string; email: string; display_name: string | null }>(
        "SELECT id, tenant_id, email, display_name FROM users WHERE email = $1 AND deleted_at IS NULL",
        [email]
      );
      user = byEmail.rows[0] ?? null;
    }

    if (!user) {
      const tenant = await db.query<{ id: string }>("INSERT INTO tenants (name) VALUES ($1) RETURNING id", [
        `Tenant for ${email ?? providerAccountId}`,
      ]);
      const tenantId = tenant.rows[0]!.id;

      const created = await db.query<{ id: string; tenant_id: string; email: string; display_name: string | null }>(
        `
        INSERT INTO users (tenant_id, email, email_verified_at, display_name)
        VALUES ($1, $2, now(), $3)
        RETURNING id, tenant_id, email, display_name
        `,
        [tenantId, email ?? `${providerAccountId}@${provider}.oauth.local`, displayName]
      );
      user = created.rows[0]!;
    }

    if (!user) throw new Error("oauth_user_create_failed");

    await db.query(
      "INSERT INTO oauth_accounts (user_id, provider, provider_account_id) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING",
      [user.id, provider, providerAccountId]
    );

    return user;
  });
}

export function configurePassport() {
  if (config.OAUTH_GOOGLE_CLIENT_ID && config.OAUTH_GOOGLE_CLIENT_SECRET) {
    passport.use(
      new GoogleStrategy(
        {
          clientID: config.OAUTH_GOOGLE_CLIENT_ID,
          clientSecret: config.OAUTH_GOOGLE_CLIENT_SECRET,
          callbackURL: `${config.OAUTH_CALLBACK_BASE_URL}/api/auth/oauth/google/callback`,
        },
        async (_accessToken: string, _refreshToken: string, profile: GoogleProfile, done: (err: unknown, user?: AuthedUser) => void) => {
          try {
            const user = await findOrCreateUserFromOAuth("google", profile);
            done(null, user);
          } catch (e) {
            done(e instanceof Error ? e : new Error("oauth_failed"));
          }
        }
      )
    );
  }

  if (config.OAUTH_GITHUB_CLIENT_ID && config.OAUTH_GITHUB_CLIENT_SECRET) {
    passport.use(
      new GitHubStrategy(
        {
          clientID: config.OAUTH_GITHUB_CLIENT_ID,
          clientSecret: config.OAUTH_GITHUB_CLIENT_SECRET,
          callbackURL: `${config.OAUTH_CALLBACK_BASE_URL}/api/auth/oauth/github/callback`,
          scope: ["user:email"],
        },
        async (_accessToken: string, _refreshToken: string, profile: GitHubProfile, done: (err: unknown, user?: AuthedUser) => void) => {
          try {
            const user = await findOrCreateUserFromOAuth("github", profile);
            done(null, user);
          } catch (e) {
            done(e instanceof Error ? e : new Error("oauth_failed"));
          }
        }
      )
    );
  }

  if (config.OAUTH_FACEBOOK_APP_ID && config.OAUTH_FACEBOOK_APP_SECRET) {
    passport.use(
      new FacebookStrategy(
        {
          clientID: config.OAUTH_FACEBOOK_APP_ID,
          clientSecret: config.OAUTH_FACEBOOK_APP_SECRET,
          callbackURL: `${config.OAUTH_CALLBACK_BASE_URL}/api/auth/oauth/facebook/callback`,
          profileFields: ["id", "displayName", "emails"],
        },
        async (_accessToken: string, _refreshToken: string, profile: FacebookProfile, done: (err: unknown, user?: AuthedUser) => void) => {
          try {
            const user = await findOrCreateUserFromOAuth("facebook", profile);
            done(null, user);
          } catch (e) {
            done(e instanceof Error ? e : new Error("oauth_failed"));
          }
        }
      )
    );
  }

  return passport;
}

