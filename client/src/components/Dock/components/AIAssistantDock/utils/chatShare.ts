/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {ROLE} from "../../../../../constants";
import {AI_ASSISTANT_TITLE, ChatEntry, ChatMessage, NOTICE_ROLE} from "../constants";


const MESSAGE_SEPARATOR = "\n\n---\n\n";

function isShared (entry: ChatEntry, inProgress: boolean): entry is ChatMessage {
    if (entry.role === NOTICE_ROLE) return false;

    if (entry.role === ROLE.USER) return true;

    return !inProgress && !entry.runningCommand && entry.content.trim() !== "";
}

// The text only says @attached-files: the line names the files it sent.
const sentFilesLine = ({attachments}: ChatMessage) =>
    (attachments?.length ? `\n\nFiles: ${attachments.map(file => `\`${file.name}\``).join(", ")}` : "");

const sharedMessage = (message: ChatMessage) =>
    `**${message.role === ROLE.USER ? "You" : AI_ASSISTANT_TITLE}:**\n${message.content}${sentFilesLine(message)}`;

/**
 * The conversation up to the message at `index`, as Markdown to paste elsewhere; command results and thinking are left
 * out. `lastInProgress`: the last entry is a reply still coming in.
 */
export function sharedConversation (entries: ChatEntry[], index: number, lastInProgress: boolean): string {
    const lastIndex = entries.length - 1;

    return entries
        .slice(0, index + 1)
        .filter((entry, i): entry is ChatMessage => isShared(entry, lastInProgress && i === lastIndex))
        .map(sharedMessage)
        .join(MESSAGE_SEPARATOR);
}
