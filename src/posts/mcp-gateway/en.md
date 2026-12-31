---
title: Why we built the Eisoptric MCP Gateway
description: A deployment request shows how the gateway checks tool calls, waits for human approval and records what ran. Includes the full system whitepaper.
date: 2026-12-31
---

An agent has tested a release in staging. It asks to deploy the same build to production. The tool name is identical. One argument has changed. Who gets to decide whether that second call runs?

That question led us to build a gateway for the Model Context Protocol (MCP). We study how people can supervise agents that use tools. A useful place to observe that relationship is the moment a proposed action becomes a real request to another system.

[System whitepaper](#whitepaper) · [Source and setup](https://github.com/Eisoptric/MCP-gateway-backend#quick-start) · [Report a security issue](#disclosure)

## One tool, three decisions

Consider a release agent with access to a deployment tool. These are example rules an operator could choose for a release workflow.

| Request | Decision | What happens |
| --- | --- | --- |
| Deploy build 42 to staging | Allow | Forward the request immediately. |
| Deploy build 42 to production | Require approval | Hold the request for the on-call engineer. |
| Delete the database schema | Deny | Record the refusal without contacting the deployment server. |

A tool list can tell us whether the agent may deploy. The arguments tell us where the build will go. We need both pieces of information before we can decide.

## Where the gateway sits

An MCP client such as [Eisoptric Workbench](/app) connects to a single endpoint on a gateway you host. The gateway sits between the client and the upstream MCP servers that perform the work.

1. **Identity and discovery.** The agent signs in with OAuth. The gateway filters `tools/list` to the active tools assigned to that agent and available to the acting member.
2. **Policy.** The FastAPI backend checks the tool name and arguments on every `tools/call`. Across applicable policies, denial takes precedence over approval, which takes precedence over permission to proceed. Section S5 of the whitepaper covers defaults and rule ordering.
3. **Review and execution.** A reviewer uses the console to inspect a pending action. Once the gateway permits execution, it retrieves the upstream credential from the vault and forwards the call. The agent never receives that credential.
4. **Audit.** PostgreSQL stores the decision, policy version and run state. The gateway uses Cloud KMS for key operations. A background worker delivers signed notifications when approval status changes.

## What did the reviewer approve?

Return to build 42. The gateway gives the agent a run ID and binds the pending request to its arguments. The reviewer approves build 42 for production. At this point, production is still unchanged.

The agent must submit the same call again with its `gatewayRunId`. If the build has changed to 43, the old approval cannot authorize it. The gateway also checks the time window and current policy again. A policy change can stop the deployment even after the reviewer approved it.

This separates two questions we care about in oversight research. What did a person agree to? What actually ran? A signed notification answers the first question. The execution record helps answer the second.

## What the audit log can tell us

The audit trail keeps governance metadata such as the caller, tool and decision readable. When an organization has configured payload keys, the gateway encrypts archived arguments and results for authorized readers. Without a usable organization key, it omits the payload and records that encryption was unavailable.

The running gateway still processes plaintext to forward calls. Pending approvals and cached execution results also have different storage rules from the archive. Sections S4–S6 explain those boundaries. An approval cannot establish that a build is safe, and the gateway cannot govern calls sent directly to another server.

## Running your own gateway

We publish the [backend and deployment guide](https://github.com/Eisoptric/MCP-gateway-backend) under Apache 2.0. Eisoptric does not run a hosted gateway. Register an upstream MCP server, assign a small tool set, define the policy and connect the client to your endpoint. Try the three decisions above with a test tool before connecting a real deployment system.

The full paper below documents the system as of 24 December 2026. Its status labels distinguish implemented behavior from open issues and planned work. For changes since that snapshot, see the [changelog](https://github.com/Eisoptric/MCP-gateway-backend/blob/HEAD/CHANGELOG.md).
