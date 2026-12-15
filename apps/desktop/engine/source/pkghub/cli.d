/// The `pkghub` command: a thin client of the engine. Help text lives in help.sdl only.
module pkghub.cli;

import std.algorithm : map;
import std.array : join;
import std.conv : to;
import std.json;
import std.process : Config, spawnProcess;
import std.stdio : File, stderr, stdout, write, writeln, writefln;
import std.string : leftJustify;

import pkghub.engine : Engine, serve;
import pkghub.httpd : call, Response;
import pkghub.jsonutil;
import pkghub.paths;
import pkghub.version_;

/// A bad command line (exit code 2).
class UsageException : Exception
{
	this(string m)
	{
		super(m);
	}
}

/// The engine could not be reached or started (exit code 3).
class EngineUnavailable : Exception
{
	this(string m)
	{
		super(m);
	}
}

private struct Opts
{
	string[] positional;
	string ecosystem;
	string collection;
	string q;
	bool json;
	bool all;
}

private Opts parseOpts(string[] args)
{
	Opts o;
	for (size_t i = 0; i < args.length; i++)
	{
		auto a = args[i];
		string next(string flag)
		{
			if (i + 1 >= args.length)
				throw new UsageException(flag ~ " needs a value");
			return args[++i];
		}

		switch (a)
		{
		case "--ecosystem":
			o.ecosystem = next(a);
			break;
		case "--collection":
			o.collection = next(a);
			break;
		case "-q":
		case "--query":
			o.q = next(a);
			break;
		case "-json":
		case "--json":
			o.json = true;
			break;
		case "--all":
			o.all = true;
			break;
		default:
			if (a.length > 1 && a[0] == '-')
				throw new UsageException("unknown option " ~ a ~ ". Run `pkghub -help` for the options.");
			o.positional ~= a;
		}
	}
	return o;
}

/// Run the command. Returns the process exit code.
int run(string[] args)
{
	auto rest = args.length > 1 ? args[1 .. $] : [];
	if (!rest.length)
		throw new UsageException("a command is needed. Run `pkghub -help` to see them.");
	if (rest[0] == "--version" || rest[0] == "-version")
	{
		writeln(appName, " ", appVersion);
		return 0;
	}
	auto cmd = rest[0];
	auto o = parseOpts(rest[1 .. $]);
	switch (cmd)
	{
	case "engine":
		return engineCmd(o);
	case "sync":
		return sync(o);
	case "broker":
		return broker(o);
	case "feed":
		return feed(o);
	case "publishers":
		return publishers(o);
	case "mine":
		return mine(o);
	case "follow":
	case "unfollow":
		if (o.positional.length != 1)
			throw new UsageException(cmd ~ " needs one publisher, for example `pkghub " ~ cmd ~ " dev-centr/facto-lib`");
		return followCmd(cmd, o);
	case "inbox":
		return inbox(o);
	case "owners":
		return owners(o);
	case "catalog":
		return catalog(o);
	default:
		throw new UsageException("unknown command " ~ cmd ~ ". Run `pkghub -help` to see the commands.");
	}
}

private bool engineUp()
{
	try
		return call(httpPort(), "GET", "/v1/engine").status == 200;
	catch (Exception)
		return false;
}

/// Start `exe engine run` detached from this process, with no console window and no inherited handles,
/// so a caller that waits for this command's output pipe is not held open by the engine.
private void spawnDetachedEngine(string exe)
{
	version (Windows)
	{
		import core.sys.windows.winbase : CloseHandle, CreateProcessW, PROCESS_INFORMATION, STARTUPINFOW;
		import core.sys.windows.windef : DWORD, FALSE;

		enum DWORD createNoWindow = 0x08000000;
		enum DWORD detachedProcess = 0x00000008;
		enum DWORD newProcessGroup = 0x00000200;
		enum DWORD breakawayFromJob = 0x01000000;
		auto cmdline = ("\"" ~ exe ~ "\" engine run").to!wstring ~ "\0"w;
		STARTUPINFOW si;
		si.cb = STARTUPINFOW.sizeof;
		PROCESS_INFORMATION pi;
		auto flags = createNoWindow | detachedProcess | newProcessGroup;
		auto ok = CreateProcessW(null, cast(wchar*) cmdline.ptr, null, null, FALSE, flags | breakawayFromJob,
				null, null, &si, &pi);
		if (!ok) // a job that forbids breakaway: retry inside it
			ok = CreateProcessW(null, cast(wchar*) cmdline.ptr, null, null, FALSE, flags, null, null, &si, &pi);
		if (!ok)
			throw new EngineUnavailable("could not start " ~ exe);
		CloseHandle(pi.hThread);
		CloseHandle(pi.hProcess);
	}
	else
	{
		auto sink = File("/dev/null", "w+");
		spawnProcess([exe, "engine", "run"], sink, sink, sink, null, Config.detached);
	}
}

private void ensureEngine()
{
	import core.thread : Thread;
	import core.time : msecs;
	import std.file : thisExePath;

	if (engineUp())
		return;
	spawnDetachedEngine(thisExePath());
	foreach (_; 0 .. 40)
	{
		Thread.sleep(150.msecs);
		if (engineUp())
			return;
	}
	throw new EngineUnavailable("the engine did not start. Run `pkghub engine run` in a terminal to see why.");
}

private JSONValue api(string method, string path, string body_ = "")
{
	ensureEngine();
	auto r = call(httpPort(), method, path, body_);
	auto j = parseJSON(r.body_);
	if (r.status != 200)
	{
		auto m = "error" in j ? j["error"]["message"].str : "the engine answered HTTP " ~ r.status.to!string;
		throw new UsageException(m);
	}
	return j;
}

private string enc(string s)
{
	import std.uri : encodeComponent;

	return encodeComponent(s);
}

private int engineCmd(Opts o)
{
	if (!o.positional.length)
		throw new UsageException("engine needs run, status, or stop");
	switch (o.positional[0])
	{
	case "run":
		auto port = httpPort();
		if (engineUp())
		{
			writeln("The engine is already running on 127.0.0.1:", port, ".");
			return 0;
		}
		writeln(appName, " engine on 127.0.0.1:", port, ". Press Ctrl+C to stop it.");
		serve(new Engine(port), port);
		return 0;
	case "status":
		if (!engineUp())
		{
			writeln("The engine is not running. `pkghub engine run` starts it; any other command starts it for you.");
			return 1;
		}
		auto j = parseJSON(call(httpPort(), "GET", "/v1/engine").body_);
		if (o.json)
			writeln(j.toPrettyString);
		else
		{
			writefln("%s %s is running (pid %s) on 127.0.0.1:%s.", j["name"].str, j["version"].str, j["pid"], j["port"]);
			writeln("Broker: ", j.text("brokerUrl"), j.flag("brokerStale") ? " (last read failed; showing an older copy)" : "");
			writeln("Catalog: ", j.text("catalogSource"), catalogSourceNote(j.text("catalogSource")));
		}
		return 0;
	case "stop":
		if (!engineUp())
		{
			writeln("The engine is not running.");
			return 0;
		}
		call(httpPort(), "POST", "/v1/engine/stop", "{}");
		writeln("The engine is stopping.");
		return 0;
	default:
		throw new UsageException("engine needs run, status, or stop");
	}
}

private int sync(Opts o)
{
	auto j = api("POST", "/v1/sync", "{}");
	if (o.json)
	{
		writeln(j.toPrettyString);
		return 0;
	}
	if (j.text("brokerFetchedAt").length)
		writeln("Read the broker at ", j.text("brokerFetchedAt"), j.flag("brokerStale") ? " (the last read failed)" : ".");
	else
		writeln("Could not read the broker: ", j.text("brokerError", "no answer"));
	writeln("Catalog source: ", j.text("catalogSource"), ". Unread notifications: ", j["unread"], ".");
	return 0;
}

private int broker(Opts o)
{
	auto j = api("GET", "/v1/broker");
	if (o.json)
	{
		writeln(j.toPrettyString);
		return 0;
	}
	auto b = j.obj("broker");
	writeln("Broker ", b.text("url"));
	if (!b.flag("loaded"))
	{
		writeln("Nothing read yet. Run `pkghub sync`.", b.text("error").length ? " Last error: " ~ b.text("error") : "");
		return 1;
	}
	writeln("Read at ", b.text("fetchedAt"), b.flag("stale") ? " (older copy; the last read failed: " ~ b.text("error") ~ ")" : "");
	auto c = j.obj("counts");
	foreach (k; ["publishers", "subscribers", "subscriptions", "deliveries", "failedDeliveries"])
		writeln(k.leftJustify(18), c[k]);
	return 0;
}

private int feed(Opts o)
{
	auto j = api("GET", "/v1/feed");
	if (o.json)
	{
		writeln(j.toPrettyString);
		return 0;
	}
	auto items = j.arr("items");
	if (!items.length)
		{
			writeln("No releases yet. The broker has not seen a release, or it could not be read (`pkghub broker`).");
			return 0;
		}
	foreach (i; items)
		writeln(i.text("at").leftJustify(26), (i.flag("followed") ? "* " : "  "), i.text("publisher").leftJustify(34), i.text("tag"));
	writeln("\n", items.length, " releases. * marks a publisher you follow.");
	return 0;
}

private int publishers(Opts o)
{
	auto j = api("GET", "/v1/broker/publishers");
	if (o.json)
	{
		writeln(j.toPrettyString);
		return 0;
	}
	auto ps = j.arr("publishers");
	if (!ps.length)
	{
		writeln("The broker lists no publishers yet.");
		return 0;
	}
	foreach (p; ps)
		writeln((p.flag("followed") ? "* " : "  "), p.text("key").leftJustify(34), p.text("signal").leftJustify(8), p.text("lastTag", "-"));
	return 0;
}

private int mine(Opts o)
{
	auto j = api("GET", "/v1/mine");
	if (o.json)
	{
		writeln(j.toPrettyString);
		return 0;
	}
	auto ow = j.arr("owners");
	if (!ow.length)
	{
		writeln("No owners are set, so nothing is \"mine\" yet. `pkghub owners dev-centr AMDphreak` sets them.");
		return 1;
	}
	writeln("Owners: ", ow.map!(v => v.str).join(", "));
	writeln("\nYour repositories subscribe to (", j.arr("subscribesTo").length, "):");
	foreach (e; j.arr("subscribesTo"))
		writeln("  ", e.text("to").leftJustify(30), " <- ", e.text("from").leftJustify(30), e.text("state"));
	writeln("\nSubscribe to your repositories (", j.arr("subscribedBy").length, "):");
	foreach (e; j.arr("subscribedBy"))
		writeln("  ", e.text("from").leftJustify(30), " -> ", e.text("to").leftJustify(30), e.text("state"));
	writeln("\nYour publishers: ", j.arr("publishes").length);
	return 0;
}

private int followCmd(string cmd, Opts o)
{
	auto j = api("POST", "/v1/follows/" ~ (cmd == "follow" ? "add" : "remove"), "{\"key\":" ~ JSONValue(o.positional[0]).toString ~ "}");
	if (o.json)
	{
		writeln(j.toPrettyString);
		return 0;
	}
	if (cmd == "follow")
		writeln(j.flag("changed") ? "Following " : "Already following ", o.positional[0]);
	else
		writeln(j.flag("changed") ? "No longer following " : "Was not following ", o.positional[0]);
	return 0;
}

private int inbox(Opts o)
{
	if (o.all)
		api("POST", "/v1/inbox/read", "{}");
	auto j = api("GET", "/v1/inbox");
	if (o.json)
	{
		writeln(j.toPrettyString);
		return 0;
	}
	auto items = j.arr("items");
	if (!items.length)
	{
		writeln("No notifications. Follow a publisher or set your owners to get them.");
		return 0;
	}
	foreach (i; items)
		writeln(i.flag("read") ? "  " : "* ", i.text("at").leftJustify(26), i.text("title"));
	writeln("\n", j["unread"], " unread. `pkghub inbox --all` marks everything read.");
	return 0;
}

private int owners(Opts o)
{
	if (!o.positional.length)
	{
		auto j = api("GET", "/v1/settings");
		if (o.json)
			writeln(j.toPrettyString);
		else
			writeln("Owners: ", j.arr("owners").length ? j.arr("owners").map!(v => v.str).join(", ") : "(none)");
		return 0;
	}
	JSONValue b = JSONValue.emptyObject;
	b["owners"] = strArray(o.positional);
	auto j = api("POST", "/v1/settings", b.toString);
	writeln("Owners: ", j.arr("owners").map!(v => v.str).join(", "));
	return 0;
}

private int catalog(Opts o)
{
	auto sub = o.positional.length ? o.positional[0] : "list";
	if (sub == "show")
	{
		if (o.positional.length != 2)
			throw new UsageException("catalog show needs one library id");
		auto j = api("GET", "/v1/catalog/libraries/" ~ enc(o.positional[1]));
		if (o.json)
		{
			writeln(j.toPrettyString);
			return 0;
		}
		writeln(j.text("name"), "  (", j.text("id"), ")");
		writeln(j.text("summary"));
		foreach (k; ["repo", "homepage", "license"])
			if (j.text(k).length)
				writeln(k.leftJustify(10), j.text(k));
		if (j.text("latestVersion").length)
			writeln("version".leftJustify(10), j.text("latestVersion"));
		foreach (i; j.arr("install"))
			writeln(("install " ~ i.text("manager")).leftJustify(18), i.text("command"));
		writeln("\nDownloaded libraries open in Library Toolbox: libtoolbox show ", j.text("id"));
		writeln("Link: ", api("GET", "/v1/handoff/" ~ enc(j.text("id"))).text("url"));
		return 0;
	}
	if (sub != "list")
		throw new UsageException("catalog needs list or show");
	auto j = api("GET", "/v1/catalog/libraries?ecosystem=" ~ enc(o.ecosystem) ~ "&collection=" ~ enc(o.collection) ~ "&q=" ~ enc(o.q));
	if (o.json)
	{
		writeln(j.toPrettyString);
		return 0;
	}
	foreach (l; j.arr("libraries"))
		writeln(l.text("id").leftJustify(18), "  ", l.text("summary"));
	auto note = catalogSourceNote(j.text("source"));
	if (note.length)
		writeln("\nCatalog:", note);
	return 0;
}

/// A short remark on where the catalog came from; empty for live data.
private string catalogSourceNote(string source)
{
	if (source == "mock")
		return " bundled sample data (packagehub.dev did not answer and there is no saved copy yet)";
	if (source == "cache")
		return " saved copy (packagehub.dev did not answer)";
	return "";
}

