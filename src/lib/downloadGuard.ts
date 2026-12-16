/**
 * حارس تنزيلات جارية بمجموعة روابط (كونان 1.6.2): خانة واحدة
 * كانت تُعاد تفعيل زر سورة أ بعد بدء ب وهي ما زالت تُنزَّل.
 */
export interface DownloadGuard {
  tryAcquire(url: string): boolean;
  release(url: string): void;
  has(url: string): boolean;
}

export function createDownloadGuard(): DownloadGuard {
  const running = new Set<string>();
  return {
    tryAcquire(url: string): boolean {
      if (running.has(url)) return false;
      running.add(url);
      return true;
    },
    release(url: string): void {
      running.delete(url);
    },
    has(url: string): boolean {
      return running.has(url);
    },
  };
}

