# RESQGRID Architecture

**Tagline:** Disaster Logistics You Can Verify.  
**Core Technology:** PlanGuard — Verifier-Enforced Dispatch.  
**Philosophy:** CalmOps.

## 1. Application Layers

- **Presentation (`src/components/`, `src/app/`)**: Next.js App Router UI (`CommandShell`, `Sidebar`, `TopNav`, and section views). Components remain presentation-focused and consume typed outputs from `src/lib/`.
- **API Boundaries (`src/app/api/`)**: Server-only Route Handlers (`/api/intake`, `/api/plans/approve`, `/api/receipts`, `/api/requests`, `/api/simulation`, `/api/firebase/status`, `/api/health`) validating inputs with Zod and enforcing server-side authorization.
- **Domain Engines (`src/lib/`)**: Pure TypeScript modules for `planner`, `verifier`, `swarm`, `simulation`, `intake`, `workflow`, and `firebase`.

## 2. Planner & Verifier Responsibilities

- **Deterministic Planner (`src/lib/planner/`)**:
  - `engine.ts` sorts requests by urgency, medical/water life-safety priority, and impacted population.
  - `allocation.ts` enforces non-negative warehouse stock conservation (`cloneInventoryLedger`), flood-fording eligibility (`requiresFloodCapableVehicle`), capacity-bounded packing (`packCargoForLeg`), and `computeCriticalDemandCoverage`.
  - `router.ts` implements a lightweight Dijkstra shortest-path solver (`findShortestOpenRoute`) over open, vehicle-compatible segments.
- **Independent PlanGuard Verifier (`src/lib/verifier/engine.ts`)**:
  - Evaluates candidate plans against `AuthoritativeScenarioState` (`scenarioState.ts`) across 9 hard rules (reference integrity, inventory conservation, recalculated payload capacity, vehicle availability, non-overlapping schedules, route connectivity, road/bridge closures, supply compatibility, and flood/fuel/window feasibility).
  - Ignores planner-claimed validity, weights, and durations.

## 3. Specialist Coordination (`src/lib/swarm/`)

- **Hazard Specialist** (`hazardSpecialist.ts`): Evaluates simulated weather/flood severity and flags closed corridors and flood-restricted locations.
- **Supply Specialist** (`supplySpecialist.ts`): Audits warehouse stock against demand and identifies category shortfalls.
- **Fleet Specialist** (`fleetSpecialist.ts`): Filters eligible vehicles and rejects maintenance, en-route, or low-fuel units.
- **Routing Specialist** (`routingSpecialist.ts`): Computes open Dijkstra routes and flags unreachable destinations.
- **Relief Coordination Orchestrator** (`orchestrator.ts`): Coordinates all four specialists, invokes `generateDeterministicDispatchPlan()`, and enforces `verifyCandidatePlan()`.

## 4. Gemini Integration & Deterministic Fallback (`src/lib/intake/`)

- `geminiExtractor.ts` runs strictly server-side via `@google/genai` (`GEMINI_API_KEY`) with `<UNTRUSTED_FIELD_REPORT>` delimiters and an 8s timeout.
- `validator.ts` validates all extracted fields with Zod (`schema.ts`), detects prompt-injection patterns (`detectPromptInjection`), resolves locations against `AFFECTED_LOCATIONS`, and gates `validatedRequest`.
- If Gemini is unavailable, times out, or returns invalid output, `deterministicParser.ts` provides a deterministic fallback.

## 5. Firebase Persistence & Authentication (`src/lib/firebase/`, `firestore.rules`)

- **Client (`client.ts`, `config.ts`)**: Email/password coordinator sign-in via Firebase Auth when `NEXT_PUBLIC_FIREBASE_*` variables are configured; otherwise operates in Local-Only mode.
- **Server (`server.ts`, `repository.ts`)**: Verifies Firebase ID tokens (`authorizeCoordinatorRequest`) and coordinator claims/allowlist (`RESQGRID_AUTHORIZED_COORDINATORS`). Uses Firestore `runTransaction` for atomic plan approvals and duplicate-safe request persistence.
- **Security Rules (`firestore.rules`)**: Restricts operational collections to authenticated coordinators and disallows client updates/deletes on `decision_receipts` and `approved_plans`.

## 6. Human Approval Boundary

- No specialist, planner, or AI model can dispatch real-world resources or bypass PlanGuard.
- Coordinator approval (`POST /api/plans/approve`) requires a valid coordinator token, re-runs `verifyCandidatePlan` on the server, and records `coordinatorApproval` in the Decision Receipt.

## 7. Testing Strategy

- **Vitest (`npm test`)**: 7 test files covering PlanGuard rules, deterministic planner allocation/routing, disruption simulation/minimal-repair fallback, Gemini intake/Zod/prompt-injection/fallback, Firebase auth/approval/receipts, swarm specialist coordination, and workflow pipeline summary.
- **Static & Build Checks**: `npx tsc --noEmit`, `npm run lint`, and `npm run build` (`output: "standalone"`).
