# AckLab

AckLab is an interactive retry and idempotency simulator for students and developers. Compare two policies on the same synthetic job and see which worker committed, whether a retry produced a duplicate, and what the caller could tell from the acknowledgments it received.

[Open the live app](https://jo2234.github.io/acklab-genhacks/)

## Try a scenario

- **Lost acknowledgment.** Compare running every attempt with an atomic write. The first worker writes successfully and its response disappears. The retry shows how a stored result can prevent a second write.
- **Slow worker.** Choose **Check, then write** versus **Atomic key + write**. Both workers can find an empty key at start. Only the atomic policy prevents a late duplicate from the first worker.
- **All acknowledgments lost.** Compare writes with the caller's outcome after the retry budget runs out.

Adjust the timeout and attempt limit. Use **Download trace** to save a JSON file with both runs.

## Run locally

From the repository root, run `python3 -m http.server 8000` and open http://localhost:8000/. Run the simulator tests with `node --test` (Node.js 22 used for development). The app needs no package installation, backend, account, or API key.

## Model

The simulator uses a chronological event queue. Completions and acknowledgments take precedence when they coincide with a timeout. All attempts share one job key, and outstanding workers can finish after the caller stops. Under the atomic policy the stored key, result, and modeled side effect commit together.

Scenarios and timings are synthetic. The model uses one job, durable shared storage without key expiry, and zero network transit time. It does not make real requests, model production databases, or guarantee idempotency for external services.

## AI disclosure

Built with AI coding agents (OpenAI GPT-6.2 Sol via Codex, coordinated by Claude Opus 5.5) directed by Johan. AI generated the simulator, browser interface, synthetic scenarios, tests, documentation, and demo walkthrough. The simulator itself uses deterministic JavaScript.
