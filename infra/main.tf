# Conceptual Terraform skeleton for docs/architecture.md (NOT apply-ready; for reading and discussion).
terraform {
  required_providers {
    aws = { source = "hashicorp/aws", version = "~> 5.0" }
  }
}
provider "aws" { region = "ap-south-1" } # Mumbai

variable "name" { default = "quicktask" }

# --- Networking ---
resource "aws_vpc" "main" { cidr_block = "10.0.0.0/16" }
resource "aws_subnet" "public_a" {
  vpc_id            = aws_vpc.main.id
  cidr_block        = "10.0.0.0/24"
  availability_zone = "ap-south-1a"
}
resource "aws_subnet" "public_b" {
  vpc_id            = aws_vpc.main.id
  cidr_block        = "10.0.1.0/24"
  availability_zone = "ap-south-1b"
}
resource "aws_subnet" "app_a" {
  vpc_id            = aws_vpc.main.id
  cidr_block        = "10.0.10.0/24"
  availability_zone = "ap-south-1a"
}
resource "aws_subnet" "app_b" {
  vpc_id            = aws_vpc.main.id
  cidr_block        = "10.0.11.0/24"
  availability_zone = "ap-south-1b"
}
resource "aws_subnet" "data_a" {
  vpc_id            = aws_vpc.main.id
  cidr_block        = "10.0.20.0/24"
  availability_zone = "ap-south-1a"
}
resource "aws_subnet" "data_b" {
  vpc_id            = aws_vpc.main.id
  cidr_block        = "10.0.21.0/24"
  availability_zone = "ap-south-1b"
}

# --- Security groups (chained least privilege) ---
resource "aws_security_group" "alb" { vpc_id = aws_vpc.main.id }
resource "aws_security_group" "app" { vpc_id = aws_vpc.main.id } # ingress 3000 from alb SG only
resource "aws_security_group" "db" { vpc_id = aws_vpc.main.id }  # ingress 5432 from app SG only

# --- Storage ---
resource "aws_s3_bucket" "frontend" { bucket = "${var.name}-frontend" }
resource "aws_s3_bucket" "uploads" { bucket = "${var.name}-uploads" }
resource "aws_db_instance" "pg" {
  engine                      = "postgres"
  instance_class              = "db.t4g.micro"
  allocated_storage           = 20
  multi_az                    = true
  storage_encrypted           = true
  backup_retention_period     = 7
  username                    = "app"
  manage_master_user_password = true
}

# --- Identity ---
resource "aws_cognito_user_pool" "users" {
  name              = "${var.name}-users"
  mfa_configuration = "OPTIONAL"
}
resource "aws_iam_role" "task" {
  name = "${var.name}-task-role"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{ Effect = "Allow", Action = "sts:AssumeRole", Principal = { Service = "ecs-tasks.amazonaws.com" } }]
  })
}

# --- Compute ---
resource "aws_ecs_cluster" "main" { name = var.name }
# Also needed: aws_ecs_task_definition (cpu_architecture = "ARM64"), aws_ecs_service, aws_lb,
# aws_appautoscaling_*, aws_cloudfront_distribution, aws_wafv2_web_acl, aws_cloudwatch_metric_alarm
