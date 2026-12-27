/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

// @vitest-environment jsdom

import {cleanup, fireEvent, render, screen, within} from '@testing-library/react';
import {useState} from 'react';
import {afterEach, beforeEach, describe, expect, it} from 'vitest';
import {AgentTabs} from './AgentTabs';
import {useAgents} from '../hooks/useAgents';
import {AgentSettings, defaultAgentSettings, defaultLlmProcessNodeData, LlmProcessNodeData} from '../types/workflow';
import {useOllamaModels} from '../../../../stores/ollamaModels';


const MODELS = ['planner:4b', 'reader:1b'];

let saved: (AgentSettings | null)[];

const settings = (agent: Partial<AgentSettings> | null): AgentSettings | null => agent && {...defaultAgentSettings, ...agent};

function Tabs ({agents: [first, second]}: {agents: [Partial<AgentSettings> | null, Partial<AgentSettings> | null]}) {
    const [data, setData] = useState<LlmProcessNodeData>({...defaultLlmProcessNodeData, agents: [settings(first), settings(second)]});
    const agents = useAgents(data, changes => setData(current => ({...current, ...changes})));

    saved = data.agents;

    return <AgentTabs agents={agents} modelList={{models: MODELS, isFetchingModels: false}} />;
}

const open = (tab: string) => fireEvent.click(screen.getByRole('tab', {name: new RegExp(`${tab}$`)}));
const agentSwitch = () => screen.getByLabelText<HTMLInputElement>('Turn on Agent');
const subagentSwitch = () => screen.getByLabelText<HTMLInputElement>('Turn on Subagents');
const switches = () => [agentSwitch().checked, subagentSwitch().checked];
const setting = (label: string) => screen.getByLabelText<HTMLInputElement>(label);
// An open list of models has its field's label too.
const model = () => screen.getByLabelText(/LLM Model/, {selector: '[role=combobox]'});
const choose = (name: string) => {
    fireEvent.mouseDown(model());
    fireEvent.click(within(screen.getByRole('listbox')).getByText(name));
};

beforeEach(() => {
    useOllamaModels.setState({
        models: MODELS,
        reachable: true,
        modelDetails: [{name: 'planner:4b', capabilities: ['completion', 'thinking']}, {name: 'reader:1b', capabilities: ['completion', 'vision']}],
    });
});

afterEach(cleanup);

describe('AgentTabs', () => {
    it('adds subagents as a copy of the agent, then takes changes for each of the two by itself', () => {
        render(<Tabs agents={[{model: 'planner:4b', think: true}, null]} />);

        fireEvent.click(subagentSwitch());
        expect(saved).toEqual([{...defaultAgentSettings, model: 'planner:4b', think: true}, {...defaultAgentSettings, model: 'planner:4b', think: true}]);

        open('Subagents');
        expect(model().textContent).toBe('planner:4b');
        choose('reader:1b');
        open('Agent');
        fireEvent.click(setting('Temperature'));
        expect(saved).toEqual([{...defaultAgentSettings, model: 'planner:4b', think: true, temperatureEnabled: true}, {...defaultAgentSettings, model: 'reader:1b', think: true}]);
    });

    it('takes the subagents out of the node when they\'re turned off, but shows them, and brings them back', () => {
        render(<Tabs agents={[{model: 'planner:4b'}, {model: 'reader:1b', contextWindowEnabled: true, contextWindow: 8192}]} />);

        open('Subagents');
        fireEvent.click(subagentSwitch());
        expect(saved).toEqual([{...defaultAgentSettings, model: 'planner:4b'}, null]);
        expect(model().textContent).toBe('reader:1b');
        expect(model().getAttribute('aria-disabled')).toBe('true');
        expect(['Thinking', 'Temperature', 'Context Window'].map(label => setting(label).disabled)).toEqual([true, true, true]);

        fireEvent.click(subagentSwitch());
        expect(saved[1]).toMatchObject({model: 'reader:1b', contextWindowEnabled: true, contextWindow: 8192});
    });

    it('takes the agent out of the node when it\'s turned off, but shows it, and brings it back, the subagents as they were', () => {
        render(<Tabs agents={[{model: 'planner:4b', think: true}, {model: 'reader:1b'}]} />);

        fireEvent.click(agentSwitch());
        expect(saved).toEqual([null, {...defaultAgentSettings, model: 'reader:1b'}]);
        expect([model().textContent, model().getAttribute('aria-disabled')]).toEqual(['planner:4b', 'true']);

        fireEvent.click(agentSwitch());
        expect(saved).toEqual([{...defaultAgentSettings, model: 'planner:4b', think: true}, {...defaultAgentSettings, model: 'reader:1b'}]);
    });

    it('always has one of the two on: turning off the last one turns on the other', () => {
        render(<Tabs agents={[{model: 'planner:4b'}, null]} />);

        fireEvent.click(agentSwitch());
        expect(switches()).toEqual([false, true]);
        expect(saved).toEqual([null, {...defaultAgentSettings, model: 'planner:4b'}]);
        fireEvent.click(subagentSwitch());
        expect(switches()).toEqual([true, false]);
        expect(saved).toEqual([{...defaultAgentSettings, model: 'planner:4b'}, null]);
    });

    it('shows an agent that was never on as the subagents are set', () => {
        render(<Tabs agents={[null, {model: 'reader:1b'}]} />);

        expect(model().textContent).toBe('reader:1b');
        fireEvent.click(subagentSwitch());
        expect(saved).toEqual([{...defaultAgentSettings, model: 'reader:1b'}, null]);
    });

    it('turns Thinking off, and says why, for a model that can\'t think', () => {
        render(<Tabs agents={[{model: 'planner:4b', think: true}, {model: 'reader:1b', think: true}]} />);

        expect([setting('Thinking').disabled, setting('Thinking').checked]).toEqual([false, true]);
        open('Subagents');
        expect([setting('Thinking').disabled, setting('Thinking').checked]).toEqual([true, false]);
        expect(screen.queryByText('This model can\'t think.')).not.toBeNull();
    });

    it('says so when Ollama doesn\'t have the subagents\' model, only while they\'re on', () => {
        render(<Tabs agents={[{model: 'planner:4b'}, {model: 'gone:1b'}]} />);

        open('Subagents');
        expect(screen.queryByText(/gone:1b isn't installed on your Ollama/)).not.toBeNull();
        fireEvent.click(subagentSwitch());
        expect(screen.queryByText(/isn't installed/)).toBeNull();
    });
});
