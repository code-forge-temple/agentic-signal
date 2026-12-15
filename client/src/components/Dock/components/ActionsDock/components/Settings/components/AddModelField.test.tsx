/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

// @vitest-environment jsdom

import {cleanup, render, screen} from '@testing-library/react';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {AddModelField} from './AddModelField';


afterEach(() => {
    cleanup();
});

describe('AddModelField', () => {
    const EXAMPLES = /gemma4:e4b from Ollama's library, or hf\.co\/bartowski\/Llama-3\.2-3B-Instruct-GGUF:Q4_K_M from Hugging Face/;

    it('shows below the field a model from Ollama\'s library and one from Hugging Face', () => {
        render(<AddModelField enabled checking={false} onPulled={vi.fn(async () => {})} />);

        expect(screen.getByText(EXAMPLES)).toBeTruthy();
    });

    it('says instead why it can\'t take a model', () => {
        render(<AddModelField enabled={false} checking={false} onPulled={vi.fn(async () => {})} />);

        expect(screen.getByText('Invalid Ollama host - cannot add models')).toBeTruthy();
        expect(screen.queryByText(EXAMPLES)).toBeNull();
    });
});
