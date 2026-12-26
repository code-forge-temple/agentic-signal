/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {describe, expect, it, vi} from 'vitest';
import {formValues, hasAdditions, isShown, printAsShown, typedText} from './annotations';


describe('formValues', () => {
    it('lists what is filled in, by the field\'s description or name', () => {
        expect(formValues([
            {id: '1', fieldName: 'txt1', alternativeText: 'Full name', fieldValue: 'Jane Sample'},
            {id: '2', fieldName: 'country', fieldValue: ['Japan']},
            {id: '3', fieldName: 'phone', fieldValue: ''},
            {id: '4', fieldValue: null},
            {id: '5'},
        ])).toBe('Full name: Jane Sample\ncountry: Japan');
    });

    it('lists only the radio button chosen, though each of the group has the group\'s value', () => {
        const gender = {radioButton: true, fieldName: 'gender', fieldValue: 'M'};

        expect(formValues([
            {...gender, id: '1', alternativeText: 'Male', buttonValue: 'M'},
            {...gender, id: '2', alternativeText: 'Female', buttonValue: 'F'},
        ])).toBe('Male: M');
    });

    it('gives a dropdown\'s and a list\'s choices as a viewer shows them', () => {
        const options = [{exportValue: '1', displayValue: 'Japan'}, {exportValue: '2', displayValue: 'France'}];

        expect(formValues([{id: '1', fieldName: 'country', fieldValue: ['2'], options}, {id: '2', fieldName: 'visited', fieldValue: ['1', 'other'], options}]))
            .toBe('country: France\nvisited: Japan, other');
    });

    it('never gives a password', () => {
        expect(formValues([{id: '1', fieldName: 'pwd', fieldValue: 'hunter2', password: true}])).toBe('');
    });

    it('lists only the checkboxes ticked', () => {
        const box = (id: string, fieldValue: string) => ({id, checkBox: true, fieldName: id, fieldValue, exportValue: 'Yes'});

        expect(formValues([box('Diabetes', 'Off'), box('Asthma', 'Yes')])).toBe('Asthma: Yes');
    });
});

describe('hasAdditions', () => {
    it('is true for a filled field, a pen mark, a stamp or typed text, not for an empty form or a link', () => {
        const widget = {id: '1', subtype: 'Widget', fieldName: 'f'};
        const radio = {...widget, radioButton: true, buttonValue: 'M'};

        for (const subtype of ['Ink', 'Stamp', 'FreeText', 'Highlight']) expect(hasAdditions([{id: '1', subtype}])).toBe(true);

        expect(hasAdditions([{...widget, fieldValue: 'Jane'}])).toBe(true);
        expect(hasAdditions([{...radio, fieldValue: 'M'}])).toBe(true);
        expect(hasAdditions([{...radio, fieldValue: null}])).toBe(true);
        expect(hasAdditions([{...widget, fieldValue: ''}, {...widget, checkBox: true, fieldValue: 'Off', exportValue: 'Yes'}, {...radio, fieldValue: 'Off'}])).toBe(false);
        expect(hasAdditions([{id: '1', subtype: 'Link'}, {id: '2', subtype: 'Popup'}])).toBe(false);
    });

    it('is true for a signature or a photo in its field, not for one that is empty or invisible, or for another button', () => {
        const signature = {id: '1', subtype: 'Widget', fieldType: 'Sig', fieldValue: null, hasAppearance: true, rect: [72, 600, 272, 650]};
        const button = (script: string) => ({...signature, fieldType: 'Btn', actions: new Map([['Action', [script]]])});

        expect(hasAdditions([signature])).toBe(true);
        expect(hasAdditions([{...signature, hasAppearance: false}])).toBe(false);
        expect(hasAdditions([{...signature, rect: [0, 0, 0, 0]}])).toBe(false);
        expect(hasAdditions([button('event.target.buttonImportIcon();')])).toBe(true);
        expect(hasAdditions([button('this.print();'), {...signature, fieldType: 'Btn', actions: null}])).toBe(false);
    });
});

describe('typedText', () => {
    it('is what was typed onto the page, not a note or a field', () => {
        expect(typedText([
            {id: '1', subtype: 'FreeText', textContent: ['Jane Sample', '12 March']},
            {id: '2', subtype: 'FreeText', contentsObj: {str: ' London '}},
            {id: '3', subtype: 'Text', contentsObj: {str: 'a sticky note'}},
            {id: '4', subtype: 'Widget', fieldValue: 'a field'},
            {id: '5', subtype: 'FreeText'},
        ])).toBe('Jane Sample\n12 March\nLondon');
    });
});

// Print is 4; 1, 2 and 32 each keep an annotation off the screen.
const ANNOTATIONS = [{id: 'both', annotationFlags: 4}, {id: 'screen', annotationFlags: 0}, {id: 'plain'}, {id: 'paper', annotationFlags: 36}, {id: 'hidden', annotationFlags: 2}];

describe('isShown', () => {
    it('leaves out what a viewer hides', () => {
        expect(ANNOTATIONS.filter(isShown).map(({id}) => id)).toEqual(['both', 'screen', 'plain']);
    });
});

describe('printAsShown', () => {
    it('adds what is only on the screen and takes out what is only on paper', () => {
        const storage = {setValue: vi.fn()};

        printAsShown(storage as unknown as Parameters<typeof printAsShown>[0], ANNOTATIONS);

        expect(storage.setValue.mock.calls).toEqual([['screen', {noPrint: false}], ['plain', {noPrint: false}], ['paper', {noPrint: true}]]);
    });
});
