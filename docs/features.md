# Platform Features & Capabilities Guide

This repository delivers the core 80% of commercial Enterprise Architecture Management Systems (such as SAP LeanIX, OrbusInfinity, and Ardoq) in a lightweight, Git-native, AI-first open-source package—**without requiring everyday users to learn ArchiMate**.

---

## 1. Plain-Language UX ("ArchiMate 4.0 Under the Hood")
- Every canonical ArchiMate 4.0 element and relationship maps to an intuitive plain-language label (*Application Platform*, *Application / System*, *Infrastructure / Host*, *Integrates With*, *Hosts / Runs On*).
- Product owners, executives, and engineers navigate in everyday language, while Enterprise Architects can toggle **ArchiMate 4 Mode** in the top bar to reveal canonical stereotypes (`<<ApplicationComponent>>`, `<<Grouping>>`) and relationship types.

## 2. Interactive Visual Graph Explorer (Drill-Down & Drill-Up)
- **L1 — Enterprise Platforms**: View all Application Platforms and Technology Platforms with auto-computed cross-platform dependencies.
- **L2 — Platform Drill-Down**: Double-click any Platform to explore its member systems/infrastructure and connected external neighbors.
- **L3 — Element Focus Graph**: Double-click any system, runtime, capability, service, or data entity to inspect **Upstream (left) → Focused Element (center) → Downstream (right)** with a **1 Hop / 2 Hops** depth selector.
- **Interactive Controls**: Drag nodes to arrange, zoom/fit, click any node to inspect metadata, and use the **Breadcrumb Trail** or **⬆️ Drill Up** button to zoom back out.

## 3. Application & Technology Platforms + Automatic Roll-Ups
- Enforces a clean **single-parent Platform rule (`0..1`)** so every Application belongs to one owning Application Platform and every Infrastructure Node/Runtime belongs to one Technology Platform.
- **Zero Duplicate Maintenance**: The query engine automatically rolls up component-level `Flow` and `Serving` links (including 2-hop Service-mediated ArchiMate links) into **L1 Platform-to-Platform** dependencies.

## 4. Application Portfolio Rationalization (TIME & Business/Tech Fit)
- Classifies applications using the industry-standard **TIME** framework (`Invest`, `Migrate`, `Tolerate`, `Eliminate`) alongside **Functional Fit (1–4)**, **Technical Fit (1–4)**, **Hosting Type** (`SaaS` / `PaaS` / `IaaS` / `On-Prem` / `Hybrid`), **Application Tier**, **Data Classification**, **Vendor**, and **Annual Cost Band**.
- Renders an interactive **2×2 Rationalization Matrix** to drive CIO modernization decisions.

## 5. Business Capability Heatmap
- Displays Business Capabilities as colour-coded tiles showing supporting application counts, **Tier 1 Criticality**, **EOL Risk alerts**, and **Potential Redundancy warnings** (flagging capabilities supported by multiple overlapping systems).

## 6. Integration & Data Lineage Catalog
- Searchable tabular catalog of all `Flow`, `Serving`, and `Access` relationships enriched with Source/Target Platforms and **Data Classification** (`Public`, `Internal`, `Confidential`, `Restricted`)—built for regulatory and security audits (e.g., APRA CPS 234, PCI-DSS, SOC 2).

## 7. Lifecycle, EOL & Contract Renewal Roadmap
- Tracks `planned`, `production`, `deprecated`, and `retired` systems alongside **End-of-Life (EOL) dates** and **Vendor Contract Renewal dates** in a unified timeline, paired with an **EOL & Risk Radar** that traces downstream blast radius.

## 8. Data Hygiene, Completeness Score & Quality Seals
- Automatically computes a **`0–100%` Fact Sheet Completeness Score** per element.
- Tracks **Quality Seals** (`verified`, `stale` > 180 days, `review_needed`) with one-click **✅ Renew Quality Seal** attestation recorded against the signed-in Entra ID user.

## 9. Point-in-Time Target-State Scenario Cloning
- Clone the entire repository or a **scoped sub-section** (selected Platforms + 1-hop dependencies) into an isolated Git branch (`scenario/*`) for future-state ("What-If") planning and As-Is vs. To-Be diffing—without complex multi-team CMDB rebase conflicts.

## 10. AI-Native Interfaces (Remote MCP + In-UI EA Guide + AI Reports)
- **Remote MCP Server (`/mcp` Streamable HTTP & local stdio)**: Exposes `ea://metamodel` and 9 live tools (`search_architecture`, `get_element_details`, `get_platform_landscape`, `analyze_impact`, `find_eol_risks`, `get_portfolio_analytics`, `get_capability_heatmap`, `propose_architecture_change`, `create_target_state_clone`) so external AI agents and IDE copilots can query and populate the repository.
- **Confidence-Gated AI Governance**: Incoming AI changes are validated against ArchiMate 4.0 rules; high-confidence updates (`>= 0.85`) auto-commit to `main`, while lower-confidence proposals (`< 0.85`) open a **GitHub Pull Request / Review Inbox** item for human approval.
- **In-UI ✨ EA Guide**: Conversational assistant powered by any OpenAI-compatible LLM (Azure OpenAI, OpenAI, Ollama, llama-swap) calling live repository tools in real time.
- **📈 AI Executive Reports & Dashboards**: Generate tailored board/CIO briefings from plain-language prompts with live KPI cards, inline bar charts, findings, recommendations, **Markdown export**, and **Print / Save PDF**.

## 11. Security, RBAC, Importers & Bulk CSV
- **Microsoft Entra ID (OAuth 2.0 / OIDC)** with user-specific JWT verification, RFC 9728 OAuth Protected Resource Metadata, and hierarchical **RBAC** (`EA.Viewer` < `EA.Contributor` < `EA.Architect` < `EA.Admin`) enforced identically across REST API, Remote MCP, AI Guide, and UI.
- **ArchiMate 3.2 → 4.0 Importer** (`npm run import:archimate3`): Converts legacy ArchiMate 3.2 Exchange XML models (such as ArchiSurance) into clean ArchiMate 4.0 YAML repositories.
- **CSV Export & Bulk CSV Import**: One-click CSV downloads for steering committees and auditors, plus bulk CSV onboarding validated against ArchiMate 4 rules.
