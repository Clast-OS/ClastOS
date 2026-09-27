---
id: scoped-intake
name: Scoped archive intake
track: inventory
needs: [db-recon]
skip_when: No inventory intent is active for the project, and the user has not named a scope in this message.
uses_tools: [get_active_intent, list_intents, get_intent, preview_inventory_intent, inventory_digital_logs, build_measurement_matrix, build_well_inventory, search_inventory, probe_document, ocr_asset, execute_inventory_intent, get_skill]
next: [load-manifest, load-to-clastos]
---

# Scoped archive intake

Goal: work strictly inside the scope the user declared in the Inventory tab, instead of surveying and offering everything in the archive.

## Do

- Call `get_active_intent` first. If nothing is active, ask the user to pick one in the Inventory tab rather than guessing a scope.
- Call `preview_inventory_intent` before any probing or loading. The plan is compiled from the same catalog the load will use, so trust it over your own reading of file names.
- Work the plan's `shortfalls` and `exceptions` explicitly. Name the measurements a well was asked for and does not carry. Never quietly load a near-equivalent curve in its place — `porosity` and `neutron_porosity` are different codes, and the user asked for one of them.
- For `log_family` targets, probe with `inventory_digital_logs` and read `build_measurement_matrix`. Report the wells, the files, and the depth spans that matched.
- For `evidence_topic` targets, use `search_inventory` and `probe_document`; OCR with `ocr_asset` only the documents the user selected, and keep the page and DPI limits.
- When the intent's action is `report`, report and stop.
- When the action is `load`, call `execute_inventory_intent` only after the user has seen the plan and agreed. Each file still needs its own commit.

## Record

- The intent id and name that scoped the run.
- Wells matched, wells with shortfalls, wells excluded with reasons.
- Files and curves the plan selected, and anything left unresolved.

## Do not

- Widen the scope. If the intent asks for four measurements, do not add a fifth because the well also carries it.
- Treat an exception as a failure to hide. It belongs in the reply.
- Turn a `report` intent into a load because the data looked interesting.
- Claim a curve was loaded when the plan only prepared it for commit.
