/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import savedVideos from "@site/static/videos.gen.json";

export type Video = {
    id: string;
    title: string;
};

/** Newest first. */
export const VIDEOS: Video[] = savedVideos;

const TOUR = "Yu1zVbYoAzU";

/** The tour of the app opens the carousel, as a visitor's first video; the newest one is next. */
export const FIRST_VIDEO = Math.max(0, VIDEOS.findIndex(({id}) => id === TOUR));

export const watchUrl = ({id}: Video, startSeconds = 0) => `https://www.youtube.com/watch?v=${id}${startSeconds ? `&t=${startSeconds}s` : ""}`;

export const thumbnailUrl = ({id}: Video, size: "maxresdefault" | "mqdefault") => `https://i.ytimg.com/vi/${id}/${size}.jpg`;
