export interface Account {
  id: string;
  email: string;
}

export const COMPANIES = { google: "Google", microsoft: "Microsoft" } as const;
export type Company = keyof typeof COMPANIES;
export type SignInWay = Company | "email";

export class AccountError extends Error {
  override readonly name = "AccountError";
}

export interface Accounts {
  /** The ways that are set up, in the order to show them. */
  readonly ways: readonly SignInWay[];
  current(): Account | undefined;
  subscribe(listener: () => void): () => void;
  /** This player's login for the server, or undefined once someone else, or nobody, is signed in. */
  tokenFor(accountId: string): Promise<string | undefined>;
  /** Leaves the page for the company's own sign-in, then comes back to the game. */
  signInWith(company: Company): Promise<void>;
  /** Sends a link by email. Opening it in this browser finishes the sign-in. */
  sendEmailLink(email: string): Promise<void>;
  signOut(): Promise<void>;
}
