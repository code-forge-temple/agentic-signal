/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

// @vitest-environment jsdom

import {afterEach, describe, expect, it, vi} from 'vitest';
import {cleanup, render, screen} from '@testing-library/react';
import {FilePreview} from './parts';

// The editor's text is all that matters here, without Ace.
vi.mock('../../../../CodeEditor', () => ({
    CodeEditor: ({value}: {value?: string}) => <pre data-testid="editor">{value}</pre>,
    getEditorMode: () => 'text',
}));

afterEach(cleanup);

describe('FilePreview', () => {
    it('shows a text file kept in a code block', () => {
        render(<FilePreview file={{name: 'main.ts', content: '```typescript\nexport const a = 1;\n```'}} />);

        expect(screen.getByTestId('editor').textContent).toBe('export const a = 1;');
    });

    it('shows text an earlier version kept as it was, with no code block', () => {
        render(<FilePreview file={{name: 'notes', content: 'hello'}} />);

        expect(screen.getByTestId('editor').textContent).toBe('hello');
    });
});
