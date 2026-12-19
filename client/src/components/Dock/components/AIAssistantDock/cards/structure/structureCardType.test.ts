/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {describe, expect, it} from 'vitest';
import {WorkflowOutputNodeDescriptor} from '../../../../../nodes/WorkflowOutputNode/descriptor';


describe('the structure card', () => {
    it('is named in the Workflow Output\'s description, which the model reads where it builds workflows, for that output only', () => {
        const {description} = WorkflowOutputNodeDescriptor.metadata;

        // eslint-disable-next-line max-len
        expect(description).toContain('{"card": "structure", "data": <structure data as a Display 3D Structure node takes it, always an object such as {"id": "4INS"}, never the ID alone>}');
        expect(description).toContain('Other nodes, such as a Display Chart, a Display 3D Structure or an LLM node, take the data unwrapped.');
    });
});
