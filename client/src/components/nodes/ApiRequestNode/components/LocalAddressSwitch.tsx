/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import FormControlLabel from "@mui/material/FormControlLabel";
import FormHelperText from "@mui/material/FormHelperText";
import Switch from "@mui/material/Switch";
import {setLocalOriginAllowed, useLocalOriginAllowed} from "../../../../services/localOriginPermissions";
import {LocalSwitchTarget} from "../utils/request";


/**
 * Allows or stops calls to an address when it's local. The permission belongs to the address, in this app: every
 * node calling it shares the switch, and no workflow carries it.
 */
export function LocalAddressSwitch ({origin, label, alwaysShown}: LocalSwitchTarget) {
    const allowed = useLocalOriginAllowed(origin);

    if (origin === undefined || (!alwaysShown && !allowed)) return null;

    return (
        <>
            <FormControlLabel
                sx={{m: 0, mt: 1}}
                control={<Switch checked={allowed} onChange={event => setLocalOriginAllowed(origin, event.target.checked)} />}
                label={`Allow local address ${label ?? origin}`}
                labelPlacement="start"
            />
            <FormHelperText sx={{mb: 2}}>
                Only matters when the address is on this computer or its network. Applies to every API Request node that
                calls it, and is kept in this app, never in a workflow.
            </FormHelperText>
        </>
    );
}
