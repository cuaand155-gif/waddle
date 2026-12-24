// Together: who is in a shared space, and who runs it (the rules in SHARED-GROUPS-DESIGN, 0010).
// Local rules only, for a space kept on this device. The same rules as the shared backend:
//  - A member leaves: if the owner leaves, the role passes to the longest-standing member (earliest joiner).
//  - If nobody is left, the space is deleted.
//  - Leaving or being removed expires the space's open invite codes, so an old code can't let someone back in.
//  - Only the owner can revoke an invite or remove a member; the owner can't remove themselves (use leave).
// Dependency-free. Nothing here sends anything.

const byJoined = (a, b) => (a.joinedAt < b.joinedAt ? -1 : a.joinedAt > b.joinedAt ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

const expireInvites = (invites, now) =>
  (invites || []).map((invite) => (invite.expiresAt && Date.parse(invite.expiresAt) <= now ? invite : { ...invite, expiresAt: new Date(now).toISOString() }));

/** A member leaves. Returns { space, outcome } where outcome is left, ownership_moved, group_deleted or not_a_member. */
export function leaveTogether(space, memberId, now = Date.now()) {
  const members = space?.members || [];
  if (!members.some((member) => member.id === memberId)) return { space, outcome: "not_a_member" };
  const remaining = members.filter((member) => member.id !== memberId).sort(byJoined);
  if (!remaining.length) return { space: null, outcome: "group_deleted" };
  const moved = space.ownerId === memberId;
  return {
    space: {
      ...space,
      members: remaining,
      ownerId: moved ? remaining[0].id : space.ownerId,
      invites: expireInvites(space.invites, now),
    },
    outcome: moved ? "ownership_moved" : "left",
  };
}

/** The owner revokes an invite code. Codes already used keep their members. */
export function revokeTogetherInvite(space, inviteId, actorId, now = Date.now()) {
  if (space?.ownerId !== actorId) return { space, error: "Only the owner can revoke an invite." };
  const found = (space.invites || []).some((invite) => invite.id === inviteId);
  if (!found) return { space, error: "That invite is gone." };
  return {
    space: { ...space, invites: (space.invites || []).map((invite) => (invite.id === inviteId ? { ...invite, expiresAt: new Date(now).toISOString() } : invite)) },
    error: "",
  };
}

/** The owner removes someone else. Their departure expires the open invites, as with leaving. */
export function removeTogetherMember(space, personId, actorId, now = Date.now()) {
  if (space?.ownerId !== actorId) return { space, error: "Only the owner can remove someone." };
  if (personId === actorId) return { space, error: "To leave, use Leave instead." };
  if (!(space.members || []).some((member) => member.id === personId)) return { space, error: "That person is not in this space." };
  return {
    space: { ...space, members: space.members.filter((member) => member.id !== personId), invites: expireInvites(space.invites, now) },
    error: "",
  };
}
