# Merchant review · 3 December 2026

The public temple is Shree Shree Radha Krishna Chandra Mandir. The owner identifies LOK CHARITABLE TRUST as its trust and Razorpay applicant. 15 Number, Hadapsar, Pune is the visitor location. The website publishes the temple's existing phone/WhatsApp contact. A trustee still needs to confirm the registered office, registration authority and number, monitored support email, escalation owner, and actual service times for complaints, receipts and refunds. Confirm that the domain and legal recipient match the submitted Dashboard application. Keep identity and bank evidence in the provider's private submission process.

The production build serves public policies in English, Hindi and Marathi. The donation page describes voluntary pricing in INR. Live collection, foreign-source contributions, tax deduction claims and automatic statutory certificates are disabled. Pure donations have no shipping. No order for physical merchandise is offered. A trust-approved sample acknowledgement and confirmation of which document Razorpay accepts in the donation category are outstanding.

## Operator verification

* Compare the trust deed/registration, trust PAN, bank verification, signatory authority and applicable beneficial-owner declaration against the private Dashboard checklist. Religious use and the merchant category require individual review.
* Confirm foreign-contribution permission and the designated banking and provider arrangements before proposing any foreign flow. Currency alone does not identify the source of funds.
* Verify the applicable tax period, approval and reporting obligations before offering a deduction. The Income Tax Department maps Forms 10BD/10BE to Forms 113/114 under the 2025 Act.
* A failed-payment reversal is handled through the banking/payment system. A refund of a completed payment is a separate recipient decision. Track payment, refund, chargeback and settlement references independently. Confirm responsibilities, escalation and response times with the trust and acquirer.
* Verify the official support channel by receiving and replying to a private test enquiry. Review actual retention settings with the host and the support operator. Record a timetable for the phased Indian data protection rules.

## Payment test configuration

The server rejects all checkout traffic on Vercel production. Only an access-controlled test environment on an exact HTTPS origin should enable the test flow. Configure DONATION_MODE=test, DONATION_TEST_ORIGIN, RAZORPAY_TEST_KEY_ID, RAZORPAY_TEST_KEY_SECRET, RAZORPAY_TEST_WEBHOOK_SECRET, DONATION_REDIS_URL and DONATION_REDIS_TOKEN on the test server. The build flag VITE_DONATION_TEST_UI=true exposes the test form only after the server confirms test mode. Use a dedicated Redis REST database for test data. Test references expire after seven days. No donor records or processor secrets go into frontend configuration. Configure payment.captured delivery to /api/donation-webhook and ensure the test provider can reach that endpoint. An interrupted order creation remains reserved for manual reconciliation. The test acknowledgement is not a tax receipt.

Before a separate live activation, confirm written approval, storage/retention arrangements, receipt workflow, provider test events, refund ownership, donor source eligibility and settlement reconciliation. Production collection requires a reviewed code change.

## Notification incident

The prior revision contains an embedded Firebase private key in a public repository. Revoke the exposed key in Google Cloud IAM and examine service-account activity and FCM usage. Deploy a replacement through RADHA_FCM_PRIVATE_KEY and set FCM_ADMIN_KEY outside Git in the appropriate Vercel environments. Verify authorised delivery only with a test device or test topic. The handler rejects sends while credentials are missing. Removing a key from current source does not remove historical copies.

## Official sources consulted on 3 December 2026

* [Razorpay trust KYC](https://razorpay.com/docs/payments/business-types-kyc-documents) and [business website submission](https://razorpay.com/docs/payments/dashboard/account-settings/business-website-details/)
* [NGO donations](https://razorpay.com/learn/?p=1046), [merchant terms and restricted activities](https://razorpay.com/terms/) and [processor privacy](https://razorpay.com/privacy-policy/)
* [Checkout integration](https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps/) and [webhook authentication](https://razorpay.com/docs/webhooks/validate-test/)
* [Refunds](https://razorpay.com/docs/payments/refunds/), [disputes](https://razorpay.com/docs/payments/disputes/) and [settlements](https://razorpay.com/docs/payments/settlements/)
* [RBI failed-payment turnaround](https://rbi.org.in/Scripts/NotificationUser.aspx?Id=11693)
* [Ministry of Home Affairs FCRA FAQ](https://fcraonline.nic.in/Home/PDF_Doc/fc_faq_04102022.pdf) and [prior permission charter](https://fcraonline.nic.in/Home/PDF_Doc/fc_notice_29012021.pdf)
* [MeitY data protection rules and enforcement timeline](https://www.meity.gov.in/documents/act-and-policies/digital-personal-data-protection-rules-2025-gDOxUjMtQWa?pageTitle=Digital-Personal-Data-Protection-Rules-2025)
* [Income Tax Department donation reporting](https://www.incometax.gov.in/iec/foportal/newformpage/forms/form113-114) and [Maharashtra Charity Commissioner](https://charity.maharashtra.gov.in/en-us/Faq-en-US)
