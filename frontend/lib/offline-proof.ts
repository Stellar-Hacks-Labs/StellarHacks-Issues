import type { Results } from "./results";
import type { Roots } from "./roots";

type Proof = {
  name: string;
  contract: string;
  digest: string | null;
  rules: unknown;
  roots: Roots;
  results: Results[];
  capturedAt: string;
};

const escape = (value: string) => value.replace(/[&<>"']/g, character => (
  { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[character] ?? character
));

export function offlineProofHtml(proof: Proof): string {
  const trackResults = proof.results.map(track => `
    <h3>${escape(track.track)}</h3>
    <ol>${track.places.map(place => `<li value="${place.rank}">Team ${place.team} · ${place.finalScore}</li>`).join("")}</ol>
  `).join("");
  const constitution = proof.rules === null
    ? "<p>Frozen rules were unavailable when this copy was saved.</p>"
    : `<pre>${escape(JSON.stringify(proof.rules, (_, value) => typeof value === "bigint" ? value.toString() : value, 2))}</pre>`;
  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escape(proof.name)} · Offline proof</title>
<style>
body { margin: 2rem auto; max-width: 58rem; padding: 0 1rem; color: #171717; background: #fff; font: 1rem/1.5 system-ui; }
aside { border: 2px solid #7b4500; padding: 1rem; background: #fff1d0; }
code, pre { overflow-wrap: anywhere; white-space: pre-wrap; }
</style></head>
<body>
<main>
<aside role="status"><strong>Offline copy · stale</strong><p>Saved <time datetime="${escape(proof.capturedAt)}">${escape(proof.capturedAt)}</time>. Results and rules may have changed. Reconnect and reload to check the current proof.</p></aside>
<h1>${escape(proof.name)}</h1>
<p>Hackathon contract <code>${escape(proof.contract)}</code></p>
<h2>Proof digests</h2>
<dl>
<dt>Constitution</dt><dd><code>${escape(proof.digest ?? "Unavailable")}</code></dd>
<dt>Scores</dt><dd><code>${escape(proof.roots.scores ?? "Unavailable")}</code></dd>
<dt>Ballots</dt><dd><code>${escape(proof.roots.ballots ?? "Unavailable")}</code></dd>
</dl>
<h2>Results at capture</h2>
${trackResults || "<p>No results were available in this copy.</p>"}
<h2>Constitution</h2>
${constitution}
</main>
</body></html>`;
}
