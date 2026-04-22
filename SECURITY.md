# Security Policy

## Reporting a vulnerability

If you discover a security vulnerability in NFT Forge, please **do not**
open a public issue. Instead, email the maintainers (see the GitHub
profile of the repository owner) with:

- A description of the issue and its impact.
- Reproduction steps or a proof-of-concept.
- Affected versions / commits.

We will acknowledge receipt within 5 business days and aim to publish a
fix or mitigation within 30 days for high-severity issues.

## Supported versions

The `main` branch and the latest released version receive security
fixes. Older releases are best-effort.

---

## Security model

NFT Forge is a **local-first** desktop application. It does not run a
server, does not phone home, and contains no telemetry.

### Secrets

- API keys are read from environment variables (`OPENAI_API_KEY`) or
  from the OS-native secret store (macOS Keychain / Windows Credential
  Manager) when set via the in-app Settings panel.
- Secrets are **never** written to project files, exports, or logs.
- The logger automatically redacts any value matching common API-key
  patterns (e.g. `sk-...`, `Bearer ...`).
- `.env` is gitignored. `.env.example` ships with empty values only.

### File system

- All file paths supplied by the user (project paths, asset paths,
  export targets) are normalized and **validated to stay inside an
  approved root**. Path-traversal sequences (`..`, absolute paths
  pointing outside the project root, Windows drive jumps) are rejected
  by `core/src/paths.ts`.
- Filenames written to disk (trait names, rarity tier names) are
  sanitized: only `[A-Za-z0-9._-]` and spaces are kept; everything else
  is replaced with `_`. Reserved Windows names (`CON`, `PRN`, `AUX`, …)
  are also rejected.
- Atomic writes (`write to temp + rename`) are used for project files
  and manifests to prevent half-written corruption.

### Inputs

- All project files are validated against a strict JSON Schema
  (`core/src/schemas.ts`) before they are loaded. Unknown fields and
  bad types are rejected.
- Image inputs are validated for: declared canvas size, real alpha
  channel, file size cap, decoded dimensions cap, and format
  (PNG only for layers).
- The rules engine rejects rule cycles, self-references, and weights
  that don't sum to a finite positive value.

### Code execution

- No `eval`, `new Function`, or dynamic `require` of user-supplied
  paths.
- No shell commands are executed with user-supplied arguments. The
  Tauri allowlist is set to the minimum required scopes (file system
  inside the project root, no shell, no HTTP except `api.openai.com`
  and a configurable base URL).

### Network

- The only outbound network calls are to the configured OpenAI base
  URL, and only when the user explicitly triggers a generation action.
- Setting `NFT_FORGE_OFFLINE=1` disables network calls entirely; the
  app and CLI will refuse to make any HTTP request.

### Dependencies

- Minimal, well-maintained dependencies. See `package.json`.
- We run `npm audit` in CI on every PR.
