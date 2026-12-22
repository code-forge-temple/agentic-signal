/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {asChatCard} from "../chatCard";
import {EarthquakeData, readEarthquakes} from "./earthquakeData";
import {earthquakeSummary} from "./earthquakeText";
import {EarthquakeCard} from "./EarthquakeCard";


/**
 * Recent earthquakes on a map, worldwide or near a place, with the strongest listed: from the /earthquake command's
 * result, marked {"card": "earthquake"}. The AI Buddy can't write one itself, and reads a few lines about the quakes in
 * place of the list.
 */
export const EARTHQUAKE_CARD = asChatCard<EarthquakeData>({
    type: "earthquake",
    name: "earthquake",
    read: readEarthquakes,
    forModel: earthquakeSummary,
    Card: EarthquakeCard,
    // eslint-disable-next-line max-len
    drawnNote: "An earthquake card is already drawn under your reply, with the quakes on a map and the strongest listed with their times and links. Answer the user's question from the result in two or three sentences: don't list the card's quakes again, and don't describe or promise a map.",
});
