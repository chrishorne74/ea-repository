import { GraphExplorer } from "./graph.js";

const API_BASE = window.EA_API_BASE || "";

const state = {
  view: "graph",
  archimateMode: false,
  selectedElementId: null,
  graphData: { elements: [], relationships: [], platforms: [], rollups: [] },
  platforms: [],
  rollups: [],
  elements: [],
  risks: [],
  proposals: [],
  scenarios: [],
  portfolio: null,
  capabilities: [],
  integrations: [],
  user: null,
};

let graphExplorer = null;

async function api(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.detail || err.error || `HTTP ${res.status}`);
  }
  return res.json();
}

function fmtAttr(val) {
  if (!val) return "";
  return val.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function archiTag(type) {
  return state.archimateMode ? `<span class="tag tag-archi">&lt;&lt;${type}&gt;&gt;</span>` : "";
}

async function refreshAll() {
  const [health, me, graphData, risks, proposals, scenarios, portfolio, capabilities, integrations] =
    await Promise.all([
      api("/health"),
      api("/api/me"),
      api("/api/graph"),
      api("/api/risks/eol"),
      api("/api/proposals"),
      api("/api/scenarios"),
      api("/api/analytics/portfolio"),
      api("/api/analytics/capabilities"),
      api("/api/analytics/integrations"),
    ]);

  state.user = me;
  state.graphData = graphData;
  state.platforms = graphData.platforms;
  state.rollups = graphData.rollups;
  state.elements = graphData.elements;
  state.risks = risks.items;
  state.proposals = proposals.items;
  state.scenarios = scenarios.items;
  state.portfolio = portfolio;
  state.capabilities = capabilities.items;
  state.integrations = integrations.items;

  document.getElementById("userBadge").textContent = `${me.name} • ${(me.highest_role || "EA.Viewer").replace("EA.", "")}`;
  document.getElementById("statElements").textContent = health.elements;
  document.getElementById("statRels").textContent = health.relationships;
  document.getElementById("statAuth").textContent = health.authMode.toUpperCase();

  const pending = state.proposals.filter((p) => p.status === "pending_review").length;
  document.getElementById("pendingCount").textContent = String(pending);

  render();
}

function render() {
  const main = document.getElementById("mainContent");
  if (state.view === "graph") {
    if (!graphExplorer) {
      graphExplorer = new GraphExplorer(
        main,
        () => state.graphData,
        () => state.archimateMode,
        (id) => openElement(id)
      );
    }
    graphExplorer.render();
  } else if (state.view === "platforms") renderPlatforms(main);
  else if (state.view === "portfolio") renderPortfolio(main);
  else if (state.view === "capabilities") renderCapabilities(main);
  else if (state.view === "integrations") renderIntegrations(main);
  else if (state.view === "roadmap") renderRoadmap(main);
  else if (state.view === "reports") renderReports(main);
  else if (state.view === "explorer") renderExplorer(main);
  else if (state.view === "risks") renderRisks(main);
  else if (state.view === "proposals") renderProposals(main);
  else if (state.view === "scenarios") renderScenarios(main);
}

function renderPlatforms(container) {
  const appPlatforms = state.platforms.filter((p) => p.archimate_type === "ApplicationPlatform");
  const techPlatforms = state.platforms.filter((p) => p.archimate_type === "TechnologyPlatform");

  const cardHtml = (p) => `
    <div class="card">
      <div class="tag-row">
        <span class="tag tag-accent">${p.display_type}</span>
        ${archiTag(p.archimate_type)}
        ${p.hosting_type ? `<span class="tag">${fmtAttr(p.hosting_type)}</span>` : ""}
        ${p.application_tier ? `<span class="tag tag-warn">${fmtAttr(p.application_tier)}</span>` : ""}
        ${p.data_classification ? `<span class="tag tag-danger">${fmtAttr(p.data_classification)}</span>` : ""}
      </div>
      <h3>${p.name}</h3>
      <p>${p.description || ""}</p>
      <ul class="member-list">
        ${p.members
          .map(
            (m) => `
          <li class="member-item" data-open-id="${m.id}">
            <span>${m.name}</span>
            <span>
              ${m.eol_date ? `<span class="tag tag-danger">EOL ${m.eol_date}</span>` : ""}
              <span class="tag">${m.display_type}</span>
            </span>
          </li>`
          )
          .join("")}
      </ul>
    </div>
  `;

  container.innerHTML = `
    <div class="section-header">
      <h2>Application Platforms</h2>
      <span class="tag tag-accent">${appPlatforms.length} Platforms</span>
    </div>
    <div class="grid">${appPlatforms.map(cardHtml).join("")}</div>

    <div class="section-header" style="margin-top:28px;">
      <h2>Technology Platforms</h2>
      <span class="tag tag-success">${techPlatforms.length} Shared Platforms</span>
    </div>
    <div class="grid">${techPlatforms.map(cardHtml).join("")}</div>

    <div class="section-header" style="margin-top:28px;">
      <h2>Auto-Computed Platform Dependencies (L1 Roll-Up)</h2>
    </div>
    <div class="card">
      ${
        state.rollups.length === 0
          ? "<p>No cross-platform dependencies detected yet.</p>"
          : state.rollups
              .map(
                (r) => `
        <div class="rollup-row">
          <strong>${r.source_platform_name}</strong>
          <span class="tag tag-accent">${r.plain_label}</span>
          ${archiTag(r.archimate_type)}
          <strong>${r.target_platform_name}</strong>
          <span class="tag" style="margin-left:auto;">${r.link_count} underlying link(s)</span>
        </div>`
              )
              .join("")
      }
    </div>
  `;

  container.querySelectorAll("[data-open-id]").forEach((el) => {
    el.addEventListener("click", () => openElement(el.dataset.openId));
  });
}

async function openElement(id) {
  state.selectedElementId = id;
  state.view = "explorer";
  document.querySelectorAll(".nav-item").forEach((b) =>
    b.classList.toggle("active", b.dataset.view === "explorer")
  );
  render();
}

async function renderExplorer(container) {
  container.innerHTML = `
    <div class="section-header">
      <h2>Explorer &amp; Impact Analyzer</h2>
      <input class="input" id="searchBox" placeholder="Search apps, platforms, infra, data..." style="min-width:280px;" />
    </div>
    <div class="grid" style="grid-template-columns: 1fr 1.4fr;">
      <div class="card">
        <h3>All Elements (${state.elements.length})</h3>
        <ul class="member-list" id="explorerList"></ul>
      </div>
      <div class="card" id="detailPane">
        <p>Select any element on the left to inspect its plain-language relationships, ServiceNow link, and blast radius.</p>
      </div>
    </div>
  `;

  const renderList = (items) => {
    const ul = document.getElementById("explorerList");
    ul.innerHTML = items
      .map(
        (e) => `
      <li class="member-item" data-el-id="${e.id}">
        <span><strong>${e.name}</strong></span>
        <span>${archiTag(e.archimate_type)} <span class="tag">${e.display_type}</span></span>
      </li>`
      )
      .join("");
    ul.querySelectorAll("[data-el-id]").forEach((li) =>
      li.addEventListener("click", () => loadDetails(li.dataset.elId))
    );
  };

  renderList(state.elements);

  document.getElementById("searchBox").addEventListener("input", async (ev) => {
    const q = ev.target.value.trim();
    const res = await api(`/api/elements${q ? `?q=${encodeURIComponent(q)}` : ""}`);
    renderList(res.items);
  });

  if (state.selectedElementId) {
    loadDetails(state.selectedElementId);
  }
}

async function loadDetails(id) {
  state.selectedElementId = id;
  const pane = document.getElementById("detailPane");
  pane.innerHTML = "<p>Loading details &amp; blast radius...</p>";

  const [details, impact] = await Promise.all([
    api(`/api/elements/${encodeURIComponent(id)}`),
    api(`/api/impact/${encodeURIComponent(id)}?depth=2`),
  ]);

  const el = details.element;
  pane.innerHTML = `
    <div class="tag-row">
      <span class="tag tag-accent">${el.display_type}</span>
      ${archiTag(el.archimate_type)}
      <span class="tag">${fmtAttr(el.lifecycle)}</span>
      ${el.hosting_type ? `<span class="tag">${fmtAttr(el.hosting_type)}</span>` : ""}
      ${el.application_tier ? `<span class="tag tag-warn">${fmtAttr(el.application_tier)}</span>` : ""}
      ${el.data_classification ? `<span class="tag tag-danger">${fmtAttr(el.data_classification)}</span>` : ""}
      <span class="tag tag-success">Confidence ${(el.provenance.confidence * 100).toFixed(0)}%</span>
      <span class="tag ${el.quality_seal === "verified" ? "tag-success" : "tag-warn"}">Seal: ${fmtAttr(el.quality_seal)}</span>
      <span class="tag">Completeness ${el.completeness_score}%</span>
    </div>
    <h3>${el.name}</h3>
    <p>${el.description || "No description provided."}</p>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
      ${el.time_disposition ? `<span class="tag tag-accent">TIME: ${fmtAttr(el.time_disposition)}</span>` : ""}
      ${el.vendor ? `<span class="tag">Vendor: ${el.vendor}</span>` : ""}
      ${el.annual_cost_band ? `<span class="tag">Cost: ${fmtAttr(el.annual_cost_band)}</span>` : ""}
      ${el.contract_renewal_date ? `<span class="tag tag-warn">Renewal: ${el.contract_renewal_date}</span>` : ""}
      ${state.user?.permissions?.can_contribute ? '<button class="btn btn-success" id="btnVerifySeal" style="padding:4px 10px;font-size:0.78rem;">✅ Renew Quality Seal</button>' : ""}
    </div>
    ${
      el.external_ids?.servicenow_url
        ? `<p><a href="${el.external_ids.servicenow_url}" target="_blank" style="color:var(--accent);">Open operational CI in ServiceNow &rarr;</a></p>`
        : ""
    }

    <h4 style="margin:14px 0 6px;">Direct Connections</h4>
    <ul class="member-list">
      ${details.outgoing
        .map(
          (r) => `<li class="member-item" data-jump="${r.target_id}"><span>${r.plain_label} &rarr; <strong>${r.target_name}</strong></span>${archiTag(r.archimate_type)}</li>`
        )
        .join("")}
      ${details.incoming
        .map(
          (r) => `<li class="member-item" data-jump="${r.source_id}"><span><strong>${r.source_name}</strong> &rarr; ${r.plain_label}</span>${archiTag(r.archimate_type)}</li>`
        )
        .join("")}
      ${details.outgoing.length + details.incoming.length === 0 ? "<li><p>No direct connections.</p></li>" : ""}
    </ul>

    <h4 style="margin:14px 0 6px;">Downstream Blast Radius (2 hops)</h4>
    <ul class="member-list">
      ${
        impact.downstream_impact.length === 0
          ? "<li><p>No downstream elements impacted.</p></li>"
          : impact.downstream_impact
              .map(
                (n) => `<li class="member-item" data-jump="${n.id}"><span>${n.name} <small style="color:var(--muted);">(${n.display_type})</small></span><span class="tag">Hop ${n.depth}</span></li>`
              )
              .join("")
      }
    </ul>
  `;

  pane.querySelectorAll("[data-jump]").forEach((li) =>
    li.addEventListener("click", () => loadDetails(li.dataset.jump))
  );
  pane.querySelector("#btnVerifySeal")?.addEventListener("click", async () => {
    await api(`/api/elements/${encodeURIComponent(id)}/verify`, { method: "POST" });
    await refreshAll();
    loadDetails(id);
  });
}

function renderPortfolio(container) {
  const p = state.portfolio;
  if (!p) return;

  const byQuad = {
    invest: p.fit_matrix.filter((a) => a.time_disposition === "invest"),
    migrate: p.fit_matrix.filter((a) => a.time_disposition === "migrate"),
    tolerate: p.fit_matrix.filter((a) => a.time_disposition === "tolerate"),
    eliminate: p.fit_matrix.filter((a) => a.time_disposition === "eliminate"),
  };

  const quadList = (arr) =>
    arr.length === 0
      ? "<p style='color:var(--muted);font-size:0.82rem;'>No applications in this quadrant.</p>"
      : `<ul class="member-list">${arr
          .map(
            (a) => `<li class="member-item" data-open-id="${a.id}">
              <span><strong>${a.name}</strong> <small style="color:var(--muted);">${a.vendor || ""}</small></span>
              <span>
                <span class="tag">Biz ${a.functional_fit}/4</span>
                <span class="tag">Tech ${a.technical_fit}/4</span>
                <span class="tag">${a.completeness_score}%</span>
              </span>
            </li>`
          )
          .join("")}</ul>`;

  container.innerHTML = `
    <div class="section-header">
      <h2>Application Portfolio Rationalization (TIME &amp; Hygiene)</h2>
      <div style="display:flex;gap:8px;">
        <a class="btn btn-primary" href="${API_BASE}/api/export/csv?type=ApplicationComponent" download="ea-applications.csv">⬇️ Export Apps CSV</a>
        <a class="btn" href="${API_BASE}/api/export/csv" download="ea-full-portfolio.csv">⬇️ Export Full Repo CSV</a>
      </div>
    </div>

    <div class="kpi-row">
      <div class="kpi-card"><div class="kpi-label">Applications</div><div class="kpi-val">${p.application_count}</div></div>
      <div class="kpi-card"><div class="kpi-label">Avg Completeness</div><div class="kpi-val">${p.hygiene.average_completeness}%</div><div class="progress-bar"><div class="progress-fill" style="width:${p.hygiene.average_completeness}%"></div></div></div>
      <div class="kpi-card"><div class="kpi-label">Quality Seals Verified</div><div class="kpi-val" style="color:var(--success);">${p.hygiene.quality_seals.verified}</div></div>
      <div class="kpi-card"><div class="kpi-label">Migrate / Eliminate</div><div class="kpi-val" style="color:var(--warn);">${p.time_counts.migrate + p.time_counts.eliminate}</div></div>
    </div>

    <div class="time-grid">
      <div class="time-quad quad-invest">
        <h4>🚀 Invest (${byQuad.invest.length})</h4>
        <small>High Business Fit &amp; High Technical Fit — strategic target apps</small>
        ${quadList(byQuad.invest)}
      </div>
      <div class="time-quad quad-migrate">
        <h4>🔄 Migrate / Modernize (${byQuad.migrate.length})</h4>
        <small>High Business Fit &amp; Low Technical Fit — modernize onto target platform</small>
        ${quadList(byQuad.migrate)}
      </div>
      <div class="time-quad quad-tolerate">
        <h4>⚖️ Tolerate (${byQuad.tolerate.length})</h4>
        <small>Maintain as-is with minimal investment</small>
        ${quadList(byQuad.tolerate)}
      </div>
      <div class="time-quad quad-eliminate">
        <h4>🗑️ Eliminate (${byQuad.eliminate.length})</h4>
        <small>Low Fit / Redundant / EOL — schedule retirement</small>
        ${quadList(byQuad.eliminate)}
      </div>
    </div>

    <div class="card">
      <h3>⬆️ Bulk CSV Import</h3>
      <p>Paste CSV rows (<code>name,parent_platform,hosting_type,application_tier,data_classification,time_disposition,vendor</code>) to onboard applications in bulk.</p>
      <textarea id="csvImportBox" class="input" rows="4" style="width:100%;font-family:monospace;margin-bottom:8px;" placeholder="name,parent_platform,hosting_type,application_tier,data_classification,time_disposition,vendor&#10;Claims Mobile App,plat-app-front-office,paas,tier_1_critical,confidential,invest,In-House"></textarea>
      <button class="btn btn-primary" id="btnCsvImport">Import CSV Rows</button>
      <span id="csvImportMsg" style="margin-left:10px;font-size:0.84rem;color:var(--muted);"></span>
    </div>
  `;

  container.querySelectorAll("[data-open-id]").forEach((el) =>
    el.addEventListener("click", () => openElement(el.dataset.openId))
  );

  container.querySelector("#btnCsvImport")?.addEventListener("click", async () => {
    const csv = document.getElementById("csvImportBox").value.trim();
    const msg = document.getElementById("csvImportMsg");
    if (!csv) return;
    try {
      const res = await api("/api/import/csv", { method: "POST", body: JSON.stringify({ csv }) });
      msg.textContent = `Imported (${res.proposal.status}) — ${res.proposal.elements.length} element(s).`;
      await refreshAll();
    } catch (err) {
      msg.textContent = `Error: ${err.message}`;
    }
  });
}

function renderCapabilities(container) {
  container.innerHTML = `
    <div class="section-header">
      <h2>Business Capability Heatmap</h2>
      <span class="tag tag-accent">${state.capabilities.length} Capabilities</span>
    </div>
    <div class="grid">
      ${state.capabilities
        .map((c) => {
          const cls =
            c.eol_risk_count > 0
              ? "cap-risk"
              : c.redundant_warning
              ? "cap-redundant"
              : "cap-healthy";
          return `
          <div class="cap-tile ${cls}">
            <div class="tag-row">
              <span class="tag tag-accent">${c.app_count} Supporting App(s)</span>
              ${c.has_tier1 ? '<span class="tag tag-warn">Tier 1 Critical</span>' : ""}
              ${c.redundant_warning ? '<span class="tag tag-warn">Potential Redundancy</span>' : ""}
              ${c.eol_risk_count > 0 ? `<span class="tag tag-danger">${c.eol_risk_count} EOL Risk</span>` : ""}
            </div>
            <h3>${c.capability.name}</h3>
            <p>${c.capability.description || ""}</p>
            <ul class="member-list">
              ${
                c.supporting_apps.length === 0
                  ? "<li style='font-size:0.8rem;color:var(--muted);'>No directly linked applications mapped yet.</li>"
                  : c.supporting_apps
                      .map(
                        (a) => `<li class="member-item" data-open-id="${a.id}">
                          <span>${a.name}</span>
                          <span>${a.time_disposition ? `<span class="tag">${fmtAttr(a.time_disposition)}</span>` : ""}</span>
                        </li>`
                      )
                      .join("")
              }
            </ul>
          </div>`;
        })
        .join("")}
    </div>
  `;
  container.querySelectorAll("[data-open-id]").forEach((el) =>
    el.addEventListener("click", () => openElement(el.dataset.openId))
  );
}

let lastGeneratedReport = null;

function renderReports(container) {
  container.innerHTML = `
    <div class="section-header">
      <h2>📈 AI Reports &amp; Executive Dashboards</h2>
    </div>

    <div class="card" style="margin-bottom:20px;">
      <h3>Ask AI to Generate a Tailored Report or Dashboard</h3>
      <p>Grounded in live repository data (Platforms, TIME, EOL risks, Capabilities, Integrations, and Renewals).</p>
      <div class="guide-chips" style="padding:0 0 12px;border:none;">
        <button class="chip" data-rep="CIO Executive Summary: platform health, TIME modernization priorities, and EOL risks">CIO Modernization Brief</button>
        <button class="chip" data-rep="Insurance Risk & Compliance Report: Restricted/Confidential data flows and Tier 1 dependencies">Compliance &amp; Data Risk</button>
        <button class="chip" data-rep="Legacy Retirement & EOL Action Plan for Mainframe and CICS">Legacy EOL Action Plan</button>
        <button class="chip" data-rep="Vendor & Contract Renewal Summary highlighting high-cost platforms">Vendor &amp; Cost Summary</button>
      </div>
      <form id="reportForm" style="display:flex;gap:10px;">
        <input class="input" id="reportPrompt" style="flex:1;" placeholder="Describe the report or executive dashboard you want..." required />
        <button type="submit" class="btn btn-primary" id="btnGenReport">✨ Generate Report</button>
      </form>
    </div>

    <div id="reportOutput">
      ${lastGeneratedReport ? renderReportBody(lastGeneratedReport) : "<div class='card'><p>Choose a preset above or type a plain-language request to generate a live executive dashboard.</p></div>"}
    </div>
  `;

  const runReport = async (prompt) => {
    const out = document.getElementById("reportOutput");
    out.innerHTML = "<div class='card'><p>✨ Generating live AI executive dashboard...</p></div>";
    try {
      const rep = await api("/api/reports/generate", {
        method: "POST",
        body: JSON.stringify({ prompt }),
      });
      lastGeneratedReport = rep;
      out.innerHTML = renderReportBody(rep);
      wireReportActions(out, rep);
    } catch (err) {
      out.innerHTML = `<div class='card'><p style='color:var(--danger);'>Failed to generate report: ${err.message}</p></div>`;
    }
  };

  container.querySelectorAll("[data-rep]").forEach((btn) =>
    btn.addEventListener("click", () => {
      document.getElementById("reportPrompt").value = btn.dataset.rep;
      runReport(btn.dataset.rep);
    })
  );

  document.getElementById("reportForm").addEventListener("submit", (ev) => {
    ev.preventDefault();
    runReport(document.getElementById("reportPrompt").value.trim());
  });

  if (lastGeneratedReport) {
    wireReportActions(document.getElementById("reportOutput"), lastGeneratedReport);
  }
}

function renderReportBody(rep) {
  return `
    <div class="card">
      <div class="section-header" style="margin-bottom:12px;">
        <div>
          <h2 style="margin:0;">${rep.title}</h2>
          <small style="color:var(--muted);">Generated ${rep.generated_at.slice(0, 16).replace("T", " ")} UTC &bull; Model: ${rep.model}</small>
        </div>
        <div style="display:flex;gap:8px;">
          <button class="btn" id="btnDownloadMd">⬇️ Download Markdown</button>
          <button class="btn btn-primary" id="btnPrintPdf">🖨️ Print / Save PDF</button>
        </div>
      </div>

      <p style="font-size:0.95rem;color:var(--text);margin-bottom:18px;">${rep.executive_summary}</p>

      <div class="kpi-row">
        ${rep.kpis
          .map(
            (k) => `<div class="kpi-card">
              <div class="kpi-label">${k.label}</div>
              <div class="kpi-val" style="color:var(--${k.tone || "accent"});">${k.value}</div>
            </div>`
          )
          .join("")}
      </div>

      <div class="grid" style="margin-bottom:18px;">
        ${rep.charts
          .map(
            (ch) => `<div class="card" style="background:var(--bg);">
              <h4 style="margin:0 0 12px;">${ch.title}</h4>
              ${ch.bars
                .map(
                  (b) => `<div style="margin-bottom:8px;">
                    <div style="display:flex;justify-content:space-between;font-size:0.82rem;">
                      <span>${b.label}</span><strong>${b.value}</strong>
                    </div>
                    <div class="progress-bar"><div class="progress-fill" style="width:${Math.round((b.value / Math.max(b.max, 1)) * 100)}%;background:var(--accent);"></div></div>
                  </div>`
                )
                .join("")}
            </div>`
          )
          .join("")}
      </div>

      <div class="grid">
        <div class="card" style="background:var(--bg);">
          <h4 style="margin:0 0 8px;">🔍 Key Findings</h4>
          <ul style="margin:0;padding-left:18px;font-size:0.86rem;">
            ${rep.findings.map((f) => `<li style="margin-bottom:6px;">${f}</li>`).join("")}
          </ul>
        </div>
        <div class="card" style="background:var(--bg);">
          <h4 style="margin:0 0 8px;">✅ Recommended Actions</h4>
          <ul style="margin:0;padding-left:18px;font-size:0.86rem;">
            ${rep.recommendations.map((r) => `<li style="margin-bottom:6px;">${r}</li>`).join("")}
          </ul>
        </div>
      </div>
    </div>
  `;
}

function wireReportActions(root, rep) {
  root.querySelector("#btnDownloadMd")?.addEventListener("click", () => {
    const blob = new Blob([rep.markdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "ea-executive-report.md";
    a.click();
    URL.revokeObjectURL(url);
  });
  root.querySelector("#btnPrintPdf")?.addEventListener("click", () => window.print());
}

function renderIntegrations(container) {
  container.innerHTML = `
    <div class="section-header">
      <h2>Integration &amp; Data Lineage Catalog</h2>
      <input class="input" id="intFilter" placeholder="Filter by app, data, or classification..." style="min-width:260px;" />
    </div>
    <div class="card" style="overflow-x:auto;">
      <table class="data-table">
        <thead>
          <tr>
            <th>Source</th>
            <th>Relationship</th>
            <th>Target</th>
            <th>Data Classification</th>
            <th>Details</th>
          </tr>
        </thead>
        <tbody id="intTbody"></tbody>
      </table>
    </div>
  `;

  const drawRows = (list) => {
    document.getElementById("intTbody").innerHTML = list
      .map(
        (r) => `
      <tr>
        <td><strong>${r.source_name}</strong><br/><small style="color:var(--muted);">${r.source_platform || r.source_type}</small></td>
        <td><span class="tag tag-accent">${r.relationship}</span> ${archiTag(r.archimate_type)}</td>
        <td><strong>${r.target_name}</strong><br/><small style="color:var(--muted);">${r.target_platform || r.target_type}</small></td>
        <td>${r.data_classification ? `<span class="tag tag-danger">${fmtAttr(r.data_classification)}</span>` : "-"}</td>
        <td>${r.label || "-"}</td>
      </tr>`
      )
      .join("");
  };

  drawRows(state.integrations);
  document.getElementById("intFilter").addEventListener("input", (ev) => {
    const q = ev.target.value.trim().toLowerCase();
    drawRows(
      state.integrations.filter(
        (r) =>
          r.source_name.toLowerCase().includes(q) ||
          r.target_name.toLowerCase().includes(q) ||
          (r.data_classification || "").toLowerCase().includes(q) ||
          (r.label || "").toLowerCase().includes(q)
      )
    );
  });
}

function renderRoadmap(container) {
  const items = state.portfolio?.roadmap || [];
  container.innerHTML = `
    <div class="section-header">
      <h2>Lifecycle, EOL &amp; Contract Renewal Roadmap</h2>
      <span class="tag tag-warn">${items.length} Tracked Milestone(s)</span>
    </div>
    <div class="card" style="overflow-x:auto;">
      <table class="data-table">
        <thead>
          <tr>
            <th>System / Runtime</th>
            <th>Platform</th>
            <th>Vendor &amp; Cost Band</th>
            <th>Lifecycle / TIME</th>
            <th>EOL Date</th>
            <th>Contract Renewal</th>
          </tr>
        </thead>
        <tbody>
          ${items
            .map(
              (r) => `
            <tr style="cursor:pointer;" data-open-id="${r.id}">
              <td><strong>${r.name}</strong><br/><small style="color:var(--muted);">${r.display_type}</small></td>
              <td>${r.parent_platform || "-"}</td>
              <td>${r.vendor || "-"} ${r.annual_cost_band ? `<br/><span class="tag">${fmtAttr(r.annual_cost_band)}</span>` : ""}</td>
              <td>
                <span class="tag ${r.lifecycle === "deprecated" ? "tag-danger" : "tag-accent"}">${fmtAttr(r.lifecycle)}</span>
                ${r.time_disposition ? `<span class="tag">${fmtAttr(r.time_disposition)}</span>` : ""}
              </td>
              <td>${r.eol_date ? `<span class="tag tag-danger">${r.eol_date}</span>` : "-"}</td>
              <td>${r.contract_renewal_date ? `<span class="tag tag-warn">${r.contract_renewal_date}</span>` : "-"}</td>
            </tr>`
            )
            .join("")}
        </tbody>
      </table>
    </div>
  `;
  container.querySelectorAll("[data-open-id]").forEach((el) =>
    el.addEventListener("click", () => openElement(el.dataset.openId))
  );
}


function renderRisks(container) {
  container.innerHTML = `
    <div class="section-header">
      <h2>End-of-Life &amp; Obsolescence Risks</h2>
      <span class="tag tag-danger">${state.risks.length} Active Risk(s)</span>
    </div>
    <div class="grid">
      ${
        state.risks.length === 0
          ? "<div class='card'><p>No deprecated or EOL elements found.</p></div>"
          : state.risks
              .map(
                (r) => `
        <div class="card">
          <div class="tag-row">
            <span class="tag tag-danger">${fmtAttr(r.lifecycle)}</span>
            ${r.eol_date ? `<span class="tag tag-warn">EOL: ${r.eol_date}</span>` : ""}
          </div>
          <h3>${r.element.name}</h3>
          <p>${r.element.description || ""}</p>
          <strong>Affected Applications / Platforms:</strong>
          <ul class="member-list">
            ${r.downstream_impact
              .map(
                (d) => `<li class="member-item" data-open-id="${d.id}"><span>${d.name}</span><span class="tag">${d.display_type}</span></li>`
              )
              .join("")}
          </ul>
        </div>`
              )
              .join("")
      }
    </div>
  `;
  container.querySelectorAll("[data-open-id]").forEach((el) =>
    el.addEventListener("click", () => openElement(el.dataset.openId))
  );
}


function renderProposals(container) {
  const appPlatforms = state.platforms.filter((p) => p.archimate_type === "ApplicationPlatform");

  container.innerHTML = `
    <div class="section-header">
      <h2>AI Review Inbox &amp; Plain-Language Propose</h2>
    </div>

    <div class="card" style="margin-bottom:20px;">
      <h3>Propose a New Application / System</h3>
      <p>High-confidence proposals (&ge; 85%) auto-merge; lower-confidence proposals enter the human review queue.</p>
      <form id="proposeForm">
        <div class="form-grid">
          <input class="input" name="name" placeholder="Application Name (e.g. Billing Engine)" required />
          <select name="parent_platform">
            ${appPlatforms.map((p) => `<option value="${p.id}">${p.name}</option>`).join("")}
          </select>
          <select name="hosting_type">
            <option value="saas">SaaS</option>
            <option value="paas" selected>PaaS</option>
            <option value="iaas">IaaS</option>
            <option value="on_prem">On-Prem</option>
          </select>
          <select name="application_tier">
            <option value="tier_1_critical">Tier 1 Critical</option>
            <option value="tier_2_important" selected>Tier 2 Important</option>
            <option value="tier_3_standard">Tier 3 Standard</option>
          </select>
          <select name="data_classification">
            <option value="internal" selected>Internal</option>
            <option value="confidential">Confidential</option>
            <option value="restricted">Restricted</option>
          </select>
          <input class="input" name="confidence" type="number" step="0.05" min="0.1" max="1.0" value="0.72" title="Confidence score (0.1 - 1.0)" />
        </div>
        <button type="submit" class="btn btn-primary">Submit Proposal</button>
      </form>
    </div>

    <div class="grid">
      ${
        state.proposals.length === 0
          ? "<div class='card'><p>No proposals submitted yet.</p></div>"
          : state.proposals
              .map(
                (p) => `
        <div class="card">
          <div class="tag-row">
            <span class="tag ${p.status === "pending_review" ? "tag-warn" : p.status === "rejected" ? "tag-danger" : "tag-success"}">${fmtAttr(p.status)}</span>
            <span class="tag">Confidence ${(p.min_confidence * 100).toFixed(0)}%</span>
          </div>
          <h3>${p.title}</h3>
          <p>By ${p.submitted_by} &bull; Branch <code>${p.branch}</code></p>
          ${
            p.status === "pending_review" && state.user?.permissions?.can_approve
              ? `<div style="display:flex;gap:8px;margin-top:10px;">
                  <button class="btn btn-success" data-approve="${p.id}">Approve &amp; Merge</button>
                  <button class="btn btn-danger" data-reject="${p.id}">Reject</button>
                 </div>`
              : ""
          }
        </div>`
              )
              .join("")
      }
    </div>
  `;

  document.getElementById("proposeForm").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const fd = new FormData(ev.target);
    const name = String(fd.get("name"));
    const id = "app-" + name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
    await api("/api/proposals", {
      method: "POST",
      body: JSON.stringify({
        title: `Add ${name}`,
        rationale: "Submitted via Plain-Language UI",
        elements: [
          {
            id,
            name,
            archimate_type: "ApplicationComponent",
            granularity: "system",
            parent_platform: String(fd.get("parent_platform")),
            hosting_type: String(fd.get("hosting_type")),
            application_tier: String(fd.get("application_tier")),
            data_classification: String(fd.get("data_classification")),
            lifecycle: "planned",
            provenance: {
              source_system: "manual",
              last_updated_by: state.user?.upn || "ui-user",
              confidence: Number(fd.get("confidence")),
            },
          },
        ],
      }),
    });
    await refreshAll();
  });

  container.querySelectorAll("[data-approve]").forEach((btn) =>
    btn.addEventListener("click", async () => {
      await api(`/api/proposals/${btn.dataset.approve}/approve`, { method: "POST" });
      await refreshAll();
    })
  );
  container.querySelectorAll("[data-reject]").forEach((btn) =>
    btn.addEventListener("click", async () => {
      await api(`/api/proposals/${btn.dataset.reject}/reject`, { method: "POST" });
      await refreshAll();
    })
  );
}

function renderScenarios(container) {
  container.innerHTML = `
    <div class="section-header">
      <h2>Target-State Scenario Clones</h2>
    </div>
    <div class="card" style="margin-bottom:20px;">
      <h3>Create a Point-in-Time Target-State Clone</h3>
      <p>Clone the full repository or select specific Platforms (automatically includes 1-hop dependencies).</p>
      <form id="scenarioForm">
        <div class="form-grid">
          <input class="input" name="name" placeholder="Scenario Name (e.g. Payments Cloud 2027)" required />
          <select name="scope">
            <option value="">Full Repository Clone</option>
            ${state.platforms.map((p) => `<option value="${p.id}">Scoped: ${p.name}</option>`).join("")}
          </select>
        </div>
        <button type="submit" class="btn btn-primary">Create Scenario Clone</button>
      </form>
    </div>

    <div class="grid">
      ${
        state.scenarios.length === 0
          ? "<div class='card'><p>No target-state clones created yet.</p></div>"
          : state.scenarios
              .map(
                (s) => `
        <div class="card">
          <div class="tag-row">
            <span class="tag tag-accent">${s.branch}</span>
            <span class="tag">${s.element_count} elements</span>
            <span class="tag">${s.relationship_count} links</span>
          </div>
          <h3>${s.name}</h3>
          <p>Created by ${s.created_by} &bull; Snapshot ${s.base_snapshot.slice(0, 10)}</p>
        </div>`
              )
              .join("")
      }
    </div>
  `;

  document.getElementById("scenarioForm").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const fd = new FormData(ev.target);
    const scope = String(fd.get("scope"));
    await api("/api/scenarios", {
      method: "POST",
      body: JSON.stringify({
        name: String(fd.get("name")),
        scope_platform_ids: scope ? [scope] : [],
      }),
    });
    await refreshAll();
  });
}

// --- LLM-Backed Plain-Language EA Guide (OpenAI-compatible API) ---
const guideHistory = [];

async function handleGuidePrompt(text) {
  const box = document.getElementById("guideMessages");
  const userDiv = document.createElement("div");
  userDiv.className = "msg msg-user";
  userDiv.textContent = text;
  box.appendChild(userDiv);

  const thinkingDiv = document.createElement("div");
  thinkingDiv.className = "msg msg-bot";
  thinkingDiv.textContent = "Thinking & querying live architecture...";
  box.appendChild(thinkingDiv);
  box.scrollTop = box.scrollHeight;

  guideHistory.push({ role: "user", content: text });

  try {
    const res = await api("/api/assistant", {
      method: "POST",
      body: JSON.stringify({ messages: guideHistory }),
    });

    guideHistory.push({ role: "assistant", content: res.reply });
    const toolsBadge =
      res.tools_used && res.tools_used.length > 0
        ? `\n\n[Live tools: ${[...new Set(res.tools_used)].join(", ")} • ${res.model}]`
        : `\n\n[${res.model}]`;

    thinkingDiv.textContent = res.reply + toolsBadge;

    if (res.mutated) {
      await refreshAll();
    }
  } catch (err) {
    thinkingDiv.textContent = `Could not reach LLM assistant (${err.message}).`;
  }

  box.scrollTop = box.scrollHeight;
}

// --- Event Wiring ---
document.querySelectorAll(".nav-item").forEach((btn) => {
  btn.addEventListener("click", () => {
    state.view = btn.dataset.view;
    document.querySelectorAll(".nav-item").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    render();
  });
});

document.getElementById("archimateToggle").addEventListener("change", (ev) => {
  state.archimateMode = ev.target.checked;
  render();
});

document.getElementById("toggleGuideBtn").addEventListener("click", () => {
  document.getElementById("guideDrawer").classList.toggle("hidden");
});
document.getElementById("closeGuideBtn").addEventListener("click", () => {
  document.getElementById("guideDrawer").classList.add("hidden");
});

document.querySelectorAll(".chip").forEach((chip) => {
  chip.addEventListener("click", () => handleGuidePrompt(chip.dataset.prompt));
});

document.getElementById("guideForm").addEventListener("submit", (ev) => {
  ev.preventDefault();
  const input = document.getElementById("guideInput");
  const val = input.value.trim();
  if (!val) return;
  input.value = "";
  handleGuidePrompt(val);
});

refreshAll().catch((err) => {
  document.getElementById("mainContent").innerHTML = `<div class="card"><h3>Unable to reach EA API</h3><p>${err.message}</p></div>`;
});
