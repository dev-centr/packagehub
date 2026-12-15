/// One version truth for `--version`, `/v1/engine`, and About. The primary source is apps/desktop/VERSION;
/// scripts/stamp-version.ps1 writes it from the release tag and points every other manifest at the same value.
module pkghub.version_;

import std.string : strip;

enum string appVersion = import("VERSION").strip;
enum string appName = "PackageHub";
