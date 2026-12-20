import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ScenarioFlow } from "@/components/scenario-flow";
import { business, scenarios, toPublicScenario } from "@/lib/data";
import { getRecording } from "@/lib/recordings";
import { APP_NAME } from "@/lib/text";

export const dynamicParams = false;

export function generateStaticParams() {
  return scenarios.map(({ id }) => ({ id }));
}

export async function generateMetadata({ params }: PageProps<"/scenario/[id]">): Promise<Metadata> {
  const { id } = await params;
  const scenario = scenarios.find((candidate) => candidate.id === id);
  return { title: scenario ? `${scenario.title} | ${APP_NAME}` : APP_NAME };
}

export default async function ScenarioPage({ params }: PageProps<"/scenario/[id]">) {
  const { id } = await params;
  const scenario = scenarios.find((candidate) => candidate.id === id);
  if (!scenario) notFound();

  return (
    <>
      <header className="pegboard px-5 py-4">
        <nav className="mx-auto flex max-w-5xl items-center justify-between gap-4 text-white">
          <span className="font-display text-2xl font-bold">{APP_NAME}</span>
          <Link href="/" className="py-2 text-lg underline underline-offset-4 focus-visible:outline-white">
            All questions
          </Link>
        </nav>
      </header>
      <main className="mx-auto w-full max-w-[66.5rem] px-5 py-8 sm:py-12">
        <ScenarioFlow
          key={id}
          scenario={toPublicScenario(scenario, business)}
          business={business}
          recording={getRecording(id)}
        />
        <section className="mt-14 border-t border-line pt-6">
          <h2 className="text-2xl font-bold">Test another question</h2>
          <ul className="mt-2 text-lg">
            {scenarios
              .filter((other) => other.id !== id)
              .map((other) => (
                <li key={other.id}>
                  <Link href={`/scenario/${other.id}`} className="inline-block py-2 underline underline-offset-4">
                    {other.title}
                  </Link>
                </li>
              ))}
          </ul>
        </section>
      </main>
    </>
  );
}
