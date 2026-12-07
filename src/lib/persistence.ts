import type { ChatAttachment, ChatMessage, ChatSession, ProjectWorkspace } from '../types/harness';

export const STORAGE_KEYS = {
  chats: 'tandem_personal_chats_v1',
  projects: 'tandem_personal_projects_v1',
  skills: 'tandem_personal_skills_v1',
  connectors: 'tandem_personal_connectors_v1',
  plans: 'tandem_personal_plans_v2',
  runs: 'tandem_personal_runs_v2',
  preferredChannel: 'tandem_preferred_channel_v1',
} as const;

export function loadStored<T>(
  key: string,
  fallback: T,
  storage: Pick<Storage, 'getItem'> | undefined = typeof window !== 'undefined'
    ? window.localStorage
    : undefined
): T {
  if (!storage) return fallback;
  try {
    const raw = storage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function stripMessagePreviews(messages: ChatMessage[]): {
  messages: ChatMessage[];
  strippedCount: number;
} {
  let strippedCount = 0;
  const nextMessages = messages.map((msg) => {
    if (!msg.attachments || msg.attachments.length === 0) return msg;
    let changed = false;
    const nextAttachments: ChatAttachment[] = msg.attachments.map((att) => {
      if (att.previewUrl) {
        changed = true;
        strippedCount += 1;
        const { previewUrl: _omitted, ...rest } = att;
        return { ...rest, previewStripped: true };
      }
      return att;
    });
    return changed ? { ...msg, attachments: nextAttachments } : msg;
  });
  return { messages: nextMessages, strippedCount };
}

export function stripHeavyAttachmentPreviewsFromChats(chats: ChatSession[]): {
  data: ChatSession[];
  strippedCount: number;
} {
  let strippedCount = 0;
  const data = chats.map((chat) => {
    const res = stripMessagePreviews(chat.messages);
    strippedCount += res.strippedCount;
    return res.strippedCount > 0 ? { ...chat, messages: res.messages } : chat;
  });
  return { data, strippedCount };
}

export function stripHeavyAttachmentPreviewsFromProjects(
  projects: ProjectWorkspace[]
): {
  data: ProjectWorkspace[];
  strippedCount: number;
} {
  let strippedCount = 0;
  const data = projects.map((project) => {
    let projectStripped = 0;
    const nextChatMessages = project.chatMessages
      ? stripMessagePreviews(project.chatMessages)
      : null;
    if (nextChatMessages) {
      projectStripped += nextChatMessages.strippedCount;
    }

    const nextThreads = project.threads
      ? project.threads.map((thread) => {
          const res = stripMessagePreviews(thread.messages);
          projectStripped += res.strippedCount;
          return res.strippedCount > 0 ? { ...thread, messages: res.messages } : thread;
        })
      : undefined;

    strippedCount += projectStripped;
    if (projectStripped === 0) return project;
    return {
      ...project,
      chatMessages: nextChatMessages ? nextChatMessages.messages : project.chatMessages,
      threads: nextThreads ?? project.threads,
    };
  });
  return { data, strippedCount };
}

export interface SafeWriteOptions<T> {
  storage?: Pick<Storage, 'setItem'>;
  compact?: (value: T) => { data: T; strippedCount: number };
  onWarning?: (message: string) => void;
}

export function safeWriteStorage<T>(
  key: string,
  value: T,
  options?: SafeWriteOptions<T>
): boolean {
  const storage =
    options?.storage ??
    (typeof window !== 'undefined' ? window.localStorage : undefined);
  if (!storage) return false;

  try {
    storage.setItem(key, JSON.stringify(value));
    return true;
  } catch (err) {
    if (options?.compact) {
      const compacted = options.compact(value);
      if (compacted.strippedCount > 0) {
        try {
          storage.setItem(key, JSON.stringify(compacted.data));
          options.onWarning?.(
            `Browser storage limit reached: ${compacted.strippedCount} image preview(s) were omitted from saved history so your text and project data remain intact.`
          );
          return true;
        } catch {
          // Fall through to failure warning
        }
      }
    }
    const reason = err instanceof Error ? err.message : 'Storage quota exceeded';
    options?.onWarning?.(
      `Could not persist "${key}" to browser storage (${reason}). Export or clear older runs to free space.`
    );
    return false;
  }
}

/**
 * Downscales large raster image data URLs in the browser to avoid blowing up localStorage.
 * Falls back to the original data URL in headless/test environments or for SVG/GIF inputs.
 */
export async function compressImageDataUrl(
  dataUrl: string,
  mimeType = ''
): Promise<string> {
  if (
    typeof document === 'undefined' ||
    typeof Image === 'undefined' ||
    mimeType === 'image/svg+xml' ||
    mimeType === 'image/gif' ||
    dataUrl.length < 180_000
  ) {
    return dataUrl;
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const maxDim = 1280;
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const compressed = canvas.toDataURL('image/jpeg', 0.78);
        resolve(compressed.length < dataUrl.length ? compressed : dataUrl);
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}
