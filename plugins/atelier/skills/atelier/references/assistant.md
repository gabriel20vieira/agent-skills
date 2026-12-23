# An AI assistant that proposes changes

Read when a screen, blueprint or build has a chat assistant that suggests writes for the user to
accept. This is the agreed design, used in several projects: start from it instead of drawing it
again, in any stack. Offer something else only when the user asks for it or the project already
decided otherwise (`recall assistant proposals`).

A project from the web-foundation template gets it built with the `web-assistant` skill
(`modules/assistant`): do not rebuild it, only add the project's tools and look.

## Screen

- **Proposals are never cards inside the messages.** They live in a side panel at the right of the
  conversation, titled "Propostas", which **opens and closes**: a button at the top of the
  conversation, a close button in the panel. The choice is remembered.
- The button always shows **how many are waiting**. A new proposal does not open a closed panel.
- On tablet and phone the same button opens a sheet over the conversation.
- In the reply there is **one line per proposal** made or revised ("Propôs #3", "Atualizou #1"),
  with its state. Clicking it opens the panel and highlights the card.
- A card has its number in the conversation (#1, #2), a short title, its state and one line per
  field: "Preço: 10 € -> 12 €" (what the app has, then the new value). With no fields, a sentence.
- Waiting cards first, newest first. "Aceitar todas" with more than one waiting: in the order they
  were made, stopping at the first that fails.
- Empty panel: one sentence that explains what will appear there.

## Behaviour

- Nothing is written until the user accepts; permission and data are checked again then.
- **The assistant corrects a waiting proposal in place** (same number, version + 1), and the card
  strikes its previous values. An accepted or rejected one never changes: it makes a new one.
- **Accepting sends the version on screen.** If the assistant changed it since, nothing is saved
  and the card shows the new values and says so.
- A new message leaves waiting proposals open.
- Accepting twice (double click, two tabs) writes once. A failure stays on the card with its reason.

## Monthly spending limit

- Each company has a **limit in euros per month, 20 € by default**; the platform's admin can give a
  company its own, or 0 to turn its assistant off. A company never changes its own limit.
- **Everyone in the company sees the use and the limit** above the composer ("Uso de IA este mês:
  3,20 € de 20,00 €"), with the date it resets; a warning from 80%.
- At the limit the composer is off and says until when. What was already written stays readable and
  waiting proposals can still be accepted.
- Every model call is recorded with its real cost, also failed and stopped ones, and the limit is
  checked before each call. Deleting a conversation gives nothing back.
- The admin sees all companies, by month, with the total.

## In each phase

- **Mock**: simulate a conversation with one revised proposal, a second one waiting, a failure and
  an empty conversation, plus the use near and at the limit; show the panel open and closed, and the sheet on a phone.
- **Blueprint**: the proposals table (conversation, tool, arguments, title, summary, fields,
  request, state, version, previous summary, error) and the flows propose, revise, accept
  (`pending > claimed > done | failed`) and reject; the use table (company, person, month, model,
  tokens, cost) and the limit per company.
- **Check**: each point of "Behaviour" and of the spending limit has a test.
