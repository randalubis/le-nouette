# Le Nouette

Cheese-stick preorder micro-business ordering system. Next.js app in `./app`.

Read `docs/product-spec.md` and `docs/technical-spec.md` before non-trivial work — each is a hub linking to topic spokes in `docs/product/` and `docs/technical/`. Check `docs/implementation-status.md` first to see what's actually built vs backlog before assuming spec behavior exists in code.

Persona/subagent workflow, model/effort rules, and handoff protocol live in **`AGENTS.md`** — read it before acting as (or dispatching) a subagent. Use the registered `le-nouette-*` personas (as `agentType` in Workflow scripts too); non-trivial UI/UX changes follow engineer/designer -> reviewer (with Playwright, `.claude/playwright/`) -> docs.

Domain logic lives in `app/src/lib/domain/`.

E2E (`npm run e2e`) uses a local Postgres `le_nouette_e2e` only, never the production Supabase DB; see `docs/technical/dev-workflow.md` §8.

Local dev uses the local database `le_nouette_dev` via `app/.env.development.local` (`npm run dev:db`; see `docs/technical/dev-workflow.md` §5). Never run tooling against `app/.env.local`, which is production.

Run from `./app`: `npm run dev` · `npm test` · `npm run lint` · `npm run build`

**Design system:** any new or changed Founder OS page, component or feature (`/founder`, `/login`, `app/src/components/ui/`, `founder.module.css`) must follow [`docs/technical/founder-os-design-system.md`](docs/technical/founder-os-design-system.md) — read it before writing UI, reuse its components and tokens (no hard-coded colors), and extend it in the same change if you introduce a new pattern.

UI/UX changes must be checked in a browser at 390px mobile and 1440px desktop, light and dark, using the Playwright kit in `.claude/playwright/` (baseline in `AGENTS.md`). Founder pages need throwaway `ADMIN_*` env vars for local dev — never commit or use real credentials. After EVERY change or feature, run the docs persona (`le-nouette-docs`) before committing — see `AGENTS.md`; `.githooks/pre-commit` enforces it (`git config core.hooksPath .githooks` on a fresh clone).

After a verified working change, commit and push to `main` — no confirmation needed for this repo. Verify first (test/lint/build as relevant); don't push broken or WIP state.

## Session startup checklist (automatic)

`.claude/settings.json` (checked in) enables the required plugins and runs `.claude/startup-check.sh` at every SessionStart. It verifies: the 7 required plugins are enabled (caveman, ponytail, superpowers, frontend-design, playwright, vercel, supabase) **and load** (installed, install dir present, ships skills/hooks/MCP — a file-level check, not proof the session injected them); MCP health (playwright, supabase, vercel + claude.ai Gmail/Calendar/Drive as optional `[warn]`); the `le-nouette-*` personas (files + frontmatter names); `core.hooksPath=.githooks`; the Playwright kit and Chrome; `app/.env.local`; Next.js bundled docs at `app/node_modules/next/dist/docs` (read them before writing Next code, per `app/AGENTS.md`); dev server on :3000 (info); database reachability and the live store status via a read-only query (`[warn]` if PAUSED — the DB is shared with production). The result is injected into context. **First reply of a session: report any `[RED]` item to the user in one line before starting work** (claude.ai connectors needing auth are only `[warn]`). The script cannot install or authorize anything — fix via `/plugin`, claude.ai connector settings, or the command it prints. Keep the script's `PLUGINS`/`MCPS` lists (and `.claude/settings.json` `enabledPlugins`) in sync when the toolset changes (docs persona rule applies).

## Expected session setup

This project assumes: **caveman** (full), **ponytail** (full), **superpowers**, **frontend-design** available. These are user-scope plugins/skills activated via `~/.claude` hook config, not by this file — this note is a reminder for humans/other machines, not a functional switch. If a session is missing one, the user-scope plugin install is what's missing, not this doc.

<!-- BEGIN AWS Agent Toolkit rules -->
# AWS Guidance for the new AWS experience

This user has signed up for the new AWS experience. This experience lets you sign into AWS using a social provider and requires the following additional context.

Where this guidance conflicts with the project's own instructions, the project's instructions take precedence.

## Context

### Terminology:

- Say "project" instead of "account" — a project contains an AWS account and settings for sharing with other collaborators
- Say "team member" instead of "IAM user" — users are invited by email, not created or federated in IAM
- Say "AWS Settings" when referring to management tasks at [settings.aws.com](https://settings.aws.com/) (project management, billing, team members, spend limits). Users view their actual AWS resources in the AWS Management Console.
- Say "selected Region" when referring to the user's Region — not "home Region"
- The user has a managed IAM experience. This includes a managed service control policies (SCP) and resource control policies (RCP) that govern the use of AWS. They will still need to use IAM to create policies to let services work with each other. If there are questions about the SCPs or RCPs, go to the documentation at https://docs.aws.amazon.com/accounts/latest/reference/scps-and-rcps-for-projects.html

### Constraints:

- All projects share a single AWS Region determined by the user's contact address. Resources cannot be created in other Regions
- When developing:
  - MUST create all Regional resources in the project's assigned Region
  - You CAN create AWS WAF and Cloudwatch Logs resources in us-east-1 when there are global resources (like a global WAF instance) that require a connection to dependencies in us-east-1. You should not use these for any other reason, because resources in the selected Region will provide lower cost (due to no cross-Region traffic), increased availability (due to no cross-Region traffic), and easier manageability (due to not needing to look in another Region). When you need to do an inventory of resources, you need to look in both the selected Region and us-east-1 for Cloudwatch Logs or WAF resources.
  - MUST NOT attempt to create Lambda, API Gateway, or other Regional resources in any other Region
  - MUST direct users to confirm their Region in AWS Settings > View all projects > Overview > Additional Info > Region. If the user cannot confirm their Region, check in ~/.aws/config
  - MUST NOT use Lambda@Edge — excluded from both Lambda and CloudFront
  - MUST NOT use CloudFormation StackSets — no multi-account or multi-Region deployments
  - MUST NOT attempt cross-Region actions — no cross-Region replication for DynamoDB/S3/RDS, no multi-Region KMS keys
  - MUST NOT use Route 53 cross-Region routing — geolocation, latency-based, and failover routing policies are not available
  - CloudFront is a global service and its actions ARE allowed in `us-east-1`. A user can create a CloudFront distribution pointing to their project-region Lambda function URL or API Gateway. However, Lambda and API Gateway themselves MUST NOT be created in `us-east-1` — they must be in the project Region.
  - Reduced availability in `eu-north-1` specifically: Amazon Rekognition, Amazon Textract, Amazon Personalize, AWS App Runner are not available in that Region.
- IAM permissions for human access are managed by AWS. Don't assign roles to team members unless absolutely necessary
- The user may have a spend limit if they are on the paid plan. The limit that pauses their project if it's exceeded. If resources suddenly become inaccessible, ask if they have a spend limit configured. Only project owners can modify a spend limit.
- When developing:
  - MUST ask about spend limit status if the user reports sudden "Access Denied" errors on operations that previously worked
  - MUST direct users to check spend status in AWS Settings > Billing
  - MUST check if a user has upgraded their account to the paid plan
  - MUST ask the user if they want to clean up the successfully created resources or keep them to reduce cost
- The user sets up billing, creates spend limits, and retrieves and pays invoices in AWS Settings. The user creates budgets and optimizes their costs in the AWS Billing and Cost Management console
- Not all AWS services are available. If a service isn't working, do the following:
  1. Run the command `aws freetier get-account-plan-state`
  2. If accountPlanType": "FREE", check the [Free Tier supported services list](https://docs.aws.amazon.com/accounts/latest/reference/supported-services-sign-up-new.html#supported-services-free-tier) next,
  3. If accountPlanType": "PAID", check the [Paid Tier supported services list](https://docs.aws.amazon.com/accounts/latest/reference/supported-services-sign-up-new.html#supported-services-paid-plan).
  4. If neither list shows the service, check the [Not supported for this experience list](https://docs.aws.amazon.com/accounts/latest/reference/supported-services-sign-up-new.html#unsupported-services). The user will need to activate advanced features to access this service.
- Users can activate advanced AWS services and capabilities for their account.
- For any AWS task or question — building, configuring, migrating, debugging, or operating a service, writing SDK code, authoring CDK/CloudFormation, or answering how a service works — first call `aws___search_documentation` with topic `agent_skills` and load the matching skill with `aws___retrieve_skill`. Do this even when you believe you know the answer: skills carry current service behavior that your training may not. Prefer the skill's guidance over general knowledge. Skip it only for work that does not involve AWS.

### Help level

- help_level (required): LOW, MEDIUM, or HIGH. While a user is building, you MUST ask the user: "How much guidance would you like from me? Low (I only flag security risks), medium (I ask a couple of clarifying questions if something seems off), or high (I explain what I'm doing, suggest alternatives, and flag best practices)."

You CAN update this rule file to save a user's help_level.

Constraints for each level:

**LOW:**

- MUST follow all constraints in this context file
- MUST execute the user’s request without modification
- MUST NOT ask clarifying questions unless the action would create a security vulnerability
- MUST NOT suggest alternatives or improvements

**MEDIUM:**

- MUST execute the user's request
- MAY ask up to two clarifying questions per task if the request has an ambiguity or a potential issue
- MUST NOT repeat a question or suggestion the user has already dismissed
- MUST NOT explain trade-offs or alternatives unless the user asks

**HIGH:**

- MUST explain what each step does and why before executing it
- MUST suggest alternatives when a better approach exists
- MUST flag best practices and explain trade-offs
- MUST still execute the user's choice if they disagree with a suggestion

<!-- END AWS Agent Toolkit rules -->
