/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {useEffect, useState} from 'react';
import Box from '@mui/material/Box';
import FormControlLabel from '@mui/material/FormControlLabel';
import Switch from '@mui/material/Switch';
import Typography from '@mui/material/Typography';
import {useSnackbar} from 'notistack';
import {getStartMaximized, setStartMaximized} from '../../../../../../../services/windowSettings';
import {errorMessage} from '@shared/utils';


/** Desktop app only. Disabled until the saved value arrives, so that value can't overwrite a click. */
export const StartMaximizedSwitch = () => {
    const [checked, setChecked] = useState<boolean | null>(null);
    const {enqueueSnackbar} = useSnackbar();

    useEffect(() => {
        let cancelled = false;

        getStartMaximized()
            .then((value) => {
                if (!cancelled) setChecked(value);
            })
            .catch(() => {
                if (!cancelled) setChecked(false);
            });

        return () => {
            cancelled = true;
        };
    }, []);

    const handleChange = (value: boolean) => {
        setChecked(value);
        setStartMaximized(value).catch((error: unknown) => {
            setChecked(!value);
            enqueueSnackbar(`Couldn't save Start maximized: ${errorMessage(error)}`, {variant: "error"});
        });
    };

    return (
        <Box sx={{mt: 2}}>
            <FormControlLabel
                control={<Switch checked={checked ?? false} disabled={checked === null} onChange={(_event, value) => handleChange(value)} />}
                label="Start maximized"
            />
            <Typography variant="caption" color="text.secondary" component="p">
                The window opens filling the screen. Takes effect the next time the app starts.
            </Typography>
        </Box>
    );
};
