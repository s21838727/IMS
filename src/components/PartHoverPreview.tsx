import React, { useState } from 'react';
import { ExternalLink, Image as ImageIcon } from 'lucide-react';

interface PartItem {
  id?: string;
  code: string;
  name: string;
  imageUrl?: string;
  [key: string]: any;
}

interface PartHoverPreviewProps {
  code: string;
  name: string;
  parts: PartItem[];
  children?: React.ReactNode;
  className?: string;
}

export function getGoogleDriveEmbedUrl(url: string): string {
  if (!url) return '';
  const trimmed = url.trim();
  const match = trimmed.match(/\/d\/([a-zA-Z0-9-_]+)/);
  if (match) {
    const fileId = match[1];
    return `https://lh3.googleusercontent.com/d/${fileId}`;
  }
  return trimmed;
}

export const PartHoverPreview: React.FC<PartHoverPreviewProps> = ({
  code,
  name,
  parts,
  children,
  className = ''
}) => {
  const [isHovered, setIsHovered] = useState(false);
  const [imgError, setImgError] = useState(false);

  // Find part matching code or name in parts
  const matchedPart = parts.find(
    p =>
      (code && p.code && p.code.toLowerCase() === code.toLowerCase()) ||
      (name && p.name && p.name === name)
  );

  const imageUrl = matchedPart?.imageUrl || '';
  const embedUrl = getGoogleDriveEmbedUrl(imageUrl);

  return (
    <span
      className={`relative inline-block cursor-help ${className}`}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => {
        setIsHovered(false);
        setImgError(false);
      }}
    >
      {children || <span>{code || name}</span>}

      {isHovered && (
        <div className="absolute z-50 left-0 bottom-full mb-2 w-72 bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-700 p-4 text-left animate-in fade-in zoom-in-95 duration-150 pointer-events-auto">
          <div className="flex items-center justify-between mb-2 pb-2 border-b border-slate-100 dark:border-slate-800">
            <span className="text-xs font-mono font-bold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/50 px-2 py-0.5 rounded">
              {code}
            </span>
            <span className="text-xs text-slate-500">庫存量 Q 欄圖面</span>
          </div>
          <div className="font-bold text-slate-900 dark:text-white text-sm mb-2.5 line-clamp-2">
            {name}
          </div>

          {imageUrl ? (
            <div className="space-y-2">
              {!imgError ? (
                <div className="relative w-full h-40 bg-slate-50 dark:bg-slate-800 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 flex items-center justify-center">
                  <img
                    src={embedUrl}
                    alt={name}
                    className="w-full h-full object-contain p-1"
                    onError={() => setImgError(true)}
                  />
                </div>
              ) : (
                <div className="w-full h-24 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 flex flex-col items-center justify-center text-slate-400 text-xs gap-1">
                  <ImageIcon className="w-6 h-6 text-slate-400" />
                  <span>圖面預覽載入失敗</span>
                </div>
              )}
              <a
                href={imageUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-1.5 w-full py-2 bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/60 dark:hover:bg-blue-900/60 text-blue-600 dark:text-blue-300 rounded-xl text-xs font-bold transition-colors"
                onClick={e => e.stopPropagation()}
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>在新視窗開啟完整圖面連結</span>
              </a>
            </div>
          ) : (
            <div className="w-full h-24 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-100 dark:border-slate-800 flex flex-col items-center justify-center text-slate-400 text-xs gap-1">
              <ImageIcon className="w-5 h-5 text-slate-300 dark:text-slate-600" />
              <span>此零件於庫存量分頁 Q 欄無圖面連結</span>
            </div>
          )}
        </div>
      )}
    </span>
  );
};
