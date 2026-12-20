"""
Generates:
  1. Three editable draw.io (.drawio) XML architecture diagrams in docs/diagrams/
  2. High-resolution PNG renders of those exact diagrams in docs/diagrams/
  3. An executive Microsoft Word (.docx) Concept Architecture document in docs/
"""

import math
import os
import xml.sax.saxutils as sax
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
from docx import Document
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement, parse_xml
from docx.oxml.ns import nsdecls, qn
from docx.shared import Inches, Pt, RGBColor

REPO_ROOT = Path(__file__).resolve().parent.parent
DIAG_DIR = REPO_ROOT / "docs" / "diagrams"
OUT_DOCX = REPO_ROOT / "docs" / "Enterprise-Architecture-Repository-Concept-Architecture.docx"
DIAG_DIR.mkdir(parents=True, exist_ok=True)


# ---------------------------------------------------------------------------
# Unified Diagram Model -> emits BOTH editable .drawio XML AND crisp PNG
# ---------------------------------------------------------------------------
def build_diagrams():
    # Diagram 1: End-to-End Concept Architecture
    d1 = {
        "name": "01-concept-architecture",
        "title": "AI-Native Enterprise Architecture Repository — Concept Architecture",
        "width": 1240,
        "height": 740,
        "groups": [
            {"id": "g_src", "label": "External Data Providers", "x": 30, "y": 60, "w": 240, "h": 310, "fill": "#F8FAFC", "stroke": "#94A3B8"},
            {"id": "g_ai", "label": "AI Ingestion & Confidence Gate", "x": 310, "y": 60, "w": 250, "h": 310, "fill": "#EFF6FF", "stroke": "#3B82F6"},
            {"id": "g_git", "label": "GitHub System of Record (ea-model)", "x": 600, "y": 60, "w": 270, "h": 310, "fill": "#F0FDF4", "stroke": "#22C55E"},
            {"id": "g_sec", "label": "Security & Identity", "x": 910, "y": 60, "w": 300, "h": 150, "fill": "#FEF2F2", "stroke": "#EF4444"},
            {"id": "g_core", "label": "Containerized EA Core (Docker / Cloud Run / GKE / EKS)", "x": 30, "y": 410, "w": 840, "h": 290, "fill": "#F5F3FF", "stroke": "#8B5CF6"},
            {"id": "g_ui", "label": "Decoupled UI & AI Consumers", "x": 910, "y": 245, "w": 300, "h": 455, "fill": "#FFFBEB", "stroke": "#F59E0B"},
        ],
        "nodes": [
            {"id": "n_snow", "parent": "g_src", "label": "ServiceNow CSDM\n(Prod Business Apps & CIs)", "x": 50, "y": 105, "w": 200, "h": 65, "fill": "#FFFFFF", "stroke": "#475569"},
            {"id": "n_conf", "parent": "g_src", "label": "Confluence SADs\n(Solution Architectures)", "x": 50, "y": 190, "w": 200, "h": 65, "fill": "#FFFFFF", "stroke": "#475569"},
            {"id": "n_diag", "parent": "g_src", "label": "Draw.io / Gliffy / Mermaid\n(Native Graph Parsers)", "x": 50, "y": 275, "w": 200, "h": 65, "fill": "#FFFFFF", "stroke": "#475569"},

            {"id": "n_sync", "parent": "g_ai", "label": "Deterministic Sync\n(ServiceNow Table API)", "x": 330, "y": 105, "w": 210, "h": 65, "fill": "#DBEAFE", "stroke": "#2563EB"},
            {"id": "n_ext", "parent": "g_ai", "label": "External AI Agents\n(Parse & Call MCP Tools)", "x": 330, "y": 190, "w": 210, "h": 65, "fill": "#DBEAFE", "stroke": "#2563EB"},
            {"id": "n_gate", "parent": "g_ai", "label": "ArchiMate 4 Validator &\nConfidence Gate (>= 0.85)", "x": 330, "y": 275, "w": 210, "h": 65, "fill": "#BFDBFE", "stroke": "#1D4ED8"},

            {"id": "n_main", "parent": "g_git", "label": "main Branch (YAML)\nCanonical ArchiMate 4", "x": 620, "y": 105, "w": 230, "h": 65, "fill": "#DCFCE7", "stroke": "#16A34A"},
            {"id": "n_pr", "parent": "g_git", "label": "Pull Requests (< 0.85)\nHuman Review Queue", "x": 620, "y": 190, "w": 230, "h": 65, "fill": "#FEF9C3", "stroke": "#CA8A04"},
            {"id": "n_scen", "parent": "g_git", "label": "Scenario Branches\nTarget-State Clones", "x": 620, "y": 275, "w": 230, "h": 65, "fill": "#DCFCE7", "stroke": "#16A34A"},

            {"id": "n_entra", "parent": "g_sec", "label": "Microsoft Entra ID\nUser-Specific OAuth 2.0 / OIDC\n& App Roles (Viewer/Architect)", "x": 930, "y": 105, "w": 260, "h": 80, "fill": "#FEE2E2", "stroke": "#DC2626"},

            {"id": "n_idx", "parent": "g_core", "label": "Git -> SQLite Indexer\n(node:sqlite + FTS5)", "x": 55, "y": 465, "w": 210, "h": 75, "fill": "#EDE9FE", "stroke": "#7C3AED"},
            {"id": "n_roll", "parent": "g_core", "label": "Platform Roll-Up &\nBlast-Radius Engine", "x": 55, "y": 580, "w": 210, "h": 75, "fill": "#EDE9FE", "stroke": "#7C3AED"},
            {"id": "n_api", "parent": "g_core", "label": "Headless REST API\n(Plain-Language +\nArchiMate 4 Views)", "x": 325, "y": 465, "w": 225, "h": 85, "fill": "#FFFFFF", "stroke": "#7C3AED"},
            {"id": "n_mcp", "parent": "g_core", "label": "Remote MCP Server\n(/mcp Streamable HTTP)\nRead + Propose Tools", "x": 325, "y": 580, "w": 225, "h": 85, "fill": "#FFFFFF", "stroke": "#7C3AED"},
            {"id": "n_llm", "parent": "g_core", "label": "EA Guide LLM Service\n(OpenAI-Compatible /\nAzure OpenAI / Ollama)", "x": 610, "y": 520, "w": 235, "h": 95, "fill": "#EDE9FE", "stroke": "#6D28D9"},

            {"id": "n_ui_graph", "parent": "g_ui", "label": "Plain-Language Web UI\nInteractive Visual Graph\n(L1->L2->L3 Drill Down/Up)", "x": 930, "y": 295, "w": 260, "h": 85, "fill": "#FEF3C7", "stroke": "#D97706"},
            {"id": "n_ui_guide", "parent": "g_ui", "label": "In-UI AI Guide Drawer\nConversational Q&A &\nGuided Modeling", "x": 930, "y": 410, "w": 260, "h": 85, "fill": "#FEF3C7", "stroke": "#D97706"},
            {"id": "n_ui_rev", "parent": "g_ui", "label": "Review Inbox, EOL Radar\n& Target-State Diff UI", "x": 930, "y": 525, "w": 260, "h": 70, "fill": "#FFFFFF", "stroke": "#D97706"},
            {"id": "n_ai_ext", "parent": "g_ui", "label": "IDE / Enterprise AI Agents\n(MCP Clients)", "x": 930, "y": 615, "w": 260, "h": 65, "fill": "#FFFFFF", "stroke": "#D97706"},
        ],
        "edges": [
            {"s": "n_snow", "t": "n_sync", "label": "Table API"},
            {"s": "n_conf", "t": "n_ext", "label": "REST"},
            {"s": "n_diag", "t": "n_ext", "label": "XML/JSON"},
            {"s": "n_sync", "t": "n_gate", "label": ""},
            {"s": "n_ext", "t": "n_gate", "label": ""},
            {"s": "n_gate", "t": "n_main", "label": "Auto >=0.85"},
            {"s": "n_gate", "t": "n_pr", "label": "PR <0.85"},
            {"s": "n_pr", "t": "n_main", "label": "Approve"},
            {"s": "n_main", "t": "n_idx", "label": "Sync YAML"},
            {"s": "n_idx", "t": "n_roll", "label": "Index"},
            {"s": "n_idx", "t": "n_api", "label": "Query"},
            {"s": "n_roll", "t": "n_mcp", "label": "Query"},
            {"s": "n_api", "t": "n_llm", "label": "Tools"},
            {"s": "n_entra", "t": "n_ui_graph", "label": "PKCE"},
            {"s": "n_api", "t": "n_ui_graph", "label": "REST"},
            {"s": "n_llm", "t": "n_ui_guide", "label": "/api/assistant"},
            {"s": "n_mcp", "t": "n_ai_ext", "label": "MCP HTTP"},
        ],
    }

    # Diagram 2: ArchiMate 4 Minimal 1-2-3 Baseline Metamodel
    d2 = {
        "name": "02-archimate4-metamodel",
        "title": "ArchiMate 4.0 Minimal 1-2-3 Metamodel (Plain-Language + Single-Parent Platforms)",
        "width": 1200,
        "height": 700,
        "groups": [
            {"id": "m_strat", "label": "Strategy & Business Context (Plain Language)", "x": 30, "y": 55, "w": 1140, "h": 135, "fill": "#FEFCE8", "stroke": "#CA8A04"},
            {"id": "m_app", "label": "Application Domain (Strict Single-Parent Platform 0..1)", "x": 30, "y": 220, "w": 1140, "h": 210, "fill": "#ECFEFF", "stroke": "#0891B2"},
            {"id": "m_tech", "label": "Technology Domain (Shared Platforms & Prescriptive Locations)", "x": 30, "y": 460, "w": 1140, "h": 210, "fill": "#F0FDF4", "stroke": "#16A34A"},
        ],
        "nodes": [
            {"id": "e_cap", "parent": "m_strat", "label": "Business Capability\n<<Capability>>\nL0 - L2 Hierarchy", "x": 60, "y": 95, "w": 220, "h": 75, "fill": "#FEF08A", "stroke": "#A16207"},
            {"id": "e_proc", "parent": "m_strat", "label": "Process\n<<Process (Common)>>\nBusiness / App Flows", "x": 340, "y": 95, "w": 220, "h": 75, "fill": "#FEF9C3", "stroke": "#CA8A04"},
            {"id": "e_svc", "parent": "m_strat", "label": "Service\n<<Service (Common)>>\nUnified Biz / App / Tech", "x": 620, "y": 95, "w": 220, "h": 75, "fill": "#FEF9C3", "stroke": "#CA8A04"},
            {"id": "e_role", "parent": "m_strat", "label": "Owner / Team / Agent\n<<Role (Common)>>\nHumans, Teams & AI", "x": 910, "y": 95, "w": 230, "h": 75, "fill": "#FEF9C3", "stroke": "#CA8A04"},

            {"id": "e_aplat", "parent": "m_app", "label": "Application Platform\n<<Grouping: Application Platform>>\nL1 Roll-Up Container (Tier/Hosting)", "x": 60, "y": 265, "w": 270, "h": 95, "fill": "#BAE6FD", "stroke": "#0284C7"},
            {"id": "e_app", "parent": "m_app", "label": "Application / System\n<<ApplicationComponent>>\nL2-L4 Drill-Down | Hosting, Tier, Class.", "x": 420, "y": 265, "w": 290, "h": 95, "fill": "#E0F2FE", "stroke": "#0284C7"},
            {"id": "e_iface", "parent": "m_app", "label": "API / Endpoint\n<<Interface>>\nREST, Events, UI", "x": 790, "y": 250, "w": 170, "h": 68, "fill": "#FFFFFF", "stroke": "#0284C7"},
            {"id": "e_data", "parent": "m_app", "label": "Data Entity\n<<DataObject>>\nClassification / PII", "x": 985, "y": 250, "w": 165, "h": 68, "fill": "#F3E8FF", "stroke": "#9333EA"},
            {"id": "e_plat", "parent": "m_app", "label": "Target State / Scenario\n<<Plateau>> (Git Branch)", "x": 790, "y": 340, "w": 360, "h": 65, "fill": "#FFE4E6", "stroke": "#E11D48"},

            {"id": "e_tplat", "parent": "m_tech", "label": "Technology Platform\n<<Grouping: Technology Platform>>\nCloud, Private Cloud, Core Infra", "x": 60, "y": 510, "w": 270, "h": 95, "fill": "#BBF7D0", "stroke": "#15803D"},
            {"id": "e_node", "parent": "m_tech", "label": "Infrastructure / Host\n<<Node>>\nClusters, Cloud Accounts, Mainframe", "x": 420, "y": 510, "w": 290, "h": 95, "fill": "#DCFCE7", "stroke": "#15803D"},
            {"id": "e_sw", "parent": "m_tech", "label": "Runtime / Software\n<<SystemSoftware>>\nDB, OS, CICS | EOL Date", "x": 790, "y": 510, "w": 180, "h": 95, "fill": "#DCFCE7", "stroke": "#15803D"},
            {"id": "e_loc", "parent": "m_tech", "label": "Location / Region\n<<Location>>\nPrimary DC / ap-southeast-2", "x": 995, "y": 510, "w": 155, "h": 95, "fill": "#FCE7F3", "stroke": "#DB2777"},
        ],
        "edges": [
            {"s": "e_aplat", "t": "e_app", "label": "Contains (0..1)"},
            {"s": "e_app", "t": "e_cap", "label": "Supports (Realization)"},
            {"s": "e_app", "t": "e_svc", "label": "Delivers"},
            {"s": "e_svc", "t": "e_proc", "label": "Serves"},
            {"s": "e_app", "t": "e_iface", "label": "Exposes"},
            {"s": "e_app", "t": "e_data", "label": "Reads/Writes"},
            {"s": "e_tplat", "t": "e_node", "label": "Contains (0..1)"},
            {"s": "e_node", "t": "e_app", "label": "Hosts (Serving)"},
            {"s": "e_node", "t": "e_sw", "label": "Runs"},
            {"s": "e_sw", "t": "e_app", "label": "Powers"},
            {"s": "e_node", "t": "e_loc", "label": "Located in"},
            {"s": "e_role", "t": "e_aplat", "label": "Owns"},
        ],
    }

    # Diagram 3: ServiceNow CSDM to ArchiMate 4 Sync Boundary
    d3 = {
        "name": "03-servicenow-csdm-sync",
        "title": "ServiceNow CSDM to ArchiMate 4.0 Sync Boundary (Not a CMDB Replica)",
        "width": 1200,
        "height": 640,
        "groups": [
            {"id": "s_sync", "label": "SYNC FROM SERVICENOW CSDM (Authoritative Architectural Signals)", "x": 30, "y": 55, "w": 460, "h": 355, "fill": "#F0FDF4", "stroke": "#16A34A"},
            {"id": "s_excl", "label": "DO NOT SYNC (Stays in CMDB — Linked via servicenow_sys_id)", "x": 30, "y": 435, "w": 460, "h": 175, "fill": "#FEF2F2", "stroke": "#DC2626"},
            {"id": "s_ea", "label": "EA REPOSITORY (ArchiMate 4.0 YAML in GitHub)", "x": 580, "y": 55, "w": 590, "h": 555, "fill": "#EFF6FF", "stroke": "#2563EB"},
        ],
        "nodes": [
            {"id": "sn_bapp", "parent": "s_sync", "label": "cmdb_ci_business_app\n(Primary Application Spine)", "x": 55, "y": 98, "w": 410, "h": 55, "fill": "#FFFFFF", "stroke": "#15803D"},
            {"id": "sn_asvc", "parent": "s_sync", "label": "cmdb_ci_service_auto (PRODUCTION ONLY)\n(Bridges Logical App -> Runtime Hosting)", "x": 55, "y": 168, "w": 410, "h": 55, "fill": "#FFFFFF", "stroke": "#15803D"},
            {"id": "sn_tsvc", "parent": "s_sync", "label": "cmdb_ci_service_technical + Aggregated Clusters/DBs\n(Platform & Cluster Hosting Level)", "x": 55, "y": 238, "w": 410, "h": 55, "fill": "#FFFFFF", "stroke": "#15803D"},
            {"id": "sn_tpm", "parent": "s_sync", "label": "sn_apm_tpm_software_model + sys_user_group\n(EOL Dates & Owner Groups)", "x": 55, "y": 308, "w": 410, "h": 55, "fill": "#FFFFFF", "stroke": "#15803D"},

            {"id": "sn_noise1", "parent": "s_excl", "label": "Ephemeral VMs, Pods, IPs, NICs, Storage Volumes\nNon-Prod Environments (Dev / Test / UAT / Sandbox)", "x": 55, "y": 478, "w": 410, "h": 50, "fill": "#FEE2E2", "stroke": "#DC2626"},
            {"id": "sn_noise2", "parent": "s_excl", "label": "Incidents, Changes, Discovery Logs, Orphan Software Packages", "x": 55, "y": 540, "w": 410, "h": 48, "fill": "#FEE2E2", "stroke": "#DC2626"},

            {"id": "ea_app", "parent": "s_ea", "label": "Application / System (ApplicationComponent)\nSNOW owns: lifecycle, owner, sys_id (Auto >=0.90)\nEA owns: parent_platform, capabilities, Confluence flows", "x": 610, "y": 100, "w": 530, "h": 85, "fill": "#DBEAFE", "stroke": "#1D4ED8"},
            {"id": "ea_tplat", "parent": "s_ea", "label": "Technology Platform & Aggregated Nodes\n(Node / TechnologyPlatform)\nCollapsed Prod Hosting Links (Hosts / Serving)", "x": 610, "y": 215, "w": 530, "h": 85, "fill": "#DCFCE7", "stroke": "#15803D"},
            {"id": "ea_sw", "parent": "s_ea", "label": "Runtime / Software & Owner Role\n(SystemSoftware + Role)\nDrives Automated EOL & Obsolescence Risk Radar", "x": 610, "y": 330, "w": 530, "h": 85, "fill": "#FEF9C3", "stroke": "#CA8A04"},
            {"id": "ea_gov", "parent": "s_ea", "label": "EA-Governed Architecture Layer (Never Overwritten by CMDB)\n• Application Platforms (0..1 Ownership)\n• Business Capabilities & Target-State Scenario Branches\n• Logical Integrations from Confluence / Draw.io / Mermaid", "x": 610, "y": 450, "w": 530, "h": 130, "fill": "#F3E8FF", "stroke": "#7C3AED"},
        ],
        "edges": [
            {"s": "sn_bapp", "t": "ea_app", "label": "Auto-Sync (0.95)"},
            {"s": "sn_asvc", "t": "ea_app", "label": "Collapse Prod"},
            {"s": "sn_tsvc", "t": "ea_tplat", "label": "Aggregated"},
            {"s": "sn_tpm", "t": "ea_sw", "label": "EOL + Owner"},
        ],
    }

    return [d1, d2, d3]


def write_drawio_xml(diag: dict, out_path: Path) -> str:
    cells = [
        '<mxCell id="0"/>',
        '<mxCell id="1" parent="0"/>',
        f'<mxCell id="title" value="{sax.escape(diag["title"])}" style="text;html=1;align=left;verticalAlign=middle;fontSize=16;fontStyle=1;fontColor=#0F172A;" vertex="1" parent="1">'
        f'<mxGeometry x="30" y="12" width="900" height="32" as="geometry"/></mxCell>',
    ]

    for g in diag["groups"]:
        style = (
            f"rounded=1;whiteSpace=wrap;html=1;container=1;collapsible=0;arcSize=6;"
            f"fillColor={g['fill']};strokeColor={g['stroke']};strokeWidth=1.5;"
            f"verticalAlign=top;align=left;spacingLeft=10;spacingTop=6;fontStyle=1;fontSize=12;fontColor=#1E293B;"
        )
        cells.append(
            f'<mxCell id="{g["id"]}" value="{sax.escape(g["label"])}" style="{style}" vertex="1" parent="1">'
            f'<mxGeometry x="{g["x"]}" y="{g["y"]}" width="{g["w"]}" height="{g["h"]}" as="geometry"/></mxCell>'
        )

    groups_by_id = {g["id"]: g for g in diag["groups"]}
    for n in diag["nodes"]:
        g = groups_by_id[n["parent"]]
        rel_x = n["x"] - g["x"]
        rel_y = n["y"] - g["y"]
        val = sax.escape(n["label"]).replace("\n", "&lt;br&gt;")
        style = (
            f"rounded=1;whiteSpace=wrap;html=1;arcSize=10;"
            f"fillColor={n['fill']};strokeColor={n['stroke']};strokeWidth=1.5;"
            f"fontSize=11;fontColor=#0F172A;"
        )
        cells.append(
            f'<mxCell id="{n["id"]}" value="{val}" style="{style}" vertex="1" parent="{n["parent"]}">'
            f'<mxGeometry x="{rel_x}" y="{rel_y}" width="{n["w"]}" height="{n["h"]}" as="geometry"/></mxCell>'
        )

    for idx, e in enumerate(diag["edges"]):
        val = sax.escape(e.get("label", ""))
        style = "edgeStyle=orthogonalEdgeStyle;rounded=1;orthogonalLoop=1;jettySize=auto;html=1;strokeColor=#475569;strokeWidth=1.4;fontSize=10;fontColor=#334155;"
        cells.append(
            f'<mxCell id="edge_{idx}" value="{val}" style="{style}" edge="1" parent="1" source="{e["s"]}" target="{e["t"]}">'
            f'<mxGeometry relative="1" as="geometry"/></mxCell>'
        )

    xml = (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        f'<mxfile host="app.diagrams.net" agent="ea-repository">\n'
        f'  <diagram id="{diag["name"]}" name="{sax.escape(diag["title"])}">\n'
        f'    <mxGraphModel dx="1422" dy="794" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="{diag["width"]}" pageHeight="{diag["height"]}" adaptiveColors="auto">\n'
        '      <root>\n        ' + "\n        ".join(cells) + "\n      </root>\n"
        "    </mxGraphModel>\n  </diagram>\n</mxfile>\n"
    )
    out_path.write_text(xml, encoding="utf-8")
    return xml


def load_font(size: int, bold: bool = False):
    candidates = [
        "C:/Windows/Fonts/segoeuib.ttf" if bold else "C:/Windows/Fonts/segoeui.ttf",
        "C:/Windows/Fonts/arialbd.ttf" if bold else "C:/Windows/Fonts/arial.ttf",
    ]
    for p in candidates:
        if os.path.exists(p):
            return ImageFont.truetype(p, size)
    return ImageFont.load_default()


def render_diagram_png(diag: dict, out_path: Path):
    scale = 2
    W, H = diag["width"] * scale, diag["height"] * scale
    img = Image.new("RGB", (W, H), "#FFFFFF")
    draw = ImageDraw.Draw(img)

    f_title = load_font(18 * scale, bold=True)
    f_group = load_font(12 * scale, bold=True)
    f_node = load_font(11 * scale, bold=False)
    f_node_b = load_font(11 * scale, bold=True)
    f_edge = load_font(10 * scale, bold=False)

    # Title
    draw.text((30 * scale, 14 * scale), diag["title"], fill="#0F172A", font=f_title)

    # Groups
    for g in diag["groups"]:
        x1, y1 = g["x"] * scale, g["y"] * scale
        x2, y2 = (g["x"] + g["w"]) * scale, (g["y"] + g["h"]) * scale
        draw.rounded_rectangle([x1, y1, x2, y2], radius=10 * scale, fill=g["fill"], outline=g["stroke"], width=2 * scale)
        draw.text((x1 + 12 * scale, y1 + 8 * scale), g["label"], fill="#1E293B", font=f_group)

    nodes_by_id = {n["id"]: n for n in diag["nodes"]}

    # Edges (drawn behind nodes)
    for e in diag["edges"]:
        s = nodes_by_id[e["s"]]
        t = nodes_by_id[e["t"]]
        sx, sy = (s["x"] + s["w"] / 2) * scale, (s["y"] + s["h"] / 2) * scale
        tx, ty = (t["x"] + t["w"] / 2) * scale, (t["y"] + t["h"] / 2) * scale

        # Connect closest side centers for clean look
        dx, dy = tx - sx, ty - sy
        if abs(dx) >= abs(dy):
            p1 = ((s["x"] + s["w"]) * scale if dx > 0 else s["x"] * scale, sy)
            p2 = (t["x"] * scale if dx > 0 else (t["x"] + t["w"]) * scale, ty)
            mid_x = (p1[0] + p2[0]) / 2
            pts = [p1, (mid_x, p1[1]), (mid_x, p2[1]), p2]
        else:
            p1 = (sx, (s["y"] + s["h"]) * scale if dy > 0 else s["y"] * scale)
            p2 = (tx, t["y"] * scale if dy > 0 else (t["y"] + t["h"]) * scale)
            mid_y = (p1[1] + p2[1]) / 2
            pts = [p1, (p1[0], mid_y), (p2[0], mid_y), p2]

        draw.line(pts, fill="#475569", width=2 * scale)

        # Arrowhead at p2
        ax, ay = pts[-2]
        bx, by = pts[-1]
        ang = math.atan2(by - ay, bx - ax)
        alen = 10 * scale
        a1 = (bx - alen * math.cos(ang - 0.45), by - alen * math.sin(ang - 0.45))
        a2 = (bx - alen * math.cos(ang + 0.45), by - alen * math.sin(ang + 0.45))
        draw.polygon([(bx, by), a1, a2], fill="#475569")

        if e.get("label"):
            lx = (pts[1][0] + pts[2][0]) / 2
            ly = (pts[1][1] + pts[2][1]) / 2
            bbox = draw.textbbox((0, 0), e["label"], font=f_edge)
            tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
            draw.rounded_rectangle(
                [lx - tw / 2 - 4 * scale, ly - th / 2 - 2 * scale, lx + tw / 2 + 4 * scale, ly + th / 2 + 2 * scale],
                radius=4 * scale,
                fill="#FFFFFF",
                outline="#CBD5E1",
                width=1 * scale,
            )
            draw.text((lx - tw / 2, ly - th / 2 - 1 * scale), e["label"], fill="#334155", font=f_edge)

    # Nodes
    for n in diag["nodes"]:
        x1, y1 = n["x"] * scale, n["y"] * scale
        x2, y2 = (n["x"] + n["w"]) * scale, (n["y"] + n["h"]) * scale
        draw.rounded_rectangle([x1, y1, x2, y2], radius=8 * scale, fill=n["fill"], outline=n["stroke"], width=2 * scale)

        lines = n["label"].split("\n")
        line_heights = []
        for i, line in enumerate(lines):
            fnt = f_node_b if i == 0 else f_node
            bb = draw.textbbox((0, 0), line, font=fnt)
            line_heights.append((bb[2] - bb[0], bb[3] - bb[1], fnt))
        total_h = sum(h for _, h, _ in line_heights) + (len(lines) - 1) * 4 * scale
        cur_y = y1 + ((y2 - y1) - total_h) / 2
        for (line, (tw, th, fnt)) in zip(lines, line_heights):
            draw.text((x1 + ((x2 - x1) - tw) / 2, cur_y), line, fill="#0F172A", font=fnt)
            cur_y += th + 4 * scale

    img.save(out_path, "PNG", dpi=(192, 192))


# ---------------------------------------------------------------------------
# Word (.docx) Executive Document Builder
# ---------------------------------------------------------------------------
def set_cell_bg(cell, hex_color: str):
    shading = parse_xml(f'<w:shd {nsdecls("w")} w:fill="{hex_color}"/>')
    cell._tc.get_or_add_tcPr().append(shading)


def add_styled_table(doc: Document, headers: list[str], rows: list[list[str]]):
    table = doc.add_table(rows=1 + len(rows), cols=len(headers))
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.style = "Table Grid"

    hdr_cells = table.rows[0].cells
    for i, h in enumerate(headers):
        set_cell_bg(hdr_cells[i], "1E3A5F")
        p = hdr_cells[i].paragraphs[0]
        r = p.add_run(h)
        r.bold = True
        r.font.size = Pt(9.5)
        r.font.color.rgb = RGBColor(0xFF, 0xFF, 0xFF)

    for r_idx, row in enumerate(rows):
        cells = table.rows[r_idx + 1].cells
        bg = "F8FAFC" if r_idx % 2 == 1 else "FFFFFF"
        for c_idx, val in enumerate(row):
            set_cell_bg(cells[c_idx], bg)
            p = cells[c_idx].paragraphs[0]
            run = p.add_run(val)
            run.font.size = Pt(9)
            if c_idx == 0:
                run.bold = True

    doc.add_paragraph()


def add_callout(doc: Document, title: str, text: str, fill_hex="EFF6FF"):
    tbl = doc.add_table(rows=1, cols=1)
    tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    cell = tbl.rows[0].cells[0]
    set_cell_bg(cell, fill_hex)
    p = cell.paragraphs[0]
    r1 = p.add_run(f"{title}: ")
    r1.bold = True
    r1.font.size = Pt(9.5)
    r1.font.color.rgb = RGBColor(0x1E, 0x3A, 0x5F)
    r2 = p.add_run(text)
    r2.font.size = Pt(9.5)
    doc.add_paragraph()


def build_word_doc(png_paths: dict[str, Path]):
    doc = Document()

    # Configure margins & default font
    for section in doc.sections:
        section.top_margin = Inches(0.75)
        section.bottom_margin = Inches(0.75)
        section.left_margin = Inches(0.75)
        section.right_margin = Inches(0.75)

    style_normal = doc.styles["Normal"]
    style_normal.font.name = "Segoe UI"
    style_normal.font.size = Pt(10)
    style_normal.font.color.rgb = RGBColor(0x1E, 0x29, 0x3B)

    # Cover Header
    p_kicker = doc.add_paragraph()
    rk = p_kicker.add_run("ENTERPRISE ARCHITECTURE CONCEPT ARCHITECTURE")
    rk.bold = True
    rk.font.size = Pt(10)
    rk.font.color.rgb = RGBColor(0x02, 0x84, 0xC7)

    p_title = doc.add_paragraph()
    rt = p_title.add_run("AI-Native Enterprise Architecture Repository")
    rt.bold = True
    rt.font.size = Pt(24)
    rt.font.color.rgb = RGBColor(0x0F, 0x17, 0x2A)

    p_sub = doc.add_paragraph()
    rs = p_sub.add_run(
        "Headless ArchiMate 4.0 Semantic Layer, Plain-Language Visual UX, GitHub Versioning, "
        "ServiceNow CSDM Sync, Entra ID Security & MCP Exposure — Insurance Enterprise Baseline"
    )
    rs.font.size = Pt(11.5)
    rs.font.color.rgb = RGBColor(0x47, 0x55, 0x69)

    add_styled_table(
        doc,
        ["Attribute", "Value"],
        [
            ["Version & Status", "v2.0 — Concept Architecture & Working Reference Implementation"],
            ["Target Domain", "Insurance Enterprise (ArchiSurance ArchiMate 4.0 Baseline)"],
            ["Semantic Standard", "ArchiMate 4.0 (Minimal 1-2-3 Core — Plain-Language First UX)"],
            ["Repositories", "Separate Platform Repo (ea-repository) + Model Data Repo (ea-model)"],
            ["Hosting", "Stateless Containers (Docker / Cloud Run / GKE / EKS)"],
            ["Authentication", "Microsoft Entra ID (User-Specific OAuth 2.0 / OIDC for UI, API & MCP)"],
        ],
    )

    # Section 1
    doc.add_heading("1. Executive Summary & Design Principles", level=1)
    doc.add_paragraph(
        "This document defines the Concept Architecture for a lightweight, AI-native Enterprise Architecture (EA) "
        "repository built for an insurance enterprise. Rather than forcing business stakeholders, product owners, "
        "and engineers to learn formal modeling notation, the repository uses ArchiMate 4.0 strictly as its "
        "machine-readable semantic engine under the hood while presenting a plain-language interface everywhere."
    )
    add_callout(
        doc,
        "Core Principle — Zero-ArchiMate-Required UX",
        "Everyday users interact with Application Platforms, Applications/Systems, Hosts, and Integrations—guided by "
        "an embedded AI Assistant. Enterprise Architects can toggle 'ArchiMate 4 Mode' at any time for canonical "
        "stereotypes, validation rules, and optional standards exports.",
    )

    add_styled_table(
        doc,
        ["Design Area", "Architectural Decision", "Business & Technical Value"],
        [
            ["System of Record", "Separate GitHub repo (YAML) + disposable SQLite/FTS5 cache", "Native versioning, audit trails, PR review, effortless AI readability, sub-second queries for ~1k–5k elements."],
            ["AI Ingestion Model", "Hybrid: Deterministic ServiceNow sync + External AI Agents via MCP", "Zero LLM cost for structured CMDB updates; LLM-vendor-agnostic Confluence/Draw.io/Gliffy/Mermaid ingestion."],
            ["AI Governance", "Confidence-gated auto-merge (>= 0.85) vs. GitHub PR review (< 0.85)", "High-certainty updates stay fresh automatically; ambiguous changes get human sign-off."],
            ["Platform Abstraction", "Strict single-parent Application & Technology Platforms (0..1)", "Clean drill-down/drill-up visual navigation and non-double-counted cost, tier, and risk roll-ups."],
            ["Target-State Planning", "Point-in-time Git Scenario Branches (full or scoped Platforms)", "Simple isolated 'What-If' planning without complex multi-team CMDB rebase conflicts."],
            ["Identity & Access", "User-specific Microsoft Entra ID (OAuth 2.0 / OIDC)", "Per-user audit attribution in Git commits/PRs and Entra App Role enforcement across UI, API, and MCP."],
        ],
    )

    # Section 2
    doc.add_heading("2. Concept Architecture", level=1)
    doc.add_paragraph(
        "The platform separates the headless semantic data layer from decoupled user interfaces and external AI "
        "agents. GitHub serves as the durable, versioned System of Record (ea-model), while a stateless container "
        "maintains a disposable SQLite projection cache for instant search, platform roll-ups, blast-radius "
        "traversal, REST APIs, and Remote MCP exposure."
    )
    p_img1 = doc.add_paragraph()
    p_img1.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_img1.add_run().add_picture(str(png_paths["01-concept-architecture"]), width=Inches(6.9))
    p_cap1 = doc.add_paragraph("Figure 1 — End-to-End Concept Architecture (Editable source: docs/diagrams/01-concept-architecture.drawio)")
    p_cap1.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_cap1.runs[0].italic = True
    p_cap1.runs[0].font.size = Pt(8.5)

    doc.add_heading("2.1 Key Architectural Components", level=2)
    bullets = [
        ("GitHub System of Record (ea-model): ", "Stores canonical YAML files per element, pull requests for low-confidence AI proposals, and isolated scenario/* branches for Target-State clones."),
        ("Disposable Read/Query Cache (node:sqlite + FTS5): ", "Rebuilt from Git in milliseconds; powers full-text search, automatic L1 Platform-to-Platform roll-ups, 1–5 hop impact analysis, and EOL risk radar."),
        ("Headless REST API & Remote MCP (/mcp): ", "Serves both plain-language and ArchiMate 4 views over HTTPS, protected by Entra ID Bearer JWT validation and RFC 9728 OAuth Protected Resource Metadata."),
        ("Decoupled Plain-Language Web UI + EA Guide: ", "Standalone nginx/SPA container featuring an interactive SVG Visual Graph (L1->L2->L3 drill-down and drill-up), Portfolio & TIME Rationalization, Capability Heatmap, Integration Catalog, Target-State Cloner, and an embedded OpenAI-compatible AI Guide & Executive Report Generator."),
    ]
    for b_lead, b_txt in bullets:
        bp = doc.add_paragraph(style="List Bullet")
        r = bp.add_run(b_lead)
        r.bold = True
        bp.add_run(b_txt)

    # Section 3
    doc.add_heading("3. Baseline Metamodel (ArchiMate 4.0 — Minimal 1-2-3 Core)", level=1)
    doc.add_paragraph(
        "Evolving the pragmatic ArchiMate 1-2-3 (80% Rule) reference model into ArchiMate 4.0 streamlines the "
        "metamodel by unifying previously duplicated layer concepts (Service, Process, Role, Interface) into the "
        "Common Domain, while introducing first-class Application Platforms, Technology Platforms, and insurance "
        "portfolio attributes (Hosting Type, Application Tier, Data Classification)."
    )
    p_img2 = doc.add_paragraph()
    p_img2.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_img2.add_run().add_picture(str(png_paths["02-archimate4-metamodel"]), width=Inches(6.9))
    p_cap2 = doc.add_paragraph("Figure 2 — ArchiMate 4.0 Minimal 1-2-3 Metamodel (Editable source: docs/diagrams/02-archimate4-metamodel.drawio)")
    p_cap2.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_cap2.runs[0].italic = True
    p_cap2.runs[0].font.size = Pt(8.5)

    add_styled_table(
        doc,
        ["Plain-Language Label", "Canonical ArchiMate 4 Type", "Abstraction", "Key Attributes / Role"],
        [
            ["Business Capability", "Capability", "L0–L2", "Insurance capability hierarchy (e.g., Claims Handling, Contracting)"],
            ["Application Platform", "Grouping <<Application Platform>>", "L1 (Platform)", "Strict single-parent container (0..1); Hosting Type, Tier, Classification"],
            ["Technology Platform", "Grouping <<Technology Platform>>", "L1 (Platform)", "Shared infra platforms (Public Cloud, Private Cloud, Core Infra)"],
            ["Application / System", "ApplicationComponent", "L2–L4", "Primary software asset; links to ServiceNow cmdb_ci_business_app"],
            ["Data Entity", "DataObject", "L2–L3", "Key logical data entity (Policy, Claim, Customer) & Data Classification"],
            ["Infrastructure / Host", "Node", "L2–L4", "Aggregated clusters, cloud accounts, mainframe (omits Physical Equipment)"],
            ["Runtime / Software", "SystemSoftware", "L3–L4", "OS, DB engine, CICS, middleware; tracks EOL date for Risk Radar"],
            ["Service / Process / API", "Service / Process / Interface", "L1–L4", "Unified ArchiMate 4 Common Domain behavior & integration boundaries"],
            ["Owner / Team / Agent", "Role", "Any", "Unified ownership for teams, human roles, and AI agents"],
            ["Location / Region", "Location", "Any", "Prescriptive site or cloud region (via Association, never Composition)"],
            ["Target State / Scenario", "Plateau", "Git Branch", "Point-in-time cloned snapshot for future-state planning"],
        ],
    )

    # Section 4
    doc.add_heading("4. ServiceNow CSDM Mapping & Anti-CMDB-Replica Strategy", level=1)
    doc.add_paragraph(
        "An Enterprise Architecture repository must never become a bloated replica of the CMDB. ServiceNow's Common "
        "Service Data Model (CSDM) provides the ideal abstraction boundary: sync logical Business Applications, "
        "Production Application Services, Technical Services/Clusters, Software EOL models, and Owner Groups—while "
        "leaving ephemeral VMs, pods, IPs, non-prod sandboxes, and operational tickets inside ServiceNow (deep-linked "
        "via servicenow_sys_id)."
    )
    p_img3 = doc.add_paragraph()
    p_img3.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_img3.add_run().add_picture(str(png_paths["03-servicenow-csdm-sync"]), width=Inches(6.9))
    p_cap3 = doc.add_paragraph("Figure 3 — ServiceNow CSDM Sync Boundary & Field-Level Ownership (Editable source: docs/diagrams/03-servicenow-csdm-sync.drawio)")
    p_cap3.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_cap3.runs[0].italic = True
    p_cap3.runs[0].font.size = Pt(8.5)

    add_styled_table(
        doc,
        ["ServiceNow CSDM Table", "Sync Scope", "ArchiMate 4 Target", "Field-Level Authority"],
        [
            ["cmdb_ci_business_app", "Active / Planned Apps", "ApplicationComponent", "SNOW owns lifecycle, owner, sys_id; EA owns Platform & Capabilities"],
            ["cmdb_ci_service_auto", "Production Only", "Collapsed hosting/flow links", "Bridges logical Business App to runtime infra without Dev/Test bloat"],
            ["cmdb_ci_service_technical", "Active Tech Services", "TechnologyPlatform / Service", "Maps shared enterprise hosting & platform capabilities"],
            ["cmdb_ci_k8s_cluster / db_instance", "Aggregated Cluster/DB", "Node / SystemSoftware", "Excludes individual VMs, pods, NICs, and ephemeral hosts"],
            ["sn_apm_tpm_software_model", "Software Lifecycle", "SystemSoftware.eol_date", "Powers automated EOL & technology obsolescence risk reporting"],
            ["sys_user_group", "Referenced Groups Only", "Role", "Maps owning/supporting engineering teams"],
        ],
    )

    # Section 5
    doc.add_heading("5. Security (Entra ID), AI Governance & Phased Roadmap", level=1)
    doc.add_paragraph(
        "All interactive access—whether through the Web UI or Remote MCP clients—requires user-specific Microsoft "
        "Entra ID OAuth 2.0 / OIDC Bearer tokens validated against Entra JWKS. Role-based access is enforced via "
        "Entra App Roles (EA.Viewer, EA.Contributor, EA.Architect, EA.Admin), and every write records the signed-in "
        "user's UPN in Git commit history and element provenance."
    )
    add_styled_table(
        doc,
        ["Phase", "Scope & Deliverables", "Status"],
        [
            ["Phase 1 — Core Semantic Layer", "GitHub YAML schema, ArchiMate 4 validator, SQLite/FTS5 cache, Platform roll-ups, ArchiMate 3.2->4.0 importer.", "Complete"],
            ["Phase 2 — API, Remote MCP & UI", "Entra ID RBAC REST API, Streamable HTTP MCP (/mcp), Visual Graph, Portfolio/TIME, Heatmap, AI Guide & Reporting.", "Complete"],
            ["Phase 3 — Live Connectors", "Scheduled ServiceNow CSDM Table API sync worker + external AI ingestion agents (Confluence, Draw.io, Gliffy, Mermaid).", "Next"],
            ["Phase 4 — Cloud & Entra Production", "Deploy containers to Cloud Run / GKE / EKS, enable AUTH_MODE=entra, switch write adapter to GitHub App PR mode.", "Planned"],
        ],
    )

    doc.save(OUT_DOCX)
    print(f"Generated Word document: {OUT_DOCX}")


def main():
    diagrams = build_diagrams()
    png_paths = {}
    for d in diagrams:
        xml_path = DIAG_DIR / f"{d['name']}.drawio"
        png_path = DIAG_DIR / f"{d['name']}.png"
        write_drawio_xml(d, xml_path)
        render_diagram_png(d, png_path)
        png_paths[d["name"]] = png_path
        print(f"Generated {xml_path.name} and {png_path.name}")

    build_word_doc(png_paths)


if __name__ == "__main__":
    main()
