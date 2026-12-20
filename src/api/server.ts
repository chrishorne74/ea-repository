import http from "node:http";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { EaAssistantService, loadLlmConfig } from "../ai/assistant.js";
import { EntraAuthenticator, getHighestRole, hasRole, loadEntraConfig } from "../auth/entra.js";
import { createEaMcpServer } from "../mcp/factory.js";
import { ELEMENT_DISPLAY_MAP, RELATIONSHIP_DISPLAY_MAP } from "../metamodel/schema.js";
import { RepositoryCache } from "../store/cache.js";
import { loadGitHubModelConfig, ModelWriteService } from "../store/github-writer.js";

const PORT = Number(process.env.PORT ?? 3000);
const authConfig = loadEntraConfig();
const modelConfig = loadGitHubModelConfig();
const llmConfig = loadLlmConfig();

const authenticator = new EntraAuthenticator(authConfig);
const cache = new RepositoryCache();
const stats = cache.reloadFromDir(modelConfig.localModelDir);
const writer = new ModelWriteService(modelConfig, cache);
const assistant = new EaAssistantService(llmConfig, cache, writer);

function sendJson(
  res: http.ServerResponse,
  status: number,
  payload: unknown,
  extraHeaders: Record<string, string> = {}
): void {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Authorization, Content-Type, mcp-session-id",
    ...extraHeaders,
  });
  res.end(JSON.stringify(payload, null, 2));
}

async function readJsonBody(req: http.IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  if (chunks.length === 0) return {};
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);
  const pathname = url.pathname;

  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Authorization, Content-Type, mcp-session-id",
    });
    return res.end();
  }

  // Public health & OAuth 2.0 Protected Resource Metadata (RFC 9728)
  if (req.method === "GET" && pathname === "/health") {
    return sendJson(res, 200, {
      status: "ok",
      authMode: authConfig.mode,
      writeMode: modelConfig.mode,
      modelDir: modelConfig.localModelDir,
      ...cache.getStats(),
    });
  }

  if (req.method === "GET" && pathname === "/.well-known/oauth-protected-resource") {
    return sendJson(res, 200, authenticator.getProtectedResourceMetadata());
  }

  // User-specific Entra ID authentication for all /api/* and /mcp routes
  let user;
  try {
    user = await authenticator.authenticateRequest(req);
  } catch (err) {
    return sendJson(res, 401, {
      error: "Unauthorized",
      detail: err instanceof Error ? err.message : "Invalid Entra ID token",
    });
  }

  if (!user) {
    return sendJson(
      res,
      401,
      { error: "Unauthorized — Entra ID user bearer token required" },
      {
        "WWW-Authenticate": `Bearer resource_metadata="${authConfig.publicBaseUrl}/.well-known/oauth-protected-resource"`,
      }
    );
  }

  // Remote MCP Endpoint (Streamable HTTP, stateless per request with Entra ID user context)
  if (pathname === "/mcp" && req.method === "POST") {
    try {
      const body = await readJsonBody(req);
      const mcpServer = createEaMcpServer(cache, writer, user);
      const transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: undefined,
      });
      await mcpServer.connect(transport);
      await transport.handleRequest(req, res, body);
      res.on("close", () => {
        transport.close().catch(() => {});
        mcpServer.close().catch(() => {});
      });
      return;
    } catch (err) {
      return sendJson(res, 500, {
        error: "MCP request failed",
        detail: err instanceof Error ? err.message : String(err),
      });
    }
  }

  // REST API Routes
  try {
    if (req.method === "GET" && pathname === "/api/me") {
      return sendJson(res, 200, {
        ...user,
        highest_role: getHighestRole(user),
        permissions: {
          can_view: hasRole(user, "EA.Viewer"),
          can_contribute: hasRole(user, "EA.Contributor"),
          can_approve: hasRole(user, "EA.Architect"),
        },
      });
    }

    if (req.method === "GET" && pathname === "/api/metamodel") {
      return sendJson(res, 200, {
        standard: "ArchiMate 4 (Minimal 1-2-3 Core)",
        elements: ELEMENT_DISPLAY_MAP,
        relationships: RELATIONSHIP_DISPLAY_MAP,
      });
    }

    if (req.method === "GET" && pathname === "/api/elements") {
      const q = url.searchParams.get("q") ?? undefined;
      const type = url.searchParams.get("type") ?? undefined;
      const results = cache.searchElements(q, type);
      return sendJson(res, 200, { count: results.length, items: results });
    }

    if (req.method === "GET" && pathname.startsWith("/api/elements/")) {
      const id = decodeURIComponent(pathname.slice("/api/elements/".length));
      const details = cache.getElementDetails(id);
      if (!details) return sendJson(res, 404, { error: `Element "${id}" not found` });
      return sendJson(res, 200, details);
    }

    if (req.method === "GET" && pathname === "/api/platforms") {
      const platforms = cache.getPlatforms();
      return sendJson(res, 200, { count: platforms.length, items: platforms });
    }

    if (req.method === "GET" && pathname === "/api/platforms/rollups") {
      const rollups = cache.getPlatformRollups();
      return sendJson(res, 200, { count: rollups.length, items: rollups });
    }

    if (req.method === "GET" && pathname === "/api/graph") {
      return sendJson(res, 200, cache.getGraph());
    }

    if (req.method === "GET" && pathname.startsWith("/api/impact/")) {
      const id = decodeURIComponent(pathname.slice("/api/impact/".length));
      const depth = Math.min(Math.max(Number(url.searchParams.get("depth") ?? 2), 1), 5);
      const impact = cache.analyzeImpact(id, depth);
      if (!impact) return sendJson(res, 404, { error: `Element "${id}" not found` });
      return sendJson(res, 200, impact);
    }

    if (req.method === "GET" && pathname === "/api/risks/eol") {
      const risks = cache.findEolRisks();
      return sendJson(res, 200, { count: risks.length, items: risks });
    }

    // Portfolio, Capability Heatmap, Integration Catalog & CSV Export/Import
    if (req.method === "GET" && pathname === "/api/analytics/capabilities") {
      const items = cache.getCapabilityHeatmap();
      return sendJson(res, 200, { count: items.length, items });
    }

    if (req.method === "GET" && pathname === "/api/analytics/integrations") {
      const items = cache.getIntegrationCatalog();
      return sendJson(res, 200, { count: items.length, items });
    }

    if (req.method === "GET" && pathname === "/api/analytics/portfolio") {
      return sendJson(res, 200, cache.getPortfolioAnalytics());
    }

    if (req.method === "GET" && pathname === "/api/export/csv") {
      const type = url.searchParams.get("type") ?? undefined;
      const csv = cache.exportCsv(type);
      res.writeHead(200, {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="ea-portfolio-export.csv"',
        "Access-Control-Allow-Origin": "*",
      });
      return res.end(csv);
    }

    if (req.method === "POST" && pathname === "/api/import/csv") {
      if (!hasRole(user, "EA.Architect")) {
        return sendJson(res, 403, { error: "Forbidden — EA.Architect role required for bulk CSV import" });
      }
      const body = (await readJsonBody(req)) as { csv?: string };
      if (!body.csv) return sendJson(res, 400, { error: "Field 'csv' is required" });
      const result = await writer.importCsv(user, body.csv);
      return sendJson(res, result.validationErrors ? 422 : 201, result);
    }

    if (req.method === "POST" && /^\/api\/elements\/[^/]+\/verify$/.test(pathname)) {
      if (!hasRole(user, "EA.Contributor")) {
        return sendJson(res, 403, { error: "Forbidden — EA.Contributor role required to renew Quality Seals" });
      }
      const id = decodeURIComponent(pathname.split("/")[3]);
      const verified = await writer.verifyElement(id, user);
      return sendJson(res, 200, verified);
    }

    // Proposals (Confidence-Gated Auto-Merge / Human Review Queue)
    if (req.method === "GET" && pathname === "/api/proposals") {
      const items = writer.listProposals();
      return sendJson(res, 200, { count: items.length, items });
    }

    if (req.method === "POST" && pathname === "/api/proposals") {
      if (!hasRole(user, "EA.Contributor")) {
        return sendJson(res, 403, { error: "Forbidden — EA.Contributor role required to submit proposals" });
      }
      const body = (await readJsonBody(req)) as Parameters<typeof writer.submitChangeProposal>[1];
      const result = await writer.submitChangeProposal(user, body);
      return sendJson(res, result.validationErrors ? 422 : 201, result);
    }

    if (req.method === "POST" && /^\/api\/proposals\/[^/]+\/approve$/.test(pathname)) {
      if (!hasRole(user, "EA.Architect")) {
        return sendJson(res, 403, { error: "Forbidden — EA.Architect role required to approve proposals" });
      }
      const id = decodeURIComponent(pathname.split("/")[3]);
      const updated = writer.approveLocalProposal(id, user);
      return sendJson(res, 200, updated);
    }

    if (req.method === "POST" && /^\/api\/proposals\/[^/]+\/reject$/.test(pathname)) {
      if (!hasRole(user, "EA.Architect")) {
        return sendJson(res, 403, { error: "Forbidden — EA.Architect role required to reject proposals" });
      }
      const id = decodeURIComponent(pathname.split("/")[3]);
      const updated = writer.rejectLocalProposal(id);
      return sendJson(res, 200, updated);
    }

    // Target-State Scenario Clones
    if (req.method === "GET" && pathname === "/api/scenarios") {
      const items = writer.listScenarios();
      return sendJson(res, 200, { count: items.length, items });
    }

    if (req.method === "POST" && pathname === "/api/scenarios") {
      if (!hasRole(user, "EA.Contributor")) {
        return sendJson(res, 403, { error: "Forbidden — EA.Contributor role required to create Target-State clones" });
      }
      const body = (await readJsonBody(req)) as {
        name?: string;
        scope_platform_ids?: string[];
      };
      if (!body.name) return sendJson(res, 400, { error: "Scenario 'name' is required" });
      const created = await writer.createScenarioClone(
        user,
        body.name,
        body.scope_platform_ids ?? []
      );
      return sendJson(res, 201, created);
    }

    if (req.method === "GET" && /^\/api\/scenarios\/[^/]+\/diff$/.test(pathname)) {
      const id = decodeURIComponent(pathname.split("/")[3]);
      const diff = writer.getScenarioDiff(id);
      if (!diff) return sendJson(res, 404, { error: `Scenario "${id}" not found` });
      return sendJson(res, 200, diff);
    }

    if (req.method === "POST" && pathname === "/api/assistant") {
      const body = (await readJsonBody(req)) as {
        messages?: Array<{ role: "user" | "assistant"; content: string }>;
      };
      if (!Array.isArray(body.messages) || body.messages.length === 0) {
        return sendJson(res, 400, { error: "Field 'messages' must be a non-empty array" });
      }
      const response = await assistant.chat(user, body.messages);
      return sendJson(res, 200, response);
    }

    if (req.method === "POST" && pathname === "/api/reports/generate") {
      const body = (await readJsonBody(req)) as { prompt?: string };
      const prompt =
        body.prompt?.trim() ||
        "Executive CIO summary of platforms, application rationalization (TIME), and EOL risks";
      const report = await assistant.generateReport(user, prompt);
      return sendJson(res, 200, report);
    }

    if (req.method === "POST" && pathname === "/api/reload") {
      if (!hasRole(user, "EA.Architect")) {
        return sendJson(res, 403, { error: "Forbidden — EA.Architect role required to reload cache" });
      }
      const refreshed = cache.reloadFromDir(modelConfig.localModelDir);
      return sendJson(res, 200, { reloaded: true, triggered_by: user.upn, ...refreshed });
    }

    return sendJson(res, 404, { error: "Not found" });
  } catch (err) {
    return sendJson(res, 400, {
      error: "Request failed",
      detail: err instanceof Error ? err.message : String(err),
    });
  }
});

server.listen(PORT, () => {
  console.log(
    `EA Repository Core API & Remote MCP listening on http://0.0.0.0:${PORT} [auth=${authConfig.mode}, write=${modelConfig.mode}] (loaded ${stats.elements} elements, ${stats.relationships} relationships)`
  );
});
