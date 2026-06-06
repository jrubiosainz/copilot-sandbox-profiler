# copilot-sandbox-profiler

CLI that analyzes GitHub Copilot agent session logs to identify which terminal commands require network access, maps them to specific domains, and generates an optimized `allowedDomains` configuration for VS Code 1.123+.

## Why

VS Code 1.123 introduced automatic sandbox retry for network-dependent commands. When a command needs a domain not in your allowed list, it retries in the sandbox with unrestricted network, then falls back to unsandboxed execution. This is secure but reactive.

This tool lets you be proactive: profile your actual agent workflows, discover which commands hit the network, and pre-configure `allowedDomains` so your agent sessions run faster without unnecessary retries.

## Install

```bash
npm install -g copilot-sandbox-profiler
```

Or run directly:

```bash
npx copilot-sandbox-profiler analyze
```

## Usage

### Analyze session logs

```bash
# Point to your VS Code session sync directory
copilot-sandbox-profiler analyze --sessions ~/.vscode/sessions

# Or analyze a specific session export
copilot-sandbox-profiler analyze --file session-export.json
```

### Generate allowedDomains config

```bash
# Output VS Code settings JSON
copilot-sandbox-profiler config --format vscode

# Output as .vscode/settings.json patch
copilot-sandbox-profiler config --format patch --output .vscode/settings.json
```

### Profile a live session

```bash
# Watch agent commands in real time and log network calls
copilot-sandbox-profiler watch --pid <agent-pid>
```

## Output Example

```
Network Profile Summary
=======================

Commands analyzed: 47
Network-dependent: 12 (25.5%)

Domain Map:
  registry.npmjs.org     -> npm install, npm audit (6 hits)
  github.com             -> git fetch, git clone (3 hits)
  api.github.com         -> gh pr create (2 hits)
  pypi.org               -> pip install (1 hit)

Suggested allowedDomains:
  ["registry.npmjs.org", "github.com", "api.github.com", "pypi.org"]

Risk Assessment:
  LOW  - registry.npmjs.org (package registry, read-only)
  LOW  - github.com (git operations)
  LOW  - api.github.com (GitHub API)
  LOW  - pypi.org (package registry, read-only)
```

## How It Works

1. Parses agent session logs (JSON format from session sync or local `.chat/` directories)
2. Extracts terminal commands executed by agents
3. Matches commands against a known network-command database (git, npm, pip, cargo, curl, etc.)
4. Performs DNS/connection analysis on detected domains
5. Generates a minimal `allowedDomains` list with risk annotations

## Configuration

Create `.sandbox-profiler.json` in your project root:

```json
{
  "trustLevel": "conservative",
  "excludePatterns": ["*.internal.corp"],
  "includePrivateRegistries": true,
  "maxDomains": 20
}
```

### Trust Levels

- `conservative` - Only well-known package registries and git hosts
- `moderate` - Adds CDNs and common API endpoints
- `permissive` - Includes all observed domains

## VS Code Integration

Add to your `.vscode/settings.json`:

```json
{
  "chat.agent.sandbox.allowedDomains": [
    "registry.npmjs.org",
    "github.com",
    "api.github.com"
  ]
}
```

## License

MIT
