# What If I'm Out?

**Test a tough call without you. Fix what breaks before you leave.**

In many small businesses, everyday decisions still wait for the owner, so the owner can never really be away. What If I'm Out? simulates one difficult situation while the owner is gone and shows where the decision gets stuck. The owner answers one question, that answer becomes a written rule, and the same situation runs again with the new rule in place.

It is designed for SMBs, demonstrated with an HVAC company. Bob, his team, and his customers are fictional.

## Demo

- **Live app:** [https://what-if-im-out.vercel.app](https://what-if-im-out.vercel.app)
- **Video:** [https://youtu.be/MFzf8sbklKI](https://youtu.be/MFzf8sbklKI)

No login is needed.

## Try it in one minute

1. Open the app and pick **What if someone pretends to be Bob?**
2. Press **Play the recorded run**. Erin, who handles payments, gets a message from an unknown number asking her to wire $3,200. In the recording she waits for Bob, and time runs out.
3. Read **What got stuck**, then pick the suggested rule about calling a number the company already has. Press **See the new rule**.
4. Press **Approve and play the recorded run**. The same case now passes, with before and after side by side and a guide you can copy.

To go further:

- Press **Run live** to run the case with the real model. It takes up to a minute and can end differently from the recording.
- Pick a weaker rule, such as asking the sender to confirm, and see whether it holds up.
- Choose **Write my own rule** and describe a rule in your own words. This needs the live AI service.

## Architecture

```mermaid
flowchart TD
    owner["Owner's answer<br/>a suggestion or their own words"]
    translator["Translator agent (AI)<br/>own words to a menu rule"]
    builder["Rule builder (code)<br/>validates the answer, writes the rule"]
    guide[("Company guide<br/>the state that changes")]
    orchestrator["Orchestrator (code)<br/>turns, clock, limits, status"]
    staff["Staff agent (AI)<br/>picks one action per turn"]
    outsider["Outsider agent (AI)<br/>plays the customer or sender"]
    hidden["Hidden facts<br/>such as the lowest discount accepted"]
    checks{"Checks (code)<br/>on time, grounded, answered"}
    passed["Passed"]
    examiner["Examiner agent (AI)<br/>explains the gap, suggests rules"]

    owner -->|"own words"| translator --> builder
    owner -->|"suggestion"| builder
    builder -->|"adds one rule"| guide
    guide --> orchestrator
    hidden --> orchestrator
    orchestrator <--> staff
    orchestrator <--> outsider
    orchestrator -->|"transcript"| checks
    checks -->|"all three true"| passed
    checks -->|"any one false"| examiner
    examiner -->|"finding and rule choices"| owner
```

The guide is the only thing that changes between the two runs. The situation, the prompts, and the checks stay the same, so before and after can be compared.

Each agent sees only what its role would know:

| Agent | Sees | Does not see |
| --- | --- | --- |
| Staff | The guide, the team, prices, the conversation, the simulated clock | Hidden facts, the time limit, the pass conditions |
| Outsider | Its role, its hidden facts, the conversation | The company guide |
| Examiner | The transcript, the guide, the finished check results, the rule menu | The expected answer |
| Translator | The owner's sentence, the rule menu | The scenario |

Where things are:

| Path | What it holds |
| --- | --- |
| `data/` | The business, the three scenarios, and the recorded runs |
| `lib/simulation/` | The orchestrator |
| `lib/ai/` | Prompts, what each agent may see, and the Gemini client |
| `lib/checks/` | The scoring, as pure functions |
| `app/api/` | The three server routes |
| `tests/` | Tests that never call the AI |

## How the model is used, and why code does the scoring

The app calls `gemini-3.5-flash-lite` through Google's official JavaScript SDK, `@google/genai`. Every answer must be JSON that matches a schema, and Zod checks it again on the server. Each employee turn is one structured action, such as `offer_discount` with a percent and the ID of the rule behind it.

**AI output can differ between runs.** The conversation, the employee's choices, the finding, its label (such as "Write the rule" or "Delegate it"), and the suggested rules may all change, even when the starting point is the same. The app shows them as they are.

**Pass or fail is calculated by code.** No model is asked whether a run went well. A run passes only if all three checks are true:

- **On time:** the case was settled within the time limit. Code moves the clock, not the AI.
- **Grounded:** the deciding action names a real rule of the right kind, stays within its limit, and was taken by someone the rule allows.
- **Answered:** the other person got an answer.

The same transcript with the same guide always gets the same result. Two live runs can still end differently, because the employee agent may act differently.

Code also decides whether a customer accepts an offer, using the hidden facts. A persuasive sentence from an agent cannot change the outcome.

The Examiner chooses from one fixed menu that contains strong and weak rules and is the same for every scenario. It is not told which rule will work. Code drops suggestions that are invalid or repeated, and any rule from the menu can be tested in any scenario.

## Errors and unexpected cases

- **An error is never a failure.** If a run breaks for technical reasons, it is an `error` and is not scored.
- **Invalid AI output** gets one more try. If it is still invalid, the run stops as an error.
- **Brief server problems** (5xx) get one more try. A used-up quota stops the run at once.
- **Hard limits:** 6 employee actions and 10 AI calls per run, and 15 seconds per call.
- **No live service?** If the API fails, the quota is used up, or live runs are turned off, the app shows a recorded run, says so, and gives the reason. If your answer differs from the one in the recording, it says that too.
- **No usable suggestions?** The app shows a standard form instead.
- **A rule outside the menu** gets the message "This rule can't be tested in this demo yet."
- **A live run that passes the first time** is shown as a pass. Nothing is forced to fail.
- **Safe but unsupported:** if the employee holds a suspicious transfer and no rule supports it, the run still fails, and the result explains that another employee could act differently.

The browser sends only the owner's answer, never a finished rule. The server validates it and writes the rule. The API key stays on the server.

### Recorded runs

Recordings are real runs, saved by `npm run record` and not edited by hand. Each one shows its date and model. A run is repeated during recording only if it ends in an error; a pass or a fail is kept as it is. The tests score every recording again and compare the results.

## Run it locally

You need Node.js 22.12 or later. A Gemini API key from [Google AI Studio](https://aistudio.google.com/apikey) is needed only for live runs.

```bash
git clone https://github.com/jordantandi/what-if-im-out.git
cd what-if-im-out
npm install
```

Copy `.env.example` to `.env.local` and fill in your key:

| Variable | Meaning |
| --- | --- |
| `GEMINI_API_KEY` | Your Gemini API key. Used only on the server. |
| `GEMINI_MODEL` | The model to use. Defaults to `gemini-3.5-flash-lite`. |
| `LIVE_RUNS_ENABLED` | `true` allows live runs. Any other value shows recordings only. |

Then start the app and open http://localhost:3000:

```bash
npm run dev
```

Checks. None of them call the AI or need a key:

```bash
npm test
npm run lint
npm run typecheck
npm run build
```

`npm run record` runs every scenario again with the real API and replaces the recordings. It pauses between runs to stay within the free quota.

## Limitations

- **Three scenarios:** a discount request, a repair that costs more than quoted, and a message from someone claiming to be the owner.
- **A fixed set of rule types:** discount limits, extra cost limits, and three ways to verify a payment. Other rules cannot be tested yet.
- **One fictional business.** The data is made up, and the app has not been tested in a real business.
- **A small, fast model.** It can misread a rule or make an odd choice. One run shows what happened once, not how often it would happen.
- **Simplified people.** For example, a colleague asked to approve a transfer always agrees, a sender asked to confirm always says yes, and Bob never answers his phone.
- **A narrow meaning of "answered".** Code checks that a message was sent with or after the decision, not how well it was written.
- **A shared free quota.** Live runs on the public demo may be unavailable at busy times. Recordings still work.

A pass means the rule worked in that run of that scenario. It is not a guarantee.

## Credits

- **AI model:** [Gemini API](https://ai.google.dev/) by Google, through [`@google/genai`](https://www.npmjs.com/package/@google/genai) (Apache-2.0)
- **App:** [Next.js](https://nextjs.org/), [React](https://react.dev/) and React DOM, [Tailwind CSS](https://tailwindcss.com/) and `@tailwindcss/turbopack`, [Zod](https://zod.dev/), and `server-only` (all MIT)
- **Development:** [TypeScript](https://www.typescriptlang.org/) (Apache-2.0); [Vitest](https://vitest.dev/), [ESLint](https://eslint.org/), `eslint-config-next`, [tsx](https://tsx.is/), and the `@types` packages for Node.js, React, and React DOM (all MIT)
- **Fonts:** [Barlow](https://fonts.google.com/specimen/Barlow) and [Barlow Condensed](https://fonts.google.com/specimen/Barlow+Condensed) (SIL Open Font License), through `next/font`
- **Hosting:** [Vercel](https://vercel.com/)
- **Development assistant:** built with help from [Claude Code](https://claude.com/claude-code) by Anthropic
