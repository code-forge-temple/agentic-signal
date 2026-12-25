/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {useState, type KeyboardEvent} from "react";
import clsx from "clsx";
import {NavArrowLeft, NavArrowRight} from "iconoir-react";
import {FIRST_VIDEO, VIDEOS, type Video} from "@site/src/data/videos";
import {VideoDialog} from "../VideoDialog";
import {reachOf} from "./scene";
import {COPIES, useCarousel} from "./useCarousel";
import {VideoCard} from "./VideoCard";
import styles from "./styles.module.css";

const CARDS = Array.from({length: COPIES}, () => VIDEOS).flat();
const WIRES = Array.from({length: 2 * reachOf(VIDEOS.length) + 1}, (_, i) => i);
const ARROW_KEYS: Record<string, number> = {ArrowLeft: -1, ArrowRight: 1};

export function VideoCarousel () {
    const {trackRef, wiresRef, front, show, move} = useCarousel({videoCount: VIDEOS.length, firstVideo: FIRST_VIDEO});
    const [playing, setPlaying] = useState<Video | null>(null);

    const moveByKey = (event: KeyboardEvent<HTMLElement>) => {
        const by = ARROW_KEYS[event.key];

        if (!by) return;

        event.preventDefault();
        // The focused card may scroll out and be hidden, which would drop the focus: the track holds it until the scroll ends.
        event.currentTarget.focus({preventScroll: true});
        move(by);
    };

    return (
        <section className={styles.carousel} aria-label="Videos">
            <svg ref={wiresRef} className={styles.wires} aria-hidden="true">
                {WIRES.map(wire => <path key={wire} />)}
            </svg>
            <div ref={trackRef} className={styles.track} tabIndex={-1} onKeyDown={moveByKey}>
                {CARDS.map((video, index) => (
                    <VideoCard
                        key={index}
                        video={video}
                        isFront={index === front}
                        onOpen={() => index === front ? setPlaying(video) : show(index)}
                    />
                ))}
            </div>
            <button type="button" className={clsx(styles.arrow, styles.previous)} aria-label="Previous video" onClick={() => move(-1)}>
                <NavArrowLeft />
            </button>
            <button type="button" className={clsx(styles.arrow, styles.next)} aria-label="Next video" onClick={() => move(1)}>
                <NavArrowRight />
            </button>
            <p className={styles.caption} aria-live="polite">{CARDS[front].title}</p>
            {playing && <VideoDialog video={playing} onClose={() => setPlaying(null)} />}
        </section>
    );
}
