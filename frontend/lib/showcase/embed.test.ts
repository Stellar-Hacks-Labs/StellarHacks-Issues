import { describe, expect, it } from "vitest";

import { embedOf } from "./embed";

describe("embedOf", () => {
  it("turns every YouTube link shape into the privacy-enhanced player", () => {
    for (const link of [
      "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
      "https://youtu.be/dQw4w9WgXcQ",
      "https://m.youtube.com/watch?v=dQw4w9WgXcQ&t=3s",
      "https://www.youtube.com/embed/dQw4w9WgXcQ",
      "https://www.youtube.com/shorts/dQw4w9WgXcQ",
    ]) {
      const embed = embedOf(link);

      expect(embed?.src).toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1&rel=0");
      expect(embed?.host).toBe("www.youtube-nocookie.com");
    }
  });

  it("asks Vimeo not to track", () => {
    expect(embedOf("https://vimeo.com/123456789")?.src).toBe("https://player.vimeo.com/video/123456789?dnt=1&autoplay=1");
    expect(embedOf("https://player.vimeo.com/video/42")?.id).toBe("42");
  });

  it("never copies anything but a validated id into the frame address", () => {
    expect(embedOf("https://www.youtube.com/watch?v=x%22%20onload=alert(1)")).toBeNull();
    expect(embedOf("https://youtu.be/short")).toBeNull();
    expect(embedOf("https://vimeo.com/abc")).toBeNull();
  });

  it("refuses other hosts, other schemes and junk", () => {
    for (const link of [
      "http://www.youtube.com/watch?v=dQw4w9WgXcQ",
      "https://evil.example/watch?v=dQw4w9WgXcQ",
      "https://youtube.com.evil.example/watch?v=dQw4w9WgXcQ",
      "javascript:alert(1)",
      "https://www.youtube.com/",
      "not a url",
      "",
    ]) {
      expect(embedOf(link)).toBeNull();
    }

    expect(embedOf(null)).toBeNull();
  });
});
