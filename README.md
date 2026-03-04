# ClastOS

**The petrophysics platform built for the future.**

ClastOS is an open-source petrophysics operating system — a local-first, AI-native platform for well log interpretation, data management, and subsurface analysis. Built by a petrophysicist, for petrophysicists.

---

## Why ClastOS?

Every existing petrophysics tool was designed for a world of deterministic workflows, single-user desktop sessions, and point-and-click geology. They were built before machine learning, before large language models, before the idea that software could reason about data alongside you.

ClastOS is built for the world that exists now.

- **Local-first.** Your data never leaves your machine unless you choose. No license server. No cloud dependency. No IT approval required to install.
- **AI-native.** The AI agent lives inside the work — not in a sidebar chatbot. It proposes changes, explains its reasoning, and waits for your confirmation. You stay in control.
- **Open and extensible.** Every built-in algorithm is a plugin. Write your own in Python. Share it with the community. The platform grows with its users.
- **Auditable by design.** Every action — human or AI — is logged permanently in plain text. Every curve is versioned. Nothing is ever silently overwritten.

---

## Status

> **ClastOS is in active early development.**
> We are building in public. Nothing is stable yet. Everything is being designed openly.

| Component | Status |
|---|---|
| Database architecture | Designed |
| Data model | Designed |
| Loading experience | Designed |
| Layout engine | Designed |
| UI design language | Designed |
| Application shell | In development |
| LAS loader | In development |
| Log display (Pixi.js) | Planned |
| AI agent framework | Prototype exists (depth matching) |

---

## Core Principles

**1. The project is the folder.**
A ClastOS project is a self-contained directory on your filesystem. Copy it to back it up. Put it on a shared drive to collaborate. Open it in ten years with no software installed — the data is all there in standard formats.

**2. Original data is sacred.**
Every file you load is stored unchanged in an immutable vault. Checksums are computed on arrival and verified on every load. You can always go back to the original.

**3. The AI proposes. You decide.**
No AI action in ClastOS is silent. Every agent output is visually distinct (agent purple), every proposal is a draft until you accept it, and every accepted change is attributed in the audit log with a confidence score.

**4. Speed is a feature.**
Every interaction targets sub-100ms response. The log display runs on WebGL. The database is DuckDB — embedded, no server, millisecond queries on 100M+ rows.

**5. Open core, professionally complete.**
The open source version is a complete product — not a crippled demo. Enterprise features (SSO, scheduled legacy sync, concurrent multi-user access) are the paid layer. The free tier never feels limited.

---

## Architecture Overview

```
/your_project/
    project.duckdb      ← analytical engine (hot cache, regenerable)
    project.lock        ← multi-user lock file
    /vault/             ← immutable raw files (LAS, DLIS, PDF, etc.)
    /metadata/          ← plain JSON — readable without software
    /audit/             ← append-only change history
    /exports/
    /reports/
    /plugins/
```

**Three layers:**
- **Vault** — immutable raw file store. SHA-256 checksums. Source of truth.
- **DuckDB** — embedded analytical engine. No server. SQL standard. Parquet mirror.
- **Metadata** — plain JSON files. Human-readable. Git-versionable.

**Technology stack:**
- Frontend: Electron + React + TypeScript
- Canvas rendering: Pixi.js (WebGL)
- Components: shadcn/ui
- Backend: Python
- Database: DuckDB
- AI layer: vendor-agnostic (OpenAI, Anthropic, or local Ollama)

---

## Features

### Foundation (In Development)
- [x] Project architecture specification
- [x] Data model (wells, datasets, curves, formation tops, workflows)
- [x] Loading experience design (LAS, DLIS, ASCII, Excel, WITSML)
- [ ] LAS 1.2 / 2.0 loader
- [ ] Log display — depth-indexed viewport with track/layer system
- [ ] Formation tops display and editing
- [ ] Display templates

### AI Features (Prototype → Integration)
- [x] Depth matching prototype (DTW + Reinforcement Learning)
- [ ] Reasoning Ghost — visual proposal system for agent changes
- [ ] Accept / Reject / Modify interaction model
- [ ] QC agent — background data quality monitoring
- [ ] AI interpretation assistant — natural language queries on local data

### Analysis (Planned)
- [ ] Uncertainty Engine — P10/P50/P90 on every computed curve
- [ ] Workflow Builder — node-based computation graph
- [ ] Cross-well intelligence — clustering, correlation, trend modeling
- [ ] Crossplots, histograms, well correlation panels

### Platform (Planned)
- [ ] Plugin system with sandboxed execution
- [ ] Notebook layer — interpretation + reasoning in one place
- [ ] Report agent — auto-draft reports from completed interpretations
- [ ] Multi-user support (Level 2 — sequential write access via file lock)

---

## Data Formats Supported

| Format | Status | Notes |
|---|---|---|
| LAS 1.2 / 2.0 | In development | Most common well log format |
| LAS 3.0 | Planned | |
| DLIS | Planned | |
| ASCII / CSV | Planned | AI-assisted column detection |
| Excel | Planned | Core data, fluid properties, DST results |
| WITSML | Planned | Real-time drilling feeds |
| PDF log images | Future | Computer vision digitization |

---

## Getting Started

> Installation instructions will be published when the first alpha release is ready.
> Follow this repository and watch for the v0.1.0 release.

For now, the best way to follow the project is:

1. **Star this repository** to follow development
2. **Read the Product Bible** in `/docs/ProductBible.md` — the full design specification
3. **Open an issue** if you have feedback, pain points, or want to become a design partner

---

## Design Partners

We are looking for **five design partners** — working petrophysicists willing to:
- Use early versions on real (sanitized) data
- Provide direct feedback on workflows and pain points
- Shape the product roadmap

In exchange, design partners get: early access to all features, direct line to the founder, and acknowledgment in the project.

If this is you: open an issue titled **"Design Partner Request"** or reach out directly.

---

## Contributing

ClastOS is in pre-alpha. The contribution guide will be published with the first alpha release.

Until then, the most valuable contributions are:
- **Pain journal entries** — what does current petrophysics software do that frustrates you? Open an issue.
- **Data format edge cases** — broken LAS files, unusual DLIS structures, ASCII formats from hell. Open an issue with details (no actual well data please).
- **Algorithm suggestions** — what correlations, transforms, or ML approaches should be built-in or available as plugins?

---

## License

ClastOS is released under the **Apache License 2.0**.

See [LICENSE](LICENSE) for full terms.

The Apache 2.0 license was chosen because:
- It allows commercial use without restriction
- It requires preservation of copyright and license notices
- It provides an express grant of patent rights
- It is compatible with most open source licenses
- It is accepted by enterprise legal departments without objection

---

## Roadmap

| Phase | Goal | Timeline |
|---|---|---|
| Phase 1 — Proof | App opens, loads LAS, displays GR curve | Months 1–4 |
| Phase 2 — Demo | Depth matching agent runs in real application | Months 5–8 |
| Phase 3 — Product | Design partners use it on real projects | Months 9–18 |

---

## About

ClastOS is being built by a petrophysicist with 18+ years of experience in well log interpretation across multiple basins and geological settings. The frustrations that drive this project are real and personal.

The name comes from *clast* — a fragment of rock, the building block of sedimentary geology — combined with *OS* for operating system. Domain expertise and platform ambition in a single word.

---

*"The graveyard of petrophysics startups is full of companies that built technically excellent software and then failed because they underestimated the switching cost problem. ClastOS's job in the first two years is not to be better than the incumbents on everything. It is to be dramatically, undeniably better on three specific things they cannot fix without rebuilding from scratch."*

---

**Website:** Coming soon
**LinkedIn:** Coming soon
**Discussions:** Use GitHub Discussions for questions and community conversation
