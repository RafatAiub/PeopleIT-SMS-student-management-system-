# PeopleNIT SMS: competitive intelligence

Researched 2026-11-30 by the competitive-analyst agent. Every source was checked on that date; [n] points to the list at the end. Bangladesh vendor customer counts are their own claims. No G2, Capterra or app-store reviews were found for any Bangladesh vendor except Aalo.

**What we have:** AI hub (risk, forecasts, message writing), approve-before-send AI drafts, parent chat and public admission assistants; admissions CRM (T4) and website builder; Zakat and donations (T1), akhlaq scoring (T2); Bangla UI; manual bKash/Nagad TrxID with approval (P1b). **Not built:** Hifz tracker (only its module switch), offline mode, native mobile app.

## 1. Competitor table

| Name | Market | Price | Target | Strengths | Weaknesses | AI | Mobile |
|---|---|---|---|---|---|---|---|
| **Eduman** (Netizen IT) | Bangladesh | Not published | All sizes | Says 5,000+ institutions [1][2]; bKash deal (2018) [2] | No reviews found | None found | Unverified |
| **School360** (Spate) | Bangladesh | Not published | Schools, colleges, madrasas | Says 996+ schools, 470k students; RFID/biometric attendance; SSLCommerz; national ICT award [3] | Unverified | None [3] | Android student app [3] |
| **Muhius Sunnah** | Bangladesh | ৳20k one-time; ৳1,000 / 2,000 / 4,000 per month [4] | Madrasas and schools | Hifz heatmap, daily sabaq grid, Hijri dates; offline web app; WhatsApp; bKash/Nagad [4] | Small (120+ institutions) [4] | Dropout-risk score (Growth plan+) [4] | Web app |
| **Shakkhar** (OctaBlume) | Bangladesh | Not published | Alia, Qawmi, Hifz madrasas | Hifz module, orphan sponsorship, donations, automatic dues reminders [5] | Unverified | Rule-based only [5] | No native app [5] |
| **EduSoft** | Bangladesh | Free plan; ৳10/student/month [6] | Schools, madrasas | 22 modules; bKash, Nagad, Rocket, EPS; Bangla/English [6] | Unverified | None [6] | Browser [6] |
| **scholina** (CyberCraft) | Bangladesh | ৳2,600–16,250/month for 300 students [7] | Mid-size | GPA-5 reports, bKash [7] | Cheapest plan has no app or parent portal [7] | Unverified | "Offline-ready" (claim) [7] |
| **Aalo** (SoftBD) | Bangladesh | Not published | Schools, madrasas, colleges | Government-linked (unverified) | 3.9★ from 7 ratings [8] | None | iOS, Android |
| **Teachmint** | India + 25 countries | Sales-led [9] | Mid-market | ~$118M raised; FY25 revenue ~Rs 74 crore, loss-making [10]; app supports Bengali [11] | Growth from classroom hardware [10] | Teaching AI; no admin agent [12] | Strong |
| **Fedena** | India, global | Low | Small/mid | Cheap | "Non-intuitive", slow support; 4.2★/19 reviews [13] | None | Basic |
| **Entab** | India | Quote | Premium private | Says 2,500+ schools [14] | Unverified | Unverified | CampusCare app |
| **SkoolPro, Schooli, Edflo** | Pakistan | SkoolPro ~PKR 40/student/month [15] | Low-fee private | Cheap | Unverified | None found | Unverified |
| **Alif Cloud, ilmify, QuranRecord** | Islamic schools (US/UK/global) | Alif $1.29–1.99/month [16]; QuranRecord free [17] | Weekend madrasas | Quran progress | Small, narrow | None | Apps |
| **PowerSchool** | US | Enterprise | Districts | Market leader | Cost, clunkiness, support [18]; 2024 breach [19] | PowerBuddy incl. parent-facing (Mar 2025) [20] | Good |
| **Blackbaud** | US/UK private | Enterprise | Wealthy private | Full suite | Unverified | **Admissions Agent, Collections Assistant, Parent Support AI** [21] | Good |
| **Veracross** | 3,200+ schools | Enterprise | Wealthy private | Single person record | Unverified | Support assistant (Jan 2026); AI reporting [22] | Good |
| **Bromcom** | UK, 4,000+ schools | Tiered | State schools | Free basic AI | Unverified | Chat over school data [23] | Good |
| **Brightwheel** | US childcare | Subscription + payments | Preschools | Billing, autopay | Unverified | Staff assistant; "smart tasks" coming [24] | Excellent |
| **Classter** | EU/global | ~€1.5–5/student/year (conflicting) [25] | Mid | Modular | Unverified | No agent | OK |
| **HubSpot** | Global | $0.50 per resolved chat [26] | Any | Pay-per-result AI agents | Not for schools | Customer, Prospecting Agents | n/a |

Salesforce's admissions agent targets universities [27]. Arbor and iSAMS AI not verified beyond Arbor's betas [28]. Middle East and Southeast Asia vendors not researched.

## 2. Feature gap matrix

| Capability | **PeopleNIT** | Eduman | School360 | Muhius Sunnah | Shakkhar | Teachmint | Blackbaud |
|---|---|---|---|---|---|---|---|
| AI that acts (with approval) | partial | ✗ | ✗ | ✗ (risk score) | ✗ (rules) | ✗ | partial (early adopter) |
| Admissions CRM | ✓ | unverified | partial | ✗ | partial | unverified | ✓ |
| Website builder | ✓ | unverified | ✓ | ✓ | ✓ | unverified | unverified |
| Mobile-money fees | partial (manual TrxID) | ✓ | ✓ | ✓ | unverified | ✗ in BD | ✗ |
| Islamic (Hifz, Zakat, akhlaq) | partial (Hifz ✗) | unverified | ✗ | ✓ Hifz | ✓ Hifz, donations | ✗ | ✗ |
| Bangla UI | ✓ | unverified | partial | ✓ | ✓ | ✓ (app) | ✗ |
| Parent app/messaging | partial (web, SMS, email) | unverified | ✓ Android | ✓ WhatsApp, push | partial (SMS) | ✓ | ✓ |
| Offline/mobile | ✗ | unverified | unverified | ✓ | ✗ | ✓ | ✓ |
| Price | not set | quote | quote | ৳1–4k/month | quote | quote | enterprise |

## 3. Where we win (analyst opinion)

1. **AI that runs the office is still open in our markets.** No BD/Indian/Pakistani vendor ships acting AI; Blackbaud's agents are early-adopter and US-premium [21]. Our approve-before-send drafts are the base; add fee-chasing and seat-filling actions.
2. **Madrasa finance + character in one product.** We have Zakat/donations, ledger, akhlaq. Rivals cover parts [4][5]. **The Hifz tracker is the missing piece; both local madrasa rivals have it.**
3. **Admissions CRM + website + AI admission assistant together.** Local rivals offer forms, not pipelines [3][5].
4. **Bangla-first, built for the world.** Fedena has no Bengali [29]; global players have no Bangla. Teachmint is the only funded rival with Bengali [11].

## 4. Threats

| Threat | When (opinion) |
|---|---|
| Muhius Sunnah and Shakkhar: cheap, Hifz, offline; winning madrasas now [4][5] | Now |
| Eduman: thousands of schools, bKash built in [1][2]; basic AI would shrink our wedge | 6–18 months |
| Teachmint: money, Bengali app, 25-country push [9][10][11] | 12+ months |
| Blackbaud/HubSpot normalise AI agents and pay-per-result pricing [21][26] | 2026–27 |
| Our gaps: no live gateway, no offline, no native app, no Hifz | Every sales call today |

## 5. Corrections to the first team brief

| Claim | Verdict |
|---|---|
| PowerSchool large breach in late 2024 | Correct, announced Jan 2025; 60M+ students, ~10M teachers; ~$2.9M ransom; hacker sentenced to 4 years (Oct 2025) [19] |
| Brightwheel payments-led, valued $1B+ | **Wrong.** Last confirmed valuation "over $600M" (Feb 2021) [30]; "payments-led" unverified [24] |
| FACTS makes money from tuition payments | Mostly right; Nelnet segment incl. FACTS $129.3M revenue Q3 2025, payment share not broken out [31] |
| Teachmint/Toddle/Fedena weak on Islamic schools and Bangla | **Partly wrong.** Teachmint supports Bengali [11]; Fedena doesn't [29]; Toddle unverified; no Islamic features found for any |

## Sources (seen 2026-11-30)
1. https://businessinspection.com.bd/journey-and-operation-of-eduman/
2. https://www.dainikshiksha.com/en/bkash-netizen-tie-up-for-school-fee-payment-through-bkash/142442/
3. https://school360.com.bd/
4. https://muhiussunnah.app/en
5. https://shakkhar.com/
6. https://edusoft.bd/
7. https://ccbd.dev/blog/school-management-software-in-bangladesh
8. https://apps.apple.com/us/app/id6737164801
9. https://www.xpay.sh/saas-pricing/teachmint/ ; https://business-standard.com/article/companies/ed-infra-startup-teachmint-launches-in-25-countries-eyes-more-markets-121121000673_1.html
10. https://www.indianstartuptimes.com/startup-deep-dive/teachmint-deep-dive/ ; https://entrackr.com/fintrackr/teachmints-revenue-jumps-43x-in-fy25-10550884
11. https://apps.apple.com/in/app/teachmint-connected-classroom/id1544210597
12. https://cxotoday.com/press-release/teachmint-launches-one-day-ai-transformation-for-classrooms-in-schools-colleges-and-institutes/
13. https://www.capterra.com/p/126199/Fedena-Pro/reviews/ ; https://www.softwareadvice.com/school-management/fedena-profile/
14. https://entab.in/school-erp-software.html
15. https://slashdot.org/software/p/SkoolPro/
16. https://www.capterra.com/p/166910/Dugsi-Cloud/ ; https://sourceforge.net/software/product/Alif-Cloud
17. https://en.dailypakistan.com.pk/15-Nov-2024/quranrecord-for-mosque-madrassa-and-quran-students
18. https://www.capterra.com/p/175664/PowerSchool/reviews
19. https://cyberscoop.com/powerschool-hacker-matthew-lane-sentenced/ ; https://www.k12dive.com/news/powerschool-hacker-sentencing-lessons-learned-data-breach/803053/
20. https://www.businesswire.com/news/home/20250331311823/en
21. https://www.blackbaud.com/newsroom/article/all-the-biggest-announcements-from-blackbauds-2026-k-12-user-conference
22. https://www.veracross.com/resources/ai-for-independent-private-schools-why-our-approach-is-different/
23. https://bromcom.com/bromcom-ai
24. https://mybrightwheel.com/blog/bringing-ai-to-brightwheel
25. https://www.g2.com/products/classter/pricing ; https://elearningindustry.com/directory/elearning-software/classter/pricing
26. https://www.hubspot.com/company-news/hubspots-customer-agent-and-prospecting-agent-now-you-pay-when-the-task-is-complete
27. https://www.salesforce.com/agentforce/use-cases/education/recruitment-admissions/
28. https://arbor-education.com/blog-whats-new-in-february-2026/
29. https://support.fedena.com/support/solutions/articles/212656-language-list-in-fedena
30. https://www.bloomberg.com/news/articles/2021-02-03/preschool-software-firm-brightwheel-valued-at-600-million
31. https://finviz.com/news/221992/nelnet-reports-third-quarter-2025-results
