/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {Fragment, useState} from 'react';
import {CardControls, CardDialog, CardFooter, CardFrame, CardHeading, OpenLargeButton} from '../../../../../CardFrame';
import {EarthquakeData, Quake} from './earthquakeData';
import {EarthquakeMap} from './EarthquakeMap';
import {aboutText, countText, noneText, quakeDetails, regionName, timeText, titleText} from './earthquakeText';
import {ageBand, bandsShown, strongest} from './earthquakeView';
import './EarthquakeCard.scss';


const EXTERNAL = {target: '_blank', rel: 'noopener noreferrer'} as const;

// EMSC's data is CC BY 4.0, which asks for the credit and the licence.
const SOURCES = {
    usgs: {name: 'USGS', url: 'https://earthquake.usgs.gov/earthquakes/', licence: undefined},
    emsc: {name: 'EMSC-CSEM', url: 'https://www.emsc-csem.org/', licence: {name: 'CC BY 4.0', url: 'https://creativecommons.org/licenses/by/4.0/'}},
};

function AgeLegend ({data}: {data: EarthquakeData}) {
    if (data.quakes.length === 0) return null;

    return (
        <span className="chat-card-legend">
            <b>{countText(data)}</b>
            {bandsShown(data).map(band => (
                <span key={band.name} className="chat-card-swatch"><i className="earthquake-swatch" style={{background: band.color}} />{band.name}</span>
            ))}
        </span>
    );
}

function QuakeChips ({quake}: {quake: Quake}) {
    return (
        <>
            {quake.alert && <span className={`earthquake-chip ${quake.alert}`} title="USGS PAGER: its estimate of deaths and losses, green the least">PAGER {quake.alert}</span>}
            {quake.tsunami && (
                <a className="earthquake-chip" href="https://www.tsunami.gov/" title="USGS marks a large quake at sea for tsunami information: it isn't a warning" {...EXTERNAL}>
                    Tsunami info
                </a>
            )}
        </>
    );
}

function QuakeRow ({data, quake}: {data: EarthquakeData; quake: Quake}) {
    const region = regionName(quake.region);

    return (
        <li className="earthquake-row">
            <span className="earthquake-mag" style={{background: ageBand(quake, data.checkedAt).color}}>{quake.mag.toFixed(1)}</span>
            <span className="earthquake-row-text">
                <span className="earthquake-row-title">
                    {quake.url ? <a href={quake.url} {...EXTERNAL}>{region}</a> : <span>{region}</span>}
                    <QuakeChips quake={quake} />
                </span>
                <span className="chat-card-muted">
                    {quakeDetails(data, quake).map((detail, index) => (
                        // The space before the dot doesn't break, so a line ends with the dot rather than starting with it.
                        <Fragment key={detail}>{index > 0 && '\u00a0· '}<span className="earthquake-detail">{detail}</span></Fragment>
                    ))}
                </span>
            </span>
        </li>
    );
}

function StrongestQuakes ({data}: {data: EarthquakeData}) {
    if (data.quakes.length === 0) return <p className="chat-card-note">{noneText(data)}</p>;

    return (
        <div className="earthquake-strongest">
            <span className="chat-card-muted">Strongest</span>
            <ol className="earthquake-list">
                {strongest(data.quakes).map(quake => <QuakeRow key={quake.id} data={data} quake={quake} />)}
            </ol>
        </div>
    );
}

function SourceCredit ({source}: {source: EarthquakeData['source']}) {
    const {name, url, licence} = SOURCES[source];

    return <>Data: <a href={url} {...EXTERNAL}>{name}</a>{licence && <>, <a href={licence.url} {...EXTERNAL}>{licence.name}</a></>}</>;
}

function EarthquakeFrame ({data, large = false, onOpenLarge}: {data: EarthquakeData; large?: boolean; onOpenLarge?: () => void}) {
    const visual = (
        <>
            <EarthquakeMap data={data} large={large} />
            {onOpenLarge && <CardControls><OpenLargeButton onClick={onOpenLarge} /></CardControls>}
        </>
    );

    return (
        <CardFrame label={titleText(data)} visual={visual} large={large} className="earthquake-card">
            <CardHeading title={titleText(data)} about={aboutText(data)} />
            <AgeLegend data={data} />
            <StrongestQuakes data={data} />
            <CardFooter left={`Times in your time zone · checked ${timeText(data.checkedAt)}`} right={<SourceCredit source={data.source} />} />
        </CardFrame>
    );
}

/**
 * An earthquake card, in the flight card's layout: the quakes on a map, the place asked about marked, then how many
 * there are, the strongest few, each linked to its page at the source, and the source's credit. Opens large too.
 */
export function EarthquakeCard ({data}: {data: EarthquakeData; command?: string}) {
    const [large, setLarge] = useState(false);

    return (
        <>
            <EarthquakeFrame data={data} onOpenLarge={() => setLarge(true)} />
            {large && (
                <CardDialog title={titleText(data)} onClose={() => setLarge(false)}>
                    <EarthquakeFrame data={data} large />
                </CardDialog>
            )}
        </>
    );
}
