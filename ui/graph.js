/**
 * Zero-dependency interactive SVG Graph Explorer with Drill-Down & Drill-Up.
 * Supports:
 *  - L1: Enterprise Platforms + auto-rolled-up Platform-to-Platform links
 *  - L2: Platform Drill-Down (member components/nodes + external neighbors)
 *  - L3: Element Focus Graph (Upstream <- Focus -> Downstream, 1-hop or 2-hop)
 *  - Drag-to-reposition nodes, zoom/pan, breadcrumbs, and plain-language / ArchiMate 4 toggle.
 */

const DOMAIN_COLORS = {
  ApplicationPlatform: "#38bdf8",
  ApplicationComponent: "#38bdf8",
  TechnologyPlatform: "#4ade80",
  Node: "#4ade80",
  SystemSoftware: "#22c55e",
  Capability: "#fbbf24",
  Service: "#facc15",
  Process: "#f59e0b",
  Role: "#fde047",
  Interface: "#60a5fa",
  DataObject: "#c084fc",
  Location: "#f472b6",
  Plateau: "#fb7185",
};

function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function truncate(str, max = 26) {
  if (!str) return "";
  return str.length > max ? str.slice(0, max - 1) + "…" : str;
}

export class GraphExplorer {
  constructor(container, getGraphData, getArchiMateMode, onJumpToDetails) {
    this.container = container;
    this.getGraphData = getGraphData;
    this.getArchiMateMode = getArchiMateMode;
    this.onJumpToDetails = onJumpToDetails;

    // Navigation stack for Drill-Down / Drill-Up
    // Each entry: { level: 'L1' | 'L2' | 'L3', id: string | null, label: string }
    this.stack = [{ level: "L1", id: null, label: "Enterprise Platforms (L1)" }];
    this.selectedId = null;
    this.hops = 1;
    this.zoom = 1;
    this.pan = { x: 0, y: 0 };
    this.nodes = [];
    this.edges = [];
    this.nodeMap = new Map();
  }

  publicFocus(elementId) {
    const data = this.getGraphData();
    const el = data.elements.find((e) => e.id === elementId);
    if (!el) return;

    if (el.archimate_type === "ApplicationPlatform" || el.archimate_type === "TechnologyPlatform") {
      this.stack = [
        { level: "L1", id: null, label: "Enterprise Platforms (L1)" },
        { level: "L2", id: el.id, label: el.name },
      ];
    } else {
      const stack = [{ level: "L1", id: null, label: "Enterprise Platforms (L1)" }];
      if (el.parent_platform) {
        const p = data.elements.find((x) => x.id === el.parent_platform);
        if (p) stack.push({ level: "L2", id: p.id, label: p.name });
      }
      stack.push({ level: "L3", id: el.id, label: el.name });
      this.stack = stack;
    }
    this.selectedId = el.id;
    this.zoom = 1;
    this.pan = { x: 0, y: 0 };
    this.render();
  }

  currentFrame() {
    return this.stack[this.stack.length - 1];
  }

  drillInto(nodeId) {
    const data = this.getGraphData();
    const el = data.elements.find((e) => e.id === nodeId);
    if (!el) return;

    const current = this.currentFrame();
    if (current.id === nodeId) return;

    const level =
      el.archimate_type === "ApplicationPlatform" || el.archimate_type === "TechnologyPlatform"
        ? "L2"
        : "L3";

    this.stack.push({ level, id: el.id, label: el.name });
    this.selectedId = el.id;
    this.zoom = 1;
    this.pan = { x: 0, y: 0 };
    this.render();
  }

  drillUp() {
    if (this.stack.length <= 1) return;
    this.stack.pop();
    const current = this.currentFrame();
    this.selectedId = current.id;
    this.zoom = 1;
    this.pan = { x: 0, y: 0 };
    this.render();
  }

  jumpToBreadcrumb(index) {
    this.stack = this.stack.slice(0, index + 1);
    const current = this.currentFrame();
    this.selectedId = current.id;
    this.zoom = 1;
    this.pan = { x: 0, y: 0 };
    this.render();
  }

  buildScene() {
    const data = this.getGraphData();
    const elById = new Map(data.elements.map((e) => [e.id, e]));
    const frame = this.currentFrame();
    const nodes = [];
    const edges = [];

    if (frame.level === "L1") {
      // Top row: Application Platforms; Bottom row: Technology Platforms
      const appPlats = data.platforms.filter((p) => p.archimate_type === "ApplicationPlatform");
      const techPlats = data.platforms.filter((p) => p.archimate_type === "TechnologyPlatform");

      const placeRow = (list, y) => {
        const spacing = 270;
        const startX = 480 - ((list.length - 1) * spacing) / 2;
        list.forEach((p, idx) => {
          nodes.push({
            id: p.id,
            el: p,
            x: startX + idx * spacing,
            y,
            w: 220,
            h: 84,
            subtitle: `${p.member_count} member(s)`,
            isFocus: p.id === this.selectedId,
            isExternal: false,
          });
        });
      };

      placeRow(appPlats, 150);
      placeRow(techPlats, 390);

      for (const r of data.rollups) {
        edges.push({
          source: r.source_platform_id,
          target: r.target_platform_id,
          label: `${r.plain_label} (${r.link_count})`,
          archiLabel: r.archimate_type,
        });
      }
    } else if (frame.level === "L2") {
      // Platform Drill-Down: show member components in center columns, external neighbors on sides
      const members = data.elements.filter((e) => e.parent_platform === frame.id);
      const memberIds = new Set(members.map((m) => m.id));

      const rels = data.relationships.filter(
        (r) => memberIds.has(r.source_id) || memberIds.has(r.target_id)
      );

      const externalUpstream = new Set();
      const externalDownstream = new Set();
      for (const r of rels) {
        if (!memberIds.has(r.source_id) && memberIds.has(r.target_id)) {
          externalUpstream.add(r.source_id);
        } else if (memberIds.has(r.source_id) && !memberIds.has(r.target_id)) {
          externalDownstream.add(r.target_id);
        }
      }

      // Place members in a tidy 2-column grid in the center
      const cols = members.length > 5 ? 2 : 1;
      const colGap = 240;
      const rowGap = 92;
      const startY = 85;
      members.forEach((m, i) => {
        const col = i % cols;
        const row = Math.floor(i / cols);
        const cx = cols === 2 ? 360 + col * colGap : 480;
        nodes.push({
          id: m.id,
          el: m,
          x: cx,
          y: startY + row * rowGap,
          w: 205,
          h: 68,
          subtitle: m.display_type,
          isFocus: m.id === this.selectedId,
          isExternal: false,
        });
      });

      const placeSide = (ids, x) => {
        const arr = Array.from(ids).slice(0, 10);
        arr.forEach((id, i) => {
          const el = elById.get(id);
          if (!el) return;
          nodes.push({
            id: el.id,
            el,
            x,
            y: 90 + i * 82,
            w: 185,
            h: 62,
            subtitle: el.display_type,
            isFocus: el.id === this.selectedId,
            isExternal: true,
          });
        });
      };

      placeSide(externalUpstream, 110);
      placeSide(externalDownstream, 860);

      const nodeIds = new Set(nodes.map((n) => n.id));
      for (const r of rels) {
        if (nodeIds.has(r.source_id) && nodeIds.has(r.target_id)) {
          edges.push({
            source: r.source_id,
            target: r.target_id,
            label: r.plain_label,
            archiLabel: r.archimate_type,
          });
        }
      }
    } else {
      // L3 Element Focus Graph: Upstream on left, Focus in center, Downstream on right
      const focusEl = elById.get(frame.id);
      if (focusEl) {
        const upstream = new Map(); // id -> depth
        const downstream = new Map(); // id -> depth

        const bfs = (dir, targetMap) => {
          const queue = [{ id: focusEl.id, depth: 0 }];
          const seen = new Set([focusEl.id]);
          while (queue.length > 0) {
            const cur = queue.shift();
            if (cur.depth >= this.hops) continue;
            for (const r of data.relationships) {
              const nextId =
                dir === "up"
                  ? r.target_id === cur.id
                    ? r.source_id
                    : null
                  : r.source_id === cur.id
                  ? r.target_id
                  : null;
              if (!nextId || seen.has(nextId)) continue;
              seen.add(nextId);
              targetMap.set(nextId, cur.depth + 1);
              queue.push({ id: nextId, depth: cur.depth + 1 });
            }
          }
        };

        bfs("up", upstream);
        bfs("down", downstream);

        // Center focus node
        nodes.push({
          id: focusEl.id,
          el: focusEl,
          x: 480,
          y: 260,
          w: 220,
          h: 78,
          subtitle: focusEl.display_type,
          isFocus: true,
          isExternal: false,
        });

        const placeCol = (mapEntries, baseX, stepX) => {
          const byDepth = new Map();
          for (const [id, d] of mapEntries) {
            if (!byDepth.has(d)) byDepth.set(d, []);
            byDepth.get(d).push(id);
          }
          for (const [d, ids] of byDepth.entries()) {
            const x = baseX + (d - 1) * stepX;
            const gap = 82;
            const startY = 260 - ((ids.length - 1) * gap) / 2;
            ids.forEach((id, idx) => {
              if (nodes.some((n) => n.id === id)) return;
              const el = elById.get(id);
              if (!el) return;
              nodes.push({
                id: el.id,
                el,
                x,
                y: Math.max(55, startY + idx * gap),
                w: 195,
                h: 64,
                subtitle: el.display_type,
                isFocus: el.id === this.selectedId,
                isExternal: false,
              });
            });
          }
        };

        placeCol(upstream.entries(), 190, -210);
        placeCol(downstream.entries(), 770, 210);

        const nodeIds = new Set(nodes.map((n) => n.id));
        for (const r of data.relationships) {
          if (nodeIds.has(r.source_id) && nodeIds.has(r.target_id)) {
            edges.push({
              source: r.source_id,
              target: r.target_id,
              label: r.plain_label,
              archiLabel: r.archimate_type,
            });
          }
        }
      }
    }

    this.nodes = nodes;
    this.edges = edges;
    this.nodeMap = new Map(nodes.map((n) => [n.id, n]));
  }

  render() {
    this.buildScene();
    const frame = this.currentFrame();
    const data = this.getGraphData();
    const selectedEl = this.selectedId
      ? data.elements.find((e) => e.id === this.selectedId)
      : null;

    this.container.innerHTML = `
      <div class="graph-toolbar">
        <div class="breadcrumbs">
          ${this.stack
            .map(
              (s, i) => `
            <button class="crumb ${i === this.stack.length - 1 ? "active" : ""}" data-crumb="${i}">
              ${esc(s.label)}
            </button>${i < this.stack.length - 1 ? '<span class="crumb-sep">&rsaquo;</span>' : ""}`
            )
            .join("")}
        </div>
        <div class="graph-actions">
          ${
            this.stack.length > 1
              ? '<button class="btn" id="btnDrillUp">⬆️ Drill Up</button>'
              : ""
          }
          ${
            frame.level === "L3"
              ? `<label class="toggle-pill" style="padding:4px 10px;">
                  <span>Depth:</span>
                  <select id="hopSelect" style="padding:2px 6px;border:none;background:transparent;">
                    <option value="1" ${this.hops === 1 ? "selected" : ""}>1 Hop</option>
                    <option value="2" ${this.hops === 2 ? "selected" : ""}>2 Hops</option>
                  </select>
                </label>`
              : ""
          }
          <button class="btn" id="btnZoomOut" title="Zoom out">&minus;</button>
          <button class="btn" id="btnZoomReset" title="Reset zoom">Fit</button>
          <button class="btn" id="btnZoomIn" title="Zoom in">+</button>
        </div>
      </div>

      <div class="graph-layout">
        <div class="graph-canvas-wrap">
          <div class="graph-hint">
            Click a node to inspect &bull; <strong>Double-click</strong> any Platform or System to <strong>Drill Down</strong> &bull; Drag nodes to arrange
          </div>
          <svg id="eaGraphSvg" class="graph-svg" viewBox="0 0 980 560">
            <defs>
              <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#64748b" />
              </marker>
            </defs>
            <g id="graphViewport" transform="translate(${this.pan.x}, ${this.pan.y}) scale(${this.zoom})">
              <g id="graphEdges"></g>
              <g id="graphNodes"></g>
            </g>
          </svg>
        </div>

        <div class="graph-inspector card">
          ${this.renderInspectorHtml(selectedEl, data)}
        </div>
      </div>
    `;

    this.drawSvgElements();
    this.bindEvents();
  }

  renderInspectorHtml(el, data) {
    if (!el) {
      return `
        <h3>Relationship Inspector</h3>
        <p>Click any node on the canvas to inspect its properties, or <strong>double-click</strong> a Platform or System to drill down into its connections.</p>
        <div class="legend-block">
          <div class="legend-item"><span class="swatch" style="background:#38bdf8"></span> Application Platform / System</div>
          <div class="legend-item"><span class="swatch" style="background:#4ade80"></span> Technology Platform / Infrastructure</div>
          <div class="legend-item"><span class="swatch" style="background:#fbbf24"></span> Capability / Service / Process</div>
          <div class="legend-item"><span class="swatch" style="background:#c084fc"></span> Data Entity</div>
        </div>
      `;
    }

    const archiMode = this.getArchiMateMode();
    const isPlat =
      el.archimate_type === "ApplicationPlatform" || el.archimate_type === "TechnologyPlatform";
    const parentPlat = el.parent_platform
      ? data.elements.find((e) => e.id === el.parent_platform)
      : null;
    const outCount = data.relationships.filter((r) => r.source_id === el.id).length;
    const inCount = data.relationships.filter((r) => r.target_id === el.id).length;
    const membersCount = data.elements.filter((e) => e.parent_platform === el.id).length;

    return `
      <div class="tag-row">
        <span class="tag tag-accent">${esc(el.display_type)}</span>
        ${archiMode ? `<span class="tag tag-archi">&lt;&lt;${esc(el.archimate_type)}&gt;&gt;</span>` : ""}
        ${el.eol_date ? `<span class="tag tag-danger">EOL ${esc(el.eol_date)}</span>` : ""}
      </div>
      <h3>${esc(el.name)}</h3>
      <p>${esc(el.description || "No description.")}</p>

      <div class="tag-row">
        ${el.hosting_type ? `<span class="tag">${esc(el.hosting_type.toUpperCase())}</span>` : ""}
        ${el.application_tier ? `<span class="tag tag-warn">${esc(el.application_tier.replace(/_/g, " "))}</span>` : ""}
        ${el.data_classification ? `<span class="tag tag-danger">${esc(el.data_classification)}</span>` : ""}
      </div>

      <div style="font-size:0.82rem;color:var(--muted);margin-bottom:12px;">
        ${isPlat ? `<div>Members: <strong>${membersCount}</strong></div>` : ""}
        <div>Incoming links: <strong>${inCount}</strong> &bull; Outgoing links: <strong>${outCount}</strong></div>
        ${parentPlat ? `<div>Platform: <strong>${esc(parentPlat.name)}</strong></div>` : ""}
      </div>

      <div style="display:flex;flex-direction:column;gap:8px;">
        <button class="btn btn-primary" id="btnInspectorDrill">
          ${isPlat ? "⬇️ Drill Into Platform Members" : "⬇️ Focus on Relationships"}
        </button>
        ${
          parentPlat
            ? `<button class="btn" id="btnInspectorParent">⬆️ Jump to ${esc(parentPlat.name)}</button>`
            : ""
        }
        <button class="btn" id="btnInspectorDetails">🔎 Open Full Blast Radius</button>
      </div>
    `;
  }

  drawSvgElements() {
    const edgesG = this.container.querySelector("#graphEdges");
    const nodesG = this.container.querySelector("#graphNodes");
    if (!edgesG || !nodesG) return;

    const archiMode = this.getArchiMateMode();

    edgesG.innerHTML = this.edges
      .map((e) => {
        const s = this.nodeMap.get(e.source);
        const t = this.nodeMap.get(e.target);
        if (!s || !t) return "";
        const dx = t.x - s.x;
        const dy = t.y - s.y;
        const dist = Math.hypot(dx, dy) || 1;
        // Stop arrowhead at target box boundary approx
        const padT = Math.min(t.w, t.h) * 0.55;
        const padS = Math.min(s.w, s.h) * 0.52;
        const x1 = s.x + (dx / dist) * padS;
        const y1 = s.y + (dy / dist) * padS;
        const x2 = t.x - (dx / dist) * padT;
        const y2 = t.y - (dy / dist) * padT;
        const mx = (x1 + x2) / 2;
        const my = (y1 + y2) / 2 - 12;
        const label = archiMode ? `${e.label} [${e.archiLabel}]` : e.label;

        return `
          <g class="g-edge">
            <path d="M ${x1} ${y1} Q ${mx} ${my} ${x2} ${y2}" fill="none" stroke="#64748b" stroke-width="1.8" marker-end="url(#arrow)" />
            <text x="${mx}" y="${my - 2}" text-anchor="middle" fill="#94a3b8" font-size="10.5">${esc(truncate(label, 30))}</text>
          </g>
        `;
      })
      .join("");

    nodesG.innerHTML = this.nodes
      .map((n) => {
        const color = DOMAIN_COLORS[n.el.archimate_type] || "#94a3b8";
        const isEol = n.el.lifecycle === "deprecated" || Boolean(n.el.eol_date);
        const rx = n.x - n.w / 2;
        const ry = n.y - n.h / 2;
        const stroke = n.isFocus ? "#38bdf8" : isEol ? "#ef4444" : "#334155";
        const strokeWidth = n.isFocus ? 2.8 : 1.4;
        const sub = archiMode ? `<<${n.el.archimate_type}>>` : n.subtitle;

        return `
          <g class="g-node" data-node-id="${esc(n.id)}" style="cursor:pointer;">
            <rect x="${rx}" y="${ry}" width="${n.w}" height="${n.h}" rx="10"
              fill="${n.isExternal ? "#131d31" : "#1e293b"}"
              stroke="${stroke}" stroke-width="${strokeWidth}"
              ${n.isExternal ? 'stroke-dasharray="5 3"' : ""} />
            <rect x="${rx}" y="${ry}" width="6" height="${n.h}" rx="3" fill="${color}" />
            <text x="${rx + 16}" y="${ry + 26}" fill="#f1f5f9" font-size="12.5" font-weight="600">${esc(truncate(n.el.name, 25))}</text>
            <text x="${rx + 16}" y="${ry + 45}" fill="#94a3b8" font-size="10.5">${esc(truncate(sub, 28))}</text>
            ${
              isEol
                ? `<rect x="${rx + n.w - 46}" y="${ry + 8}" width="38" height="16" rx="8" fill="#7f1d1d" stroke="#ef4444" />
                   <text x="${rx + n.w - 27}" y="${ry + 19}" text-anchor="middle" fill="#fecaca" font-size="9" font-weight="700">EOL</text>`
                : ""
            }
          </g>
        `;
      })
      .join("");
  }

  bindEvents() {
    this.container.querySelectorAll("[data-crumb]").forEach((btn) =>
      btn.addEventListener("click", () => this.jumpToBreadcrumb(Number(btn.dataset.crumb)))
    );

    this.container.querySelector("#btnDrillUp")?.addEventListener("click", () => this.drillUp());

    this.container.querySelector("#hopSelect")?.addEventListener("change", (ev) => {
      this.hops = Number(ev.target.value);
      this.render();
    });

    this.container.querySelector("#btnZoomIn")?.addEventListener("click", () => {
      this.zoom = Math.min(2.2, this.zoom + 0.15);
      this.updateViewport();
    });
    this.container.querySelector("#btnZoomOut")?.addEventListener("click", () => {
      this.zoom = Math.max(0.45, this.zoom - 0.15);
      this.updateViewport();
    });
    this.container.querySelector("#btnZoomReset")?.addEventListener("click", () => {
      this.zoom = 1;
      this.pan = { x: 0, y: 0 };
      this.updateViewport();
    });

    this.container.querySelector("#btnInspectorDrill")?.addEventListener("click", () => {
      if (this.selectedId) this.drillInto(this.selectedId);
    });
    this.container.querySelector("#btnInspectorParent")?.addEventListener("click", () => {
      const data = this.getGraphData();
      const el = data.elements.find((e) => e.id === this.selectedId);
      if (el?.parent_platform) this.publicFocus(el.parent_platform);
    });
    this.container.querySelector("#btnInspectorDetails")?.addEventListener("click", () => {
      if (this.selectedId) this.onJumpToDetails(this.selectedId);
    });

    // Node click, double-click drill-down, and drag-to-reposition
    const svg = this.container.querySelector("#eaGraphSvg");
    let dragNode = null;
    let dragged = false;
    let startPt = { x: 0, y: 0 };

    const svgPoint = (ev) => {
      const rect = svg.getBoundingClientRect();
      const vb = svg.viewBox.baseVal;
      return {
        x: ((ev.clientX - rect.left) * (vb.width / rect.width) - this.pan.x) / this.zoom,
        y: ((ev.clientY - rect.top) * (vb.height / rect.height) - this.pan.y) / this.zoom,
      };
    };

    this.container.querySelectorAll(".g-node").forEach((g) => {
      const id = g.dataset.nodeId;
      g.addEventListener("mousedown", (ev) => {
        ev.stopPropagation();
        dragNode = this.nodeMap.get(id);
        dragged = false;
        startPt = svgPoint(ev);
      });
      g.addEventListener("click", (ev) => {
        ev.stopPropagation();
        if (dragged) return;
        this.selectedId = id;
        this.render();
      });
      g.addEventListener("dblclick", (ev) => {
        ev.stopPropagation();
        this.drillInto(id);
      });
    });

    svg.addEventListener("mousemove", (ev) => {
      if (!dragNode) return;
      const pt = svgPoint(ev);
      if (Math.hypot(pt.x - startPt.x, pt.y - startPt.y) > 3) dragged = true;
      dragNode.x = pt.x;
      dragNode.y = pt.y;
      this.drawSvgElements();
    });

    window.addEventListener(
      "mouseup",
      () => {
        if (dragNode && dragged) {
          dragNode = null;
          // Re-bind node listeners after live redraw
          this.bindNodeEventsOnly();
        } else {
          dragNode = null;
        }
      },
      { once: false }
    );
  }

  bindNodeEventsOnly() {
    this.container.querySelectorAll(".g-node").forEach((g) => {
      const id = g.dataset.nodeId;
      g.addEventListener("click", (ev) => {
        ev.stopPropagation();
        this.selectedId = id;
        this.render();
      });
      g.addEventListener("dblclick", (ev) => {
        ev.stopPropagation();
        this.drillInto(id);
      });
    });
  }

  updateViewport() {
    const vp = this.container.querySelector("#graphViewport");
    if (vp) vp.setAttribute("transform", `translate(${this.pan.x}, ${this.pan.y}) scale(${this.zoom})`);
  }
}
