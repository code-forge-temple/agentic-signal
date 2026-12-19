/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import type {AtomSpec, GLViewer} from "3dmol";
import {StructureSource} from "./structureData";


/** AlphaFold DB's bands of model confidence (pLDDT), as its own pages colour them; each holds scores above `above`. */
export const CONFIDENCE_BANDS = [
    {above: 90, color: "#0053d6", name: "Very high", range: "> 90"},
    {above: 70, color: "#65cbf3", name: "Confident", range: "70–90"},
    {above: 50, color: "#ffdb13", name: "Low", range: "50–70"},
    {above: -Infinity, color: "#ff7d45", name: "Very low", range: "< 50"},
] as const;

/** An AlphaFold model keeps each residue's pLDDT where a measured structure keeps its B-factor. */
export const confidenceColor = (atom: AtomSpec): string => (CONFIDENCE_BANDS.find(band => (atom.b ?? 0) > band.above) ?? CONFIDENCE_BANDS[3]).color;

// Molecules bound to a measured structure: hetero atoms other than water.
const BOUND = {hetflag: true, not: {resn: ["HOH", "WAT", "DOD"]}};

const STYLES: Record<StructureSource, (viewer: GLViewer) => void> = {
    alphafold: viewer => viewer.setStyle({}, {cartoon: {colorfunc: confidenceColor}}),
    pdb: (viewer) => {
        viewer.setStyle({}, {cartoon: {colorscheme: "chain"}});
        viewer.addStyle(BOUND, {stick: {radius: 0.2}});
    },
    pubchem: viewer => viewer.setStyle({}, {stick: {radius: 0.14}, sphere: {scale: 0.25}}),
};

/** Draws a structure from `source` its fixed way: AlphaFold's by confidence, the PDB's by chain with bound molecules as sticks, PubChem's as ball and stick. */
export const styleStructure = (viewer: GLViewer, source: StructureSource): void => STYLES[source](viewer);
