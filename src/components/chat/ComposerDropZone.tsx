import { Image as ImageIcon, Link2, SlidersHorizontal, Upload, X } from 'lucide-react';
import { useWorkspaceText } from '../../lib/workspaceI18n';

interface ComposerDropZoneProps {
  isDraggingOver: boolean;
  onClose: () => void;
  onBrowseFiles: () => void;
  onBrowsePhotos: () => void;
  onOpenLinkInput: () => void;
  onToggleContextDrawer: () => void;
}

export function ComposerDropZone({
  isDraggingOver,
  onClose,
  onBrowseFiles,
  onBrowsePhotos,
  onOpenLinkInput,
  onToggleContextDrawer,
}: ComposerDropZoneProps) {
  const wt = useWorkspaceText();

  return (
    <div
      data-testid="chat-dropzone"
      className="mx-3 mt-3 rounded-xl border-2 border-dashed border-indigo-400/80 bg-indigo-500/10 px-4 py-5 text-center space-y-3 relative"
    >
      {!isDraggingOver && (
        <button
          type="button"
          onClick={onClose}
          aria-label="Close drop zone"
          className="absolute top-2 right-2 rounded-full p-1 text-indigo-400 hover:bg-indigo-500/15 hover:text-indigo-600"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
      <div className="space-y-0.5">
        <p className="text-sm font-semibold text-indigo-600 dark:text-indigo-300">
          {wt('dropZoneTitle')}
        </p>
        <p className="text-xs text-slate-600">
          {wt('dropZoneSubtitle')}
        </p>
      </div>
      <div className="flex items-center justify-center gap-3">
        <button
          type="button"
          onClick={onBrowseFiles}
          aria-label={wt('attachFile')}
          title={wt('attachFile')}
          className="h-10 w-10 rounded-full bg-indigo-600 text-white hover:bg-indigo-700 shadow-xs inline-flex items-center justify-center transition-transform hover:scale-105"
        >
          <Upload className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={onBrowsePhotos}
          aria-label={wt('attachPhoto')}
          title={wt('attachPhoto')}
          className="h-10 w-10 rounded-full bg-indigo-600 text-white hover:bg-indigo-700 shadow-xs inline-flex items-center justify-center transition-transform hover:scale-105"
        >
          <ImageIcon className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={onOpenLinkInput}
          aria-label={wt('attachLink')}
          title={wt('attachLink')}
          className="h-10 w-10 rounded-full bg-indigo-600 text-white hover:bg-indigo-700 shadow-xs inline-flex items-center justify-center transition-transform hover:scale-105"
        >
          <Link2 className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={onToggleContextDrawer}
          aria-label={wt('chatToggleContext')}
          title={wt('chatToggleContext')}
          className="h-10 w-10 rounded-full bg-indigo-600 text-white hover:bg-indigo-700 shadow-xs inline-flex items-center justify-center transition-transform hover:scale-105"
        >
          <SlidersHorizontal className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
