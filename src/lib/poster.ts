import { EMOTIONS } from './emotions';
import type { AnalysisResult, Names, WeatherBand } from './types';

const W = 1080;
const H = 1440;

const COLORS = {
  paper: '#F5EFE4',
  card: '#FFFDF8',
  ink: '#24221E',
  soft: '#5D574D',
  faint: '#857E72',
  line: '#E1D8C9',
  coral: '#D65E48',
  coralSoft: '#F9E3DB',
  sage: '#4E7566',
  sageSoft: '#E2EEE8',
  butter: '#EDC36A',
};

const WEATHER_COLORS: Record<WeatherBand, { color: string; bg: string }> = {
  clear: { color: '#3F6F5D', bg: '#E3F0E8' },
  breeze: { color: '#3F6F5D', bg: '#E8F1EC' },
  cloudy: { color: '#8A6425', bg: '#FBF0D8' },
  drizzle: { color: '#8A4A3D', bg: '#F8E4DE' },
  storm: { color: '#7B352B', bg: '#F5DCD5' },
};

const SERIF = '"Noto Serif SC Variable", "Songti SC", "SimSun", serif';
const SANS = '"Microsoft YaHei", "PingFang SC", "Noto Sans SC", sans-serif';

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

function drawLines(
  ctx: CanvasRenderingContext2D,
  lines: string[],
  x: number,
  y: number,
  lineHeight: number,
): number {
  lines.forEach((line, index) => {
    ctx.fillText(line, x, y + index * lineHeight, W - x * 2);
  });
  return y + lines.length * lineHeight;
}

function splitLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const lines: string[] = [];
  const noLineStart = new Set(Array.from('，。、；：？！）】》」』〉…,.!?;:)]}'));
  const noLineEnd = new Set(Array.from('（【《「『〈([{'));
  for (const paragraph of text.split('\n')) {
    let current = '';
    for (const char of paragraph) {
      const next = current + char;
      if (current && ctx.measureText(next).width > maxWidth) {
        if (noLineStart.has(char)) {
          // Keep closing punctuation attached to the previous word; a tiny
          // overhang looks better than a line that begins with "，".
          current = next;
          continue;
        }
        let carry = '';
        let head = current;
        while (head && noLineEnd.has(head[head.length - 1])) {
          carry = head[head.length - 1] + carry;
          head = head.slice(0, -1);
        }
        if (head) lines.push(head);
        current = carry + char;
      } else {
        current = next;
      }
    }
    if (current) lines.push(current);
  }
  if (lines.length <= maxLines) return lines;
  const trimmed = lines.slice(0, maxLines);
  let last = trimmed[maxLines - 1];
  while (last.length > 1 && ctx.measureText(`${last}…`).width > maxWidth) {
    last = last.slice(0, -1);
  }
  trimmed[maxLines - 1] = `${last}…`;
  return trimmed;
}

function font(ctx: CanvasRenderingContext2D, spec: string, family: 'serif' | 'sans'): void {
  ctx.font = spec.replace('FAMILY', family === 'serif' ? SERIF : SANS);
}

function drawHeartMark(ctx: CanvasRenderingContext2D, x: number, y: number, size: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 44, size / 44);
  ctx.fillStyle = COLORS.coral;
  ctx.beginPath();
  ctx.moveTo(22, 36);
  ctx.bezierCurveTo(17, 32, 5, 24.5, 5, 15.5);
  ctx.bezierCurveTo(5, 10.3, 9.2, 6, 14.6, 6);
  ctx.bezierCurveTo(17.7, 6, 20.3, 7.5, 22, 9.8);
  ctx.bezierCurveTo(23.7, 7.5, 26.3, 6, 29.4, 6);
  ctx.bezierCurveTo(34.8, 6, 39, 10.3, 39, 15.5);
  ctx.bezierCurveTo(39, 24.5, 27, 32, 22, 36);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = COLORS.card;
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(14.5, 17.5);
  ctx.quadraticCurveTo(17.2, 20.4, 14.5, 23.5);
  ctx.moveTo(29.5, 17.5);
  ctx.quadraticCurveTo(26.8, 20.4, 29.5, 23.5);
  ctx.stroke();
  ctx.restore();
}

function drawPill(
  ctx: CanvasRenderingContext2D,
  text: string,
  right: number,
  top: number,
  bg: string,
  color: string,
): void {
  font(ctx, '600 24px FAMILY', 'sans');
  const width = Math.ceil(ctx.measureText(text).width) + 48;
  const height = 54;
  const x = right - width;
  roundRect(ctx, x, top, width, height, 27);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + width / 2, top + height / 2 + 1);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
}

function drawEmotionStat(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  label: string,
  score: number,
  color: string,
): void {
  font(ctx, '600 26px FAMILY', 'sans');
  ctx.fillStyle = COLORS.ink;
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x, y + 10);
  ctx.textAlign = 'right';
  ctx.fillStyle = COLORS.soft;
  font(ctx, '500 22px FAMILY', 'sans');
  ctx.fillText(String(score), x + width, y + 10);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ECE4D8';
  roundRect(ctx, x, y + 34, width, 10, 5);
  ctx.fill();
  ctx.fillStyle = color;
  roundRect(ctx, x, y + 34, Math.max(14, (width * Math.min(100, score)) / 100), 10, 5);
  ctx.fill();
  ctx.textBaseline = 'top';
}

export async function downloadReportPoster(
  analysis: AnalysisResult,
  names: Names,
  appUrl: string,
): Promise<void> {
  if (typeof document === 'undefined') return;
  await document.fonts?.ready;
  try {
    await Promise.all([
      document.fonts.load(`600 70px ${SERIF}`, `${analysis.headline}心译`),
      document.fonts.load(`400 28px ${SANS}`, analysis.summary),
    ]);
  } catch {
    // System fallback fonts are fine.
  }

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('当前浏览器无法生成图片。');

  // Paper background and soft shapes.
  ctx.fillStyle = COLORS.paper;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(213, 94, 72, 0.10)';
  ctx.beginPath();
  ctx.arc(1040, 60, 310, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(78, 117, 102, 0.09)';
  ctx.beginPath();
  ctx.arc(12, 1400, 280, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(237, 195, 106, 0.20)';
  ctx.beginPath();
  ctx.arc(890, 1250, 140, 0, Math.PI * 2);
  ctx.fill();

  // Header.
  drawHeartMark(ctx, 70, 54, 56);
  font(ctx, '600 39px FAMILY', 'serif');
  ctx.fillStyle = COLORS.ink;
  ctx.textBaseline = 'top';
  ctx.fillText('心译', 140, 54);
  font(ctx, '500 18px FAMILY', 'sans');
  ctx.fillStyle = COLORS.faint;
  ctx.fillText('XINYI  ·  对话情绪解读', 142, 100);
  const weather = WEATHER_COLORS[analysis.weather.band];
  drawPill(ctx, `${analysis.weather.label} · ${analysis.weather.tension}`, 1008, 64, weather.bg, weather.color);
  ctx.strokeStyle = COLORS.line;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(72, 142);
  ctx.lineTo(1008, 142);
  ctx.stroke();

  // Headline.
  font(ctx, '600 72px FAMILY', 'serif');
  ctx.fillStyle = COLORS.ink;
  const headlineLines = splitLines(ctx, analysis.headline, 930, 2);
  const headlineBottom = drawLines(ctx, headlineLines, 76, 190, 94);

  // Summary.
  font(ctx, '400 28px FAMILY', 'sans');
  ctx.fillStyle = COLORS.soft;
  const summaryTop = headlineBottom + 20;
  const summaryLines = splitLines(ctx, analysis.summary, 922, 3);
  const summaryBottom = drawLines(ctx, summaryLines, 78, summaryTop, 46);

  // Main insight card.
  const cardTop = Math.max(578, summaryBottom + 32);
  const cardHeight = 442;
  ctx.save();
  ctx.shadowColor = 'rgba(59, 40, 19, 0.10)';
  ctx.shadowBlur = 42;
  ctx.shadowOffsetY = 18;
  roundRect(ctx, 64, cardTop, 952, cardHeight, 34);
  ctx.fillStyle = COLORS.card;
  ctx.fill();
  ctx.restore();
  roundRect(ctx, 64, cardTop, 952, cardHeight, 34);
  ctx.strokeStyle = 'rgba(36, 34, 30, 0.08)';
  ctx.lineWidth = 2;
  ctx.stroke();

  const leadSubtext = analysis.subtexts.find((item) => !item.generic) ?? analysis.subtexts[0];
  if (leadSubtext) {
    font(ctx, '600 22px FAMILY', 'sans');
    ctx.fillStyle = COLORS.coral;
    ctx.fillText('最容易被忽略的一句', 106, cardTop + 38);
    const speakerName = leadSubtext.speaker === 'me' ? names.me : names.partner;
    font(ctx, '500 21px FAMILY', 'sans');
    ctx.fillStyle = COLORS.faint;
    ctx.textAlign = 'right';
    ctx.fillText(speakerName, 974, cardTop + 38);
    ctx.textAlign = 'left';

    font(ctx, '600 45px FAMILY', 'serif');
    ctx.fillStyle = COLORS.ink;
    const quoteLines = splitLines(ctx, `“${leadSubtext.quote}”`, 850, 2);
    const quoteBottom = drawLines(ctx, quoteLines, 106, cardTop + 86, 60);

    ctx.strokeStyle = COLORS.line;
    ctx.beginPath();
    ctx.moveTo(106, quoteBottom + 10);
    ctx.lineTo(974, quoteBottom + 10);
    ctx.stroke();
    const metaTop = quoteBottom + 26;
    font(ctx, '600 20px FAMILY', 'sans');
    ctx.fillStyle = COLORS.faint;
    ctx.fillText('字面上', 106, metaTop);
    font(ctx, '400 25px FAMILY', 'sans');
    ctx.fillStyle = COLORS.soft;
    const surfaceLines = splitLines(ctx, leadSubtext.surface, 820, 1);
    drawLines(ctx, surfaceLines, 190, metaTop - 3, 34);

    font(ctx, '600 20px FAMILY', 'sans');
    ctx.fillStyle = COLORS.coral;
    ctx.fillText('心里可能在想', 106, metaTop + 46);
    font(ctx, '600 30px FAMILY', 'serif');
    ctx.fillStyle = COLORS.ink;
    const heartLines = splitLines(ctx, leadSubtext.heart, 760, 2);
    drawLines(ctx, heartLines, 230, metaTop + 39, 42);

    const needTop = cardTop + cardHeight - 54;
    font(ctx, '600 20px FAMILY', 'sans');
    ctx.fillStyle = COLORS.coral;
    ctx.fillText('真正需要', 106, needTop);
    font(ctx, '600 26px FAMILY', 'serif');
    ctx.fillStyle = COLORS.ink;
    const needLines = splitLines(ctx, leadSubtext.need, 735, 1);
    drawLines(ctx, needLines, 204, needTop - 4, 34);
  } else {
    font(ctx, '600 22px FAMILY', 'sans');
    ctx.fillStyle = COLORS.sage;
    ctx.fillText('这段对话里的亮光', 106, cardTop + 38);
    const warm = analysis.emotions.find((emotion) => emotion.warm) ?? analysis.emotions[0];
    font(ctx, '600 46px FAMILY', 'serif');
    ctx.fillStyle = COLORS.ink;
    const quoteLines = warm?.evidence[0]
      ? splitLines(ctx, `“${warm.evidence[0].quote}”`, 830, 2)
      : ['“谢谢你愿意听我说这些。”'];
    drawLines(ctx, quoteLines, 106, cardTop + 92, 62);
    font(ctx, '400 28px FAMILY', 'sans');
    ctx.fillStyle = COLORS.soft;
    const body = warm
      ? `这句话里，藏着「${warm.label}」。当感受被直接说出来，关系就多了一条可以靠近的路。`
      : analysis.headline.replace(/\n/g, ' ');
    drawLines(ctx, splitLines(ctx, body, 830, 3), 106, cardTop + 244, 46);
  }

  // Bottom mini cards.
  const bottomTop = cardTop + cardHeight + 32;
  const bottomHeight = 208;
  roundRect(ctx, 64, bottomTop, 462, bottomHeight, 28);
  ctx.fillStyle = 'rgba(255, 253, 248, 0.82)';
  ctx.fill();
  roundRect(ctx, 554, bottomTop, 462, bottomHeight, 28);
  ctx.fill();
  ctx.strokeStyle = 'rgba(36, 34, 30, 0.07)';
  ctx.lineWidth = 2;
  roundRect(ctx, 64, bottomTop, 462, bottomHeight, 28);
  ctx.stroke();
  roundRect(ctx, 554, bottomTop, 462, bottomHeight, 28);
  ctx.stroke();

  font(ctx, '600 20px FAMILY', 'sans');
  ctx.fillStyle = COLORS.faint;
  ctx.fillText('情绪线索', 96, bottomTop + 28);
  ctx.fillText('沟通卡点', 586, bottomTop + 28);
  const topEmotions = analysis.emotions.slice(0, 3);
  topEmotions.forEach((emotion, index) => {
    const meta = EMOTIONS[emotion.key];
    drawEmotionStat(ctx, 96, bottomTop + 68 + index * 44, 396, emotion.label, emotion.score, meta.color);
  });
  if (analysis.frictions[0]) {
    font(ctx, '600 30px FAMILY', 'serif');
    ctx.fillStyle = COLORS.ink;
    ctx.fillText(analysis.frictions[0].title, 586, bottomTop + 68);
    font(ctx, '400 23px FAMILY', 'sans');
    ctx.fillStyle = COLORS.soft;
    drawLines(ctx, splitLines(ctx, analysis.frictions[0].tagline, 380, 2), 586, bottomTop + 116, 36);
    font(ctx, '500 19px FAMILY', 'sans');
    ctx.fillStyle = COLORS.coral;
    ctx.fillText(`以及其他 ${Math.max(0, analysis.frictions.length - 1)} 个需要留意的卡点`, 586, bottomTop + 174);
  } else {
    font(ctx, '600 30px FAMILY', 'serif');
    ctx.fillStyle = COLORS.ink;
    ctx.fillText('这段对话，没有明显卡点', 586, bottomTop + 68);
    font(ctx, '400 23px FAMILY', 'sans');
    ctx.fillStyle = COLORS.soft;
    drawLines(ctx, splitLines(ctx, '感受被说得比较清楚，也保留了听见彼此的空间。', 380, 2), 586, bottomTop + 116, 36);
  }

  // Footer.
  ctx.strokeStyle = COLORS.line;
  ctx.beginPath();
  ctx.moveTo(72, 1322);
  ctx.lineTo(1008, 1322);
  ctx.stroke();
  font(ctx, '600 31px FAMILY', 'serif');
  ctx.fillStyle = COLORS.ink;
  ctx.fillText('把没说出口的，轻轻翻译给 TA 听。', 76, 1348);
  font(ctx, '400 20px FAMILY', 'sans');
  ctx.fillStyle = COLORS.faint;
  const displayUrl = appUrl.replace(/^https?:\/\//, '').replace(/\/$/, '');
  ctx.fillText(displayUrl.slice(0, 72), 78, 1396);
  ctx.textAlign = 'right';
  ctx.fillText('对话只在浏览器里分析', 1004, 1396);
  ctx.textAlign = 'left';

  await new Promise<void>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('生成图片失败，请再试一次。'));
        return;
      }
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      link.href = url;
      link.download = `xinyi-report-${stamp}.png`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      resolve();
    }, 'image/png');
  });
}
