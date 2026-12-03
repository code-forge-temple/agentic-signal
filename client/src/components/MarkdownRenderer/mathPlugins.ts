/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import type {Options} from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import "katex/dist/katex.min.css";

export const MATH_REMARK_PLUGINS: Options["remarkPlugins"] = [remarkGfm, remarkMath];

// Not strict: KaTeX's warnings about LaTeX it draws anyway (a model's unicode in math, say) would only fill the console.
export const MATH_REHYPE_PLUGINS: Options["rehypePlugins"] = [[rehypeKatex, {strict: false}]];
