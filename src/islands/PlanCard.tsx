// The plan card: the plan on screen, its heading and actions, the times to
// vote on, the best time, RSVPs, "add to your calendar" and the comments.
// app.js works out what to show (planCardModel) and does every save; this
// draws it and asks for actions through /lib/store.js.
//
// It keeps Waddle's own CSS classes and every element id, so it looks the
// same and the browser tests drive it as before.
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { actions, useWaddle, type PlanCardModel } from "@/lib/store";

const COMMENT_PREVIEW = 6;

function Icon({ name }: { name: string }) {
  return (
    <svg className="icon" aria-hidden="true">
      <use href={`#i-${name}`} />
    </svg>
  );
}

function dateInputValue(date: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function PlanCard() {
  const card = useWaddle()?.card;
  if (!card) return null;
  // A different plan starts fresh: the suggest form closed, the comments folded.
  return <Card key={card.id} card={card} />;
}

function Card({ card }: { card: PlanCardModel }) {
  const noDate = !card.chosen;
  const votesShown = !noDate || card.voteOpen;
  const suggestionsRef = useRef<HTMLDivElement>(null);
  const opening = useRef(false);

  useEffect(() => {
    if (opening.current && card.voteOpen) suggestionsRef.current?.querySelector<HTMLButtonElement>(".time-vote")?.focus();
    opening.current = false;
  }, [card.voteOpen]);

  return (
    <>
      <div className="section-heading compact">
        <div>
          <p className="eyebrow" id="tentativeEyebrow">{card.eyebrow}</p>
          <h2 id="tentativeHeading">{card.heading}</h2>
          <p id="tentativeLead">{card.lead}</p>
          <p className="plan-status" id="planStatus">{card.status}</p>
        </div>
        <div className="heading-actions">
          <button
            className="text-button member-only"
            id="nudgeVoters"
            hidden={!card.nudge}
            disabled={card.nudge?.disabled}
            onClick={(event) => {
              event.currentTarget.disabled = true;
              actions.nudge();
            }}
          >
            {card.nudge?.text ?? "Nudge people who haven't voted"}
          </button>
          <button className="text-button" id="sharePlan" onClick={() => actions.sharePlan()}>
            <Icon name="share" /> Share plan
          </button>
          {card.canManage ? (
            <>
              <button className="text-button member-only" id="editTentativePlan" onClick={() => actions.editPlan()}>
                Edit plan <Icon name="arrow" />
              </button>
              <button className="text-button subtle member-only" id="removeTentativePlan" onClick={() => actions.removePlan()}>
                Remove
              </button>
            </>
          ) : null}
        </div>
      </div>
      <article className="tentative-card">
        <div className="tentative-icon">
          <Icon name="calendar" />
        </div>
        <div className="tentative-details">
          <span className="tentative-label" id="tentativeLabel">{card.label}</span>
          <h3 id="tentativeTitle">{card.title}</h3>
          <p id="tentativeTiming">{card.timing}</p>
          {card.leftNote ? <p className="left-note" id="tentativeLeftNote">{card.leftNote}</p> : null}
          <BestTime card={card} />
          <TimeVoting
            card={card}
            onToggleVotes={() => {
              opening.current = !card.voteOpen;
              actions.toggleVotes();
            }}
          />
          <div className="suggestions" id="tentativeSuggestions" ref={suggestionsRef} hidden={!votesShown}>
            {card.options.length ? (
              <>
                <span>{card.optionsLabel}</span>
                {card.options.map((option) => (
                  <span key={option.key} className={`time-option${option.mine ? " voted" : ""}`}>
                    <button
                      type="button"
                      className="time-vote"
                      data-vote-time={option.key}
                      aria-pressed={option.mine}
                      title={option.voters}
                      aria-label={`${option.mine ? "Remove your vote for" : "Vote for"} ${option.label}`}
                      onClick={() => actions.voteTime(option.key)}
                    >
                      <Icon name={option.mine ? "heart-fill" : "heart"} /> {option.votes}
                    </button>
                    <button
                      type="button"
                      data-window={option.start}
                      data-window-end={option.end}
                      disabled={!card.canPick}
                      title={card.canPick ? "Pick this time" : "The group picks the time; vote with the heart"}
                      onClick={() => actions.pickTime(option.start, option.end)}
                    >
                      {option.label}
                    </button>
                  </span>
                ))}
              </>
            ) : (
              <span>No shared window in that range yet. Suggest a time, or widen the search.</span>
            )}
          </div>
          <Places card={card} />
          <Rsvp card={card} />
          <CalendarAdd card={card} />
          <Comments card={card} />
        </div>
        <span className="tentative-badge" id="tentativeBadge">{card.badge}</span>
      </article>
    </>
  );
}

/**
 * Where: place options anyone (guests too) adds and votes on with the heart.
 * A member taps a place to pick it; "Best place" is only a suggestion. Once a
 * time and a place are both picked, one line says it all, ready to RSVP to.
 */
function Places({ card }: { card: PlanCardModel }) {
  const places = card.places;
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (await actions.addPlace(name, url)) {
      setName("");
      setUrl("");
      setAdding(false);
    }
  };
  return (
    <div className="plan-places" id="planPlaces">
      {places.combined ? (
        <p className="combined-pick" id="combinedPick">
          <Icon name="check" /> {places.combined}
        </p>
      ) : null}
      {places.decideBy ? <p className="decide-by" id="decideBy">{places.decideBy}</p> : null}
      {places.best ? (
        <div className="best-time" id="bestPlace">
          <span className="best-time-icon">
            <Icon name="pin" />
          </span>
          <div>
            <small>Best place</small>
            <strong>{places.best.name}</strong>
            <span>{places.best.reason}</span>
          </div>
          {places.canPick ? (
            <button type="button" className="primary-button small" data-pick-best-place={places.best.id} onClick={() => actions.pickPlace(places.best!.id)}>
              Pick it
            </button>
          ) : null}
        </div>
      ) : null}
      <div className="suggestions" id="placeOptions">
        <span>{places.items.length ? "Where? Tap the heart on every place that works" : "Where? Add a place to vote on"}</span>
        {places.items.map((place) => (
          <span key={place.id} className={`time-option${place.mine ? " voted" : ""}${place.picked ? " picked" : ""}`}>
            <button
              type="button"
              className="time-vote"
              data-vote-place={place.id}
              aria-pressed={place.mine}
              title={place.voters}
              aria-label={`${place.mine ? "Remove your vote for" : "Vote for"} ${place.name}`}
              onClick={() => actions.votePlace(place.id)}
            >
              <Icon name={place.mine ? "heart-fill" : "heart"} /> {place.votes}
            </button>
            <button
              type="button"
              data-pick-place={place.id}
              aria-pressed={place.picked}
              disabled={!places.canPick}
              title={places.canPick ? (place.picked ? "Picked. Tap to clear" : "Pick this place") : "The group picks the place; vote with the heart"}
              onClick={() => actions.pickPlace(place.picked ? null : place.id)}
            >
              {place.picked ? <Icon name="check" /> : null} {place.name}
            </button>
            {place.url ? (
              <a href={place.url} target="_blank" rel="noopener noreferrer" aria-label={`Open ${place.name}`}>
                <Icon name="link" />
              </a>
            ) : null}
            {place.canRemove ? (
              <button type="button" data-remove-place={place.id} aria-label={`Remove ${place.name}`} onClick={() => actions.removePlace(place.id)}>
                <Icon name="x" />
              </button>
            ) : null}
          </span>
        ))}
      </div>
      {places.canAdd ? (
        adding ? (
          <form className="suggest-time-form" id="placeAddForm" onSubmit={submit}>
            <input className="text-input" id="placeName" placeholder="A restaurant, park or bar" maxLength={80} value={name} onChange={(event) => setName(event.target.value)} required autoFocus />
            <input className="text-input" id="placeUrl" type="url" placeholder="Link (optional, https)" maxLength={300} value={url} onChange={(event) => setUrl(event.target.value)} />
            <button type="submit" className="primary-button small" id="placeAddSend">Add place</button>
          </form>
        ) : (
          <button type="button" className="text-button" id="addPlaceButton" onClick={() => setAdding(true)}>
            <Icon name="plus" /> Add a place
          </button>
        )
      ) : null}
    </div>
  );
}

/** "Best time": a suggestion only. Someone still taps "Pick it". */
function BestTime({ card }: { card: PlanCardModel }) {
  const best = card.best;
  if (!best) return <div className="best-time" id="bestTime" hidden />;
  return (
    <div className="best-time" id="bestTime">
      <span className="best-time-icon">
        <Icon name="sparkle" />
      </span>
      <div>
        <small>BEST TIME</small>
        <strong>{best.when}</strong>
        {best.reason ? <span>{best.reason}</span> : null}
      </div>
      {card.canPick ? (
        <button type="button" className="primary-button small" data-pick-best={best.start} data-pick-end={best.end} onClick={() => actions.pickTime(best.start, best.end)}>
          Pick it
        </button>
      ) : null}
    </div>
  );
}

/** "Vote on a time" and "Suggest a time", while there's no date yet. */
function TimeVoting({ card, onToggleVotes }: { card: PlanCardModel; onToggleVotes: () => void }) {
  const noDate = !card.chosen;
  const [suggesting, setSuggesting] = useState(false);
  const [day, setDay] = useState("");
  const [from, setFrom] = useState("");
  const dayRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (suggesting) dayRef.current?.focus();
  }, [suggesting]);

  function toggleSuggest() {
    if (!suggesting) {
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      setDay((value) => value || dateInputValue(tomorrow));
      setFrom((value) => value || "18:00");
    }
    setSuggesting(!suggesting);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (await actions.suggestTime(day, from)) setSuggesting(false);
  }

  return (
    <>
      <div className="vote-actions" id="voteActions" hidden={!noDate}>
        <button className="outline-button" type="button" id="voteOnTime" aria-expanded={noDate && card.voteOpen} aria-controls="tentativeSuggestions" onClick={onToggleVotes}>
          <Icon name="heart" /> Vote on a time
        </button>
        <button className="outline-button" type="button" id="suggestTimeButton" aria-expanded={noDate && suggesting} aria-controls="suggestTimeForm" onClick={toggleSuggest}>
          <Icon name="plus" /> Suggest a time
        </button>
      </div>
      <form className="suggest-time" id="suggestTimeForm" hidden={!noDate || !suggesting} onSubmit={submit}>
        <div>
          <label className="field-label" htmlFor="suggestDate">Day</label>
          <input className="text-input" type="date" id="suggestDate" required ref={dayRef} value={day} onChange={(event) => setDay(event.target.value)} />
        </div>
        <div>
          <label className="field-label" htmlFor="suggestFrom">Starts at</label>
          <input className="text-input" type="time" id="suggestFrom" step={900} required value={from} onChange={(event) => setFrom(event.target.value)} />
        </div>
        <button className="primary-button small" type="submit">Add this time</button>
      </form>
    </>
  );
}

const RSVP_OPTIONS = [
  ["yes", "Going"],
  ["maybe", "Maybe"],
  ["no", "Can’t make it"],
] as const;

function Rsvp({ card }: { card: PlanCardModel }) {
  const rsvp = card.rsvp;
  return (
    <div className="rsvp" id="rsvpRow" hidden={!rsvp}>
      <span>Are you in?</span>
      <div className="rsvp-buttons" role="group" aria-label="Your answer">
        {RSVP_OPTIONS.map(([answer, label]) => {
          const active = rsvp?.mine === answer;
          return (
            <button key={answer} type="button" data-rsvp={answer} className={active ? "active" : undefined} aria-pressed={active} onClick={() => actions.rsvp(answer)}>
              {label}
            </button>
          );
        })}
      </div>
      <small id="rsvpSummary">{rsvp?.summary ?? ""}</small>
      {rsvp && (rsvp.mine === "maybe" || rsvp.mine === "no") ? (
        <form
          className="rsvp-reason"
          key={`${rsvp.mine}:${rsvp.note}`}
          onSubmit={(event) => {
            event.preventDefault();
            const value = new FormData(event.currentTarget).get("reason");
            actions.rsvp(rsvp.mine as "maybe" | "no", String(value ?? ""));
          }}
        >
          <label>
            <span>Reason (optional, the group can read it)</span>
            <input name="reason" maxLength={80} defaultValue={rsvp.note} placeholder="e.g. can come after 8" />
          </label>
          <button type="submit">Save reason</button>
        </form>
      ) : null}
      {rsvp && rsvp.reasons.length > 0 ? (
        <ul className="rsvp-reasons" aria-label="Reasons">
          {rsvp.reasons.map((reason) => (
            <li key={reason.name}>
              <strong>{reason.name}</strong> {reason.answer === "maybe" ? "maybe" : "can’t make it"}: {reason.note}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function CalendarAdd({ card }: { card: PlanCardModel }) {
  const calendar = card.calendar;
  return (
    <div className="calendar-add" id="calendarAdd" hidden={!calendar}>
      <span>Add to your calendar</span>
      <a
        className={`calendar-add-button${calendar?.google ? " done" : ""}`}
        id="addToGoogle"
        href={calendar?.googleUrl ?? "#"}
        target="_blank"
        rel="noopener"
        onClick={() => actions.addedToGoogle()}
      >
        {calendar?.google ? "Added to Google ✓" : "Google Calendar"}
      </a>
      <button className={`calendar-add-button${calendar?.ics ? " done" : ""}`} type="button" id="downloadIcs" onClick={() => actions.downloadIcs()}>
        {calendar?.ics ? "Downloaded ✓" : "Apple / Outlook"}
      </button>
      <small id="calendarAddNote">{calendar?.note ?? ""}</small>
    </div>
  );
}

const growsByItself = typeof CSS !== "undefined" && CSS.supports("field-sizing", "content");

/** "Talk it over": everyone in the group sees these, guests too. Only your own can be deleted. */
function Comments({ card }: { card: PlanCardModel }) {
  const [expanded, setExpanded] = useState(false);
  const [text, setText] = useState("");
  const field = useRef<HTMLTextAreaElement>(null);
  const comments = card.comments;
  const shown = expanded ? comments : comments.slice(-COMMENT_PREVIEW);
  const earlier = comments.length - shown.length;

  function fit() {
    const box = field.current;
    if (!box || growsByItself) return;
    box.style.height = "";
    if (box.value) box.style.height = `${Math.min(box.scrollHeight, 140)}px`;
  }

  useEffect(fit, [text]);

  async function send(event?: FormEvent) {
    event?.preventDefault();
    const words = text.trim();
    if (!words) return;
    setText("");
    const landed = await actions.addComment(words);
    // Didn't go through (offline guest, a lost race): give the words back.
    if (!landed) setText((now) => now || words);
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    // Enter sends; Shift+Enter starts a new line.
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      send();
    }
  }

  return (
    <div className="plan-chat" id="planChat">
      <p className="plan-chat-label" id="planChatLabel">{comments.length ? `Talk it over · ${comments.length}` : "Talk it over"}</p>
      <div className="comment-list" id="commentList" aria-live="polite">
        {earlier ? (
          <button type="button" className="text-button comment-more" data-more-comments onClick={() => setExpanded(true)}>
            Show {earlier} earlier
          </button>
        ) : null}
        {shown.map((comment) => (
          <div key={comment.id} className={`comment${comment.mine ? " mine" : ""}`}>
            <span className={`avatar ${comment.palette}`}>{comment.initials}</span>
            <div>
              <p>
                <strong>{comment.name}</strong>
                <small>{comment.when}</small>
              </p>
              <p className="comment-text">{comment.text}</p>
            </div>
            {comment.mine ? (
              <button type="button" className="comment-delete" data-delete-comment={comment.id} aria-label="Delete your comment" onClick={() => actions.deleteComment(comment.id)}>
                <Icon name="x" />
              </button>
            ) : null}
          </div>
        ))}
      </div>
      {/* Not part of the group yet (behind the gate): nothing to say as. */}
      <form className="comment-form" id="commentForm" hidden={!card.canComment} onSubmit={send}>
        <label className="sr-only" htmlFor="commentText">Comment on the plan</label>
        <textarea
          className="text-input"
          id="commentText"
          rows={1}
          maxLength={500}
          placeholder="Add a comment…"
          ref={field}
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={onKeyDown}
        />
        <button className="outline-button" type="submit" id="commentSend">Send</button>
      </form>
    </div>
  );
}
