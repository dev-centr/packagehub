/// The Library Store catalog as the app sees it. A snapshot comes from the live catalog API (packagehub.dev) when it
/// answers, else from the last good copy on disk, else from the bundled sample (`mock`), which exists only so a first run
/// with no network still shows something.
module pkghub.catalog;

import std.algorithm : canFind, sort;
import std.file : exists, mkdirRecurse, readText, rename, write;
import std.json;
import std.path : buildPath, dirName;
import std.string : toLower;

import pkghub.broker : nowIso;
import pkghub.fetch;
import pkghub.jsonutil;

/// The bundled sample catalog, in the shape the catalog API's /snapshot returns.
private immutable string mockSnapshot = import("mock-catalog.json");

/// A whole catalog snapshot. `source` is `packagehub` (live), `cache` (last good copy), or `mock` (bundled sample).
struct CatalogData
{
	JSONValue[] ecosystems;
	JSONValue[] collections;
	JSONValue[] libraries;
	string source = "mock";
	string revision;
	string fetchedAt;
	string note;
}

CatalogData fromSnapshot(JSONValue j, string source)
{
	CatalogData c;
	c.ecosystems = j.arr("ecosystems");
	c.collections = j.arr("collections");
	c.libraries = j.arr("libraries");
	c.revision = j.text("revision");
	c.note = j.text("note");
	c.source = source;
	return c;
}

CatalogData mockCatalog()
{
	return fromSnapshot(parseJSON(mockSnapshot), "mock");
}

/// Load the catalog. The API's `/snapshot` document carries `revision`, `ecosystems`, `collections`, and `libraries` (full details).
CatalogData loadCatalog(Fetcher f, string base, string dir)
{
	auto r = f.get(base ~ "/snapshot");
	if (r.ok)
	{
		try
		{
			auto j = parseJSON(r.body_);
			if (j.arr("libraries").length)
			{
				auto c = fromSnapshot(j, "packagehub");
				c.fetchedAt = nowIso();
				auto path = buildPath(dir, "cache", "catalog.json");
				mkdirRecurse(dirName(path));
				write(path ~ ".tmp", j.toString);
				rename(path ~ ".tmp", path);
				return c;
			}
		}
		catch (Exception)
		{
		}
	}
	auto cached = buildPath(dir, "cache", "catalog.json");
	if (exists(cached))
	{
		try
		{
			auto c = fromSnapshot(parseJSON(readText(cached)), "cache");
			if (c.libraries.length)
				return c;
		}
		catch (Exception)
		{
		}
	}
	return mockCatalog();
}

/// A library card: the fields the list shows.
JSONValue card(JSONValue lib)
{
	JSONValue o = JSONValue.emptyObject;
	foreach (k; ["id", "name", "summary", "ecosystem", "icon", "latestVersion", "license"])
		o[k] = lib.text(k);
	o["featured"] = lib.flag("featured");
	o["collections"] = lib.arr("collections").length ? arrayOf(lib.arr("collections")) : arrayOf([]);
	o["tags"] = arrayOf(lib.arr("tags"));
	o["registries"] = arrayOf(lib.arr("registries"));
	return o;
}

/// Cards filtered by ecosystem, collection, tag, and a free-text query. Like the API, every word of the query must match
/// the id, name, summary, description, tags, shelves, or package names (case-insensitive). Featured libraries come first.
JSONValue[] search(CatalogData c, string ecosystem, string collection, string tag, string q)
{
	JSONValue[] r;
	auto needle = q.toLower;
	foreach (l; c.libraries)
	{
		if (ecosystem.length && l.text("ecosystem") != ecosystem)
			continue;
		if (collection.length && !hasString(l.arr("collections"), collection))
			continue;
		if (tag.length && !hasString(l.arr("tags"), tag))
			continue;
		if (needle.length && !matchesAllWords(l, needle))
			continue;
		r ~= card(l);
	}
	r.sort!((a, b) => a.flag("featured") != b.flag("featured") ? a.flag("featured") : a.text("name").toLower < b.text("name").toLower);
	return r;
}

private bool matchesAllWords(JSONValue lib, string needle)
{
	import std.array : array, split;

	string hay = lib.text("id") ~ " " ~ lib.text("name") ~ " " ~ lib.text("summary") ~ " " ~ lib.text("description");
	foreach (k; ["tags", "collections"])
		foreach (t; lib.arr(k))
			if (t.type == JSONType.string)
				hay ~= " " ~ t.str;
	foreach (r; lib.arr("registries"))
		hay ~= " " ~ r.text("name");
	hay = hay.toLower;
	foreach (w; needle.split())
		if (!hay.canFind(w))
			return false;
	return true;
}

/// The Library Toolbox deep link for a library: `libtoolbox://library/<ecosystem>/<id>`, with an optional `?version=`.
string libtoolboxLink(string ecosystem, string id, string version_ = "")
{
	return "libtoolbox://library/" ~ ecosystem ~ "/" ~ id ~ (version_.length ? "?version=" ~ version_ : "");
}

private bool hasString(JSONValue[] a, string s)
{
	foreach (v; a)
		if (v.type == JSONType.string && v.str == s)
			return true;
	return false;
}

/// The full details of one library (an empty object with no `id` when unknown), with related names resolved.
JSONValue details(CatalogData c, string id)
{
	foreach (l; c.libraries)
		if (l.text("id") == id)
		{
			auto o = l;
			JSONValue[] rel;
			foreach (r; l.arr("related"))
			{
				auto x = r;
				bool known;
				string name = r.text("id");
				foreach (m; c.libraries)
					if (m.text("id") == r.text("id"))
					{
						known = true;
						name = m.text("name");
					}
				x["known"] = known;
				x["name"] = name;
				rel ~= x;
			}
			o["related"] = arrayOf(rel);
			return o;
		}
	return JSONValue.emptyObject;
}

/// Ecosystems with library counts and their collections.
JSONValue[] ecosystemsWithCounts(CatalogData c)
{
	JSONValue[] r;
	foreach (e; c.ecosystems)
	{
		auto o = e;
		size_t n;
		foreach (l; c.libraries)
			if (l.text("ecosystem") == e.text("id"))
				n++;
		o["libraries"] = n;
		JSONValue[] cs;
		foreach (col; c.collections)
			if (col.text("ecosystem") == e.text("id"))
			{
				auto x = col;
				size_t m;
				foreach (l; c.libraries)
					if (hasString(l.arr("collections"), col.text("id")))
						m++;
				x["libraries"] = m;
				cs ~= x;
			}
		o["collections"] = arrayOf(cs);
		r ~= o;
	}
	return r;
}

unittest
{
	import std.file : rmdirRecurse, tempDir;
	import std.uuid : randomUUID;

	auto d = buildPath(tempDir, "pkghub-catalog-test-" ~ randomUUID().toString);
	scope (exit)
		if (exists(d))
			rmdirRecurse(d);

	// no API, no cache: the bundled sample
	auto m = loadCatalog(new MockFetcher(), "http://c", d);
	assert(m.source == "mock" && m.libraries.length == 5);
	assert(search(m, "", "", "", "").length == 5);
	assert(search(m, "web", "scrollytelling", "", "").length == 2);
	assert(search(m, "", "", "", "REACT").length == 1);
	assert(search(m, "", "", "", "scroll react").length == 1); // every word must match
	assert(libtoolboxLink("d", "dew") == "libtoolbox://library/d/dew");
	assert(libtoolboxLink("web", "pretext", "1.2.0") == "libtoolbox://library/web/pretext?version=1.2.0");
	assert(search(m, "", "", "gui", "").length == 2);
	auto det = details(m, "scrollama");
	assert(det.text("id") == "scrollama" && det.arr("related")[0].text("name") == "react-scrollama");
	assert(details(m, "nope").text("id") == "");
	auto eco = ecosystemsWithCounts(m);
	assert(eco.length == 2 && eco[0]["libraries"].num == 3);

	// the API answers: live, and cached for the next offline start
	auto f = new MockFetcher();
	f.answers["http://c/snapshot"] = FetchResult(200, `{"revision":"r9","ecosystems":[{"id":"web","name":"Web"}],"collections":[],"libraries":[{"id":"x","name":"X","ecosystem":"web","summary":"s","collections":[],"tags":[],"registries":[],"latestVersion":"1.0.0","license":"MIT","featured":false},{"id":"a","name":"A","ecosystem":"web","summary":"s","collections":[],"tags":[],"registries":[],"featured":true}]}`, "");
	auto live = loadCatalog(f, "http://c", d);
	assert(live.source == "packagehub" && live.revision == "r9" && live.libraries.length == 2);
	auto cards = search(live, "", "", "", "");
	assert(cards[0].text("id") == "a" && cards[0].flag("featured")); // featured first
	assert(cards[1].text("latestVersion") == "1.0.0" && cards[1].text("license") == "MIT");
	auto offline = loadCatalog(new MockFetcher(), "http://c", d);
	assert(offline.source == "cache" && offline.libraries.length == 2);
}


