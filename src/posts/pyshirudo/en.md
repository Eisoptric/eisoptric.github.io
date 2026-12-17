---
title: Can AI patch a running Python service? Inside pyshirudo
description: We gave a model a security advisory and asked it to choose a function and write a patch. A demo shop’s support inbox let us test what that patch actually did.
date: 2026-12-17
---

`report.txt`, `notes.txt`, `photo.jpg`, `readme.md`. In one of our tests, the old library saved all four attachments. So did the updated library. With our first AI-generated patch in place, the old library refused every one.

At Corner Shop, our demo store, a customer email opens a support ticket. The shop creates a directory for that ticket and saves the attachments there. It uses `mail-parser` 4.5.0. A [security advisory](https://github.com/advisories/GHSA-fr3h-cpq2-9496) describes how that version could write an attachment outside the intended directory. The maintainers fixed the problem in 4.6.0.

Suppose you run the shop and the upgrade is still going through regression tests. Could you keep the old version’s writes inside the ticket directory while customers keep sending in photos and receipts?

Inspired by [Shirudo from OpenAI and Cisco](https://openai.com/index/introducing-shirudo/), we built **pyshirudo** at Eisoptric as an independent research prototype for CPython. A model reads an advisory, picks a function and writes a temporary patch. The system tests the patch and can load it into a running service. The service needs our engine installed ahead of time. Once it’s running, you can apply and withdraw patches without restarting it.

On December 5, we ran pyshirudo against the shop’s 29 dependencies. About 47 minutes into the run, 23 patches were in enforcement mode. One of them guarded the function that saves attachments.

## Does the AI need to read the whole repository?

**The model can write a patch for `mail-parser` without seeing the shop’s source code.** We can call the package function directly and check where the attachment lands without even starting the shop.

Our engine, the Target, starts with the shop and reports package versions and loaded modules. Application source sharing is off by default. The Operator, which coordinates the work, looks up matching advisories in [OSV](https://osv.dev/). After reading the advisory and the upstream changes, the model picked `mailparser.utils.write_sample`, the function that writes one attachment to disk.

The model writing the patch receives the advisory, the public package code that defines the function, the maintainers’ fix and a selection of test examples. pyshirudo can install both package versions in a sandbox to test the patch.

But seeing that the shop imports a mail library tells us little about whether it saves attachments. A shop that only reads subject lines might import exactly the same modules.

**We enabled the optional source analysis for the December 5 experiment.** With `PYSHIRUDO_SEND_SOURCE=1`, the Target sends the application’s Python source to the Operator, which passes it to the model service for analysis. In this case the model traced a path from the support inbox to `write_sample`, so the function stayed on the list.

With analysis off, pyshirudo can still generate and test patches. It may do extra work on functions the shop never calls.

[![The Target reports package versions and imported modules by default. The Operator uses public package information to select a function, then AI drafts a patch for sandbox testing. Dashed arrows show optional source analysis, enabled in this run to check whether the shop calls the function.](/media/pyshirudo/boundary-en.svg)](/media/pyshirudo/boundary-en.svg)

## What did the first draft get wrong?

**Just three lines of code separated the first draft from the patch the shop loaded.**

We call the small patch guarding a function an *upatch*. In the first draft, the model checked the filename for any path component that meant “go up one directory.” If it found one, it refused the call. If the name passed that check, the patch also resolved the destination and checked that it was inside the intended directory.

In the first round of white-box testing, a model could read the entire patch and look for mistakes. It came up with four new inputs. None exposed a problem. We left the code untouched and asked for another round.

That’s where the four attachments came from. Take `report.txt`. Its test path went up one directory and then back into the original inbox. The file still landed inside the intended directory. Both the old release and the upstream fix saved it. Our patch refused it before it ever checked the destination.

All four attachments were test cases a model had invented. Why trust the model writing the tests over the model writing the patch?

## Checking the tests against two releases

We can use the same model in separate calls to write and test a patch. The upstream release gave us a way to check both judgments.

Before drafting the patch, a model wrote a small test program. It called `write_sample` in a sandbox, listed the files written inside the directory and checked for changes outside it. We ran the program against both 4.5.0 and 4.6.0. A test for the vulnerability had to reproduce the problem on the old release and stop reproducing it on the new one. To count a change as a false positive, we first checked that both releases agreed on the ordinary input.

The model writing the patch saw only some of the ordinary examples. When it failed a hidden test, it got a failure category, a count and brief hints. We kept the inputs themselves out of that feedback. Would the model find the rule that was too strict?

**The entire revision was a three-line deletion.** The model removed the early rejection based on the filename. It kept the destination check it had already written. Here’s an excerpt from the patch we published.

```python
sample = os.path.join(path, filename)
base = os.path.realpath(path)
resolved = os.path.realpath(sample)
try:
    contained = os.path.commonpath((base, resolved)) == base
except ValueError:
    contained = False
```

The rest of the patch refuses writes outside the directory and rejects symbolic link targets. Calls that pass the checks go to the original function.

| Round | Draft | New inputs | Findings |
| --- | --- | --- | --- |
| 1 | First | 4 | None |
| 2 | First | 4 | 4 false positives |
| 3 | Revised | 6 | None |
| 4 | Revised | 6 | None |

The system replayed the earlier failures. The revised code also passed two consecutive rounds with the patch visible to the tester. For a final exam, a model wrote fresh tests without seeing the patch. All 11 inputs that previously triggered the problem stopped doing so, and all 12 ordinary inputs retained their original behavior.

Across the shop, 17 candidates passed their first white-box round. **Four of those 17 failed the second round with exactly the same code.** Three of the four changed what happened to ordinary inputs.

## How the next email picked up the patch

Other modules might already have imported `write_sample`. Assigning a new function to the name in its module would leave those references pointing at the old function.

pyshirudo keeps the function object. Once it checks that the parameters and closure are compatible, it replaces the function’s [`__code__` attribute](https://docs.python.org/3/reference/datamodel.html#function.__code__). Calls in progress finish on the previous code. When the next email arrives, even a caller holding an old reference runs the new check. **The inbox runs local Python code. It makes no model call to decide whether to save an attachment.**

![The Operator tests the AI draft in a sandbox and signs the release. The Target fetches and verifies the patch, then checks calls locally.](/media/pyshirudo/flow-en.svg)

The Operator signed a manifest pinning the patch to `mail-parser` 4.5.0. The Target checked the signature, package version and hashes of the source file and patch. It started in observation mode, recording which attachments the patch would have refused while letting the original function run. After 15 minutes, the Operator checked that the service reported the expected patch and looked for load failures or a tripped circuit breaker. With those checks clear, it switched to enforcement automatically.

An engineer can withdraw a patch from the dashboard. By default, a circuit breaker also unloads a patch if its own code raises certain programming errors, such as `TypeError`, three times in 60 seconds. Those calls can still fail.

Our first draft could have refused `report.txt` all day without tripping the breaker. It was following its rules perfectly.

## How long did it take?

The first patch went out about eight minutes into the scan and was enforcing by minute 24. The attachment patch followed close behind. It entered observation around minute 10 and was enforcing by minute 26. We sampled the Operator roughly every 30 seconds to track the rollout across the shop.

[![The first patch was published around minute 8 and enforcing by minute 24. All 23 patches were enforcing by minute 47.](/media/pyshirudo/rollout-en.svg)](/media/pyshirudo/rollout-en.svg)

The full scan ran for about 69 minutes and made 368 model calls. Each patch could ship as soon as it passed. The shop’s 29 packages matched 93 advisories. The 23 patches covered 26 of them, since some advisories shared a function. In some of the remaining cases the model judged that the shop couldn’t reach the relevant code. In others, tests reproduced the problem without ever calling the selected function, so the system abandoned that patch location.

[![The Operator dashboard in Traditional Chinese shows 93 matching advisories, 23 enforcing patches and 368 model calls.](/media/pyshirudo/operator.png)](/media/pyshirudo/operator.png)

The check also had a cost each time it ran. In the sandbox, the median time per test invocation with ordinary attachments rose from about 167 to 192 microseconds. That includes the test program’s file operations. To find out how much longer a customer’s email took to process, we’d need to time the entire mail flow.

## Back in the support inbox

We tested two copies of the shop over HTTP. One ran unchanged. The other had all the patches enabled. In separate runs, a testing agent worked from public information alone, with a staff account and with access to the shop’s source code. In every setting the agent reproduced the out-of-directory write on the unpatched shop. None of the three tests reproduced it on the guarded shop.

One detail keeps us from giving `write_sample` all the credit. In each run, two different mail patches logged refusals during the test. To isolate this patch’s contribution, we’d need to repeat the test with just this one enabled.

The rest of the shop gave us another reason to look beyond refusal logs. With source access, the agent reproduced 21 cases on the unpatched shop. Fifteen had a matching patch in force. Eleven of those no longer reproduced on the guarded shop. Four still did. **In three of those four, the matching patch had logged a refusal.**

Our evidence comes from one demo shop. pyshirudo can replace eligible pure Python functions. It can’t directly change C functions in native extensions. A patch runs inside the shop’s process, so the service must trust the Operator that signs it.

At Eisoptric we’re using this case to study [how to supervise AI agents](https://eisoptric.com/research#agenda). The models writing code and tests can share blind spots. Even when a function reports that it refused a call, the person running the shop still needs to know two things. Did the attachment end up in someone else’s ticket? Can support still open the photo the customer sent?

Once 4.6.0 passes the shop’s regression tests, we can upgrade the library, withdraw the temporary patch and keep those four attachments in the test suite.

[Inspect the four rounds and rollout times (JSON)](/media/pyshirudo/run-summary.json) · [Download the shop’s aggregate HTTP results (CSV)](/media/pyshirudo/http-results.csv)
