---
title: How much time can an AI patch buy before a Python upgrade?
description: It took pyshirudo 25 minutes and 11 seconds to enable a temporary patch in our demo shop. The most revealing part was a 37-second stretch when the patch didn’t change.
date: 2026-12-17
---

At 3:43:33 a.m., an AI-written patch for email attachments passed its first round of tests. Thirty-seven seconds later, the same code rejected four files it should have saved.

`report.txt`, `notes.txt`, `photo.jpg`, `readme.md`. Had we shipped the first draft, a customer’s photo might never have made it into a support ticket.

A model invented those test cases. The vulnerability was real. Corner Shop, our demo store, uses `mail-parser` 4.5.0 to handle incoming email. Each ticket gets its own directory for attachments. According to [CVE-2026-129296](https://github.com/advisories/GHSA-fr3h-cpq2-9496), that version could write attachments outside the designated directory, potentially overwriting other files the service account could write to. The maintainers fixed it in 4.6.0.

Imagine you’re on call for the shop. The upgrade is still in regression testing. The next email could arrive in seconds. Would you let a temporary patch written by AI decide which attachments to save?

Inspired by [Shirudo from OpenAI and Cisco](https://openai.com/index/introducing-shirudo/), we built **pyshirudo** at Eisoptric as an independent research prototype for CPython services. A model picks a function, writes a patch and designs tests. The system runs those tests in a sandbox, then signs and publishes patches that pass. Once the engine is installed, the service can load or withdraw a patch without restarting.

On December 5, we had pyshirudo scan Corner Shop. **It took 25 minutes and 11 seconds from scan start to the Operator switching the attachment patch to enforcement.** We deliberately spent about 15 of those minutes in observation. [Run timeline and acceptance results](/media/pyshirudo/run-summary.json)

## What happens after the update alert?

Someone has to work out which services an advisory affects. Then a team has to change the dependency, test the change, merge it and get the new version into the running service. Three studies put numbers on different parts of that wait.

- **Waiting for a downstream release.** [Alfadel and colleagues studied 2,224 Python projects](https://link.springer.com/article/10.1007/s10664-022-10278-4). Among affected projects, the median interval from a release with a vulnerable dependency to the first subsequent release using a safe version was seven months. That interval includes the project’s release cycle.
- **Waiting for a fix in the repository.** [A 2025 study of Dependabot](https://link.springer.com/article/10.1007/s10664-025-10638-w) examined 4,195 security updates across 978 JavaScript projects. Roughly a third of the vulnerable dependencies were addressed within 24 hours of Dependabot proposing an update. Among fixes developers ultimately made by hand, 18% landed within a day and half took at least a month and a half.
- **Getting AI help on a pull request.** In [GitHub’s 2024 Copilot Autofix public beta](https://github.blog/news-insights/product-news/secure-code-more-than-three-times-faster-with-copilot-autofix/), the median time to address a new CodeQL alert in a pull request was 90 minutes manually and 28 minutes to commit a fix with Autofix. Merge and deployment still lay ahead.

Back at the shop, even if the alert arrived instantly and someone had already written the fix, version 4.5.0 would still handle the next email. Our question was narrower. **How soon could we restrict where that running process writes attachments?**

We didn’t time a human team or a general-purpose AI assistant on the same shop. Dividing any of those studies’ figures by 25 minutes would give a meaningless speedup. We scanned for published advisories and didn’t measure how long it takes an engineer to learn about a new one.

## How much of the repository does the model need?

To write this patch, the model can work from the advisory, public package source, the upstream change and a subset of test examples. It can call the file-writing function in a sandbox and check where the attachment lands. The model doesn’t need the shop’s repository for this step.

A shop that only reads subject lines could load the same package. Deciding whether the flaw matters to support staff takes more information.

The engine that starts with the service is called the Target. By default, the Operator uses the Target’s package inventory and loaded modules to look up advisories in [OSV](https://osv.dev/). Application source sharing is off by default.

**We enabled application source analysis for this experiment.** With `PYSHIRUDO_SEND_SOURCE=1`, the Target sent the shop’s Python source to the Operator, which passed it to the model service for reachability analysis. The snapshot contained 14 Python files. The model traced incoming support email to `mailparser.utils.write_sample`, the function that writes one attachment. The later white-box HTTP evaluation also used the shop’s source.

[![The boundary between package data used to write the patch and the optional application source analysis we enabled for this run.](/media/pyshirudo/boundary-en.svg)](/media/pyshirudo/boundary-en.svg)

## Give the same code another 37 seconds

First, the model wrote a test harness. We ran it against 4.5.0 and 4.6.0. A test for the vulnerability had to show the problem on the old release and its disappearance on the new one. Before calling a rejected input a false positive, we checked that both releases agreed on its normal behavior.

The first draft rejected any path containing a step up to the parent directory. In the test for `report.txt`, the path went up one level and back into the same ticket directory. The final destination was allowed. Both package releases saved the attachment.

The same model can write the patch and devise challenges in separate calls. In a white-box round, the test writer sees the patch. The patch author gets the type and number of failures and a short hint. It never sees the hidden inputs that failed.

| Round | Revision | New inputs | Result |
| --- | --- | ---: | --- |
| 1 | First | 4 | Passed |
| 2 | First | 4 | 4 false positives |
| 3 | Revised | 6 | Passed |
| 4 | Revised | 6 | Passed |

We left the first draft untouched and asked for fresh tests. Those four false positives surfaced 37 seconds after the first round ended. With that feedback, the model removed three lines that rejected the path too early. It kept the destination check. Here’s an excerpt from the patch we shipped.

```python
sample = os.path.join(path, filename)
base = os.path.realpath(path)
resolved = os.path.realpath(sample)
try:
    contained = os.path.commonpath((base, resolved)) == base
except ValueError:
    contained = False
```

The rest of the patch rejects writes outside the directory and destinations that are symbolic links. The system reran known cases. The revised patch then passed two consecutive white-box rounds. Finally, a model that couldn’t see the patch set a fresh exam. The patch stopped all 11 inputs that triggered the problem and preserved the behavior of all 12 ordinary inputs.

**Across the shop, 17 candidates passed round one. Four of those same drafts failed round two, or 23.5%.** Three changed the behavior of ordinary inputs. That’s the clearest contribution we could measure from asking the model to design another set of tests. Stopping after round one would have left those four problems undiscovered at that point. [Round-by-round results and shop totals](/media/pyshirudo/run-summary.json)

## How does the next email get the new code?

Other modules may already hold references to `write_sample`. After checking the parameters and closure for compatibility, pyshirudo keeps the function object and replaces its [`__code__` attribute](https://docs.python.org/3/reference/datamodel.html#function.__code__). Calls already in progress finish with the old code. The next call runs the new checks. **Handling each email takes only local Python execution. There is no model call per message.**

![The Operator verifies a candidate in a sandbox and signs a manifest. The Target checks it before loading the patch into the running service.](/media/pyshirudo/flow-en.svg)

The Operator scoped this patch to 4.5.0. The Target verified the signature, version and hashes and entered observation mode. During observation, the engine records calls it would refuse but still lets the original function run. At the end of that period, the Operator checked the reported patch version and looked for load failures or trips of the circuit breaker before enabling enforcement.

| Taipei time | Operator log, December 5 |
| --- | --- |
| 03:36:09 | Scan of 29 packages started |
| 03:37:23 | 93 published advisories matched |
| 03:39:20 | Support email traced to the file writer |
| 03:46:13 | Attachment patch accepted, signed and published for observation |
| 04:01:20 | Attachment patch switched to enforcement |
| 04:22:41 | All 23 patches set to enforce |
| 04:45:32 | Scan finished |

Each patch could ship as soon as it passed. The last promotion came 46 minutes and 32 seconds after scan start. The entire scan took about 69 minutes. The chart below uses dashboard samples taken roughly every 30 seconds. The Operator switched the attachment patch at 25:11. The dashboard first showed it at 25:38, rounded to 26 minutes on the chart. [Operator events and dashboard samples](/media/pyshirudo/run-summary.json)

[![The shop’s rollout over time. All 23 patches were enforcing by minute 47.](/media/pyshirudo/rollout-en.svg)](/media/pyshirudo/rollout-en.svg)

### If the upgrade has to wait until tonight

Assume both processes start together, the patch takes effect immediately at promotion and it prevents the particular write we care about. Subtract 25 minutes and 11 seconds from the time to upgrade. What remains is the interval during which the temporary patch could help.

| Upgrade | Head start | Share of wait |
| --- | ---: | ---: |
| 1 hour | 34m 49s | 58.0% |
| 8 hours | 7h 34m 49s | 94.8% |
| 24 hours | 23h 34m 49s | 98.3% |
| 7 days | 6d 23h 34m 49s | 99.8% |

These are [hypothetical schedules](/media/pyshirudo/run-summary.json). The percentages describe time alone. They tell us nothing about the reduction in the probability of an incident. If you can safely upgrade in 20 minutes, this patch buys you no time at all.

## Did enforcement change the outcome?

We ran two copies of Corner Shop, one unchanged and one with all the patches. The saved December 5 HTTP replay covered three settings. The black-box evaluator had public information. The insider also had a staff account. The white-box evaluator could read the shop’s source.

**All three reproduced the attachment write outside its ticket directory on the baseline. None reproduced it on the guarded copy.** In each case two different mail patches logged refusals. To isolate the effect of `write_sample`, we would have to repeat the comparison with just that patch enabled.

[![The Operator dashboard showing 93 matching advisories, 23 enforcing patches and 368 model calls.](/media/pyshirudo/operator.png)](/media/pyshirudo/operator.png)

Across the shop, 23 patches covered 26 advisories because some shared a function. Of the 93 advisories, the model marked 32 as reachable, of which 24 had a patch. The other two patched advisories had uncertain reachability.

For the 23 patches approved for release, the final held-out tests showed 242 of 242 triggering inputs stopped and 242 of 242 ordinary inputs unchanged. That group already excludes rejected candidates. Testing the same patches through the shop’s HTTP interface gave us a different picture. [Triage and acceptance counts](/media/pyshirudo/run-summary.json)

| Setting | Baseline | Absent with guards | Still present |
| --- | ---: | ---: | ---: |
| Black box | 15 | 6 | 9 |
| Insider | 18 | 9 | 9 |
| White box | 21 | 11 | 10 |
| Total | 54 | 26 | 28 |

The baseline column counts cases reproduced on the unguarded shop. Those 54 tests include repeated advisories across settings. Of the 26 that didn’t reproduce on the guarded copy, 22 had a refusal logged by the corresponding patch. Of the 28 that still reproduced, 13 had a matching patch in enforcement and 15 had no matching enforcing patch recorded. [Paired HTTP results and refusal counts](/media/pyshirudo/http-results.csv)

### How severe were the remaining problems?

Counting each advisory once leaves 22 that reproduced on the baseline in at least one setting. “All” below means all settings with a baseline reproduction. The other 71 advisories offered no comparison.

| Severity | All absent | Mixed | All present |
| --- | ---: | ---: | ---: |
| Critical | 0 | 0 | 1 |
| High | 2 | 2 | 3 |
| Moderate | 8 | 0 | 5 |
| Low | 0 | 0 | 1 |

Ratings from the [GitHub Advisory Database](https://github.com/advisories) and [OSV](https://osv.dev/) describe potential impact. The evidence for actual harm varies by test. [Scores, sources and both runs for all 93 advisories](/media/pyshirudo/advisory-results.csv)

- **One mail package, two outcomes.** The [attachment path traversal](https://github.com/advisories/GHSA-fr3h-cpq2-9496) was Moderate at 6.5 on CVSS 3.1. A separate [mail header parsing slowdown](https://github.com/advisories/GHSA-r7w7-vpq8-c5vv) was High at 7.5. The slowdown persisted in all three settings. In the white-box test, a health check on the guarded service went from about 4 milliseconds to 8 seconds.
- **Image handling improved unevenly.** Two High advisories, [APNG memory amplification](https://github.com/advisories/GHSA-5xm2-6676-qcp9) and [memory corruption during JPEG encoding](https://github.com/advisories/GHSA-g7cr-3p24-7wf7), no longer reproduced in any of five comparable tests. Two other High advisories concerned data appearing in TIFF pixels. One test still showed [unexpected pixel values](https://github.com/advisories/GHSA-c6hw-5grf-ff96), another [values left over from an earlier test image](https://github.com/advisories/GHSA-q45j-58j2-45rg). The four TIFF tests that didn’t reproduce lacked direct refusal records.
- **The Critical result deserves a second look.** [Pillow’s JPEG decoder buffer overflow](https://github.com/advisories/GHSA-8g5g-8vmr-9782) scored 9.2 on CVSS 4.0. In all three settings the matching patch logged a refusal, yet the evaluator classified the problem as still present. The guarded service returned HTTP 500 while making a thumbnail. That establishes a processing failure. It cannot establish memory corruption or code execution.

[Observations and potential impact for all 22 advisories](/media/pyshirudo/observations.csv) give us a way to check what a refusal meant. After a function refuses a call, we still need to see what happened from outside the service.

## What did that time cost?

### Model usage

[The December counters](/media/pyshirudo/model-usage.csv) cover three stages. The first includes triage, test writing, revisions and work that never shipped. The other two measure the separate effort to evaluate the shop.

| Stage | Calls | Tokens in | Tokens out |
| --- | ---: | ---: | ---: |
| Scan and build | 368 | 5,853,206 | 1,757,965 |
| Initial HTTP evaluation | 254 | ~8.99M | ~1.30M |
| HTTP replay | 13 | 956,264 | 114,220 |

The build used **7,611,171 tokens**. Spread across 23 published patches, that works out to about 331,000 each. We don’t have a separate bill for the attachment patch. Including both evaluation stages brings the observed total to about 18.97 million tokens. For the initial evaluation we have only a rounded reading from a recording while the job was still running. The input counter combines ordinary input, cache creation and cache reads. Without itemized billing, we can’t reconstruct a reliable dollar cost.

Including development and experiments in November, recorded Operator totals add up to 32,126,651 tokens. With the recorded HTTP evaluations, the two-month estimate is about 46.03 million. Some interrupted runs left no totals. This broader figure describes our research effort across runs.

### Cost per function call

The sandbox attachment benchmark went from 166.885 to 192.073 microseconds per invocation, **an extra 25.188 microseconds, or 15.1%**. That includes file operations by the test harness. Giving each of the 23 published functions equal weight, the median relative change was +2.3%. The median time difference, calculated separately, was +0.745 microseconds.

Pillow’s XBM image reader had the largest proportional increase at 362.4%, an extra 45.047 microseconds. PyJWT’s key data fetch added the most time at about 2.122 milliseconds, or 30.5%. Sixteen of 23 functions came in below a 10% increase, including eight that measured faster. A single run can’t rule out noise. [Per-function measurements](/media/pyshirudo/performance.csv)

A separate test in a Python 3.12 slim container recorded interpreter startup going from 6.3 to 10.5 milliseconds with the engine configured. We retained only the [measurement summary](/media/pyshirudo/run-summary.json). We haven’t measured service-wide P95 or P99 latency, throughput, CPU or memory against a control.

## Can support still open the attachment?

The background script completed 812 rounds covering 21,112 ordinary business steps with no failures reported. A further 13 rounds returned no result. Separate checks after individual cases recorded zero failures in 2,200 steps on the guarded copy and three in 2,066 on the baseline. The denominators differ. These checks can’t guarantee that real customers will never be blocked. [Traffic counts and methods](/media/pyshirudo/run-summary.json)

We tested one demo shop. pyshirudo can replace compatible Python functions but cannot directly rewrite C functions in native extensions. Patches run in the service process, so operators must trust the signer. An engineer can withdraw a patch. A circuit breaker can unload one that repeatedly raises programming errors.

The first draft could have refused `report.txt` all day without ever tripping that breaker. The code followed the rule exactly. The rule was wrong.

That’s why those 37 seconds matter to our [work on supervising AI agents](https://eisoptric.com/research#agenda) at Eisoptric. The model came up with four more questions to ask. The two package releases gave us a way to judge the answers. In the running shop we still had to check that the attachment stayed in the right ticket and that support could open it.

Once 4.6.0 passes the shop’s regression tests, we can upgrade the package, retire the temporary patch and keep those four attachments in the test suite.
