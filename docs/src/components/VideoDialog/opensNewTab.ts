/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import type {MouseEvent} from "react";

/** For links to YouTube that play here instead: a click with one of these keys still opens YouTube in a new tab. */
export const opensNewTab = (event: MouseEvent) => event.ctrlKey || event.metaKey || event.shiftKey;
