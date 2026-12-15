/// The user's own state: owners they care about, followed publishers, seen releases, and the notification inbox.
module pkghub.store;

import std.algorithm : canFind, countUntil, remove, sort;
import std.array : array;
import std.file : exists, mkdirRecurse, readText, rename, write;
import std.json;
import std.path : buildPath, dirName;
import std.string : strip, toLower;

import pkghub.jsonutil;

private void writeJson(string path, JSONValue j)
{
	mkdirRecurse(dirName(path));
	auto tmp = path ~ ".tmp";
	write(tmp, j.toPrettyString ~ "\n");
	rename(tmp, path);
}

private JSONValue readJson(string path)
{
	if (!exists(path))
		return JSONValue.emptyObject;
	try
		return parseJSON(readText(path));
	catch (Exception)
		return JSONValue.emptyObject;
}

private string[] strings(JSONValue j, string key)
{
	string[] r;
	foreach (v; j.arr(key))
		if (v.type == JSONType.string)
			r ~= v.str;
	return r;
}

/// Settings, follows, the seen map, and the inbox, each in its own file under the state folder.
final class State
{
	private string dir_;
	string[] owners;
	int pollMinutes = 15;
	string[] follows;
	JSONValue seen = JSONValue.emptyObject;
	JSONValue[] inbox;

	enum size_t inboxLimit = 200;

	this(string dir)
	{
		dir_ = dir;
		auto s = readJson(buildPath(dir, "settings.json"));
		owners = normalizeOwners(strings(s, "owners"));
		if (auto p = "pollMinutes" in s.object)
			if (p.type == JSONType.integer && p.integer >= 1 && p.integer <= 1440)
				pollMinutes = cast(int) p.integer;
		follows = strings(readJson(buildPath(dir, "follows.json")), "publishers");
		seen = readJson(buildPath(dir, "seen.json"));
		inbox = readJson(buildPath(dir, "inbox.json")).arr("items");
	}

	string dir() const
	{
		return dir_;
	}

	static string[] normalizeOwners(string[] raw)
	{
		string[] r;
		foreach (o; raw)
		{
			auto x = o.strip.toLower;
			if (x.length && !r.canFind(x))
				r ~= x;
		}
		return r;
	}

	void setSettings(string[] newOwners, int minutes)
	{
		owners = normalizeOwners(newOwners);
		if (minutes >= 1 && minutes <= 1440)
			pollMinutes = minutes;
		JSONValue j = JSONValue.emptyObject;
		j["schema"] = "packagehub/settings@1";
		j["owners"] = strArray(owners);
		j["pollMinutes"] = pollMinutes;
		writeJson(buildPath(dir_, "settings.json"), j);
	}

	/// Returns true when the set changed.
	bool follow(string key)
	{
		key = key.strip;
		if (!key.length || follows.canFind(key))
			return false;
		follows ~= key;
		follows.sort();
		saveFollows();
		return true;
	}

	bool unfollow(string key)
	{
		auto i = follows.countUntil(key);
		if (i < 0)
			return false;
		follows = follows.remove(i);
		saveFollows();
		return true;
	}

	private void saveFollows()
	{
		JSONValue j = JSONValue.emptyObject;
		j["schema"] = "packagehub/follows@1";
		j["publishers"] = strArray(follows);
		writeJson(buildPath(dir_, "follows.json"), j);
	}

	void saveSeen()
	{
		writeJson(buildPath(dir_, "seen.json"), seen);
	}

	/// Add notifications whose id is new, newest first, keeping the inbox bounded. Returns how many were added.
	size_t addNotifications(JSONValue[] items)
	{
		size_t added;
		foreach (n; items)
		{
			auto id = n.text("id");
			bool have;
			foreach (x; inbox)
				if (x.text("id") == id)
				{
					have = true;
					break;
				}
			if (have)
				continue;
			inbox = [n] ~ inbox;
			added++;
		}
		if (inbox.length > inboxLimit)
			inbox = inbox[0 .. inboxLimit];
		if (added)
			saveInbox();
		return added;
	}

	/// Mark one notification (or all, when `id` is empty) read. Returns how many changed.
	size_t markRead(string id)
	{
		size_t n;
		foreach (ref x; inbox)
			if ((!id.length || x.text("id") == id) && !x.flag("read"))
			{
				x["read"] = true;
				n++;
			}
		if (n)
			saveInbox();
		return n;
	}

	size_t unread() const
	{
		size_t n;
		foreach (x; inbox)
			if (!JSONValue(x).flag("read"))
				n++;
		return n;
	}

	private void saveInbox()
	{
		JSONValue j = JSONValue.emptyObject;
		j["schema"] = "packagehub/inbox@1";
		j["items"] = arrayOf(inbox);
		writeJson(buildPath(dir_, "inbox.json"), j);
	}
}

unittest
{
	import std.file : rmdirRecurse, tempDir;
	import std.uuid : randomUUID;

	auto d = buildPath(tempDir, "pkghub-state-test-" ~ randomUUID().toString);
	scope (exit)
		if (exists(d))
			rmdirRecurse(d);
	auto s = new State(d);
	assert(s.owners.length == 0 && s.pollMinutes == 15);
	s.setSettings([" Dev-Centr ", "AMDphreak", "dev-centr", ""], 30);
	assert(s.owners == ["dev-centr", "amdphreak"] && s.pollMinutes == 30);
	assert(s.follow("o/b") && s.follow("o/a") && !s.follow("o/a"));
	assert(s.addNotifications([notificationFor("a"), notificationFor("b"), notificationFor("a")]) == 2);
	assert(s.unread == 2 && s.markRead("a") == 1 && s.unread == 1 && s.markRead("") == 1 && s.unread == 0);
	s.seen["o/a"] = "v1";
	s.saveSeen();

	auto again = new State(d);
	assert(again.owners == ["dev-centr", "amdphreak"] && again.pollMinutes == 30);
	assert(again.follows == ["o/a", "o/b"]);
	assert(again.inbox.length == 2 && again.inbox[0].text("id") == "b");
	assert(again.seen.text("o/a") == "v1");
	assert(again.unfollow("o/a") && !again.unfollow("o/a"));
	assert(new State(d).follows == ["o/b"]);
}

version (unittest) private JSONValue notificationFor(string id)
{
	import pkghub.feed : notification;

	return notification(id, "release", "t", "d", "2026-01-01T00:00:00Z");
}
