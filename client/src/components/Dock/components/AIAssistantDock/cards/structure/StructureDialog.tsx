/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {CardDialog} from '../../../../../CardFrame';
import {StructureData, StructureFile, StructureLargeView} from '../../../../../StructureViewer';


type StructureDialogProps = {data: StructureData; file: StructureFile; startView?: number[]; onClose: () => void};

/** A card's structure, large, starting from the card's angle. */
export function StructureDialog ({data, file, startView, onClose}: StructureDialogProps) {
    return (
        <CardDialog title={file.title ?? `3D structure ${data.id}`} onClose={onClose}>
            <StructureLargeView data={data} file={file} startView={startView} />
        </CardDialog>
    );
}
