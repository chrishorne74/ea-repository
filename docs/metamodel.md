# Baseline Metamodel (ArchiMate 4 — Minimal 1-2-3 Core)

This metamodel evolves the pragmatic **ArchiMate 1-2-3 (80% Rule)** approach into **ArchiMate 4** (which unifies duplicate layer concepts like *Service*, *Process*, and *Role* into the Common Domain), while adding **Application & Technology Platforms** (`0..1` single-parent ownership) and a **plain-language translation layer** so everyday users never need to know ArchiMate.

## 1. Core Elements & Plain-Language Mapping

| Plain-Language Label | Canonical ArchiMate 4 Type | Domain / Stereotype | Abstraction Level | Notes / ArchiMate 1-2-3 Evolution |
| :--- | :--- | :--- | :--- | :--- |
| **Business Capability** | `Capability` | Strategy | L0–L2 | Optional Strategy bridge |
| **Application Platform** | `Grouping` | Common (`<<Application Platform>>`) | **L1 (Platform)** | Strict single-parent container for Application Components |
| **Technology Platform** | `Grouping` | Common (`<<Technology Platform>>`) | **L1 (Platform)** | Shared platforms (Public Cloud, Private Cloud, Core Infra, IAM, etc.) |
| **Application / System** | `ApplicationComponent` | Application | L2–L4 (Drill-down) | Core software building block (from `cmdb_ci_business_app` / Confluence) |
| **Data Entity** | `DataObject` | Application | L2–L3 | Key logical data entity or domain |
| **Infrastructure / Host** | `Node` | Technology | L2–L4 (Drill-down) | Clusters, Cloud Accounts, PaaS hosts, or field assets (omits Physical `Equipment`/`Facility`) |
| **Runtime / Software** | `SystemSoftware` | Technology | L3–L4 | OS, DB engine, K8s, runtime (tracks major version & EOL date) |
| **Service** | `Service` | Common (Unified) | L1–L3 | Unifies ArchiMate 3 Business/App/Tech Service via `domain` attribute |
| **Process** | `Process` | Common (Unified) | L1–L3 | Unifies Business/App Process (optional for business-to-app lineage) |
| **API / Endpoint** | `Interface` | Common | L2–L4 | Exposed API, queue, or UI boundary |
| **Owner / Team / Agent** | `Role` | Common (Unified) | Any | Unifies Business Role / Actor; supports Teams, Humans, and AI Agents |
| **Location / Region** | `Location` | Common | Any | Prescriptive site or cloud region (e.g., *Primary Data Centre*, *ap-southeast-2*) |
| **Target State / Scenario** | `Plateau` | Impl & Migration | Git Branch | Point-in-time target-state clone |

## 2. Core Relationships & Plain-Language Mapping

| Plain-Language Label | Canonical ArchiMate 4 Type | Usage |
| :--- | :--- | :--- |
| **Contains / Part of** | `Composition` | Strict single-parent hierarchy (Platform -> Component, Component -> Sub-component, Capability -> Sub-capability) |
| **Supports / Delivers** | `Realization` | Application delivers Capability or Service; Process delivers Service |
| **Hosts / Runs on / Uses** | `Serving` | Three core Tech-to-App patterns (Pattern Node, PaaS-Served Node, SaaS Direct Service) and shared App Services |
| **Integrates with** | `Flow` | Data or event exchange between Applications or Platforms |
| **Reads / Writes** | `Access` | Application or Process reads/writes a Data Entity |
| **Owned by** | `Assignment` | Role/Team owns a Platform, Application, or Node |
| **Located in** | `Association` | Prescriptive `Location` context for Nodes (never rigid 1:1 `Composition`) |

## 3. Simplicity & Governance Rules

- **Strict Single-Parent Platform (`0..1`)**: Every `ApplicationComponent` belongs to at most one `ApplicationPlatform`, and every `Node` belongs to at most one `TechnologyPlatform`. Shared components live under their owning platform and connect to consumers via `Serving` or `Flow`.
- **Automatic Platform Roll-Ups**: The cache engine automatically derives **Platform-to-Platform** dependencies from underlying component links so users never duplicate relationships across abstraction levels.
- **External Taxonomies as Extended Attributes**: CMDB classes, Asset Class hierarchies, and Service Catalogue tags live in `attributes: {}` rather than inflating the core metamodel.
- **Lifecycle Status Badges (Not Recolouring)**: Target-state changes (`new`, `change`, `remove`) are tracked via `change_status` metadata for clean UI badges and diffs while preserving standard domain colours.
