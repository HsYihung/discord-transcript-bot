/**
 * 段落的發言者（依顯示名稱去重，依第一次出現的順序）。
 * 逐字稿的參與者清單與 /status 的已發言人數共用這一套算法。
 * @param {{ displayName: string }[]} segments
 * @returns {string[]}
 */
export function speakersOf(segments) {
  return [...new Set(segments.map((s) => s.displayName))];
}
