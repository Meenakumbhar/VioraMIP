import type { Role } from "@viora/contracts";
import { betterAuth, type BetterAuthOptions } from "better-auth";

interface Config {
  database: NonNullable<BetterAuthOptions["database"]>;
  /** The dashboard's address. It forwards /api here, so the cookie belongs to the dashboard. */
  baseURL: string;
  secret: string;
  google: NonNullable<NonNullable<BetterAuthOptions["socialProviders"]>["google"]>;
  /** Comma-separated. These people become owners when they first sign in; everyone else must be invited. */
  ownerEmails: string;
  /** False once the client is archived: its contacts can't sign in. */
  clientOpen: (clientId: string) => Promise<boolean>;
}

/** Sign-in by invitation only. Nobody can create an account by having a Google login. */
export function createAuth({ database, baseURL, secret, google, ownerEmails, clientOpen }: Config) {
  const owners = new Set(ownerEmails.split(",").map((e) => e.trim().toLowerCase()).filter(Boolean));
  return betterAuth({
    database,
    baseURL,
    secret,
    socialProviders: { google },
    user: {
      modelName: "users",
      additionalFields: {
        // The least powerful role is the default, so a mistake can never create an owner
        role: { type: "string", required: true, defaultValue: "client" satisfies Role, input: false },
        active: { type: "boolean", required: true, defaultValue: true, input: false },
        /** Set until they first sign in. */
        invitedAt: { type: "date", required: false, input: false },
        clientId: { type: "string", required: false, input: false },
      },
      /** Runs on every Google sign-in, before anything is saved. */
      async validateUserInfo({ user, source }, ctx) {
        if (!user.emailVerified) return { error: "email_not_verified" };
        const email = user.email?.toLowerCase() ?? "";
        if (source.action === "create-user") return owners.has(email) ? undefined : { error: "not_invited" };
        const known = (await ctx!.context.internalAdapter.findUserById(String(user.id))) as { active?: boolean; clientId?: string | null } | null;
        return known?.active && (!known.clientId || (await clientOpen(known.clientId))) ? undefined : { error: "access_removed" };
      },
    },
    session: { modelName: "sessions" },
    account: {
      modelName: "accounts",
      encryptOAuthTokens: true,
      // An invited person's email counts as proven once Google confirms it. Safe because only owners and admins can add people.
      accountLinking: { requireLocalEmailVerified: false },
    },
    verification: { modelName: "verifications" },
    // Already the default, except in tests: only the dashboard itself may start a sign-in
    advanced: { disableOriginCheck: false },
    databaseHooks: {
      user: { create: { before: async (user) => (owners.has(user.email.toLowerCase()) ? { data: { ...user, role: "owner" } } : undefined) } },
      // Signing in accepts the invite
      session: { create: { after: async (session, ctx) => void (await ctx?.context.internalAdapter.updateUser(session.userId, { invitedAt: null })) } },
    },
  });
}
export type Auth = ReturnType<typeof createAuth>;
