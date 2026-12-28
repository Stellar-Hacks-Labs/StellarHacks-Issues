/**
 * Whether a submission's repository was proved to belong to the team.
 *
 * A badge, not a gate. The constitution may refuse unverified repositories at
 * submit time; this mark only says what the last check found.
 */

export function RepoBadge({
  standing,
  login,
}: {
  standing: "verified" | "unverified" | "unchecked" | null | undefined;
  login?: string | null;
}) {
  if (standing === null || standing === undefined || standing === "unchecked") {
    return (
      <span className="inline-flex items-center gap-1.5 text-[0.875rem] text-ink-faint">
        <span aria-hidden className="size-1.5 rounded-full bg-rule-strong" />
        Repository not checked
      </span>
    );
  }

  if (standing === "verified") {
    return (
      <span className="inline-flex items-center gap-1.5 text-[0.875rem] text-verified">
        <span aria-hidden className="size-1.5 rounded-full bg-verified" />
        {login !== null && login !== undefined && login.length > 0
          ? `Verified GitHub repository (@${login})`
          : "Verified GitHub repository"}
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 text-[0.875rem] text-ink-soft">
      <span aria-hidden className="size-1.5 rounded-full bg-ink-faint" />
      Unverified GitHub repository
    </span>
  );
}
