import type { IpcMainInvokeEvent, Session, WebContents } from 'electron';

const devServerUrl = process.env['VITE_DEV_SERVER_URL'];

/** The installed program carries its policy inside the page (see vite.config.ts): headers do not reach files. */
export function applyDevPolicy(session: Session): void {
  if (!devServerUrl) return;
  session.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': [
          "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' ws://localhost:*;",
        ],
      },
    });
  });
}

/** The window only ever shows this program: no pop-ups, and dropping a file or link opens nothing. */
export function lockNavigation(contents: WebContents): void {
  contents.setWindowOpenHandler(() => ({ action: 'deny' }));
  contents.on('will-navigate', (event, url) => {
    if (!devServerUrl || new URL(url).origin !== new URL(devServerUrl).origin)
      event.preventDefault();
  });
}

/** Only the program's own page, not something embedded in it, may ask for sales or the drawer. */
export function assertOwnWindow(event: IpcMainInvokeEvent, own: WebContents | undefined): void {
  if (!own || event.sender !== own || event.senderFrame !== own.mainFrame) {
    throw new Error('Request from an unknown window');
  }
}

/**
 * The scale (serial port), copying a ticket, and the camera for product photos. The microphone and
 * everything else a page could ask for stay closed.
 */
export function allowScaleAndCamera(session: Session): void {
  const always = new Set<string>(['serial', 'clipboard-sanitized-write']);
  session.setPermissionCheckHandler(
    (_contents, permission, _origin, details) =>
      always.has(permission) || (permission === 'media' && details.mediaType !== 'audio'),
  );
  session.setPermissionRequestHandler((_contents, permission, done, details) => {
    const kinds =
      permission === 'media' && 'mediaTypes' in details ? details.mediaTypes : undefined;
    done(always.has(permission) || (kinds?.length === 1 && kinds[0] === 'video'));
  });
}
