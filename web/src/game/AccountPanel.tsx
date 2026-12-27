import { type FormEvent, useState } from "react";
import { type Account, AccountError, type Accounts, COMPANIES } from "../account/ports";
import type { SyncStatus } from "../account/SaveSync";
import type { Adventurer } from "../adventure/adventurer";

interface Props {
  accounts: Accounts;
  account: Account | undefined;
  status: SyncStatus;
  adventurer: Adventurer;
  onDeleteCloudSave(): Promise<boolean>;
  onSignOut(): Promise<void>;
  onClose(): void;
}

const STATUS: Record<SyncStatus, string> = {
  saved: "Your adventure is saved to your account.",
  saving: "Saving…",
  offline: "Can't reach the server. Your adventure is safe on this device and will be sent later.",
  refused: "The server didn't accept this save. Your adventure is still safe on this device.",
};

function download(adventurer: Adventurer): void {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([JSON.stringify(adventurer, null, 2)], { type: "application/json" }),
  );
  link.download = "persuadle-adventure.json";
  link.click();
  URL.revokeObjectURL(link.href);
}

export function AccountPanel({
  accounts,
  account,
  status,
  adventurer,
  onDeleteCloudSave,
  onSignOut,
  onClose,
}: Props) {
  const [email, setEmail] = useState("");
  const [note, setNote] = useState("");
  const [isBusy, setIsBusy] = useState(false);
  const [isSureToDelete, setIsSureToDelete] = useState(false);

  const attempt = async (work: () => Promise<string>) => {
    setIsBusy(true);
    setNote("");
    try {
      setNote(await work());
    } catch (error) {
      setNote(error instanceof AccountError ? error.message : "Something went wrong. Try again.");
    } finally {
      setIsBusy(false);
    }
  };
  const sendLink = (event: FormEvent) => {
    event.preventDefault();
    void attempt(async () => {
      await accounts.sendEmailLink(email.trim());
      return "Check your email and open the link in this browser.";
    });
  };
  const plain =
    "rounded-full border border-parchment/35 px-6 py-3 hover:bg-parchment/10 disabled:opacity-60";

  return (
    <section
      role="dialog"
      aria-modal="true"
      aria-label="Account"
      className="absolute inset-0 z-40 grid place-items-center overflow-y-auto bg-night/90 p-4"
    >
      <div className="flex w-full max-w-md flex-col gap-4">
        <h2 className="font-story text-3xl">{account ? "Your account" : "Keep your adventure"}</h2>
        {account ? (
          <>
            <p className="text-parchment/90">
              Signed in as {account.email || "a guest"}. {STATUS[status]}
            </p>
            <button type="button" onClick={() => download(adventurer)} className={plain}>
              Download my data
            </button>
            {isSureToDelete ? (
              <div className="flex flex-col gap-3 rounded-2xl bg-parchment/10 p-4">
                <p>
                  Delete your saved adventure from our server? This can't be undone. The copy on
                  this device stays.
                </p>
                <div className="flex gap-3">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() =>
                      void attempt(async () =>
                        (await onDeleteCloudSave())
                          ? "Your online save is deleted, and you are signed out."
                          : "It couldn't be deleted. Try again.",
                      )
                    }
                    className="rounded-full bg-[#c9492f] px-6 py-3 font-semibold hover:bg-[#e05b3f]"
                  >
                    Delete it
                  </button>
                  <button type="button" onClick={() => setIsSureToDelete(false)} className={plain}>
                    Keep it
                  </button>
                </div>
              </div>
            ) : (
              <button type="button" onClick={() => setIsSureToDelete(true)} className={plain}>
                Delete my online save
              </button>
            )}
            <button
              type="button"
              disabled={isBusy}
              onClick={() =>
                void attempt(async () => {
                  await onSignOut();
                  return "You are signed out.";
                })
              }
              className={plain}
            >
              Sign out
            </button>
          </>
        ) : (
          <>
            <p className="text-parchment/90">
              Sign in to play on any device and pick up where you left off. Everything you've done
              so far comes with you.
            </p>
            {accounts.ways
              .filter((way) => way !== "email")
              .map((company) => (
                <button
                  key={company}
                  type="button"
                  disabled={isBusy}
                  onClick={() =>
                    void attempt(async () => {
                      await accounts.signInWith(company);
                      return "";
                    })
                  }
                  className="rounded-full bg-parchment px-6 py-3.5 font-semibold text-night hover:bg-ember disabled:opacity-60"
                >
                  Continue with {COMPANIES[company]}
                </button>
              ))}
            {accounts.ways.includes("email") && (
              <form
                onSubmit={sendLink}
                className="flex items-center rounded-full border border-parchment/35 pl-5"
              >
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  aria-label="Your email"
                  placeholder="Your email"
                  autoComplete="email"
                  className="h-12 min-w-0 flex-1 bg-transparent outline-none placeholder:text-parchment/60"
                />
                <button
                  type="submit"
                  disabled={isBusy}
                  className="h-12 rounded-full px-5 font-semibold text-ember disabled:opacity-60"
                >
                  Email me a link
                </button>
              </form>
            )}
            <p className="text-sm text-parchment/75">
              We keep your email address and your adventure. Nothing you say to characters is
              stored.
            </p>
          </>
        )}
        {note && (
          <p role="status" className="text-ember">
            {note}
          </p>
        )}
        <button
          type="button"
          onClick={onClose}
          className="self-start py-2 text-parchment/85 hover:text-parchment"
        >
          Back to the game
        </button>
      </div>
    </section>
  );
}
