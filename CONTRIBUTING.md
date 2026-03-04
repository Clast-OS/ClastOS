# Contributing to ClastOS

Thank you for your interest in ClastOS. This is an early-stage project and
contributions of all kinds are valuable — not just code.

---

## Where We Are

ClastOS is in pre-alpha. The architecture is specified, the design language is
locked, and core development is underway. There is no stable API, no stable
UI, and no release yet. This will change.

---

## The Most Valuable Contributions Right Now

### 1. Pain Journal Entries
The most important input at this stage is domain knowledge.

If you are a petrophysicist, log analyst, or anyone who works with well data:
- What does your current software do that wastes your time?
- What do you currently do in Excel because your software can't do it?
- What do you wish existed that doesn't?
- What would make you switch tools immediately?

Open an issue with the label `pain-journal` and tell us. No format required.
Messy, partial, half-formed thoughts are welcome. This is primary research.

### 2. Data Format Edge Cases
We are building loaders for LAS, DLIS, ASCII, Excel, and WITSML.
Real-world files are broken in creative and unpredictable ways.

If you have encountered:
- LAS files with non-standard headers
- DLIS files that crash every tool you try
- ASCII logs in bizarre custom formats
- Units that don't match any standard

Open an issue with the label `data-format` and describe what you found.
Do not attach actual well data — describe the structure and the problem.

### 3. Algorithm and Feature Suggestions
What correlations, transforms, machine learning approaches, or analysis
techniques should be built into ClastOS or available as plugins?

Open an issue with the label `feature-request`.

### 4. Design Partner Applications
We are looking for five working petrophysicists to use early versions
on real (sanitized) projects and provide direct feedback.

Open an issue titled "Design Partner Request" with a brief description
of your background and what you would use ClastOS for.

---

## Code Contributions

Code contributions will be formally opened when the first alpha is released.
Until then, the codebase is moving too fast for external contributions to
be integrated cleanly.

If you want to contribute code and cannot wait:
- Open an issue describing what you want to build
- We will tell you if it conflicts with planned work
- If it doesn't, we will create a branch for you to work in

---

## Issue Labels

| Label | Use for |
|---|---|
| `pain-journal` | Real workflow frustrations from domain experts |
| `data-format` | Edge cases in LAS, DLIS, ASCII, Excel, WITSML |
| `feature-request` | Algorithm or capability suggestions |
| `bug` | Something broken in the current code |
| `design-partner` | Design partner applications |
| `question` | Questions about architecture, roadmap, or approach |
| `documentation` | Improvements to docs, README, or the Product Bible |

---

## Code of Conduct

ClastOS is a professional tool for a professional community.

- Be direct and technically honest
- Disagree with ideas, not people
- Domain expertise is respected — if a petrophysicist says something
  is wrong about the science, they are probably right
- Software expertise is respected — if a developer says something
  is wrong about the implementation, they are probably right
- Both matter equally here

---

## Questions

Use GitHub Discussions for general questions about the project.
Use Issues for specific problems, suggestions, or contributions.

---

*The contribution guide will be significantly expanded with the first alpha release.*
