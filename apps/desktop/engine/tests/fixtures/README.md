# Test fixtures

`broker/*.json` is invented data in the shapes the live release broker returns (see the broker's Read API page).
The live broker has no installations yet, so it answers empty lists. `fake-broker.mjs` serves these files at `/api/<name>`
so the smoke test and the screenshots have something to show. Nothing here describes a real repository's state.
