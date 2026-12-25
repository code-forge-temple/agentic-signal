/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

// Browsers can't read YouTube's feed from another site (it sends no CORS header), so the docs home page takes its videos
// from this file. It's in static/ so that the live site serves it too: that copy stands in when YouTube doesn't answer,
// and the scheduled docs build compares with it to tell whether there's anything new.
import fs from "node:fs";
import path from "node:path";
import {mergeVideos, parseFeed, type Video} from "./docs-videos/playlist";


const PLAYLIST_FEED = "https://www.youtube.com/feeds/videos.xml?playlist_id=PLXySTKqM0zUl9EYLgwMufhRi0Eoc2s36R";
const LIVE_COPY = "https://agentic-signal.com/videos.gen.json";
const OUT_FILE = path.resolve(import.meta.dir, "..", "docs/static/videos.gen.json");

async function download (url: string): Promise<string> {
    const response = await fetch(url, {signal: AbortSignal.timeout(20_000)});

    if (!response.ok) throw new Error(`${url} answered ${response.status}`);

    return response.text();
}

async function readPlaylist (saved: Video[]): Promise<Video[]> {
    const feed = parseFeed(await download(PLAYLIST_FEED));

    if (feed.videos.length === 0) throw new Error("YouTube's feed lists no videos");

    return mergeVideos(feed, saved);
}

const readLiveCopy = async () => JSON.parse(await download(LIVE_COPY)) as Video[];

async function generateDocsVideos () {
    const saved = fs.existsSync(OUT_FILE) ? JSON.parse(fs.readFileSync(OUT_FILE, "utf8")) as Video[] : [];
    const warn = (error: unknown) => console.warn(error instanceof Error ? error.message : error);

    const videos = await readPlaylist(saved)
        .catch((error: unknown) => {
            warn(error);

            return readLiveCopy();
        })
        .catch((error: unknown) => {
            warn(error);

            return saved;
        });

    fs.writeFileSync(OUT_FILE, `${JSON.stringify(videos, null, 4)}\n`);
    console.log(`Generated: ${OUT_FILE} (${videos.length} videos)`);
}

await generateDocsVideos();
