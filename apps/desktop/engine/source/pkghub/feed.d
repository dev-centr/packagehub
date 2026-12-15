/// Pure functions that turn a broker snapshot into what the screens show: the release feed, "mine", and notifications.
module pkghub.feed;

import std.algorithm : canFind, sort, startsWith;
import std.array : array;
import std.json;
import std.string : indexOf, toLower;

import pkghub.broker : Snapshot;
import pkghub.jsonutil;

/// The lower-case owner part of an `owner/repo` key, or "".
string ownerOf(string key)
{
	auto i = key.indexOf('/');
	return i <= 0 ? "" : key[0 .. i].toLower;
}

/// True when the key's owner is one of `owners` (already lower-case).
bool ownedBy(string key, const string[] owners)
{
	auto o = ownerOf(key);
	return o.length > 0 && owners.canFind(o);
}

private JSONValue publisherFor(Snapshot s, string key)
{
	foreach (p; s.publishers)
		if (p.text("key") == key)
			return p;
	return JSONValue.emptyObject;
}

/// One entry per release the broker has seen, newest first: each publisher's latest release plus the releases
/// behind recorded deliveries. The broker keeps no other release history, so this is as deep as its data goes.
JSONValue[] releaseFeed(Snapshot s, size_t limit = 100)
{
	JSONValue[] items;
	bool[string] seen;

	void add(string publisher, string tag, string version_, string at)
	{
		auto id = "release:" ~ publisher ~ ":" ~ tag;
		if (id in seen || !tag.length)
			return;
		seen[id] = true;
		auto p = publisherFor(s, publisher);
		JSONValue o = JSONValue.emptyObject;
		o["id"] = id;
		o["publisher"] = publisher;
		o["name"] = p.text("name", publisher);
		o["source"] = p.text("source");
		o["signal"] = p.text("signal");
		o["tag"] = tag;
		o["version"] = version_;
		o["at"] = at;
		items ~= o;
	}

	foreach (p; s.publishers)
		add(p.text("key"), p.text("lastTag"), p.text("lastVersion"), p.text("lastReleaseAt"));
	foreach (d; s.deliveries)
		add(d.text("publisher"), d.text("tag"), d.text("version"), d.text("created_at"));
	items.sort!((a, b) => a.text("at") > b.text("at"));
	if (items.length > limit)
		items = items[0 .. limit];
	return items;
}

/// What the owners the user cares about publish and subscribe to.
/// "Subscribes to" is the graph edges whose subscriber is theirs, with topic subscriptions already resolved by the broker.
JSONValue mine(Snapshot s, const string[] owners)
{
	JSONValue[] subscribesTo, subscribedBy, publishes, deliveries;
	foreach (e; s.edges)
	{
		if (ownedBy(e.text("to"), owners))
			subscribesTo ~= e;
		if (ownedBy(e.text("from"), owners))
			subscribedBy ~= e;
	}
	foreach (p; s.publishers)
		if (p.text("source") == "github" && ownedBy(p.text("key"), owners))
			publishes ~= p;
	foreach (d; s.deliveries)
		if (ownedBy(d.text("subscriber"), owners))
			deliveries ~= d;
	JSONValue j = JSONValue.emptyObject;
	j["owners"] = strArray(owners.dup);
	j["subscribesTo"] = arrayOf(subscribesTo);
	j["subscribedBy"] = arrayOf(subscribedBy);
	j["publishes"] = arrayOf(publishes);
	j["deliveries"] = arrayOf(deliveries);
	return j;
}

/// A notification the app keeps until it is read.
JSONValue notification(string id, string kind, string title, string detail, string at)
{
	JSONValue o = JSONValue.emptyObject;
	o["id"] = id;
	o["kind"] = kind;
	o["title"] = title;
	o["detail"] = detail;
	o["at"] = at;
	o["read"] = false;
	return o;
}

/// New notifications since the last look, and the updated `seen` map (publisher key to last tag).
/// The first time a publisher is seen it only sets the baseline, so opening the app never floods the inbox.
/// A release notifies when the publisher is followed or one of the user's repositories subscribes to it.
/// A failed delivery to one of the user's repositories always notifies.
JSONValue[] newNotifications(ref JSONValue seen, Snapshot s, const string[] follows, const string[] owners)
{
	JSONValue[] out_;
	if (seen.type != JSONType.object)
		seen = JSONValue.emptyObject;
	bool[string] depended;
	foreach (e; s.edges)
		if (ownedBy(e.text("to"), owners))
			depended[e.text("from")] = true;
	foreach (p; s.publishers)
	{
		auto key = p.text("key");
		auto tag = p.text("lastTag");
		if (!key.length || !tag.length)
			continue;
		auto prev = key in seen.object;
		if (prev is null)
		{
			seen[key] = tag;
			continue;
		}
		if (prev.str == tag)
			continue;
		seen[key] = tag;
		if (follows.canFind(key) || key in depended)
			out_ ~= notification("release:" ~ key ~ ":" ~ tag, "release", p.text("name", key) ~ " " ~ tag,
					"New release of " ~ key ~ (key in depended ? ", which one of your repositories subscribes to." : "."),
					p.text("lastReleaseAt"));
	}
	foreach (d; s.deliveries)
	{
		if (d.text("status") != "failed" || !ownedBy(d.text("subscriber"), owners))
			continue;
		auto id = "delivery:" ~ (("id" in d.object) ? d.object["id"].toString : d.text("subscriber") ~ d.text("tag"));
		out_ ~= notification(id, "delivery-failed", "Delivery failed: " ~ d.text("publisher") ~ " " ~ d.text("tag"),
				"The broker could not tell " ~ d.text("subscriber") ~ ". " ~ d.text("last_error"), d.text("updated_at"));
	}
	return out_;
}

unittest
{
	Snapshot s;
	s.publishers = [
		parseJSON(`{"key":"dev-centr/facto-lib","source":"github","name":"facto-lib","signal":"webhook","lastTag":"v1.4.0","lastVersion":"1.4.0","lastReleaseAt":"2026-12-14T05:00:00Z"}`),
		parseJSON(`{"key":"other/thing","source":"github","name":"thing","signal":"poll","lastTag":"v2.0.0","lastVersion":"2.0.0","lastReleaseAt":"2026-12-13T05:00:00Z"}`),
	];
	s.deliveries = [
		parseJSON(`{"id":7,"publisher":"dev-centr/facto-lib","tag":"v1.3.0","version":"1.3.0","subscriber":"dev-centr/docs","status":"failed","last_error":"HTTP 404","created_at":"2026-12-10T05:00:00Z","updated_at":"2026-12-10T06:00:00Z"}`),
	];
	s.graph = parseJSON(`{"nodes":[],"edges":[{"from":"dev-centr/facto-lib","to":"dev-centr/docs","state":"ok"},{"from":"other/thing","to":"x/y","state":"ok"}]}`);

	assert(ownerOf("Dev-Centr/docs") == "dev-centr" && ownerOf("noslash") == "");
	assert(ownedBy("dev-centr/docs", ["dev-centr"]) && !ownedBy("x/y", ["dev-centr"]));

	auto feed = releaseFeed(s);
	assert(feed.length == 3);
	assert(feed[0].text("tag") == "v1.4.0" && feed[2].text("tag") == "v1.3.0");

	auto m = mine(s, ["dev-centr"]);
	assert(m.arr("subscribesTo").length == 1 && m.arr("subscribedBy").length == 1);
	assert(m.arr("publishes").length == 1 && m.arr("deliveries").length == 1);

	// first look sets the baseline and notifies only about the failed delivery
	JSONValue seen = JSONValue.emptyObject;
	auto first = newNotifications(seen, s, [], ["dev-centr"]);
	assert(first.length == 1 && first[0].text("kind") == "delivery-failed");
	assert(seen.text("dev-centr/facto-lib") == "v1.4.0");

	// a new release of a dependency and of a followed publisher notify; an unrelated one does not
	s.publishers[0]["lastTag"] = "v1.5.0";
	s.publishers[1]["lastTag"] = "v2.1.0";
	auto next = newNotifications(seen, s, [], ["dev-centr"]);
	assert(next.length == 2 && next[0].text("kind") == "release" && next[0].text("id") == "release:dev-centr/facto-lib:v1.5.0");
	s.publishers[1]["lastTag"] = "v2.2.0";
	assert(newNotifications(seen, s, ["other/thing"], ["dev-centr"]).length == 2);
}
