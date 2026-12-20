# AI-Native Enterprise Architecture Repository

[![License](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](LICENSE)
[![ArchiMate](https://img.shields.io/badge/Metamodel-ArchiMate_4.0-0284c7.svg)](docs/metamodel.md)
[![MCP](https://img.shields.io/badge/AI_Interface-Model_Context_Protocol-7c3aed.svg)](src/mcp/factory.ts)
[![Node](https://img.shields.io/badge/Node.js-24+-339933.svg)](Dockerfile)

A lightweight, container-ready, Git-backed **Enterprise Architecture (EA) Repository** powered by **ArchiMate 4.0** under the hood—designed so **everyday users never need to know ArchiMate**.

Built to replace stale Visio/PowerPoint shelfware and heavy SaaS EA suites with a **headless, machine-readable semantic core**, an **interactive plain-language Web UI**, **user-specific Microsoft Entra ID RBAC**, **native Target-State branching**, and **Model Context Protocol (MCP)** exposure for AI agents.

---

## Why This Exists

- **Zero-ArchiMate-Required UX**: Business leaders, product owners, and engineers work with *Application Platforms*, *Applications / Systems*, *Hosts*, and *Integrations*—while Architects can toggle **ArchiMate 4 Mode** anytime.
- **GitHub as System of Record + Disposable Query Cache**: Store canonical YAML in a separate private `ea-model` repository for native audit trails, PR review, and Target-State branches; index into a disposable SQLite (`node:sqlite` + FTS5) projection in milliseconds (or Multi-AZ PostgreSQL + `pgvector` for enterprise HA).
- **Confidence-Gated AI Ingestion**: High-confidence updates (`>= 0.85`) auto-merge; ambiguous updates open a Pull Request / Review Inbox item for `EA.Architect` approval.
- **AI-Native by Design**: Expose your live architecture to IDE copilots and external AI agents via **Remote MCP (`/mcp`)**, plus an embedded **✨ EA Guide** and **📈 AI Executive Dashboard Generator** supporting any OpenAI-compatible LLM (Azure OpenAI, OpenAI, Ollama, llama-swap, LiteLLM).

---

## Key Features

- **🗺️ Interactive Visual Graph**: Drill down (`L1 Platforms → L2 Platform Members → L3 Element Focus Graph`) and drill up with breadcrumbs, drag-to-arrange nodes, and auto-computed **Platform-to-Platform roll-ups**.
- **📊 Application Portfolio Rationalization (TIME)**: 2×2 *Invest / Migrate / Tolerate / Eliminate* matrix, Functional & Technical Fit (`1–4`), Hosting Type, Application Tier, Data Classification, Vendor, and Annual Cost Band.
- **🧱 Business Capability Heatmap**: Visual tiles highlighting Tier 1 criticality, EOL risks, and potential system redundancy.
- **🔗 Integration & Data Lineage Catalog**: Searchable table of `Flow`, `Serving`, and `Access` links with Data Classification (`Confidential` / `Restricted`) for compliance and security audits.
- **📅 Lifecycle, EOL & Renewal Roadmap**: Unified timeline of End-of-Life cliffs and upcoming vendor contract renewals.
- **✅ Data Hygiene & Quality Seals**: Automatic `0–100%` completeness score + owner attestation seals.
- **🌿 Target-State Scenario Clones**: One-click point-in-time cloning of the full repo or scoped Platforms + 1-hop dependencies.
- **📈 AI Executive Reports & Dashboards**: Generate tailored CIO/Board briefings grounded in live repo data with KPIs, charts, Markdown export, and Print/PDF.
- **🔐 Microsoft Entra ID Auth & RBAC**: User-specific OAuth 2.0 / OIDC JWT verification with `EA.Viewer` < `EA.Contributor` < `EA.Architect` < `EA.Admin` enforced identically across REST API, Remote MCP, AI Guide, and UI.
- **🔄 ArchiMate 3.2 → 4.0 Importer & CSV Export/Import**: Convert legacy ArchiMate 3.2 Exchange XML models (such as ArchiSurance) or onboard apps via bulk CSV.

---

## Quick Start (Docker — Recommended)

```bash
cp .env.example .env
docker compose up -d --build
```

- **Plain-Language Web UI + Visual Graph + ✨ EA Guide**: `http://localhost:8085`
- **Health & Cache Status**: `http://localhost:8085/health`
- **REST API**: `http://localhost:8085/api/platforms` (or direct on `http://localhost:3000`)
- **Remote MCP Endpoint (Streamable HTTP)**: `http://localhost:8085/mcp`
- **OAuth / Entra ID Protected Resource Metadata**: `http://localhost:8085/.well-known/oauth-protected-resource`

## Quick Start (Local Node.js 24+)

```bash
npm install
npm run validate      # Validate YAML model against ArchiMate 4.0 rules
npm test              # Run unit & RBAC tests
npm run dev:api       # Start REST API + Remote MCP on http://localhost:3000
npm run dev:mcp       # Start local stdio MCP server for IDE agents
```

---

## Documentation

- [How This Repository Enables Modern Enterprise Architecture](docs/architecture-enabler.md)
- [Full Features & Capabilities Guide](docs/features.md)
- [Concept Architecture & Container/GitHub Design](docs/architecture.md)
- [Executive Slidepack (.pptx — with Live Demo Appendix)](docs/Enterprise-Architecture-Repository-Executive-Deck.pptx)
- [Concept Architecture Word Document (.docx)](docs/Enterprise-Architecture-Repository-Concept-Architecture.docx) & [Editable draw.io Diagrams](docs/diagrams/)
- [ArchiMate 4.0 Baseline Metamodel (Minimal 1-2-3 Core)](docs/metamodel.md)
- [ServiceNow CSDM to ArchiMate 4.0 Mapping & Anti-CMDB-Replica Guide](docs/servicenow-csdm-mapping.md)
- [Microsoft Entra ID User-Specific Auth & RBAC Guide](docs/auth-entra-id.md)
- [External ArchiMate 4.0 References & ArchiSurance Import Guide](docs/reference/README.md)
- [Security Policy](SECURITY.md)

## License

Licensed under the [Apache License 2.0](LICENSE).
