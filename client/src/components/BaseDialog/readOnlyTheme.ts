/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {createTheme} from "@mui/material/styles";
import {darkTheme} from "../../utils";

/**
 * The dialogs' theme with every MUI field read-only unless a field says otherwise: text stays readable and selectable,
 * a select doesn't open, a switch doesn't toggle. A slider has no read-only state, so it's disabled.
 */
export const READ_ONLY_DARK_THEME = createTheme(darkTheme, {
    components: {
        MuiInputBase: {defaultProps: {readOnly: true}},
        MuiAutocomplete: {defaultProps: {readOnly: true}},
        MuiSwitch: {defaultProps: {readOnly: true}},
        MuiCheckbox: {defaultProps: {readOnly: true}},
        MuiRadio: {defaultProps: {readOnly: true}},
        MuiSlider: {defaultProps: {disabled: true}},
    },
});
