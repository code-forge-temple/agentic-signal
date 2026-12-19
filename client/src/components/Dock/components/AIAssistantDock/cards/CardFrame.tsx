/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {MouseEvent, ReactNode, useRef} from 'react';
import IconButton from '@mui/material/IconButton';
import Tooltip from '@mui/material/Tooltip';
import {Enlarge} from 'iconoir-react';
import {BaseDialog} from '../../../../BaseDialog';
import {useCardResizeNotice} from './useCardResizeNotice';
import './CardFrame.scss';


type CardFrameProps = {
    label: string;
    /** What the card shows, edge to edge at its top: a chart, a 3D view. */
    visual?: ReactNode;
    /** Fills an Open large dialog. */
    large?: boolean;
    className?: string;
    children: ReactNode;
};

/**
 * A card in the flight card's layout: its picture edge to edge on top, then its title, legend and footer. It tells the
 * chat when its size changes, so the chat can keep to its end.
 */
export function CardFrame ({label, visual, large = false, className, children}: CardFrameProps) {
    const ref = useRef<HTMLElement>(null);
    const classes = ['chat-card', large && 'chat-card-large', className].filter(Boolean).join(' ');

    useCardResizeNotice(ref);

    return (
        <section ref={ref} className={classes} aria-label={label}>
            {visual && <div className="chat-card-visual">{visual}</div>}
            <div className="chat-card-body">{children}</div>
        </section>
    );
}

/** The card's name, and a muted line about it. */
export function CardHeading ({title, about, children}: {title?: string; about?: string; children?: ReactNode}) {
    return (
        <div className="chat-card-heading">
            {title && <span className="chat-card-title">{title}</span>}
            {about && <span className="chat-card-muted">{about}</span>}
            {children}
        </div>
    );
}

/** A muted line on the left (how to use it, what it is), and where it comes from on the right. */
export function CardFooter ({left, right}: {left?: ReactNode; right?: ReactNode}) {
    return (
        <div className="chat-card-footer">
            <span>{left}</span>
            <span>{right}</span>
        </div>
    );
}

/** Buttons over the card's picture, at its top right. */
export const CardControls = ({children}: {children: ReactNode}) => <div className="chat-card-controls">{children}</div>;

export function OpenLargeButton ({onClick}: {onClick: () => void}) {
    return (
        <Tooltip title="Open large">
            <IconButton size="small" aria-label="Open large" onClick={onClick}><Enlarge /></IconButton>
        </Tooltip>
    );
}

// The dialog is on a portal, but React passes its events on through the card to the chat panel, where a mousedown
// would drag the panel along with the dialog.
const keepFromPanel = (event: MouseEvent) => event.stopPropagation();

/** A card opened large, in a dialog that can be maximized. */
export function CardDialog ({title, onClose, children}: {title: string; onClose: () => void; children: ReactNode}) {
    return (
        <div onMouseDown={keepFromPanel}>
            <BaseDialog open onClose={onClose} title={title} maxWidth="lg">
                {children}
            </BaseDialog>
        </div>
    );
}
