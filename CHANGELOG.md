# Changelog

All notable changes to ClastOS will be documented here.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.0.0/).
ClastOS uses [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [Unreleased]

### Designed and Specified
- Full database architecture (DuckDB + Vault + JSON metadata)
- Complete data model — 12 tables including users, aliases, project_sessions
- Data loading experience — five-state pipeline with full error handling
- Layout engine — Display/Panel/Track/Layer/Element hierarchy
- UI design language — color system, typography, spacing, agent interface
- Application architecture — three-shell model, five views
- Multi-user strategy — Level 2 file lock system

### In Development
- Application shell (Electron + React + TypeScript)
- LAS 1.2 / 2.0 file loader
- DuckDB integration and project folder initialization
- Depth track and curve track (Pixi.js WebGL canvas)

### Prototype (Exists, Pending Integration)
- Agentic depth matching — DTW + Reinforcement Learning

---

## Upcoming Releases

### v0.1.0 — The Proof
*Target: Month 4*
- Application opens and creates a project
- Loads a LAS 1.2 / 2.0 file
- Displays GR curve in a depth-indexed log view

### v0.2.0 — The Demo
*Target: Month 8*
- Full log display with all track and layer types
- Formation tops display and editing
- Display templates
- Agentic depth matching integrated with Reasoning Ghost UI
- Export to PDF

### v0.3.0 — The Product
*Target: Month 18*
- DLIS loader
- Full loading experience
- Analysis Workspace (crossplots, histograms, well correlation)
- Workflow Builder
- Uncertainty Engine (P10/P50/P90)
- QC Agent
- Plugin system
