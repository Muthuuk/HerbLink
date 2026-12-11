/* Checks the guided-tour video is played from the app's own files (so it works on networks that block YouTube).
   Run: node tests/test_tour_video.js */
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const root = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
// Both videos (the tour and the shared "Why AI agents?" video) use <video> tags pointing at files
// inside the app, not YouTube players.
const sources = [...html.matchAll(/<source src="([^"]+)" type="video\/mp4">/g)].map((m) => m[1]);
assert.strictEqual(sources.length, 2, "index.html should contain two <video> MP4 sources");
sources.forEach((s) => {
  assert.ok(!/^https?:/.test(s), "videos should be local files, not external links: " + s);
  assert.ok(fs.existsSync(path.join(root, s)), "video file should exist: " + s);
});
const posters = [...html.matchAll(/poster="([^"]+)"/g)].map((m) => m[1]);
assert.strictEqual(posters.length, 2, "each video should have a cover image");
posters.forEach((p) => assert.ok(fs.existsSync(path.join(root, p)), "poster image should exist: " + p));
assert.ok(!html.includes("youtube-nocookie.com/embed"), "no embedded YouTube players should remain");
// The YouTube link remains as a second option.
assert.ok(html.includes("https://youtu.be/d29ei6cZndI"), "keep the tour's YouTube link as a fallback");
assert.ok(html.includes("https://youtu.be/k60rONKJUDI"), "keep the shared video's YouTube link as a fallback");
console.log("tour video tests passed");
