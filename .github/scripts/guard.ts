// Closes issues of Privoice/feedback that were not opened by the bot.
// Runs from .github/workflows/guard.yml; the decision is a pure function so tests can cover it.

export const CLOSING_MESSAGE = [
  "Les Retours se font uniquement depuis Discord : utilisez la commande `/feedback` sur le Discord Privoice. Cette issue est fermée automatiquement.",
  "",
  "Retours are only accepted from Discord: please use the `/feedback` command on the Privoice Discord. This issue was closed automatically.",
].join("\n");

export type Decision = "keep" | "close";

/** GitHub logins are case-insensitive. An empty bot login is a setup error, never "close everything". */
export function decide(author: string, botLogin: string): Decision {
  const bot = botLogin.trim().toLowerCase();
  const opener = author.trim().toLowerCase();
  if (!bot) throw new Error("The bot login is not configured (repository variable FEEDBACK_BOT_LOGIN)");
  if (!opener) throw new Error("The issue has no author");
  return opener === bot ? "keep" : "close";
}

export interface GuardInput {
  repo: string;
  number: number;
  author: string;
  botLogin: string;
  token: string;
}

/** Closes the issue first so the guard holds even if the comment fails, then explains why. */
export async function guardIssue(input: GuardInput, fetcher: typeof fetch = fetch): Promise<Decision> {
  const decision = decide(input.author, input.botLogin);
  if (decision === "keep") return decision;

  const base = `https://api.github.com/repos/${input.repo}/issues/${input.number}`;
  const send = async (url: string, method: string, body: object) => {
    const response = await fetcher(url, {
      method,
      headers: {
        authorization: `Bearer ${input.token}`,
        accept: "application/vnd.github+json",
        "x-github-api-version": "2022-11-28",
        "content-type": "application/json",
      },
      body: JSON.stringify(body),
    });
    if (!response.ok) throw new Error(`${method} ${url} failed with ${response.status}`);
  };

  await send(base, "PATCH", { state: "closed", state_reason: "not_planned" });
  await send(`${base}/comments`, "POST", { body: CLOSING_MESSAGE });
  return decision;
}

function env(name: string): string {
  return process.env[name] ?? "";
}

if (import.meta.main) {
  const number = Number(env("ISSUE_NUMBER"));
  if (!Number.isInteger(number) || number <= 0) throw new Error("ISSUE_NUMBER is missing or invalid");
  const decision = await guardIssue({
    repo: env("REPO"),
    number,
    author: env("ISSUE_AUTHOR"),
    botLogin: env("BOT_LOGIN"),
    token: env("GITHUB_TOKEN"),
  });
  console.log(`Issue #${number}: ${decision === "keep" ? "opened by the bot, left untouched" : "closed"}`);
}
