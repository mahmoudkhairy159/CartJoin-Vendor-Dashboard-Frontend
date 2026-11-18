# Product publication review

Backend contract: `583f2492`, 18 November 2026.

Save a product draft in its approved store workspace, then open **Publication
review**. Explain what is ready and choose **Submit current content**. Read the
receipt and status instead of assuming a successful network click was recorded.
The vendor cannot approve its own submission.

A return for correction records the store team's explanation. Correct the public
content and submit it again; earlier receipts are retained. Material changes to
a pending or published offer invalidate its review and return it to Draft.
Ordinary price/stock servicing retains review. The comparison summarizes stored
references; inspect descriptions, media and variant options separately.

Commands bind to the current revision/fingerprint and an identical-retry UUID.
Conflicts retain the explanation and require refresh. Unsent explanations remain
in memory across product detail tabs and page departure is guarded. Refresh
updates the product's header as well as its review. Vendor history displays team
roles without platform or store staff identifiers. All calls retain vendor and
active-store scope and server-returned capabilities.

Product/i18n regression: 51 tests passed; development and production builds passed.
Local browser verification covered bilingual submission, returned explanation,
material correction, resubmission, approval and later withdrawal visibility.
Synthetic examples used no purchase, live provider or financial change.
