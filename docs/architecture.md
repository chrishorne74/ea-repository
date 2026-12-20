# Concept Architecture

This repository is designed as a **headless, AI-native semantic data layer** built on **ArchiMate 4** (released April 2026) and hosted as a lightweight container backed by **GitHub**.

## 1. High-Level Architecture

```mermaid
flowchart TB
    subgraph Sources["External Data Providers"]
        SNOW["ServiceNow CSDM / CMDB"]
        CONF["Confluence SADs"]
        DIAG["Draw.io (XML) / Gliffy (JSON) / Mermaid"]
    end

    subgraph Agents["AI Ingestion & Confidence Pipeline"]
        CONN["Connectors & Native Graph Parsers"]
        MAP["AI Semantic Mapper & Entity Resolver"]
        GATE["Confidence Gate (>= 0.85 Auto-Merge / < 0.85 PR)"]
    end

    subgraph GitHub["GitHub (System of Record)"]
        MAIN["main branch (YAML Canonical Model)"]
        PR["Pull Requests (Low-Confidence Human Review)"]
        BRANCH["Scenario Branches (Point-in-Time Target-State Clones)"]
        CI["GitHub Actions (ArchiMate 4 Schema Validator)"]
    end

    subgraph Container["Containerized EA Core Service"]
        IDX["Git -> SQLite Projection Indexer"]
        DB["Disposable SQLite Cache + FTS5 Search"]
        API["Headless REST API (Plain-Language + ArchiMate 4)"]
        MCP["MCP Server (AI Agent Interface)"]
    end

    subgraph Consumers["Decoupled UIs & AI Consumers"]
        UI["Explorer / Review / Reporting UIs"]
        AI["Enterprise AI Assistants & IDE Agents"]
    end

    SNOW & CONF & DIAG --> CONN --> MAP --> GATE
    GATE -->|"High Confidence"| MAIN
    GATE -->|"Low/Medium Confidence"| PR
    PR --> CI
    MAIN --> CI
    PR -->|"Approve & Merge"| MAIN

    MAIN & BRANCH --> IDX --> DB
    DB --> API & MCP
    API --> UI
    MCP --> AI
```

## 2. Core Architectural Principles

1. **Zero-ArchiMate-Required UX**:
   - Every canonical ArchiMate 4 element and relationship has a plain-language display label (`ApplicationComponent` -> *Application / System*, `Serving` -> *Hosts / Uses*, `Flow` -> *Integrates With*).
   - Everyday users, product owners, and engineers work in plain language; ArchiMate 4 guarantees semantic consistency underneath and can be toggled on for Architect Mode or standards exports.
2. **GitHub as System of Record + Disposable Query Cache**:
   - At a scale of **~1,000–5,000 elements**, storing canonical YAML in GitHub provides native audit trails, diffing, rollback, PR-based governance, and zero-friction AI readability.
   - The container mounts or pulls the Git repository and builds a **disposable SQLite projection** (`node:sqlite` + FTS5) in milliseconds for fast graph traversal, platform roll-ups, impact analysis, and search.
3. **Confidence-Gated AI Ingestion**:
   - **High Confidence (≥ 0.85)** — e.g., deterministic ServiceNow `sys_id` updates or structured Mermaid/Draw.io/Gliffy diagrams matching known entities and passing CI validation → auto-commit/auto-merge to `main`.
   - **Low / Medium Confidence (< 0.85)** — e.g., Confluence prose extraction, fuzzy entity matches, new platform assignments, or deletions → opens a **GitHub Pull Request** with confidence score, source URLs, and a plain-language summary for human review.
4. **Point-in-Time Target-State Cloning**:
   - Creating a target-state clone (full repo or a scoped subset of Platforms + 1-hop dependencies) is a lightweight **Git branch** (`scenario/<name>`).
   - Clones are isolated point-in-time snapshots (no complex live CMDB rebase required), enabling clean As-Is vs. To-Be diffing and impact modeling.
5. **Optional ArchiMate Exchange XML Export**:
   - Native Exchange XML is avoided internally because it is verbose and layout-heavy. Because every YAML entity carries its canonical `archimate_type`, a lightweight one-way Exchange XML exporter can be added anytime if external EA tool interoperability is needed.
