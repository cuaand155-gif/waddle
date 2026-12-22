// Types for lib/together.js (the group's passport: stamps and memories; see that file).
export interface PassportStampLike {
  planId: string;
  at: string;
}
export interface PassportMemoryLike extends PassportStampLike {
  id: string;
  authorId: string;
  text: string;
  createdAt: string;
}
export declare function memoriesFor<T extends PassportMemoryLike>(memories: readonly T[] | null | undefined, stamp: PassportStampLike): T[];
