import fs from "node:fs";
import path from "node:path";
import YAML from "yaml";
import { AuthenticatedUser } from "../auth/entra.js";
import {
  ArchiMateElementType,
  DEFAULT_AUTO_MERGE_CONFIDENCE_THRESHOLD,
  Element,
  ElementSchema,
  Relationship,
  RelationshipSchema,
} from "../metamodel/schema.js";
import { validateRepository } from "../metamodel/validator.js";
import { RepositoryCache } from "./cache.js";

export interface GitHubModelConfig {
  mode: "github" | "local";
  owner: string;
  repo: string;
  baseBranch: string;
  token: string;
  localModelDir: string;
  localStateDir: string;
  confidenceThreshold: number;
}

export interface ChangeProposalInput {
  title: string;
  rationale?: string;
  elements?: Element[];
  relationships?: Relationship[];
}

export interface ProposalRecord {
  id: string;
  title: string;
  rationale?: string;
  status: "auto_merged" | "pending_review" | "approved" | "rejected";
  branch: string;
  pr_url?: string;
  min_confidence: number;
  submitted_by: string;
  created_at: string;
  elements: Element[];
  relationships: Relationship[];
}

export interface ScenarioClone {
  id: string;
  name: string;
  branch: string;
  created_by: string;
  created_at: string;
  base_snapshot: string;
  scope_platform_ids: string[]; // Empty = full repo clone
  element_count: number;
  relationship_count: number;
  elements: Element[];
  relationships: Relationship[];
}

export function loadGitHubModelConfig(): GitHubModelConfig {
  const token = process.env.GITHUB_TOKEN ?? "";
  const owner = process.env.GITHUB_MODEL_OWNER ?? "";
  const repo = process.env.GITHUB_MODEL_REPO ?? "";
  const mode = token && owner && repo ? "github" : "local";

  return {
    mode,
    owner,
    repo,
    baseBranch: process.env.GITHUB_MODEL_BRANCH ?? "main",
    token,
    localModelDir: process.env.EA_MODEL_DIR ?? path.resolve(process.cwd(), "model"),
    localStateDir: process.env.EA_STATE_DIR ?? path.resolve(process.cwd(), ".ea-state"),
    confidenceThreshold: Number(
      process.env.EA_CONFIDENCE_THRESHOLD ?? DEFAULT_AUTO_MERGE_CONFIDENCE_THRESHOLD
    ),
  };
}

function elementFolderForType(type: ArchiMateElementType): string {
  switch (type) {
    case "Capability":
      return "capabilities";
    case "ApplicationPlatform":
      return "platforms/application";
    case "TechnologyPlatform":
      return "platforms/technology";
    case "ApplicationComponent":
      return "components";
    case "Node":
    case "SystemSoftware":
      return "infrastructure";
    case "Service":
      return "services";
    case "DataObject":
      return "data-objects";
    case "Role":
      return "roles";
    case "Location":
      return "locations";
    default:
      return "elements";
  }
}

/**
 * Stateless Write & Target-State Scenario Service.
 * - In production (GITHUB_TOKEN + GITHUB_MODEL_OWNER + GITHUB_MODEL_REPO):
 *   writes directly to the separate `ea-model` GitHub repo via GitHub REST API,
 *   auto-committing high-confidence changes to `main` and opening PRs for low-confidence changes.
 * - In local dev mode: writes cleanly to the mounted local `model/` & `.ea-state/` directories.
 */
export class ModelWriteService {
  private proposalsFile: string;
  private scenariosDir: string;

  constructor(
    private readonly config: GitHubModelConfig,
    private readonly cache: RepositoryCache
  ) {
    this.proposalsFile = path.join(config.localStateDir, "proposals.json");
    this.scenariosDir = path.join(config.localStateDir, "scenarios");
    fs.mkdirSync(this.scenariosDir, { recursive: true });
  }

  private readProposals(): ProposalRecord[] {
    if (!fs.existsSync(this.proposalsFile)) return [];
    return JSON.parse(fs.readFileSync(this.proposalsFile, "utf8")) as ProposalRecord[];
  }

  private writeProposals(list: ProposalRecord[]): void {
    fs.mkdirSync(path.dirname(this.proposalsFile), { recursive: true });
    fs.writeFileSync(this.proposalsFile, JSON.stringify(list, null, 2), "utf8");
  }

  public listProposals(): ProposalRecord[] {
    return this.readProposals().sort((a, b) => b.created_at.localeCompare(a.created_at));
  }

  private async githubApi<T>(endpoint: string, method = "GET", body?: unknown): Promise<T> {
    const res = await fetch(`https://api.github.com${endpoint}`, {
      method,
      headers: {
        Authorization: `Bearer ${this.config.token}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`GitHub API ${method} ${endpoint} failed (${res.status}): ${text}`);
    }
    return (await res.json()) as T;
  }

  private async upsertFileOnGitHub(
    branch: string,
    filePath: string,
    content: string,
    commitMessage: string
  ): Promise<void> {
    const endpoint = `/repos/${this.config.owner}/${this.config.repo}/contents/${filePath}`;
    let existingSha: string | undefined;
    try {
      const existing = await this.githubApi<{ sha: string }>(`${endpoint}?ref=${branch}`);
      existingSha = existing.sha;
    } catch {
      existingSha = undefined;
    }

    await this.githubApi(endpoint, "PUT", {
      message: commitMessage,
      content: Buffer.from(content, "utf8").toString("base64"),
      branch,
      ...(existingSha ? { sha: existingSha } : {}),
    });
  }

  private async createGitHubBranch(branchName: string): Promise<void> {
    const ref = await this.githubApi<{ object: { sha: string } }>(
      `/repos/${this.config.owner}/${this.config.repo}/git/ref/heads/${this.config.baseBranch}`
    );
    await this.githubApi(`/repos/${this.config.owner}/${this.config.repo}/git/refs`, "POST", {
      ref: `refs/heads/${branchName}`,
      sha: ref.object.sha,
    });
  }

  private applyLocally(elements: Element[], relationships: Relationship[]): void {
    for (const el of elements) {
      const folder = path.join(this.config.localModelDir, elementFolderForType(el.archimate_type));
      fs.mkdirSync(folder, { recursive: true });
      const filePath = path.join(folder, `${el.id}.yaml`);
      fs.writeFileSync(filePath, YAML.stringify(el), "utf8");
    }

    if (relationships.length > 0) {
      const relDir = path.join(this.config.localModelDir, "relationships");
      fs.mkdirSync(relDir, { recursive: true });
      const relFile = path.join(relDir, "proposed-relationships.yaml");
      let existing: Relationship[] = [];
      if (fs.existsSync(relFile)) {
        const parsed = YAML.parse(fs.readFileSync(relFile, "utf8"));
        if (parsed && Array.isArray(parsed.relationships)) {
          existing = parsed.relationships;
        }
      }
      const byId = new Map<string, Relationship>();
      for (const r of existing) byId.set(r.id, r);
      for (const r of relationships) byId.set(r.id, r);
      fs.writeFileSync(
        relFile,
        YAML.stringify({ relationships: Array.from(byId.values()) }),
        "utf8"
      );
    }

    this.cache.reloadFromDir(this.config.localModelDir);
  }

  /**
   * Validates incoming elements/relationships against ArchiMate 4 rules + confidence threshold.
   * - High confidence (>= threshold): auto-commits to main & refreshes cache.
   * - Low/medium confidence (< threshold): creates a PR (GitHub mode) or pending review item (local mode).
   */
  public async submitChangeProposal(
    user: AuthenticatedUser,
    input: ChangeProposalInput
  ): Promise<{ proposal: ProposalRecord; validationErrors?: unknown[] }> {
    const elements = (input.elements ?? []).map((e) => ElementSchema.parse(e));
    const relationships = (input.relationships ?? []).map((r) => RelationshipSchema.parse(r));

    if (elements.length === 0 && relationships.length === 0) {
      throw new Error("Proposal must include at least one element or relationship.");
    }

    // Validate merged state before accepting
    const mergedElements = new Map<string, Element>();
    for (const el of this.cache.getAllElements()) mergedElements.set(el.id, el);
    for (const el of elements) mergedElements.set(el.id, el);

    const mergedRels = new Map<string, Relationship>();
    for (const r of this.cache.getAllRelationships()) mergedRels.set(r.id, r);
    for (const r of relationships) mergedRels.set(r.id, r);

    const validation = validateRepository(
      Array.from(mergedElements.values()),
      Array.from(mergedRels.values()),
      this.config.confidenceThreshold
    );

    if (!validation.valid) {
      return {
        proposal: {
          id: `invalid-${Date.now()}`,
          title: input.title,
          status: "rejected",
          branch: this.config.baseBranch,
          min_confidence: 0,
          submitted_by: user.upn,
          created_at: new Date().toISOString(),
          elements,
          relationships,
        },
        validationErrors: validation.errors,
      };
    }

    const confidences = [
      ...elements.map((e) => e.provenance.confidence),
      ...relationships.map((r) => r.provenance.confidence),
    ];
    const minConfidence = Math.min(...confidences);
    const autoMerge = minConfidence >= this.config.confidenceThreshold;
    const id = `prop-${Date.now()}`;
    const branch = autoMerge ? this.config.baseBranch : `proposal/${id}`;
    let prUrl: string | undefined;

    if (this.config.mode === "github") {
      if (!autoMerge) {
        await this.createGitHubBranch(branch);
      }
      const commitFooter = `\n\nCo-authored-by: ${user.name} <${user.upn}>`;
      for (const el of elements) {
        const filePath = `${elementFolderForType(el.archimate_type)}/${el.id}.yaml`;
        await this.upsertFileOnGitHub(
          branch,
          filePath,
          YAML.stringify(el),
          `ea: ${input.title} (${el.id})${commitFooter}`
        );
      }
      if (!autoMerge) {
        const pr = await this.githubApi<{ html_url: string }>(
          `/repos/${this.config.owner}/${this.config.repo}/pulls`,
          "POST",
          {
            title: `[EA Review] ${input.title}`,
            head: branch,
            base: this.config.baseBranch,
            body: `Submitted by **${user.name}** (\`${user.upn}\`).\n\nMin confidence: **${minConfidence}** (threshold: ${this.config.confidenceThreshold}).\n\n${input.rationale ?? ""}`,
          }
        );
        prUrl = pr.html_url;
      }
    } else if (autoMerge) {
      this.applyLocally(elements, relationships);
    }

    const record: ProposalRecord = {
      id,
      title: input.title,
      rationale: input.rationale,
      status: autoMerge ? "auto_merged" : "pending_review",
      branch,
      pr_url: prUrl,
      min_confidence: minConfidence,
      submitted_by: user.upn,
      created_at: new Date().toISOString(),
      elements,
      relationships,
    };

    const existing = this.readProposals();
    existing.push(record);
    this.writeProposals(existing);

    return { proposal: record };
  }

  public approveLocalProposal(id: string, reviewer: AuthenticatedUser): ProposalRecord {
    const list = this.readProposals();
    const target = list.find((p) => p.id === id);
    if (!target) throw new Error(`Proposal "${id}" not found.`);
    if (target.status !== "pending_review") {
      throw new Error(`Proposal "${id}" is already ${target.status}.`);
    }

    const stampedElements = target.elements.map((e) => ({
      ...e,
      provenance: {
        ...e.provenance,
        confidence: 1.0,
        last_updated_by: `approved:${reviewer.upn}`,
        last_verified_at: new Date().toISOString(),
      },
    }));
    const stampedRels = target.relationships.map((r) => ({
      ...r,
      provenance: {
        ...r.provenance,
        confidence: 1.0,
        last_updated_by: `approved:${reviewer.upn}`,
        last_verified_at: new Date().toISOString(),
      },
    }));

    this.applyLocally(stampedElements, stampedRels);
    target.status = "approved";
    this.writeProposals(list);
    return target;
  }

  public rejectLocalProposal(id: string): ProposalRecord {
    const list = this.readProposals();
    const target = list.find((p) => p.id === id);
    if (!target) throw new Error(`Proposal "${id}" not found.`);
    target.status = "rejected";
    this.writeProposals(list);
    return target;
  }

  /**
   * Renews an element's Quality Seal (Owner Attestation) with the signed-in Entra ID user.
   */
  public async verifyElement(elementId: string, user: AuthenticatedUser): Promise<Element> {
    const existing = this.cache.getAllElements().find((e) => e.id === elementId);
    if (!existing) throw new Error(`Element "${elementId}" not found.`);

    const updated: Element = {
      ...existing,
      provenance: {
        ...existing.provenance,
        confidence: 1.0,
        last_updated_by: `verified:${user.upn}`,
        last_verified_at: new Date().toISOString(),
      },
    };

    if (this.config.mode === "github") {
      const filePath = `${elementFolderForType(updated.archimate_type)}/${updated.id}.yaml`;
      await this.upsertFileOnGitHub(
        this.config.baseBranch,
        filePath,
        YAML.stringify(updated),
        `ea: renew quality seal for ${updated.id}\n\nCo-authored-by: ${user.name} <${user.upn}>`
      );
    } else {
      this.applyLocally([updated], []);
    }

    return updated;
  }

  /**
   * Bulk CSV import for rapid onboarding (parses CSV rows into validated ArchiMate 4 proposals).
   */
  public async importCsv(user: AuthenticatedUser, csvText: string) {
    const lines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) {
      throw new Error("CSV must include a header row and at least one data row.");
    }

    const headers = lines[0].split(",").map((h) => h.trim().replace(/^"|"$/g, ""));
    const elements: Element[] = [];

    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(",").map((c) => c.trim().replace(/^"|"$/g, ""));
      const row: Record<string, string> = {};
      headers.forEach((h, idx) => {
        if (cols[idx]) row[h] = cols[idx];
      });
      if (!row.name) continue;
      const id =
        row.id ||
        `app-${row.name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/(^-|-$)/g, "")}`;

      elements.push(
        ElementSchema.parse({
          id,
          name: row.name,
          description: row.description,
          archimate_type: row.archimate_type || "ApplicationComponent",
          parent_platform: row.parent_platform,
          lifecycle: row.lifecycle || "production",
          hosting_type: row.hosting_type,
          application_tier: row.application_tier,
          data_classification: row.data_classification,
          time_disposition: row.time_disposition,
          functional_fit: row.functional_fit ? Number(row.functional_fit) : undefined,
          technical_fit: row.technical_fit ? Number(row.technical_fit) : undefined,
          vendor: row.vendor,
          annual_cost_band: row.annual_cost_band,
          contract_renewal_date: row.contract_renewal_date,
          eol_date: row.eol_date,
          provenance: {
            source_system: "manual",
            last_updated_by: `csv-import:${user.upn}`,
            confidence: 0.9,
            last_verified_at: new Date().toISOString(),
          },
        })
      );
    }

    return this.submitChangeProposal(user, {
      title: `Bulk CSV import (${elements.length} element${elements.length === 1 ? "" : "s"})`,
      rationale: `Imported by ${user.upn} via Bulk CSV Import`,
      elements,
    });
  }

  /**
   * Creates a Point-in-Time Target-State Scenario Clone (full repo or scoped Platforms + 1-hop neighbors).
   */
  public async createScenarioClone(
    user: AuthenticatedUser,
    name: string,
    scopePlatformIds: string[] = []
  ): Promise<ScenarioClone> {
    const slug = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "");
    const id = `scenario-${slug}-${Date.now().toString().slice(-4)}`;
    const branch = `scenario/${id}`;

    const allElements = this.cache.getAllElements();
    const allRels = this.cache.getAllRelationships();

    let selectedElements: Element[];
    let selectedRels: Relationship[];

    if (scopePlatformIds.length === 0) {
      selectedElements = allElements;
      selectedRels = allRels;
    } else {
      const scopeSet = new Set<string>(scopePlatformIds);
      for (const el of allElements) {
        if (el.parent_platform && scopeSet.has(el.parent_platform)) {
          scopeSet.add(el.id);
        }
      }
      // Include 1-hop neighbor elements connected to the scoped platforms/components
      selectedRels = allRels.filter(
        (r) => scopeSet.has(r.source_id) || scopeSet.has(r.target_id)
      );
      for (const r of selectedRels) {
        scopeSet.add(r.source_id);
        scopeSet.add(r.target_id);
      }
      selectedElements = allElements.filter((e) => scopeSet.has(e.id));
    }

    if (this.config.mode === "github") {
      await this.createGitHubBranch(branch);
    }

    const scenario: ScenarioClone = {
      id,
      name,
      branch,
      created_by: user.upn,
      created_at: new Date().toISOString(),
      base_snapshot: this.cache.lastLoadedAt || new Date().toISOString(),
      scope_platform_ids: scopePlatformIds,
      element_count: selectedElements.length,
      relationship_count: selectedRels.length,
      elements: selectedElements,
      relationships: selectedRels,
    };

    fs.writeFileSync(
      path.join(this.scenariosDir, `${id}.json`),
      JSON.stringify(scenario, null, 2),
      "utf8"
    );

    return scenario;
  }

  public listScenarios(): Array<Omit<ScenarioClone, "elements" | "relationships">> {
    if (!fs.existsSync(this.scenariosDir)) return [];
    const files = fs.readdirSync(this.scenariosDir).filter((f) => f.endsWith(".json"));
    return files
      .map((f) => {
        const s = JSON.parse(
          fs.readFileSync(path.join(this.scenariosDir, f), "utf8")
        ) as ScenarioClone;
        const { elements: _e, relationships: _r, ...summary } = s;
        return summary;
      })
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  }

  public getScenarioDiff(scenarioId: string) {
    const file = path.join(this.scenariosDir, `${scenarioId}.json`);
    if (!fs.existsSync(file)) return null;
    const scenario = JSON.parse(fs.readFileSync(file, "utf8")) as ScenarioClone;

    const baselineMap = new Map(this.cache.getAllElements().map((e) => [e.id, e]));
    const added: Element[] = [];
    const modified: Array<{ id: string; name: string; change_status: string }> = [];
    const removed: Array<{ id: string; name: string }> = [];

    for (const el of scenario.elements) {
      if (el.change_status === "remove") {
        removed.push({ id: el.id, name: el.name });
      } else if (!baselineMap.has(el.id) || el.change_status === "new") {
        added.push(el);
      } else if (el.change_status === "change") {
        modified.push({ id: el.id, name: el.name, change_status: el.change_status });
      }
    }

    return {
      scenario_id: scenario.id,
      name: scenario.name,
      branch: scenario.branch,
      scope_platform_ids: scenario.scope_platform_ids,
      summary: {
        total_elements: scenario.element_count,
        added: added.length,
        modified: modified.length,
        removed: removed.length,
      },
      added,
      modified,
      removed,
    };
  }
}
