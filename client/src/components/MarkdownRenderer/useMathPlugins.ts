/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {useEffect, useState} from "react";

type MathPlugins = typeof import("./mathPlugins");

let loaded: MathPlugins | undefined;
let loading: Promise<MathPlugins> | undefined;

/**
 * The math plugins once `math` is on and they've loaded. KaTeX is large, and only the AI Buddy's chat draws math, so it
 * loads the first time a renderer asks for it; until then the text shows without formulas, rather than a spinner.
 */
export function useMathPlugins (math: boolean | undefined): MathPlugins | undefined {
    const [plugins, setPlugins] = useState(loaded);

    useEffect(() => {
        if (!math || plugins) return;

        let mounted = true;

        loading ??= import("./mathPlugins").then(module => (loaded = module));
        loading.then(
            (module) => {
                if (mounted) setPlugins(module);
            },
            // A chunk that failed to load is tried again by the next renderer that asks.
            () => {
                loading = undefined;
            },
        );

        return () => {
            mounted = false;
        };
    }, [math, plugins]);

    return math ? plugins : undefined;
}
