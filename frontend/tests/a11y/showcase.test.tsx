import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";

import { ShowcaseGrid } from "../../app/hackathons/[slug]/showcase/grid";
import { DemoVideo } from "../../app/hackathons/[slug]/showcase/demo-video";
import { projects } from "../../lib/showcase/fixtures";
import { assertNoViolations, renderAndCheckA11y } from "./render";

afterEach(cleanup);

const labels = { play: "Play demo", note: "Loads from {host} when you press play.", frame: "Demo", watch: "Watch" };

describe("showcase grid", () => {
  const html = renderToStaticMarkup(<ShowcaseGrid slug="hack" locale="en" projects={projects} highlighted={null} />);

  it("makes no request to a video host before anybody presses play", () => {
    expect(html).not.toContain("<iframe");
    expect(html).not.toContain("<script");
    /* The only mention of a video host is a link the reader may follow. */
    const sources = [...html.matchAll(/\s(?:src|srcset|data-src)="([^"]*)"/g)].map((m) => m[1]);

    expect(sources.every((src) => !/youtube|youtu\.be|vimeo|ytimg/.test(src!))).toBe(true);
    expect(sources).toEqual(["https://cdn.example.org/lantern.png"]);
  });

  it("lazy loads every image", () => {
    for (const tag of html.match(/<img[^>]*>/g) ?? []) {
      expect(tag).toContain('loading="lazy"');
    }
  });

  it("gives every project a labelled article and a share link", () => {
    expect(html.match(/<article/g)).toHaveLength(4);
    expect(html).toContain('href="?project=1#project-1"');
    expect(html).toContain("/hackathons/hack/showcase/card?team=1");
  });

  it("has no serious accessibility violations", async () => {
    assertNoViolations(
      await renderAndCheckA11y(<ShowcaseGrid slug="hack" locale="en" projects={projects} highlighted={1} />),
    );
  });
});

describe("DemoVideo facade", () => {
  const props = {
    src: "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1&rel=0",
    host: "www.youtube-nocookie.com",
    watch: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    poster: null,
    labels,
  };

  it("starts as a button with no frame and says where the video will load from", () => {
    const { container } = render(<DemoVideo {...props} />);

    expect(container.querySelector("iframe")).toBeNull();
    expect(screen.getByRole("button", { name: "Play demo" })).toBeTruthy();
    expect(container.textContent).toContain("Loads from www.youtube-nocookie.com when you press play.");
  });

  it("creates one lazy, sandboxed frame from the privacy host on click", () => {
    const { container } = render(<DemoVideo {...props} />);

    fireEvent.click(screen.getByRole("button", { name: "Play demo" }));

    const frames = container.querySelectorAll("iframe");

    expect(frames).toHaveLength(1);
    expect(frames[0]?.getAttribute("src")).toBe(props.src);
    expect(frames[0]?.getAttribute("loading")).toBe("lazy");
    expect(frames[0]?.getAttribute("sandbox")).not.toContain("allow-top-navigation");
    expect(frames[0]?.getAttribute("title")).toBe("Demo");
  });

  it("has no serious accessibility violations", async () => {
    assertNoViolations(await renderAndCheckA11y(<DemoVideo {...props} />));
  });
});
