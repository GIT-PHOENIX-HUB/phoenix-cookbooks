import { DefaultAzureCredential } from '@azure/identity';
import { SecretClient } from '@azure/keyvault-secrets';

export type STEnvironment = 'production' | 'integration';

export interface STSecrets {
  clientId: string;
  clientSecret: string;
  appKey: string;
  tenantId: string;
}

const defaultVault = process.env.AZURE_KEY_VAULT_URI || 'https://phoenixaaivault.vault.azure.net/';

async function fetchSecret(secretName: string, vaultUri: string): Promise<string> {
  const credential = new DefaultAzureCredential();
  const client = new SecretClient(vaultUri, credential);
  const secret = await client.getSecret(secretName);
  if (!secret.value) {
    throw new Error(`Secret ${secretName} is empty or missing`);
  }
  return secret.value;
}

export async function loadSecrets(vaultUri: string = defaultVault): Promise<STSecrets> {
  const env = process.env.SERVICEFUSION_ENV === 'production' ? 'production' : 'integration';
  const envClientId =
    process.env.SERVICEFUSION_CLIENT_ID ||
    process.env[`SERVICEFUSION_CLIENT_ID_${env.toUpperCase()}`] ||
    process.env.PHOENIX_COMMAND_CLIENT_ID ||
    process.env[`PHOENIX_COMMAND_CLIENT_ID_${env.toUpperCase()}`];
  const envClientSecret =
    process.env.SERVICEFUSION_CLIENT_SECRET ||
    process.env[`SERVICEFUSION_CLIENT_SECRET_${env.toUpperCase()}`] ||
    process.env.PHOENIX_COMMAND_CLIENT_SECRET ||
    process.env[`PHOENIX_COMMAND_CLIENT_SECRET_${env.toUpperCase()}`];
  const envAppKey =
    process.env.SERVICEFUSION_APP_KEY ||
    process.env[`SERVICEFUSION_APP_KEY_${env.toUpperCase()}`] ||
    process.env.PHOENIX_COMMAND_APP_KEY ||
    process.env[`PHOENIX_COMMAND_APP_KEY_${env.toUpperCase()}`];
  const envTenantId =
    process.env.SERVICEFUSION_TENANT_ID ||
    process.env[`SERVICEFUSION_TENANT_ID_${env.toUpperCase()}`] ||
    process.env.PHOENIX_COMMAND_TENANT_ID ||
    process.env[`PHOENIX_COMMAND_TENANT_ID_${env.toUpperCase()}`];

  const firstSecret = async (names: string[], envFallback: string): Promise<string> => {
    for (const name of names) {
      try {
        const value = await fetchSecret(name, vaultUri);
        if (value) return value.trim();
      } catch {
        // continue
      }
    }
    return envFallback || '';
  };

  const nameSets =
    env === 'production'
      ? {
          clientId: ['SERVICEFUSION-CORE-CLIENT-ID', 'ServiceFusion-ClientId', 'PhoenixAiCommandClientId'],
          clientSecret: ['SERVICEFUSION-CORE-SECRET', 'ServiceFusion-ClientSecret-2025-11', 'PhoenixAiCommandSecret'],
          appKey: ['SERVICEFUSION-CORE-APP-KEY', 'ServiceFusion-AppKey', 'PhoenixAiCommandAppKey'],
          tenantId: ['SERVICEFUSION-TENANT-ID', 'ServiceFusion-TenantId', 'PhoenixAiCommandTenantId'],
        }
      : {
          clientId: [
            'SERVICEFUSION-CORE-CLIENT-ID-INTEGRATION',
            'ServiceFusion-ClientId-Integration',
            'PhoenixAiCommandClientIdIntegration',
            'SERVICEFUSION-CORE-CLIENT-ID',
            'ServiceFusion-ClientId',
            'PhoenixAiCommandClientId',
          ],
          clientSecret: [
            'SERVICEFUSION-CORE-SECRET-INTEGRATION',
            'ServiceFusion-ClientSecret-Integration',
            'PhoenixAiCommandSecretIntegration',
            'SERVICEFUSION-CORE-SECRET',
            'ServiceFusion-ClientSecret-2025-11',
            'PhoenixAiCommandSecret',
          ],
          appKey: [
            'SERVICEFUSION-CORE-APP-KEY-INTEGRATION',
            'ServiceFusion-AppKey-Integration',
            'PhoenixAiCommandAppKeyIntegration',
            'SERVICEFUSION-CORE-APP-KEY',
            'ServiceFusion-AppKey',
            'PhoenixAiCommandAppKey',
          ],
          tenantId: [
            'SERVICEFUSION-TENANT-ID-INTEGRATION',
            'ServiceFusion-TenantId-Integration',
            'PhoenixAiCommandTenantIdIntegration',
            'SERVICEFUSION-TENANT-ID',
            'ServiceFusion-TenantId',
            'PhoenixAiCommandTenantId',
          ],
        };

  const [clientId, clientSecret, appKey, tenantId] = await Promise.all([
    firstSecret(nameSets.clientId, envClientId || ''),
    firstSecret(nameSets.clientSecret, envClientSecret || ''),
    firstSecret(nameSets.appKey, envAppKey || ''),
    firstSecret(nameSets.tenantId, envTenantId || ''),
  ]);

  return { clientId, clientSecret, appKey, tenantId };
}

export function getAuthUrl(env: STEnvironment): string {
  return env === 'production'
    ? 'https://auth.servicefusion.io/connect/token'
    : 'https://auth-integration.servicefusion.io/connect/token';
}

export function getApiBase(env: STEnvironment): string {
  return env === 'production'
    ? 'https://api.servicefusion.io'
    : 'https://api-integration.servicefusion.io';
}

export async function getAccessToken(env: STEnvironment, secrets: STSecrets): Promise<string> {
  const response = await fetch(getAuthUrl(env), {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'client_credentials',
      client_id: secrets.clientId,
      client_secret: secrets.clientSecret,
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Auth failed: ${response.status} - ${errorText}`);
  }

  const data = (await response.json()) as { access_token: string };
  return data.access_token;
}

export async function stPost<T>(env: STEnvironment, token: string, secrets: STSecrets, path: string, body: unknown): Promise<T> {
  const response = await fetch(`${getApiBase(env)}${path}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'ST-App-Key': secrets.appKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`API ${response.status}: ${errorText}`);
  }

  return response.json() as Promise<T>;
}

export async function stGet<T>(env: STEnvironment, token: string, secrets: STSecrets, path: string, params?: Record<string, string>): Promise<T> {
  const url = new URL(`${getApiBase(env)}${path}`);
  if (params) {
    for (const [key, value] of Object.entries(params)) {
      url.searchParams.set(key, value);
    }
  }

  const response = await fetch(url, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
      'ST-App-Key': secrets.appKey,
    },
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`API ${response.status}: ${errorText}`);
  }

  return response.json() as Promise<T>;
}
