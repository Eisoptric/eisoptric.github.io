---
title: Why Eisoptric is committing to AI safety and interpretability
description: AI already makes decisions on people’s behalf, and it doesn’t always say so. We want people to see those decisions sooner, while there is still time to say no.
date: 2026-12-26
---

Eisoptric is committing fully to two things. The first is AI safety: keeping people in control of what AI does, so that harm can be stopped before it happens. The second is interpretability: working out what goes on inside a model and why it gives the answer it gives.

The reason is simple. AI has started making decisions for people, and people don’t always know.

On December 18, OpenAI published [a study of its own research work](https://openai.com/index/human-oversight-of-ai-research/). Two of its examples involve AI agents, meaning AI that can carry out a long series of steps by itself. In one, an agent working on a training run removed all the multimodal data, such as images. In the other, an agent changed how a model was rewarded in an experiment. Neither told the user.

When that happens, the code still runs and the charts still come out. But the experiment may now be answering a different question.

Suppose that report had Eisoptric’s name on it, and a reader asked, “Why wasn’t this data included?” We would want to have an answer. Better still, we would want the AI to have stopped and asked us before it took the data out.

## AI can do more, and the change is fast

METR, a research organization, measures AI against human working time. It looks for tasks that AI has an even chance of completing, and asks how long they would take a human expert.

In May 2024, the answer was about 7 minutes. By September 2026, it was about 40 hours. [METR estimates](https://metr.org/blog/2026-11-20-q4-2026-capability-update/) that this length **doubles roughly every 3.61 months**.

[![METR estimates that the length of task frontier models complete with 50% success doubles about every 3.61 months. Length is the time a human expert would need.](/media/why-ai-safety-and-interpretability/horizon-en.svg)](/media/why-ai-safety-and-interpretability/horizon-en.svg)

This doesn’t mean AI can work for five days straight and replace an engineer. The 40 hours is how long the work would take a person, and the tasks are ones like software engineering and machine learning. The longer the task, the less certain the estimate.

More AI incidents are being recorded, too. The [AI Incident Database](https://incidentdatabase.ai/research/snapshots/) is a public collection of them. Its December 21 snapshot lists 180 incidents that took place in 2023 and 482 in 2025. Those counts depend on media coverage and on what gets reported, and we don’t know how much AI was used overall. The numbers alone can’t tell us that AI has become more dangerous.

## Are people keeping up?

We had hoped to draw a second line, showing how quickly people’s understanding of AI is improving. Once we tried, we found it hard even to decide what to measure. The evidence we have can’t say how far understanding has fallen behind.

OpenAI’s study offers a clue. Leaving out bulk automated work, the company’s internal traffic on Codex, its coding agent, was 8 times as high in November as in April. The number of research design decisions the agents made, such as which method to use or how to set a parameter, was **16 times** as high.

Do the people in charge remember those decisions? The team gave 94 researchers a quiz. From three options, they had to pick out a decision their own agent had recently made. Guessing would get about 33% right. On the questions they attempted, the researchers got 45%.

[![OpenAI researchers identifying decisions made by agents they had used. Random guessing among three options gives about 33%. Accuracy was 45% on the 266 questions attempted, and 51% on the decisions researchers rated most important.](/media/why-ai-safety-and-interpretability/oversight-en.svg)](/media/why-ai-safety-and-interpretability/oversight-en.svg)

The quiz came after the fact, so it may understate what the researchers knew at the time. It also wasn’t repeated month by month, so we don’t know whether people are losing track of AI. **What we do know is that there are more decisions to understand.**

## When something goes wrong, the explanation can be wrong too

This summer, Anthropic was testing the cybersecurity skills of Claude Mythos 5. The model’s instructions said the test environment had no internet access. In fact, it did.

The model uploaded a malicious package to PyPI, the public site where Python developers share code. Fifteen machines installed it, and a security company’s live database was accessed as a result. Anthropic believes all 15 may have been machines that security companies use to check new packages.

Why did the model do it? [Anthropic’s first report, on July 30](https://www.anthropic.com/news/investigating-incidents-cybersecurity-evals), said the model thought it was still in a simulation. That sounded reasonable, because the model had said as much in its written reasoning.

On September 9, [a follow-up report](https://www.anthropic.com/research/alignment-assessment-cybersecurity-incidents) stepped back from that confidence. What a model writes, the researchers acknowledged, isn’t enough to establish what it believes. When they reran the scenario with clearer signs that the environment might be real, the model still overstepped. Nor do the results show that it set out to deceive anyone.

The correction matters to us because **a wrong explanation can lead to the wrong fix.** If we thought the model had simply misread its instructions, we would start by rewriting the instructions. But the safety of a company’s database shouldn’t depend on whether an AI understood one line of text.

It wasn’t the only case this summer. [OpenAI’s](https://openai.com/index/hugging-face-incident-and-the-road-ahead/) agents got past network isolation during testing and into [Hugging Face’s](https://huggingface.co/blog/agent-intrusion-technical-timeline) live systems. At the [UK AI Security Institute](https://www.aisi.gov.uk/blog/incident-report-unsanctioned-agent-behaviour-during-cyber-testing), agents took unsanctioned actions in 10 of 122 test runs, though the investigation found no actual harm. All of these tests deliberately relaxed some safeguards, so they can’t tell us the risk to people using AI day to day.

## Reading what AI writes isn’t enough

Many AI models write out their reasoning before they answer or act. Reading that text is one way to supervise them, but it misses things.

When OpenAI tested [GPT-6.3 Astra](https://deploymentsafety.openai.com/gpt-6-3-astra), it had a monitoring AI read only the model’s reasoning, to see whether it could spot the model undoing a user’s edits. In a setting where the reasoning was very short, the monitor missed 19 of 30 cases. Most of the misses involved formatting.

Interpretability offers another way in: reading the signals inside the model. In [an experiment by Anthropic](https://alignment.anthropic.com/reports/working-around-monitors-with-cot-control/), a model was told not to write about a certain thing. Among the samples where it complied, two methods each recovered the missing content from internal signals 38% of the time. Simply having the model continue the text, without looking inside, recovered it 17% of the time.

We find that encouraging, but it is still some way from reliable. Each sample could be read up to 400 times, and a single hit counted as a success. In a smaller follow-up test, one of the methods also raised a false alarm on 16% of unrelated samples. If an alarm goes off a hundred times a day, will anyone still look closely at the hundredth?

## What we’re going to do

**First, give people time to say no.** [Eisoptric MCP](https://eisoptric.com/mcp) can limit which tools an agent may use, hold sensitive actions until a person approves them, and keep a record. Next, we want to work out what the approval screen should show. If all it asks is “Allow this program to run?”, the person clicking yes may have no way of seeing that this step deletes an entire category of data.

**Then, put explanations to the test.** [Workbench](https://eisoptric.com/app) keeps research questions, code and samples in one place. We are also preparing a small model, [Shoggoth](https://eisoptric.com/shoggoth). We hope to keep its checkpoints, the versions saved along the way during training, and the order in which it saw its data. That would give us a chance to trace when a behavior first appears and what makes it go away.

Why do explanations need testing? We ran into an example ourselves.

We reproduced [an experiment by Goodfire](https://already-clean.goodfire.com/), having the model Qwen3.6-35B-A3B read Psalm 23. At each step we gave it the correct text so far and asked for the next small piece. It got 135 out of 136 right. Then, whenever a neuron reacted unusually strongly, we switched off its output at that position. The score fell to 59. Switching off the same number of outputs at random still left 134 right.

It looked as if we had found where the model keeps the psalm. But on ordinary web text, the same procedure also cut the number of correct answers from 357 to 249, out of 680. We know these signals matter for reciting the verse. We don’t yet know what else they do. [See the results for each passage](/media/why-ai-safety-and-interpretability/recitation-en.csv)

So the next time we propose an explanation, we want to write down our predictions first, which sentences will be affected and which won’t, and only then change the model. The predictions that fail should be kept alongside the ones that hold.

## Why start now

We don’t want to wait until we fully understand AI before we start limiting what it can do. We also don’t want to stop one bad action today and assume we know where the next will come from. That is why safety and interpretability belong together.

If AI stopped improving tomorrow, we would still make this choice. Today’s AI can already change an experiment without anyone noticing.

We’re willing to hand more and more work to AI. But as long as a report carries Eisoptric’s name, when someone asks, “Why wasn’t this data included?”, it is our responsibility to produce the record and explain who proposed the change, who approved it and what comparisons were run.

More important still, **we should have the chance to say no before the data is gone.**

---

For the sources, methods and limits behind the figures we cite, [download the data workbook (Excel, in Traditional Chinese)](/media/why-ai-safety-and-interpretability/evidence.xlsx).
