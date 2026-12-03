# API key record ID investigation

`POST /sandbox/run` validates an API key using the `api_keys_by_hash` index, reads the resulting record, and then passes its `RecordId` to `recordUse` to update the usage counters. The reported failures occurred during these database operations.

## Observations

- One request logged `found recordID: 2:2` and then failed its first record read with `Invalid slot ID`. The index lookup returned a slot outside the page's current slot count. The reason for that result is not yet established.
- A newly issued key successfully read the row at page 2, slot 3 during validation.
- The new key's subsequent usage update failed with `Attempt to read invalid page`. That error is emitted when a requested page ID is outside the database's valid page range. A previous run logged an unusually large ID, `39582418599947:942944256`, immediately before the same error.
- In a separate reproduction using a fresh test database, a newly issued key's index lookup logged page 2, slot 0, but the first record read failed with `Attempt to read invalid page`. This suggests the corruption may also occur before or during that first read.

## Likely area to investigate

The index lookup's temporary result owned the returned `RecordId`, but `validateKey` resolved its payload without making an owned copy. In an isolated reproduction, the ID was valid at the caller's log and corrupted at entry to `getById`. Cloning the ID inside the match kept it alive: the same reproduction then read the record and successfully recorded usage. `validateKey` now makes that owned copy.

The earlier invalid-slot result could also arise from a corrupted ID. An incorrect or stale index entry remains possible, but the logs do not establish either cause. The existing database has not been deleted or rebuilt.

## Related behavior

The `recordUse` error branch in `src/auth/mod.af` now returns an error response after logging the failure. This prevents a request from proceeding without recording usage.
