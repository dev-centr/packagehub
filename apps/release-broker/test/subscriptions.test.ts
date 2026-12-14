import { describe, expect, it } from "vitest";
import { normalizePublisher } from "../src/publishers";
import { chooseEventType, parseSubscriptions, topicSubscriptions } from "../src/subscriptions";
import { lineMatches, versionFromTag } from "../src/util";

const SPEC_EXAMPLE = `subscriptions version=1 {
    subscribe producer="antora-supplemental/facto-stack" {
        events "extension-updated"
        line "0.5"
        pin rolling=#true
        refresh "pnpm update @antora-supplemental/facto-stack --lockfile-only"
        frozen-lockfile #false
        poll schedule="17 */6 * * *" source="supported-lines.json"
        dispatch internal=#true
    }
    subscribe producer="antora-supplemental/valentus-theme" {
        events "extension-updated"
        line "4"
        pin rolling=#true
        poll schedule="17 */6 * * *" source="supported-lines.json"
    }
}
`;

describe("parseSubscriptions", () => {
  it("reads the automated-updating spec example (original producer= key)", () => {
    const r = parseSubscriptions(SPEC_EXAMPLE);
    expect(r.version).toBe(1);
    expect(r.warnings).toEqual([]);
    const [facto, valentus] = r.subscriptions;
    expect(facto).toMatchObject({
      publisher: "antora-supplemental/facto-stack",
      events: ["extension-updated"],
      line: "0.5",
      rolling: true,
      frozenLockfile: false,
      pollSchedule: "17 */6 * * *",
      pollSource: "supported-lines.json",
      dispatch: true,
      origin: "kdl",
    });
    // No dispatch node: polling only, so the broker never dispatches to it.
    expect(valentus.dispatch).toBe(false);
  });

  it("reads the release-signals skill form (poll as an argument)", () => {
    const r = parseSubscriptions('subscriptions version=1 {\n subscribe publisher="a/b" {\n  poll "17 */6 * * *"\n }\n}');
    expect(r.subscriptions[0].pollSchedule).toBe("17 */6 * * *");
  });

  it("supports registry publishers and broker extensions", () => {
    const r = parseSubscriptions(`subscriptions version=1 {
      subscribe publisher="npm:@Scope/Pkg" { dispatch broker=#true event="npm-updated" }
      subscribe publisher="dub:tgc" { dispatch; prerelease }
      subscribe publisher="github:Dev-Centr/Vibrato" { dispatch internal=#false }
    }`);
    expect(r.warnings).toEqual([]);
    expect(r.subscriptions.map((s) => [s.publisher, s.source, s.dispatch, s.eventType, s.prerelease])).toEqual([
      ["npm:@scope/pkg", "npm", true, "npm-updated", false],
      ["dub:tgc", "dub", true, null, true],
      ["dev-centr/vibrato", "github", false, null, false],
    ]);
  });

  it("turns schema problems into warnings", () => {
    const r = parseSubscriptions(`subscriptions version=2 {
      subscribe publisher="not a repo"
      subscribe publisher="winget:Foo.Bar"
      subscribe { events "x" }
      subscribe publisher="a/b" { colour "blue" }
      subscribe publisher="A/B"
      other
    }
    stray`);
    expect(r.subscriptions.map((s) => s.publisher)).toEqual(["a/b"]);
    expect(r.warnings.join("\n")).toMatch(/version=2/);
    expect(r.warnings.join("\n")).toMatch(/not owner\/repo/);
    expect(r.warnings.join("\n")).toMatch(/winget.*not supported yet/);
    expect(r.warnings.join("\n")).toMatch(/needs publisher/);
    expect(r.warnings.join("\n")).toMatch(/unknown field "colour"/);
    expect(r.warnings.join("\n")).toMatch(/duplicate/);
    expect(r.warnings.join("\n")).toMatch(/unknown node "other"/);
    expect(r.warnings.join("\n")).toMatch(/unknown top-level node "stray"/);
  });

  it("derives topic subscriptions without duplicating declared ones", () => {
    const declared = parseSubscriptions('subscribe publisher="dev-centr/facto-lib" { dispatch }').subscriptions;
    const topics = topicSubscriptions(["subscribes-facto-lib", "subscribes-valentus-theme", "facto-stack"], declared);
    expect(topics.map((t) => t.publisher)).toEqual(["*/valentus-theme"]);
    expect(topics[0].dispatch).toBe(true);
  });
});

describe("key names", () => {
  it("prefers publisher= and still accepts producer=", () => {
    const r = parseSubscriptions('subscribe publisher="a/b" { dispatch; }\nsubscribe producer="c/d" { dispatch; }\nsubscribe "e/f"');
    expect(r.subscriptions.map((s) => s.publisher)).toEqual(["a/b", "c/d", "e/f"]);
    expect(r.warnings).toEqual([]);
  });
});

describe("helpers", () => {
  it("chooses the dispatch event type", () => {
    expect(chooseEventType({ eventType: null, events: [] }, "upstream-release")).toBe("upstream-release");
    expect(chooseEventType({ eventType: null, events: ["extension-updated"] }, "upstream-release")).toBe("extension-updated");
    expect(chooseEventType({ eventType: null, events: ["a", "upstream-release"] }, "upstream-release")).toBe("upstream-release");
    expect(chooseEventType({ eventType: "custom", events: ["a"] }, "upstream-release")).toBe("custom");
  });

  it("extracts versions and matches rolling lines", () => {
    expect(versionFromTag("v0.5.13")).toBe("0.5.13");
    expect(versionFromTag("@scope/pkg@2.0.0-rc.1")).toBe("2.0.0-rc.1");
    expect(versionFromTag("release-3.1")).toBe("3.1");
    expect(versionFromTag("nightly")).toBeNull();
    expect(lineMatches("0.5", "0.5.13")).toBe(true);
    expect(lineMatches("0.5", "0.50.1")).toBe(false);
    expect(lineMatches("4", "4.3.9")).toBe(true);
    expect(lineMatches("v4", "5.0.0")).toBe(false);
    expect(lineMatches(null, null)).toBe(true);
  });

  it("normalizes publishers", () => {
    expect(normalizePublisher("Dev-Centr/Vibrato")).toEqual({ key: "dev-centr/vibrato", source: "github", name: "Dev-Centr/Vibrato" });
    expect(normalizePublisher("dub:tgc:sub")).toMatchObject({ key: "dub:tgc:sub" });
    expect(normalizePublisher("npm:bad name")).toHaveProperty("error");
  });
});
