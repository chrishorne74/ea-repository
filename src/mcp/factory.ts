import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { AuthenticatedUser, hasRole } from "../auth/entra.js";
import {
  ELEMENT_DISPLAY_MAP,
  ElementSchema,
  RELATIONSHIP_DISPLAY_MAP,
  RelationshipSchema,
} from "../metamodel/schema.js";
import { RepositoryCache } from "../store/cache.js";
import { ModelWriteService } from "../store/github-writer.js";

export function createEaMcpServer(
  cache: RepositoryCache,
  writer: ModelWriteService,
  user: AuthenticatedUser
): McpServer {
  const server = new McpServer({
    name: "ea-repository-mcp",
    version: "0.2.0",
  });

  server.resource("metamodel", "ea://metamodel", async (uri) => ({
    contents: [
      {
        uri: uri.href,
        mimeType: "application/json",
        text: JSON.stringify(
          {
            standard: "ArchiMate 4 (Minimal 1-2-3 Core)",
            note: "Present plain-language labels to business/engineering users; author YAML/proposals using canonical ArchiMate 4 types.",
            elements: ELEMENT_DISPLAY_MAP,
            relationships: RELATIONSHIP_DISPLAY_MAP,
          },
          null,
          2
        ),
      },
    ],
  }));

  server.tool(
    "search_architecture",
    "Search enterprise architecture platforms, applications, infrastructure, data entities, and capabilities using plain-language keywords.",
    {
      query: z.string().optional().describe("Search keywords (e.g. 'payment', 'AWS', 'customer')"),
      archimate_type: z
        .string()
        .optional()
        .describe("Optional canonical type filter (e.g. 'ApplicationComponent', 'ApplicationPlatform')"),
    },
    async ({ query, archimate_type }) => {
      const items = cache.searchElements(query, archimate_type);
      return {
        content: [{ type: "text", text: JSON.stringify({ count: items.length, items }, null, 2) }],
      };
    }
  );

  server.tool(
    "get_element_details",
    "Get full details, hosting/tier/data classification, members, and plain-language incoming/outgoing relationships for an element ID.",
    {
      id: z.string().describe("Element ID (e.g. 'app-customer-portal' or 'plat-app-crm')"),
    },
    async ({ id }) => {
      const details = cache.getElementDetails(id);
      if (!details) {
        return { content: [{ type: "text", text: `Element "${id}" not found.` }], isError: true };
      }
      return {
        content: [{ type: "text", text: JSON.stringify(details, null, 2) }],
      };
    }
  );

  server.tool(
    "get_platform_landscape",
    "List all Application Platforms and Technology Platforms with their members and automatically rolled-up Platform-to-Platform dependencies.",
    {},
    async () => {
      const platforms = cache.getPlatforms();
      const rollups = cache.getPlatformRollups();
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify({ platforms, platform_dependencies: rollups }, null, 2),
          },
        ],
      };
    }
  );

  server.tool(
    "analyze_impact",
    "Analyze upstream dependencies and downstream blast radius for a given element ID.",
    {
      id: z.string().describe("Element ID to analyze"),
      depth: z.number().int().min(1).max(5).default(2).describe("Traversal hop depth (1-5)"),
    },
    async ({ id, depth }) => {
      const impact = cache.analyzeImpact(id, depth);
      if (!impact) {
        return { content: [{ type: "text", text: `Element "${id}" not found.` }], isError: true };
      }
      return {
        content: [{ type: "text", text: JSON.stringify(impact, null, 2) }],
      };
    }
  );

  server.tool(
    "find_eol_risks",
    "Find deprecated, retired, or End-of-Life runtimes/systems and identify which applications and platforms are affected.",
    {},
    async () => {
      const risks = cache.findEolRisks();
      return {
        content: [{ type: "text", text: JSON.stringify({ count: risks.length, risks }, null, 2) }],
      };
    }
  );

  server.tool(
    "get_portfolio_analytics",
    "Get LeanIX-style Application Portfolio Analytics: TIME disposition counts, 2x2 Functional vs Technical Fit matrix, Lifecycle/Contract Renewal roadmap, and Data Quality Seal hygiene.",
    {},
    async () => {
      const data = cache.getPortfolioAnalytics();
      return {
        content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
      };
    }
  );

  server.tool(
    "get_capability_heatmap",
    "Get Business Capability Heatmap showing supporting applications, redundancy warnings, Tier 1 criticality, and TIME breakdown per capability.",
    {},
    async () => {
      const items = cache.getCapabilityHeatmap();
      return {
        content: [{ type: "text", text: JSON.stringify({ count: items.length, items }, null, 2) }],
      };
    }
  );

  server.tool(
    "propose_architecture_change",
    "Submit proposed ArchiMate 4 elements or relationships (e.g. extracted from Confluence, Draw.io, Gliffy, or Mermaid). High-confidence valid changes auto-merge; lower-confidence changes open a human review PR.",
    {
      title: z.string().min(3).describe("Short plain-language summary of the change"),
      rationale: z.string().optional().describe("Source citations and reasoning"),
      elements: z.array(ElementSchema).optional(),
      relationships: z.array(RelationshipSchema).optional(),
    },
    async ({ title, rationale, elements, relationships }) => {
      if (!hasRole(user, "EA.Contributor")) {
        return {
          content: [{ type: "text", text: "Forbidden: EA.Contributor role is required to propose architecture changes." }],
          isError: true,
        };
      }
      const result = await writer.submitChangeProposal(user, {
        title,
        rationale,
        elements,
        relationships,
      });
      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
        isError: Boolean(result.validationErrors),
      };
    }
  );

  server.tool(
    "create_target_state_clone",
    "Create a point-in-time Target-State Scenario clone (full repository or scoped to specific Platform IDs plus 1-hop neighbors).",
    {
      name: z.string().min(2).describe("Scenario name (e.g. 'Payments Cloud Migration 2027')"),
      scope_platform_ids: z
        .array(z.string())
        .optional()
        .describe("Optional list of Platform IDs to clone; omit for full repo clone"),
    },
    async ({ name, scope_platform_ids }) => {
      if (!hasRole(user, "EA.Contributor")) {
        return {
          content: [{ type: "text", text: "Forbidden: EA.Contributor role is required to create Target-State clones." }],
          isError: true,
        };
      }
      const scenario = await writer.createScenarioClone(user, name, scope_platform_ids ?? []);
      return {
        content: [{ type: "text", text: JSON.stringify(scenario, null, 2) }],
      };
    }
  );

  return server;
}
