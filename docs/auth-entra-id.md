# Microsoft Entra ID Authentication (User-Specific)

Both the **Web UI / REST API** and the **Remote MCP Server** require **user-specific Microsoft Entra ID (OAuth 2.0 / OIDC)** authentication. No shared service-account tokens are used for interactive users or user-driven AI assistants.

## 1. Entra ID App Registration Topology

| App Registration | Purpose | Auth Flow |
| :--- | :--- | :--- |
| **EA Repository API & MCP (`ea-repo-api`)** | Resource Server validating Entra ID Bearer JWTs for `/api/*` and `/mcp`. | Exposes API scopes (`api://<client-id>/EA.Read`, `api://<client-id>/EA.Write`) & App Roles. |
| **EA Repository Web UI (`ea-repo-ui`)** | Decoupled SPA/Web frontend. | OAuth 2.0 Authorization Code Flow + PKCE (`MSAL.js`) acquiring delegated user tokens for `ea-repo-api`. |
| **MCP Client (IDE / Enterprise AI Copilot)** | Remote MCP clients connecting over Streamable HTTP. | Discovers Entra ID via `GET /.well-known/oauth-protected-resource` (RFC 9728) and performs user-specific OAuth 2.0 + PKCE login. |

## 2. User-Specific Roles & Permissions (Entra App Roles)

| Entra App Role | Capabilities |
| :--- | :--- |
| `EA.Viewer` | Search repository, view plain-language Platform landscapes, run impact & EOL risk queries (UI & MCP). |
| `EA.Contributor` | All Viewer rights + create point-in-time Target-State Scenario Clones + submit change proposals (PRs). |
| `EA.Architect` | All Contributor rights + approve/merge low-confidence AI PRs into `main` + toggle Architect Mode. |
| `EA.Admin` | Manage metamodel profile, confidence thresholds, and sync webhook triggers. |

Every authenticated mutation records the signed-in user's Entra UPN (`preferred_username`) and Object ID (`oid`) in Git commit metadata and element `provenance.last_updated_by`.

## 3. Container Environment Variables

```env
AUTH_MODE=entra                          # 'entra' (production default) or 'dev' (local testing only)
ENTRA_TENANT_ID=<your-tenant-guid>
ENTRA_CLIENT_ID=<ea-repo-api-client-id>
ENTRA_AUDIENCE=api://<ea-repo-api-client-id>
PUBLIC_BASE_URL=https://ea.corp.example.com
```
