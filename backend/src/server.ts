import "dotenv/config";
import { loadKeyVaultSecrets } from "./config/keyvault";

async function bootstrap(): Promise<void> {
  // Fetch runtime secrets from Azure Key Vault (when KEY_VAULT_URI is configured)
  // BEFORE importing ./app, which initializes Prisma, Supabase, and OpenAI clients.
  await loadKeyVaultSecrets();

  const { default: app } = await import("./app");
  const PORT = process.env.PORT || 4000;

  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error("Fatal error during server startup:", err);
  process.exit(1);
});
