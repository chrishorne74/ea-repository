import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { validateRepository } from "../src/metamodel/validator.js";
import { RepositoryCache } from "../src/store/cache.js";
import { ModelWriteService } from "../src/store/github-writer.js";
import { loadModelFromDir } from "../src/store/loader.js";

const MODEL_DIR = path.resolve(process.cwd(), "model");

test("seed model loads and passes ArchiMate 4 validation", () => {
  const loaded = loadModelFromDir(MODEL_DIR);
  assert.ok(loaded.elements.length >= 10, "expected seed elements");
  assert.ok(loaded.relationships.length >= 5, "expected seed relationships");

  const result = validateRepository(loaded.elements, loaded.relationships);
  assert.equal(result.valid, true, `validation errors: ${JSON.stringify(result.errors)}`);
  assert.equal(result.needsHumanReview.length, 0, "seed model should meet confidence threshold");
});

test("validator enforces single-parent platform type and flags low-confidence AI items", () => {
  const loaded = loadModelFromDir(MODEL_DIR);
  const lowConfElement = {
    ...loaded.elements.find((e) => e.id === "app-customer-portal")!,
    id: "app-ai-draft",
    parent_platform: "plat-tech-aws-cloud", // Invalid: AppComponent under TechnologyPlatform
    provenance: {
      source_system: "confluence" as const,
      last_updated_by: "agent:confluence-extractor",
      confidence: 0.62,
    },
  };

  const result = validateRepository([...loaded.elements, lowConfElement], loaded.relationships);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some((e) => e.code === "INVALID_PLATFORM_TYPE"));
  assert.ok(result.needsHumanReview.some((r) => r.entityId === "app-ai-draft"));
});

test("cache computes plain-language search, automatic Platform roll-ups, and EOL impact", () => {
  const cache = new RepositoryCache();
  cache.reloadFromDir(MODEL_DIR);

  // Full-text search
  const paymentHits = cache.searchElements("payment");
  assert.ok(paymentHits.some((e) => e.id === "app-payment-gateway"));
  assert.equal(
    paymentHits.find((e) => e.id === "app-payment-gateway")?.display_type,
    "Application / System"
  );

  // Automatic Platform-to-Platform roll-up: CRM Platform -> Core Payments Platform
  const rollups = cache.getPlatformRollups();
  assert.ok(
    rollups.some(
      (r) =>
        r.source_platform_id === "plat-app-crm" &&
        r.target_platform_id === "plat-app-payments" &&
        r.archimate_type === "Flow"
    ),
    "expected auto-rolled-up Flow from CRM Platform to Core Payments Platform"
  );

  // EOL risk detection: PostgreSQL 14 affects Payment Gateway & Core Payments Platform
  const risks = cache.findEolRisks("2026-12-19");
  assert.ok(risks.some((r) => r.element.id === "sw-postgres-14"));
  const pgRisk = risks.find((r) => r.element.id === "sw-postgres-14")!;
  assert.ok(pgRisk.downstream_impact.some((n) => n.id === "app-payment-gateway"));
  assert.ok(pgRisk.affected_platform_ids.includes("plat-app-payments"));
});

test("write service routes low-confidence proposals to human review and creates scoped target-state clones", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ea-repo-test-"));
  const tmpModel = path.join(tmpDir, "model");
  const tmpState = path.join(tmpDir, "state");
  fs.cpSync(MODEL_DIR, tmpModel, { recursive: true });

  const cache = new RepositoryCache();
  cache.reloadFromDir(tmpModel);
  const writer = new ModelWriteService(
    {
      mode: "local",
      owner: "",
      repo: "",
      baseBranch: "main",
      token: "",
      localModelDir: tmpModel,
      localStateDir: tmpState,
      confidenceThreshold: 0.85,
    },
    cache
  );

  const testUser = {
    oid: "u-1",
    upn: "architect@insurer.com",
    name: "Test Architect",
    roles: ["EA.Architect"],
    scopes: ["EA.Write"],
  };

  // Low-confidence proposal -> pending_review
  const res = await writer.submitChangeProposal(testUser, {
    title: "Add Fraud Scoring Engine",
    elements: [
      {
        id: "app-fraud-scoring",
        name: "AI Fraud Scoring Engine",
        archimate_type: "ApplicationComponent",
        granularity: "system",
        parent_platform: "plat-app-policy-claims",
        hosting_type: "paas",
        application_tier: "tier_1_critical",
        data_classification: "restricted",
        lifecycle: "planned",
        change_status: "new",
        provenance: {
          source_system: "confluence",
          last_updated_by: "agent:confluence",
          confidence: 0.72,
        },
      },
    ],
  });
  assert.equal(res.proposal.status, "pending_review");

  // Approve -> merges into local model & cache
  const approved = writer.approveLocalProposal(res.proposal.id, testUser);
  assert.equal(approved.status, "approved");
  assert.ok(cache.getElementDetails("app-fraud-scoring"));

  // Scoped Target-State Clone for Policy & Claims Platform
  const scenario = await writer.createScenarioClone(testUser, "Claims Modernization 2027", [
    "plat-app-policy-claims",
  ]);
  assert.ok(scenario.branch.startsWith("scenario/"));
  assert.ok(scenario.elements.some((e) => e.id === "app-policy-admin"));
  assert.ok(
    scenario.elements.some((e) => e.id === "app-payment-gateway"),
    "expected 1-hop connected Payment Gateway in scoped clone"
  );

  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test("Entra RBAC role hierarchy enforces Viewer < Contributor < Architect < Admin", async () => {
  const { hasRole, getHighestRole } = await import("../src/auth/entra.js");
  const viewer = { oid: "1", upn: "v@corp", name: "V", roles: ["EA.Viewer"], scopes: [] };
  const contrib = { oid: "2", upn: "c@corp", name: "C", roles: ["EA.Contributor"], scopes: [] };
  const arch = { oid: "3", upn: "a@corp", name: "A", roles: ["EA.Architect"], scopes: [] };

  assert.equal(hasRole(viewer, "EA.Viewer"), true);
  assert.equal(hasRole(viewer, "EA.Contributor"), false);
  assert.equal(hasRole(contrib, "EA.Contributor"), true);
  assert.equal(hasRole(contrib, "EA.Architect"), false);
  assert.equal(hasRole(arch, "EA.Architect"), true);
  assert.equal(getHighestRole(arch), "EA.Architect");
});
