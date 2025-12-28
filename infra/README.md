# Deployment (AWS) – skeleton

This folder contains **deployment blueprints** you can adapt for your environment.

## Recommended production shape

- **Web**: static SPA built from `web/` served behind **CloudFront** (or ALB) with HTTPS + HSTS.
- **API**: containerized `api/` running on **ECS (Fargate)** behind an **Application Load Balancer**.
- **DB**: **RDS PostgreSQL** (with backups, encryption, multi-AZ).
- **Webhooks**: either route to API (`/api/stripe/webhook`) or use **Lambda** + SQS to decouple spikes.
- **Secrets**: **SSM Parameter Store** or **Secrets Manager** (never bake into images).

## What’s included here

- `aws/ecs/`: example ECS task definitions and notes.
- `aws/lambda/`: placeholder for a webhook consumer (optional).

## Observability

- **Metrics**: CloudWatch + ALB metrics.
- **Error tracking**: Sentry (recommended) or CloudWatch Logs Insights.
- **Uptime**: Route53 health checks or an external monitor.

