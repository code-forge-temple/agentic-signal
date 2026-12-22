/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

// @vitest-environment jsdom

import {cleanup, fireEvent, render, screen, within} from '@testing-library/react';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {EarthquakeCard} from './EarthquakeCard';
import {NEAR_TOKYO, quake, WORLDWIDE, DAY} from './earthquake.test-utils';


// A square of land around Tokyo, in place of the world's outline.
vi.mock('../../../../../WorldMap/useLandOutline', () => ({useLandOutline: () => ({rings: [[138, 34, 141, 34, 141, 37, 138, 37, 138, 34]], borders: [[139, 34, 139, 37]]})}));

// vitest runs without `globals`, so testing-library's automatic cleanup is never registered.
afterEach(() => {
    cleanup();
});

describe('an earthquake card', () => {
    it('shows the quakes near a place on its map, with the place and the circle searched', () => {
        const {container} = render(<EarthquakeCard data={NEAR_TOKYO} />);

        expect(screen.getByRole('img', {name: 'Map of the quakes near Tokyo'})).toBeTruthy();
        expect(container.querySelector('.world-map-land')).not.toBeNull();
        expect(container.querySelector('.world-map-borders')).not.toBeNull();
        expect(container.querySelector('.earthquake-area')).not.toBeNull();
        expect(container.querySelectorAll('.earthquake-mark')).toHaveLength(3);
        expect(container.querySelector('.earthquake-place text')?.textContent).toBe('Tokyo');
        expect(container.querySelector('.earthquake-mark title')?.textContent).toMatch(/^M4\.8 Izu Islands, Japan Region · .* · 5 days ago · 49 km deep · 293 km away$/);
    });

    it('names what was asked, counts the quakes with their ages, and lists the strongest, each linked to its page', () => {
        render(<EarthquakeCard data={NEAR_TOKYO} />);

        expect(screen.getByText('Earthquakes near Tokyo')).toBeTruthy();
        expect(screen.getByText('Japan · M2.5+ · past 7 days · within 300 km')).toBeTruthy();
        expect(screen.getByText('3 quakes')).toBeTruthy();
        expect(screen.getByText('Past day')).toBeTruthy();
        expect(screen.getByText('Past week')).toBeTruthy();

        const rows = within(screen.getByRole('list')).getAllByRole('listitem');

        expect(rows.map(row => row.querySelector('.earthquake-mag')?.textContent)).toEqual(['4.8', '3.1', '2.6']);
        expect(within(rows[0]).getByRole('link', {name: 'Izu Islands, Japan Region'}).getAttribute('href')).toBe(NEAR_TOKYO.quakes[0].url);
    });

    it('lists five at most', () => {
        const quakes = Array.from({length: 8}, (_, index) => quake(`q${index}`, 3 + index / 10, DAY));

        render(<EarthquakeCard data={{...NEAR_TOKYO, quakes}} />);

        expect(within(screen.getByRole('list')).getAllByRole('listitem')).toHaveLength(5);
        expect(screen.getByText('8 quakes')).toBeTruthy();
    });

    it('credits EMSC with its licence, and USGS', () => {
        const {unmount} = render(<EarthquakeCard data={NEAR_TOKYO} />);

        expect(screen.getByRole('link', {name: 'EMSC-CSEM'}).getAttribute('href')).toBe('https://www.emsc-csem.org/');
        expect(screen.getByRole('link', {name: 'CC BY 4.0'})).toBeTruthy();
        unmount();
        render(<EarthquakeCard data={WORLDWIDE} />);
        expect(screen.getByRole('link', {name: 'USGS'})).toBeTruthy();
        expect(screen.queryByRole('link', {name: 'CC BY 4.0'})).toBeNull();
    });

    it('shows the whole world, with USGS\'s PAGER alert and tsunami mark on a quake that has them', () => {
        const {container} = render(<EarthquakeCard data={WORLDWIDE} />);

        expect(screen.getByRole('img', {name: 'Map of the quakes worldwide'})).toBeTruthy();
        expect(container.querySelector('.earthquake-area')).toBeNull();
        expect(container.querySelector('.earthquake-place')).toBeNull();
        expect(screen.getByText('PAGER yellow').className).toContain('yellow');
        expect(screen.getByRole('link', {name: 'Tsunami info'}).getAttribute('href')).toBe('https://www.tsunami.gov/');
    });

    it('says when there were none, with the map still drawn', () => {
        const {container} = render(<EarthquakeCard data={{...NEAR_TOKYO, quakes: []}} />);

        expect(screen.getByText('No quakes of M2.5+ within 300 km in the past 7 days.')).toBeTruthy();
        expect(screen.queryByRole('list')).toBeNull();
        expect(container.querySelector('.earthquake-place')).not.toBeNull();
    });

    it('opens large in a dialog named after it, its map in a box it fills', async () => {
        render(<EarthquakeCard data={NEAR_TOKYO} />);
        fireEvent.click(screen.getByRole('button', {name: 'Open large'}));

        const dialog = await screen.findByRole('dialog', {name: 'Earthquakes near Tokyo'});

        expect(dialog.querySelector('.earthquake-map-box .earthquake-map')).not.toBeNull();
        expect(within(dialog).getAllByRole('listitem')).toHaveLength(3);
        expect(within(dialog).queryByRole('button', {name: 'Open large'})).toBeNull();
    });
});
