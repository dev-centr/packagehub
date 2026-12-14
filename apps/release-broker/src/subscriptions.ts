import { KdlNode, KdlValue, parseKdl } from "./kdl";
import { normalizePublisher, PublisherSource } from "./publishers";

/**
 * One subscription from .github/subscriptions.kdl (schema: Vibrato automated-updating spec, version 1)
 * or from a subscribes-<publisher-repo> topic.
 */
export interface SubscriptionSpec {
  /** Publisher key: "owner/repo" (lowercase), "*\/repo" for topic subscriptions, "npm:name", "dub:name". */
  publisher: string;
  publisherName: string;
  source: PublisherSource;
  origin: "kdl" | "topic";
  events: string[];
  line: string | null;
  rolling: boolean | null;
  /** Broker extension: also deliver prereleases. Default false. */
  prerelease: boolean;
  /** True when the subscriber accepts repository_dispatch (a dispatch node that is not turned off, or a topic). */
  dispatch: boolean;
  /** Broker extension: dispatch event="..." overrides the event_type sent to this subscriber. */
  eventType: string | null;
  pollSchedule: string | null;
  pollSource: string | null;
  refresh: string | null;
  frozenLockfile: boolean | null;
}

export interface ParsedSubscriptions {
  version: number | null;
  subscriptions: SubscriptionSpec[];
  warnings: string[];
}

const KNOWN_CHILDREN = new Set(["events", "line", "pin", "refresh", "frozen-lockfile", "poll", "dispatch", "prerelease"]);

const str = (v: KdlValue | undefined): string | null => (typeof v === "string" ? v : typeof v === "number" ? String(v) : null);
const bool = (v: KdlValue | undefined): boolean | null => (typeof v === "boolean" ? v : null);

/** Parse subscriptions.kdl. Throws KdlParseError on syntax errors; schema problems become warnings. */
export function parseSubscriptions(text: string): ParsedSubscriptions {
  const doc = parseKdl(text);
  const warnings: string[] = [];
  let version: number | null = null;
  const subscribeNodes: KdlNode[] = [];
  for (const n of doc) {
    if (n.name === "subscriptions") {
      const v = n.props.version;
      if (typeof v === "number") version = v;
      if (version !== null && version !== 1) warnings.push(`line ${n.line}: subscriptions version=${version} is newer than this broker understands (1); parsing as version 1`);
      for (const c of n.children) {
        if (c.name === "subscribe") subscribeNodes.push(c);
        else warnings.push(`line ${c.line}: unknown node "${c.name}" inside subscriptions (ignored)`);
      }
    } else if (n.name === "subscribe") {
      subscribeNodes.push(n);
    } else {
      warnings.push(`line ${n.line}: unknown top-level node "${n.name}" (ignored)`);
    }
  }
  const seen = new Set<string>();
  const subscriptions: SubscriptionSpec[] = [];
  for (const n of subscribeNodes) {
    // "publisher" is the preferred key; "producer" is the original key in the Vibrato spec and still accepted.
    const rawPublisher = str(n.props.publisher) ?? str(n.props.producer) ?? str(n.args[0]);
    if (!rawPublisher) {
      warnings.push(`line ${n.line}: subscribe needs publisher="owner/repo"`);
      continue;
    }
    const ref = normalizePublisher(rawPublisher);
    if ("error" in ref) {
      warnings.push(`line ${n.line}: ${ref.error}`);
      continue;
    }
    if (seen.has(ref.key)) {
      warnings.push(`line ${n.line}: duplicate subscription to ${ref.name} (first one wins)`);
      continue;
    }
    seen.add(ref.key);
    const sub: SubscriptionSpec = {
      publisher: ref.key,
      publisherName: ref.name,
      source: ref.source,
      origin: "kdl",
      events: [],
      line: null,
      rolling: null,
      prerelease: false,
      dispatch: false,
      eventType: null,
      pollSchedule: null,
      pollSource: null,
      refresh: null,
      frozenLockfile: null,
    };
    for (const c of n.children) {
      switch (c.name) {
        case "events":
          sub.events.push(...c.args.map(str).filter((s): s is string => !!s));
          break;
        case "line":
          sub.line = str(c.args[0]);
          break;
        case "pin":
          sub.rolling = bool(c.props.rolling) ?? bool(c.args[0]);
          break;
        case "refresh":
          sub.refresh = str(c.args[0]);
          break;
        case "frozen-lockfile":
          sub.frozenLockfile = bool(c.args[0]);
          break;
        case "prerelease":
          sub.prerelease = bool(c.args[0]) ?? true;
          break;
        case "poll":
          // Spec form: poll schedule="..." source="..."; skill form: poll "17 */6 * * *".
          sub.pollSchedule = str(c.props.schedule) ?? str(c.args[0]);
          sub.pollSource = str(c.props.source);
          break;
        case "dispatch": {
          const flags = [c.args[0], c.props.internal, c.props.broker].filter((v) => typeof v === "boolean") as boolean[];
          sub.dispatch = flags.length === 0 || flags.some(Boolean);
          sub.eventType = str(c.props.event);
          break;
        }
        default:
          if (!KNOWN_CHILDREN.has(c.name)) warnings.push(`line ${c.line}: unknown field "${c.name}" in subscribe (ignored)`);
      }
    }
    if (sub.dispatch === false && sub.eventType) sub.eventType = null;
    subscriptions.push(sub);
  }
  return { version, subscriptions, warnings };
}

/** subscribes-<publisher-repo> topics. The owner is resolved at fan-out time (same owner, or both in ALLOWED_OWNERS). */
export function topicSubscriptions(topics: string[], alreadyDeclared: SubscriptionSpec[]): SubscriptionSpec[] {
  const declaredRepos = new Set(alreadyDeclared.filter((s) => s.source === "github").map((s) => s.publisher.split("/")[1]));
  const out: SubscriptionSpec[] = [];
  for (const t of topics) {
    const m = /^subscribes-([a-z0-9._-]+)$/.exec(t.toLowerCase());
    if (!m || declaredRepos.has(m[1])) continue;
    declaredRepos.add(m[1]);
    out.push({
      publisher: `*/${m[1]}`,
      publisherName: `*/${m[1]}`,
      source: "github",
      origin: "topic",
      events: [],
      line: null,
      rolling: null,
      prerelease: false,
      dispatch: true,
      eventType: null,
      pollSchedule: null,
      pollSource: null,
      refresh: null,
      frozenLockfile: null,
    });
  }
  return out;
}

/** The event_type sent to a subscriber: dispatch event=, else the default when it listens for it (or lists nothing), else its first listed event. */
export function chooseEventType(sub: { eventType: string | null; events: string[] }, defaultType: string): string {
  if (sub.eventType) return sub.eventType;
  if (sub.events.length === 0 || sub.events.includes(defaultType)) return defaultType;
  return sub.events[0];
}
