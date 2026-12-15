/// Small helpers for reading loosely shaped JSON from the broker and the catalog.
module pkghub.jsonutil;

import std.json;

/// A string field, or `def` when absent or not a string.
string text(JSONValue j, string key, string def = "")
{
	if (j.type != JSONType.object)
		return def;
	auto p = key in j.object;
	if (p is null || p.type != JSONType.string)
		return def;
	return p.str;
}

/// An array field, or an empty array.
JSONValue[] arr(JSONValue j, string key)
{
	if (j.type != JSONType.object)
		return [];
	auto p = key in j.object;
	if (p is null || p.type != JSONType.array)
		return [];
	return p.array;
}

/// A boolean field (accepts 0/1 integers, as the broker's SQLite rows use), or `def`.
bool flag(JSONValue j, string key, bool def = false)
{
	if (j.type != JSONType.object)
		return def;
	auto p = key in j.object;
	if (p is null)
		return def;
	switch (p.type)
	{
	case JSONType.true_:
		return true;
	case JSONType.false_:
		return false;
	case JSONType.integer:
		return p.integer != 0;
	case JSONType.uinteger:
		return p.uinteger != 0;
	default:
		return def;
	}
}

/// An object field, or an empty object.
JSONValue obj(JSONValue j, string key)
{
	if (j.type == JSONType.object)
		if (auto p = key in j.object)
			if (p.type == JSONType.object)
				return *p;
	return JSONValue.emptyObject;
}

/// An integer value whether it was stored signed or unsigned.
long num(JSONValue v)
{
	return v.type == JSONType.uinteger ? cast(long) v.uinteger : v.integer;
}

/// A JSON array built from strings.
JSONValue strArray(string[] a)
{
	JSONValue[] v;
	foreach (s; a)
		v ~= JSONValue(s);
	return JSONValue(v);
}

/// A JSON array built from values (an empty input still gives an array).
JSONValue arrayOf(JSONValue[] a)
{
	return JSONValue(a);
}

unittest
{
	auto j = parseJSON(`{"a":"x","n":1,"b":true,"l":[1,2],"o":{"k":"v"}}`);
	assert(j.text("a") == "x");
	assert(j.text("missing", "d") == "d");
	assert(j.text("n") == "");
	assert(j.flag("n") && j.flag("b") && !j.flag("a"));
	assert(j.arr("l").length == 2);
	assert(j.obj("o").text("k") == "v");
	assert(arrayOf([]).type == JSONType.array);
}
