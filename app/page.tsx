import Link from "next/link";
import { business, scenarios } from "@/lib/data";
import { APP_NAME, TAGLINE, intro } from "@/lib/text";

export default function Home() {
  const { owner } = business;
  const { hook, about } = intro(business);
  return (
    <main>
      <div className="pegboard px-5 pt-10 pb-14 sm:pt-14 sm:pb-20">
        <div className="mx-auto max-w-5xl">
          <h1 className="text-5xl font-bold text-white sm:text-7xl">{APP_NAME}</h1>
          <p className="mt-3 max-w-xl text-xl text-white">{TAGLINE}</p>
          <p className="mt-8 max-w-2xl font-display text-3xl leading-tight font-semibold text-balance text-ticket">{hook}</p>
          <p className="mt-2 max-w-xl text-lg text-white">{about}</p>

          <h2 className="mt-10 text-2xl font-semibold text-white">Pick a question to test</h2>
          <ul className="mt-6 grid gap-8 md:grid-cols-3 md:gap-6">
            {scenarios.map((scenario) => (
              <li key={scenario.id}>
                <Link
                  href={`/scenario/${scenario.id}`}
                  className="group relative flex h-full flex-col rounded-sm bg-ticket px-5 pt-9 pb-5 shadow-[0_6px_0_#16302b] transition-transform hover:-translate-y-1 focus-visible:outline-white"
                >
                  {/* The hook the ticket hangs on */}
                  <span
                    aria-hidden
                    className="absolute top-3 left-1/2 size-4 -translate-x-1/2 rounded-full border-4 border-board-line bg-board"
                  />
                  <span className="font-display text-3xl leading-tight font-bold text-balance">{scenario.title}</span>
                  <span className="mt-auto pt-8 text-lg font-semibold underline decoration-2 underline-offset-4">
                    Test this
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="mx-auto grid max-w-[66.5rem] gap-8 px-5 py-12 text-lg md:grid-cols-2">
        <section>
          <h2 className="text-3xl font-bold">Meet {owner.name}</h2>
          <p className="mt-2 max-w-prose">
            {owner.name} owns {business.business.name}, with {business.staff.length} employees.{" "}
            {owner.name} has not taken a full week off in {owner.yearsWithoutFullWeekOff} years, because too many small
            decisions still need the owner.
          </p>
        </section>
        <section>
          <h2 className="text-3xl font-bold">How a test works</h2>
          <ol className="mt-2 max-w-prose list-decimal space-y-1 pl-6">
            <li>AI plays an employee and the person they deal with while {owner.name} is away.</li>
            <li>If the case gets stuck, you answer one question as {owner.name}.</li>
            <li>The same case runs again with your new rule.</li>
          </ol>
        </section>
      </div>
    </main>
  );
}
