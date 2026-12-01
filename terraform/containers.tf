# 1. Workspace to aggregate container logs
resource "azurerm_log_analytics_workspace" "logs" {
  name                = "log-aura-${random_string.storage_suffix.result}"
  location            = azurerm_resource_group.rg.location
  resource_group_name = azurerm_resource_group.rg.name
  sku                 = "PerGB2018"
  retention_in_days   = 30
}

# 2. Shared Container App Environment
resource "azurerm_container_app_environment" "env" {
  name                       = "cae-aura-${random_string.storage_suffix.result}"
  location                   = azurerm_resource_group.rg.location
  resource_group_name        = azurerm_resource_group.rg.name
  log_analytics_workspace_id = azurerm_log_analytics_workspace.logs.id
}

# ==========================================
# 3. SERVICE 2: BACKEND (Node.js + Express + Prisma)
# ==========================================
resource "azurerm_container_app" "backend" {
  name                         = "aura-backend"
  container_app_environment_id = azurerm_container_app_environment.env.id
  resource_group_name          = azurerm_resource_group.rg.name
  revision_mode                = "Single"

  identity {
    type         = "UserAssigned"
    identity_ids = [azurerm_user_assigned_identity.backend.id]
  }

  # Connection to private ACR registry
  registry {
    server               = azurerm_container_registry.acr.login_server
    username             = azurerm_container_registry.acr.admin_username
    password_secret_name = "acr-password"
  }

  secret {
    name  = "acr-password"
    value = azurerm_container_registry.acr.admin_password
  }

  # Ensure RBAC and all Key Vault secrets exist before the Container App boots
  # and resolves them at runtime via Managed Identity.
  depends_on = [
    azurerm_role_assignment.backend_kv_user,
    azurerm_key_vault_secret.database_url,
    azurerm_key_vault_secret.supabase_service_role_key,
    azurerm_key_vault_secret.openai_api_key,
    azurerm_key_vault_secret.azure_storage_conn,
  ]

  # Backend network ingress configuration
  ingress {
    external_enabled = true # Expose API via public HTTPS
    target_port      = 4000 # Express application port
    transport        = "auto"

    traffic_weight {
      percentage      = 100
      latest_revision = true
    }
  }

  template {
    # Cost optimization: Scale to 0 when there is no traffic
    min_replicas = 0
    max_replicas = 2

    container {
      name   = "aura-backend"
      image  = "${azurerm_container_registry.acr.login_server}/aura-backend:latest"
      cpu    = 0.5
      memory = "1Gi"

      env {
        name  = "PORT"
        value = "4000"
      }
      env {
        name  = "NODE_ENV"
        value = "production"
      }
      # Runtime Azure Key Vault resolution via User-Assigned Managed Identity.
      # ACA Express does not support platform key_vault_secret_id references
      # (ExpressKeyVaultSecretsNotSupported), so the Node.js backend fetches
      # database-url, supabase-service-role-key, openai-api-key, and
      # azure-storage-conn directly from Key Vault on startup using
      # @azure/identity + @azure/keyvault-secrets (Key Vault Secrets User RBAC).
      env {
        name  = "KEY_VAULT_URI"
        value = azurerm_key_vault.kv.vault_uri
      }
      env {
        name  = "AZURE_CLIENT_ID"
        value = azurerm_user_assigned_identity.backend.client_id
      }
      # Apply pending Prisma migrations on startup from inside Azure (allowed by AllowAzureServices),
      # so the PostgreSQL firewall never has to be opened to the internet for schema changes.
      env {
        name  = "RUN_MIGRATIONS"
        value = "true"
      }
      env {
        name  = "SUPABASE_URL"
        value = var.supabase_url
      }
      env {
        name  = "AZURE_STORAGE_CONTAINER"
        value = azurerm_storage_container.assets.name
      }
    }
  }

  # GitHub Actions (deploy.yml) manages rolling image tags on every push to main.
  # Ignore image drift so terraform apply never rolls the container back to an old tag.
  lifecycle {
    ignore_changes = [template[0].container[0].image]
  }
}

# ==========================================
# 4. SERVICE 1: FRONTEND (React SPA + Nginx)
# ==========================================
resource "azurerm_container_app" "frontend" {
  name                         = "aura-frontend"
  container_app_environment_id = azurerm_container_app_environment.env.id
  resource_group_name          = azurerm_resource_group.rg.name
  revision_mode                = "Single"

  registry {
    server               = azurerm_container_registry.acr.login_server
    username             = azurerm_container_registry.acr.admin_username
    password_secret_name = "acr-password"
  }

  secret {
    name  = "acr-password"
    value = azurerm_container_registry.acr.admin_password
  }

  ingress {
    external_enabled = true # Public URL for end users
    target_port      = 80   # Internal Nginx port
    transport        = "auto"

    traffic_weight {
      percentage      = 100
      latest_revision = true
    }
  }

  template {
    min_replicas = 0
    max_replicas = 2

    container {
      name   = "aura-frontend"
      image  = "${azurerm_container_registry.acr.login_server}/aura-frontend:latest"
      cpu    = 0.25
      memory = "0.5Gi"
    }
  }

  # GitHub Actions (deploy.yml) builds and deploys aura-frontend with live Azure URLs.
  # Ignore image drift so terraform apply never reverts to an outdated image with localhost URLs.
  lifecycle {
    ignore_changes = [template[0].container[0].image]
  }
}
