
## Owner protocol decision and P0 closure evidence — 2026-12-29

- In Pachat message 491, the owner explicitly adopted `SANAA-QA-PROTOCOL-v1.3` as the reference for the six-round comparison instead of v1.2. This resolves the protocol-version decision for the archived comparison only.
- SHA-256 verification was rerun from the six-round directory against `reports/SIX-ROUND-SHA256.txt`; all six JSON files matched their recorded hashes.
- The six-round result does not establish a performance improvement: original median 55.32 FPS versus development 54.72 FPS (-1.1%), with differences within run-to-run noise. The correct total count of frames over 33 ms is four (two in original round 1 and two in development round 2); the per-version median is zero.
- `SANAA-002/reports/P0-CLOSURE-REPORT-2026-12-29.md` now consolidates P0 evidence, source boundaries, physical-device results, hash verification, and remaining notes.
- The owner explicitly stated that this is not approval to start P1 or modify the official repository, and retained final P0 approval pending review of the closure report. P0 remains **PENDING REVIEW** and P1 remains blocked.
