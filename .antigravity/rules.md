# Antigravity Rules — ClastOS

These rules apply to all agents running inside this workspace.

## Context
You are building ClastOS — a petrophysics operating system.
The complete specification is in docs/ProductBible.md.
The agent constitution is in AGENTS.md.
Read both before starting any task.

## Agent Behavior

### Before writing any code:
1. Read AGENTS.md fully
2. Identify which section of the Product Bible is relevant to the task
3. State what you are about to build and why
4. State any conflicts or ambiguities before proceeding

### When building UI:
- Open the running app in the browser preview to verify visual output
- Check that colors match the design system (#0F1117 base, #8B5CF6 agent purple)
- Verify Inter font is applied to all interface text
- Verify JetBrains Mono is applied to all data/numerical values
- Confirm 6px border radius and 4px grid spacing

### When building the log display canvas (Pixi.js):
- The canvas must render at 60fps. Use PixiJS ticker for render loop.
- All depth calculations use meters internally
- The depth axis is shared across all tracks in a panel — never per-track
- Test with at least 100,000 depth samples before declaring complete

### When modifying the database schema:
- Check the full schema in docs/ProductBible.md Part 3 first
- Never remove a column — only add
- Always add is_active to new tables that hold user data
- Always add loaded_by FK -> users for any data table

## Artifacts to Generate
For UI tasks: always generate a screenshot artifact showing the rendered result.
For data tasks: always generate a sample query result showing the data shape.
For loader tasks: always show a sample of parsed data from a test file.

## File Tree Awareness
Always check the existing file tree before creating new files.
Do not duplicate components that already exist.
