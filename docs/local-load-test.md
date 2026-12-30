# Local workspace load check

Run from this repository with Node 20.19 or newer and the existing npm dependencies installed:

```sh
node scripts/load-test.mjs --requests 40 --concurrency 4
```

The runner starts its own dev server on `127.0.0.1` with `WADDLE_FAKE_DB=1`. Its child process gets a small environment with no Supabase or provider credentials. Each concurrent worker owns one synthetic group under the fake signed-in account. One quarter of measured requests save a changed group name with the latest revision; the others read it. The runner stops the child server when it finishes or fails.

Output is one JSON line with the exact commit, Node version, operation counts, elapsed time, request rate, p50/p95/p99 latency, and errors. The seed requests are excluded from the measured counts. The hard limits are 300 measured requests, 16 concurrent workers, a 15 second measured window, and 3 seconds per request. A nonzero exit means a request failed or the requested count was not completed.

This measures the HTTP handler and in-memory fake persistence on the local Mac. It does not measure PostgreSQL, Vercel, real sign-in, production traffic, or a release candidate's deployed capacity.
