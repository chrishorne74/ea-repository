import { DatabaseSync } from "node:sqlite";
import {
  ArchiMateElementType,
  ArchiMateRelationshipType,
  ELEMENT_DISPLAY_MAP,
  Element,
  RELATIONSHIP_DISPLAY_MAP,
  Relationship,
} from "../metamodel/schema.js";
import { loadModelFromDir } from "./loader.js";

export interface EnrichedElement extends Element {
  display_type: string;
  domain: string;
  colour_hint: string;
  completeness_score: number;
  quality_seal: "verified" | "stale" | "review_needed";
}

export interface EnrichedRelationship extends Relationship {
  plain_label: string;
  source_name: string;
  source_display_type: string;
  target_name: string;
  target_display_type: string;
}

export interface PlatformRollup {
  source_platform_id: string;
  source_platform_name: string;
  source_platform_type: string;
  target_platform_id: string;
  target_platform_name: string;
  target_platform_type: string;
  archimate_type: ArchiMateRelationshipType;
  plain_label: string;
  link_count: number;
  underlying_links: Array<{ source_id: string; target_id: string; label?: string }>;
}

export interface ImpactNode {
  id: string;
  name: string;
  display_type: string;
  archimate_type: ArchiMateElementType;
  parent_platform?: string;
  depth: number;
  via_relationship: string;
}

export class RepositoryCache {
  private db: DatabaseSync;
  private elementMap = new Map<string, Element>();
  private relationships: Relationship[] = [];
  public lastLoadedAt: string = "";

  constructor(dbPath = ":memory:") {
    this.db = new DatabaseSync(dbPath);
    this.initSchema();
  }

  private initSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS elements (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT,
        archimate_type TEXT NOT NULL,
        display_type TEXT NOT NULL,
        parent_platform TEXT,
        parent_id TEXT,
        owner TEXT,
        lifecycle TEXT NOT NULL,
        hosting_type TEXT,
        application_tier TEXT,
        data_classification TEXT,
        eol_date TEXT,
        source_system TEXT NOT NULL,
        confidence REAL NOT NULL,
        json_data TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS relationships (
        id TEXT PRIMARY KEY,
        source_id TEXT NOT NULL,
        target_id TEXT NOT NULL,
        archimate_type TEXT NOT NULL,
        plain_label TEXT NOT NULL,
        label TEXT,
        json_data TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_elements_type ON elements(archimate_type);
      CREATE INDEX IF NOT EXISTS idx_elements_platform ON elements(parent_platform);
      CREATE INDEX IF NOT EXISTS idx_rel_source ON relationships(source_id);
      CREATE INDEX IF NOT EXISTS idx_rel_target ON relationships(target_id);

      CREATE VIRTUAL TABLE IF NOT EXISTS elements_fts USING fts5(
        id UNINDEXED,
        name,
        description,
        display_type,
        archimate_type
      );
    `);
  }

  public reloadFromDir(modelDir: string): { elements: number; relationships: number } {
    const loaded = loadModelFromDir(modelDir);
    this.loadData(loaded.elements, loaded.relationships);
    return {
      elements: loaded.elements.length,
      relationships: loaded.relationships.length,
    };
  }

  public loadData(elements: Element[], relationships: Relationship[]): void {
    this.elementMap.clear();
    this.relationships = [...relationships];

    this.db.exec("DELETE FROM elements; DELETE FROM relationships; DELETE FROM elements_fts;");

    const insertEl = this.db.prepare(`
      INSERT INTO elements (
        id, name, description, archimate_type, display_type,
        parent_platform, parent_id, owner, lifecycle,
        hosting_type, application_tier, data_classification,
        eol_date, source_system, confidence, json_data
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const insertFts = this.db.prepare(`
      INSERT INTO elements_fts (id, name, description, display_type, archimate_type)
      VALUES (?, ?, ?, ?, ?)
    `);

    for (const el of elements) {
      this.elementMap.set(el.id, el);
      const meta = ELEMENT_DISPLAY_MAP[el.archimate_type];
      insertEl.run(
        el.id,
        el.name,
        el.description ?? "",
        el.archimate_type,
        meta.plainLabel,
        el.parent_platform ?? null,
        el.parent_id ?? null,
        el.owner ?? null,
        el.lifecycle,
        el.hosting_type ?? null,
        el.application_tier ?? null,
        el.data_classification ?? null,
        el.eol_date ?? null,
        el.provenance.source_system,
        el.provenance.confidence,
        JSON.stringify(el)
      );
      insertFts.run(el.id, el.name, el.description ?? "", meta.plainLabel, el.archimate_type);
    }

    const insertRel = this.db.prepare(`
      INSERT INTO relationships (id, source_id, target_id, archimate_type, plain_label, label, json_data)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    for (const rel of relationships) {
      const disp = RELATIONSHIP_DISPLAY_MAP[rel.archimate_type];
      insertRel.run(
        rel.id,
        rel.source_id,
        rel.target_id,
        rel.archimate_type,
        disp.plainLabel,
        rel.label ?? "",
        JSON.stringify(rel)
      );
    }

    this.lastLoadedAt = new Date().toISOString();
  }

  private enrichElement(el: Element): EnrichedElement {
    const meta = ELEMENT_DISPLAY_MAP[el.archimate_type];

    // Compute LeanIX-style Fact Sheet Completeness Score (0-100%)
    const checks: boolean[] = [
      Boolean(el.name),
      Boolean(el.description && el.description.length > 10),
      Boolean(el.lifecycle),
    ];
    if (el.archimate_type === "ApplicationComponent") {
      checks.push(
        Boolean(el.parent_platform),
        Boolean(el.hosting_type),
        Boolean(el.application_tier),
        Boolean(el.data_classification),
        Boolean(el.time_disposition),
        Boolean(el.functional_fit && el.technical_fit),
        Boolean(el.vendor)
      );
    } else if (
      el.archimate_type === "ApplicationPlatform" ||
      el.archimate_type === "TechnologyPlatform"
    ) {
      checks.push(
        Boolean(el.hosting_type),
        Boolean(el.application_tier),
        Boolean(el.data_classification)
      );
    } else if (el.archimate_type === "Node" || el.archimate_type === "SystemSoftware") {
      checks.push(Boolean(el.parent_platform), Boolean(el.hosting_type));
    }

    const completeness_score = Math.round(
      (checks.filter(Boolean).length / Math.max(checks.length, 1)) * 100
    );

    // Quality Seal: verified if confidence >= 0.85 and verified within last 180 days
    let quality_seal: "verified" | "stale" | "review_needed" = "review_needed";
    if (el.provenance.confidence >= 0.85) {
      if (el.provenance.last_verified_at) {
        const ageDays =
          (Date.now() - Date.parse(el.provenance.last_verified_at)) / (1000 * 60 * 60 * 24);
        quality_seal = ageDays <= 180 ? "verified" : "stale";
      } else {
        quality_seal = "stale";
      }
    }

    return {
      ...el,
      display_type: meta.plainLabel,
      domain: meta.domain,
      colour_hint: meta.colourHint,
      completeness_score,
      quality_seal,
    };
  }

  private enrichRelationship(rel: Relationship): EnrichedRelationship {
    const src = this.elementMap.get(rel.source_id);
    const tgt = this.elementMap.get(rel.target_id);
    return {
      ...rel,
      plain_label: RELATIONSHIP_DISPLAY_MAP[rel.archimate_type].plainLabel,
      source_name: src?.name ?? rel.source_id,
      source_display_type: src
        ? ELEMENT_DISPLAY_MAP[src.archimate_type].plainLabel
        : "Unknown",
      target_name: tgt?.name ?? rel.target_id,
      target_display_type: tgt
        ? ELEMENT_DISPLAY_MAP[tgt.archimate_type].plainLabel
        : "Unknown",
    };
  }

  public getAllElements(): Element[] {
    return Array.from(this.elementMap.values());
  }

  public getAllRelationships(): Relationship[] {
    return [...this.relationships];
  }

  public getGraph() {
    const elements = Array.from(this.elementMap.values()).map((e) => this.enrichElement(e));
    const relationships = this.relationships.map((r) => this.enrichRelationship(r));
    const platforms = this.getPlatforms();
    const rollups = this.getPlatformRollups();
    return { elements, relationships, platforms, rollups };
  }

  public getStats() {
    return {
      elements: this.elementMap.size,
      relationships: this.relationships.length,
      lastLoadedAt: this.lastLoadedAt,
    };
  }

  public searchElements(query?: string, typeFilter?: string): EnrichedElement[] {
    let rows: Array<{ json_data: string }>;
    if (query && query.trim().length > 0) {
      const sanitized = query
        .trim()
        .replace(/['"*]/g, "")
        .split(/\s+/)
        .filter(Boolean)
        .map((t) => `${t}*`)
        .join(" ");

      const stmt = typeFilter
        ? this.db.prepare(`
            SELECT e.json_data FROM elements e
            JOIN elements_fts f ON e.id = f.id
            WHERE elements_fts MATCH ? AND e.archimate_type = ?
            ORDER BY e.name
          `)
        : this.db.prepare(`
            SELECT e.json_data FROM elements e
            JOIN elements_fts f ON e.id = f.id
            WHERE elements_fts MATCH ?
            ORDER BY e.name
          `);

      rows = (typeFilter ? stmt.all(sanitized, typeFilter) : stmt.all(sanitized)) as Array<{
        json_data: string;
      }>;
    } else if (typeFilter) {
      rows = this.db
        .prepare("SELECT json_data FROM elements WHERE archimate_type = ? ORDER BY name")
        .all(typeFilter) as Array<{ json_data: string }>;
    } else {
      rows = this.db
        .prepare("SELECT json_data FROM elements ORDER BY name")
        .all() as Array<{ json_data: string }>;
    }

    return rows.map((r) => this.enrichElement(JSON.parse(r.json_data) as Element));
  }

  public getElementDetails(id: string) {
    const el = this.elementMap.get(id);
    if (!el) return null;

    const outgoing = this.relationships
      .filter((r) => r.source_id === id)
      .map((r) => this.enrichRelationship(r));
    const incoming = this.relationships
      .filter((r) => r.target_id === id)
      .map((r) => this.enrichRelationship(r));
    const members = Array.from(this.elementMap.values())
      .filter((e) => e.parent_platform === id || e.parent_id === id)
      .map((e) => this.enrichElement(e));

    return {
      element: this.enrichElement(el),
      members,
      outgoing,
      incoming,
    };
  }

  public getPlatforms() {
    const platforms = Array.from(this.elementMap.values()).filter(
      (e) =>
        e.archimate_type === "ApplicationPlatform" ||
        e.archimate_type === "TechnologyPlatform"
    );

    return platforms.map((p) => {
      const members = Array.from(this.elementMap.values())
        .filter((e) => e.parent_platform === p.id)
        .map((e) => ({
          id: e.id,
          name: e.name,
          display_type: ELEMENT_DISPLAY_MAP[e.archimate_type].plainLabel,
          lifecycle: e.lifecycle,
          hosting_type: e.hosting_type ?? null,
          application_tier: e.application_tier ?? null,
          data_classification: e.data_classification ?? null,
          eol_date: e.eol_date ?? null,
        }));
      return {
        ...this.enrichElement(p),
        member_count: members.length,
        members,
      };
    });
  }

  /**
   * Automatically rolls up component-level Flow & Serving links (including
   * standard ArchiMate 2-hop Service-mediated links: A --[Realization]--> Service --[Serving]--> B)
   * into Platform-to-Platform dependencies (L1 abstraction view).
   */
  public getPlatformRollups(): PlatformRollup[] {
    const rollupMap = new Map<string, PlatformRollup>();

    const resolvePlatformId = (el: Element): string | undefined => {
      if (
        el.archimate_type === "ApplicationPlatform" ||
        el.archimate_type === "TechnologyPlatform"
      ) {
        return el.id;
      }
      return el.parent_platform;
    };

    const addRollup = (
      src: Element,
      tgt: Element,
      archimateType: ArchiMateRelationshipType,
      label?: string
    ) => {
      const srcPlatId = resolvePlatformId(src);
      const tgtPlatId = resolvePlatformId(tgt);
      if (!srcPlatId || !tgtPlatId || srcPlatId === tgtPlatId) return;

      const srcPlat = this.elementMap.get(srcPlatId);
      const tgtPlat = this.elementMap.get(tgtPlatId);
      if (!srcPlat || !tgtPlat) return;

      const key = `${srcPlatId}|${archimateType}|${tgtPlatId}`;
      const existing = rollupMap.get(key);
      if (existing) {
        existing.link_count += 1;
        existing.underlying_links.push({ source_id: src.id, target_id: tgt.id, label });
      } else {
        rollupMap.set(key, {
          source_platform_id: srcPlat.id,
          source_platform_name: srcPlat.name,
          source_platform_type: ELEMENT_DISPLAY_MAP[srcPlat.archimate_type].plainLabel,
          target_platform_id: tgtPlat.id,
          target_platform_name: tgtPlat.name,
          target_platform_type: ELEMENT_DISPLAY_MAP[tgtPlat.archimate_type].plainLabel,
          archimate_type: archimateType,
          plain_label: RELATIONSHIP_DISPLAY_MAP[archimateType].plainLabel,
          link_count: 1,
          underlying_links: [{ source_id: src.id, target_id: tgt.id, label }],
        });
      }
    };

    // 1. Direct 1-hop Flow / Serving links
    for (const rel of this.relationships) {
      if (rel.archimate_type !== "Flow" && rel.archimate_type !== "Serving") continue;
      const src = this.elementMap.get(rel.source_id);
      const tgt = this.elementMap.get(rel.target_id);
      if (src && tgt) addRollup(src, tgt, rel.archimate_type, rel.label);
    }

    // 2. Standard ArchiMate 2-hop Service-mediated links (Provider --Realization--> Service --Serving--> Consumer)
    const serviceProviders = new Map<string, Element[]>();
    for (const rel of this.relationships) {
      if (rel.archimate_type !== "Realization") continue;
      const src = this.elementMap.get(rel.source_id);
      const tgt = this.elementMap.get(rel.target_id);
      if (src && tgt && tgt.archimate_type === "Service") {
        const list = serviceProviders.get(tgt.id) ?? [];
        list.push(src);
        serviceProviders.set(tgt.id, list);
      }
    }

    for (const rel of this.relationships) {
      if (rel.archimate_type !== "Serving") continue;
      const svc = this.elementMap.get(rel.source_id);
      const consumer = this.elementMap.get(rel.target_id);
      if (!svc || !consumer || svc.archimate_type !== "Service") continue;
      const providers = serviceProviders.get(svc.id) ?? [];
      for (const provider of providers) {
        addRollup(provider, consumer, "Serving", `via ${svc.name}`);
      }
    }

    return Array.from(rollupMap.values());
  }

  /**
   * Computes upstream dependencies and downstream blast radius up to `maxDepth`.
   */
  public analyzeImpact(rootId: string, maxDepth = 2) {
    const root = this.elementMap.get(rootId);
    if (!root) return null;

    const traverse = (direction: "downstream" | "upstream"): ImpactNode[] => {
      const visited = new Set<string>([rootId]);
      const queue: Array<{ id: string; depth: number }> = [{ id: rootId, depth: 0 }];
      const results: ImpactNode[] = [];

      while (queue.length > 0) {
        const current = queue.shift()!;
        if (current.depth >= maxDepth) continue;

        const matchingRels =
          direction === "downstream"
            ? this.relationships.filter((r) => r.source_id === current.id)
            : this.relationships.filter((r) => r.target_id === current.id);

        for (const rel of matchingRels) {
          const nextId = direction === "downstream" ? rel.target_id : rel.source_id;
          if (visited.has(nextId)) continue;
          const nextEl = this.elementMap.get(nextId);
          if (!nextEl) continue;

          visited.add(nextId);
          results.push({
            id: nextEl.id,
            name: nextEl.name,
            display_type: ELEMENT_DISPLAY_MAP[nextEl.archimate_type].plainLabel,
            archimate_type: nextEl.archimate_type,
            parent_platform: nextEl.parent_platform,
            depth: current.depth + 1,
            via_relationship: `${RELATIONSHIP_DISPLAY_MAP[rel.archimate_type].plainLabel} (${rel.archimate_type})`,
          });
          queue.push({ id: nextId, depth: current.depth + 1 });
        }
      }
      return results;
    };

    const downstream = traverse("downstream");
    const upstream = traverse("upstream");

    const affectedPlatforms = new Set<string>();
    for (const node of [...downstream, ...upstream]) {
      if (node.parent_platform) affectedPlatforms.add(node.parent_platform);
    }

    return {
      root: this.enrichElement(root),
      depth: maxDepth,
      downstream_impact: downstream,
      upstream_dependencies: upstream,
      affected_platform_ids: Array.from(affectedPlatforms),
    };
  }

  public findEolRisks(referenceDate = new Date().toISOString().slice(0, 10)) {
    const risks = Array.from(this.elementMap.values()).filter(
      (e) =>
        e.lifecycle === "deprecated" ||
        e.lifecycle === "retired" ||
        (e.eol_date !== undefined && e.eol_date <= referenceDate)
    );

    return risks.map((r) => {
      const impact = this.analyzeImpact(r.id, 2);
      return {
        element: this.enrichElement(r),
        eol_date: r.eol_date ?? null,
        lifecycle: r.lifecycle,
        downstream_impact: impact?.downstream_impact ?? [],
        affected_platform_ids: impact?.affected_platform_ids ?? [],
      };
    });
  }

  /**
   * Business Capability Heatmap: maps Capabilities to supporting Applications & Platforms
   * (direct or 2-hop via Service/Process) with redundancy, criticality, and TIME indicators.
   */
  public getCapabilityHeatmap() {
    const caps = Array.from(this.elementMap.values()).filter(
      (e) => e.archimate_type === "Capability"
    );

    return caps.map((cap) => {
      const impact = this.analyzeImpact(cap.id, 2);
      const relatedIds = new Set<string>([
        ...(impact?.upstream_dependencies.map((n) => n.id) ?? []),
        ...(impact?.downstream_impact.map((n) => n.id) ?? []),
      ]);

      const supportingApps = Array.from(relatedIds)
        .map((id) => this.elementMap.get(id))
        .filter((e): e is Element => Boolean(e && e.archimate_type === "ApplicationComponent"))
        .map((e) => this.enrichElement(e));

      const timeBreakdown: Record<string, number> = {
        tolerate: 0,
        invest: 0,
        migrate: 0,
        eliminate: 0,
      };
      let eolCount = 0;
      let hasTier1 = false;
      for (const app of supportingApps) {
        if (app.time_disposition) timeBreakdown[app.time_disposition] += 1;
        if (app.lifecycle === "deprecated" || app.eol_date) eolCount += 1;
        if (app.application_tier === "tier_1_critical") hasTier1 = true;
      }

      return {
        capability: this.enrichElement(cap),
        app_count: supportingApps.length,
        redundant_warning: supportingApps.length > 2,
        has_tier1: hasTier1,
        eol_risk_count: eolCount,
        time_breakdown: timeBreakdown,
        supporting_apps: supportingApps.map((a) => ({
          id: a.id,
          name: a.name,
          parent_platform: a.parent_platform,
          time_disposition: a.time_disposition ?? null,
          application_tier: a.application_tier ?? null,
          completeness_score: a.completeness_score,
        })),
      };
    });
  }

  /**
   * Integration & Data Lineage Catalog: tabular view of Flow, Serving, and Access links
   * enriched with platforms and data classification.
   */
  public getIntegrationCatalog() {
    const items = [];
    for (const rel of this.relationships) {
      if (
        rel.archimate_type !== "Flow" &&
        rel.archimate_type !== "Serving" &&
        rel.archimate_type !== "Access"
      ) {
        continue;
      }
      const src = this.elementMap.get(rel.source_id);
      const tgt = this.elementMap.get(rel.target_id);
      if (!src || !tgt) continue;

      const srcPlat = src.parent_platform
        ? this.elementMap.get(src.parent_platform)?.name ?? src.parent_platform
        : null;
      const tgtPlat = tgt.parent_platform
        ? this.elementMap.get(tgt.parent_platform)?.name ?? tgt.parent_platform
        : null;

      items.push({
        id: rel.id,
        source_id: src.id,
        source_name: src.name,
        source_type: ELEMENT_DISPLAY_MAP[src.archimate_type].plainLabel,
        source_platform: srcPlat,
        relationship: RELATIONSHIP_DISPLAY_MAP[rel.archimate_type].plainLabel,
        archimate_type: rel.archimate_type,
        target_id: tgt.id,
        target_name: tgt.name,
        target_type: ELEMENT_DISPLAY_MAP[tgt.archimate_type].plainLabel,
        target_platform: tgtPlat,
        data_classification: tgt.data_classification ?? src.data_classification ?? null,
        label: rel.label ?? "",
        confidence: rel.provenance.confidence,
      });
    }
    return items;
  }

  /**
   * Portfolio Analytics: TIME counts, 2x2 Fit Matrix, Lifecycle Roadmap milestones,
   * Vendor/Contract renewals, and Data Hygiene / Quality Seal summary.
   */
  public getPortfolioAnalytics() {
    const enriched = Array.from(this.elementMap.values()).map((e) => this.enrichElement(e));
    const apps = enriched.filter((e) => e.archimate_type === "ApplicationComponent");

    const timeCounts: Record<string, number> = {
      tolerate: 0,
      invest: 0,
      migrate: 0,
      eliminate: 0,
      unassigned: 0,
    };
    for (const a of apps) {
      if (a.time_disposition) timeCounts[a.time_disposition] += 1;
      else timeCounts.unassigned += 1;
    }

    const fitMatrix = apps.map((a) => ({
      id: a.id,
      name: a.name,
      parent_platform: a.parent_platform,
      time_disposition: a.time_disposition ?? "unassigned",
      functional_fit: a.functional_fit ?? 2,
      technical_fit: a.technical_fit ?? 2,
      hosting_type: a.hosting_type ?? null,
      application_tier: a.application_tier ?? null,
      vendor: a.vendor ?? null,
      annual_cost_band: a.annual_cost_band ?? null,
      completeness_score: a.completeness_score,
      quality_seal: a.quality_seal,
    }));

    const roadmap = enriched
      .filter(
        (e) =>
          e.eol_date ||
          e.contract_renewal_date ||
          e.lifecycle === "planned" ||
          e.lifecycle === "deprecated"
      )
      .map((e) => ({
        id: e.id,
        name: e.name,
        display_type: e.display_type,
        parent_platform: e.parent_platform
          ? this.elementMap.get(e.parent_platform)?.name ?? e.parent_platform
          : null,
        lifecycle: e.lifecycle,
        time_disposition: e.time_disposition ?? null,
        vendor: e.vendor ?? null,
        annual_cost_band: e.annual_cost_band ?? null,
        eol_date: e.eol_date ?? null,
        contract_renewal_date: e.contract_renewal_date ?? null,
      }))
      .sort((a, b) =>
        (a.eol_date ?? a.contract_renewal_date ?? "9999").localeCompare(
          b.eol_date ?? b.contract_renewal_date ?? "9999"
        )
      );

    const sealCounts = { verified: 0, stale: 0, review_needed: 0 };
    let totalCompleteness = 0;
    for (const e of enriched) {
      sealCounts[e.quality_seal] += 1;
      totalCompleteness += e.completeness_score;
    }

    return {
      application_count: apps.length,
      time_counts: timeCounts,
      fit_matrix: fitMatrix,
      roadmap,
      hygiene: {
        average_completeness: enriched.length
          ? Math.round(totalCompleteness / enriched.length)
          : 0,
        quality_seals: sealCounts,
      },
    };
  }

  /**
   * RFC-4180 CSV export of portfolio elements for steering committees & auditors.
   */
  public exportCsv(typeFilter?: string): string {
    const items = this.searchElements(undefined, typeFilter);
    const headers = [
      "id",
      "name",
      "display_type",
      "archimate_type",
      "parent_platform",
      "lifecycle",
      "hosting_type",
      "application_tier",
      "data_classification",
      "time_disposition",
      "functional_fit",
      "technical_fit",
      "vendor",
      "annual_cost_band",
      "contract_renewal_date",
      "eol_date",
      "completeness_score",
      "quality_seal",
    ];

    const escCsv = (val: unknown): string => {
      const s = val === undefined || val === null ? "" : String(val);
      return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };

    const lines = [headers.join(",")];
    for (const el of items) {
      lines.push(
        headers
          .map((h) => escCsv((el as unknown as Record<string, unknown>)[h]))
          .join(",")
      );
    }
    return lines.join("\r\n");
  }
}
