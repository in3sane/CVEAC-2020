// Tiny pub/sub for auth state used by RootLayout
type Listener = (authed: boolean) => void;
let listener: Listener | null = null;

export function registerAuthListener(l: Listener | null) {
  listener = l;
}

export function notifyAuth(authed: boolean) {
  listener?.(authed);
}
