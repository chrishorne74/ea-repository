import http from "node:http";
import { createRemoteJWKSet, jwtVerify } from "jose";

export type EaRole = "EA.Viewer" | "EA.Contributor" | "EA.Architect" | "EA.Admin";

const ROLE_RANK: Record<EaRole, number> = {
  "EA.Viewer": 1,
  "EA.Contributor": 2,
  "EA.Architect": 3,
  "EA.Admin": 4,
};

export interface AuthenticatedUser {
  oid: string;
  upn: string;
  name: string;
  roles: string[];
  scopes: string[];
}

export function hasRole(user: AuthenticatedUser, required: EaRole): boolean {
  const needed = ROLE_RANK[required];
  // Treat any authenticated user with no explicit role as EA.Viewer if required === EA.Viewer
  if (required === "EA.Viewer" && user.roles.length === 0) return true;
  return user.roles.some((r) => (ROLE_RANK[r as EaRole] ?? 0) >= needed);
}

export function getHighestRole(user: AuthenticatedUser): EaRole {
  let best: EaRole = "EA.Viewer";
  for (const r of user.roles) {
    if ((ROLE_RANK[r as EaRole] ?? 0) > ROLE_RANK[best]) {
      best = r as EaRole;
    }
  }
  return best;
}

export interface EntraAuthConfig {
  mode: "entra" | "dev";
  tenantId: string;
  clientId: string;
  audience: string;
  publicBaseUrl: string;
}

export function loadEntraConfig(): EntraAuthConfig {
  const mode = process.env.AUTH_MODE === "dev" ? "dev" : "entra";
  const tenantId = process.env.ENTRA_TENANT_ID ?? "";
  const clientId = process.env.ENTRA_CLIENT_ID ?? "";
  const audience = process.env.ENTRA_AUDIENCE ?? (clientId ? `api://${clientId}` : "");
  const publicBaseUrl = process.env.PUBLIC_BASE_URL ?? "http://localhost:3000";

  return { mode, tenantId, clientId, audience, publicBaseUrl };
}

export class EntraAuthenticator {
  private jwks?: ReturnType<typeof createRemoteJWKSet>;
  private issuer: string;

  constructor(private readonly config: EntraAuthConfig) {
    this.issuer = `https://login.microsoftonline.com/${config.tenantId}/v2.0`;
    if (config.mode === "entra" && config.tenantId) {
      this.jwks = createRemoteJWKSet(
        new URL(`https://login.microsoftonline.com/${config.tenantId}/discovery/v2.0/keys`)
      );
    }
  }

  /**
   * RFC 9728 OAuth 2.0 Protected Resource Metadata for Remote MCP & UI OAuth discovery.
   */
  public getProtectedResourceMetadata() {
    return {
      resource: this.config.publicBaseUrl,
      authorization_servers: [
        `https://login.microsoftonline.com/${this.config.tenantId || "<tenant-id>"}/v2.0`,
      ],
      scopes_supported: [
        `${this.config.audience || "api://<client-id>"}/EA.Read`,
        `${this.config.audience || "api://<client-id>"}/EA.Write`,
      ],
      bearer_methods_supported: ["header"],
    };
  }

  public async authenticateRequest(
    req: http.IncomingMessage
  ): Promise<AuthenticatedUser | null> {
    if (this.config.mode === "dev") {
      const devRoles = (process.env.DEV_USER_ROLES ?? "EA.Viewer,EA.Contributor,EA.Architect")
        .split(",")
        .map((r) => r.trim())
        .filter(Boolean);
      return {
        oid: "dev-user-0000",
        upn: process.env.DEV_USER_UPN ?? "dev.architect@local",
        name: "Local Dev User",
        roles: devRoles,
        scopes: ["EA.Read", "EA.Write"],
      };
    }

    if (!this.jwks || !this.config.tenantId || !this.config.audience) {
      throw new Error(
        "Entra ID authentication is enabled (AUTH_MODE=entra) but ENTRA_TENANT_ID / ENTRA_AUDIENCE are not configured."
      );
    }

    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return null;
    }

    const token = authHeader.slice("Bearer ".length).trim();
    const { payload } = await jwtVerify(token, this.jwks, {
      issuer: this.issuer,
      audience: this.config.audience,
    });

    const scp = typeof payload.scp === "string" ? payload.scp.split(" ") : [];
    const roles = Array.isArray(payload.roles)
      ? payload.roles.filter((r): r is string => typeof r === "string")
      : [];

    return {
      oid: String(payload.oid ?? payload.sub ?? ""),
      upn: String(payload.preferred_username ?? payload.upn ?? payload.email ?? "unknown"),
      name: String(payload.name ?? "Unknown User"),
      roles,
      scopes: scp,
    };
  }
}
