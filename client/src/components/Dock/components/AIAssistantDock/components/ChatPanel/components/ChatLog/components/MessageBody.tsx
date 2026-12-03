/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {ReactNode} from 'react';
import CircularProgress from '@mui/material/CircularProgress';
import {MarkdownRenderer} from '../../../../../../../../MarkdownRenderer';
import {ChatAttachment, ChatMessage, CommandResults} from '../../../../../constants';
import {AttachmentChips} from '../../AttachmentChips/AttachmentChips';
import {ThinkingAccordion} from './ThinkingAccordion';
import {AiLayerChip} from './AiLayerChip';
import {ResultCharts} from './ChatCharts';


type MessageBodyProps = {
    message: ChatMessage;
    isAssistant: boolean;
    isStreaming: boolean;
    /** What follows a reply's code block: its Load Workflow button. */
    renderImportButton: (codeBlock: string) => ReactNode;
    /** What a reply draws in place of a code block (a chart, a command suggestion); undefined keeps the block. */
    renderCodeBlock: (code: string, language: string | undefined) => ReactNode | undefined;
    /** "Plot the command output?" answered: Plot (`plot` true) or Skip. */
    onPlotAnswer: (plot: boolean) => void;
    onPreviewFile: (file: ChatAttachment) => void;
};

/** A message's text: the command a reply is running, or its Markdown (a reply's code blocks with their buttons). */
function MessageText ({message, isAssistant, renderImportButton, renderCodeBlock}: Pick<MessageBodyProps, "message" | "isAssistant" | "renderImportButton" | "renderCodeBlock">) {
    if (isAssistant && message.runningCommand) {
        // Drawn here, not from its Markdown text, so the layer can be a chip; the
        // spinner is the one a reply shows while it loads. A div, not a p: the chip is a div.
        return (
            <div className="chat-log-running">
                Running <b>/{message.runningCommand}</b> on the <AiLayerChip />
                <CircularProgress size={14} className="chat-log-running-spinner" />
            </div>
        );
    }

    if (!message.content) return null;

    return (
        <MarkdownRenderer
            content={message.content}
            disableLoadingDelay
            math
            codeBlockSuffix={isAssistant ? renderImportButton : undefined}
            codeBlockRenderer={isAssistant ? renderCodeBlock : undefined}
        />
    );
}

// A reply's command results whose charts it draws under it: once it's finished, since the text above is still growing.
const withChartsToDraw = (results: CommandResults | undefined, isStreaming: boolean) => (results?.charts && !isStreaming ? results : undefined);

const isStarting = (message: ChatMessage, isStreaming: boolean) => isStreaming && !message.content && !message.thinking;

/**
 * What a finished reply with no text says instead: the model stopped (at its token limit, say) before it got to an
 * answer, or gave an empty one, maybe after thinking. Only shown: the model never reads it back as the AI Buddy's words.
 */
function noAnswerNote (message: ChatMessage, isAssistant: boolean, isStreaming: boolean): string | undefined {
    // Blank lines alone are no answer.
    const hasText = Boolean(message.content.trim() || message.runningCommand);

    if (!isAssistant || isStreaming || hasText) return undefined;

    return message.thinking ? "The model gave no answer, only its thinking." : "The model gave no answer.";
}

/**
 * A message's content: its command results and thinking, its text (or the command it's running), the charts of its
 * command's result once it's finished, the files it sent, and a spinner while it starts.
 */
export function MessageBody ({message, isAssistant, isStreaming, renderImportButton, renderCodeBlock, onPlotAnswer, onPreviewFile}: MessageBodyProps) {
    const results = message.commandResults;
    const chartResults = withChartsToDraw(results, isStreaming);
    const note = noAnswerNote(message, isAssistant, isStreaming);

    return (
        <div className={`chat-log-message ${message.role}`}>
            {results && <ThinkingAccordion thinking={results.shown ?? results.content} isStreaming={false} label={results.label} defaultOpen={false} />}
            {message.thinking && <ThinkingAccordion thinking={message.thinking} isStreaming={isStreaming && !message.content} />}
            <MessageText message={message} isAssistant={isAssistant} renderImportButton={renderImportButton} renderCodeBlock={renderCodeBlock} />
            {note && <p className="chat-log-reply-note">{note}</p>}
            {chartResults && <ResultCharts results={chartResults} onPlotAnswer={onPlotAnswer} />}
            {message.attachments && <AttachmentChips attachments={message.attachments} onPreview={onPreviewFile} />}
            {isStarting(message, isStreaming) && <CircularProgress size={14} />}
        </div>
    );
}
