import { type Accounts, COMPANIES, type SignInWay } from "./ports";
import { SupabaseAccounts } from "./supabase";

const { VITE_SUPABASE_URL: url, VITE_SUPABASE_KEY: key, VITE_SIGN_IN_WAYS } = import.meta.env;

const isWay = (way: string): way is SignInWay => way === "email" || way in COMPANIES;
const ways = (VITE_SIGN_IN_WAYS ?? "")
  .split(",")
  .map((way) => way.trim())
  .filter(isWay);

/** Undefined until a project and a way to sign in are configured, and then the game offers no sign-in. */
export const accounts: Accounts | undefined =
  url && key && ways.length > 0 ? new SupabaseAccounts(url, key, ways) : undefined;
