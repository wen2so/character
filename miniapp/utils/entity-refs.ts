/**
 * 实体引用工具：存储层一律存 ID，显示层反查名称。
 * 旧数据（曾手打名字/历史版本存名字）在加载期做一次幂等归一化：
 * 名字能匹配到列表项的自动转成 ID（下次保存落库），匹配不到的保留原值兜底。
 */

export interface EntityRef {
  id: string;
  name: string;
}

/** 把存储的引用列表（可能是 ID 或旧名字）归一化为 ID 列表。 */
export function resolveRefs(values: string[] | undefined, options: EntityRef[]): string[] {
  if (!Array.isArray(values)) return [];
  const byId = new Map(options.map((o) => [o.id, o]));
  const byName = new Map(options.map((o) => [o.name, o.id]));
  return values.map((v) => {
    if (byId.has(v)) return v;
    const idByName = byName.get(v);
    return idByName ?? v; // 匹配不到：保留原值（自定义引用兜底）
  });
}

/** 由 ID 列表生成显示名列表（找不到的显示原值）。 */
export function refNames(values: string[], options: EntityRef[]): string[] {
  const byId = new Map(options.map((o) => [o.id, o.name]));
  return values.map((v) => byId.get(v) ?? v);
}
