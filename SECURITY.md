# Security Policy

## Production Deployment Requirements

1. **Always Enable Entra ID Authentication (`AUTH_MODE=entra`)**:
   - `AUTH_MODE=dev` is strictly for local evaluation and automated tests. Never expose a container running `AUTH_MODE=dev` on an untrusted or public network.
2. **Keep Your Enterprise Model Repository Private**:
   - This platform code (`ea-repository`) is open source under Apache 2.0. Always store your organization's actual architecture data (`ea-model`) in a **private** Git repository with branch protection on `main`.
3. **Use Private Enterprise LLMs for Sensitive Data**:
   - Architecture models may contain `Confidential` or `Restricted` metadata. In production, point `LLM_BASE_URL` to a private, zero-data-retention endpoint (e.g., Azure OpenAI via Private Endpoint or a self-hosted model inside your VPC).
4. **Role-Based Access Control (RBAC)**:
   - Assign users to Entra App Roles (`EA.Viewer`, `EA.Contributor`, `EA.Architect`, `EA.Admin`) rather than granting broad write access. Both the REST API and Remote MCP Server enforce these roles identically.
5. **Secrets Management**:
   - Never commit `.env` files, GitHub App private keys, or API keys. Inject secrets via Azure Key Vault, GCP Secret Manager, AWS Secrets Manager, or Kubernetes Secrets.

## Reporting a Vulnerability

If you discover a security vulnerability in this repository, please report it privately via GitHub Security Advisories rather than opening a public issue.
