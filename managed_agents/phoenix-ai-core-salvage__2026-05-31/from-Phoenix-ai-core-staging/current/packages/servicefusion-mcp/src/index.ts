import { Server } from '@modelcontextprotocol/sdk/server';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types';
import { zodToJsonSchema } from 'zod-to-json-schema';
import { createLogger } from '@phoenix/shared';
import { getClient } from './client.js';
import { createAllTools, getToolByName } from './tools/index.js';

// Re-export for use by other packages
export { getClient, ServiceFusionClient, resetClient } from './client.js';
export type { Environment, RequestOptions } from './client.js';

const logger = createLogger('servicefusion-mcp');

async function main() {
  logger.info('Starting Service Fusion MCP Server...');

  const stClient = getClient();
  await stClient.initialize();
  logger.info({ tenantId: stClient.tenantId }, 'Service Fusion client initialized');

  const tools = createAllTools(stClient);
  logger.info({ toolCount: tools.length }, 'Tools registered');

  const server = new Server(
    { name: 'servicefusion-mcp', version: '1.0.0' },
    { capabilities: { tools: {} } }
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: tools.map((t) => ({
      name: t.name,
      description: t.description,
      inputSchema: zodToJsonSchema(t.inputSchema),
    })),
  }));

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: args } = request.params;
    const tool = getToolByName(tools, name);

    if (!tool) {
      return { content: [{ type: 'text', text: `Unknown tool: ${name}` }], isError: true };
    }

    try {
      const validated = tool.inputSchema.parse(args);
      const result = await tool.handler(validated);
      return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      return { content: [{ type: 'text', text: `Error: ${msg}` }], isError: true };
    }
  });

  const transport = new StdioServerTransport();
  await server.connect(transport);
  logger.info('Service Fusion MCP Server running');
}

// Only run main() when executed directly, not when imported
const isMainModule = import.meta.url === `file://${process.argv[1]}` ||
                     process.argv[1]?.endsWith('servicefusion-mcp');

if (isMainModule) {
  main().catch((e) => {
    console.error('Service Fusion MCP Server fatal error:', e);
    process.exit(1);
  });
}

// Export for programmatic use
export { main as startServer };
