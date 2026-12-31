terraform {
  required_version = ">= 1.5.0"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
  }
}

provider "aws" {
  region = var.aws_region
}

# 1. AWS S3 Bucket for Task Attachments & Assets
resource "aws_s3_bucket" "task_attachments" {
  bucket        = "${var.environment}-flux-attachments-${var.aws_region}"
  force_destroy = false

  tags = {
    Environment = var.environment
    Project     = "FluxAgile"
    ManagedBy   = "Terraform"
  }
}

# S3 CORS Policy for Direct Web Client Presigned Uploads
resource "aws_s3_bucket_cors_configuration" "task_attachments_cors" {
  bucket = aws_s3_bucket.task_attachments.id

  cors_rule {
    allowed_headers = ["*"]
    allowed_methods = ["PUT", "POST", "GET", "HEAD"]
    allowed_origins = ["*"]
    expose_headers  = ["ETag"]
    max_age_seconds = 3000
  }
}

# Block Public Access (Presigned URLs ensure secure ephemeral access)
resource "aws_s3_bucket_public_access_block" "attachments_block" {
  bucket = aws_s3_bucket.task_attachments.id

  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

# 2. Amazon RDS PostgreSQL Free-Tier Instance
resource "aws_db_instance" "postgres" {
  identifier             = "flux-postgres-db"
  engine                 = "postgres"
  engine_version         = "16.1"
  instance_class         = "db.t4g.micro" # AWS Free-Tier eligible
  allocated_storage      = 20
  max_allocated_storage  = 50
  storage_type           = "gp3"
  db_name                = "agile_task_manager"
  username               = var.db_username
  password               = var.db_password
  publicly_accessible    = false
  backup_retention_period   = var.environment == "prod" ? 7 : 1
  skip_final_snapshot       = var.environment != "prod"
  final_snapshot_identifier = "flux-postgres-${var.environment}-final"
  deletion_protection       = var.environment == "prod"

  tags = {
    Environment = var.environment
    Project     = "FluxAgile"
  }
}

# 3. AWS ECS Cluster Definition for Containerized API Execution
resource "aws_ecs_cluster" "flux_cluster" {
  name = "flux-microservices-${var.environment}"

  setting {
    name  = "containerInsights"
    value = "enabled"
  }
}
