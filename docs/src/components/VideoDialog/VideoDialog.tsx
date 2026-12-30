/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {useEffect, useRef, type MouseEvent} from "react";
import {Xmark} from "iconoir-react";
import type {Video} from "@site/src/data/videos";
import styles from "./styles.module.css";

type VideoDialogProps = {
    video: Video;
    startSeconds?: number;
    onClose: () => void;
};

export function VideoDialog ({video, startSeconds = 0, onClose}: VideoDialogProps) {
    const dialogRef = useRef<HTMLDialogElement>(null);

    useEffect(() => {
        const dialog = dialogRef.current;

        dialog?.showModal();

        return () => dialog?.close();
    }, []);

    // Through the dialog, not onClose: closing it puts the focus back on what opened it, then calls onClose.
    const close = () => dialogRef.current?.close();

    // The dialog's content fills it, so only a click on the backdrop has the dialog itself as its target.
    const closeFromBackdrop = (event: MouseEvent) => {
        if (event.target === event.currentTarget) close();
    };

    // No autoplay: YouTube counts a view only when the visitor presses its own play button. Not youtube-nocookie.com
    // either: its player leaves out the end screen.
    return (
        <dialog ref={dialogRef} className={styles.dialog} aria-label={video.title} onClose={onClose} onClick={closeFromBackdrop}>
            <div className={styles.bar}>
                <span>{video.title}</span>
                <button type="button" className={styles.close} aria-label="Close" onClick={close}><Xmark /></button>
            </div>
            <iframe
                className={styles.player}
                src={`https://www.youtube.com/embed/${video.id}?start=${startSeconds}`}
                title={video.title}
                allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
                referrerPolicy="strict-origin-when-cross-origin"
                allowFullScreen
            />
        </dialog>
    );
}
