import { expect, it } from "vitest";
import { DB, execSync, selectSync, syncDispatch } from "@will-be-done/hyperdb";
import { BptreeInmemDriver } from "@will-be-done/hyperdb/drivers/inmemory";
import {
  agentProfiles,
  memberName,
  memberProfiles,
  recordAgentProfile,
  recordMemberProfile,
} from "./memberProfiles";
import { agentProfilesTable, memberProfilesTable } from "./tables";

it("keeps one row per member with their current email, name, and color", () => {
  const db = new DB(new BptreeInmemDriver());
  execSync(db.loadTables([memberProfilesTable]));
  const record = (
    userId: string,
    email: string,
    name: string,
    color?: string,
  ) =>
    syncDispatch(
      db,
      recordMemberProfile({
        userId,
        email,
        name,
        ...(color === undefined ? {} : { color }),
      }),
    );

  record("ada", "ada@example.com", "ada", "teal");
  record("bob", "bob@example.com", "bob", "red");
  record("ada", "ada@new.example.com", "Ada", "teal");
  record("bob", "bob@example.com", "bob");

  expect(selectSync(db, { selector: memberProfiles, args: {} })).toEqual([
    {
      type: "memberProfile",
      id: "ada",
      email: "ada@new.example.com",
      name: "Ada",
      color: "teal",
    },
    { type: "memberProfile", id: "bob", email: "bob@example.com", name: "bob" },
  ]);
});

it("names a member by their email's local part until they pick a name", () => {
  expect(memberName({ email: "ada@example.com" })).toBe("ada");
  expect(memberName({ email: "ada@example.com", name: "Ada L" })).toBe("Ada L");
});

it("keeps one row per agent with its current name", () => {
  const db = new DB(new BptreeInmemDriver());
  execSync(db.loadTables([agentProfilesTable]));
  const record = (agentId: string, name: string) =>
    syncDispatch(db, recordAgentProfile({ agentId, userId: "ada", name }));

  record("claude", "Claude");
  record("cursor", "Cursor");
  record("claude", "Claude Desktop");

  expect(selectSync(db, { selector: agentProfiles, args: {} })).toEqual([
    {
      type: "agentProfile",
      id: "claude",
      userId: "ada",
      name: "Claude Desktop",
    },
    { type: "agentProfile", id: "cursor", userId: "ada", name: "Cursor" },
  ]);
});
