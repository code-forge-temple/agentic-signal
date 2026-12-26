/************************************************************************
 *    Copyright (C) 2025 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import type {SidebarsConfig} from '@docusaurus/plugin-content-docs';

const sidebars: SidebarsConfig = {
    gettingStartedSidebar: [
        {
            type: 'category',
            label: 'Run as Windows App',
            items: [
                'getting-started/windows-app/quick-start',
            ],
        },
        {
            type: 'category',
            label: 'Run as Web App',
            items: [
                'getting-started/web-app/installation',
                'getting-started/web-app/quick-start',
            ],
        },
        'getting-started/configuration',
        {
            type: 'category',
            label: 'Using Agentic Signal',
            items: [
                'getting-started/layers',
                'getting-started/ai-buddy',
                'getting-started/outside-apps',
            ],
        },
        'getting-started/google-oauth-client',
        'getting-started/reddit-oauth-client',
        'getting-started/slack-bot-setup',
        'getting-started/weaviate-setup',
    ],

    nodesSidebar: [
        {
            type: 'category',
            label: 'Nodes Reference',
            items: [
                'nodes/overview',
                {
                    type: 'category',
                    label: 'Input Nodes',
                    items: [
                        'nodes/input/data-source',
                        'nodes/input/http-data',
                        'nodes/input/api-request',
                        'nodes/input/timer',
                        'nodes/input/slack-input',
                        'nodes/input/workflow-input',
                    ],
                },
                {
                    type: 'category',
                    label: 'AI Processing Nodes',
                    items: [
                        'nodes/ai/llm-process',
                        'nodes/ai/rag',
                        {
                            type: 'category',
                            label: 'AI Tool Node',
                            items: [
                                'nodes/ai/ai-tool',
                                'nodes/ai/tools/fetch-weather-data',
                                'nodes/ai/tools/duckduckgo-search',
                                'nodes/ai/tools/brave-search',
                                'nodes/ai/tools/web-page-to-markdown',
                                'nodes/ai/tools/csv-to-array',
                                'nodes/ai/tools/math',
                                'nodes/ai/tools/max',
                                'nodes/ai/tools/min',
                                'nodes/ai/tools/sort',
                                'nodes/ai/tools/date-time-now',
                                'nodes/ai/tools/gmail-fetch-emails',
                                'nodes/ai/tools/gdrive-fetch-files',
                                'nodes/ai/tools/gcalendar-fetch-events',
                                'nodes/ai/tools/stock-analysis',
                                'nodes/ai/tools/form-interaction',
                            ],
                        },
                    ],
                },
                {
                    type: 'category',
                    label: 'Data Processing Nodes',
                    items: [
                        'nodes/data/json-reformatter',
                        'nodes/data/pdf-reader',
                        'nodes/data/data-validation',
                        'nodes/data/stock-analysis',
                        'nodes/data/async-data-aggregator',
                        'nodes/data/delayed-snapshot',
                    ],
                },
                {
                    type: 'category',
                    label: 'Output Nodes',
                    items: [
                        'nodes/output/chart',
                        'nodes/output/structure',
                        'nodes/output/data-flow-spy',
                        'nodes/output/reddit-post',
                        'nodes/output/slack-output',
                        'nodes/output/sms',
                        'nodes/output/workflow-output',
                    ],
                },
            ],
        },
    ],

    workflowsSidebar: [
        {
            type: 'category',
            label: 'Workflow Examples',
            items: [
                'workflows/overview',
                {
                    type: 'category',
                    label: 'Data Analysis',
                    items: [
                        'workflows/data/current-time',
                        'workflows/data/weather-dashboard',
                        'workflows/data/gdrive-listing',
                        'workflows/data/gcalendar-listing',
                        'workflows/data/slack-ai-web-search-bot',
                        'workflows/data/reddit-post',
                        'workflows/data/timeseries-chart',
                        'workflows/data/protein-3d-structure',
                        'workflows/data/product-data-validation-and-visualization',
                        'workflows/data/rag-eval',
                        'workflows/data/ai-data-processing-overseer',
                        'workflows/data/customer-total-spend-analysis',
                        'workflows/data/stock-analysis-ai-prediction',
                        'workflows/data/extract-web-page-data',
                        'workflows/data/form-filling-cv',
                        'workflows/data/form-filling-cv-multi-page',
                        'workflows/data/form-filling-orchestration',
                    ],
                },
                {
                    type: 'category',
                    label: 'Email Management',
                    items: [
                        'workflows/email/gmail-summarizer',
                        'workflows/email/sms-send',
                    ],
                },
            ],
        },
    ],
};

// eslint-disable-next-line no-restricted-exports
export default sidebars;