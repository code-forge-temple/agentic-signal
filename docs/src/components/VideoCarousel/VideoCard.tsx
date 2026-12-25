/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {useCallback, useState, type MouseEvent} from "react";
import clsx from "clsx";
import {PlaySolid} from "iconoir-react";
import {thumbnailUrl, watchUrl, type Video} from "@site/src/data/videos";
import {opensNewTab} from "../VideoDialog";
import styles from "./styles.module.css";

type VideoCardProps = {
    video: Video;
    isFront: boolean;
    onOpen: () => void;
};

export function VideoCard ({video, isFront, onOpen}: VideoCardProps) {
    const [loading, setLoading] = useState(true);
    const stopLoading = () => setLoading(false);

    // A thumbnail that arrived before React took over the page, as a cached one does, never calls onLoad.
    const checkLoaded = useCallback((image: HTMLImageElement | null) => {
        if (image?.complete) setLoading(false);
    }, []);

    const open = (event: MouseEvent) => {
        if (opensNewTab(event)) return;

        event.preventDefault();
        onOpen();
    };

    return (
        <div className={styles.slot}>
            <a
                data-card
                className={clsx(styles.card, isFront && styles.front)}
                href={watchUrl(video)}
                aria-label={`Play: ${video.title}`}
                aria-hidden={!isFront}
                tabIndex={isFront ? 0 : -1}
                draggable={false}
                onClick={open}
            >
                <span className={styles.nodeBar}>
                    <span className={styles.nodeIcon}><PlaySolid width={18} height={18} /></span>
                    <span className={styles.nodeTitle}>{video.title}</span>
                </span>
                <span className={styles.picture}>
                    <img
                        ref={checkLoaded}
                        src={thumbnailUrl(video, "maxresdefault")}
                        alt=""
                        draggable={false}
                        onLoad={stopLoading}
                        onError={stopLoading}
                    />
                    {loading && <span className={styles.spinner} />}
                    <span className={styles.play}><PlaySolid width={26} height={26} /></span>
                </span>
            </a>
        </div>
    );
}
