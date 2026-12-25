/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

export type Video = {
    id: string;
    title: string;
    /** ISO 8601 with an offset, as YouTube gives it: "2026-12-15T15:00:28+00:00". */
    published: string;
};

type Feed = {
    videos: Video[];
    /** The feed stops at 15 entries, Shorts included: when it's full, older videos may be missing from it. */
    full: boolean;
};

const FEED_LIMIT = 15;

/** In the playlist, but not for the docs. */
const LEFT_OUT = new Set([
    "62zk8zE6UJI", // the 2025 presentation: it shows the old interface
]);

const ENTITIES: Record<string, string> = {"&lt;": "<", "&gt;": ">", "&quot;": "\"", "&#39;": "'", "&amp;": "&"};

const decode = (text: string) => text.replace(/&(?:lt|gt|quot|#39|amp);/g, entity => ENTITIES[entity]);

/** "Agentic Signal: Build AI Agents | Open Source" → "Build AI Agents". */
export const shortTitle = (title: string) => title.split(" | ")[0].replace(/^Agentic Signal:\s*/, "").trim();

function readEntry (entry: string): Video | null {
    const id = /<yt:videoId>([\w-]{11})<\/yt:videoId>/.exec(entry)?.[1];
    const title = /<title>([^<]+)<\/title>/.exec(entry)?.[1];
    const published = /<published>([^<]+)<\/published>/.exec(entry)?.[1];

    if (!id || !title || !published) return null;

    const isShort = entry.includes(`youtube.com/shorts/${id}`);

    return isShort || LEFT_OUT.has(id) ? null : {id, title: shortTitle(decode(title)), published};
}

export function parseFeed (xml: string): Feed {
    const entries = xml.split("<entry>").slice(1);

    return {
        videos: entries.map(readEntry).filter(video => video !== null),
        full: entries.length >= FEED_LIMIT,
    };
}

const time = (video: Video) => Date.parse(video.published);

/** The feed's videos, newest first. A full feed is followed by the saved videos older than all of its own. */
export function mergeVideos (feed: Feed, saved: Video[]): Video[] {
    const oldest = Math.min(...feed.videos.map(time));
    const older = feed.full ? saved.filter(video => time(video) < oldest && !LEFT_OUT.has(video.id)) : [];

    return [...feed.videos, ...older].sort((a, b) => time(b) - time(a));
}
