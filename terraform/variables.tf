variable "resource_group_name" {
  description = "Azure Resource Group name"
  type        = string
  default     = "rg-aura-cloud"
}

variable "location" {
  description = "Azure region where all services will be deployed"
  type        = string
  default     = "westus"
}

variable "environment" {
  description = "Deployment environment"
  type        = string
  default     = "prod"
}

variable "db_password" {
  description = "Administrator password for PostgreSQL (provide via terraform.tfvars or TF_VAR_db_password)"
  type        = string
  sensitive   = true
}

variable "allow_dev_firewall" {
  description = "Temporarily open PostgreSQL firewall 0.0.0.0-255.255.255.255 for local dev/migrations (keep false in production)"
  type        = bool
  default     = false
}

variable "supabase_url" {
  description = "Supabase project URL"
  type        = string
  default     = "https://wreyeflwqcinjxsuhpuf.supabase.co"
}

variable "supabase_service_role_key" {
  description = "Supabase Service Role Key for the backend (provide via terraform.tfvars or TF_VAR_supabase_service_role_key)"
  type        = string
  sensitive   = true
}

variable "openai_api_key" {
  description = "OpenAI API Key for AI behavioral scoring (provide via terraform.tfvars or TF_VAR_openai_api_key)"
  type        = string
  sensitive   = true
}
