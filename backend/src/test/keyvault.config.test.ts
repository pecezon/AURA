import { loadKeyVaultSecrets, SecretReader } from "../config/keyvault";

describe("loadKeyVaultSecrets", () => {
  const savedEnv = { ...process.env };

  beforeEach(() => {
    process.env = { ...savedEnv };
    delete process.env.KEY_VAULT_URI;
    delete process.env.AZURE_CLIENT_ID;
    delete process.env.DATABASE_URL;
    delete process.env.DIRECT_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    delete process.env.OPENAI_API_KEY;
    delete process.env.AZURE_STORAGE_CONNECTION_STRING;
  });

  afterAll(() => {
    process.env = savedEnv;
  });

  it("is a no-op when KEY_VAULT_URI is not set", async () => {
    const factory = jest.fn();
    const result = await loadKeyVaultSecrets(factory);

    expect(result).toEqual({ loaded: false, count: 0 });
    expect(factory).not.toHaveBeenCalled();
  });

  it("loads all 4 secrets from Key Vault and maps database-url to DATABASE_URL and DIRECT_URL", async () => {
    process.env.KEY_VAULT_URI = "https://kv-aura-test.vault.azure.net/";
    process.env.AZURE_CLIENT_ID = "11111111-2222-3333-4444-555555555555";

    const fakeSecrets: Record<string, string> = {
      "database-url": "postgresql://user:pass@host:5432/aura_db?sslmode=require",
      "supabase-service-role-key": "sb-service-role-secret",
      "openai-api-key": "sk-test-openai-key",
      "azure-storage-conn": "DefaultEndpointsProtocol=https;AccountName=staura;AccountKey=abc",
    };

    const mockReader: SecretReader = {
      getSecret: jest.fn(async (name: string) => ({ value: fakeSecrets[name] })),
    };
    const factory = jest.fn(() => mockReader);

    const result = await loadKeyVaultSecrets(factory);

    expect(factory).toHaveBeenCalledWith(
      "https://kv-aura-test.vault.azure.net/",
      "11111111-2222-3333-4444-555555555555"
    );
    expect(result).toEqual({ loaded: true, count: 4 });
    expect(process.env.DATABASE_URL).toBe(fakeSecrets["database-url"]);
    expect(process.env.DIRECT_URL).toBe(fakeSecrets["database-url"]);
    expect(process.env.SUPABASE_SERVICE_ROLE_KEY).toBe(fakeSecrets["supabase-service-role-key"]);
    expect(process.env.OPENAI_API_KEY).toBe(fakeSecrets["openai-api-key"]);
    expect(process.env.AZURE_STORAGE_CONNECTION_STRING).toBe(fakeSecrets["azure-storage-conn"]);
  });

  it("throws if any required Key Vault secret returns an empty value", async () => {
    process.env.KEY_VAULT_URI = "https://kv-aura-test.vault.azure.net/";

    const mockReader: SecretReader = {
      getSecret: jest.fn(async (name: string) => ({
        value: name === "openai-api-key" ? "" : "non-empty-value",
      })),
    };

    await expect(loadKeyVaultSecrets(() => mockReader)).rejects.toThrow(
      'Azure Key Vault secret "openai-api-key" returned an empty value.'
    );
  });
});
