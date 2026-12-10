# RESQGRID

**Disaster Logistics You Can Verify.**
**Core Technology:** PlanGuard — Verifier-Enforced Dispatch.
**Philosophy:** CalmOps.

RESQGRID is a Next.js 16 (App Router, TypeScript, Tailwind CSS) emergency logistics command centre built for **PromptWars Challenge 2: Autonomous Emergency Response & Supply Chain Logistics Swarm**.

---

## Architecture Overview

See [ARCHITECTURE.md](./ARCHITECTURE.md) for the full technical breakdown:
- **Specialist Coordination (`src/lib/swarm/`)**: Hazard, Supply, Fleet, and Routing specialists coordinated by the Relief Coordination Orchestrator.
- **Deterministic Planner & Dijkstra Router (`src/lib/planner/`)**: Priority-aware allocation, non-negative warehouse stock conservation, and shortest open-route calculation.
- **Independent PlanGuard Verifier (`src/lib/verifier/`)**: Enforces 9 hard constraints (including weather-based flood thresholds, capacity, availability, double-booking, connectivity, and closures) independently of planner or specialist claims.
- **Disruption Simulation (`src/lib/simulation/`)**: Minimal-disruption repair and stability metrics for bridge closures, vehicle breakdowns, and critical medical surges.
- **Gemini Emergency Intake (`src/lib/intake/`)**: Server-side `@google/genai` extraction with strict Zod validation, prompt-injection detection, and deterministic fallback.
- **Firebase Auth & Persistence (`src/lib/firebase/`, `firestore.rules`)**: Coordinator sign-in, server-enforced plan approval (`POST /api/plans/approve`), and Decision Receipts.

---

## Simulated vs. Live Integrations

- **Simulated**: River Basin Flood map coordinates, `SIMULATED_WEATHER_SEVERITY`, vehicle positions, and baseline warehouse/request fixtures are deterministic local simulations (no live GPS or live weather feeds).
- **Live (when configured)**: Gemini emergency intake (`/api/intake`) and Firebase Auth / Firestore persistence (`/api/plans/approve`, `/api/receipts`, `/api/requests`, `/api/simulation`) activate when environment variables are supplied; otherwise they degrade cleanly to deterministic fallback and Local-Only session mode.

---

## Local Setup

```bash
npm install
cp .env.example .env.local
# Fill in GEMINI_API_KEY and Firebase variables in .env.local (optional for local-only mode)
npm run dev
```

---

## Testing & Verification

```bash
npm test            # Run Vitest unit & API integration suite (54 tests)
npx tsc --noEmit    # TypeScript strict check
npm run lint        # ESLint
npm run build       # Production Next.js standalone build
```

---

## Docker & Google Cloud Run Deployment

```bash
docker build -t resqgrid .
docker run -p 8080:8080 --env-file .env.local resqgrid
```

Health check endpoint: `GET /api/health` (returns `{ "status": "ok", "service": "resqgrid" }`).
