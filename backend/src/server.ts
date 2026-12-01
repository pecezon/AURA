import "dotenv/config";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { loadKeyVaultSecrets } from "./config/keyvault";

// Runs inside Azure (covered by the AllowAzureServices firewall rule), so the DB never needs a public firewall opening for migrations.
function runMigrations(): void {
  const prismaBin = path.resolve(__dirname, "../node_modules/.bin/prisma");
  console.log("[Migrations] Running prisma migrate deploy...");
  execFileSync(prismaBin, ["migrate", "deploy"], { stdio: "inherit", env: process.env });
}

async function bootstrap(): Promise<void> {
  // Fetch runtime secrets from Azure Key Vault (when KEY_VAULT_URI is configured)
  // BEFORE importing ./app, which initializes Prisma, Supabase, and OpenAI clients.
  await loadKeyVaultSecrets();

  if (process.env.RUN_MIGRATIONS === "true") {
    runMigrations();
  }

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
