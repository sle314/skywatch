# Comments and logging

The rules for comments and log messages in this repo. Read this
before writing or editing code: deciding a line needs no comment is a decision these rules
govern too.

## Comments

Ask first: would a clearer name or a smaller function make the comment unnecessary? If so,
do that instead. A name travels with the code; a comment drifts away from it.

A comment earns its place only by saying something the code cannot say about itself: why it
is this way, what breaks if it changes, which of two readings is meant, a constraint or
gotcha from outside the code.

```ts
// Replace atomically so an interrupted save never leaves a half-written list behind.
```

Never:

- Restate what the code does (`// loop over the items`).
- Describe the change or the task (`# added for the backfill`, ticket numbers): that belongs
  in the commit message.
- Leave a TODO with no concrete follow-up.
- Keep a comment the code no longer matches: fix it or delete it.

Write for a newcomer who has never seen this codebase or its history: no project jargon
they can't look up. Keep it as short as it can be, one line when possible. Docstrings follow
the same rules: one line that says what the function is for, more only for a real why.

## Logging

The message is a short, stable, underscored event name; all variable data goes in an object
after it:

```ts
console.warn("forecast_fetch_failed", { city: city.id, status: response.status });
```

- Never build data into the message (no template strings).
- Pick the level the situation deserves: `console.warn` for a handled, expected
  degradation, `console.error` for a real error. For a caught error, log its `message`
  (`errorMessage(error)` from `site/src/shared/error-message.ts`), not the whole object.
