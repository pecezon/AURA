import { DefaultAzureCredential, ManagedIdentityCredential } from "@azure/identity";
import { SecretClient } from "@azure/keyvault-secrets";

export interface SecretReader {
  getSecret(secretName: string): Promise<{ value?: string }>;
}

const KEY_VAULT_SECRET_MAP: ReadonlyArray<{
  secretName: string;
  envVars: ReadonlyArray<string>;
}> = [
  { secretName: "database-url", envVars: ["DATABASE_URL", "DIRECT_URL"] },
  { secretName: "supabase-service-role-key", envVars: ["SUPABASE_SERVICE_ROLE_KEY"] },
  { secretName: "openai-api-key", envVars: ["OPENAI_API_KEY"] },
  { secretName: "azure-storage-conn", envVars: ["AZURE_STORAGE_CONNECTION_STRING"] },
];

function createDefaultSecretClient(vaultUri: string, clientId?: string): SecretReader {
  const credential = clientId
    ? new ManagedIdentityCredential({ clientId })
    : new DefaultAzureCredential();
  return new SecretClient(vaultUri, credential);
}

/**
 * Resolves runtime secrets directly from Azure Key Vault at startup using the
 * Container App's User-Assigned Managed Identity (Key Vault Secrets User RBAC).
 *
 * When KEY_VAULT_URI is not set (local dev, CI tests, or pre-Key-Vault rollout),
 * this function is a safe no-op and the app uses existing process.env / .env values.
 */
export async function loadKeyVaultSecrets(
  clientFactory: (vaultUri: string, clientId?: string) => SecretReader = createDefaultSecretClient
): Promise<{ loaded: boolean; count: number }> {
  const vaultUri = process.env.KEY_VAULT_URI?.trim();
  if (!vaultUri) {
    return { loaded: false, count: 0 };
  }

  const clientId = process.env.AZURE_CLIENT_ID?.trim() || undefined;
  const client = clientFactory(vaultUri, clientId);

  const results = await Promise.all(
    KEY_VAULT_SECRET_MAP.map(async ({ secretName, envVars }) => {
      const secret = await client.getSecret(secretName);
      if (!secret.value) {
        throw new Error(`Azure Key Vault secret "${secretName}" returned an empty value.`);
      }
      return { envVars, value: secret.value };
    })
  );

  for (const { envVars, value } of results) {
    for (const envVar of envVars) {
      process.env[envVar] = value;
    }
  }

  console.log(
    `[KeyVault] Loaded ${results.length} runtime secrets from Azure Key Vault via ${
      clientId ? "User-Assigned Managed Identity" : "DefaultAzureCredential"
    }.`
  );

  return { loaded: true, count: results.length };
}
