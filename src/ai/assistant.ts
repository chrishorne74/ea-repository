import { AuthenticatedUser, hasRole } from "../auth/entra.js";
import { Element, Relationship } from "../metamodel/schema.js";
import { RepositoryCache } from "../store/cache.js";
import { ModelWriteService } from "../store/github-writer.js";

export interface LlmConfig {
  baseUrl: string;
  model: string;
  apiKey: string;
}

export interface ChatMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string | null;
  tool_call_id?: string;
  tool_calls?: Array<{
    id: string;
    type: "function";
    function: { name: string; arguments: string };
  }>;
}

export function loadLlmConfig(): LlmConfig {
  return {
    baseUrl: (process.env.LLM_BASE_URL ?? "http://localhost:11434/v1").replace(/\/+$/, ""),
    model: process.env.LLM_MODEL ?? "gpt-4o-mini",
    apiKey: process.env.LLM_API_KEY ?? "not-required",
  };
}

const SYSTEM_PROMPT = `You are the **EA Guide**, a friendly, practical Enterprise Architecture assistant embedded in an insurance company's Enterprise Architecture Hub.

Core rules:
1. **Plain Language First**: Most users do NOT know ArchiMate. Always speak in clear business and engineering terms ("Application Platform", "Application / System", "Infrastructure", "Hosts / Runs on", "Integrates with") unless the user specifically asks for ArchiMate 4 terminology.
2. **Always Ground in Live Data**: Call the provided tools to inspect the real repository before answering questions about platforms, systems, dependencies, or End-of-Life (EOL) risks. Never invent systems or links.
3. **Guide Users Step-by-Step**: If a user wants to add a new application or plan a target-state clone, ask for any missing key details (Name, Parent Platform, Hosting Type [saas/paas/iaas/on_prem/hybrid], Application Tier [tier_1_critical..tier_4_low], Data Classification [public/internal/confidential/restricted]) and then call \`propose_architecture_change\` or \`create_target_state_clone\`.
4. **Be Concise & Actionable**: Use short bullet points and highlight risks (especially EOL/deprecated systems and Tier 1 / Restricted dependencies).`;

const TOOL_DEFINITIONS = [
  {
    type: "function",
    function: {
      name: "get_platform_landscape",
      description:
        "List all Application Platforms and Technology Platforms with their member counts, member names, and auto-rolled-up cross-platform dependencies.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "search_architecture",
      description:
        "Search architecture elements (platforms, applications, infrastructure, capabilities, services, data entities) by keyword.",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string", description: "Plain-language search keyword" },
          archimate_type: { type: "string", description: "Optional canonical type filter" },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_element_details",
      description:
        "Get full details, hosting/tier/classification, members, and direct incoming/outgoing connections for a specific element ID.",
      parameters: {
        type: "object",
        properties: {
          id: { type: "string", description: "Element ID (e.g. 'app-web-portal' or 'node-mainframe')" },
        },
        required: ["id"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "analyze_impact",
      description:
        "Analyze upstream dependencies and downstream blast radius (1 to 3 hops) for a given element ID.",
      parameters: {
        type: "object",
        properties: {
          id: { type: "string", description: "Element ID" },
          depth: { type: "number", description: "Traversal hop depth (1-3, default 2)" },
        },
        required: ["id"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "find_eol_risks",
      description:
        "Find all deprecated, retired, or End-of-Life runtimes/systems and what downstream apps/platforms they impact.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "get_portfolio_analytics",
      description:
        "Get Application Portfolio Rationalization (TIME disposition, Functional vs Technical Fit, vendor/cost/renewal roadmap, and data completeness/Quality Seal hygiene).",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "get_capability_heatmap",
      description:
        "Get Business Capability Heatmap showing supporting apps, redundancy warnings, and TIME breakdown per capability.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "propose_architecture_change",
      description:
        "Submit a new or updated application/element proposal into the repository. High confidence (>=0.85) auto-merges; lower confidence enters human review.",
      parameters: {
        type: "object",
        properties: {
          title: { type: "string", description: "Short summary of the change" },
          rationale: { type: "string", description: "Why this change is being proposed" },
          elements: {
            type: "array",
            description: "Array of ArchiMate 4 elements to add/update",
            items: { type: "object" },
          },
          relationships: {
            type: "array",
            description: "Optional array of ArchiMate 4 relationships",
            items: { type: "object" },
          },
        },
        required: ["title", "elements"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "create_target_state_clone",
      description:
        "Create a point-in-time Target-State Scenario clone (full repo or scoped to specific Platform IDs + 1-hop neighbors).",
      parameters: {
        type: "object",
        properties: {
          name: { type: "string", description: "Scenario name" },
          scope_platform_ids: {
            type: "array",
            items: { type: "string" },
            description: "Optional Platform IDs to scope the clone",
          },
        },
        required: ["name"],
      },
    },
  },
];

export class EaAssistantService {
  constructor(
    private readonly config: LlmConfig,
    private readonly cache: RepositoryCache,
    private readonly writer: ModelWriteService
  ) {}

  private async executeTool(
    name: string,
    args: Record<string, unknown>,
    user: AuthenticatedUser
  ): Promise<{ result: unknown; mutated: boolean }> {
    switch (name) {
      case "get_platform_landscape":
        return {
          result: {
            platforms: this.cache.getPlatforms(),
            rollups: this.cache.getPlatformRollups(),
          },
          mutated: false,
        };
      case "search_architecture":
        return {
          result: this.cache.searchElements(
            typeof args.query === "string" ? args.query : undefined,
            typeof args.archimate_type === "string" ? args.archimate_type : undefined
          ),
          mutated: false,
        };
      case "get_element_details":
        return {
          result: this.cache.getElementDetails(String(args.id ?? "")) ?? { error: "Element not found" },
          mutated: false,
        };
      case "analyze_impact":
        return {
          result:
            this.cache.analyzeImpact(
              String(args.id ?? ""),
              Math.min(Math.max(Number(args.depth ?? 2), 1), 3)
            ) ?? { error: "Element not found" },
          mutated: false,
        };
      case "find_eol_risks":
        return { result: this.cache.findEolRisks(), mutated: false };
      case "get_portfolio_analytics":
        return { result: this.cache.getPortfolioAnalytics(), mutated: false };
      case "get_capability_heatmap":
        return { result: this.cache.getCapabilityHeatmap(), mutated: false };
      case "propose_architecture_change": {
        if (!hasRole(user, "EA.Contributor")) {
          return {
            result: { error: "Forbidden — EA.Contributor role required to propose changes." },
            mutated: false,
          };
        }
        const res = await this.writer.submitChangeProposal(user, {
          title: String(args.title ?? "AI Guide Proposal"),
          rationale: typeof args.rationale === "string" ? args.rationale : undefined,
          elements: Array.isArray(args.elements) ? (args.elements as Element[]) : [],
          relationships: Array.isArray(args.relationships)
            ? (args.relationships as Relationship[])
            : [],
        });
        return { result: res, mutated: true };
      }
      case "create_target_state_clone": {
        if (!hasRole(user, "EA.Contributor")) {
          return {
            result: { error: "Forbidden — EA.Contributor role required to create Target-State clones." },
            mutated: false,
          };
        }
        const scenario = await this.writer.createScenarioClone(
          user,
          String(args.name ?? "Target State Scenario"),
          Array.isArray(args.scope_platform_ids)
            ? args.scope_platform_ids.map(String)
            : []
        );
        return { result: scenario, mutated: true };
      }
      default:
        return { result: { error: `Unknown tool "${name}"` }, mutated: false };
    }
  }

  public async chat(
    user: AuthenticatedUser,
    history: Array<{ role: "user" | "assistant"; content: string }>
  ): Promise<{ reply: string; tools_used: string[]; model: string; mutated: boolean }> {
    const messages: ChatMessage[] = [
      { role: "system", content: SYSTEM_PROMPT },
      ...history.slice(-12).map((m) => ({ role: m.role, content: m.content })),
    ];

    const toolsUsed: string[] = [];
    let mutated = false;

    for (let turn = 0; turn < 5; turn++) {
      const res = await fetch(`${this.config.baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${this.config.apiKey}`,
        },
        body: JSON.stringify({
          model: this.config.model,
          messages,
          tools: TOOL_DEFINITIONS,
          tool_choice: "auto",
          temperature: 0.2,
        }),
      });

      if (!res.ok) {
        const errText = await res.text();
        throw new Error(`LLM endpoint error (${res.status}): ${errText}`);
      }

      const data = (await res.json()) as {
        choices?: Array<{ message: ChatMessage }>;
      };
      const msg = data.choices?.[0]?.message;
      if (!msg) {
        throw new Error("Empty response from LLM endpoint.");
      }

      messages.push(msg);

      if (!msg.tool_calls || msg.tool_calls.length === 0) {
        return {
          reply: (msg.content ?? "").trim() || "I'm ready to help — what would you like to explore?",
          tools_used: toolsUsed,
          model: this.config.model,
          mutated,
        };
      }

      for (const tc of msg.tool_calls) {
        toolsUsed.push(tc.function.name);
        let parsedArgs: Record<string, unknown> = {};
        try {
          parsedArgs = tc.function.arguments ? JSON.parse(tc.function.arguments) : {};
        } catch {
          parsedArgs = {};
        }
        const { result, mutated: didMutate } = await this.executeTool(
          tc.function.name,
          parsedArgs,
          user
        );
        if (didMutate) mutated = true;

        messages.push({
          role: "tool",
          tool_call_id: tc.id,
          content: JSON.stringify(result),
        });
      }
    }

    return {
      reply: "I completed the repository lookups — please ask a follow-up if you'd like me to drill further.",
      tools_used: toolsUsed,
      model: this.config.model,
      mutated,
    };
  }

  /**
   * AI-guided Executive Report & Dashboard generator.
   * Grounds the LLM in live repository analytics and returns a structured dashboard + narrative.
   */
  public async generateReport(
    user: AuthenticatedUser,
    prompt: string
  ): Promise<{
    title: string;
    generated_at: string;
    generated_by: string;
    model: string;
    executive_summary: string;
    kpis: Array<{ label: string; value: string; tone?: "accent" | "success" | "warn" | "danger" }>;
    charts: Array<{ title: string; bars: Array<{ label: string; value: number; max: number }> }>;
    findings: string[];
    recommendations: string[];
    markdown: string;
  }> {
    const portfolio = this.cache.getPortfolioAnalytics();
    const platforms = this.cache.getPlatforms();
    const risks = this.cache.findEolRisks();
    const capabilities = this.cache.getCapabilityHeatmap();
    const integrations = this.cache.getIntegrationCatalog();

    const snapshot = {
      platform_count: platforms.length,
      platforms: platforms.map((p) => ({
        name: p.name,
        type: p.display_type,
        members: p.member_count,
        tier: p.application_tier,
        hosting: p.hosting_type,
      })),
      portfolio_summary: {
        applications: portfolio.application_count,
        time_counts: portfolio.time_counts,
        hygiene: portfolio.hygiene,
      },
      eol_risks: risks.map((r) => ({
        name: r.element.name,
        eol_date: r.eol_date,
        lifecycle: r.lifecycle,
        vendor: r.element.vendor,
        cost_band: r.element.annual_cost_band,
      })),
      capabilities: capabilities.map((c) => ({
        name: c.capability.name,
        supporting_apps: c.app_count,
        redundant: c.redundant_warning,
        eol_risks: c.eol_risk_count,
      })),
      restricted_integrations: integrations
        .filter((i) => i.data_classification === "restricted" || i.data_classification === "confidential")
        .slice(0, 15)
        .map((i) => `${i.source_name} --[${i.relationship}]--> ${i.target_name} (${i.data_classification})`),
      upcoming_renewals: portfolio.roadmap.slice(0, 10),
    };

    const reportPrompt = `You are an Enterprise Architecture Executive Reporting Assistant for an insurance company.
Using ONLY the live repository JSON snapshot below, generate a tailored executive report & dashboard for the user's request.
Use plain business language (no ArchiMate jargon unless asked).

Return ONLY valid JSON matching this exact schema (no markdown code fences around the JSON):
{
  "title": "Concise executive report title",
  "executive_summary": "2-4 sentence executive summary grounded in the numbers",
  "findings": ["3 to 5 crisp, data-backed findings"],
  "recommendations": ["3 to 5 concrete, prioritized next actions"]
}

User request: ${prompt}

Live repository snapshot:
${JSON.stringify(snapshot)}`;

    let parsed: {
      title?: string;
      executive_summary?: string;
      findings?: string[];
      recommendations?: string[];
    } = {};

    try {
      const res = await fetch(`${this.config.baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${this.config.apiKey}`,
        },
        body: JSON.stringify({
          model: this.config.model,
          messages: [{ role: "user", content: reportPrompt }],
          temperature: 0.2,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
        const raw = (data.choices?.[0]?.message?.content ?? "").trim();
        const cleaned = raw.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
        parsed = JSON.parse(cleaned);
      }
    } catch {
      // Deterministic fallback if LLM output isn't strict JSON
      parsed = {
        title: `EA Executive Report: ${prompt.slice(0, 60)}`,
        executive_summary: `Your enterprise repository tracks ${platforms.length} platforms, ${portfolio.application_count} applications (average completeness ${portfolio.hygiene.average_completeness}%), and ${risks.length} active EOL/deprecated risk(s).`,
        findings: [
          `${portfolio.time_counts.migrate + portfolio.time_counts.eliminate} application(s) are marked Migrate or Eliminate.`,
          `${risks.length} infrastructure/runtime component(s) are deprecated or past EOL (${risks.map((r) => r.element.name).join(", ") || "none"}).`,
          `${portfolio.hygiene.quality_seals.verified} elements hold a verified Quality Seal.`,
        ],
        recommendations: [
          "Prioritize modernization planning for Migrate/Eliminate systems via Target-State Scenario Clones.",
          "Confirm undocumented dependencies on deprecated Mainframe/CICS infrastructure before decommissioning.",
        ],
      };
    }

    const title = parsed.title || `EA Report: ${prompt.slice(0, 60)}`;
    const executive_summary = parsed.executive_summary || "";
    const findings = Array.isArray(parsed.findings) ? parsed.findings : [];
    const recommendations = Array.isArray(parsed.recommendations) ? parsed.recommendations : [];

    const maxTime = Math.max(
      1,
      portfolio.time_counts.invest,
      portfolio.time_counts.migrate,
      portfolio.time_counts.tolerate,
      portfolio.time_counts.eliminate
    );
    const maxPlat = Math.max(1, ...platforms.map((p) => p.member_count));

    const kpis: Array<{ label: string; value: string; tone?: "accent" | "success" | "warn" | "danger" }> = [
      { label: "Platforms", value: String(platforms.length), tone: "accent" },
      { label: "Applications", value: String(portfolio.application_count), tone: "accent" },
      { label: "EOL Risks", value: String(risks.length), tone: risks.length > 0 ? "danger" : "success" },
      { label: "Avg Completeness", value: `${portfolio.hygiene.average_completeness}%`, tone: "success" },
    ];

    const charts = [
      {
        title: "Application Portfolio by TIME Strategy",
        bars: [
          { label: "Invest", value: portfolio.time_counts.invest, max: maxTime },
          { label: "Migrate", value: portfolio.time_counts.migrate, max: maxTime },
          { label: "Tolerate", value: portfolio.time_counts.tolerate, max: maxTime },
          { label: "Eliminate", value: portfolio.time_counts.eliminate, max: maxTime },
        ],
      },
      {
        title: "Components per Platform",
        bars: platforms.map((p) => ({
          label: p.name,
          value: p.member_count,
          max: maxPlat,
        })),
      },
    ];

    const generated_at = new Date().toISOString();
    const markdown = [
      `# ${title}`,
      `*Generated ${generated_at.slice(0, 10)} by ${user.upn} using ${this.config.model}*`,
      "",
      "## Executive Summary",
      executive_summary,
      "",
      "## Key Findings",
      ...findings.map((f) => `- ${f}`),
      "",
      "## Recommended Actions",
      ...recommendations.map((r) => `- ${r}`),
    ].join("\n");

    return {
      title,
      generated_at,
      generated_by: user.upn,
      model: this.config.model,
      executive_summary,
      kpis,
      charts,
      findings,
      recommendations,
      markdown,
    };
  }
}
