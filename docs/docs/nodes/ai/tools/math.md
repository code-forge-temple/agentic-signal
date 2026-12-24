---
title: Math Tool
---

# Math Tool

The **Math Tool** computes math exactly, so the answer doesn't depend on the model's own arithmetic, which is often wrong for long numbers, percentages and compound interest.  
It handles arithmetic, algebra, equations, calculus, matrices and statistics. Everything is computed on your computer, with [Compute Engine](https://cortexjs.io/compute-engine/).

import Tabs from '@theme/Tabs';
import TabItem from '@theme/TabItem';

<Tabs>
    <TabItem value="inputs" label="Inputs" default>
        - `expression` ¹ (string): One expression in plain text, such as `12500 * (1 + 0.0475/12)^84`. The model writes it, also when your question has LaTeX in it.
        - `requireToolUse` (boolean, user config): Require tool use (forces the LLM to always call this tool; default: false, as not every text has something to calculate)
            > **Tip:** Turn it on when every text has something to calculate. With it off, a model may work out an easy sum by itself, and even say that it used the tool.
            >
            > **Note:** When enabled, the node will retry tool calls up to the number of times set in [Max Tool Retries](/docs/nodes/ai/llm-process?activeTab=max-tool-retries#configuration) in the AI Data Processing Node.

        ![Math Tool Node](/img/nodes/ai-tool/math-tool.webp)
        ___
        (1) Provided by the [AI Data Processing Node](/docs/nodes/ai/llm-process) as a result of processing its input.
    </TabItem>
    <TabItem value="outputs" label="Outputs">
        - `result`: The exact answer. A decimal when there is no exact one, or when it's too long to read. When there is no answer, it says so: `Undefined` for `7/0`, `Not solved` for an equation the tool can't solve.
        - `decimal`: The answer as a decimal, when it reads differently from `result`.
        - `latex`: The result as LaTeX, for showing it as a formula.
        - In a solution, `n_1` stands for any whole number, and `c_1` for any value: `sin(x) = 0` gives `[pi * n_1]`.
        - `note`: Something to know about the result: it's an estimate, or solutions found by searching may not be all of them.
        - `error`: What is wrong with the expression, instead of the above, so the model can correct it and try again.

        **Example Output** for `1/3 + 2/7 * 5/11`:

        ```json
        {
            "result": "107/231",
            "decimal": "0.463203463203463203463",
            "latex": "\\frac{107}{231}"
        }
        ```
    </TabItem>
    <TabItem value="examples" label="Expressions">
        | To compute | Expression |
        |------------|------------|
        | 15% of 1,240 | `15/100 * 1240` |
        | A price rounded to cents | `round(1249.99 * 0.82, 2)` |
        | An equation | `solve(x^2 - 5x + 6 = 0, x)` |
        | Two equations | `solve([x + y = 5, x - y = 1], [x, y])` |
        | A formula for one of its quantities | `solve(A = P * (1 + r)^t, r)` |
        | The monthly rate of a loan of 10,000, repaid at 470 a month for 24 months | `solve(10000 = 470 * (1 - (1 + r)^-24)/r, r)` |
        | A derivative | `D(x^3 + 2x^2, x)` |
        | A second derivative | `D(x^3 + 2x^2, x, 2)` |
        | An integral from 0 to 3 | `integrate(x^2, x, 0, 3)` |
        | A limit | `limit(sin(x)/x, x, 0)` |
        | A sum for k from 1 to 100 | `sum(1/k^2, k, 1, 100)` |
        | A determinant | `det([[1, 2], [3, 4]])` |
        | A sample's standard deviation | `standardDeviation([2, 4, 9])` |

        Only this notation is accepted. Anything unclear is an error that tells the model what to write instead: `1/2(3 + 5)` can be read in two ways, `ax` could be a name or `a * x`, and `1,200` could be two values.

        Angles are in radians: 30 degrees is `30 * pi/180`. `log(x)` is base 10, `ln(x)` is the natural logarithm.
    </TabItem>
    <TabItem value="node-type" label="Node Type">
        - `ai-tool`
        - `toolSubtype`: `math`
    </TabItem>
</Tabs>

## Limits

- A calculation is stopped after 15 seconds.
- For an equation without a formula for its solution, such as `cos(x) = x` or a loan's interest rate, the tool searches for the real solutions. It can miss some, and the result's `note` says so. A system of such equations isn't solved.
- The tool computes what the model asks for, so a formula the model sets up wrongly still gives a wrong answer. To check it, ask in the node's prompt for the expression to be shown with the answer.
