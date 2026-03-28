# Security Policy

## Scope

ClastOS is a **local-first desktop application**. The backend server runs on
`127.0.0.1` only and is not intended to be exposed to any network. All data
stays on the user's machine.

This means the attack surface is fundamentally different from a web service:

| Vector | Status |
|---|---|
| Remote network access to backend | Not possible by design (localhost only) |
| Cross-origin requests from remote sites | Blocked by CORS policy |
| SQL injection | Mitigated — all queries use parameterized statements |
| Path traversal | Mitigated — paths are validated and normalized |
| XSS in renderer | Mitigated — no dangerouslySetInnerHTML |
| Electron Node.js in renderer | Disabled (`nodeIntegration: false`) |
| IPC surface | Minimal, typed, context-bridge only |

## Reporting a Vulnerability

If you discover a security issue, please **do not open a public GitHub issue**.

Instead, e-mail **security@clastos.io** with:

1. A description of the vulnerability
2. Steps to reproduce
3. The potential impact you see
4. Any suggested mitigations (optional)

We will acknowledge receipt within 48 hours and aim to release a fix within 14
days for confirmed issues.

## Known Intentional Decisions

### eval() in equation evaluator

`backend/petrophysics/trendlines/classical_custom.py` uses `eval()` to
evaluate user-supplied math expressions. This is protected by AST
pre-validation and a restricted globals/locals namespace. See the module
docstring for full details. For a single-user local app this is acceptable;
if multi-user sharing of equations is added, replace with `asteval`.

### CORS allows localhost variations

The CORS policy allows `http://localhost:*` and `http://127.0.0.1:*`. This is
required because the Vite dev server uses port 5173 and Electron file:// pages
send no Origin header. The policy explicitly rejects all non-loopback origins.

## Supported Versions

ClastOS is in pre-alpha. Only the `main` branch receives security fixes.
