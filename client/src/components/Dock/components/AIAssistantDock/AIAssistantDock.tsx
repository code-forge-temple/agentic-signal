/************************************************************************
 *    Copyright (C) 2025 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {useRef, useState} from 'react';
import {ThemeProvider} from '@mui/material/styles';
import {Sparks} from 'iconoir-react';
import {darkTheme} from '../../../../utils';
import {DockItem} from '../DockItem';
import {ChatPanel} from './components/ChatPanel/ChatPanel';
import './AIAssistantDock.scss';
import {AI_ASSISTANT_TITLE} from './constants';


type AIAssistantDockProps = {
    onLoadWorkflow: (json: string, onError?: (error: string) => void) => void;
    getWorkflowJson: () => string;
};

export const AIAssistantDock = ({onLoadWorkflow, getWorkflowJson}: AIAssistantDockProps) => {
    const [isOpen, setIsOpen] = useState(false);
    const buttonRef = useRef<HTMLDivElement>(null);

    return (
        <ThemeProvider theme={darkTheme}>
            <div className="ai-buddy-dock" ref={buttonRef}>
                <div className="dock-items">
                    <DockItem
                        title={AI_ASSISTANT_TITLE}
                        icon={<Sparks />}
                        onClick={() => setIsOpen(prev => !prev)}
                        ariaLabel={`Toggle ${AI_ASSISTANT_TITLE} chat`}
                    />
                </div>
            </div>
            {isOpen && <ChatPanel anchorRef={buttonRef} onClose={() => setIsOpen(false)} onLoadWorkflow={onLoadWorkflow} getWorkflowJson={getWorkflowJson} />}
        </ThemeProvider>
    );
};
