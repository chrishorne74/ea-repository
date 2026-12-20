"""
Generates an executive 16:9 PowerPoint slidepack (.pptx) for the
AI-Native Enterprise Architecture Repository, embedding the draw.io PNG diagrams
and including an Appendix with live demo walkthrough slides & EA Q&A.
"""

import sys
from pathlib import Path
from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import PP_ALIGN
from pptx.util import Inches, Pt

REPO_ROOT = Path(__file__).resolve().parent.parent
DIAG_DIR = REPO_ROOT / "docs" / "diagrams"
SHOT_DIR = REPO_ROOT / "docs" / "screenshots"
OUT_PPTX = (
    Path(sys.argv[1])
    if len(sys.argv) > 1
    else REPO_ROOT / "docs" / "Enterprise-Architecture-Repository-Executive-Deck.pptx"
)

# Palette
NAVY = RGBColor(0x0F, 0x17, 0x2A)
SLATE = RGBColor(0x1E, 0x29, 0x3B)
MUTED = RGBColor(0x64, 0x74, 0x8B)
LIGHT_BG = RGBColor(0xF8, 0xFA, 0xFC)
WHITE = RGBColor(0xFF, 0xFF, 0xFF)
CYAN = RGBColor(0x02, 0x84, 0xC7)
CYAN_LIGHT = RGBColor(0xE0, 0xF2, 0xFE)
GREEN = RGBColor(0x16, 0xA3, 0x4A)
GREEN_LIGHT = RGBColor(0xDC, 0xFC, 0xE7)
AMBER = RGBColor(0xD9, 0x77, 0x06)
AMBER_LIGHT = RGBColor(0xFE, 0xF3, 0xC7)
RED = RGBColor(0xDC, 0x26, 0x26)
RED_LIGHT = RGBColor(0xFE, 0xE2, 0xE2)
PURPLE = RGBColor(0x7C, 0x3A, 0xED)
BORDER = RGBColor(0xCB, 0xD5, 0xE1)


def set_bg(slide, color: RGBColor):
    fill = slide.background.fill
    fill.solid()
    fill.fore_color.rgb = color


def add_header(slide, kicker: str, title: str, dark: bool = False):
    tb = slide.shapes.add_textbox(Inches(0.6), Inches(0.32), Inches(12.1), Inches(0.95))
    tf = tb.text_frame
    tf.word_wrap = True
    p1 = tf.paragraphs[0]
    r1 = p1.add_run()
    r1.text = kicker.upper()
    r1.font.name = "Segoe UI"
    r1.font.size = Pt(10)
    r1.font.bold = True
    r1.font.color.rgb = RGBColor(0x38, 0xBD, 0xF8) if dark else CYAN

    p2 = tf.add_paragraph()
    r2 = p2.add_run()
    r2.text = title
    r2.font.name = "Segoe UI"
    r2.font.size = Pt(24)
    r2.font.bold = True
    r2.font.color.rgb = WHITE if dark else NAVY

    # Thin accent rule
    line = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(0.6), Inches(1.22), Inches(12.1), Inches(0.03))
    line.fill.solid()
    line.fill.fore_color.rgb = RGBColor(0x33, 0x41, 0x55) if dark else BORDER
    line.line.fill.background()


def add_footer(slide, page_num: int, dark: bool = False):
    tb = slide.shapes.add_textbox(Inches(0.6), Inches(7.05), Inches(12.1), Inches(0.3))
    tf = tb.text_frame
    p = tf.paragraphs[0]
    r = p.add_run()
    r.text = f"AI-Native EA Repository  |  https://github.com/chrishorne74/ea-repository  |  Slide {page_num}"
    r.font.name = "Segoe UI"
    r.font.size = Pt(9)
    r.font.color.rgb = RGBColor(0x94, 0xA3, 0xB8) if dark else MUTED


def add_card(slide, x, y, w, h, title, body_lines, accent: RGBColor = CYAN, fill: RGBColor = WHITE):
    card = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(x), Inches(y), Inches(w), Inches(h))
    card.fill.solid()
    card.fill.fore_color.rgb = fill
    card.line.color.rgb = BORDER
    card.line.width = Pt(1)

    bar = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(x), Inches(y), Inches(w), Inches(0.07))
    bar.fill.solid()
    bar.fill.fore_color.rgb = accent
    bar.line.fill.background()

    tb = slide.shapes.add_textbox(Inches(x + 0.18), Inches(y + 0.16), Inches(w - 0.36), Inches(h - 0.24))
    tf = tb.text_frame
    tf.word_wrap = True
    p0 = tf.paragraphs[0]
    r0 = p0.add_run()
    r0.text = title
    r0.font.name = "Segoe UI"
    r0.font.size = Pt(13)
    r0.font.bold = True
    r0.font.color.rgb = NAVY

    for line in body_lines:
        p = tf.add_paragraph()
        p.space_before = Pt(4)
        r = p.add_run()
        r.text = f"• {line}" if not line.startswith("•") else line
        r.font.name = "Segoe UI"
        r.font.size = Pt(10.5)
        r.font.color.rgb = SLATE


def add_table(slide, x, y, w, h, headers, rows):
    tbl_shape = slide.shapes.add_table(len(rows) + 1, len(headers), Inches(x), Inches(y), Inches(w), Inches(h))
    tbl = tbl_shape.table
    for c, h_text in enumerate(headers):
        cell = tbl.cell(0, c)
        cell.fill.solid()
        cell.fill.fore_color.rgb = NAVY
        p = cell.text_frame.paragraphs[0]
        r = p.add_run()
        r.text = h_text
        r.font.name = "Segoe UI"
        r.font.size = Pt(10.5)
        r.font.bold = True
        r.font.color.rgb = WHITE

    tb_gh = s1.shapes.add_textbox(Inches(0.9), Inches(6.55), Inches(11.5), Inches(0.4))
    p_gh = tb_gh.text_frame.paragraphs[0]
    r_gh = p_gh.add_run()
    r_gh.text = "GitHub (Apache 2.0):  https://github.com/chrishorne74/ea-repository"
    r_gh.font.name = "Segoe UI"
    r_gh.font.size = Pt(12)
    r_gh.font.bold = True
    r_gh.font.color.rgb = RGBColor(0x38, 0xBD, 0xF8)

    for r_i, row in enumerate(rows):
        bg = LIGHT_BG if r_i % 2 == 1 else WHITE
        for c_i, val in enumerate(row):
            cell = tbl.cell(r_i + 1, c_i)
            cell.fill.solid()
            cell.fill.fore_color.rgb = bg
            p = cell.text_frame.paragraphs[0]
            r = p.add_run()
            r.text = val
            r.font.name = "Segoe UI"
            r.font.size = Pt(10)
            r.font.bold = c_i == 0
            r.font.color.rgb = SLATE


def build_deck():
    prs = Presentation()
    prs.slide_width = Inches(13.333)
    prs.slide_height = Inches(7.5)
    blank = prs.slide_layouts[6]

    # ------------------------------------------------------------------
    # SLIDE 1: Title Slide (Dark Navy Executive Cover)
    # ------------------------------------------------------------------
    s1 = prs.slides.add_slide(blank)
    set_bg(s1, NAVY)

    accent_strip = s1.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(0), Inches(0), Inches(0.22), Inches(7.5))
    accent_strip.fill.solid()
    accent_strip.fill.fore_color.rgb = RGBColor(0x38, 0xBD, 0xF8)
    accent_strip.line.fill.background()

    tb = s1.shapes.add_textbox(Inches(0.9), Inches(1.55), Inches(11.5), Inches(3.8))
    tf = tb.text_frame
    tf.word_wrap = True
    p0 = tf.paragraphs[0]
    r0 = p0.add_run()
    r0.text = "ENTERPRISE ARCHITECTURE MODERNIZATION  |  EXECUTIVE BRIEFING"
    r0.font.name = "Segoe UI"
    r0.font.size = Pt(12)
    r0.font.bold = True
    r0.font.color.rgb = RGBColor(0x38, 0xBD, 0xF8)

    p1 = tf.add_paragraph()
    p1.space_before = Pt(14)
    r1 = p1.add_run()
    r1.text = "AI-Native Enterprise Architecture Repository"
    r1.font.name = "Segoe UI"
    r1.font.size = Pt(40)
    r1.font.bold = True
    r1.font.color.rgb = WHITE

    p2 = tf.add_paragraph()
    p2.space_before = Pt(14)
    r2 = p2.add_run()
    r2.text = (
        "Turning Enterprise Architecture from Static Slideware into a Living, Machine-Readable "
        "Operating System — Powered by ArchiMate 4.0, GitHub, Microsoft Entra ID & MCP"
    )
    r2.font.name = "Segoe UI"
    r2.font.size = Pt(17)
    r2.font.color.rgb = RGBColor(0xCB, 0xD5, 0xE1)

    # Bottom pill highlights
    pills = ["ArchiMate 4.0 Semantic Core", "Zero-ArchiMate-Required UX", "GitHub + MCP AI-Native", "Entra ID RBAC"]
    for i, text in enumerate(pills):
        sh = s1.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(0.9 + i * 2.95), Inches(5.7), Inches(2.75), Inches(0.55))
        sh.fill.solid()
        sh.fill.fore_color.rgb = SLATE
        sh.line.color.rgb = RGBColor(0x38, 0xBD, 0xF8)
        p = sh.text_frame.paragraphs[0]
        p.alignment = PP_ALIGN.CENTER
        r = p.add_run()
        r.text = text
        r.font.name = "Segoe UI"
        r.font.size = Pt(11)
        r.font.bold = True
        r.font.color.rgb = WHITE

    tb_gh = s1.shapes.add_textbox(Inches(0.9), Inches(6.55), Inches(11.5), Inches(0.4))
    p_gh = tb_gh.text_frame.paragraphs[0]
    r_gh = p_gh.add_run()
    r_gh.text = "GitHub (Apache 2.0):  https://github.com/chrishorne74/ea-repository"
    r_gh.font.name = "Segoe UI"
    r_gh.font.size = Pt(12)
    r_gh.font.bold = True
    r_gh.font.color.rgb = RGBColor(0x38, 0xBD, 0xF8)

    # ------------------------------------------------------------------
    # SLIDE 2: Why Now — The Problem & The Shift
    # ------------------------------------------------------------------
    s2 = prs.slides.add_slide(blank)
    set_bg(s2, LIGHT_BG)
    add_header(s2, "Strategic Context", "Why Traditional EA Repositories Fail — And How This Changes the Game")
    add_table(
        s2, 0.6, 1.5, 12.1, 4.9,
        ["Dimension", "Traditional EA Tools / Slideware", "AI-Native Git + ArchiMate 4.0 Repository"],
        [
            ["User Adoption", "Requires specialist ArchiMate training; business & engineers avoid it.", "Plain-language UX + AI Guide — zero ArchiMate knowledge needed (optional Architect Mode)."],
            ["Data Freshness", "Architects spend 70% of time chasing spreadsheets; diagrams go stale in weeks.", "Deterministic ServiceNow CSDM sync + External AI Agents (via MCP) continuously propose updates."],
            ["AI & Engineering", "Architecture trapped in proprietary SaaS UIs disconnected from IDEs.", "Headless REST API & Remote MCP (/mcp) bring live architecture straight into IDEs & AI copilots."],
            ["Target-State Planning", "Manual PowerPoint decks or painful whole-repo duplication.", "One-click Git Scenario Branches clone full repo or scoped Platforms + 1-hop neighbors."],
            ["Governance & Audit", "Opaque edits with weak provenance or manual spreadsheet sign-offs.", "Confidence-gated auto-merge (>=0.85) vs. GitHub PR human review (<0.85) + Entra ID audit trail."],
        ],
    )
    add_footer(s2, 2)

    # ------------------------------------------------------------------
    # SLIDE 3: Core Platform Capabilities (6-Card Grid)
    # ------------------------------------------------------------------
    s3 = prs.slides.add_slide(blank)
    set_bg(s3, LIGHT_BG)
    add_header(s3, "Capabilities Overview", "Baseline Parity with Commercial EA Suites — Without Enterprise Bloat")
    cards_s3 = [
        ("Interactive Visual Graph", ["L1 Platforms -> L2 Members -> L3 Focus", "Drill-down & drill-up with breadcrumbs", "Auto-computed L1 Platform roll-ups", "Optional ArchiMate 4 Mode toggle"], CYAN),
        ("Portfolio & TIME Rationalization", ["Invest / Migrate / Tolerate / Eliminate 2x2", "Business Fit & Technical Fit (1-4)", "Hosting Type, Tier & Data Classification", "Vendor, Cost Band & CSV Export/Import"], GREEN),
        ("Capability Heatmap & Lineage", ["Business Capability redundancy & risk tiles", "Integration & Data Lineage Catalog", "Highlights Confidential & Restricted flows", "Built for APRA CPS 234 & PCI audits"], AMBER),
        ("Lifecycle, EOL & Quality Seals", ["Unified EOL & Contract Renewal Roadmap", "Automated downstream blast-radius radar", "0-100% Fact Sheet Completeness score", "One-click owner Quality Seal attestation"], RED),
        ("AI-Native: MCP + EA Guide", ["Remote MCP (/mcp) with 9 live tools", "In-UI conversational AI Guide drawer", "AI Executive Report & Dashboard builder", "OpenAI-compatible (Azure OpenAI / local)"], PURPLE),
        ("Git-Native & Entra ID RBAC", ["Separate Platform & private Model repos", "Point-in-time Target-State Scenario Clones", "User-specific Microsoft Entra ID OIDC", "Viewer / Contributor / Architect roles"], NAVY),
    ]
    for idx, (ct, lines, col) in enumerate(cards_s3):
        col_i = idx % 3
        row_i = idx // 3
        add_card(s3, 0.6 + col_i * 4.1, 1.48 + row_i * 2.68, 3.9, 2.48, ct, lines, accent=col)
    add_footer(s3, 3)

    # ------------------------------------------------------------------
    # SLIDE 4: Concept Architecture (Diagram 1)
    # ------------------------------------------------------------------
    s4 = prs.slides.add_slide(blank)
    set_bg(s4, LIGHT_BG)
    add_header(s4, "Solution Design", "Concept Architecture — Decoupled, Headless & AI-Native")
    s4.shapes.add_picture(str(DIAG_DIR / "01-concept-architecture.png"), Inches(0.55), Inches(1.38), width=Inches(8.6))
    add_card(
        s4, 9.35, 1.45, 3.35, 5.25,
        "Key Architectural Decisions",
        [
            "GitHub (ea-model) is the versioned YAML System of Record.",
            "Disposable SQLite + FTS5 cache rebuilds in milliseconds (or Multi-AZ Postgres + pgvector in HA).",
            "Hybrid Ingestion: deterministic ServiceNow sync + external AI agents calling /mcp.",
            "Confidence Gate: >=0.85 auto-merges; <0.85 opens a GitHub PR for EA.Architect review.",
            "Stateless containers run identically on Docker, Cloud Run, GKE, or EKS.",
        ],
        accent=PURPLE,
    )
    add_footer(s4, 4)

    # ------------------------------------------------------------------
    # SLIDE 5: ArchiMate 4.0 Minimal 1-2-3 Metamodel (Diagram 2)
    # ------------------------------------------------------------------
    s5 = prs.slides.add_slide(blank)
    set_bg(s5, LIGHT_BG)
    add_header(s5, "Semantic Foundation", "ArchiMate 4.0 Minimal 1-2-3 Core — Simple Platforms & Roll-Ups")
    s5.shapes.add_picture(str(DIAG_DIR / "02-archimate4-metamodel.png"), Inches(0.55), Inches(1.42), width=Inches(8.7))
    add_card(
        s5, 9.4, 1.45, 3.3, 5.2,
        "Why This Metamodel Works",
        [
            "Evolves ArchiMate 1-2-3 (80% Rule) into ArchiMate 4.0's unified Common Domain.",
            "Only 13 elements & 7 relationships — validated automatically on every commit.",
            "Strict single-parent Platform rule (0..1) enables clean drill-down & non-double-counted roll-ups.",
            "Insurance portfolio fields built in: Hosting Type, Tier, Data Classification, TIME, Fit, EOL & Renewal.",
            "Plain-language labels hide jargon unless Architect Mode is toggled on.",
        ],
        accent=CYAN,
    )
    add_footer(s5, 5)

    # ------------------------------------------------------------------
    # SLIDE 6: ServiceNow CSDM Sync Boundary (Diagram 3)
    # ------------------------------------------------------------------
    s6 = prs.slides.add_slide(blank)
    set_bg(s6, LIGHT_BG)
    add_header(s6, "CMDB Integration", "ServiceNow CSDM Sync — Architectural Spine, NOT a CMDB Replica")
    s6.shapes.add_picture(str(DIAG_DIR / "03-servicenow-csdm-sync.png"), Inches(0.55), Inches(1.42), width=Inches(8.7))
    add_card(
        s6, 9.4, 1.45, 3.3, 5.2,
        "Golden Rules for Clean Sync",
        [
            "Anchor on cmdb_ci_business_app + Production-only cmdb_ci_service_auto.",
            "Aggregate hosting to Cluster / Cloud Account / Tech Platform level.",
            "Exclude ephemeral VMs, pods, IPs, Dev/Test noise & tickets (link via sys_id).",
            "Field-Level Authority prevents sync wars: SNOW owns lifecycle/EOL/owner; EA owns Platforms & Capabilities.",
            "Incremental Table API polling via sys_updated_on with read-only account.",
        ],
        accent=GREEN,
    )
    add_footer(s6, 6)

    # ------------------------------------------------------------------
    # SLIDE 7: Security, Entra ID RBAC & Enterprise HA
    # ------------------------------------------------------------------
    s7 = prs.slides.add_slide(blank)
    set_bg(s7, LIGHT_BG)
    add_header(s7, "Enterprise Readiness", "Security, Microsoft Entra ID RBAC & High Availability Path")
    add_card(
        s7, 0.6, 1.5, 5.9, 2.55,
        "Microsoft Entra ID (User-Specific OAuth 2.0 / OIDC)",
        [
            "UI (MSAL PKCE), REST API, and Remote MCP (/mcp) all validate user JWTs.",
            "Hierarchical App Roles: EA.Viewer < EA.Contributor < EA.Architect < EA.Admin.",
            "AI agents inherit the signed-in user's role — a Viewer's agent cannot mutate data.",
            "Every Git commit/PR attributes the Entra ID user (UPN + OID) for audit.",
        ],
        accent=RED,
    )
    add_card(
        s7, 6.8, 1.5, 5.9, 2.55,
        "Data Privacy & Private Enterprise LLMs",
        [
            "Open-core split: platform code is Apache 2.0; company ea-model repo stays private.",
            "Production swaps local dev LLMs for private Azure OpenAI (Australia East, Private Endpoint, zero retention).",
            "Structured JSON audit logs (401/403, mutations, AI tool calls) ship to SIEM.",
        ],
        accent=PURPLE,
    )
    add_card(
        s7, 0.6, 4.3, 12.1, 2.45,
        "High Availability & Caching Strategy (No Separate Vector DB Needed)",
        [
            "Because GitHub is the System of Record, caches are 100% disposable & read-only — eliminating split-brain write risk.",
            "Dev / Pilot: Stateless containers with local SQLite + FTS5 + 30s GitHub commit SHA polling.",
            "Enterprise Production HA: Multi-AZ Managed PostgreSQL + pgvector behind 2+ container replicas (Cloud Run / GKE / EKS). A GitHub Action indexes changed YAML & computes embeddings once on merge to main.",
        ],
        accent=CYAN,
    )
    add_footer(s7, 7)

    # ------------------------------------------------------------------
    # SLIDE 8: Phased Roadmap & Leadership Ask
    # ------------------------------------------------------------------
    s8 = prs.slides.add_slide(blank)
    set_bg(s8, LIGHT_BG)
    add_header(s8, "Delivery Plan", "Phased Delivery Roadmap & Next Decisions for EA Team")
    add_table(
        s8, 0.6, 1.48, 12.1, 3.25,
        ["Phase", "Scope & Key Deliverables", "Status"],
        [
            ["Phase 1 — Semantic Core", "ArchiMate 4.0 YAML schema, validator, SQLite/FTS5 cache, Platform roll-ups, ArchiMate 3.2->4.0 importer.", "Complete"],
            ["Phase 2 — API, MCP & UI", "Entra ID RBAC API, Streamable HTTP MCP (/mcp), Visual Graph, TIME Portfolio, Heatmap, AI Guide & Reports.", "Complete (Live Demo)"],
            ["Phase 3 — Live Ingestion", "Scheduled ServiceNow CSDM sync job + external AI ingestion agents (Confluence, Draw.io, Gliffy, Mermaid).", "Next (4-6 Weeks)"],
            ["Phase 4 — Enterprise Prod", "Deploy to Cloud Run / GKE / EKS, Multi-AZ Postgres + pgvector, MSAL.js UI login, Azure OpenAI & GitHub App.", "Planned"],
        ],
    )
    add_card(
        s8, 0.6, 5.0, 12.1, 1.8,
        "Decisions Requested from the EA Team Today",
        [
            "1. Confirm our pilot Application Platforms (2-3 domains) and Technology Platforms for initial onboarding.",
            "2. Agree on the ServiceNow CSDM table scope with the CMDB team (cmdb_ci_business_app + Prod App Services).",
            "3. Select target cloud runtime (Cloud Run / GKE / EKS) and Entra ID App Registration owner for Phase 4.",
        ],
        accent=AMBER,
        fill=AMBER_LIGHT,
    )
    add_footer(s8, 8)

    # ------------------------------------------------------------------
    # SLIDE 9: APPENDIX DIVIDER
    # ------------------------------------------------------------------
    s9 = prs.slides.add_slide(blank)
    set_bg(s9, NAVY)
    tb9 = s9.shapes.add_textbox(Inches(1.0), Inches(2.5), Inches(11.3), Inches(2.4))
    tf9 = tb9.text_frame
    p9a = tf9.paragraphs[0]
    r9a = p9a.add_run()
    r9a.text = "APPENDIX"
    r9a.font.name = "Segoe UI"
    r9a.font.size = Pt(14)
    r9a.font.bold = True
    r9a.font.color.rgb = RGBColor(0x38, 0xBD, 0xF8)

    p9b = tf9.add_paragraph()
    p9b.space_before = Pt(10)
    r9b = p9b.add_run()
    r9b.text = "Live Showcase & Demo Walkthrough"
    r9b.font.name = "Segoe UI"
    r9b.font.size = Pt(38)
    r9b.font.bold = True
    r9b.font.color.rgb = WHITE

    p9c = tf9.add_paragraph()
    p9c.space_before = Pt(12)
    r9c = p9c.add_run()
    r9c.text = "10-Minute Live Demo Script (ArchiSurance ArchiMate 4.0 Baseline: 102 Elements, 62 Relationships, 4 Platforms) & Anticipated EA Q&A"
    r9c.font.name = "Segoe UI"
    r9c.font.size = Pt(15)
    r9c.font.color.rgb = RGBColor(0xCB, 0xD5, 0xE1)
    add_footer(s9, 9, dark=True)

    # ------------------------------------------------------------------
    # SLIDE 10: Appendix — Demo 1: Interactive Visual Graph (Screenshot + Commentary)
    # ------------------------------------------------------------------
    s10 = prs.slides.add_slide(blank)
    set_bg(s10, LIGHT_BG)
    add_header(s10, "Appendix — Live Demo (1 of 4)", "Interactive Visual Graph: Drill-Down, Drill-Up & ArchiMate 4 Mode")
    s10.shapes.add_picture(str(SHOT_DIR / "demo-01-visual-graph.png"), Inches(0.55), Inches(1.42), width=Inches(8.55))
    add_card(
        s10, 9.3, 1.42, 3.4, 5.35,
        "Demo Commentary & Talk Track",
        [
            "Zero ArchiMate jargon by default — everyday users navigate Platforms and Systems in plain English.",
            "Double-click any Platform (L1) to drill into member systems (L2), then focus any node (L3) for 1-hop/2-hop impact.",
            "Breadcrumbs & 'Drill Up' make executive zoom-out effortless.",
            "Right-hand Inspector highlights Hosting Type, Tier 1 Criticality & Restricted Data Classification.",
            "Toggle 'ArchiMate 4 Mode' in the top bar to reveal canonical stereotypes on demand.",
        ],
        accent=CYAN,
    )
    add_footer(s10, 10)

    # ------------------------------------------------------------------
    # SLIDE 11: Appendix — Demo 2: Portfolio & TIME Rationalization (Screenshot + Commentary)
    # ------------------------------------------------------------------
    s11 = prs.slides.add_slide(blank)
    set_bg(s11, LIGHT_BG)
    add_header(s11, "Appendix — Live Demo (2 of 4)", "Application Portfolio Rationalization (TIME), Hygiene & CSV Export")
    s11.shapes.add_picture(str(SHOT_DIR / "demo-02-portfolio-time.png"), Inches(0.55), Inches(1.42), width=Inches(8.55))
    add_card(
        s11, 9.3, 1.42, 3.4, 5.35,
        "Demo Commentary & Talk Track",
        [
            "Brings LeanIX-style APM straight out of the Git YAML model — no separate spreadsheets.",
            "2x2 TIME Grid separates Invest (Cloud Portal, CRM) from Migrate (Legacy PAS) and Tolerate.",
            "Top KPI cards track Fact Sheet Completeness % and verified owner Quality Seals.",
            "One-click CSV Export supports steering committees & auditors; Bulk CSV Import speeds onboarding.",
            "Clicking any app jumps straight to its dependencies & Quality Seal renewal.",
        ],
        accent=GREEN,
    )
    add_footer(s11, 11)

    # ------------------------------------------------------------------
    # SLIDE 12: Appendix — Demo 3: Business Capability Heatmap (Screenshot + Commentary)
    # ------------------------------------------------------------------
    s12 = prs.slides.add_slide(blank)
    set_bg(s12, LIGHT_BG)
    add_header(s12, "Appendix — Live Demo (3 of 4)", "Business Capability Heatmap & Redundancy / Risk Visibility")
    s12.shapes.add_picture(str(SHOT_DIR / "demo-03-capability-heatmap.png"), Inches(0.55), Inches(1.42), width=Inches(8.55))
    add_card(
        s12, 9.3, 1.42, 3.4, 5.35,
        "Demo Commentary & Talk Track",
        [
            "Maps all 6 ArchiSurance capabilities directly to supporting applications & TIME strategies.",
            "Color-coded left borders spotlight EOL risk, Tier 1 criticality, and overlapping/redundant apps.",
            "Pairs directly with the Integration & Data Lineage tab (filter by Restricted/Confidential) and Lifecycle Roadmap.",
            "Gives CIOs and business leaders a single-pane capability view without reading a single ArchiMate diagram.",
        ],
        accent=AMBER,
    )
    add_footer(s12, 12)

    # ------------------------------------------------------------------
    # SLIDE 13: Appendix — Demo 4: Live AI Guide & Executive Reports (Screenshot + Commentary)
    # ------------------------------------------------------------------
    s13 = prs.slides.add_slide(blank)
    set_bg(s13, LIGHT_BG)
    add_header(s13, "Appendix — Live Demo (4 of 4)", "Live AI Guide (Tool-Calling) & On-Demand Executive Dashboards")
    s13.shapes.add_picture(str(SHOT_DIR / "demo-04-ai-guide-reports.png"), Inches(0.55), Inches(1.42), width=Inches(8.55))
    add_card(
        s13, 9.3, 1.42, 3.4, 5.35,
        "Demo Commentary & Talk Track",
        [
            "In-UI EA Guide answers plain-English questions by calling live repository tools (shown at bottom of reply) — zero hallucinations.",
            "Automatically flags the deprecated Mainframe & CICS EOL risk (Oct 2026) in plain business terms.",
            "AI Reports & Dashboards generates CIO/Compliance briefings with KPIs, bar charts, Markdown & Print/PDF export.",
            "Works with any OpenAI-compatible LLM (local dev model today; private Azure OpenAI in production).",
        ],
        accent=PURPLE,
    )
    add_footer(s13, 13)

    # ------------------------------------------------------------------
    # SLIDE 14: Appendix — Anticipated EA Team Q&A
    # ------------------------------------------------------------------
    s14 = prs.slides.add_slide(blank)
    set_bg(s14, LIGHT_BG)
    add_header(s14, "Appendix — Discussion Prep", "Anticipated Enterprise Architecture Team Q&A")
    add_table(
        s14, 0.6, 1.48, 12.1, 5.2,
        ["Likely Question from EA Team", "Concise Answer"],
        [
            ["Won't this duplicate ServiceNow CMDB?", "No. We sync only the architectural spine (cmdb_ci_business_app, Prod App Services, aggregated clusters, EOL dates). Ephemeral VMs, pods, IPs, and non-prod stay in ServiceNow, linked via servicenow_sys_id."],
            ["How do we stop AI from corrupting the model?", "Every AI change passes strict ArchiMate 4.0 Zod + relationship-matrix validation. Only high-confidence (>=0.85) structured updates auto-merge; ambiguous changes open a GitHub PR requiring EA.Architect sign-off, with full Git rollback."],
            ["What about Entra ID & insurance data privacy?", "User-specific Microsoft Entra ID OAuth 2.0 + RBAC (Viewer/Contributor/Architect) is enforced across UI, API, and Remote MCP. Company models live in a private GitHub repo, and production uses private Azure OpenAI (zero data retention)."],
            ["Why build this vs. buying LeanIX / Orbus?", "Commercial suites lock data behind SaaS UIs and expensive per-seat licenses. This delivers the high-value 80% (TIME, Heatmap, Lineage, Roadmap, Visual Graph) in an open, Git-native, MCP-first core we fully own and can integrate directly into engineering & AI workflows."],
            ["Do we lose ArchiMate Exchange XML compatibility?", "No. Every YAML entity stores its canonical ArchiMate 4.0 type and relationship type, so a one-way Open Exchange XML exporter is a small ~200-line adapter if external EA tool import is ever required."],
        ],
    )
    add_footer(s14, 14)

    prs.save(OUT_PPTX)
    print(f"Generated Executive Slidepack: {OUT_PPTX}")


if __name__ == "__main__":
    build_deck()
