/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {asChatCard} from "../chatCard";
import {FlightData, readFlight} from "./flightData";
import {flightSummary} from "./flightText";
import {FlightCard} from "./FlightCard";


/**
 * A flight on a map, with its status, route and figures: from the /flight command's result, marked {"card": "flight"}.
 * The AI Buddy can't write one itself, and reads a few lines about the flight in place of its data.
 */
export const FLIGHT_CARD = asChatCard<FlightData>({
    type: "flight",
    name: "flight",
    read: readFlight,
    forModel: flightSummary,
    Card: FlightCard,
    // eslint-disable-next-line max-len
    drawnNote: "A flight card is already drawn under your reply, with the flight's map, route, times and figures. Answer the user's question from the result in two or three sentences: don't list the card's figures again, and don't describe or promise a map.",
});
