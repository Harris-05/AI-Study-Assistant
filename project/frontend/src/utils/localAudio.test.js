import test from "node:test";
import assert from "node:assert/strict";
import { isMediaFile } from "./localAudio.js";

test("common audio and video files are accepted", () => {
  for (const name of ["talk.mp3", "TALK.WAV", "lecture 5.m4a", "clip.mp4", "a.b.webm", "x.ogg", "y.opus", "z.aac", "w.flac", "v.mov"]) {
    assert.equal(isMediaFile({ name, type: "" }), true, name);
  }
});

test("a browser-reported audio or video type is accepted whatever the name", () => {
  assert.equal(isMediaFile({ name: "recording", type: "audio/mpeg" }), true);
  assert.equal(isMediaFile({ name: "recording", type: "video/mp4" }), true);
});

test("other files are refused", () => {
  assert.equal(isMediaFile({ name: "notes.pdf", type: "application/pdf" }), false);
  assert.equal(isMediaFile({ name: "image.png", type: "image/png" }), false);
  assert.equal(isMediaFile({ name: "noextension", type: "" }), false);
});

test("a missing file is refused", () => {
  assert.equal(isMediaFile(null), false);
  assert.equal(isMediaFile(undefined), false);
});
