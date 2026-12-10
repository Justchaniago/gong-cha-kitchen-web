# Outlet synchronization

The n8n ledger is the shared source of truth for app entries. Google Sheets is
updated from that ledger. Manual changes made directly in Sheets are not
imported into the app.

## Read path

- Dashboard, Production, and Waste refresh every 15 seconds while visible.
- Returning from the background or restoring connectivity triggers a refresh.
- State requests use the current outlet session in the Authorization header.
- A response is applied only to the date/outlet requested. A response started
  before a local mutation is discarded.
- Pending SKUs retain their local view until their queue is acknowledged or
  explicitly reconciled. Other SKUs continue to refresh.
- Zero totals and deleted batches are synchronized. Open quantity/delete
  dialogs are not replaced by background updates.
- Search filters are reapplied after a report refresh.

## Write path

Every entry has a stable ID and revision. Every request has a separate operation
ID, retained across retries.

- `create`: adds a batch to the current server total; it never replaces a total
  calculated on another phone.
- `edit` / `delete`: operate on one batch ID and require its expected revision.
  Concurrent edits to the same batch return HTTP 409.
- Repeated operation IDs are acknowledged without applying the mutation twice.
  Reusing an operation ID with a different payload is rejected.
- The server resolves SKU rows from its own catalogue. Only quantity cells are
  updated; product names and formula cells are not written.
- The server serializes ledger and Sheet updates with a file lock. Successful
  responses are sent after the Sheet node completes. A failed Sheet update
  remains retryable without reapplying the ledger mutation.
- Workflow timeout: 60 seconds. An abandoned lock expires after 120 seconds;
  the next request can recover it. This is a single-VM design, not a distributed
  database transaction.

## Offline queue and conflicts

The localStorage outbox is persisted before the UI accepts a change. A failed
request is retained indefinitely, with a 20-second request timeout and capped
backoff. There is no retry-count deletion policy.

The current session is injected only for that session's outlet. Pending entries
for other outlets remain on the device. Web Locks serialize queue changes and
flushes across browser tabs where supported; older browsers should use one app
tab per device.

Conflicting and invalid operations stay saved as **Sync needs review**. The
dashboard status and report's Review button allow explicit reconciliation:
show the server total and queued change, then ask whether to discard that
queued change and keep server data. Cancel preserves it.

Older queued replacement totals cannot safely be converted into batches: their
original server baseline is unknown. They are held for review rather than
replayed or silently dropped. Do not clear site/app storage to fix a queue.

## Existing data

Older audit events contain cumulative replacement totals, not reliable batch
records. Existing totals are preserved as a single **Earlier total** record.
New batches have exact individual IDs and revisions. Historical batch counts
are not invented from audit events.

## Rollout and verification

Deploy the server protocol before the matching client files, then bump the
service-worker cache. Reload/reopen all web/PWA clients after deployment.
Older native APK bundles need a separately approved rebuild before using this
protocol; legacy unversioned writes are rejected.

The server builder and isolated verification scripts are maintained at
`/Users/f/Projects/local-server/n8n-workflows/`:

- `build_v2.py`
- `verify_sync.cjs`: in-memory filesystem/Sheets checks for locking, canonical
  rows, duplicate retries, revision conflicts, deletes, legacy totals, failure
  recovery, and corrupt-storage rejection.
- `verify_client_sync.cjs`: two independent browser contexts against that
  generated workflow, covering concurrent additions, lost responses, conflict
  review, filter preservation, dashboard authentication, and zero totals.

Never publish generated workflow JSON: it includes server credentials.
