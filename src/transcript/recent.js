import fs from 'node:fs/promises';
import path from 'node:path';

/** 逐字稿檔名：transcript-<YYYYMMDD-HHmmss>.md（與停止錄音時存檔的命名相同） */
const TRANSCRIPT_FILENAME = /^transcript-\d{8}-\d{6}\.md$/;
const CHANNEL_LINE = /^- 頻道：(.+)$/;
const STARTED_AT_LINE = /^- 開始時間：(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2})$/;
/** 發言行：[HH:MM:SS] <發言者名稱>：<文字>（含「辨識失敗」行） */
const UTTERANCE_LINE = /^\[\d{2}:\d{2}:\d{2}\] .+：/;

export const DEFAULT_RECENT_COUNT = 5;
export const MIN_RECENT_COUNT = 1;
export const MAX_RECENT_COUNT = 10;
export const NO_TRANSCRIPTS_MESSAGE = '目前還沒有逐字稿';

export function isTranscriptFilename(name) {
  return TRANSCRIPT_FILENAME.test(name);
}

/**
 * 從逐字稿內容讀出頻道、開始時間與發言段數；檔頭讀不到頻道或開始時間時回 null。
 * 檔頭到第一個 `---` 為止，之後的發言行才算段數。
 * @param {string} text
 * @returns {{ channel: string, startedAt: string, utterances: number } | null}
 */
export function parseTranscript(text) {
  const lines = text.split(/\r?\n/);
  const separator = lines.indexOf('---');
  if (separator < 0) return null;
  let channel = null;
  let startedAt = null;
  for (const line of lines.slice(0, separator)) {
    const channelMatch = CHANNEL_LINE.exec(line);
    if (channelMatch) channel = channelMatch[1];
    const startedMatch = STARTED_AT_LINE.exec(line);
    if (startedMatch) startedAt = startedMatch[1];
  }
  if (channel === null || startedAt === null) return null;
  const utterances = lines.slice(separator + 1).filter((line) => UTTERANCE_LINE.test(line)).length;
  return { channel, startedAt, utterances };
}

/**
 * 逐字稿資料夾裡最近的 `count` 份逐字稿，新到舊。資料夾不存在時回空陣列；
 * 不是逐字稿、讀不到或檔頭不符的檔案略過。只讀不寫。
 * @param {string} dir
 * @param {number} count
 */
export async function listRecentTranscripts(dir, count) {
  let names;
  try {
    names = await fs.readdir(dir);
  } catch (err) {
    if (err.code === 'ENOENT') return [];
    throw err;
  }
  const transcripts = [];
  for (const name of names.filter(isTranscriptFilename)) {
    let text;
    try {
      text = await fs.readFile(path.join(dir, name), 'utf8');
    } catch {
      continue;
    }
    const parsed = parseTranscript(text);
    if (parsed) transcripts.push({ ...parsed, filename: name });
  }
  // 開始時間是固定寬度的 YYYY-MM-DD HH:mm:ss，字串比較即時間先後；同一秒時以檔名排
  transcripts.sort(
    (a, b) => b.startedAt.localeCompare(a.startedAt) || b.filename.localeCompare(a.filename),
  );
  return transcripts.slice(0, count);
}

/** 回覆內容：每份一行「<開始時間> ｜ <頻道名稱> ｜ <發言段數> 段 ｜ <檔名>」 */
export function formatRecentReply(transcripts) {
  if (transcripts.length === 0) return NO_TRANSCRIPTS_MESSAGE;
  return transcripts
    .map((t) => `${t.startedAt} ｜ ${t.channel} ｜ ${t.utterances} 段 ｜ ${t.filename}`)
    .join('\n');
}
