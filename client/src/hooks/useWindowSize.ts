/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {useEffect, useState} from 'react';


type WindowSize = {width: number; height: number};

const currentSize = (): WindowSize => ({width: window.innerWidth, height: window.innerHeight});

export function useWindowSize (): WindowSize {
    const [size, setSize] = useState(currentSize);

    useEffect(() => {
        const onResize = () => setSize(currentSize());

        window.addEventListener('resize', onResize);

        return () => window.removeEventListener('resize', onResize);
    }, []);

    return size;
}
