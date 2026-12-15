/// Where the engine keeps its state, which port it listens on, and which services it reads.
module pkghub.paths;

import std.conv : to;
import std.path : buildPath;
import std.process : environment;
import std.string : strip;

/// Default loopback port of the engine's HTTP API (Library Toolbox uses 17380).
enum ushort defaultPort = 17390;

/// Name of the header every mutating request must carry.
enum string clientHeader = "X-PackageHub-Client";

/// Directory for settings, follows, notifications, and the offline cache.
string stateDir()
{
	auto o = environment.get("PKGHUB_STATE_DIR", "");
	if (o.length)
		return o;
	version (Windows)
	{
		auto base = environment.get("LOCALAPPDATA", "");
		if (!base.length)
			base = buildPath(environment.get("USERPROFILE", "."), "AppData", "Local");
		return buildPath(base, "DevCentr", "PackageHub");
	}
	else
	{
		auto x = environment.get("XDG_STATE_HOME", "");
		if (x.length)
			return buildPath(x, "packagehub");
		return buildPath(environment.get("HOME", "."), ".local", "state", "packagehub");
	}
}

/// HTTP port; `PKGHUB_HTTP_PORT` overrides. 0 is not allowed (the desktop needs a known port).
ushort httpPort()
{
	auto v = environment.get("PKGHUB_HTTP_PORT", "");
	if (v.length)
	{
		try
		{
			auto p = v.to!ushort;
			if (p != 0)
				return p;
		}
		catch (Exception)
		{
		}
	}
	return defaultPort;
}

private string trimSlash(string s)
{
	s = s.strip;
	while (s.length && s[$ - 1] == '/')
		s = s[0 .. $ - 1];
	return s;
}

/// Release broker base URL (read-only API). `PKGHUB_BROKER_URL` overrides it, for tests and self-hosted brokers.
string brokerUrl()
{
	return trimSlash(environment.get("PKGHUB_BROKER_URL", "https://broker.packagehub.dev"));
}

/// Catalog API base URL (the spec is apps/docs catalog-api). `PKGHUB_CATALOG_URL` overrides it.
string catalogUrl()
{
	return trimSlash(environment.get("PKGHUB_CATALOG_URL", "https://packagehub.dev/api/catalog/v1"));
}

/// Minutes between background refreshes while the engine runs; `PKGHUB_POLL_MINUTES` overrides the saved setting.
int pollMinutesOverride()
{
	try
		return environment.get("PKGHUB_POLL_MINUTES", "0").to!int;
	catch (Exception)
		return 0;
}
