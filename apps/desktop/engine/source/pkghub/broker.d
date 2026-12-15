/// The read-only client for the release broker's JSON API, and the snapshot the app shows.
module pkghub.broker;

import std.datetime : Clock, UTC;
import std.file : exists, mkdirRecurse, readText, rename, write;
import std.json;
import std.path : buildPath, dirName;

import pkghub.fetch;
import pkghub.jsonutil;

/// Everything read from the broker in one refresh. `stale` is true when the last refresh failed and this is an older copy.
struct Snapshot
{
	JSONValue health = JSONValue.emptyObject;
	JSONValue[] publishers;
	JSONValue[] subscribers;
	JSONValue[] subscriptions;
	JSONValue[] deliveries;
	JSONValue graph = JSONValue.emptyObject;
	string fetchedAt;
	string error;
	bool stale;

	bool loaded() const
	{
		return fetchedAt.length > 0;
	}

	JSONValue[] edges()
	{
		return graph.arr("edges");
	}
}

string nowIso()
{
	return Clock.currTime(UTC()).toISOExtString();
}

private JSONValue getJson(Fetcher f, string url, ref string error)
{
	auto r = f.get(url);
	if (!r.ok)
	{
		if (!error.length)
			error = r.status == 0 ? r.error : "HTTP " ~ itoa(r.status) ~ " from " ~ url;
		return JSONValue.emptyObject;
	}
	try
		return parseJSON(r.body_);
	catch (Exception e)
	{
		if (!error.length)
			error = "not JSON from " ~ url;
		return JSONValue.emptyObject;
	}
}

private string itoa(int n)
{
	import std.conv : to;

	return n.to!string;
}

/// Read the broker. Only GET requests; the endpoints are the ones in the broker's Read API page.
/// `fetchedAt` stays empty when nothing could be read at all.
Snapshot fetchSnapshot(Fetcher f, string base)
{
	Snapshot s;
	string error;
	s.health = getJson(f, base ~ "/api/health", error);
	auto pubs = getJson(f, base ~ "/api/publishers", error);
	auto subs = getJson(f, base ~ "/api/subscribers", error);
	auto sbn = getJson(f, base ~ "/api/subscriptions", error);
	auto dels = getJson(f, base ~ "/api/deliveries?limit=200", error);
	s.graph = getJson(f, base ~ "/api/graph", error);
	s.publishers = pubs.arr("publishers");
	s.subscribers = subs.arr("subscribers");
	s.subscriptions = sbn.arr("subscriptions");
	s.deliveries = dels.arr("deliveries");
	s.error = error;
	// A broker that answered health counts as read; a broker that answered nothing does not.
	if (s.health.type == JSONType.object && "ok" in s.health.object)
		s.fetchedAt = nowIso();
	return s;
}

JSONValue toJson(Snapshot s)
{
	JSONValue j = JSONValue.emptyObject;
	j["schema"] = "packagehub/broker-cache@1";
	j["fetchedAt"] = s.fetchedAt;
	j["health"] = s.health;
	j["publishers"] = arrayOf(s.publishers);
	j["subscribers"] = arrayOf(s.subscribers);
	j["subscriptions"] = arrayOf(s.subscriptions);
	j["deliveries"] = arrayOf(s.deliveries);
	j["graph"] = s.graph;
	return j;
}

Snapshot fromJson(JSONValue j)
{
	Snapshot s;
	s.fetchedAt = j.text("fetchedAt");
	s.health = j.obj("health");
	s.publishers = j.arr("publishers");
	s.subscribers = j.arr("subscribers");
	s.subscriptions = j.arr("subscriptions");
	s.deliveries = j.arr("deliveries");
	s.graph = j.obj("graph");
	return s;
}

/// Write the snapshot to `<dir>/cache/broker.json` so the app opens offline.
void saveCache(string dir, Snapshot s)
{
	auto path = buildPath(dir, "cache", "broker.json");
	mkdirRecurse(dirName(path));
	auto tmp = path ~ ".tmp";
	write(tmp, toJson(s).toPrettyString ~ "\n");
	rename(tmp, path);
}

/// The last saved snapshot, marked stale, or an empty one.
Snapshot loadCache(string dir)
{
	auto path = buildPath(dir, "cache", "broker.json");
	if (!exists(path))
		return Snapshot();
	try
	{
		auto s = fromJson(parseJSON(readText(path)));
		s.stale = true;
		return s;
	}
	catch (Exception)
		return Snapshot();
}

unittest
{
	import std.file : rmdirRecurse, tempDir;
	import std.uuid : randomUUID;

	auto f = new MockFetcher();
	f.answers["http://b/api/health"] = FetchResult(200, `{"ok":true,"name":"x","version":"0.2.0"}`, "");
	f.answers["http://b/api/publishers"] = FetchResult(200, `{"publishers":[{"key":"o/r","lastTag":"v1"}]}`, "");
	f.answers["http://b/api/graph"] = FetchResult(200, `{"nodes":[],"edges":[{"from":"o/r","to":"a/b"}]}`, "");
	auto s = fetchSnapshot(f, "http://b");
	assert(s.loaded);
	assert(s.publishers.length == 1 && s.edges.length == 1);
	assert(s.error.length > 0); // the other endpoints were 404
	assert(f.requested.length == 6);

	auto dead = new MockFetcher();
	dead.answers["http://b/api/health"] = FetchResult(0, "", "Could not resolve host");
	auto n = fetchSnapshot(dead, "http://b");
	assert(!n.loaded && n.error == "Could not resolve host");

	auto d = buildPath(tempDir, "pkghub-broker-test-" ~ randomUUID().toString);
	scope (exit)
		if (exists(d))
			rmdirRecurse(d);
	saveCache(d, s);
	auto c = loadCache(d);
	assert(c.stale && c.publishers.length == 1 && c.fetchedAt == s.fetchedAt);
	assert(!loadCache(buildPath(d, "none")).loaded);
}
