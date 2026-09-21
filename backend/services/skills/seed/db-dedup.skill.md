---
id: db-dedup
name: Duplicate detection
track: recon
needs: [db-recon]
skip_when: Archive is known to hold unique files only.
uses_tools: [hash_archive_files]
next: [las-headers, dlis-channels]
---

# Duplicate detection

Goal: find byte-identical and same-name files so the load manifest picks one canonical source per dataset.

## Agent-executed path (big archives)

Call `hash_archive_files` in batches over the data files from `db-recon`
(full MD5 under the threshold, head/tail sample above; results cached in
project metadata, so re-runs are cheap). Group by digest for
byte-identical sets; group separately by filename for
same-name-different-content collisions.

## Ask the user (small archives, or if hashing is unavailable)

1. May large archives be hashed (MD5/SHA-256)? Offer sampling (head/tail blocks) for 10 GB+ trees.
2. Keep a hash cache file so re-runs are fast?

## Do

- Hash every candidate data file; group by digest for byte-identical sets.
- Group separately by filename for same-name-different-content collisions.
- Estimate reclaimable bytes if duplicates were staged once.

## Record

- Duplicate groups with member paths, sizes, and digests.
- Which member is canonical (prefer the well-oriented tree, then newest header date).

## Hand to `load-manifest`

Only canonical members may enter the load manifest; the rest stay referenced, never staged.
