/* Checks the shared "Why AI agents?" video is played from the app's own files (so it works on networks
   that block YouTube). Run: node tests/test_shared_video.js */
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const root = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
// The shared video is a local MP4 with a cover image, not an embedded YouTube player.
assert.ok(html.includes('<source src="media/ai-healthcare-overview.mp4" type="video/mp4">'), "shared video should be a local MP4");
assert.ok(fs.existsSync(path.join(root, "media/ai-healthcare-overview.mp4")), "shared video file should exist");
assert.ok(fs.existsSync(path.join(root, "media/ai-healthcare-overview-poster.jpg")), "shared video cover image should exist");
assert.ok(!html.includes("youtube-nocookie.com/embed/k60rONKJUDI"), "the shared video's YouTube player should be gone");
// The YouTube link remains as a second option.
assert.ok(html.includes("https://youtu.be/k60rONKJUDI"), "keep the shared video's YouTube link as a fallback");
console.log("shared video tests passed");
