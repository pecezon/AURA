# ==========================================
# AZURE KEY VAULT + MANAGED IDENTITY + RBAC
# ==========================================

data "azurerm_client_config" "current" {}

# 1. User-Assigned Managed Identity for aura-backend
# Using a User-Assigned identity allows assigning Key Vault RBAC BEFORE the Container App starts
resource "azurerm_user_assigned_identity" "backend" {
  name                = "id-aura-backend-${random_string.storage_suffix.result}"
  location            = azurerm_resource_group.rg.location
  resource_group_name = azurerm_resource_group.rg.name

  tags = {
    Environment = var.environment
    Service     = "Identity"
    ManagedBy   = "Terraform"
  }
}

# 2. Azure Key Vault with RBAC authorization model (least privilege)
resource "azurerm_key_vault" "kv" {
  name                        = "kv-aura-${random_string.storage_suffix.result}"
  location                    = azurerm_resource_group.rg.location
  resource_group_name         = azurerm_resource_group.rg.name
  tenant_id                   = data.azurerm_client_config.current.tenant_id
  sku_name                    = "standard"
  enable_rbac_authorization   = true
  soft_delete_retention_days  = 7
  purge_protection_enabled    = false # Set to true for strict production compliance

  tags = {
    Environment = var.environment
    Service     = "SecretsManagement"
    ManagedBy   = "Terraform"
  }
}

# 3. RBAC: Current Terraform operator gets Key Vault Secrets Officer (management plane)
resource "azurerm_role_assignment" "terraform_kv_officer" {
  scope                = azurerm_key_vault.kv.id
  role_definition_name = "Key Vault Secrets Officer"
  principal_id         = data.azurerm_client_config.current.object_id
}

# 4. RBAC: Backend Managed Identity gets Key Vault Secrets User (read-only data plane)
resource "azurerm_role_assignment" "backend_kv_user" {
  scope                = azurerm_key_vault.kv.id
  role_definition_name = "Key Vault Secrets User"
  principal_id         = azurerm_user_assigned_identity.backend.principal_id
}

# 5. Store runtime backend secrets centrally in Azure Key Vault
locals {
  postgres_connection_url = "postgresql://${azurerm_postgresql_flexible_server.postgres.administrator_login}:${var.db_password}@${azurerm_postgresql_flexible_server.postgres.fqdn}:5432/${azurerm_postgresql_flexible_server_database.db.name}?sslmode=require"
}

resource "azurerm_key_vault_secret" "database_url" {
  name         = "database-url"
  value        = local.postgres_connection_url
  key_vault_id = azurerm_key_vault.kv.id
  depends_on   = [azurerm_role_assignment.terraform_kv_officer]
}

resource "azurerm_key_vault_secret" "supabase_service_role_key" {
  name         = "supabase-service-role-key"
  value        = var.supabase_service_role_key
  key_vault_id = azurerm_key_vault.kv.id
  depends_on   = [azurerm_role_assignment.terraform_kv_officer]
}

resource "azurerm_key_vault_secret" "openai_api_key" {
  name         = "openai-api-key"
  value        = var.openai_api_key
  key_vault_id = azurerm_key_vault.kv.id
  depends_on   = [azurerm_role_assignment.terraform_kv_officer]
}

resource "azurerm_key_vault_secret" "azure_storage_conn" {
  name         = "azure-storage-conn"
  value        = azurerm_storage_account.storage.primary_connection_string
  key_vault_id = azurerm_key_vault.kv.id
  depends_on   = [azurerm_role_assignment.terraform_kv_officer]
}
