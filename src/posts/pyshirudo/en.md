---
title: How a failed update removed a working Python patch
description: We interrupted a single file read during a pyshirudo update. The service kept running, the signature checked out, and the working patch disappeared. What evidence should we require before an AI-generated patch goes live?
date: 2026-12-17
---

The result that worried us was `4`.

We had picked a two-line function for the test.

```python
def plain(x):
    return x * 2
```

We called `plain(2)` every time. The first patch added one to the original result, so we expected `5`. The second added two, so we expected `6`. That gave us a way to tell which code was running without having to trust the dashboard.

During the update, we made a single read of the second patch fail. The function returned `4`. We made the file available again and let the engine sync three more times. We got `4` every time.

We induced this failure in an isolated test. No production service was involved.

## The manifest arrived before the code

We built pyshirudo at Eisoptric as an independent research prototype inspired by [Shirudo, from OpenAI and Cisco](https://openai.com/index/introducing-shirudo/). Suppose a Python dependency has an upstream fix, but a service still needs time to test the upgrade. Could a model write a small check to protect the service in the meantime?

We call that check an *upatch*. A model proposes one, and we test it in a sandbox using the affected release and the upstream fix as references. If it passes, the operator signs a manifest naming the target function, the package version and the digest of the patch file.

An engine inside the running CPython process verifies the manifest, fetches the file and checks its digest. For an eligible pure Python function, the engine replaces its [`__code__` attribute](https://docs.python.org/3/reference/datamodel.html#function.__code__). Code that already holds a reference to the function picks up the patch on its next call. Calls in progress finish on the old code.

We interrupted each of those two reads in turn.

![The first patch returned 5, even when the manifest was unavailable. Once the engine accepted the new manifest but failed to read the patch, it returned 4. Three more syncs returned 4. A fresh engine returned 6.](/media/pyshirudo/update-en.svg)

When the manifest was unavailable, the engine kept the first patch. Once it accepted a new manifest with a different digest for the same patch ID, it unloaded the old patch **before** fetching its replacement. When that read failed, the engine recorded the pair of patch ID and digest in a set of entries it considered settled.

On each subsequent sync, the engine saw the same pair and skipped it. **After the file became available, the engine made zero further attempts to read it.** A fresh engine reading the same signed manifest and file returned `6`.

Two changes have to work together. The engine should fetch, verify, compile and check the compatibility of the replacement while the current patch stays active. It should switch only when the replacement is ready. It also needs to retry transient read failures. Either change alone leaves room for a gap in protection or a patch that never updates.

An explicit withdrawal in a signed manifest is a separate instruction. The engine should still remove that patch, and we need a test for that too.

The dashboard should also answer two questions side by side. Which manifest did the engine accept? Which code will the next request run? In our test the answers were the second manifest and the original, unpatched function.

## Fifteen minutes of observation, zero calls

By default, pyshirudo starts with a fifteen-minute observation period. The patch records calls it would refuse and lets the original function run.

We left the target module unimported. The engine reported `pending`. At 899 seconds on a simulated clock, the manifest still specified observation mode. At 900 seconds, the operator switched it to enforcement.

There was a reason for that choice. Some modules load only when the first request arrives, and we wanted protection as early as possible. But how much evidence of compatibility did those fifteen minutes buy us?

We tried a patch that raised a `TypeError` before calling the original function in observation mode. The first three errors reached the caller. The circuit breaker tripped on the third, and the fourth call succeeded. Observation mode lets a call through when a patch deliberately refuses it. A programming error in the patch can still break the request.

A blanket rule to retry the original function on error would introduce a different problem. Imagine a function that creates an order. If the patch fails while inspecting the return value, calling the function again could place a second order.

That gives us a regression test for observation mode. Have the patch fail once before the original function runs and, in a separate test, after it returns. In each case the customer should receive the correct order number and the database should contain exactly one new order.

We would give patches that have never run a separate status and leave low-traffic cases for human review. Automatic promotion should require a representative sample of calls and a comparison of error rates and latency against an unpatched control. [Google’s SRE guidance on canary releases](https://sre.google/workbook/canarying-releases/) describes how to choose those signals.

## Two package versions shared one identity

We also simulated a rolling upgrade. One group of services still used version 1.0 and another had moved to 1.1. The same advisory applied to both.

The scanner distinguished the versions. The build system used just the package name and advisory ID to name both the directory and the patch. After we published both in sequence, the history contained two entries, but the manifest only instructed services to load the patch for 1.1.

We would include the package, version, advisory and target function in the identity used throughout the build and release process. A regression test should run both versions at once, verify that each loads its own patch, then withdraw one and confirm the other stays active.

## What would justify a rollout?

On December 5 we ran a separate evaluation on Corner Shop, our demo service. Across the 23 accepted patches, none of the 242 attack inputs in the final function-level tests produced the harmful effect the test checked for. Another 242 ordinary inputs retained their original behaviour.

We then gave a testing agent access to the shop’s source code and had it test two copies over HTTP. This white-box evaluation reproduced 21 cases on the unpatched copy. In 15 of those cases the guarded copy had a matching patch in enforcement mode. Eleven no longer reproduced. **Four still did. In three of those four, the matching patch had even logged a refusal during the test.**

The two evaluations used different inputs and counted different things. The logs alone cannot tell us which call was responsible for the final outcome. A reviewer needs to see both what the patch did and what happened to the person using the service. [Download aggregate HTTP results for all three test settings (CSV)](/media/pyshirudo/http-results.csv)

These changes are still proposals. Our first acceptance test for the next version would use that same two-line function. Fail the read, restore the file and issue no withdrawal. **We want to see `5` until we see `6`, without a single `4` in between.**
