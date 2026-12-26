/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

// @vitest-environment jsdom

import {cleanup, fireEvent, render, screen} from '@testing-library/react';
import type {ComponentProps} from 'react';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {ContextWindowSetting} from './ContextWindowSetting';


afterEach(cleanup);

const setting = (props: Partial<ComponentProps<typeof ContextWindowSetting>> = {}) => {
    const onChange = vi.fn();

    render(<ContextWindowSetting model="qwen3:8b" enabled value={8192} modelMax={40960} onChange={onChange} {...props}>A caption.</ContextWindowSetting>);

    return onChange;
};
const slider = () => screen.getByRole<HTMLInputElement>('slider');

describe('ContextWindowSetting', () => {
    it('goes up to the model\'s largest window, and to a usual one while that isn\'t known', () => {
        setting();
        expect([slider().min, slider().max, slider().value]).toEqual(['512', '40960', '8192']);
        cleanup();
        setting({modelMax: null});
        expect(slider().max).toBe('32768');
    });

    it('shows a size above the model\'s largest window as that one, and never offers less than the smallest', () => {
        setting({value: 65536});
        expect(slider().value).toBe('40960');
        cleanup();
        setting({modelMax: 256});
        expect(slider().max).toBe('512');
    });

    it('shows a larger size set before while the model\'s largest isn\'t known, on a scale that stays as it is moved down', () => {
        const control = (value: number) => <ContextWindowSetting model="qwen3:8b" enabled value={value} modelMax={undefined} onChange={vi.fn()}>A caption.</ContextWindowSetting>;
        const {rerender} = render(control(131072));

        expect([slider().max, slider().value]).toEqual(['131072', '131072']);
        rerender(control(65536));
        expect([slider().max, slider().value]).toEqual(['131072', '65536']);
    });

    it('says what changed, and can\'t be moved while it\'s off or read-only', () => {
        const onChange = setting();

        fireEvent.change(slider(), {target: {value: '16384'}});
        expect(onChange).toHaveBeenLastCalledWith({value: 16384});
        fireEvent.click(screen.getByRole('switch', {name: 'Context Window'}));
        expect(onChange).toHaveBeenLastCalledWith({enabled: false});
        cleanup();

        setting({enabled: false});
        expect(slider().disabled).toBe(true);
        cleanup();
        setting({readOnly: true});
        expect(slider().disabled).toBe(true);
    });

    it('offers no setting for a cloud model, which always has its largest window', () => {
        setting({model: 'gpt-oss:120b-cloud', modelMax: 131072});

        expect(screen.queryByRole('slider')).toBeNull();
        expect(screen.queryByText(/fixed at this cloud model's maximum of 131,072 tokens/)).not.toBeNull();
    });
});
