// "Need ideas?" above the group's ideas: activities that fit the season and
// the group's size (lib/activities.js, no outside service), and "Happening
// near <city>", local events for the next two weeks when the server has an
// events key (lib/events.js). Tapping one adds it as an idea the group can
// vote on; nothing is booked or bought. Members only: guests can't add ideas.
import { useEffect, useState, type FormEvent } from "react";
import { CalendarDays, ExternalLink, MapPin, Plus, Sparkles } from "lucide-react";
import { suggestActivities } from "/lib/activities.js";
import { Button, buttonVariants } from "@/components/ui/button";
import { actions, useWaddle, type LocalEvent } from "@/lib/store";

type EventsState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ready"; events: LocalEvent[] }
  | { status: "off" }
  | { status: "error"; message: string };

function eventWhen(event: LocalEvent) {
  const date = event.allDay ? new Date(`${event.start}T12:00:00`) : new Date(event.start);
  const day = date.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
  return event.allDay ? day : `${day}, ${date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}`;
}

export function IdeaSuggestions() {
  const waddle = useWaddle();
  const [cityDraft, setCityDraft] = useState("");
  const [editingCity, setEditingCity] = useState(false);
  const [events, setEvents] = useState<EventsState>({ status: "idle" });
  const city = waddle?.city ?? "";
  const signedIn = Boolean(waddle?.signedIn);

  useEffect(() => {
    if (!signedIn) return;
    let live = true;
    setEvents({ status: "loading" });
    Promise.resolve(actions.loadEvents(city)).then((result) => {
      if (!live) return;
      if (!result || "error" in result) setEvents({ status: "error", message: result?.error || "Couldn't load events right now." });
      else if (!result.configured) setEvents({ status: "off" });
      else setEvents({ status: "ready", events: result.events });
    });
    return () => {
      live = false;
    };
  }, [city, signedIn]);

  if (!waddle || waddle.guest) return null;
  const ideas = suggestActivities({ groupSize: waddle.groupSize, existingTitles: waddle.ideaTitles, count: 6 });
  const taken = new Set(waddle.ideaTitles.map((title) => title.toLowerCase()));
  // Events need a signed-in member and a server with an events key.
  const showEvents = signedIn && (events.status === "ready" || events.status === "error" || (events.status === "loading" && Boolean(city)));

  function saveCity(event: FormEvent) {
    event.preventDefault();
    const next = cityDraft.trim();
    if (!next) return;
    actions.setCity(next);
    setEditingCity(false);
  }

  return (
    <section id="ideaSuggestions" aria-label="Idea suggestions" className="mb-4 rounded-2xl border border-border bg-card p-4">
      <div className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1">
        <Sparkles aria-hidden="true" className="size-4 shrink-0 text-primary" />
        <h3 className="m-0 text-sm font-semibold">Need ideas?</h3>
        <span className="basis-full text-xs text-muted-foreground">Tap one to add it for the group to vote on.</span>
      </div>
      <div className="flex flex-wrap gap-2" data-activity-suggestions>
        {ideas.map((idea) => (
          <Button
            key={idea.title}
            variant="outline"
            size="sm"
            className="h-auto min-h-11 max-w-full justify-start whitespace-normal py-2 text-left"
            title={idea.description}
            data-suggest-idea={idea.title}
            onClick={() => actions.addIdea({ title: idea.title, description: idea.description, tag: idea.tag })}
          >
            <Plus aria-hidden="true" /> {idea.title}
          </Button>
        ))}
      </div>

      {showEvents ? (
        <div className="mt-4" data-local-events>
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <CalendarDays aria-hidden="true" className="size-4 text-primary" />
            <h3 className="m-0 text-sm font-semibold">{city ? `Happening near ${city}` : "Happening near you"}</h3>
            {city && !editingCity ? (
              <Button variant="link" size="sm" className="h-auto p-0 text-xs" onClick={() => { setCityDraft(city); setEditingCity(true); }}>
                Change city
              </Button>
            ) : null}
          </div>
          {!city || editingCity ? (
            <form className="flex flex-wrap items-center gap-2" onSubmit={saveCity}>
              <label className="sr-only" htmlFor="groupCity">Where your group usually meets</label>
              <input
                id="groupCity"
                className="text-input max-w-56"
                placeholder="City, like Toronto"
                maxLength={60}
                value={cityDraft}
                onChange={(event) => setCityDraft(event.target.value)}
              />
              <Button type="submit" size="sm">Show events</Button>
              <span className="text-xs text-muted-foreground">Shared with your group. Only the city and dates are used to look up events.</span>
            </form>
          ) : events.status === "loading" ? (
            <p className="m-0 text-xs text-muted-foreground">Looking for events…</p>
          ) : events.status === "error" ? (
            <p className="m-0 text-xs text-muted-foreground">{events.message}</p>
          ) : events.status === "ready" && !events.events.length ? (
            <p className="m-0 text-xs text-muted-foreground">Nothing listed for the next two weeks.</p>
          ) : events.status === "ready" ? (
            <>
              <ul className="m-0 grid list-none gap-2 p-0 sm:grid-cols-2">
                {events.events.slice(0, 6).map((event) => {
                  const added = taken.has(event.title.toLowerCase());
                  return (
                    <li key={event.id} className="flex items-start gap-3 rounded-xl border border-border p-2.5" data-event={event.id}>
                      {event.image ? <img src={event.image} alt="" loading="lazy" className="size-14 flex-none rounded-lg object-cover" /> : null}
                      <div className="min-w-0 flex-1">
                        <strong className="block truncate text-sm">{event.title}</strong>
                        <small className="block text-xs text-muted-foreground">{eventWhen(event)}</small>
                        {event.venue ? (
                          <small className="flex items-center gap-1 truncate text-xs text-muted-foreground">
                            <MapPin aria-hidden="true" className="size-3" /> {event.venue}
                          </small>
                        ) : null}
                        <div className="mt-1.5 flex gap-2">
                          <Button
                            size="sm"
                            variant={added ? "ghost" : "outline"}
                            disabled={added}
                            onClick={() =>
                              actions.addIdea({
                                title: event.title,
                                description: `${eventWhen(event)}${event.venue ? ` at ${event.venue}` : ""}${event.url ? `. Tickets: ${event.url}` : ""}`,
                                location: event.venue,
                                tag: event.category || "EVENT",
                              })
                            }
                          >
                            {added ? "Added" : <><Plus aria-hidden="true" /> Add as idea</>}
                          </Button>
                          {event.url ? (
                            <a href={event.url} target="_blank" rel="noopener noreferrer" className={buttonVariants({ size: "sm", variant: "link", className: "px-1" })}>
                              Details <ExternalLink aria-hidden="true" />
                            </a>
                          ) : null}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
              <p className="mt-2 mb-0 text-[12px] text-muted-foreground">Events from Ticketmaster.</p>
            </>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
