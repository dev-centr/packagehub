/// The headless engine: reads the broker and the catalog, owns follows and notifications, and serves the v1 API on loopback.
module pkghub.engine;

import core.thread : Thread;
import core.time : dur;
import std.algorithm : canFind, map;
import std.array : array, split;
import std.conv : to;
import std.file : exists, mkdirRecurse, remove, write;
import std.json;
import std.path : buildPath;
import std.process : environment, thisProcessID;
import std.socket;
import std.string : startsWith, strip, toLower;
import std.uri : decodeComponent;

import pkghub.broker;
import pkghub.catalog;
import pkghub.feed;
import pkghub.fetch;
import pkghub.httpd;
import pkghub.jsonutil;
import pkghub.paths;
import pkghub.store;
import pkghub.version_;

/// Origins allowed to call the API from a browser context.
string[] allowedOrigins(ushort port)
{
	auto p = port.to!string;
	string[] o = [
		"http://127.0.0.1:" ~ p, "http://localhost:" ~ p, "tauri://localhost",
		"http://tauri.localhost", "https://tauri.localhost"
	];
	foreach (x; environment.get("PKGHUB_ALLOWED_ORIGINS", "").split(","))
		if (x.strip.length)
			o ~= x.strip;
	return o;
}

/// Empty `status` when the request may proceed; otherwise a rejection.
Response guard(const Request r, ushort port)
{
	auto p = port.to!string;
	auto host = r.header("host").toLower;
	if (!(host == "127.0.0.1:" ~ p || host == "localhost:" ~ p || host == "[::1]:" ~ p))
		return err(421, "bad-host", "Host must be 127.0.0.1:" ~ p ~ " or localhost:" ~ p);
	auto origin = r.header("origin");
	if (origin.length && !allowedOrigins(port).canFind(origin))
		return err(403, "bad-origin", "Origin " ~ origin ~ " is not allowed");
	if (r.method == "POST")
	{
		if (!r.header(clientHeader).length)
			return err(403, "no-client", "mutating requests need the " ~ clientHeader ~ " header");
		if (!r.header("content-type").toLower.startsWith("application/json"))
			return err(415, "bad-content-type", "mutating requests need Content-Type: application/json");
	}
	return Response(0);
}

/// An error response in the v1 shape: `{"error":{"code":"...","message":"..."}}`.
Response err(int status, string code, string message)
{
	JSONValue j = JSONValue.emptyObject;
	j["error"] = JSONValue(["code": code, "message": message]);
	return Response(status, j.toString);
}

private Response ok(JSONValue j)
{
	return Response(200, j.toString);
}

/// The sign-in stub. PackageHub has no accounts of its own; it reuses DevCentr accounts (catalog API spec, "Sign-in").
JSONValue accountStub()
{
	JSONValue j = JSONValue.emptyObject;
	j["schema"] = "packagehub/account@1";
	j["signedIn"] = false;
	j["stub"] = true;
	j["provider"] = "devcentr";
	j["summary"] = "Signing in is not built yet. Everything the app does today reads public data, so it works without an account.";
	j["flow"] = strArray([
		"A call that changes something on PackageHub, such as registering a library, is sent without a session.",
		"PackageHub answers 401 with a sign-in URL.",
		"The app opens that URL in the browser: DevCentr's login flow, with a return URL on packagehub.dev.",
		"DevCentr signs the user in and returns to PackageHub with proof of identity.",
		"PackageHub creates its own session for that DevCentr account and the app keeps the session token in the operating system's credential store."
	]);
	j["unsettled"] = strArray([
		"Which protocol DevCentr's login flow offers to other sites (OIDC or another).",
		"How a desktop app receives the result: a loopback redirect, or a custom URL scheme."
	]);
	return j;
}

/// The engine state and router. Requests are serialized for the data they touch; network reads happen in refresh(), outside that lock.
final class Engine
{
	private Fetcher fetcher_;
	private State state_;
	private Snapshot snap_;
	private CatalogData cat_;
	private ushort port_;
	private bool stop_;
	private Object lock_;
	private Object refreshLock_;
	private string refreshedAt_;

	this(ushort port, Fetcher fetcher = null, string dir = "")
	{
		lock_ = new Object();
		refreshLock_ = new Object();
		port_ = port;
		fetcher_ = fetcher is null ? new CurlFetcher("pkghub/" ~ appVersion) : fetcher;
		auto d = dir.length ? dir : stateDir();
		state_ = new State(d);
		snap_ = loadCache(d);
		cat_ = loadCatalog(new MockFetcher(), "", d); // cache or bundled sample, no network
	}

	bool stopRequested()
	{
		synchronized (lock_)
			return stop_;
	}

	int pollMinutes()
	{
		auto o = pollMinutesOverride();
		if (o > 0)
			return o;
		synchronized (lock_)
			return state_.pollMinutes;
	}

	/// Read the broker and the catalog now, then look for new notifications. Safe to call from any thread.
	void refresh()
	{
		synchronized (refreshLock_)
		{
			auto fresh = fetchSnapshot(fetcher_, brokerUrl());
			auto dir = state_.dir;
			auto catalog = loadCatalog(fetcher_, catalogUrl(), dir);
			synchronized (lock_)
			{
				refreshedAt_ = nowIso();
				cat_ = catalog;
				if (fresh.loaded)
				{
					snap_ = fresh;
					try
						saveCache(dir, snap_);
					catch (Exception)
					{
					}
					auto n = newNotifications(state_.seen, snap_, state_.follows, state_.owners);
					state_.addNotifications(n);
					state_.saveSeen();
				}
				else
				{
					snap_.stale = snap_.loaded;
					snap_.error = fresh.error;
				}
			}
		}
	}

	/// Route one request. `guard` has already passed.
	Response handle(const Request r)
	{
		synchronized (lock_)
			return handleLocked(r);
	}

	private Response handleLocked(const Request r)
	{
		auto seg = r.path.split("/").map!(s => decodeSafe(s)).array;
		if (seg.length < 3 || seg[0] != "" || seg[1] != "v1")
			return err(404, "not-found", "unknown path " ~ r.path);
		auto rest = seg[2 .. $];
		if (r.method == "GET")
			return get(r, rest);
		if (r.method == "POST")
			return post(r, rest);
		return err(404, "not-found", "unsupported method " ~ r.method);
	}

	private JSONValue brokerMeta()
	{
		JSONValue o = JSONValue.emptyObject;
		o["url"] = brokerUrl();
		o["loaded"] = snap_.loaded;
		o["fetchedAt"] = snap_.fetchedAt;
		o["stale"] = snap_.stale;
		o["error"] = snap_.error;
		return o;
	}

	private JSONValue withMeta(string key, JSONValue[] items)
	{
		JSONValue j = JSONValue.emptyObject;
		j["broker"] = brokerMeta();
		j[key] = arrayOf(items);
		return j;
	}

	private Response get(const Request r, string[] rest)
	{
		if (rest == ["engine"])
			return ok(engineInfo());
		if (rest == ["account"])
			return ok(accountStub());
		if (rest == ["settings"])
			return ok(settingsJson());
		if (rest == ["broker"])
			return ok(brokerOverview());
		if (rest == ["broker", "publishers"])
		{
			JSONValue[] a;
			foreach (p; snap_.publishers)
			{
				auto o = p;
				o["followed"] = state_.follows.canFind(p.text("key"));
				o["mine"] = ownedBy(p.text("key"), state_.owners);
				a ~= o;
			}
			return ok(withMeta("publishers", a));
		}
		if (rest == ["broker", "subscriptions"])
			return ok(withMeta("subscriptions", snap_.subscriptions));
		if (rest == ["broker", "graph"])
		{
			auto j = withMeta("edges", snap_.edges);
			j["nodes"] = arrayOf(snap_.graph.arr("nodes"));
			return ok(j);
		}
		if (rest == ["broker", "deliveries"])
		{
			JSONValue[] a;
			auto status = r.param("status");
			foreach (d; snap_.deliveries)
				if (!status.length || d.text("status") == status)
					a ~= d;
			return ok(withMeta("deliveries", a));
		}
		if (rest == ["feed"])
		{
			JSONValue[] a;
			foreach (it; releaseFeed(snap_))
			{
				auto o = it;
				o["followed"] = state_.follows.canFind(it.text("publisher"));
				o["mine"] = ownedBy(it.text("publisher"), state_.owners);
				a ~= o;
			}
			return ok(withMeta("items", a));
		}
		if (rest == ["mine"])
		{
			auto j = mine(snap_, state_.owners);
			j["broker"] = brokerMeta();
			return ok(j);
		}
		if (rest == ["follows"])
			return ok(JSONValue(["publishers": strArray(state_.follows)]));
		if (rest == ["inbox"])
		{
			JSONValue j = JSONValue.emptyObject;
			j["unread"] = state_.unread;
			j["items"] = arrayOf(state_.inbox);
			return ok(j);
		}
		if (rest == ["catalog"])
			return ok(catalogMeta());
		if (rest == ["catalog", "ecosystems"])
		{
			auto j = catalogMeta();
			j["ecosystems"] = arrayOf(ecosystemsWithCounts(cat_));
			return ok(j);
		}
		if (rest == ["catalog", "libraries"])
		{
			auto j = catalogMeta();
			j["libraries"] = arrayOf(search(cat_, r.param("ecosystem"), r.param("collection"), r.param("tag"),
				r.param("q"), r.param("publisher"), r.param("sort", "featured")));
			return ok(j);
		}
		if (rest.length == 4 && rest[0] == "catalog" && rest[1] == "libraries" && rest[3] == "readme")
		{
			auto rm = loadLibraryReadme(fetcher_, catalogUrl(), state_.dir, rest[2], r.param("lang"));
			if (rm.text("content") == "")
				return err(404, "not-found", "no readme available for " ~ rest[2]);
			return ok(rm);
		}
		if (rest.length == 3 && rest[0] == "catalog" && rest[1] == "libraries")
		{
			auto l = details(cat_, rest[2]);
			if (l.text("id") == "")
				return err(404, "not-found", "no library with id " ~ rest[2]);
			l["catalog"] = catalogMeta();
			return ok(l);
		}
		if (rest.length == 2 && rest[0] == "handoff")
		{
			auto l = details(cat_, rest[1]);
			if (l.text("id") == "")
				return err(404, "not-found", "no library with id " ~ rest[1]);
			JSONValue j = JSONValue.emptyObject;
			j["id"] = l.text("id");
			j["name"] = l.text("name");
			j["target"] = "Library Toolbox";
			j["command"] = "libtoolbox show " ~ l.text("id");
			j["url"] = libtoolboxLink(l.text("ecosystem"), l.text("id"));
			j["note"] = "Library Toolbox shows downloaded libraries offline, including demos. This app opens it; it does not copy the library or run its demo.";
			return ok(j);
		}
		return err(404, "not-found", "unknown route GET " ~ r.path);
	}

	private Response post(const Request r, string[] rest)
	{
		if (rest == ["settings"])
		{
			JSONValue b;
			try
				b = parseJSON(r.body_);
			catch (Exception)
				return err(400, "bad-json", "the body must be JSON");
			string[] owners = state_.owners;
			if (b.type == JSONType.object && "owners" in b.object)
			{
				owners = [];
				foreach (v; b.arr("owners"))
					if (v.type == JSONType.string)
						owners ~= v.str;
			}
			int minutes = state_.pollMinutes;
			if (b.type == JSONType.object && "pollMinutes" in b.object && b.object["pollMinutes"].type == JSONType.integer)
			{
				auto m = b.object["pollMinutes"].integer;
				if (m < 1 || m > 1440)
					return err(400, "bad-value", "pollMinutes must be from 1 to 1440");
				minutes = cast(int) m;
			}
			state_.setSettings(owners, minutes);
			// new owners can make existing failed deliveries relevant
			if (snap_.loaded)
			{
				state_.addNotifications(newNotifications(state_.seen, snap_, state_.follows, state_.owners));
				state_.saveSeen();
			}
			return ok(settingsJson());
		}
		if (rest.length == 2 && rest[0] == "follows" && (rest[1] == "add" || rest[1] == "remove"))
		{
			auto key = bodyString(r.body_, "key");
			if (!key.length)
				return err(400, "bad-value", "the body needs {\"key\": \"owner/repo\"}");
			auto changed = rest[1] == "add" ? state_.follow(key) : state_.unfollow(key);
			JSONValue j = JSONValue.emptyObject;
			j["key"] = key;
			j["followed"] = rest[1] == "add";
			j["changed"] = changed;
			return ok(j);
		}
		if (rest == ["inbox", "read"])
		{
			auto n = state_.markRead(bodyString(r.body_, "id"));
			JSONValue j = JSONValue.emptyObject;
			j["changed"] = n;
			j["unread"] = state_.unread;
			return ok(j);
		}
		if (rest == ["account", "sign-in"])
		{
			auto e = err(501, "not-implemented", "Sign-in is not built yet. GET /v1/account describes the DevCentr login flow it will use.");
			auto j = parseJSON(e.body_);
			j["account"] = accountStub();
			return Response(501, j.toString);
		}
		if (rest == ["engine", "stop"])
		{
			stop_ = true;
			return ok(JSONValue(["stopping": true]));
		}
		return err(404, "not-found", "unknown route POST " ~ r.path);
	}

	private JSONValue settingsJson()
	{
		JSONValue j = JSONValue.emptyObject;
		j["owners"] = strArray(state_.owners);
		j["pollMinutes"] = state_.pollMinutes;
		j["pollMinutesOverride"] = pollMinutesOverride();
		j["brokerUrl"] = brokerUrl();
		j["catalogUrl"] = catalogUrl();
		return j;
	}

	private JSONValue catalogMeta()
	{
		JSONValue j = JSONValue.emptyObject;
		j["source"] = cat_.source;
		j["revision"] = cat_.revision;
		j["note"] = cat_.source == "mock" ? cat_.note : "";
		j["url"] = catalogUrl();
		j["fetchedAt"] = cat_.fetchedAt;
		return j;
	}

	private JSONValue brokerOverview()
	{
		JSONValue j = JSONValue.emptyObject;
		j["broker"] = brokerMeta();
		j["health"] = snap_.health;
		JSONValue c = JSONValue.emptyObject;
		c["publishers"] = snap_.publishers.length;
		c["subscribers"] = snap_.subscribers.length;
		c["subscriptions"] = snap_.subscriptions.length;
		c["deliveries"] = snap_.deliveries.length;
		c["edges"] = snap_.edges.length;
		size_t failed;
		foreach (d; snap_.deliveries)
			if (d.text("status") == "failed")
				failed++;
		c["failedDeliveries"] = failed;
		j["counts"] = c;
		j["refreshedAt"] = refreshedAt_;
		return j;
	}

	private JSONValue engineInfo()
	{
		JSONValue j = JSONValue.emptyObject;
		j["schema"] = "packagehub/engine@1";
		j["name"] = appName;
		j["version"] = appVersion;
		j["pid"] = thisProcessID;
		j["port"] = port_;
		j["stateDir"] = state_.dir;
		j["brokerUrl"] = brokerUrl();
		j["catalogUrl"] = catalogUrl();
		j["catalogSource"] = cat_.source;
		j["brokerFetchedAt"] = snap_.fetchedAt;
		j["brokerStale"] = snap_.stale;
		j["brokerError"] = snap_.error;
		j["refreshedAt"] = refreshedAt_;
		j["unread"] = state_.unread;
		j["owners"] = strArray(state_.owners);
		return j;
	}

	/// POST /v1/sync runs here, outside the request lock.
	Response sync()
	{
		refresh();
		synchronized (lock_)
			return ok(engineInfo());
	}
}

private string bodyString(string body_, string key)
{
	if (!body_.strip.length)
		return "";
	try
		return parseJSON(body_).text(key).strip;
	catch (Exception)
		return "";
}

private string decodeSafe(string s)
{
	try
		return decodeComponent(s);
	catch (Exception)
		return s;
}

/// Route a guarded request, handling the one route that must not hold the request lock.
Response dispatch(Engine engine, const Request req)
{
	if (req.method == "POST" && req.path == "/v1/sync")
		return engine.sync();
	return engine.handle(req);
}

/// Serve until `engine.stopRequested`. Blocks. Writes `engine.json` while up and refreshes in the background.
void serve(Engine engine, ushort port)
{
	auto listener = new TcpSocket();
	listener.setOption(SocketOptionLevel.SOCKET, SocketOption.REUSEADDR, true);
	listener.bind(new InternetAddress("127.0.0.1", port));
	listener.listen(16);
	auto info = buildPath(stateDir(), "engine.json");
	mkdirRecurse(stateDir());
	JSONValue j = JSONValue.emptyObject;
	j["pid"] = thisProcessID;
	j["port"] = port;
	j["version"] = appVersion;
	write(info, j.toPrettyString ~ "\n");
	scope (exit)
	{
		if (exists(info))
			remove(info);
		listener.close();
	}
	new Thread({
		// first refresh at once, then every poll interval; wake each second to notice a stop request
		int waited = 0;
		bool first = true;
		while (!engine.stopRequested)
		{
			if (first || waited >= engine.pollMinutes * 60)
			{
				first = false;
				waited = 0;
				try
					engine.refresh();
				catch (Exception)
				{
				}
			}
			Thread.sleep(dur!"seconds"(1));
			waited++;
		}
	}).start();
	auto set = new SocketSet();
	while (!engine.stopRequested)
	{
		set.reset();
		set.add(listener);
		if (Socket.select(set, null, null, dur!"msecs"(500)) <= 0)
			continue;
		startConnection(engine, listener.accept(), port);
	}
}

/// Serve one connection on its own thread. The socket is a parameter on purpose: a delegate created in
/// the accept loop would share the loop's single `client` variable (D closures capture the enclosing
/// frame, not each iteration), so concurrent connections closed each other's sockets: resets and hangs.
private void startConnection(Engine engine, Socket client, ushort port)
{
	new Thread({
		scope (exit)
			client.close();
		try
		{
			Request req;
			if (!readRequest(client, req))
				return;
			auto g = guard(req, port);
			writeResponse(client, g.status != 0 ? g : dispatch(engine, req));
		}
		catch (Exception)
		{
		}
	}).start();
}

version (unittest)
{
	private Request mkReq(string method, string target, string body_ = "")
	{
		Request r;
		r.method = method;
		r.target = target;
		auto q = target.length ? target.split("?") : [""];
		r.path = q[0];
		r.query = q.length > 1 ? q[1] : "";
		r.body_ = body_;
		return r;
	}

	private JSONValue jget(Engine e, string target)
	{
		auto res = dispatch(e, mkReq("GET", target));
		assert(res.status == 200, target ~ " -> " ~ res.status.to!string ~ " " ~ res.body_);
		return parseJSON(res.body_);
	}
}

unittest
{
	import std.file : rmdirRecurse, tempDir;
	import std.path : buildPath;
	import std.uuid : randomUUID;

	auto d = buildPath(tempDir, "pkghub-engine-test-" ~ randomUUID().toString);
	scope (exit)
		if (exists(d))
			rmdirRecurse(d);
	auto f = new MockFetcher();
	auto b = brokerUrl();
	f.answers[b ~ "/api/health"] = FetchResult(200, `{"ok":true,"name":"x-release-broker","version":"0.2.0"}`, "");
	f.answers[b ~ "/api/publishers"] = FetchResult(200, `{"publishers":[{"key":"dev-centr/facto-lib","source":"github","name":"facto-lib","signal":"webhook","lastTag":"v1.4.0","lastVersion":"1.4.0","lastReleaseAt":"2026-12-14T05:00:00Z","subscribers":1}]}`, "");
	f.answers[b ~ "/api/subscribers"] = FetchResult(200, `{"subscribers":[]}`, "");
	f.answers[b ~ "/api/subscriptions"] = FetchResult(200, `{"subscriptions":[]}`, "");
	f.answers[b ~ "/api/deliveries?limit=200"] = FetchResult(200, `{"deliveries":[]}`, "");
	f.answers[b ~ "/api/graph"] = FetchResult(200, `{"nodes":[],"edges":[{"from":"dev-centr/facto-lib","to":"dev-centr/docs","state":"ok"}]}`, "");
	auto e = new Engine(1, f, d);

	// before any refresh the app has the sample catalog and no broker data
	assert(jget(e, "/v1/catalog/ecosystems")["source"].str == "mock");
	assert(!jget(e, "/v1/broker")["broker"]["loaded"].boolean);

	assert(dispatch(e, mkReq("POST", "/v1/sync")).status == 200);
	assert(jget(e, "/v1/broker")["counts"]["publishers"].num == 1);
	assert(jget(e, "/v1/feed")["items"].array[0].text("tag") == "v1.4.0");
	assert(jget(e, "/v1/broker/publishers")["publishers"].array[0].flag("followed") == false);

	// owners decide what is "mine"
	assert(jget(e, "/v1/mine")["subscribesTo"].array.length == 0);
	assert(dispatch(e, mkReq("POST", "/v1/settings", `{"owners":["Dev-Centr"],"pollMinutes":20}`)).status == 200);
	auto mine_ = jget(e, "/v1/mine");
	assert(mine_["subscribesTo"].array.length == 1 && mine_["publishes"].array.length == 1);
	assert(dispatch(e, mkReq("POST", "/v1/settings", `{"pollMinutes":0}`)).status == 400);

	// follow, then a new release arrives and lands in the inbox
	assert(dispatch(e, mkReq("POST", "/v1/follows/add", `{"key":"dev-centr/facto-lib"}`)).status == 200);
	f.answers[b ~ "/api/publishers"] = FetchResult(200, `{"publishers":[{"key":"dev-centr/facto-lib","source":"github","name":"facto-lib","signal":"webhook","lastTag":"v1.5.0","lastVersion":"1.5.0","lastReleaseAt":"2026-12-15T05:00:00Z","subscribers":1}]}`, "");
	e.refresh();
	auto inbox = jget(e, "/v1/inbox");
	assert(inbox["unread"].num == 1 && inbox["items"].array[0].text("id") == "release:dev-centr/facto-lib:v1.5.0");
	assert(dispatch(e, mkReq("POST", "/v1/inbox/read", "{}")).status == 200);
	assert(jget(e, "/v1/inbox")["unread"].num == 0);

	// the broker goes away: the last copy stays, marked stale
	f.answers[b ~ "/api/health"] = FetchResult(0, "", "Could not resolve host");
	e.refresh();
	auto st = jget(e, "/v1/broker")["broker"];
	assert(st["stale"].boolean && st["loaded"].boolean && st["error"].str == "Could not resolve host");

	// catalog, hand-off, sign-in stub, and unknown routes
	assert(jget(e, "/v1/catalog/libraries?q=scroll")["libraries"].array.length == 2);
	assert(jget(e, "/v1/handoff/scrollama").text("command") == "libtoolbox show scrollama");
	assert(jget(e, "/v1/handoff/scrollama").text("url") == "libtoolbox://library/web/scrollama");
	assert(dispatch(e, mkReq("GET", "/v1/handoff/nope")).status == 404);
	assert(dispatch(e, mkReq("POST", "/v1/account/sign-in", "{}")).status == 501);
	assert(jget(e, "/v1/account")["signedIn"].boolean == false);
	assert(dispatch(e, mkReq("GET", "/v2/x")).status == 404);

	// the guard
	Request bad = mkReq("POST", "/v1/sync");
	bad.headers["host"] = "127.0.0.1:1";
	assert(guard(bad, 1).status == 403); // no client header
	bad.headers["host"] = "evil.example";
	assert(guard(bad, 1).status == 421);
}

/// One request over a real socket; returns the whole answer, or "" when the connection fails or times out.
version (unittest) private string rawRequest(ushort port, string method, string path, string body_ = "")
{
	try
	{
		auto s = new TcpSocket();
		scope (exit)
			s.close();
		s.setOption(SocketOptionLevel.SOCKET, SocketOption.RCVTIMEO, dur!"seconds"(5));
		s.connect(new InternetAddress("127.0.0.1", port));
		auto req = method ~ " " ~ path ~ " HTTP/1.1\r\nHost: 127.0.0.1:" ~ port.to!string ~ "\r\n"
			~ clientHeader ~ ": test\r\nConnection: close\r\n";
		if (body_.length)
			req ~= "Content-Type: application/json\r\nContent-Length: " ~ body_.length.to!string ~ "\r\n";
		s.send(req ~ "\r\n" ~ body_);
		string answer;
		ubyte[4096] buf;
		for (;;)
		{
			auto n = s.receive(buf[]);
			if (n <= 0)
				break;
			answer ~= cast(string) buf[0 .. n].idup;
		}
		return answer;
	}
	catch (Exception)
		return "";
}

// Regression: connections that arrive together each get their own answer. The accept loop once shared one
// socket variable between the connection threads, so a burst of requests (the window's first screen) ended in
// resets and hung requests while one request at a time worked.
unittest
{
	import std.file : rmdirRecurse, tempDir;
	import std.parallelism : taskPool;
	import std.range : iota;
	import std.uuid : randomUUID;

	auto d = buildPath(tempDir, "pkghub-serve-test-" ~ randomUUID().toString);
	mkdirRecurse(d);
	scope (exit)
		if (exists(d))
			rmdirRecurse(d);
	environment["PKGHUB_STATE_DIR"] = d;
	scope (exit)
		environment.remove("PKGHUB_STATE_DIR");
	enum ushort port = 17391;
	auto e = new Engine(port, new MockFetcher(), d);
	auto srv = new Thread({ serve(e, port); });
	srv.start();
	scope (exit) // also on a failed assertion, so a broken server cannot keep the test run alive
	{
		foreach (_; 0 .. 20)
		{
			if (rawRequest(port, "POST", "/v1/engine/stop", "{}").startsWith("HTTP/1.1 200"))
				break;
			Thread.sleep(dur!"msecs"(200));
		}
		srv.join();
	}
	foreach (_; 0 .. 50) // wait until the listener answers
	{
		if (rawRequest(port, "GET", "/v1/engine").length)
			break;
		Thread.sleep(dur!"msecs"(100));
	}
	immutable paths = ["/v1/engine", "/v1/settings", "/v1/catalog/ecosystems", "/v1/catalog/libraries", "/v1/feed", "/v1/inbox", "/v1/mine", "/v1/broker"];
	foreach (round; 0 .. 5)
	{
		auto answers = new string[32];
		foreach (i; taskPool.parallel(iota(32), 1))
			answers[i] = rawRequest(port, "GET", paths[i % paths.length]);
		foreach (i, a; answers)
			assert(a.startsWith("HTTP/1.1 200"), paths[i % paths.length] ~ " in round " ~ round.to!string ~ " answered: " ~ a);
	}
}

