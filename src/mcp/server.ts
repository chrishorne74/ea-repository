import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { RepositoryCache } from "../store/cache.js";
import { loadGitHubModelConfig, ModelWriteService } from "../store/github-writer.js";
import { createEaMcpServer } from "./factory.js";

const modelConfig = loadGitHubModelConfig();
const cache = new RepositoryCache();
cache.reloadFromDir(modelConfig.localModelDir);
const writer = new ModelWriteService(modelConfig, cache);

const localUser = {
  oid: "stdio-local-user",
  upn: process.env.DEV_USER_UPN ?? "local.architect@corp",
  name: "Local Stdio User",
  roles: ["EA.Viewer", "EA.Contributor", "EA.Architect"],
  scopes: ["EA.Read", "EA.Write"],
};

async function main() {
  const server = createEaMcpServer(cache, writer, localUser);
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error("MCP server fatal error:", err);
  process.exit(1);
});
