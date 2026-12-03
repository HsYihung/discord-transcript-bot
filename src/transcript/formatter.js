import { formatOffset, formatDateTime } from '../utils/time.js';

/**
 * 將錄音結果整理成固定格式的 Markdown 逐字稿。
 * @param {import('../recorder/RecordingSession.js').RecordingSession} session
 * @param {string} providerName
 */
export function formatTranscript(session, providerName) {
  const participants = [...new Set(session.segments.map((s) => s.displayName))];
  const speakingCounts = countSpeaking(session.segments);

  const lines = [
    '# 語音逐字稿',
    '',
    `- 頻道：${session.voiceChannel.name}`,
    `- 開始時間：${formatDateTime(session.startedAt)}`,
    `- 結束時間：${formatDateTime(session.endedAt)}`,
    `- 錄音長度：${formatOffset(session.endedAt - session.startedAt)}`,
    `- 參與者：${participants.length > 0 ? participants.join('、') : '（無人發言）'}`,
    `- 發言次數：${speakingCounts.length > 0 ? speakingCounts.map(([name, n]) => `${name} ${n} 次`).join('、') : '（無）'}`,
    `- 辨識引擎：${providerName}`,
    '',
    '---',
    '',
  ];

  if (session.segments.length === 0) {
    lines.push('（本次錄音沒有偵測到任何發言）');
  }

  for (const seg of session.segments) {
    const time = formatOffset(seg.startMs);
    if (seg.error) {
      lines.push(`[${time}] ${seg.displayName}：（辨識失敗：${seg.error}）`);
    } else if (seg.text) {
      lines.push(`[${time}] ${seg.displayName}：${seg.text}`);
    }
    // text 為空字串（無語音內容）的段落直接略過
  }

  return lines.join('\n') + '\n';
}

/**
 * 每位參與者實際有內容的發言段數（辨識失敗與空白段落不算），依次數由多到少排列，同次數依名稱排序。
 * @param {Array<{displayName: string, text?: string, error?: string}>} segments
 * @returns {Array<[string, number]>}
 */
export function countSpeaking(segments) {
  const counts = new Map();
  for (const seg of segments) {
    if (seg.error || !seg.text) continue;
    counts.set(seg.displayName, (counts.get(seg.displayName) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}
