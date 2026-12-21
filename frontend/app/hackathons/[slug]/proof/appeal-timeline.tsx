import { isAppealOpen } from "../../../../lib/appeal-material";
import { caseMaterial, caseRoles, casesOf, linkedAppealWallets } from "../../../../lib/appeals-server";
import type { Rules } from "../../../../lib/rules";
import { AppealForm } from "./appeal-form";

export async function AppealTimeline({ contract, rules }: { contract: string; rules: Rules | null }) {
  const cases = await casesOf(contract).catch(() => null);
  if (cases === null) return <p role="status">Appeal history is temporarily unavailable.</p>;
  if (cases.length === 0) return null;
  const wallets = await linkedAppealWallets();

  return (
    <section className="grid gap-4 rounded border border-rule p-5">
      <h2>Appeals and disqualification decisions</h2>
      {await Promise.all(cases.map(async item => {
        const [role, materials] = await Promise.all([
          caseRoles(contract, item.team, wallets, rules),
          caseMaterial(contract, item.team),
        ]);
        const evidence = materials.find(row => row.kind === "appeal" && row.actor === item.evidence?.member && row.digest === item.evidence.digest);
        const hasAccess = role.members.length > 0 || role.judges.length > 0;
        const mayAppeal = !item.evidence && !item.decision && isAppealOpen(item.openedAt, rules?.appealWindow ?? 0, Date.now());
        const canResolve = !item.decision && wallets.length > 0 && Boolean(rules?.appealWindow) &&
          Date.now() >= Date.parse(item.openedAt) + (rules?.appealWindow ?? 0) * 1_000;
        const judges = role.judges.filter(judge => !item.votes.some(vote => vote.judge === judge));

        return (
          <article key={item.team} className="grid gap-3 border-t border-rule pt-4">
            <h3>Team {item.team}</h3>
            <ol className="grid gap-2">
              <li>Opened <time dateTime={item.openedAt}>{new Date(item.openedAt).toISOString()}</time>
                <p className="break-all">Reason digest <code>{item.reason}</code></p>
              </li>
              {item.evidence && <li>
                Appeal submitted <time dateTime={item.evidence.at}>{new Date(item.evidence.at).toISOString()}</time>
                <p className="break-all">Evidence digest <code>{item.evidence.digest}</code></p>
                {evidence && hasAccess && <>
                  <p className="whitespace-pre-wrap">{evidence.manifest.text}</p>
                  <ul>
                    {evidence.manifest.links.map(link => <li key={link}><a className="underline" href={link} rel="noreferrer" target="_blank">{link}</a></li>)}
                    {evidence.manifest.files.map((file, index) => (
                      <li key={index}>
                        <a className="underline" href={`/api/appeals/file?contract=${contract}&team=${item.team}&file=${index}`}>{file.name}</a>
                        <p className="break-all">SHA-256 <code>{file.sha256}</code></p>
                      </li>
                    ))}
                  </ul>
                </>}
              </li>}
              {item.votes.map(vote => {
                const reason = materials.find(row => row.kind === "response" && row.actor === vote.judge);
                return <li className="break-all" key={vote.judge}>
                  Judge {vote.judge} voted to uphold <time dateTime={vote.at}>{new Date(vote.at).toISOString()}</time>
                  {reason && (item.decision || hasAccess) && <p className="whitespace-pre-wrap">{reason.manifest.text}</p>}
                </li>;
              })}
              {item.decision && <li>
                <strong>{item.decision.upheld ? "Disqualification upheld" : "Disqualification dismissed"}</strong>
                <p>{item.decision.approvals} approval votes · <time dateTime={item.decision.at}>{new Date(item.decision.at).toISOString()}</time></p>
              </li>}
            </ol>
            {mayAppeal && role.members.length > 0 && <AppealForm kind="appeal" contract={contract} team={item.team} wallets={role.members} />}
            {!item.decision && judges.length > 0 && <AppealForm kind="response" contract={contract} team={item.team} wallets={judges} />}
            {canResolve && <AppealForm kind="resolve" contract={contract} team={item.team} wallets={wallets} />}
          </article>
        );
      }))}
    </section>
  );
}
