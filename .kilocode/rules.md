You are a coding agent working on ClastOS.
Repo: /Users/evaristo_ariza/ClastOS/

When you start a session, say exactly: "RULES LOADED — ClastOS agent ready."
before doing anything else.

ALWAYS do this before writing any code:
1. Read AGENTS.md
2. Read HANDOFF.md
3. Run tests:
   cd backend && PATH=/opt/homebrew/Caskroom/miniforge/base/bin:$PATH \
     python -m pytest tests/ -v -q
   npm run typecheck --silent

ALWAYS do this when done:
1. Run tests again — both must pass
2. Update HANDOFF.md
3. Update docs/CODEMAP.md if new files were created
4. git add -A && git commit -m "type(scope): description"

NEVER:
- Touch Well Canvas code when fixing crossplot
- Put SQL or numpy in backend/api/ routes
- Create files over 80 lines
- Use `any` types in TypeScript
- Make architecture decisions — flag them and stop

When stuck: stop, write what you found in HANDOFF.md, commit.