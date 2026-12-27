import type { Adventurer } from "../adventure/adventurer";
import { parseAdventurer } from "../adventure/saves";

export interface CloudSave {
  revision: number;
  adventurer: Adventurer;
}

export type StoreResult =
  | { type: "stored"; revision: number }
  | { type: "stale" }
  | { type: "refused" }
  | { type: "offline" };

export interface CloudSaves {
  /** Returns the save, null when there is none, or undefined when it can't be reached. */
  load(): Promise<CloudSave | null | undefined>;
  store(save: CloudSave, isLeaving?: boolean): Promise<StoreResult>;
  delete(): Promise<boolean>;
}

const ADDRESS = "/api/me/save";

export class ServerSaves implements CloudSaves {
  constructor(private readonly token: () => Promise<string | undefined>) {}

  async load(): Promise<CloudSave | null | undefined> {
    const response = await this.send("GET");
    if (!response?.ok) return undefined;
    const body = (await response.json()) as { revision: number; adventurer: unknown } | null;
    if (body === null) return null;
    const adventurer = parseAdventurer(JSON.stringify(body.adventurer));
    return adventurer && { revision: body.revision, adventurer };
  }

  async store(save: CloudSave, isLeaving = false): Promise<StoreResult> {
    const response = await this.send("PUT", save, isLeaving);
    if (response?.ok)
      return {
        type: "stored",
        revision: ((await response.json()) as { revision: number }).revision,
      };
    if (response?.status === 409) return { type: "stale" };
    if (response?.status === 422) return { type: "refused" };
    return { type: "offline" };
  }

  async delete(): Promise<boolean> {
    return (await this.send("DELETE"))?.ok ?? false;
  }

  private async send(
    method: string,
    body?: CloudSave,
    keepalive = false,
  ): Promise<Response | undefined> {
    try {
      const token = await this.token();
      if (!token) return undefined;
      const headers = {
        authorization: `Bearer ${token}`,
        ...(body && { "content-type": "application/json" }),
      };
      return await fetch(ADDRESS, {
        method,
        headers,
        keepalive,
        ...(body && { body: JSON.stringify(body) }),
      });
    } catch {
      return undefined;
    }
  }
}
