import { describe, expect, it } from "vitest";
import { canonicalProfile } from "./archiveManus";

describe("canonicalProfile", () => {
  it.each([
    ["bare username", "username", { handle: "username", url: "https://twitter.com/username" }],
    ["username with @", "@username", { handle: "username", url: "https://twitter.com/username" }],
    ["Twitter profile URL", "https://twitter.com/username", { handle: "username", url: "https://twitter.com/username" }],
    ["X profile URL", "https://x.com/username/", { handle: "username", url: "https://twitter.com/username" }],
  ])("normalizes %s to the standard Twitter URL", (_label, input, expected) => {
    expect(canonicalProfile(input)).toEqual(expected);
  });

  it.each([
    "username with spaces",
    "https://example.com/username",
    "https://twitter.com/username/status/123",
    "home",
    "abcdefghijklmnop",
    "",
  ])("rejects invalid profile input %s", (input) => {
    expect(canonicalProfile(input)).toBeNull();
  });
});
