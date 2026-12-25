/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {describe, expect, it} from "bun:test";
import {mergeVideos, parseFeed, shortTitle, type Video} from "./playlist";


type Entry = {id: string; title?: string; published?: string; short?: boolean};

const entry = ({id, title = "A video", published = "2026-12-01T15:00:00+00:00", short = false}: Entry) => `
 <entry>
  <id>yt:video:${id}</id>
  <yt:videoId>${id}</yt:videoId>
  <title>${title}</title>
  <link rel="alternate" href="https://www.youtube.com/${short ? `shorts/${id}` : `watch?v=${id}`}"/>
  <published>${published}</published>
  <media:group><media:title>${title}</media:title></media:group>
 </entry>`;

const feedOf = (entries: Entry[]) => `<?xml version="1.0"?><feed><title>Agentic Signal</title>${entries.map(entry).join("")}</feed>`;
const video = (id: string, day: string): Video => ({id, title: "A video", published: `${day}T15:00:00+00:00`});

describe("shortTitle", () => {
    it("drops the app's name in front and what follows the bar", () => {
        expect(shortTitle("Agentic Signal: Build AI Agents by Connecting Nodes")).toBe("Build AI Agents by Connecting Nodes");
        expect(shortTitle("RAG: Ask Your Own Documents | Agentic Signal")).toBe("RAG: Ask Your Own Documents");
    });
});

describe("parseFeed", () => {
    it("reads each video, with its title as text", () => {
        const {videos} = parseFeed(feedOf([{id: "E5G377PqBeM", title: "Papers, Trials &amp; Drug Labels &quot;now&quot; | Agentic Signal"}]));

        expect(videos).toEqual([{id: "E5G377PqBeM", title: "Papers, Trials & Drug Labels \"now\"", published: "2026-12-01T15:00:00+00:00"}]);
    });

    it("leaves out Shorts and the 2025 presentation", () => {
        const {videos} = parseFeed(feedOf([{id: "fM-t0tc_Z04", short: true}, {id: "62zk8zE6UJI"}, {id: "-nuTM3RJTlY"}]));

        expect(videos.map(({id}) => id)).toEqual(["-nuTM3RJTlY"]);
    });

    it("counts Shorts towards the feed's limit", () => {
        const shorts = Array.from({length: 14}, (_, i) => ({id: `short-${String(i).padStart(5, "0")}`, short: true}));

        expect(parseFeed(feedOf(shorts)).full).toBe(false);
        expect(parseFeed(feedOf([...shorts, {id: "Yu1zVbYoAzU"}])).full).toBe(true);
    });

    it("finds no videos in a page that isn't a feed", () => {
        expect(parseFeed("<html><title>Sorry...</title></html>").videos).toEqual([]);
    });
});

describe("mergeVideos", () => {
    const saved = [video("saved-newer", "2026-12-10"), video("saved-older", "2026-11-01")];

    it("takes the feed alone while it holds the whole playlist, so a removed video goes", () => {
        const feed = {videos: [video("a", "2026-12-01"), video("b", "2026-12-15")], full: false};

        expect(mergeVideos(feed, saved).map(({id}) => id)).toEqual(["b", "a"]);
    });

    it("keeps the saved videos that a full feed no longer reaches", () => {
        const feed = {videos: [video("b", "2026-12-15"), video("a", "2026-12-01")], full: true};

        expect(mergeVideos(feed, saved).map(({id}) => id)).toEqual(["b", "a", "saved-older"]);
    });

    it("drops a saved video that was left out since", () => {
        const feed = {videos: [video("a", "2026-12-01")], full: true};

        expect(mergeVideos(feed, [video("62zk8zE6UJI", "2025-08-15")]).map(({id}) => id)).toEqual(["a"]);
    });
});
