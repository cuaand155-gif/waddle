# After Hours: proposal (not built)

Waddle folded module #34. A group's party games: a lobby, rounds, prompts, and a short score.
Status: proposal only. Nothing is built, and no table or screen exists.

## Why this first

- It sits inside Waddle's group, so it reuses the group's members and invite rules.
- It is opt-in and private: an invite-only session, never shown to guests.
- It stays small: one game, a few rounds, no accounts beyond the group.

## First game: "Which would you rather?"

1. The host starts a session for a group (members only; guests can't join).
2. Each round shows two options written by a member, for example "a beach trip or a mountain cabin".
3. Every member picks one in private. Nothing is shown until all have answered, or the host closes the round.
4. Results are revealed together: the split, and who picked with the most people.
5. A session has up to 8 rounds. Answers are kept only until the session ends, then deleted.

## Data (for later)

- `afterHours` session: id, groupId, host, status (lobby, playing, ended), createdAt.
- Rounds: two short options, the writer's member id, and each member's pick.
- Retention: the session and its picks are deleted when it ends. Nothing carries into the group history.

## Privacy rules

- Members only. Guests and shared links never see a session.
- Picks are private until reveal, and they are not stored in the group document.
- No names are shown on a reveal unless the member chooses to share a pick.

## Open questions for Alexi

1. Is this a Waddle module, or does it belong in a separate app?
2. Should a session use a new table (with SQL), or live in the group document (no SQL)?
3. Is "Which would you rather?" the right first game?
