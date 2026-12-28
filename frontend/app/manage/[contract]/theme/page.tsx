import Link from "next/link";

import { Measure } from "../../../components/primitives";
import { nameOf } from "../../../../lib/chain";
import { ThemeForm } from "./form";

export const dynamic = "force-dynamic";

export default async function ThemePage({
  params,
}: {
  params: Promise<{ contract: string }>;
}) {
  const { contract } = await params;
  const named = await nameOf(contract);

  return (
    <main className="flex-1">
      <Measure className="py-10 pb-24 sm:py-12">
        <p className="mb-6">
          <Link className="underline" href={`/manage/${contract}`}>
            Back to the panel
          </Link>
        </p>
        <h1 className="text-[clamp(1.75rem,3.5vw,2.5rem)]">Theme and domain</h1>
        <p className="mt-3 max-w-[40rem] text-ink-soft">
          Colours that fail WCAG contrast cannot be saved. The proof link stays on every
          white-labelled page, and proof and constitution addresses stay on the canonical record.
        </p>
        <ThemeForm contractId={contract} slug={named?.slug ?? null} />
      </Measure>
    </main>
  );
}
