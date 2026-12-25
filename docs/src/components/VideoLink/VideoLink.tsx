/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {useState, type MouseEvent} from "react";
import {PlaySolid} from "iconoir-react";
import {thumbnailUrl, VIDEOS, watchUrl} from "@site/src/data/videos";
import {opensNewTab, VideoDialog} from "../VideoDialog";
import styles from "./styles.module.css";

type VideoLinkProps = {
    /** A video that isn't in the playlist yet shows no link until the docs are built with it there. */
    id: string;
    /** Where to start, as YouTube's chapters write it: "1:27". */
    at: string;
};

const toSeconds = (time: string) => time.split(":").reduce((total, part) => total * 60 + Number(part), 0);

export function VideoLink ({id, at}: VideoLinkProps) {
    const [playing, setPlaying] = useState(false);
    const video = VIDEOS.find(candidate => candidate.id === id);

    if (!video) return null;

    const startSeconds = toSeconds(at);

    const play = (event: MouseEvent) => {
        if (opensNewTab(event)) return;

        event.preventDefault();
        setPlaying(true);
    };

    return (
        <>
            <a className={styles.link} href={watchUrl(video, startSeconds)} onClick={play}>
                <span className={styles.picture}>
                    <img src={thumbnailUrl(video, "mqdefault")} alt="" loading="lazy" />
                    <span className={styles.play}><PlaySolid width={16} height={16} /></span>
                </span>
                <span>
                    <strong>See it in a video</strong>
                    <span className={styles.title}>{video.title}, from {at}</span>
                </span>
            </a>
            {playing && <VideoDialog video={video} startSeconds={startSeconds} onClose={() => setPlaying(false)} />}
        </>
    );
}
