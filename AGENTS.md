# AGENTS.md

## Project: Multi-Account Job-Hunt Email AI Agent

Build a production-oriented AI agent system that manages **10+ email accounts** for multiple job candidates who submit many applications and receive a high volume of inbound emails. The system must monitor incoming email, classify job-related status changes, track conversations, ask for user approval when needed, propose or send replies, and schedule interviews. It must support **human interruption**, **pause/resume workflows**, **memory across threads**, and **safe automation**.

This document is the build instruction for the coding agent. Follow it strictly.

---

## 1. Product goal

Create an AI-assisted operations system that helps manage job-application email traffic at scale.

Primary objectives:

1. Ingest email from many inboxes.
2. Detect and classify job-related events.
3. Track each candidate / company / role / thread as a stateful workflow.
4. Surface important items only.
5. Ask the user for clarification or approval when confidence is low or action is sensitive.
6. Draft or send replies for interview scheduling and related follow-ups.
7. Create or update calendar events for interviews.
8. Preserve memory and workflow state across interruptions, crashes, and delayed user responses.
9. Maintain a clear audit trail.

---

## 2. Core use cases

The system must support at least these flows:

### A. Interview request arrives
- Detect email as an interview request.
- Extract company, recruiter, role, candidate, proposed times, timezone, medium, requested action, deadlines.
- Check whether the system has enough information to respond.
- If not enough information, ask the user for approval or clarification.
- Once approved, send a reply with candidate availability or chosen time.
- Create/update calendar event.
- Update status in the tracker.

### B. Rejection email arrives
- Detect rejection.
- Update application status.
- Do not notify unless configured.

### C. Assessment / coding test arrives
- Detect assessment request.
- Extract due date and platform if present.
- Notify user because action is required.

### D. Generic application confirmation arrives
- Detect as confirmation / low-priority.
- Update tracker silently.

### E. User interruption
- Pause workflow while waiting for user input.
- Resume from the exact waiting point after input arrives.
- Preserve all context and prior decisions.

### F. Recruiter follow-up after a pending thread
- Continue existing thread statefully.
- Avoid duplicate records.
- Reconcile new email with prior proposed times and previously sent replies.

---

## 3. Recommended technical approach

### Preferred architecture
Use a layered architecture:

- **Email + calendar API layer**
  - Gmail API first
  - Google Calendar API first
- **Workflow / durability layer**
  - Temporal preferred
- **Agent reasoning layer**
  - LangGraph preferred
- **Persistence layer**
  - PostgreSQL
- **Queue / async task layer**
  - Redis optional
- **Backend API**
  - FastAPI
- **Frontend**
  - Next.js or React dashboard
- **LLM provider abstraction**
  - Start with OpenAI-compatible interface
- **Observability**
  - structured logs + metrics + trace ids
- **Notifications**
  - email / Slack / Telegram optional

### Why this architecture
The system has:
- long-running workflows
- human-in-the-loop interruption
- stateful conversations
- many concurrent workflows
- side effects such as email sending and calendar updates

This is not just simple automation. Build for recoverability and auditability.

---

## 4. Non-goals

Do **not** optimize for:
- fully autonomous unlimited sending without approvals
- broad generic personal-assistant functionality
- social email management
- CRM complexity beyond what is necessary for candidate-job-thread tracking
- unsupported providers in v1 unless abstraction is clean

---

## 5. Functional requirements

### 5.1 Multi-account inbox ingestion
The system must:
- support at least 10 email accounts
- isolate credentials safely
- process messages incrementally
- deduplicate events
- preserve provider message ids and thread ids
- support webhook/watch based ingestion when available, otherwise safe polling

### 5.2 Email classification
For each incoming email, classify into one of:

- interview_request
- interview_confirmation
- recruiter_outreach
- assessment_request
- rejection
- application_confirmation
- follow_up_needed
- offer_related
- info_request
- spam_or_irrelevant
- unknown

Return structured output with:
- confidence score
- rationale summary
- extracted entities
- recommended next action

### 5.3 Entity extraction
Extract when available:
- candidate
- company
- role title
- recruiter / sender
- thread id
- email account
- interview round
- interview type
- proposed times
- timezone
- location / meeting link
- deadline
- requested documents
- response urgency
- sentiment / tone
- action required flag

### 5.4 Workflow memory
Track memory at 3 levels:

#### Thread memory
- prior messages
- latest state
- proposed times
- drafts sent
- pending approval
- last user decision

#### Application memory
- candidate + company + role aggregate record
- current status
- stage history
- last recruiter interaction
- interview history

#### User preference memory
- approval settings
- working hours
- scheduling preferences
- timezone defaults
- notification preferences
- risk thresholds

### 5.5 Human approval / interruption
The system must support:
- pause for approval before sending when required
- pause for clarification when confidence is low
- resume after user response
- timeout handling
- cancellation handling
- overwrite / manual correction

### 5.6 Email sending policy
The system must **not** blindly auto-send every reply.

Implement policy tiers:

#### Tier 1: safe auto-send allowed
Examples:
- confirming receipt
- sending approved availability template
- low-risk acknowledgment after explicit prior user approval policy

#### Tier 2: draft first / require approval
Examples:
- first response to recruiter
- negotiating schedule
- rescheduling
- replying when extraction confidence is low

#### Tier 3: never auto-send
Examples:
- compensation discussion
- legal / immigration sensitive issues
- unusual recruiter requests
- unclear identity / suspicious messages

### 5.7 Interview scheduling
The system must:
- detect interview scheduling intent
- interpret proposed slots
- normalize times to timezone-aware data
- compare against candidate calendar constraints
- propose options
- create calendar events after approval
- update calendar events on reschedule
- include relevant metadata in the event

### 5.8 Dashboard / operator interface
Provide an interface with:
- inbox-level summary
- candidate-level summary
- application status board
- pending approvals queue
- low-confidence queue
- interview schedule calendar view
- audit trail
- search and filtering

### 5.9 Auditability
Every important action must be logged:
- classification result
- prompt version
- model used
- draft created
- email sent
- calendar event created
- user approval decision
- workflow state transition
- retries / failures

---

## 6. Data model

Design a normalized schema with migrations.

Minimum tables / entities:

- `email_accounts`
- `candidates`
- `companies`
- `jobs`
- `applications`
- `email_threads`
- `email_messages`
- `workflow_runs`
- `workflow_steps`
- `approvals`
- `draft_replies`
- `calendar_events`
- `extractions`
- `notifications`
- `user_preferences`
- `audit_logs`

Suggested relationships:

- one candidate can have many applications
- one application belongs to one candidate, one company, one role
- one application can map to one or more email threads if needed
- one email thread has many messages
- one workflow run belongs to one application or thread
- one approval can be associated with one draft or one workflow checkpoint

Include:
- created_at / updated_at
- status enums
- idempotency keys where appropriate
- external provider ids
- soft-delete only where useful

---

## 7. State machine design

Implement a clear state machine. Suggested application states:

- new
- applied
- confirmation_received
- recruiter_contacted
- interview_requested
- waiting_user_approval
- availability_sent
- interview_scheduled
- reschedule_requested
- assessment_pending
- rejected
- offer_stage
- closed
- unknown

Suggested workflow states:

- received
- classified
- extracted
- awaiting_clarification
- awaiting_approval
- drafting_reply
- ready_to_send
- sent
- calendar_pending
- calendar_booked
- completed
- failed
- cancelled

Use explicit transitions. Do not bury state transitions inside prompts only.

---

## 8. Agent design principles

### 8.1 Prefer deterministic pipeline + agent reasoning
Do **not** build a single opaque agent that decides everything.

Use a staged design:

1. ingest
2. preprocess / clean
3. thread matching
4. classification
5. extraction
6. policy evaluation
7. approval / interruption if needed
8. draft generation
9. send / create calendar event
10. persist results
11. notify / render UI

### 8.2 Structured outputs only
All model outputs must be schema-validated JSON.
Reject malformed outputs and retry safely.

### 8.3 Confidence-aware automation
Every classification or extraction step must include confidence.
Low confidence should route to review, not auto-send.

### 8.4 Idempotent side effects
Sending email and creating calendar events must be idempotent or protected by dedupe keys.

### 8.5 Retrieval and memory
Prompting should use relevant thread history, application summary, and user preferences, not the whole database dump.

---

## 9. Prompting requirements

Create prompts for at least:

- email classification
- extraction
- reply drafting
- approval explanation
- scheduling negotiation
- ambiguity detection
- safe-send policy evaluation

### Prompt rules
- demand structured JSON
- explicitly separate facts from assumptions
- include uncertainty markers
- include timezone normalization rules
- include refusal/escalation policy
- prevent hallucinated times, names, or commitments
- never fabricate calendar availability or candidate consent

### Example extraction schema
```json
{
  "email_type": "interview_request",
  "confidence": 0.94,
  "candidate_name": "string | null",
  "company_name": "string | null",
  "role_title": "string | null",
  "recruiter_name": "string | null",
  "action_required": true,
  "deadline": "ISO-8601 | null",
  "proposed_times": [
    {
      "raw_text": "Tuesday 2 PM EST",
      "normalized_start": "ISO-8601 | null",
      "timezone": "string | null"
    }
  ],
  "asks_for_availability": true,
  "asks_for_confirmation": false,
  "signals_rejection": false,
  "signals_assessment": false,
  "notes": "short explanation"
}
```

---

## 10. Safety and permission model

Implement explicit safety rules:

### Must ask for approval before:
- first recruiter response in a thread unless policy says otherwise
- any message with low confidence
- rescheduling
- discussing salary / benefits / visa / background check
- sending attachments unless explicitly approved
- any unclear or suspicious sender

### Allowed auto-send only if:
- confidence above threshold
- action matches approved policy
- recipient identity is trusted
- generated content passes validation
- there is no conflicting pending approval

### Must escalate to user:
- contradictory times in thread
- missing timezone
- multiple candidates possibly matching
- suspicious recruiter / phishing indicators
- model disagreement or repeated extraction failures

---

## 11. Temporal + LangGraph guidance

If using Temporal:
- treat each application/thread workflow as a durable workflow
- activities should wrap provider I/O and side effects
- make retries explicit
- use signals for user responses / approvals
- use queries to inspect current workflow state
- maintain deterministic workflow code

If using LangGraph:
- model the workflow graph explicitly
- use interruption nodes for approval waits
- persist state snapshots
- include checkpointing
- separate reasoning nodes from action nodes

If using both:
- Temporal controls durability and orchestration
- LangGraph handles internal decision graph for classification/drafting/approval routing

---

## 12. Suggested repo structure

```text
repo/
  AGENTS.md
  README.md
  apps/
    api/
    web/
    worker/
  packages/
    db/
    prompts/
    schemas/
    email/
    calendar/
    workflows/
    agent/
    ui/
    shared/
  infra/
    docker/
    terraform/
  docs/
    architecture.md
    api.md
    prompts.md
    runbooks.md
  tests/
    unit/
    integration/
    e2e/
```

---

## 13. API requirements

Expose APIs for:
- list inbox summaries
- list applications and statuses
- get thread details
- get pending approvals
- approve / reject / edit draft
- send approved draft
- reschedule interview
- list upcoming interviews
- ingest test email
- replay workflow
- inspect workflow timeline

Use typed request / response schemas.

---

## 14. UI requirements

Build a usable operator dashboard.

Minimum screens:
- overview dashboard
- candidate detail
- application detail
- thread viewer
- pending approvals
- low-confidence review queue
- interview calendar
- settings / policy page
- audit log view

Nice to have:
- bulk actions
- saved filters
- inbox health monitoring
- workflow replay visualization

---

## 15. Testing strategy

You must implement:

### Unit tests
- parsers
- state transitions
- policy engine
- extraction schema validation
- timezone normalization

### Integration tests
- Gmail adapter
- Calendar adapter
- DB persistence
- workflow pause/resume
- approval flow
- idempotent email send protection

### End-to-end tests
At minimum cover:
1. interview request -> ask approval -> send availability -> create calendar event
2. rejection email -> update status only
3. assessment email -> notify user
4. low-confidence classification -> send to review queue
5. reschedule thread -> update state + calendar
6. duplicate webhook / event -> no duplicate send

### Evaluation tests for prompts
Create a labeled fixture dataset of realistic job-hunt emails and measure:
- classification accuracy
- extraction precision / recall
- false positive auto-send rate
- approval routing quality

---

## 16. MVP definition

The MVP must include:

- Gmail multi-account ingestion
- PostgreSQL persistence
- core classification / extraction
- interview request handling
- pending approval flow
- draft generation
- sending approved reply
- calendar event creation
- simple dashboard
- logs and audit trail

The MVP does **not** need:
- Outlook support
- advanced analytics
- multilingual support
- voice interface
- automatic salary negotiation

---

## 17. Build order

Implement in this order:

### Phase 1
- repo scaffolding
- DB schema
- Gmail ingestion adapter
- message/thread persistence
- basic dashboard

### Phase 2
- classification + extraction pipeline
- application state machine
- prompt package + schemas
- review queue

### Phase 3
- approval workflow
- draft generation
- send email action
- audit logs

### Phase 4
- interview scheduling
- calendar integration
- reschedule support
- availability suggestion flow

### Phase 5
- durability improvements
- pause/resume across restarts
- metrics / observability
- evaluation suite

### Phase 6
- policy tuning
- batching / concurrency optimization
- role-based access
- production hardening

---

## 18. Coding standards

- Prefer TypeScript end-to-end unless a Python service is strongly justified.
- Keep prompts versioned.
- Use Zod or equivalent schema validation.
- Use strict typing.
- Centralize provider adapters.
- Separate pure logic from side effects.
- Write migration files.
- Add seed / fixture data.
- Use environment-based configuration.
- Never hardcode secrets.
- Add Docker-based local development.

---

## 19. Important implementation warnings

Do not:
- auto-send without policy checks
- trust raw LLM output without validation
- mix UI logic with workflow logic
- store only unstructured thread summaries
- lose original raw message payloads
- rely only on prompt memory instead of database state
- assume timezone when unclear
- create calendar events before final approval unless policy allows it

---

## 20. Deliverables expected from the coding agent

Produce:

1. architecture document
2. schema and migrations
3. backend API
4. workflow engine integration
5. prompt package
6. frontend dashboard
7. tests
8. seed / demo dataset
9. local dev setup
10. deployment notes

---

## 21. Definition of done

The build is considered successful when:

- the system can monitor multiple Gmail accounts
- incoming job-related emails are classified and tracked correctly
- interview requests trigger a stateful workflow
- the workflow can pause for user approval and resume later
- approved replies can be sent safely
- interview events can be created in calendar
- duplicate emails do not cause duplicate sends
- the dashboard shows current state clearly
- logs and audit trail are available
- test suite passes
- the architecture supports later scaling

---

## 22. Stretch goals

If time permits:
- Outlook support
- attachment parsing
- recruiter contact deduplication
- LLM ensemble validation
- learning from operator corrections
- personalized reply tone profiles
- mobile approval UI
- Slack / Telegram notifications
- analytics on candidate pipeline health

---

## 23. Final instruction to coding agent

Build this as a **stateful, reliable, human-supervised workflow system**, not as a toy chatbot and not as a single opaque autonomous agent.

Prioritize:
- correctness
- auditability
- pause/resume behavior
- safe sending
- clear state transitions
- maintainable architecture

When unsure, prefer explicit state, explicit schemas, explicit approval, and explicit logs.
