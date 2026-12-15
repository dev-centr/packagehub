/// Read-only HTTP GET for the broker and the catalog.
/// The engine runs curl (it ships with Windows 10 and later, macOS, and most Linux distributions) so TLS comes
/// from the operating system and the engine carries no TLS library. Tests inject a MockFetcher.
module pkghub.fetch;

import std.string : indexOf, lastIndexOf, strip;

/// The outcome of one GET. `status` is 0 when no HTTP response arrived (DNS, connect, timeout); `error` then says why.
struct FetchResult
{
	int status;
	string body_;
	string error;

	bool ok() const
	{
		return status >= 200 && status < 300;
	}
}

/// Anything that can GET a URL.
interface Fetcher
{
	FetchResult get(string url);
}

private enum string marker = "<<pkghub-http:";

/// GET through curl. Never sends credentials; the broker's public read API needs none.
final class CurlFetcher : Fetcher
{
	string userAgent;

	this(string userAgent = "pkghub")
	{
		this.userAgent = userAgent;
	}

	override FetchResult get(string url)
	{
		import std.process : Config, execute;

		if (url.length < 8 || (url[0 .. 7] != "http://" && url[0 .. 8] != "https://"))
			return FetchResult(0, "", "not a web address: " ~ url);
		string[] cmd = [
			"curl", "-sS", "-L", "--max-time", "15", "--connect-timeout", "8",
			"-A", userAgent, "-H", "Accept: application/json",
			"-w", "\n" ~ marker ~ "%{http_code}>>", url
		];
		try
		{
			auto r = execute(cmd, null, Config.suppressConsole, 16 * 1024 * 1024);
			if (r.status != 0)
				return FetchResult(0, "", curlError(r.output));
			return parseCurlOutput(r.output);
		}
		catch (Exception e)
			return FetchResult(0, "", "could not run curl: " ~ e.msg);
	}
}

/// Split curl's stdout (body, newline, marker, status code) into a result.
FetchResult parseCurlOutput(string output)
{
	auto at = output.lastIndexOf(marker);
	if (at < 0)
		return FetchResult(0, "", "curl gave no status line");
	auto rest = output[at + marker.length .. $];
	auto end = rest.indexOf(">>");
	if (end < 0)
		return FetchResult(0, "", "curl gave a broken status line");
	int code;
	try
	{
		import std.conv : to;

		code = rest[0 .. end].to!int;
	}
	catch (Exception)
		return FetchResult(0, "", "curl gave a bad status code");
	auto body_ = output[0 .. at];
	if (body_.length && body_[$ - 1] == '\n')
		body_ = body_[0 .. $ - 1];
	return FetchResult(code, body_, "");
}

private string curlError(string output)
{
	auto t = output.strip;
	if (!t.length)
		return "curl failed";
	auto nl = t.indexOf('\n');
	return nl < 0 ? t : t[0 .. nl].strip;
}

/// A fetcher that answers from a table, for tests. A missing URL is a 404.
final class MockFetcher : Fetcher
{
	FetchResult[string] answers;
	string[] requested;

	override FetchResult get(string url)
	{
		requested ~= url;
		if (auto p = url in answers)
			return *p;
		return FetchResult(404, "{\"error\":\"not found\"}", "");
	}
}

unittest
{
	auto ok = parseCurlOutput("{\"a\":1}\n<<pkghub-http:200>>");
	assert(ok.ok && ok.body_ == "{\"a\":1}");
	auto nf = parseCurlOutput("oops\n<<pkghub-http:404>>");
	assert(!nf.ok && nf.status == 404);
	assert(parseCurlOutput("nothing").status == 0);
	assert(new MockFetcher().get("http://x/").status == 404);
}
