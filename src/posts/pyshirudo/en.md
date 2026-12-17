---
title: Introducing pyshirudo, an experiment in live patching Python with AI
description: While teams test a dependency upgrade, pyshirudo uses AI to propose a temporary patch, tests it in a sandbox and loads it into a running Python service.
date: 2026-12-17
---

Imagine you run an online shop. The library that handles product images has just released a security update. You can download it right now. Before you deploy it, though, you need to check that the shop can still import suppliers’ photos, display thumbnails for older products and accept uploads from customers.

While those tests run, could you stop just the calls that trigger the vulnerability and leave the shop open for everyone else?

That question led us to build **pyshirudo** at Eisoptric. Inspired by [Shirudo from OpenAI and Cisco](https://openai.com/index/introducing-shirudo/), we developed an independent prototype for CPython that can load, observe and withdraw a patch while a service is running.

We call each small patch an *upatch*. It guards a single Python function in a particular version of a package. **AI writes the check. When a request comes in, the service runs the Python code it has already loaded. It never needs to call a model to decide what to do with that request.**

## A 13-pixel thumbnail

We started with a rule we could follow all the way through our demo shop, Corner Shop. We wrote it by hand to refuse requests for thumbnails exactly 13 pixels wide. We picked 13 as a convenient test value. There’s nothing unsafe about that width.

```python
def photo(sku, fmt="jpeg", width=None):
    if width == 13:
        raise Blocked("synthetic photo-width policy")
    return original(sku, fmt, width)
```

The engine supplies `original`, which calls the shop’s existing image function, and `Blocked`, which signals a refusal. We added an exception handler to the demo shop to turn that refusal into an HTTP 422 response.

We sent the same thumbnail request to the same service at three stages.

| Patch state | What the shop did |
| --- | --- |
| Observing | HTTP 200. Returned the image and logged that the check would have refused the call. |
| Enforcing | HTTP 422. Refused the request. |
| Withdrawn | HTTP 200. Returned the image again. |

The process ID and the container’s start time stayed the same throughout. With enforcement on, both the guarded shop and an unpatched copy passed the same 26 business checks, including registration, checkout, payment and receipt printing.

This demonstration made no model calls. The hand-written rule let us test the mechanics in isolation. We could change what one function did, then undo that change, while the shop kept taking orders.

## How does a model get from an advisory to a check?

A security advisory rarely tells you exactly where to put an `if` statement or what it should say. That’s where we bring in the model.

A service first needs the **Target**, an engine installed to start with the application. It reports package versions and imported modules. The **Operator** looks up matching advisories in [OSV](https://osv.dev/). A model reads the advisory and the upstream changes, then proposes a function where a check might prevent the problem. Now we need evidence for that choice.

![The Operator tests the AI draft in a sandbox and signs the release. The Target fetches and verifies the patch, then checks incoming calls locally.](/media/pyshirudo/flow-en.svg)

**First we test the test.** A model writes a small program that calls the package and defines what counts as reproducing the problem. We run it in a sandbox against two releases. The problem must reproduce on the affected release and disappear on the upstream fix. Ordinary inputs must give consistent results across both. If the problem occurs without ever calling the chosen function, we can rule out a patch at that function alone.

**Then we test the patch.** The model writing the patch sees source code, the upstream changes and some examples. We hold back about 30% of the ordinary inputs. In separate calls, a model looks for cases the patch misses and legitimate inputs it breaks. For hidden failures the author gets the type of failure, a count and brief clues. We keep the exact inputs out of that feedback.

What do we gain from a second round of tests? In our December 5 experiment, 17 candidates passed a first round in which the tester could read the patch. We gave the tester a second round with the same code. It found problems in four of the seventeen. **Three of those four changed what happened to ordinary inputs.** For a shop, turning away a customer’s valid photo is a failure too.

After two consecutive clean rounds, we ask a model that hasn’t seen the patch to write a final set of tests. The same model can play all these roles in separate calls, so they may still share blind spots.

## How the patch reaches a running service

The Operator signs a manifest with ML-DSA-87. For each generated patch, the manifest specifies a package version, a target function and hashes of the target source file and patch. The Target periodically fetches the manifest, verifies the signature and checks the local version and file contents.

Other Python modules may already hold references to the function. If we simply assign a new function to the name in its module, those references still point to the old one. Instead, pyshirudo keeps the function object, checks that the parameters and closure are compatible, then replaces its [`__code__` attribute](https://docs.python.org/3/reference/datamodel.html#function.__code__). Calls already in progress finish on the previous code. The next call through an existing reference picks up the patch.

The dashboard shows which patches each service has loaded and how many calls a patch would have refused during observation. An operator can switch a patch to enforcement or withdraw it. The prototype also supports automatic promotion based on elapsed time and reports from the services. A refusal count alone can’t tell us which calls were attacks and which came from legitimate customers.

[![The pyshirudo dashboard in Traditional Chinese, showing one shop instance, 93 matching advisories and 23 patches in enforcement mode.](/media/pyshirudo/operator.png)](/media/pyshirudo/operator.png)

## What happened when we tested the whole shop?

In that December 5 experiment, we ran the full AI patching workflow on Corner Shop’s dependencies. The scan matched 93 advisories. Twenty-three patches passed validation and entered enforcement, covering 26 advisories. Several advisories involved the same function and could share a patch.

We then had a testing agent interact with two copies of the shop over HTTP. When a test reproduced a problem on the unpatched copy, we ran the same test against the guarded one. The numerator in each column counts **cases that no longer reproduced** on the guarded copy. The last column includes only cases with a matching patch in force.

| Tester access | All cases | With patch |
| --- | --- | --- |
| Public information | 6 / 15 | 5 / 10 |
| Staff account | 9 / 18 | 8 / 12 |
| Shop source code | 11 / 21 | 11 / 15 |

Take the last row. Of the 21 cases that reproduced on the baseline, 15 had a matching patch in force. Eleven of those no longer reproduced. Four still did. In three of those four cases, the matching patch even logged a refusal. That’s why we test over HTTP. A function can refuse a call while the original problem remains visible from outside the shop. [Download the aggregate HTTP results (CSV)](/media/pyshirudo/http-results.csv)

pyshirudo is a research prototype. These observations come from one demo service and model-generated tests. The engine works with eligible pure Python functions. It cannot directly replace C functions in native extensions. Patches run in the application’s own process, so the service must trust the operator that signs them.

At Eisoptric, pyshirudo gives us a way to study [AI agent oversight](https://eisoptric.com/research#agenda) in running software. When a model proposes a change to a service that’s taking orders, the person responsible for the rollout should be able to see which function would change, what evidence supports that choice and what remains untested.

For the shop we started with, the best outcome is that the updated dependency passes its tests, the upgrade ships and the temporary patch can come out.
