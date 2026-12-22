/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {describe, expect, it} from 'vitest';
import jsonata from 'jsonata';
import weather from './builtin/weather.json';


const expression = weather.nodes.find(node => node.id === 'forecast-url')?.data.jsonataExpression ?? '';

const forecastUrl = async (geocoded: unknown) => new URL(((await jsonata(expression).evaluate(geocoded)) as {url: string}).url);

const coordinatesOf = ({searchParams}: URL) => [searchParams.get('latitude'), searchParams.get('longitude')];

describe('/weather forecast', () => {
    it('is asked for where the place search found the place', async () => {
        const url = await forecastUrl({results: [{name: 'Tokyo', latitude: 35.6895, longitude: 139.69171}]});

        expect(url.origin + url.pathname).toBe('https://api.open-meteo.com/v1/forecast');
        expect(coordinatesOf(url)).toEqual(['35.6895', '139.69171']);
    });

    it('reads a coordinate of 0, which Open-Meteo leaves out, as 0', async () => {
        // As Open-Meteo answers for Sumatra, which lies on the equator; the second would lie on Greenwich's meridian.
        expect(coordinatesOf(await forecastUrl({results: [{name: 'Sumatra', longitude: 102}]}))).toEqual(['0', '102']);
        expect(coordinatesOf(await forecastUrl({results: [{name: 'Somewhere', latitude: 51.5}]}))).toEqual(['51.5', '0']);
    });

    it('stops when the place search knows no such place', async () => {
        await expect(forecastUrl({generationtime_ms: 0.1})).rejects.toThrow('Open-Meteo knows no place by that name.');
    });
});
