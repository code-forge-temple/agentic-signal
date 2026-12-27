/************************************************************************
 *    Copyright (C) 2025 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import TabContext from '@mui/lab/TabContext';
import TabList from '@mui/lab/TabList';
import Tab from '@mui/material/Tab';
import Box from '@mui/material/Box';
import Switch from '@mui/material/Switch';
import Tooltip from '@mui/material/Tooltip';
import {useState, useEffect} from 'react';
import './Tabs.scss';


type BasicTabsProps = {
    // `title` stays the stable key driving tab selection; `label` is what's actually
    // rendered in the tab pill (e.g. a title plus an inline Switch) and falls back to
    // `title` when omitted, so existing string-only callers are unaffected.
    tabs: { title: string; label?: React.ReactNode; content: React.ReactNode }[];
    /** Keeps every tab's content mounted, hiding the others, so switching away loses nothing typed. */
    keepMounted?: boolean;
}

type SwitchTabLabelProps = {title: string; tooltip: string; checked: boolean; onChange: (checked: boolean) => void};

/** A tab's `label` with a switch before its title, which turns on what the tab sets up. Clicking the switch doesn't open the tab. */
export function SwitchTabLabel ({title, tooltip, checked, onChange}: SwitchTabLabelProps) {
    return (
        <Box sx={{display: 'flex', alignItems: 'center', gap: 0.5}}>
            <Tooltip title={tooltip}>
                <span style={{display: 'inline-flex'}}>
                    <Switch
                        size="small"
                        checked={checked}
                        onChange={event => onChange(event.target.checked)}
                        onClick={event => event.stopPropagation()}
                        slotProps={{input: {'aria-label': `Turn on ${title}`}}}
                    />
                </span>
            </Tooltip>
            <span>{title}</span>
        </Box>
    );
}

export function BasicTabs ({tabs, keepMounted = false}: BasicTabsProps) {
    const [value, setValue] = useState(tabs[0].title);

    useEffect(() => {
        if (tabs.length > 0 && !tabs.find(tab => tab.title === value)) {
            setValue(tabs[0].title);
        }
    }, [tabs, value]);

    return (
        <TabContext value={value}>
            <Box className="basic-tabs-container">
                <Box className="tabs-titles">
                    <TabList onChange={(_e, newValue) => setValue(newValue)}>
                        {tabs.map(tab => (
                            <Tab key={tab.title} label={tab.label ?? tab.title} value={tab.title} />
                        ))}
                    </TabList>
                </Box>
                <Box className="tabs-content">
                    {keepMounted
                        ? tabs.map(tab => (
                            <div key={tab.title} className="tabs-panel" hidden={tab.title !== value}>
                                {tab.content}
                            </div>
                        ))
                        : tabs.find(tab => tab.title === value)?.content}
                </Box>
            </Box>
        </TabContext>
    );
}