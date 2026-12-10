# Cloud Architecture Outline: QuickTask API

**Workload:** a small web app + REST API (task manager) used by a few thousand users.
**Cloud:** AWS (generic equivalents for Azure/GCP are listed in section 7).
**Goals:** secure by default, highly available, cheap at low traffic, easy to scale.

## 1. Architecture at a Glance

```
Users → Route 53 (DNS) → CloudFront (CDN) + WAF
                              ├── /static/*  → S3 (frontend bucket)
                              └── /api/*     → Application Load Balancer (public subnets)
                                                    └── ECS Fargate tasks (private subnets, 2+ AZs)
                                                          ├── RDS PostgreSQL (data subnets, Multi-AZ)
                                                          ├── S3 (user uploads, via VPC endpoint)
                                                          └── Secrets Manager / SSM Parameter Store
Identity: Cognito (end users) + IAM roles (services)
Observability: CloudWatch Logs, Metrics, Alarms, X-Ray
```

## 2. Compute

| Concern | Choice | Why |
|---|---|---|
| API runtime | **ECS on Fargate** (containers, ARM64/Graviton) | No servers to patch; cheaper ARM; same CPU architecture as an Apple M1 build |
| Scaling | Service Auto Scaling on CPU 60% and ALB requests per target | Scale out in minutes, scale in when idle |
| Min / max tasks | 2 / 10 | 2 tasks across 2 AZs = no single point of failure |
| Deploys | Rolling deployment behind ALB health checks (`/health`) | Zero downtime |
| Image registry | Amazon ECR with scan-on-push | Vulnerability scanning |
| Background jobs (optional) | SQS queue + a second Fargate service | Decouples slow work from requests |

## 3. Storage

| Data | Service | Notes |
|---|---|---|
| Relational data (users, tasks) | **RDS PostgreSQL**, Multi-AZ | Automated backups (7 to 14 days), encryption at rest with KMS |
| Static frontend | **S3** + CloudFront | Origin access control, bucket is never public |
| User uploads | **S3** (separate bucket) | Versioning on, lifecycle to Infrequent Access after 30 days |
| Cache (optional) | ElastiCache Redis | Sessions, hot reads, rate limiting |
| Secrets | Secrets Manager | DB credentials rotated automatically |

## 4. Networking

- **VPC** `10.0.0.0/16` across **2 Availability Zones**.
- **Public subnets:** ALB and NAT gateway only.
- **Private app subnets:** Fargate tasks. No public IPs.
- **Private data subnets:** RDS / Redis. No route to the internet.
- **Security groups (least privilege, chained):**
  - ALB SG: inbound 443 from CloudFront prefix list
  - App SG: inbound 3000 from ALB SG only
  - DB SG: inbound 5432 from App SG only
- **VPC endpoints** for S3, ECR, CloudWatch, and Secrets Manager keep traffic off the public internet and cut NAT cost.
- **Edge:** CloudFront terminates TLS (ACM certificate), AWS WAF adds rate limiting and OWASP managed rules, Route 53 handles DNS.

## 5. Identity and Access

| Layer | Mechanism |
|---|---|
| End users | **Amazon Cognito** user pool (sign-up, login, MFA, JWT tokens). The API validates the JWT and checks roles (`user`, `admin`). |
| Services | **IAM task role** per service with only the permissions it needs (e.g. read one S3 prefix, read one secret). No access keys in code. |
| Humans / operators | IAM Identity Center (SSO) with MFA, read-only by default, break-glass admin role |
| Pipeline | CI/CD assumes a deploy role through OIDC (no long-lived keys) |
| Data protection | KMS keys for RDS, S3, and Secrets; TLS 1.2+ everywhere |

## 6. Reliability, Security, Cost

- **Availability:** multi-AZ ALB, tasks, and database. Target 99.9%.
- **Backups / DR:** RDS automated backups + PITR; S3 versioning; RPO ≤ 5 min, RTO ≤ 1 hour.
- **Monitoring:** CloudWatch dashboards, alarms on 5xx rate, p95 latency, CPU, DB connections, and storage; alerts go to SNS.
- **Security:** WAF, private subnets, least-privilege IAM, encrypted data, GuardDuty and CloudTrail enabled.
- **Cost levers:** Fargate Spot for non-critical jobs, ARM64, right-sized RDS, S3 lifecycle rules, VPC endpoints. At low traffic the bill is dominated by RDS, ALB, and NAT.

## 7. Cloud Service Equivalents

| Concept | AWS | Azure | GCP |
|---|---|---|---|
| Containers | ECS Fargate | Container Apps | Cloud Run |
| Load balancer | ALB | Application Gateway | Cloud Load Balancing |
| CDN / WAF | CloudFront / WAF | Front Door | Cloud CDN / Armor |
| SQL database | RDS PostgreSQL | Azure DB for PostgreSQL | Cloud SQL |
| Object storage | S3 | Blob Storage | Cloud Storage |
| User identity | Cognito | Entra External ID | Identity Platform |
| Service identity | IAM roles | Managed Identity | Service Accounts |
| Secrets | Secrets Manager | Key Vault | Secret Manager |

## 8. Request Flow

1. User opens `app.example.com`; Route 53 resolves to CloudFront.
2. WAF filters the request; CloudFront serves static files from S3 or forwards `/api/*` to the ALB.
3. The user signs in with Cognito and receives a JWT.
4. The ALB sends the API call to a healthy Fargate task in a private subnet.
5. The task validates the JWT, reads DB credentials via its IAM role, and queries RDS.
6. Logs and metrics flow to CloudWatch; alarms notify the team if anything degrades.

## 9. Local Demo Mapping (the project in this zip)

| Cloud component | Local stand-in |
|---|---|
| Fargate API container | `app/server.js` (Express) / Docker |
| Cognito + JWT | signed bearer tokens (`/auth/login`) with roles |
| RDS / S3 | JSON file in `app/data/` |
| WAF rate limiting | in-memory rate limiter |
| ALB health check | `GET /health` |
| CloudWatch logs | structured JSON logs in the terminal |
| IAM least privilege | role checks (`admin` sees all tasks, `user` sees own) |
