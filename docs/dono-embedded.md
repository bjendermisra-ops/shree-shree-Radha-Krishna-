# Same-origin Dono integration

Landing: https://www.srisriradhakrishnachandra.online/seva/dono/

All six source pages are under public/seva/dono. Category pages submit amount and preference to /donate, using the existing server order API and Razorpay checkout. No external static QR or raw UPI URI. Dynamic QR and app intent are supplied by Razorpay when supported. Online amount remains INR 1–100000; above this, the pages direct the donor to the temple. The recorded category is a preference, not a restriction or tax certificate.

SketchwareX WebView: keep browsing the /seva/dono/ pages within the trusted HTTPS host. In the existing WebViewClient shouldOverrideUrlLoading, intercept exactly scheme https, host www.srisriradhakrishnachandra.online, path /donate, then open externally using ACTION_VIEW and CATEGORY_BROWSABLE. Do not intercept arbitrary intent:// URLs. Verify payment from server acknowledgement, not Android activity result. To keep checkout native inside the APK requires Razorpay Android SDK, merchant app approval and real device QA. No APK was supplied for compilation.
