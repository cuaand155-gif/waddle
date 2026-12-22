// Together: the group's passport. One stamp for each plan whose time has passed,
// and a memory book under each stamp that members can write on. Guests see the
// stamps but can't write memories (lib/guests.js keeps memories out of their view).
import { useState } from "react";
import { Stamp } from "@/components/Stamp";
import { Button } from "@/components/ui/button";
import { actions, useWaddle, type PassportMemory, type PassportStamp } from "@/lib/store";
import { formatClock, formatDayStamp } from "/lib/planner.js";
import { memoriesFor } from "/lib/together.js";

export function Together() {
  const waddle = useWaddle();
  if (!waddle) return null;
  const stamps = waddle.stamps ?? [];
  return (
    <div className="mt-6" data-together>
      <div className="section-heading compact">
        <div>
          <p className="eyebrow">TOGETHER</p>
          <h2 id="togetherTitle">Your group's passport</h2>
        </div>
      </div>
      {stamps.length === 0 ? (
        <p className="empty-note" data-together-empty>
          Finish a plan and it gets a stamp here. Each plan earns one, and it stays even if the group plans something new.
        </p>
      ) : (
        <ol className="grid grid-cols-1 gap-4 sm:grid-cols-2" data-together-stamps>
          {stamps.map((stamp) => (
            <StampCard key={stamp.id} stamp={stamp} memories={waddle.memories ?? []} members={waddle.members ?? []} me={waddle.me} canWrite={!waddle.guest} limit={waddle.memoryLimit} />
          ))}
        </ol>
      )}
    </div>
  );
}

function StampCard({
  stamp,
  memories,
  members,
  me,
  canWrite,
  limit,
}: {
  stamp: PassportStamp;
  memories: PassportMemory[];
  members: { id: string; name: string }[];
  me: string;
  canWrite: boolean;
  limit: number;
}) {
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const when = new Date(stamp.at);
  const list = memoriesFor(memories, stamp);
  const nameOf = (id: string) => members.find((member) => member.id === id)?.name ?? "Someone";

  async function save() {
    if (!draft.trim() || saving) return;
    setSaving(true);
    const ok = await actions.addMemory(stamp, draft);
    setSaving(false);
    if (ok) setDraft("");
  }

  return (
    <li className="flex min-w-0 gap-3 rounded-2xl border bg-card p-4" data-stamp={stamp.planId}>
      <div className="shrink-0">
        <Stamp design={stamp.design} seed={stamp.id} />
      </div>
      <div className="min-w-0 flex-1">
        <h3 className="truncate text-sm font-semibold">{stamp.activity}</h3>
        <p className="text-xs text-muted-foreground">
          {formatDayStamp(when)}, {formatClock(when)}
          {stamp.location ? ` · ${stamp.location}` : ""}
        </p>
        <ul className="mt-2 space-y-2" aria-label="Memories">
          {list.map((memory) => (
            <li key={memory.id} className="rounded-lg bg-muted/50 p-2 text-sm" data-memory={memory.id}>
              <p>{memory.text}</p>
              <div className="mt-1 flex items-center justify-between text-xs text-muted-foreground">
                <span>{nameOf(memory.authorId)}</span>
                {memory.authorId === me ? (
                  <button type="button" className="underline" onClick={() => actions.deleteMemory(memory.id)} aria-label="Delete your memory">
                    Delete
                  </button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
        {canWrite ? (
          <form
            className="mt-2 flex gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              void save();
            }}
          >
            <input
              className="min-w-0 flex-1 rounded-md border bg-background px-2 py-1 text-sm"
              value={draft}
              maxLength={limit}
              placeholder="Add a memory"
              aria-label={`Add a memory of ${stamp.activity}`}
              onChange={(event) => setDraft(event.target.value)}
            />
            <Button type="submit" size="sm" variant="outline" disabled={saving || !draft.trim()}>
              Save
            </Button>
          </form>
        ) : null}
      </div>
    </li>
  );
}
