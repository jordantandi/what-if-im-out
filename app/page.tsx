import { business, scenarios } from "@/lib/data";
import { APP_NAME, TAGLINE, fictionNotice } from "@/lib/text";

// Placeholder page. The full interface is built in phase 3.
export default function Home() {
  return (
    <main className="mx-auto max-w-2xl p-6">
      <h1 className="text-3xl font-bold">{APP_NAME}</h1>
      <p className="mt-2">{TAGLINE}</p>
      <ul className="mt-6 space-y-2">
        {scenarios.map((scenario) => (
          <li key={scenario.id}>{scenario.title}</li>
        ))}
      </ul>
      <footer className="mt-10 text-sm">{fictionNotice(business)}</footer>
    </main>
  );
}
