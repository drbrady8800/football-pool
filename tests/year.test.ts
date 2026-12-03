import test from "node:test";
import assert from "node:assert/strict";
import { parseYear, resolveYear, selectableSeasons, withYear, YEAR_STORAGE_KEY } from "@/lib/year";

test("parseYear accepts whole years from 2024 to the current year", () => {
  assert.equal(parseYear("2024", 2026), 2024);
  assert.equal(parseYear("2026", 2026), 2026);
  assert.equal(parseYear("2025", 2026), 2025);
  assert.equal(parseYear("2099", 2099), 2099);
});

test("parseYear rejects everything else", () => {
  for (const raw of ["abc", "2023", "2025.5", " 2025", "2025 ", "", "1999", "2027", "+2025", "2025e0", null, undefined]) {
    assert.equal(parseYear(raw, 2026), null, String(raw));
  }
});

test("resolveYear: URL beats stored", () => {
  assert.deepEqual(resolveYear("2025", "2024", 2026), { year: 2025, fixUrl: false });
});
test("resolveYear: invalid URL falls to stored", () => {
  assert.deepEqual(resolveYear("abc", "2024", 2026), { year: 2024, fixUrl: true });
  assert.deepEqual(resolveYear(null, "2025", 2026), { year: 2025, fixUrl: true });
});
test("resolveYear: invalid stored falls to current", () => {
  assert.deepEqual(resolveYear(null, "1999", 2026), { year: 2026, fixUrl: false });
  assert.deepEqual(resolveYear("1999", null, 2026), { year: 2026, fixUrl: false });
});
test("resolveYear: stored equal to current needs no URL fix", () => {
  assert.deepEqual(resolveYear(null, "2026", 2026), { year: 2026, fixUrl: false });
});

test("withYear adds, keeps query and hash, replaces without duplicating", () => {
  assert.equal(withYear("/games", 2024), "/games?year=2024");
  assert.equal(withYear("/leaderboard/abc?tab=x#history", 2024), "/leaderboard/abc?tab=x&year=2024#history");
  assert.equal(withYear("/games?year=2025", 2024), "/games?year=2024");
  assert.equal(withYear("/games?year=2025&a=1&year=2023", 2024), "/games?year=2024&a=1");
  assert.equal(withYear("/", 2024), "/?year=2024");
  assert.equal(withYear("/sign-in?redirect_url=%2Fgames%3Fyear%3D2025", 2024), "/sign-in?redirect_url=%2Fgames%3Fyear%3D2025&year=2024");
});
test("withYear leaves other hrefs alone", () => {
  for (const h of ["//evil.com", "/\\evil.com", "https://x.com/a", "mailto:a@b.c", "#top", "games", ""]) {
    assert.equal(withYear(h, 2024), h);
  }
});
test("storage key", () => assert.equal(YEAR_STORAGE_KEY, "fp:year"));

test("extra seasons are valid only when listed", () => {
  assert.equal(parseYear("2099", 2026), null);
  assert.equal(parseYear("2099", 2026, [2099]), 2099);
  assert.equal(parseYear("2098", 2026, [2099]), null);
  assert.deepEqual(resolveYear("2099", null, 2026), { year: 2026, fixUrl: false });
  assert.deepEqual(resolveYear("2099", null, 2026, [2099]), { year: 2099, fixUrl: false });
  assert.deepEqual(resolveYear(null, "2099", 2026, [2099]), { year: 2099, fixUrl: true });
});

test("realYear bounds the real range when the current season is an extra", () => {
  assert.equal(parseYear("2050", 2099, [2099], 2026), null);
  assert.equal(parseYear("2099", 2099, [2099], 2026), 2099);
  assert.equal(parseYear("2026", 2099, [2099], 2026), 2026);
});

test("selectableSeasons lists configured seasons newest first, always with the current year", () => {
  assert.deepEqual(selectableSeasons([2024, 2025, 2026], 2026), [2026, 2025, 2024]);
  assert.deepEqual(selectableSeasons([2024, 2025, 2027], 2026), [2026, 2025, 2024]);
  assert.deepEqual(selectableSeasons([2025, 2025], 2025), [2025]);
  assert.deepEqual(selectableSeasons([2019, 2025], 2025), [2025]);
});
