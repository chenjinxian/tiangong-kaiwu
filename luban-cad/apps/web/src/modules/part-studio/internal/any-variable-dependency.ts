/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * Any 只读变量的依赖扫描（B1-PARAMS-FIX2 P1-1/P1-2/P2-4 单一实现）。
 *
 * legacy `type:"any"` 是只读透传类型，**永不参与数值求值**（P-1=A）。
 * 数值消费者（草图尺寸表达式、特征表达式、变量草稿/预览、`#` 补全）必须
 * 先扫描“直接引用 + 变量依赖链传递引用”，命中即拒绝；不得先走 legacy
 * `evaluateVariableTable` 把 Any 当成 number。
 *
 * - 纯函数、循环安全（visited 防环）；返回首个命中的 Any 变量名（确定性：
 *   按表达式引用首次出现顺序深度优先）。
 * - 变量名查表按输入顺序取首个定义（重复名由求值器单独报错）。
 * - 未定义引用不在此报错（留给求值器的 unknownVariable）。
 * - 非数值类型（Any）命中；`type` 缺省按 length（S1 旧变量语义）。
 */
import {
  collectVariableReferences,
  type VariableDto,
  type VariableType,
} from '@luban-cad/shared';

/** 依赖扫描所需的最小变量形状（草稿提议表不需要 id）。 */
export interface VariableDependencyLike {
  name: string;
  expression: string;
  type?: VariableType;
}

/** 表达式直接或经变量依赖链引用 Any → 返回该 Any 变量名；否则 undefined。 */
export function findAnyVariableDependency(
  text: string,
  variables: readonly VariableDependencyLike[],
): string | undefined {
  const byName = new Map<string, VariableDependencyLike>();
  for (const variable of variables) {
    if (!byName.has(variable.name))
      byName.set(variable.name, variable);
  }
  const visited = new Set<string>();
  const visit = (expressionText: string): string | undefined => {
    for (const name of collectVariableReferences(expressionText)) {
      if (visited.has(name))
        continue;
      visited.add(name);
      const variable = byName.get(name);
      if (variable === undefined)
        continue;
      if ((variable.type ?? 'length') === 'any')
        return name;
      const transitive = visit(variable.expression);
      if (transitive !== undefined)
        return transitive;
    }
    return undefined;
  };
  return visit(text);
}

/**
 * 某变量（按名称）自身或其依赖链是否命中 Any。用于 `#` 补全过滤：
 * Any 行与依赖 Any 的数值变量都不能作为数值输入建议。
 */
export function variableHasAnyDependency(
  name: string,
  variables: readonly VariableDto[],
): boolean {
  return findAnyVariableDependency(`#${name}`, variables) !== undefined;
}
