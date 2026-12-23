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

## In each phase

- **Mock**: simulate a conversation with one revised proposal, a second one waiting, a failure and
  an empty conversation; show the panel open and closed, and the sheet on a phone.
- **Blueprint**: the proposals table (conversation, tool, arguments, title, summary, fields,
  request, state, version, previous summary, error) and the flows propose, revise, accept
  (`pending > claimed > done | failed`) and reject.
- **Check**: each point of "Behaviour" has a test.
