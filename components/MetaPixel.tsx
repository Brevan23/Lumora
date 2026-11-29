"use client";
import Script from "next/script";
import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { META_PIXEL_ID, trackPageView } from "@/lib/metaPixel";

/**
 * Standard Meta Pixel base code, site-wide.
 * The snippet fires the first PageView. Later App Router navigations do not
 * re-run this script, so a pathname listener fires PageView on those changes
 * and skips the first run (the snippet already counted it).
 */
export function MetaPixel() {
  const pathname = usePathname();
  const skipInitialPageView = useRef(true);
  // Never load a third-party tracker on the admin pages: they show customer
  // names, emails, addresses and signed photo links.
  const isAdmin = pathname?.startsWith("/admin") ?? false;

  useEffect(() => {
    if (isAdmin) return;
    if (skipInitialPageView.current) {
      skipInitialPageView.current = false;
      return;
    }
    return trackPageView();
  }, [pathname, isAdmin]);

  if (isAdmin) return null;

  return (
    <>
      <Script id="meta-pixel" strategy="afterInteractive">
        {`!function(f,b,e,v,n,t,s)
{if(f.fbq)return;n=f.fbq=function(){n.callMethod?
n.callMethod.apply(n,arguments):n.queue.push(arguments)};
if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
n.queue=[];t=b.createElement(e);t.async=!0;
t.src=v;s=b.getElementsByTagName(e)[0];
s.parentNode.insertBefore(t,s)}(window,document,'script',
'https://connect.facebook.net/en_US/fbevents.js');
fbq.disablePushState=true;
fbq('init','${META_PIXEL_ID}');
fbq('track','PageView');`}
      </Script>
      <noscript>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          height="1"
          width="1"
          style={{ display: "none" }}
          alt=""
          src={`https://www.facebook.com/tr?id=${META_PIXEL_ID}&ev=PageView&noscript=1`}
        />
      </noscript>
    </>
  );
}
