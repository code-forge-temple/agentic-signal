import {ROLE} from "../../../../constants";
import type {CommandWorkflow} from "../../../../workflows";
import type {ChartData} from "../../../nodes/ChartNode/types/input.types";

/** A file attached in the chat, shaped as an outside app sends one to a command. */
export type ChatAttachment = {
    name: string;
    base64: string;
    mimeType: string;
};

/** A chart a command's result holds, drawn under the reply that answers from it. */
export type ResultChart = {
    data: ChartData;
    /** A plain number array or list of points, which may be just a list: drawn only once the user says Plot. */
    ask: boolean;
    /** The legend's name for a line the data doesn't name: the command, "/stock". */
    lineLabel: string;
};

/** A command's results, which a reply answers from. */
export type CommandResults = {
    /** "Results of /stock": the fold's label. */
    label: string;
    /** What the model reads, as a user message just before the reply: cut to fit its context window when the command ran. */
    content: string;
    /** What the fold shows instead of `content`: a structured result, whole, as indented JSON. */
    shown?: string;
    /** The result's charts, kept whole whatever `content` lost to the cut. */
    charts?: ResultChart[];
    /** "Plot the command output?" answered, for the charts that wait for it: Plot (true) or Skip. It isn't asked again. */
    plot?: boolean;
};

export type ChatMessage = {
    role: typeof ROLE.USER | typeof ROLE.ASSISTANT;
    content: string;
    /**
     * The files a user's message sent, with @attached-files in its text: a copy of those attached when it was sent, so
     * resending it sends the same ones. The model reads them after the text, as a Data Source would put them.
     */
    attachments?: ChatAttachment[];
    /** When the user sent it, in ms: the model reads it as a stamp before the message; the chat doesn't show it. */
    sentAt?: number;
    thinking?: string;
    /**
     * A command's results, which this reply answers from: shown folded away at the top of the reply, their charts
     * under it, and read by the model as a user message just before it.
     */
    commandResults?: CommandResults;
    /**
     * Set while this is a command's status line, "Running /research on the AI Buddy layer…": the chat draws it
     * with that layer as a chip that opens it. `content` holds the same line as text.
     */
    runningCommand?: string;
    /** The user skipped the command this reply suggested (in a `command` block): it shows as skipped, with no Run. */
    suggestionSkipped?: boolean;
};

export const NOTICE_ROLE = "notice";

/** A line in the chat that isn't part of the conversation, never sent to the model: the model was switched here. */
export type ChatNotice = {
    role: typeof NOTICE_ROLE;
    model: string;
    /** The model in use before, so switching straight back removes the line again. */
    previousModel: string;
};

export type ChatEntry = ChatMessage | ChatNotice;

export type ChatInputAttachments = {
    files: ChatAttachment[];
    onAdd: (files: File[]) => void;
    onRemove: (index: number) => void;
    onPreview: (file: ChatAttachment) => void;
    /** Why the files may not reach the model as they are: it can't read images. */
    warning?: string;
};

/** A /command to run from the chat: the message as typed, the workflow, its input text and the files it sends. */
export type CommandCall = {
    message: string;
    workflow: CommandWorkflow;
    text: string;
    attachments?: ChatAttachment[];
};

export const AI_ASSISTANT_TITLE = "AI Buddy";

/**
 * Tagged with the model that produced it: token counts aren't comparable across tokenizers,
 * so a reading is only meaningful while that model stays selected.
 */
export type ContextUsage = {
    model: string;
    promptTokens: number;
    replyTokens: number;
};

export const EMPTY_CONTEXT_USAGE: ContextUsage = {model: "", promptTokens: 0, replyTokens: 0};
