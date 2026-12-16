// People shown on /team. Add one entry per person; the grid appears as soon as
// the list has at least one entry. `photo` is a path under /public (optional;
// initials are shown without it). `linkedin` is a full URL (optional).
export type TeamMember = {
  name: string;
  role: string;
  bio: string;
  photo?: string;
  linkedin?: string;
};

export const TEAM: TeamMember[] = [];
