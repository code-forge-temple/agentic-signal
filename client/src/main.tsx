/************************************************************************
 *    Copyright (C) 2025 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {StrictMode} from 'react'
import {createRoot} from 'react-dom/client'
import './index.css'
import {App} from './components/App'
import {SettingsProvider} from './context/SettingsContext'
import {SnackbarProvider} from 'notistack'


createRoot(document.getElementById('root')!).render(
    <StrictMode>
        {/* Up from the bottom: from the window's left edge, a snackbar would cross an AI Buddy docked there. */}
        <SnackbarProvider
            maxSnack={3}
            autoHideDuration={3000}
            classes={{containerAnchorOriginBottomLeft: 'app-snackbars'}}
            TransitionProps={{direction: 'up'}}
        >
            <SettingsProvider>
                <App />
            </SettingsProvider>
        </SnackbarProvider>
    </StrictMode>
)
