import { AuthClient, type AuthError, type Session } from "@supabase/auth-js";
import { type Account, AccountError, type Accounts, type Company, type SignInWay } from "./ports";

const RETURN_TO = "#adventure";
const TOO_MANY = 429;
const PROVIDERS = {
  google: { provider: "google" },
  microsoft: { provider: "azure", scopes: "email" },
} as const;

function explain(error: AuthError): AccountError {
  if (error.status === TOO_MANY)
    return new AccountError("Too many tries. Wait a few minutes, then try again.");
  if (error.code === "validation_failed")
    return new AccountError("That way of signing in isn't switched on yet.");
  return new AccountError("Sign-in didn't work. Check your connection and try again.");
}

export class SupabaseAccounts implements Accounts {
  private readonly client: InstanceType<typeof AuthClient>;
  private readonly listeners = new Set<() => void>();
  private account: Account | undefined;

  constructor(
    projectUrl: string,
    publishableKey: string,
    readonly ways: readonly SignInWay[],
  ) {
    this.client = new AuthClient({
      url: `${projectUrl}/auth/v1`,
      headers: { apikey: publishableKey },
      storageKey: "persuadle.account",
      flowType: "pkce",
      detectSessionInUrl: true,
      persistSession: true,
      autoRefreshToken: true,
    });
    this.client.onAuthStateChange((_event, session) => this.use(session));
  }

  readonly current = (): Account | undefined => this.account;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  async tokenFor(accountId: string): Promise<string | undefined> {
    const { data } = await this.client.getSession();
    return data.session?.user.id === accountId ? data.session.access_token : undefined;
  }

  async signInWith(company: Company): Promise<void> {
    const { provider, ...options } = PROVIDERS[company];
    const { error } = await this.client.signInWithOAuth({
      provider,
      options: { ...options, redirectTo: this.returnAddress },
    });
    if (error) throw explain(error);
  }

  async sendEmailLink(email: string): Promise<void> {
    const { error } = await this.client.signInWithOtp({
      email,
      options: { emailRedirectTo: this.returnAddress },
    });
    if (error) throw explain(error);
  }

  async signOut(): Promise<void> {
    const { error } = await this.client.signOut({ scope: "local" });
    if (error) throw explain(error);
  }

  private get returnAddress(): string {
    return `${location.origin}/${RETURN_TO}`;
  }

  private use(session: Session | null): void {
    const next = session ? { id: session.user.id, email: session.user.email ?? "" } : undefined;
    if (next?.id === this.account?.id) return;
    this.account = next;
    for (const listener of this.listeners) listener();
  }
}
