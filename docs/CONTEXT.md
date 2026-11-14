# Context and intent

## What we are exploring

The starting question was how to run long-lived business work involving evidence gathering, specialist judgment, human decisions, external actions and waits. Traditional BPMN/Camunda/UiPath systems already support exceptions, extensions and human intervention. The opportunity is not to invent adaptable workflows, but to reduce the effort of constructing and maintaining them for a particular case.

An LLM can author executable orchestration for a request instead of merely performing a task inside a predefined graph. Code supplies calculations, validation, branching and sequencing. Explicit calls to agents, classifiers or people supply judgment. Durable execution supplies continuity between those calls.

The process can develop in bounded stages as evidence arrives. It need not be one giant program generated before anything is known. In the demo, the model first fetched offers, received the results, then generated a second stage that compared, presented, awaited approval and ordered.

This discussion followed AIE Code conference conversations about decomposition and agent structure, including a talk by Yacine and a discussion with Armin about Pi Durable, djs and code mode. The technical conclusions here are our experiments and interpretation, not quotations or independently verified claims about those talks.

## What the demo established

The initial runtime tests used hand-authored code injected through scripted model responses. They verified execution mechanics, not an LLM's planning ability.

Later tests used actual GPT-6.1 Sol with medium reasoning and the natural-language procurement request in user-request.txt. The generic skill encouraged decomposition, explicit judgment, progress, decision views and durable waits. Host tools made those behaviors possible; host validation enforced order constraints and matching approval.

The final UI run generated its own progress and supplier comparison. It waited for approval inside code mode. After SIGKILL and fresh-process recovery, a real click in an OpenClaw widget sent a correlated message to an agent, which resumed the saved execution. One simulated Birch order was invoked and recorded. The model did not need a subagent or arbitrary timer in that case.

This is a small example of the mechanism, not a complex business-process benchmark, evidence of optimal planning, or proof of general reliability.

## The desired product

A useful eventual product is a **durable case with an evolving executable plan**, managed through a continuing conversation.

The managerial conversation retains goals, preferences and corrections, launches background work, explains progress and accepts changes. Background executions own generated code, tool calls, decisions and results. Closing the conversation must not stop the workflow; reopening it should recover the management view.

Possible requests include:

- “What is blocked, and what do you need from me?”
- “For future orders, prioritize delivery speed.”
- “For this pending case, increase the budget and reconsider.”
- “Use the approach that worked last time.”

These have different semantics. Updating future instructions is not rewriting a live continuation. Revising active work should preserve completed effects, resolve or cancel obsolete decisions, and create a traceable new stage at a safe boundary.

## History and improvement

Keeping transcripts does not by itself improve workflow quality. A learning loop needs relevant case retrieval, outcomes, corrections, explicit evaluations, and a path for validated lessons to become skills, contracts or templates.

Stable processes can remain engineered templates; ambiguous exceptions can use generated stages. Successful patterns can become reusable components. Do not assume an LLM always models a process better than a human-designed workflow.

Evaluate improvements using completion time, intervention rate, exception handling and compliance with the same obligations—not just whether the generated program ran.

## Scope for the next development session

Preserve Pi Durable and djs as central execution components. Do not silently replace them with a generic chat agent plus ad hoc background commands. A standalone application is a sound direction; deeper OpenClaw integration is optional.

No final framework, product architecture, authentication route or user interface has been selected. The open decisions and qualification work are in NEXT.md.
