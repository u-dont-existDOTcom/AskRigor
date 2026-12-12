import type { AddressInfo } from "node:net";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair } from "jose";
import { createJwtOAuthResourceServer } from "../../apps/research-mcp/src/oauth-resource-server.js";
import { createAskRigorHttpServer, type AskRigorHttpServerOptions } from "../../apps/research-mcp/src/server.js";

export async function signedResearchClients(options: AskRigorHttpServerOptions, subjects: string[]) {
  const issuer = new URL("https://identity.synthetic.invalid/");
  const resource = new URL("https://research.synthetic.invalid/mcp");
  const clientId = "synthetic-concurrent-research";
  const { publicKey, privateKey } = await generateKeyPair("RS256");
  const oauth = createJwtOAuthResourceServer({ resourceUrl: resource, issuerUrl: issuer, allowedClientIds: [clientId],
    jwks: createLocalJWKSet({ keys: [await exportJWK(publicKey)] }) });
  const listener = createAskRigorHttpServer({ ...options, publicServerEnabled: true, oauthResourceServer: oauth });
  await new Promise<void>(resolve => listener.listen(0, "127.0.0.1", resolve));
  const endpoint = new URL("http://127.0.0.1:" + (listener.address() as AddressInfo).port + "/mcp");
  const clients = subjects.map(() => new Client({ name: clientId, version: "1" }));
  async function close() {
    await Promise.all(clients.map(c => c.close()));
    await new Promise<void>((resolve, reject) => listener.close(error => error ? reject(error) : resolve()));
  }
  try {
    for (const [i, subject] of subjects.entries()) {
      const token = await new SignJWT({ sub: subject, client_id: clientId, scope: "research:use" })
        .setProtectedHeader({ alg: "RS256" }).setIssuer(issuer.href).setAudience(resource.href).setExpirationTime("5m").sign(privateKey);
      await clients[i]!.connect(new StreamableHTTPClientTransport(endpoint, { requestInit: { headers: { authorization: "Bearer " + token } } }));
    }
    return { clients, close };
  } catch (error) {
    await close();
    throw error;
  }
}
