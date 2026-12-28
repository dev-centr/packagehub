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

/// A library card: the fields the list shows (matching packagehub.dev).
JSONValue card(JSONValue lib)
{
	JSONValue o = JSONValue.emptyObject;
	foreach (k; ["id", "name", "summary", "ecosystem", "kind", "icon", "latestVersion", "latestPublishedAt", "license"])
		o[k] = lib.text(k);
	o["featured"] = lib.flag("featured");
	o["collections"] = lib.arr("collections").length ? arrayOf(lib.arr("collections")) : arrayOf([]);
	o["tags"] = arrayOf(lib.arr("tags"));
	o["registries"] = arrayOf(lib.arr("registries"));
	if (lib.type == JSONType.object)
	{
		foreach (k; ["preview", "rating", "publisher"])
		{
			if (auto p = k in lib.object)
				if (p.type == JSONType.object)
					o[k] = *p;
		}
	}
	return o;
}

private double numDouble(JSONValue j, string key, double def = 0.0)
{
	if (j.type != JSONType.object)
		return def;
	auto p = key in j.object;
	if (p is null)
		return def;
	switch (p.type)
	{
	case JSONType.float_:
		return p.floating;
	case JSONType.integer:
		return cast(double) p.integer;
	case JSONType.uinteger:
		return cast(double) p.uinteger;
	default:
		return def;
	}
}

private double ratingOverall(JSONValue lib)
{
	return numDouble(lib.obj("rating"), "overall", 0.0);
}

private string ratingTier(JSONValue lib)
{
	return lib.obj("rating").text("tier");
}

private string publisherId(JSONValue lib)
{
	return lib.obj("publisher").text("id");
}

/// Cards filtered by ecosystem, collection, tag, publisher, and a free-text query. Like the API, every word of the query
/// must match the id, name, summary, description, tags, shelves, or package names (case-insensitive).
JSONValue[] search(CatalogData c, string ecosystem, string collection, string tag, string q,
	string publisher = "", string sortMode = "featured")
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
		if (publisher.length && publisherId(l) != publisher)
			continue;
		if (needle.length && !matchesAllWords(l, needle))
			continue;
		r ~= card(l);
	}
	switch (sortMode.toLower)
	{
	case "rating":
		r.sort!((a, b) {
			const ra = ratingOverall(a), rb = ratingOverall(b);
			if (ra != rb)
				return ra > rb;
			return a.text("name").toLower < b.text("name").toLower;
		});
		break;
	case "rising":
		r.sort!((a, b) {
			bool ta = ratingTier(a) == "rising", tb = ratingTier(b) == "rising";
			if (ta != tb)
				return ta;
			const ra = ratingOverall(a), rb = ratingOverall(b);
			if (ra != rb)
				return ra > rb;
			return a.text("name").toLower < b.text("name").toLower;
		});
		break;
	case "solid":
		r.sort!((a, b) {
			bool ta = ratingTier(a) == "solid", tb = ratingTier(b) == "solid";
			if (ta != tb)
				return ta;
			const ra = ratingOverall(a), rb = ratingOverall(b);
			if (ra != rb)
				return ra > rb;
			return a.text("name").toLower < b.text("name").toLower;
		});
		break;
	case "recent":
		r.sort!((a, b) {
			const da = a.text("latestPublishedAt"), db = b.text("latestPublishedAt");
			if (da != db)
				return da > db;
			return a.text("name").toLower < b.text("name").toLower;
		});
		break;
	default: // "featured"
		r.sort!((a, b) {
			if (a.flag("featured") != b.flag("featured"))
				return a.flag("featured");
			const ra = ratingOverall(a), rb = ratingOverall(b);
			if (ra != rb)
				return ra > rb;
			return a.text("name").toLower < b.text("name").toLower;
		});
		break;
	}
	return r;
}

private string safeCacheToken(string s)
{
	char[] buf;
	foreach (char c; s)
	{
		if ((c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9') || c == '-' || c == '_' || c == '.')
			buf ~= c;
	}
	return buf.length ? buf.idup : "default";
}

/// Fetch one library's README from the catalog API, caching the JSON under `<dir>/cache/readmes/` for offline fallback.
JSONValue loadLibraryReadme(Fetcher f, string base, string dir, string id, string lang = "")
{
	import std.uri : encodeComponent;

	const safeId = safeCacheToken(id);
	const safeLang = safeCacheToken(lang);
	const url = base ~ "/libraries/" ~ encodeComponent(id) ~ "/readme"
		~ (lang.length ? "?lang=" ~ encodeComponent(lang) : "");
	const path = buildPath(dir, "cache", "readmes", safeId ~ "-" ~ safeLang ~ ".json");
	auto r = f.get(url);
	if (r.ok)
	{
		try
		{
			auto j = parseJSON(r.body_);
			if (j.type == JSONType.object && j.text("content").length)
			{
				mkdirRecurse(dirName(path));
				write(path ~ ".tmp", j.toString);
				rename(path ~ ".tmp", path);
				return j;
			}
		}
		catch (Exception)
		{
		}
	}
	if (exists(path))
	{
		try
		{
			auto j = parseJSON(readText(path));
			if (j.type == JSONType.object && j.text("content").length)
				return j;
		}
		catch (Exception)
		{
		}
	}
	return JSONValue.emptyObject;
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

	// rich card fields, publisher filter, and sort modes
	auto f2 = new MockFetcher();
	f2.answers["http://c/snapshot"] = FetchResult(200, `{
		"revision":"r10",
		"ecosystems":[{"id":"d","name":"D"}],
		"collections":[],
		"libraries":[
			{"id":"alpha","name":"Alpha","ecosystem":"d","kind":"gui-engine","summary":"a","collections":[],"tags":["oss"],"registries":[],"latestVersion":"1.0.0","latestPublishedAt":"2026-01-01T00:00:00Z","license":"MIT","featured":false,"preview":{"url":"/s/a.webp","width":640,"height":360,"alt":"a"},"rating":{"overall":4.2,"tier":"solid","axes":[]},"publisher":{"id":"pub-a","name":"Pub A","url":"","iconUrl":"/i/a.png","iconSourceKind":"url","iconSourceUrl":"","identityVerified":true}},
			{"id":"beta","name":"Beta","ecosystem":"d","kind":"gui-engine","summary":"b","collections":[],"tags":["oss"],"registries":[],"latestVersion":"2.0.0","latestPublishedAt":"2026-12-01T00:00:00Z","license":"BSL-1.0","featured":false,"rating":{"overall":4.9,"tier":"rising","axes":[]},"publisher":{"id":"pub-b","name":"Pub B","url":"","iconUrl":"","iconSourceKind":"","iconSourceUrl":"","identityVerified":false}}
		]
	}`, "");
	auto rich = loadCatalog(f2, "http://c", d);
	auto pubFiltered = search(rich, "", "", "", "", "pub-a");
	assert(pubFiltered.length == 1 && pubFiltered[0].text("id") == "alpha");
	assert(pubFiltered[0].text("kind") == "gui-engine");
	assert(pubFiltered[0].obj("preview").text("url") == "/s/a.webp");
	assert(pubFiltered[0].obj("publisher").flag("identityVerified"));
	assert(search(rich, "", "", "", "", "", "rating")[0].text("id") == "beta");
	assert(search(rich, "", "", "", "", "", "rising")[0].text("id") == "beta");
	assert(search(rich, "", "", "", "", "", "solid")[0].text("id") == "alpha");
	assert(search(rich, "", "", "", "", "", "recent")[0].text("id") == "beta");

	// README fetch + offline cache fallback
	f2.answers["http://c/libraries/alpha/readme?lang=ja"] = FetchResult(200, `{"libraryId":"alpha","content":"# Alpha JA","resolved":{"path":"README.ja.md","format":"markdown","displayName":"日本語","locale":"ja","isDefault":false,"rtl":false,"sourceUrl":""},"available":[]}`, "");
	auto rmLive = loadLibraryReadme(f2, "http://c", d, "alpha", "ja");
	assert(rmLive.text("content") == "# Alpha JA");
	auto rmOff = loadLibraryReadme(new MockFetcher(), "http://c", d, "alpha", "ja");
	assert(rmOff.text("content") == "# Alpha JA");
}


