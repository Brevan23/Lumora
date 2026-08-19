export const CHECKOUT_ATTEMPT_EVENT = "freeshipping:checkout-attempt";
export const CHECKOUT_PROCEED_EVENT = "freeshipping:checkout-proceed";

/**
 * Dispatches CHECKOUT_ATTEMPT_EVENT and resolves once CHECKOUT_PROCEED_EVENT
 * fires (dismissed, subscribed, or already-suppressed). The 60s fallback is a
 * safety net for the free-shipping popup never having mounted at all — safe
 * to be long because FreeShippingPopup listens for CHECKOUT_PROCEED_EVENT
 * itself and closes in sync if it's still open when this fires, so it no
 * longer leaves stale UI behind (see FreeShippingPopup.tsx).
 */
export function waitForFreeShippingGate(): Promise<void> {
  return new Promise((resolve) => {
    let resolved = false;
    function onProceed() {
      if (resolved) return;
      resolved = true;
      window.removeEventListener(CHECKOUT_PROCEED_EVENT, onProceed);
      resolve();
    }
    window.addEventListener(CHECKOUT_PROCEED_EVENT, onProceed);
    window.dispatchEvent(new Event(CHECKOUT_ATTEMPT_EVENT));
    setTimeout(() => window.dispatchEvent(new Event(CHECKOUT_PROCEED_EVENT)), 60_000);
  });
}
