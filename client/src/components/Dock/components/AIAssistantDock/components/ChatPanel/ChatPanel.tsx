/************************************************************************
 *    Copyright (C) 2025 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {useState, useCallback, useMemo, RefObject} from 'react';
import {createPortal} from 'react-dom';
import {ChatHeader} from './components/ChatHeader/ChatHeader';
import {ChatLog} from './components/ChatLog/ChatLog';
import {ChatInput} from './components/ChatInput/ChatInput';
import './ChatPanel.scss';
import {buildSystemPrompt} from '../../../../../../services/buildSystemPrompt';
import {DRAG_CANCEL_SELECTOR, ROLE} from '../../../../../../constants';
import {ChatAttachment, ChatEntry, CommandCall, EMPTY_CONTEXT_USAGE} from '../../constants';
import {LlmSettingsDialog} from './components/ChatHeader/components/LlmSettingsDialog';
import {useLlmSettings} from '../../hooks/useLlmSettings';
import {getModelSettings} from '../../utils/llmSettings';
import {contextWindowWarning, minimumContextWindow, resolveContextLimit} from '../../utils/modelContext';
import {withModelSwitch} from '../../utils/modelSwitch';
import {useSnackbar} from 'notistack';
import {useCommandWorkflows} from '../../../../../../hooks/useCommandWorkflows';
import {chatCommandsPrompt, MESSAGE_TIME_NOTE, NO_SENT_FILES_TEXT, submitAction, SubmitAction} from '../../utils/chatCommands';
import {latestSentFiles} from '../../utils/chatAttachments';
import {historyBefore, importFailureMessage, usedTokens, withCurrentWorkflow, withPlotAnswer, withSuggestionSkipped} from '../../utils/chatEntries';
import {chatChartsPrompt} from '../../utils/chatCharts';
import {chatModelsPrompt} from '../../utils/chatModels';
import {useOllamaModels} from '../../../../../../stores/ollamaModels';
import {useChatModel} from '../../hooks/useChatModel';
import {useChatConversation} from '../../hooks/useChatConversation';
import {useChatCommand} from '../../hooks/useChatCommand';
import {useChatAttachments} from '../../hooks/useChatAttachments';
import {AttachmentPreviewDialog} from './components/AttachmentPreviewDialog/AttachmentPreviewDialog';
import {PanelResizeEdge} from './components/PanelResizeEdge/PanelResizeEdge';
import {usePanelDock} from '../../hooks/usePanelDock';
import {DockSide} from '../../utils/panelDock';


type ChatPanelProps = {
    anchorRef: RefObject<HTMLElement | null>;
    onClose: () => void;
    onLoadWorkflow: (json: string, onError?: (error: string) => void) => void;
    getWorkflowJson: () => string;
};

type PanelLook = {minimized: boolean; filesOver: boolean; dockedSide: DockSide | null};

const panelClassName = ({minimized, filesOver, dockedSide}: PanelLook) => [
    'chat-panel',
    minimized && 'minimized',
    filesOver && 'files-over',
    dockedSide && `docked docked-${dockedSide}`,
].filter(Boolean).join(' ');

export const ChatPanel = ({anchorRef, onClose, onLoadWorkflow, getWorkflowJson}: ChatPanelProps) => {
    const {enqueueSnackbar} = useSnackbar();
    const [isMinimized, setIsMinimized] = useState(false);
    // Docked, it covers nothing, so it has no minimize.
    const expand = useCallback(() => setIsMinimized(false), []);
    const dock = usePanelDock({anchorRef, cancelSelector: DRAG_CANCEL_SELECTOR, onDock: expand});
    const minimized = isMinimized && !dock.dockedSide;
    const [settingsOpen, setSettingsOpen] = useState(false);
    const {settingsMap, contextMap} = useLlmSettings();
    const {selectedModel, models, isFetchingModels, chooseModel} = useChatModel();
    const conversation = useChatConversation({model: selectedModel, settingsMap});
    const {messages, setMessages, isLoading, setIsLoading, contextUsage, setContextUsage, streamReply, stopReply, dropBuffered} = conversation;
    const {runCommand, stopCommand} = useChatCommand({model: selectedModel, settingsMap, contextMap, conversation});
    const commandWorkflows = useCommandWorkflows();
    const files = useChatAttachments(selectedModel, expand);
    // What the instructions and a reply need, measured on the instructions themselves (they grow with every
    // node and tool), charts section included: shown in the tip, and checked against the selected model's window.
    const minimumContext = useMemo(() => minimumContextWindow(buildSystemPrompt() + chatChartsPrompt()), []);
    const chatCommands = useMemo(() => commandWorkflows.map(w => ({value: `/${w.command}`, description: w.description})), [commandWorkflows]);

    const warn = useCallback((warning: string) => enqueueSnackbar(warning, {variant: 'warning'}), [enqueueSnackbar]);

    const respond = useCallback(async (entries: ChatEntry[]) => {
        setMessages(entries);

        const commandsSection = commandWorkflows.length > 0 ? chatCommandsPrompt(commandWorkflows) : '';
        // Read as the message goes, so a model pulled or deleted, or a vision correction, counts from the next one.
        const modelsSection = chatModelsPrompt(useOllamaModels.getState().modelDetails);

        await streamReply(entries, buildSystemPrompt() + commandsSection + modelsSection + chatChartsPrompt() + MESSAGE_TIME_NOTE);
    }, [commandWorkflows, streamReply, setMessages]);

    const handleSend = useCallback(async (text: string, files?: ChatAttachment[]) => {
        if (!text || !selectedModel || isLoading) return;

        await respond([...messages, {role: ROLE.USER, content: withCurrentWorkflow(text, getWorkflowJson), sentAt: Date.now(), ...(files ? {attachments: files} : {})}]);
    }, [messages, selectedModel, isLoading, getWorkflowJson, respond]);

    // `history`: what comes before the message, the whole chat or less when a message is resent.
    const handleCommand = useCallback((call: CommandCall, history: ChatEntry[] = messages) => {
        if (selectedModel && !isLoading) void runCommand(call, history);
    }, [messages, selectedModel, isLoading, runCommand]);

    const perform = useCallback((text: string, action: SubmitAction): boolean => {
        if (action.kind === 'refuse') warn(action.warning);
        else if (action.kind === 'send') void handleSend(text, action.files);
        else handleCommand(action.call);

        return action.kind !== 'refuse';
    }, [warn, handleSend, handleCommand]);

    const handleSubmit = useCallback((text: string) => perform(text, submitAction(text, files.attachments, commandWorkflows)), [perform, files.attachments, commandWorkflows]);

    // Running a command the AI Buddy suggested: as if the user had typed it, so it's their message in the chat. Its
    // @attached-files passes on the files the conversation is about, whatever is attached now.
    const handleRunSuggestion = useCallback((message: string) => {
        if (!isLoading) perform(message, submitAction(message, latestSentFiles(messages) ?? [], commandWorkflows, NO_SENT_FILES_TEXT));
    }, [isLoading, perform, messages, commandWorkflows]);

    const handleResendMessage = useCallback((index: number) => {
        const message = messages[index];

        if (message?.role !== ROLE.USER || !selectedModel || isLoading) return;

        // With the files it sent then, whatever is attached now.
        const action = submitAction(message.content, message.attachments ?? [], commandWorkflows);

        if (action.kind === 'refuse') {
            warn(action.warning);

            return;
        }

        const history = historyBefore(messages, index, selectedModel);

        // The old count would read high until the new reply measures it.
        setContextUsage(EMPTY_CONTEXT_USAGE);

        if (action.kind === 'command') handleCommand(action.call, history);
        else void respond([...history, {...message, sentAt: Date.now()}]);
    }, [messages, selectedModel, isLoading, commandWorkflows, warn, setContextUsage, handleCommand, respond]);

    const handleSkipSuggestion = useCallback((index: number) => setMessages(prev => withSuggestionSkipped(prev, index)), [setMessages]);
    const handlePlotAnswer = useCallback((index: number, plot: boolean) => setMessages(prev => withPlotAnswer(prev, index, plot)), [setMessages]);

    const handleDeleteMessage = useCallback((index: number) => {
        // The reply still streaming stops, and so does the run of a command whose status line it is.
        if (isLoading && index === messages.length - 1 && messages[index]?.role === ROLE.ASSISTANT) {
            stopReply();
            setIsLoading(false);
            stopCommand();
        }

        // Before the state update, so a buffered chunk can't land in the gap and repaint
        // the message that is being removed.
        dropBuffered();

        setMessages(prev => prev.filter((_, i) => i !== index));

        // The old count would now read high, and nothing re-measures until the next send.
        setContextUsage(EMPTY_CONTEXT_USAGE);
    }, [messages, isLoading, stopReply, setIsLoading, stopCommand, dropBuffered, setMessages, setContextUsage]);

    const handleModelChange = useCallback((model: string) => {
        chooseModel(model);
        setMessages(prev => withModelSwitch(prev, model, selectedModel));
    }, [chooseModel, setMessages, selectedModel]);

    const handleClose = useCallback(() => {
        if (isLoading) stopReply();

        stopCommand();
        onClose();
    }, [isLoading, stopReply, stopCommand, onClose]);

    // Into whichever layer is shown when the button is pressed; the AI Buddy layer offers a new layer instead.
    const handleImportWorkflow = useCallback((json: string) => {
        onLoadWorkflow(json, (error: string) => {
            void handleSend(importFailureMessage(error));
        });
    }, [onLoadWorkflow, handleSend]);

    const resolvedContext = resolveContextLimit(selectedModel, getModelSettings(settingsMap, selectedModel), contextMap[selectedModel]);
    const contextWarning = contextWindowWarning(selectedModel, resolvedContext, minimumContext);

    // Rendered into the body: the toolbar around the AI Buddy's button is placed with a transform, and a fixed panel
    // inside it would be placed from the toolbar's corner instead of the window's.
    return (
        <>
            {createPortal(<>
                {dock.previewSide && <div className={`chat-panel-dock-preview ${dock.previewSide}`} style={{width: dock.width}} />}
                <div
                    ref={dock.ref}
                    className={panelClassName({minimized, filesOver: files.drop.isOver, dockedSide: dock.dockedSide})}
                    style={{width: dock.width}}
                    onMouseDown={dock.onMouseDown}
                    {...files.drop.dropHandlers}
                >
                    <ChatHeader
                        selectedModel={selectedModel}
                        onModelChange={handleModelChange}
                        models={models}
                        isFetchingModels={isFetchingModels}
                        // A reply or command in flight keeps the model it started with; a switch then would land mid-reply.
                        isModelLocked={isLoading}
                        contextWarning={contextWarning}
                        onClose={handleClose}
                        onMinimize={dock.dockedSide ? undefined : () => setIsMinimized(prev => !prev)}
                        isMinimized={minimized}
                        onDragHandleMouseDown={dock.onMouseDown}
                        onOpenSettings={() => setSettingsOpen(true)}
                    />

                    {!minimized && (
                        <ChatLog
                            messages={messages}
                            minimumContext={minimumContext}
                            isLoading={isLoading}
                            onLoadWorkflow={handleImportWorkflow}
                            onDeleteMessage={handleDeleteMessage}
                            onResendMessage={handleResendMessage}
                            commands={commandWorkflows}
                            onRunSuggestion={handleRunSuggestion}
                            onSkipSuggestion={handleSkipSuggestion}
                            onPlotAnswer={handlePlotAnswer}
                            onPreviewFile={files.preview.show}
                        />
                    )}

                    {!minimized && (
                        <ChatInput
                            onSend={handleSubmit}
                            commands={chatCommands}
                            disabled={!selectedModel || isLoading}
                            panelPosition={dock.position}
                            contextGauge={{
                                usedTokens: usedTokens(contextUsage, selectedModel),
                                contextLimit: resolvedContext.limit,
                                limitSource: resolvedContext.source,
                                hasModel: !!selectedModel,
                            }}
                            attachments={files.input}
                        />
                    )}

                    <PanelResizeEdge panelRef={dock.ref} dockedSide={dock.dockedSide} />
                </div>
            </>, document.body)}

            {/*
              * Sibling of the panel, not a child: React events bubble through the React tree
              * even though the dialog is portaled out of the panel in the DOM, so nesting it
              * would feed its mousedowns to the panel's drag handler and drag the chat box
              * around whenever the dialog is dragged.
              */}
            <LlmSettingsDialog
                open={settingsOpen}
                model={selectedModel}
                onClose={() => setSettingsOpen(false)}
            />
            <AttachmentPreviewDialog file={files.preview.file} onClose={files.preview.close} />
        </>
    );
};
