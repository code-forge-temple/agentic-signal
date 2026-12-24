/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/
import type {ComputeEngine} from "@cortex-js/compute-engine";
import {nameOf, partsOf, type Tree} from "./mathFunctions";

// One letter each, as the engine writes a longer name otherwise ("i_1", in quotes), and none that readExpression accepts.
const SPARE_NAMES = [..."БГДЖЗИЛПФЦЧШЩЭЮЯ"];

/**
 * The calculation with other names for the variables that mean something else to the engine: `i`, `e`, `D` (a derivative),
 * `N` (a decimal), `Mean`… Without them, solve(D = 100 - 2 * P, P) has no solution. `restore` puts the names back in its
 * answer, as text or LaTeX.
 */
export function withEngineNames (engine: ComputeEngine, tree: Tree): {tree: Tree; restore: (text: string) => string} {
    const spares = [...SPARE_NAMES];
    const replaced = new Map<string, string>();

    const renamed = (part: Tree): Tree => {
        const name = nameOf(part);

        if (name === undefined) return Array.isArray(part) ? [part[0], ...partsOf(part).map(renamed)] as Tree : part;

        if (!isTaken(engine, name)) return part;

        const spare = replaced.get(name) ?? spares.shift();

        if (!spare) return part;

        replaced.set(name, spare);

        return {sym: spare};
    };

    return {tree: renamed(tree), restore: text => [...replaced].reduce((restored, [name, spare]) => withName(restored, name, spare), text)};
}

/** In LaTeX, a name right after a command, \pi, needs a space: \piD would be a command of its own. */
const withName = (text: string, name: string, spare: string) => text.replace(
    new RegExp(`(\\\\[A-Za-z]+)?${spare}`, "g"),
    (_, command?: string) => (command ? `${command} ${name}` : name),
);

const isTaken = (engine: ComputeEngine, name: string) => ["i", "e"].includes(name) || engine.lookupDefinition(name) !== undefined;
