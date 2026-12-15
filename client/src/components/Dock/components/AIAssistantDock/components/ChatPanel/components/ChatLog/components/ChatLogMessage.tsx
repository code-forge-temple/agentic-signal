/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {memo, ReactNode, useCallback} from 'react';
import CircularProgress from '@mui/material/CircularProgress';
import {Import} from 'iconoir-react';
import {sanitizeJsonInput} from '../../../../../../../../nodes/ToolNode/tools/utils/sanitize';
import {ROLE} from '../../../../../../../../../constants';
import {ChatAttachment, ChatMessage, CommandResults} from '../../../../../constants';
import {parseCommandSuggestion} from '../../../../../utils/chatCommands';
import {attachmentsFor} from '../../../../../utils/chatAttachments';
import {CHART_BLOCK_LANGUAGE, hasChartBlock, isChartShown} from '../../../../../utils/chatCharts';
import {findWorkflowJson} from '../../../../../utils/workflowJson';
import {MessageActions} from './MessageActions';
import {MessageBody} from './MessageBody';
import {SuggestionCard} from './SuggestionCard';
import {ChartBlock} from './ChatCharts';


type ChatLogMessageProps = {
    message: ChatMessage;
    index: number;
    isLast: boolean;
    /** A reply or command is running and nothing came after this message: as the last one, it may be streaming. */
    busy: boolean;
    resendDisabled: boolean;
    /** The message after this one, notices aside: it tells what became of this message's suggestion. */
    nextMessage: ChatMessage | undefined;
    commandNames: string[];
    /** On a reply: the files a command it suggests passes on with @attached-files, named on the card. */
    suggestionFiles?: ChatAttachment[];
    onLoadWorkflow: (json: string) => void;
    onDelete: (index: number) => void;
    onShare: (index: number) => void;
    onResend: (index: number) => void;
    onRunSuggestion: (message: string) => void;
    onSkipSuggestion: (index: number) => void;
    onPlotAnswer: (index: number, plot: boolean) => void;
    onPreviewFile: (file: ChatAttachment) => void;
};

const showsResultChart = (results: CommandResults | undefined) => Boolean(results?.charts?.some(chart => isChartShown(chart, results.plot)));

const drawsChart = (message: ChatMessage) => showsResultChart(message.commandResults) || (message.role === ROLE.ASSISTANT && hasChartBlock(message.content));

/**
 * One message in the chat. Memoized, and its props stay the same while the message does: the chat redraws for
 * every streamed chunk and every layer switch, and generated workflows are long code blocks.
 */
export const ChatLogMessage = memo(({
    message,
    index,
    isLast,
    busy,
    resendDisabled,
    nextMessage,
    commandNames,
    suggestionFiles,
    onLoadWorkflow,
    onDelete,
    onShare,
    onResend,
    onRunSuggestion,
    onSkipSuggestion,
    onPlotAnswer,
    onPreviewFile,
}: ChatLogMessageProps) => {
    const isAssistant = message.role === ROLE.ASSISTANT;
    const isStreaming = busy && isLast && isAssistant;
    const suggestionSkipped = message.suggestionSkipped;

    // A reply's `command` block as the suggestion it is: Run and Skip while nothing has been said since,
    // then what became of it. Any other block stays code (undefined).
    const renderSuggestion = useCallback((code: string, language: string | undefined): ReactNode | undefined => {
        const suggestion = parseCommandSuggestion(code, language, commandNames);

        if (!suggestion) return undefined;

        const what = <><b>/{suggestion.command}</b>{suggestion.text && `: ${suggestion.text}`}</>;

        if (suggestionSkipped) return <p className="chat-log-suggestion-done">Skipped {what}</p>;

        if (nextMessage) {
            const ran = nextMessage.role === ROLE.USER && nextMessage.content.trim() === suggestion.message;

            return <p className="chat-log-suggestion-done">{ran ? 'Ran' : 'Suggested'} {what}</p>;
        }

        return (
            <SuggestionCard
                what={what}
                text={suggestion.text}
                files={attachmentsFor(suggestion.message, suggestionFiles ?? [])}
                busy={busy}
                onRun={() => onRunSuggestion(suggestion.message)}
                onSkip={() => onSkipSuggestion(index)}
                onPreviewFile={onPreviewFile}
            />
        );
    }, [commandNames, suggestionFiles, suggestionSkipped, nextMessage, busy, index, onRunSuggestion, onSkipSuggestion, onPreviewFile]);

    const renderCodeBlock = useCallback((code: string, language: string | undefined): ReactNode | undefined =>
        (language?.toLowerCase() === CHART_BLOCK_LANGUAGE ? <ChartBlock code={code} finished={!isStreaming} /> : renderSuggestion(code, language)),
    [isStreaming, renderSuggestion]);

    const renderImportButton = useCallback((codeBlock: string): ReactNode => {
        if (isStreaming) {
            return codeBlock.startsWith('{') ? (
                <div className="import-workflow-btn-placeholder">
                    <CircularProgress size={14} className="chat-log-inline-spinner" />
                </div>
            ) : null;
        }

        const workflowJson = findWorkflowJson(codeBlock);

        if (!workflowJson) return null;

        return (
            <button
                className="import-workflow-btn"
                type="button"
                onClick={() => {
                    try {
                        const sanitized: unknown = sanitizeJsonInput(codeBlock);

                        onLoadWorkflow(JSON.stringify(sanitized, null, 4));
                    } catch {
                        onLoadWorkflow(workflowJson);
                    }
                }}
            >
                <Import width={14} height={14} aria-hidden="true" />
                Load Workflow
            </button>
        );
    }, [isStreaming, onLoadWorkflow]);

    const handleDelete = useCallback(() => onDelete(index), [onDelete, index]);
    const handleShare = useCallback(() => onShare(index), [onShare, index]);
    const handleResend = useCallback(() => onResend(index), [onResend, index]);
    const handlePlotAnswer = useCallback((plot: boolean) => onPlotAnswer(index, plot), [onPlotAnswer, index]);

    return (
        <div className={`chat-log-row ${message.role}${drawsChart(message) ? ' draws-chart' : ''}`}>
            <MessageActions
                onDelete={handleDelete}
                deleteTooltip={busy && isLast ? 'Cancel & delete' : 'Delete message'}
                onShare={handleShare}
                tooltipSide={isAssistant ? 'right' : 'left'}
                onResend={isAssistant ? undefined : handleResend}
                resendDisabled={resendDisabled}
            />
            <MessageBody
                message={message}
                isAssistant={isAssistant}
                isStreaming={isStreaming}
                renderImportButton={renderImportButton}
                renderCodeBlock={renderCodeBlock}
                onPlotAnswer={handlePlotAnswer}
                onPreviewFile={onPreviewFile}
            />
        </div>
    );
});
