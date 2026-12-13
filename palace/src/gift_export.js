import { zipSync } from 'three/addons/libs/fflate.module.js';
import { renderLuxuryPostcard } from './royal_keepsake_card.js';

// Preview, standalone PNG and the ZIP's PNG share one freshly drawn canvas.
export function renderKeepsakePostcard(sourceCanvas, { theme, dedication, wish }) {
  const signature = [dedication.sender.trim(), wish || '愿望星'].filter(Boolean).join(' ✦ ');
  return renderLuxuryPostcard(sourceCanvas, { theme, dedication, date: new Date(), signature });
}

function imageBytes(url) {
  const header = /^data:image\/(png|jpe?g);base64,/i.exec(url);
  if (!header) throw new Error('图片需要 PNG 或 JPEG 格式');
  const binary = atob(url.slice(header[0].length));
  if (!binary.length) throw new Error('图片为空');
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return { bytes, ext: header[1].toLowerCase() === 'png' ? 'png' : 'jpg' };
}

// All inputs come from the current session and the cards' locally saved images.
// Return the same bytes that are downloaded so the archive can be checked offline.
export function exportKeepsakeZip({ postcardDataUrl, wishes = [], blessings = [], themeName, dedication }) {
  const postcard = imageBytes(postcardDataUrl);
  if (postcard.ext !== 'png') throw new Error('明信片需要 PNG 格式');
  const files = { '明信片_2K留念.png': postcard.bytes };
  const lines = [
    '✦  皇家冬宫  ·  圣诞祝福与心愿手记  ✦', '',
    `今夜的冬宫  ·  ${themeName || '暖金冬夜'}`, '',
  ];
  if (dedication) {
    const recipient = dedication.recipient?.trim();
    const sender = dedication.sender?.trim();
    const letter = dedication.letter?.trim();
    if (recipient) lines.push(`致：${recipient}`, '');
    if (letter) lines.push(...letter.split(/\r\n?|\n/), '');
    if (sender) lines.push(`来自：${sender}`, '');
  }
  lines.push('❄  随天灯升空的心愿', '');
  if (!wishes.length) lines.push('留一盏灯，等下一个心愿。');
  wishes.forEach((wish,i) => lines.push(`${i+1}. ${wish.text ?? wish}`));
  lines.push('', '❄  写在卡片背面的祝福');
  blessings.forEach((entry,i) => {
    const card = typeof entry === 'string' ? { blessing: entry } : entry;
    const number = String(i+1).padStart(2,'0');
    lines.push('', `〔${number}〕 ${card.photoCaption || '圣诞贺卡'}`, card.blessing || '');
    if (card.signature) lines.push(`    ${card.signature}`);
    if (card.photoDataUrl) {
      const { bytes, ext } = imageBytes(card.photoDataUrl);
      files[`卡片照片_${number}.${ext}`] = bytes;
    }
  });
  lines.push('', '愿你每一次翻开这封手记，都能想起冬宫亮灯的那一刻。', '');
  files['圣诞祝福与心愿手记.txt'] = new TextEncoder().encode(lines.join('\r\n'));
  const bytes = zipSync(files, { level: 0 });
  if (typeof document !== 'undefined') {
    const link = document.createElement('a');
    const url = URL.createObjectURL(new Blob([bytes], { type: 'application/zip' }));
    link.href = url;
    link.download = '皇家冬宫圣诞纪念礼盒.zip';
    try {
      link.click();
    } finally {
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    }
  }
  return bytes;
}
